import "./_memory-env.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { passwordPageIssue, recoverPasswordSession } from "../src/modules/home/session-recovery.js";
import { recoverBrowserSession } from "../src/modules/home/jingmai-client.js";
import { createLive2Collector } from "../src/modules/home/live2-collect.js";

const jar = value => [{ name: "thor", value }];
const form = { href: "https://passport.shop.jd.com/login/index.action/jdm", accountVisible: true, passwordVisible: true };
const credentials = { loginName: "fixture", password: "secret-fixture" };
const issue = (text, fields = []) => passwordPageIssue({ body: { innerText: text }, querySelectorAll: () => fields });

test("ordinary password recovery submits once and waits for verified shop identity", async () => {
  let submitted = 0, verified = 0, reads = 0;
  const cookies = await recoverPasswordSession({
    page: async () => ++reads <= 2 ? {
      ...form, passwordIssue: issue("账号登录 密码登录 短信登录 安全验证帮助 登录异常反馈 滑块验证说明\n账号或密码错误怎么办")
    } : { href: "https://shop.jd.com/jdm/home", passwordIssue: "verification" },
    limit: () => "", sleep: async () => {},
    submit: async (name, password) => { assert.equal(name, credentials.loginName); assert.equal(password, credentials.password); submitted++; return { submitted: true }; },
    verifiedSession: async () => ++verified < 2 ? null : jar("fresh")
  }, credentials);
  assert.equal(submitted, 1); assert.equal(verified, 2); assert.equal(cookies[0].value, "fresh");
});

for (const text of ["请完成安全验证", "请拖动滑块", "请输入短信验证码", "请进行身份验证"]) {
  test(`verification is left to the user: ${text}`, async () => {
    let submitted = 0;
    await assert.rejects(recoverPasswordSession({ page: async () => ({ ...form, passwordIssue: issue(text) }), limit: () => "", sleep: async () => {},
      submit: async () => { submitted++; }, verifiedSession: async () => null }, credentials), e => e.code === "login" && e.needsHuman);
    assert.equal(submitted, 0);
  });
}

test("visible code inputs request verification and hidden ones do not", () => {
  const input = { placeholder: "短信验证码", getBoundingClientRect: () => ({ width: 80, height: 16 }) };
  assert.equal(issue("密码登录", [input]), "verification");
  assert.equal(issue("密码登录", [{ ...input, checkVisibility: () => false }]), "");
  assert.equal(issue("密码登录", [{ ...input, closest: () => ({}) }]), "");
});

test("a challenge after submission stops immediately without a second submission", async () => {
  let submits = 0;
  await assert.rejects(recoverPasswordSession({ page: async () => submits ? { ...form, passwordIssue: "verification" } : form,
    limit: () => "", sleep: async () => {}, submit: async () => { submits++; return { submitted: true }; }, verifiedSession: async () => null
  }, credentials), e => e.needsHuman);
  assert.equal(submits, 1);
});

test("a verification found by the final click guard is reported as a human hold", async () => {
  await assert.rejects(recoverPasswordSession({ page: async () => form, limit: () => "", sleep: async () => {},
    submit: async () => ({ submitted: false, issue: "verification" }), verifiedSession: async () => null
  }, credentials), e => e.code === "login" && e.needsHuman && /完成登录验证/.test(e.message));
});

test("temporary form failures and account errors are retryable without a verification hold", async () => {
  const deps = { page: async () => form, limit: () => "", sleep: async () => {},
    submit: async () => ({ submitted: false }), verifiedSession: async () => null };
  const retryable = e => e.code === "login" && !e.needsHuman && /冷却后自动重试/.test(e.message);
  await assert.rejects(recoverPasswordSession(deps, credentials), retryable);
  await assert.rejects(recoverPasswordSession({ ...deps, submit: async () => { throw new Error("page reload"); } }, credentials), retryable);
  await assert.rejects(recoverPasswordSession({ ...deps, submit: async () => ({ submitted: true }) }, credentials), retryable);
  for (const text of ["登录异常，请联系客服解除", "账号或密码不正确"]) {
    await assert.rejects(recoverPasswordSession({ ...deps, page: async () => ({ ...form, passwordIssue: issue(text) }),
      submit: async () => assert.fail("must not submit when rejected") }, credentials), retryable);
  }
});

