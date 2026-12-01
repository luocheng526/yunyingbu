import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../src/app.js";
import { createPerson, patchPerson } from "../src/modules/people/store.js";
import {
  addUserForTests, resetStoreForTests, setLoginDeviceRuleStoreForTests, setLoginDeviceVerifierForTests
} from "../src/modules/profile/auth.js";
import {
  createLoginDeviceVerifier, deviceVerificationPolicy, loginSmtpEndpoint, makeLoginDeviceToken
} from "../src/modules/profile/login-device-verification.js";
import { createLoginDeviceRulesStore } from "../src/modules/profile/login-device-rules.js";

const server = createApp().listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
after(() => server.close());
const base = `http://127.0.0.1:${server.address().port}`;
const password = "TestDeviceVerification2026!";

test("team rollout protects only selected managers and their protected staff", () => {
  const people = [
    { id: 1, name: "甲经理", username: "manager-a", status: "在职", role: "经理" },
    { id: 2, name: "乙经理", username: "manager-b", status: "在职", role: "经理" }
  ];
  const env = {
    LOGIN_DEVICE_VERIFICATION_ENABLED: "0",
    LOGIN_DEVICE_VERIFICATION_TEAM_SCOPE: "甲经理, 乙经理 ",
    LOGIN_DEVICE_VERIFICATION_FROM: "system@example.com",
    LOGIN_DEVICE_VERIFICATION_RECIPIENTS: JSON.stringify({
      "manager-a": "a@example.com",
      "manager-b": "b@example.com"
    })
  };
  function policy(person, override = env) {
    return deviceVerificationPolicy({
      person, people, username: person?.username || "罗成", owner: !person, roleOf: (row) => row.role
    }, override);
  }
  const supervisor = { id: 3, username: "supervisor", role: "主管", lineManager: "乙经理" };
  assert.equal(policy(people[0]).recipient, "a@example.com");
  assert.equal(policy(people[1]).recipient, "b@example.com");
  assert.equal(policy(supervisor).recipient, "b@example.com");
  assert.equal(policy({ ...supervisor, lineManager: "罗成" }), null);
  assert.equal(policy({ ...supervisor, role: "运营" }), null);
  assert.equal(policy(null), null);
  assert.equal(policy(null, { ...env, LOGIN_DEVICE_VERIFICATION_ENABLED: "1" }), null);
  assert.equal(policy(supervisor, { ...env, LOGIN_DEVICE_VERIFICATION_TEAM_SCOPE: "" }), null);
  assert.throws(() => policy(supervisor, { ...env, LOGIN_DEVICE_VERIFICATION_RECIPIENTS: "{}" }), { status: 503 });
});

test("login verification accepts encrypted SMTP endpoints without embedded credentials", () => {
  assert.deepEqual(loginSmtpEndpoint(""), { protocol: "smtps", url: "smtps://smtp.qq.com:465" });
  assert.deepEqual(loginSmtpEndpoint("smtp://smtp.qq.com:587"), { protocol: "smtp", url: "smtp://smtp.qq.com:587" });
  assert.deepEqual(loginSmtpEndpoint("smtps://smtpdm.aliyun.com:465"), {
    protocol: "smtps", url: "smtps://smtpdm.aliyun.com:465"
  });
  for (const endpoint of ["http://smtp.qq.com", "smtp:smtp.qq.com", "smtps://user:password@smtp.qq.com:465", "smtp://smtp.qq.com:587/?secret=sample"]) {
    assert.throws(() => loginSmtpEndpoint(endpoint));
  }
});

function login(username, body = {}, cookie = "", secure = true) {
  return fetch(base + "/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-Proto": secure ? "https" : "http",
      "X-Real-IP": "192.0.2.11",
      "User-Agent": "Windows Chrome/140.0",
      Cookie: cookie
    },
    body: JSON.stringify({ username, password, ...body })
  });
}

