import "./_memory-env.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createLive2Collector } from "../src/modules/home/live2-collect.js";
import { recoverBrowserSession } from "../src/modules/home/jingmai-client.js";
import { resetJingmaiStore, saveSession, getSession, listSessions, listSamples } from "../src/modules/home/jingmai-store.js";

const stamp = "2026/12/09 18:00:00";
const at = Date.parse("2026-12-09T18:00:00+08:00");
const jar = value => [{ name: "thor", value, domain: ".jd.com", path: "/", secure: true }];
const metrics = { dealAmount: 120, paidAmount: 8, totalSpend: 12, paidDeal: 24, paidRoi: 3,
  adsAccountCount: 1, adsReportCapturedAt: stamp };
const waitFor = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

async function seed(names, authState = "login_expired") {
  await resetJingmaiStore();
  for (const name of names) await saveSession(name, { shopId: name, enabled: true, authState, cookies: jar(name) });
}
function harness(names, client, extra = {}) {
  let task;
  const options = { storePath: "", now: () => stamp, clock: () => at,
    loadOrg: async () => names.map(store => ({ store, shopId: store, enabled: true, login: "fixture", password: "fixture-secret" })),
    listSessions, listSamples: async () => [], client, track: value => { task = value; }, ...extra };
  const collector = createLive2Collector(options);
  return { options, collector, done: () => task, round: async () => { await collector.start(""); await task; return collector.board(""); } };
}
function fileFor(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "home-continuity-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, "board.json");
}

test("37 expired labels with valid browser sessions recover in one round without password requests", async () => {
  const names = Array.from({ length: 37 }, (_, i) => String(i + 1));
  await seed(names);
  let reads = 0;
  const run = harness(names, {
    recoverBrowserSession: (cookies, signal, hint) => recoverBrowserSession(cookies, signal, hint, {
      readDeal: async () => { reads++; return { dealAmount: 120 }; },
      relogin: async () => assert.fail("valid saved session must not consume a password attempt")
    }), fetchHome: async () => metrics
  });
  const board = await run.round();
  assert.equal(reads, 37);
  assert.equal(board.records.filter(r => r.online).length, 37);
  assert.equal(board.loginExpiredShops, 0);
  assert.equal((await listSessions()).filter(s => s.authState === "ok").length, 37);
  assert.equal(board.records.reduce((sum, r) => sum + r.paidAmount, 0), 37 * 12);
  assert.equal(board.records.reduce((sum, r) => sum + r.roiSpend, 0), 37 * 8);
  assert.doesNotMatch(JSON.stringify(board), /fixture-secret|"cookies"/);
});

test("exhausted password quota does not block later valid sessions", async () => {
  const names = ["1", "2", "3", "4", "5", "6"];
  await seed(names);
  let reads = 0, passwords = 0;
  const run = harness(names, {
    recoverBrowserSession: (cookies, signal, hint) => recoverBrowserSession(cookies, signal, hint, {
      readDeal: async () => {
        reads++;
        if (hint.store !== "6") throw Object.assign(new Error("返回登录页"), { code: "login" });
        return { dealAmount: 120 };
      }, relogin: async () => { passwords++; throw Object.assign(new Error("需要验证码"), { code: "login", needsHuman: true }); }
    }), fetchHome: async () => metrics
  }, { concurrency: 1 });
  const board = await run.round();
  assert.equal(reads, 6);
  assert.equal(passwords, 3);
  assert.equal(board.records.find(r => r.shop === "6").online, true);
  const queued = board.records.filter(r => r.loginPhase === "queued");
  assert.equal(queued.length, 2);
  assert.ok(queued.every(r => r.loginFailures === 0 && r.loginRetryAt === at + 600000));
});