test("credentials never go to an unexpected host; platform limits and aborts stop recovery", async () => {
  const deps = { page: async () => ({ ...form, href: "https://example.org/login" }), limit: () => "", sleep: async () => {},
    submit: async () => assert.fail("must not submit"), verifiedSession: async () => null };
  await assert.rejects(recoverPasswordSession(deps, credentials), e => e.code === "login" && !e.needsHuman);
  await assert.rejects(recoverPasswordSession({ ...deps, page: async () => ({ ...form, passwordIssue: issue("请求过于频繁") }) }, credentials), e => e.code === "platform_limited" && !e.needsHuman);
  await assert.rejects(recoverPasswordSession({ ...deps, limit: () => "京东操作频繁" }, credentials), e => e.code === "platform_limited");
  await assert.rejects(recoverPasswordSession(deps, credentials, AbortSignal.abort()), e => e.code === "timeout");
  await assert.rejects(recoverPasswordSession({ ...deps, allowed: () => false }, credentials), e => e.code === "timeout");
});

test("a human login taking over the shop cancels the queued password submission", async () => {
  let allowed = true, reads = 0, submits = 0;
  await assert.rejects(recoverPasswordSession({
    allowed: () => allowed, limit: () => "", page: async () => ++reads === 1 ? { href: "about:blank" } : form,
    sleep: async () => { allowed = false; }, verifiedSession: async () => null,
    submit: async () => { submits++; return true; }
  }, credentials), e => e.code === "timeout");
  assert.equal(submits, 0);
});

test("working browser sessions never attempt password login; expired ones recollect after verified login", async () => {
  let reads = 0, logins = 0;
  const deps = { readDeal: async (cookies, _signal, hint) => {
    reads++; assert.equal(hint.credentials, undefined);
    if (cookies[0].value === "old") throw Object.assign(new Error("登录页"), { code: "login" });
    return { dealAmount: 88 };
  }, relogin: async () => { logins++; return jar("new"); } };
  await recoverBrowserSession(jar("working"), null, { credentials }, deps);
  assert.equal(logins, 0);
  const old = jar("old"), result = await recoverBrowserSession(old, null, { credentials }, deps);
  assert.equal(logins, 1); assert.equal(reads, 3); assert.equal(result.deal.dealAmount, 88);
  assert.equal(result.cookies[0].value, "new"); assert.equal(old[0].value, "old");
});

for (const code of ["platform_limited", "identity", "network"]) {
  test(`browser ${code} never triggers password login`, async () => {
    await assert.rejects(recoverBrowserSession(jar("old"), null, { credentials }, {
      readDeal: async () => { throw Object.assign(new Error(code), { code }); },
      relogin: async () => assert.fail("must not relogin")
    }), e => e.code === code);
  });
}