test("new-device login sends codes to the roster manager or owner and scopes trust by browser and account", async () => {
  resetStoreForTests();
  addUserForTests({ username: "罗成", password, email: "profile-editable@example.com" });
  const manager = await createPerson({ name: "验证经理", username: "verification-lead", role: "经理", lineManager: "验证经理", password });
  const supervisor = await createPerson({ name: "验证主管", username: "verification-supervisor", role: "主管", lineManager: "验证经理", password });
  const operator = await createPerson({ name: "验证运营", username: "verification-worker", role: "运营", lineManager: "验证经理", password });
  assert.ok(manager.ok && supervisor.ok && operator.ok);
  const config = {
    LOGIN_DEVICE_VERIFICATION_ENABLED: "1",
    LOGIN_DEVICE_VERIFICATION_FROM: "site@example.com",
    LOGIN_DEVICE_VERIFICATION_RECIPIENTS: JSON.stringify({
      "罗成": "owner@example.com", "verification-lead": "manager@example.com"
    })
  };
  const previous = Object.fromEntries(Object.keys(config).map((key) => [key, process.env[key]]));
  Object.assign(process.env, config);
  const sent = [];
  const trusted = new Map();
  let time = Date.now();
  setLoginDeviceRuleStoreForTests({ async required() { return false; } });
  setLoginDeviceVerifierForTests(createLoginDeviceVerifier({
    now: () => time,
    async sendCode(message) { sent.push(message); },
    async findTrusted(key, token, now) { return trusted.get(key + token) > now; },
    async saveTrusted(key, token, expires) { trusted.set(key + token, expires); }
  }));
  try {
    assert.equal((await login("verification-supervisor", { password: "wrong" })).status, 401);
    assert.equal((await login("verification-supervisor", {}, "", false)).status, 400);
    assert.equal(sent.length, 0);
    assert.equal((await login("verification-worker")).status, 200);
    const first = await login("verification-supervisor");
    assert.equal(first.status, 202);
    const cookieHeader = first.headers.get("set-cookie");
    assert.match(cookieHeader, /^mk_login_device=/);
    assert.match(cookieHeader, /HttpOnly/);
    assert.match(cookieHeader, /Secure/);
    assert.doesNotMatch(cookieHeader, /mk_sid=/);
    const cookie = cookieHeader.split(";")[0];
    const challenge = await first.json();
    assert.equal(challenge.verificationRequired, true);
    assert.equal(challenge.recipientType, "manager");
    assert.equal(challenge.code, undefined);
    assert.equal(challenge.recipient, undefined);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].recipient, "manager@example.com");

    const data = { challengeId: challenge.challengeId, code: sent[0].code };
    assert.equal((await login("verification-supervisor", data)).status, 400);
    assert.equal((await login("verification-supervisor", {}, cookie)).status, 429);
    const wrongCode = sent[0].code === "000000" ? "999999" : "000000";
    assert.equal((await login("verification-supervisor", { ...data, code: wrongCode }, cookie)).status, 400);
    assert.equal((await login("verification-supervisor", { ...data, password: "wrong" }, cookie)).status, 401);
    const completed = await login("verification-supervisor", data, cookie);
    assert.equal(completed.status, 200);
    assert.match(completed.headers.get("set-cookie"), /^mk_sid=/);
    assert.equal((await login("verification-supervisor", data, cookie)).status, 400);
    assert.equal((await login("verification-supervisor", {}, cookie)).status, 200);
    assert.equal(sent.length, 1);

    const owner = await login("luocheng", {}, cookie);
    assert.equal(owner.status, 202);
    assert.equal((await owner.json()).recipientType, "self");
    assert.equal(sent[1].recipient, "owner@example.com");
    const lead = await login("verification-lead", {}, cookie);
    assert.equal(lead.status, 202);
    assert.equal(sent[2].recipient, "manager@example.com");

    time += 61_000;
    const differentBrowser = await login("verification-supervisor");
    assert.equal(differentBrowser.status, 202);
    assert.equal(sent.length, 4);
    assert.equal((await patchPerson(manager.person.id, { status: "离职" })).ok, true);
    assert.equal((await login("verification-supervisor", {}, cookie)).status, 503);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetStoreForTests();
  }
});