for (const fromPassword of [false, true]) {
  test(`verified session survives a restart before metrics finish (password=${fromPassword})`, async t => {
    await seed(["1"]);
    const storePath = fileFor(t), entered = waitFor(), finish = waitFor();
    let loginCount = 0, failMetrics = true;
    const client = {
      recoverBrowserSession: (cookies, signal, hint) => recoverBrowserSession(cookies, signal, hint, {
        readDeal: async value => {
          if (fromPassword && value[0].value !== "fresh") throw Object.assign(new Error("登录页"), { code: "login" });
          return { dealAmount: 120 };
        }, relogin: async () => { loginCount++; return jar("fresh"); }
      }), fetchHome: async () => {
        if (failMetrics) { entered.resolve(); await finish.promise; throw Object.assign(new Error("广告网络中断"), { code: "network" }); }
        return metrics;
      }
    };
    const old = { shop: "1", liveAmount: 72, paidAmount: 6, spendScope: "jzt-total",
      capturedAt: "2026/12/09 17:50:00", adsCapturedAt: "2026/12/09 17:50:00", loginExpired: true };
    const run = harness(["1"], client, { storePath, published: [old] });
    await run.collector.start("");
    await entered.promise;
    const persisted = JSON.parse(fs.readFileSync(storePath, "utf8")).records[0];
    assert.equal(persisted.loginExpired, false);
    assert.equal(persisted.loginRetryAt, 0);
    assert.equal(persisted.loginPhase, "verified");
    assert.equal(persisted.liveAmount, 72, "verification alone must not invent fresh metrics");
    assert.equal(persisted.capturedAt, old.capturedAt);
    assert.equal((await getSession("1")).authState, "ok");
    const restarted = createLive2Collector({ ...run.options, published: undefined });
    const afterRestart = (await restarted.board("")).records[0];
    assert.equal(afterRestart.loginExpired, false);
    assert.equal(afterRestart.pendingUpdate, true);
    finish.resolve(); await run.done();
    assert.equal((await run.collector.board("")).records[0].loginExpired, false);
    failMetrics = false;
    const resumed = createLive2Collector({ ...run.options, published: undefined });
    await resumed.start(""); await run.done();
    assert.equal((await resumed.board("")).records[0].online, true);
    assert.equal(loginCount, fromPassword ? 1 : 0);
  });
}

test("metrics failure immediately after verified password login keeps the new session retryable", async t => {
  await seed(["1"]);
  const storePath = fileFor(t);
  let reads = 0, passwords = 0;
  const run = harness(["1"], {
    recoverBrowserSession: (cookies, signal, hint) => recoverBrowserSession(cookies, signal, hint, {
      readDeal: async () => { reads++; throw Object.assign(new Error(reads === 1 ? "登录页" : "数据网络超时"), { code: reads === 1 ? "login" : "network" }); },
      relogin: async () => { passwords++; return jar("fresh"); }
    }), fetchHome: async () => metrics
  }, { storePath });
  let row = (await run.round()).records[0];
  assert.equal(row.loginExpired, false);
  assert.equal(row.loginRetryAt, 0);
  assert.equal((await getSession("1")).cookies[0].value, "fresh");
  row = (await run.round()).records[0];
  assert.equal(row.online, true);
  assert.equal(passwords, 1);
});

test("restart changes abandoned recovering text to cooldown and never submits during its hold", async t => {
  await seed(["1"]);
  const saved = await getSession("1"), storePath = fileFor(t);
  fs.writeFileSync(storePath, JSON.stringify({ records: [{ shop: "1", loginExpired: true,
    loginSessionVersion: `g:${saved.sessionGen}`, loginRetryAt: at + 900000, loginPhase: "recovering",
    offlineReason: "登录失效，正在自动重新登录" }] }));
  const run = harness(["1"], {
    recoverBrowserSession: async () => assert.fail("cooldown must survive restart"),
    fetchHome: async () => assert.fail("cooldown must survive restart")
  }, { storePath });
  const row = (await run.round()).records[0];
  assert.equal(row.loginExpired, true);
  assert.equal(row.loginRetryAt, at + 900000);
  assert.equal(row.loginPhase, "cooldown");
  assert.doesNotMatch(row.offlineReason, /正在/);
});

test("stale data does not pretend the login expired and identical clients read identical values", async () => {
  await seed(["1"], "ok");
  const run = harness(["1"], { fetchHome: async () => metrics }, { published: [{
    shop: "1", liveAmount: 72, paidAmount: 6, spendScope: "jzt-total", capturedAt: "2026/12/09 17:00:00",
    adsCapturedAt: "2026/12/09 17:00:00", online: true
  }] });
  const [a, b] = await Promise.all([run.collector.board("computer-a"), run.collector.board("computer-b")]);
  assert.deepEqual(a.records, b.records);
  assert.equal(a.records[0].loginExpired, undefined);
  assert.equal(a.records[0].offline, false);
  assert.equal(a.records[0].pendingUpdate, true);
  assert.equal(a.records[0].liveAmount, 72);
  assert.equal(a.records[0].capturedAt, "2026/12/09 17:00:00");
  const fresh = await run.round();
  assert.equal(fresh.records[0].online, true);
  assert.equal(fresh.records[0].paidAmount, 12);
  assert.equal(fresh.records[0].roiSpend, 8);
  assert.equal((await listSamples("2026-12-09", "2026-12-09")).length, 1);
});