test("login cooldowns persist, skip all identity calls, preserve data, and release after human login", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "home-login-retry-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let time = Date.parse("2026-11-21T09:00:00+08:00"), pending, mode = "expired", identities = 0, recoveries = 0;
  const sessions = ["A", "B"].map(store => ({ store, authState: "ok", sessionGen: 1, cookies: jar(store) }));
  const deps = { storePath: path.join(dir, "board.json"), clock: () => time, now: () => "2026/11/21 09:00:00",
    loadOrg: async () => ["A", "B"].map(store => ({ store, login: "fixture", password: "secret-fixture", enabled: true })),
    listSessions: async () => sessions, listSamples: async () => [], claimOwner: async () => ({ ok: true }),
    markAuth: async () => {}, saveSample: async () => ({ saved: true }), track: task => { pending = task; },
    client: { fetchAccountIdentity: async cookies => { if(cookies[0].value === "A") identities++; return { shopName: cookies[0].value }; },
      recoverBrowserSession: async (_cookies, _signal, hint) => { recoveries++; assert.ok(hint.credentials);
        if (mode === "challenge") throw Object.assign(new Error("需要验证码"), { code: "login", needsHuman: true, loginAttempted: true });
        return { cookies: jar("A"), deal: { dealAmount: 100 } }; },
      fetchHome: async cookies => {
        if (cookies[0].value === "A" && mode === "expired") throw Object.assign(new Error("返回登录页"), { code: "login" });
        return { dealAmount: 100, paidAmount: 5, totalSpend: 5 };
      }
    }
  };
  let c = createLive2Collector({ ...deps, published: [{ shop: "A", liveAmount: 72, paidAmount: 4, capturedAt: "2026/11/21 08:50:00" }] });
  async function round() { await c.start(""); await pending; return (await c.board("")).records; }
  let rows = await round(), a = rows.find(r => r.shop === "A");
  assert.equal(a.loginRetryAt, time + 15*60000); assert.equal(a.liveAmount, 72);
  assert.equal(a.capturedAt, "2026/11/21 08:50:00"); assert.equal(a.loginFailures, 1);
  time += 10*60000; c = createLive2Collector(deps); rows = await round();
  assert.equal(identities, 1); assert.equal(recoveries, 0); assert.equal(rows.find(r=>r.shop==="B").online, true);
  time += 6*60000; sessions[0].authState = "login_expired"; mode = "challenge";
  rows = await round(); a = rows.find(r => r.shop === "A");
  assert.equal(a.loginNeedsHuman, true); assert.equal(recoveries, 1); assert.equal(a.loginFailures, 2);
  time += 120*60000; c = createLive2Collector(deps); await round(); assert.equal(recoveries, 1);
  sessions[0].sessionGen++; sessions[0].authState = "ok"; mode = "ok";
  rows = await round(); a = rows.find(r => r.shop === "A");
  assert.equal(a.online, true); assert.equal(a.loginNeedsHuman, undefined); assert.equal(a.loginRetryAt, undefined);
  const saved = fs.readFileSync(deps.storePath,"utf8"); assert.ok(!saved.includes("secret-fixture"));
});

test("an ambiguous legacy hold retries after cooldown and persists the new retry state", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "home-legacy-login-hold-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const storePath = path.join(dir, "board.json");
  const stamp = "2026/11/30 11:00:00";
  let time = Date.parse("2026-11-30T11:00:00+08:00");
  let pending, attempts = 0;
  const oldRetryAt = time + 60000;
  fs.writeFileSync(storePath, JSON.stringify({ records: [{
    shop: "A", loginExpired: true, liveAmount: 72, capturedAt: stamp,
    offlineReason: "京东要求验证或拒绝自动登录，请在服务器登录窗口处理",
    loginSessionVersion: "g:4", passwordAttemptedVersion: "g:4", loginFailures: 1,
    loginNeedsHuman: true, loginRetryAt: oldRetryAt
  }] }));
  const deps = { storePath, clock: () => time, now: () => stamp,
    loadOrg: async () => [{ store: "A", login: "fixture", password: "fixture", enabled: true }],
    listSessions: async () => [{ store: "A", sessionGen: 4, authState: "login_expired", cookies: jar("old") }],
    listSamples: async () => [], claimOwner: async () => ({ ok: true }), markAuth: async () => {},
    saveSample: async () => ({ saved: true }), track: task => { pending = task; },
    client: {
      recoverBrowserSession: async (_jar, _signal, hint) => {
        attempts++;
        await hint.beforeRelogin();
        if (attempts === 1) throw Object.assign(new Error("京东登录表单暂未就绪，冷却后自动重试"), { code: "login" });
        return { cookies: jar("new"), deal: { dealAmount: 100 } };
      },
      fetchHome: async () => ({ dealAmount: 100, paidAmount: 5, totalSpend: 5 })
    }
  };
  async function restartAndCollect() {
    const collector = createLive2Collector(deps);
    await collector.start("");
    await pending;
    return (await collector.board("")).records[0];
  }
  assert.equal((await restartAndCollect()).loginRetryAt, oldRetryAt);
  assert.equal(attempts, 0);
  time = oldRetryAt;
  const retry = await restartAndCollect();
  assert.equal(retry.loginNeedsHuman, false);
  assert.equal(retry.loginRetryAt, time + 30 * 60000);
  assert.equal(retry.liveAmount, 72);
  time = retry.loginRetryAt - 1;
  await restartAndCollect();
  assert.equal(attempts, 1);
  time++;
  const recovered = await restartAndCollect();
  assert.equal(attempts, 2);
  assert.equal(recovered.online, true);
  assert.equal(recovered.liveAmount, 100);
});