test("owner can add team and member verification rules without expanding the rollout", async () => {
  resetStoreForTests();
  const fixtures = [
    { name: "规则甲经理", username: "rules-lead-a", role: "经理", lineManager: "规则甲经理" },
    { name: "规则乙经理", username: "rules-lead-b", role: "经理", lineManager: "规则乙经理" },
    { name: "范围外经理", username: "rules-lead-out", role: "经理", lineManager: "范围外经理" },
    { name: "规则甲储备", username: "rules-reserve-a", role: "储备", lineManager: "规则甲经理" },
    { name: "规则乙储备", username: "rules-reserve-b", role: "储备", lineManager: "规则乙经理" },
    { name: "范围外储备", username: "rules-reserve-out", role: "储备", lineManager: "范围外经理" }
  ];
  for (const person of fixtures) {
    const result = await createPerson({ ...person, password });
    assert.equal(result.ok, true);
    person.id = String(result.person.id);
  }
  const config = {
    LOGIN_DEVICE_VERIFICATION_ENABLED: "0",
    LOGIN_DEVICE_VERIFICATION_TEAM_SCOPE: "规则甲经理,规则乙经理",
    LOGIN_DEVICE_VERIFICATION_FROM: "site@example.com",
    LOGIN_DEVICE_VERIFICATION_RECIPIENTS: JSON.stringify({
      "rules-lead-a": "manager-a@example.com", "rules-lead-b": "manager-b@example.com"
    })
  };
  const previous = Object.fromEntries(Object.keys(config).map((key) => [key, process.env[key]]));
  Object.assign(process.env, config);
  const rules = new Map();
  setLoginDeviceRuleStoreForTests(createLoginDeviceRulesStore(async (sql, params) => {
    if (sql.startsWith("SELECT kind")) return [[...rules.values()]];
    if (sql.startsWith("SELECT 1")) return [[
      rules.has("person:" + params[0]) || rules.has("role:" + params[1]) ? { enabled: 1 } : null
    ].filter(Boolean)];
    const [kind, key] = params;
    if (sql.startsWith("INSERT")) rules.set(kind + ":" + key, { kind, rule_key: key });
    else if (sql.startsWith("DELETE")) rules.delete(kind + ":" + key);
    else assert.fail("Unexpected rules query");
    return [{ affectedRows: 1 }];
  }));
  const sent = [];
  let time = Date.now();
  setLoginDeviceVerifierForTests(createLoginDeviceVerifier({
    now: () => time,
    async sendCode(details) { sent.push(details); },
    async findTrusted() { return false; },
    async saveTrusted() {}
  }));
  const cookie = (response) => response.headers.get("set-cookie").split(";")[0];
  function settings(session, update) {
    return fetch(base + "/api/profile/login-device-rules", {
      headers: { Cookie: session, "Content-Type": "application/json" },
      method: update ? "PATCH" : "GET", body: update ? JSON.stringify(update) : undefined
    });
  }
  try {
    const owner = cookie(await login("luocheng", { password: "ChangeMe123!" }));
    const employee = await login("rules-reserve-a");
    assert.equal(employee.status, 200);
    assert.equal((await settings(cookie(employee))).status, 403);
    assert.equal((await settings(cookie(employee), { kind: "person", id: fixtures[3].id, enabled: true })).status, 403);
    const read = await settings(owner);
    assert.equal(read.status, 200);
    assert.equal(read.headers.get("cache-control"), "private, no-store");
    const visible = await read.json();
    assert.deepEqual(visible.teams.map((team) => team.name).sort(), ["规则甲经理", "规则乙经理"].sort());
    assert.ok(visible.people.every((person) => !("password" in person) && !("email" in person)));
    assert.equal((await settings(owner, { kind: "person", id: fixtures[5].id, enabled: true })).status, 400);
    assert.equal((await settings(owner, { kind: "role", team: "范围外经理", role: "储备", enabled: true })).status, 400);

    const role = { kind: "role", team: "规则甲经理", role: "储备", enabled: true };
    assert.equal((await settings(owner, role)).status, 200);
    assert.equal((await login("rules-reserve-a")).status, 202);
    assert.equal(sent.at(-1).recipient, "manager-a@example.com");
    assert.equal((await login("rules-reserve-b")).status, 200);
    assert.equal((await login("rules-reserve-out")).status, 200);
    const person = { kind: "person", id: fixtures[4].id, enabled: true };
    assert.equal((await settings(owner, person)).status, 200);
    assert.equal((await login("rules-reserve-b")).status, 202);
    assert.equal(sent.at(-1).recipient, "manager-b@example.com");
    assert.equal((await login("rules-lead-b")).status, 202);
    assert.equal(sent.at(-1).recipient, "manager-b@example.com");
    const overlappingPerson = { kind: "person", id: fixtures[3].id, enabled: true };
    assert.equal((await settings(owner, overlappingPerson)).status, 200);
    assert.equal((await settings(owner, { ...role, enabled: false })).status, 200);
    time += 61_000;
    assert.equal((await login("rules-reserve-a")).status, 202);
    assert.equal(sent.at(-1).recipient, "manager-a@example.com");
    assert.equal((await settings(owner, { ...overlappingPerson, enabled: false })).status, 200);
    assert.equal((await settings(owner, { ...person, enabled: false })).status, 200);
    assert.equal((await login("rules-reserve-a")).status, 200);
    assert.equal((await login("rules-reserve-b")).status, 200);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    resetStoreForTests();
  }
});

test("mail failure, expiry and excessive attempts cannot create a trusted device", async () => {
  let time = 1_000_000;
  let code;
  let writes = 0;
  let fail = true;
  const verifier = createLoginDeviceVerifier({
    now: () => time,
    async findTrusted() { return false; },
    async saveTrusted() { writes += 1; },
    async sendCode(details) {
      if (fail) throw new Error("relay unavailable");
      code = details.code;
    }
  });
  const policy = { key: "test-policy", from: "site@example.com", recipient: "manager@example.com" };
  const token = makeLoginDeviceToken();
  await assert.rejects(verifier.begin(policy, token, "test-user"), { status: 503 });
  fail = false;
  time += 61_000;
  const expired = await verifier.begin(policy, token, "test-user");
  time += 300_001;
  await assert.rejects(verifier.verify(policy, token, expired.challengeId, code), { status: 400 });

  const attempts = await verifier.begin(policy, token, "test-user");
  const wrongCode = code === "000000" ? "999999" : "000000";
  for (let count = 0; count < 4; count++) {
    await assert.rejects(verifier.verify(policy, token, attempts.challengeId, wrongCode), { status: 400 });
  }
  await assert.rejects(verifier.verify(policy, token, attempts.challengeId, wrongCode), { status: 429 });
  await assert.rejects(verifier.verify(policy, token, attempts.challengeId, code), { status: 400 });
  assert.equal(writes, 0);
});
