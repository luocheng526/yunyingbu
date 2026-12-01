import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createApp } from "../src/app.js";
import { createPerson, listPeople, patchPerson } from "../src/modules/people/store.js";
import { hydrateFromMysql, resetStoreForTests, setPoolForTests } from "../src/modules/profile/auth.js";

const server = createApp().listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
after(() => server.close());
const base = `http://127.0.0.1:${server.address().port}`;
const password = "TestDeviceSession2026";

async function login(username, ip, loginPassword = password) {
  const response = await fetch(base + "/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Real-IP": ip,
      "X-Forwarded-For": "192.0.2.100, " + ip
    },
    body: JSON.stringify({ username, password: loginPassword })
  });
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie").split(";")[0];
}

function sessions(cookie, suffix = "") {
  return fetch(base + "/api/profile/sessions" + suffix, { headers: { Cookie: cookie } });
}

test("login devices enforce roster scope and keep other session credentials private", async () => {
  resetStoreForTests();
  for (const person of [
    { name: "测试甲经理", username: "device-lead-a", role: "经理", lineManager: "测试甲经理" },
    { name: "测试乙经理", username: "device-lead-b", role: "经理", lineManager: "测试乙经理" },
    { name: "测试甲主管", username: "device-supervisor", role: "主管", lineManager: "测试甲经理", supervisor: "测试甲主管" },
    { name: "测试甲员工", username: "device-member-a", role: "运营", lineManager: "测试甲经理", supervisor: "测试甲主管" },
    { name: "测试乙员工", username: "device-member-b", role: "运营", lineManager: "测试乙经理" }
  ]) {
    assert.equal((await createPerson({ ...person, password })).ok, true);
  }
  const owner = await login("luocheng", "192.0.2.1", "ChangeMe123!");
  const lead = await login("device-lead-a", "192.0.2.2");
  const otherLead = await login("device-lead-b", "192.0.2.3");
  const supervisor = await login("device-supervisor", "192.0.2.4");
  const member = await login("device-member-a", "2001:db8:1::21");
  await login("device-member-b", "::ffff:192.0.2.6");

  assert.equal((await sessions("", "/managed")).status, 401);
  assert.equal((await sessions(member, "/managed?scope=all")).status, 403);
  assert.equal((await sessions(supervisor, "/managed")).status, 403);

  const all = await sessions(owner, "/managed");
  assert.equal(all.status, 200);
  assert.equal(all.headers.get("cache-control"), "private, no-store");
  const allData = await all.json();
  assert.equal(allData.scope, "all");
  assert.equal(allData.items.length, 6);
  assert.ok(allData.items.every((row) => !("sid" in row) && !("username" in row)));

  const team = await sessions(lead, "/managed?scope=all&username=device-member-b");
  assert.equal(team.status, 200);
  const teamData = await team.json();
  assert.equal(teamData.scope, "team");
  assert.deepEqual(teamData.items.map((row) => row.name).sort(), ["测试甲主管", "测试甲员工"].sort());
  assert.equal(teamData.items.find((row) => row.name === "测试甲员工").ip, "2001:db8:1::21");
  const own = await (await sessions(member)).json();
  assert.equal(own.items[0].ip, "2001:db8:1::21");
  const otherTeam = await (await sessions(otherLead, "/managed")).json();
  assert.deepEqual(otherTeam.items.map((row) => [row.name, row.ip]), [["测试乙员工", "192.0.2.6"]]);

  const forbiddenDelete = await fetch(base + "/api/profile/sessions/" + own.currentSid, {
    method: "DELETE", headers: { Cookie: lead }
  });
  assert.equal(forbiddenDelete.status, 404);
  const leadRecord = listPeople().find((row) => row.username === "device-lead-a");
  assert.equal((await patchPerson(leadRecord.id, { status: "离职" })).ok, true);
  assert.equal((await sessions(lead, "/managed")).status, 403);
});

test("session hydration retains every active login and attaches device details", async () => {
  resetStoreForTests();
  const now = Date.now();
  const rows = Array.from({ length: 12 }, (_, index) => ({
    sid: "restored-" + index, username: "罗成", created_at: now - index, expires_at: now + 60_000
  }));
  setPoolForTests({
    async query(sql) {
      if (/^SELECT sid, username, created_at, expires_at/.test(sql)) return [rows];
      if (/^SELECT sid, ua, ip, device, city/.test(sql)) {
        return [rows.map(({ sid }) => ({ sid, ip: "192.0.2.44", device: "Windows · Chrome" }))];
      }
      if (/^INSERT INTO xm_users/.test(sql)) return [{ affectedRows: 1 }];
      if (/^SELECT /.test(sql) || /^CREATE TABLE /.test(sql) || sql === "DELETE FROM xm_sessions WHERE expires_at < ?") {
        return [[]];
      }
      assert.fail("Unexpected SQL: " + sql);
    }
  });
  try {
    await hydrateFromMysql();
    const result = await sessions("mk_sid=restored-11", "/managed");
    assert.equal(result.status, 200);
    const data = await result.json();
    assert.equal(data.items.length, rows.length);
    assert.ok(data.items.every((row) => row.ip === "192.0.2.44"));
  } finally {
    resetStoreForTests();
  }
});