test("healthy shops run first and expired shops recover in bounded batches without starvation", async () => {
  let time = Date.parse("2026-11-21T09:00:00+08:00"), pending;
  const firstRoundStarted = time;
  const order = [], names = ["A", "B", "C", "D", "E", "healthy"];
  const sessions = names.map(store => ({ store, sessionGen: 1, authState: store === "healthy" ? "ok" : "login_expired", cookies: jar(store) }));
  const c = createLive2Collector({ storePath: "", concurrency: 1, clock: () => time, now: () => "2026/11/21 09:00:00",
    published: names.map(shop => ({ shop, loginExpired: shop !== "healthy", liveAmount: 50, capturedAt: "2026/11/21 08:50:00" })),
    loadOrg: async () => names.map(store => ({ store, enabled: true, login: "fixture", password: "secret-fixture" })),
    listSessions: async () => sessions, listSamples: async () => [], claimOwner: async () => ({ ok: true }), saveSample: async () => ({ saved: true }),
    track: task => { pending = task; }, client: {
      fetchHome: async () => { time += 30000; order.push("healthy"); return { dealAmount: 100, paidAmount: 10 }; },
      recoverBrowserSession: async (_jar, _signal, expected) => {
        if (!expected.takeReloginSlot()) throw Object.assign(new Error("登录失效，等待下一轮分批恢复"), { code: "login", recoveryDeferred: true });
        order.push(expected.store);
        time += 20000;
        throw Object.assign(new Error("需要验证码"), { code: "login", needsHuman: true, loginAttempted: true }); }
    }
  });
  await c.start(""); await pending; assert.deepEqual(order, ["healthy", "A", "B", "C"]);
  const waiting = (await c.board("")).records.find(r=>r.shop==="D");
  assert.match(waiting.offlineReason, /分批恢复/); assert.equal(waiting.liveAmount, 50);
  assert.equal(waiting.loginRetryAt, firstRoundStarted + 10*60000);
  // The scheduler measures ten minutes from round start. Recovery attempts make
  // the first round longer than the next; waiting shops still need their turn.
  time = firstRoundStarted + 10*60000; order.length=0;
  await c.start(""); await pending; assert.deepEqual(order, ["healthy", "D", "E"]);
});

test("newly expired sessions also share the per-round password limit", async () => {
  const names=["A","B","C","D","E"], logins=[];
  const firstRoundStarted = Date.parse("2026-11-21T09:00:00+08:00");
  let time = firstRoundStarted;
  let pending;
  const c=createLive2Collector({storePath:"", concurrency:3, clock:()=>time, now:()=>"2026/11/21 09:00:00",
    loadOrg:async()=>names.map(store=>({store,enabled:true,login:"fixture",password:"fixture"})),
    listSessions:async()=>names.map(store=>({store,authState:"ok",sessionGen:1,cookies:jar(store)})),
    listSamples:async()=>[],claimOwner:async()=>({ok:true}),saveSample:async()=>({saved:true}),track:task=>{pending=task;},
    client:{fetchAccountIdentity:async()=>{throw Object.assign(new Error("expired"),{code:"login"});},
      recoverBrowserSession:(cookies,signal,hint)=>recoverBrowserSession(cookies,signal,hint,{
        readDeal:async()=>{throw Object.assign(new Error("登录页"),{code:"login"});},
        relogin:async(_signal,expected)=>{time+=20000;logins.push(expected.store);throw Object.assign(new Error("需要验证码"),{code:"login",needsHuman:true});}
      }),fetchHome:async()=>assert.fail("no verified session")}
  });
  await c.start("");await pending;
  assert.equal(logins.length,3);
  const rows=(await c.board("")).records;
  assert.equal(rows.filter(r=>r.loginNeedsHuman).length,3);
  assert.equal(rows.filter(r=>/分批恢复/.test(r.offlineReason)).length,2);
  assert.ok(rows.filter(r=>/分批恢复/.test(r.offlineReason)).every(r=>r.loginRetryAt === firstRoundStarted + 10*60000));
  assert.ok(rows.every(r=>r.loginExpired));
});
