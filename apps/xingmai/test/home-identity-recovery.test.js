import "./_memory-env.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { recoverBrowserSession } from "../src/modules/home/jingmai-client.js";
import { createLive2Collector } from "../src/modules/home/live2-collect.js";
import { resetJingmaiStore, saveSession, getSession, listSessions, sessionVersionOf } from "../src/modules/home/jingmai-store.js";

const jar = value => [{ name: "thor", value, domain: ".jd.com", path: "/" }];
const limit = (source = "browser_identity") => Object.assign(new Error("京东拦截当前请求"), { code: "platform_limited", platformLimitSource: source });

test("an authorized identity renewal uses a clean normal login and verifies before collecting", async () => {
  const calls = [];
  const result = await recoverBrowserSession(jar("old"), undefined, {
    store: "本店", shopId: "1", merchantId: "9", allowIdentityRenewal: true,
    credentials: { loginName: "fixture", password: "fixture-secret" }, takeReloginSlot: () => true,
    beforeRelogin: async reason => { assert.equal(reason.identityRecovery, true); calls.push("reserve"); },
    onLoginVerified: async cookies => { assert.equal(cookies[0].value, "verified"); calls.push("save-verified"); }
  }, {
    readDeal: async (cookies, _signal, hint) => {
      if (cookies[0].value === "old") throw limit();
      assert.equal(hint.requireIdentity, true); assert.equal(hint.preferSavedSession, true);
      assert.equal(hint.credentials, undefined); calls.push("collect"); return { dealAmount: 100 };
    }, relogin: async (_signal, hint) => { assert.equal(hint.freshProfile, true); calls.push("normal-login"); return jar("verified"); }
  });
  assert.equal(result.deal.dealAmount, 100);
  assert.deepEqual(calls, ["reserve", "normal-login", "save-verified", "collect"]);
});

for (const reason of ["trade", "not-authorized", "quota", "identity-mismatch"]) {
  test(`identity recovery cannot renew a login on ${reason}`, async () => {
    const error = reason === "identity-mismatch" ? Object.assign(new Error("wrong shop"), { code: "identity" })
      : limit(reason === "trade" ? "browser_trade" : "browser_identity");
    await assert.rejects(recoverBrowserSession(jar("old"), undefined, {
      allowIdentityRenewal: reason !== "not-authorized", credentials: { loginName: "fixture", password: "fixture" },
      takeReloginSlot: () => reason !== "quota", beforeRelogin: async () => assert.fail("must not reserve a password request")
    }, { readDeal: async () => { throw error; }, relogin: async () => assert.fail("must not submit") }), e => e === error);
  });
}

test("identity renewal cooldown survives a restart and keeps old metrics when verification still fails", async t => {
  await resetJingmaiStore();
  await saveSession("本店", { shopId: "1", cookies: jar("old"), authState: "ok" });
  const version = sessionVersionOf(await getSession("本店"));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "identity-renewal-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const storePath = path.join(root, "board.json");
  let time = Date.parse("2026-12-10T09:00:00+08:00"), task, renewals = 0;
  const deps = { storePath, clock: () => time, now: () => "2026/12/10 09:00:00", listSessions, listSamples: async () => [],
    loadOrg: async () => [{ store: "本店", shopId: "1", merchantId: "9", enabled: true, login: "fixture", password: "fixture" }],
    track: promise => { task = promise; }, client: {
      recoverBrowserSession: (cookies, signal, hint) => recoverBrowserSession(cookies, signal, hint, {
        readDeal: async () => { throw limit(); }, relogin: async () => { renewals++; throw limit(); }
      }), fetchHome: async () => assert.fail("unverified metrics must not be saved")
    }
  };
  let collector = createLive2Collector({ ...deps, published: [{ shop: "本店", platformLimited: true,
    platformSessionVersion: version, platformRetryAt: time, platformFailures: 0,
    liveAmount: 37, paidAmount: 8, capturedAt: "2026/12/10 08:00:00", spendScope: "jzt-total" }] });
  const round = async () => { await collector.start(""); await task; return (await collector.board("")).records[0]; };
  let row = await round();
  assert.equal(renewals, 1); assert.equal(row.platformLimited, true);
  assert.equal(row.identityRenewalVersion, version); assert.equal(row.identityRenewalAt, time);
  assert.equal(row.liveAmount, 37); assert.equal(row.capturedAt, "2026/12/10 08:00:00");
  time = row.platformRetryAt;
  collector = createLive2Collector(deps);
  row = await round();
  assert.equal(renewals, 1, "restarting after the platform hold must not reset the hourly login limit");
  time = Math.max(row.platformRetryAt, row.identityRenewalAt + 3600000);
  collector = createLive2Collector(deps);
  await round();
  assert.equal(renewals, 2);
  assert.equal((await getSession("本店")).cookies[0].value, "old");
});

test("a real challenge during identity renewal requires human verification and never collects", async () => {
  let attempts = 0;
  await assert.rejects(recoverBrowserSession(jar("old"), undefined, {
    allowIdentityRenewal: true, credentials: { loginName: "fixture", password: "fixture" }
  }, { readDeal: async () => { throw limit(); }, relogin: async () => {
    attempts++; throw Object.assign(new Error("请完成安全验证"), { code: "login", needsHuman: true });
  } }), error => error.needsHuman === true && error.loginAttempted === true);
  assert.equal(attempts, 1);
});

test("six eligible identity renewals use three slots and queue the rest for the next ten-minute round", async () => {
  await resetJingmaiStore();
  const names = Array.from({ length: 6 }, (_, i) => String(i + 1));
  for (const name of names) await saveSession(name, { shopId: name, cookies: jar("old"), authState: "ok" });
  const start = Date.parse("2026-12-10T09:00:00+08:00");
  let time = start, task, renewals = 0;
  const published = [];
  for (const name of names) published.push({ shop: name, platformLimited: true, platformFailures: 7,
    platformSessionVersion: sessionVersionOf(await getSession(name)), platformRetryAt: time,
    liveAmount: 37, paidAmount: 8, capturedAt: "2026/12/10 08:00:00", spendScope: "jzt-total" });
  const collector = createLive2Collector({ storePath: "", clock: () => time, now: () => "2026/12/10 09:00:00",
    listSessions, listSamples: async () => [], published, concurrency: 1,
    loadOrg: async () => names.map(store => ({ store, shopId: store, enabled: true, login: "fixture", password: "fixture" })),
    track: promise => { task = promise; }, client: {
      recoverBrowserSession: (cookies, signal, hint) => recoverBrowserSession(cookies, signal, hint, {
        readDeal: async cookies => { if (cookies[0].value === "old") throw limit(); return { dealAmount: 100 }; },
        relogin: async () => { renewals++; return jar("fresh"); }
      }), fetchHome: async () => ({ dealAmount: 100, totalSpend: 20, paidAmount: 20, paidDeal: 40, paidRoi: 2 })
    }
  });
  await collector.start(""); await task;
  const rows = (await collector.board("")).records;
  assert.equal(renewals, 3);
  const queued = rows.filter(r => r.platformLimited);
  assert.equal(queued.length, 3);
  assert.ok(queued.every(r => r.platformRetryAt === start + 600000 && r.platformFailures === 7));
  time += 600000;
  await collector.start(""); await task;
  assert.equal(renewals, 6);
  assert.equal((await collector.board("")).records.filter(r => r.online).length, 6);
});
