import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import express from "express";
import { resetSiteAcl, savePersonSiteAcl } from "../src/modules/people/site-acl.js";
import { createPerson, resetPeopleStore } from "../src/modules/people/store.js";
import { setDbMode, setPoolForTests } from "../src/modules/profile/auth.js";
import { hrRouter } from "../src/modules/hr/router.js";
import { importInterviews, resetHrStore } from "../src/modules/hr/store.js";

async function openHrApi(t, users = {}) {
  const identities = { owner: { username: "罗成", displayName: "罗成" }, ...users };
  const app = express();
  app.use(express.json());
  app.use("/api/hr", (req, _res, next) => {
    const key = req.headers["x-test-staff"];
    if (Object.hasOwn(identities, key)) req.user = identities[key];
    next();
  }, hrRouter);
  const server = await new Promise((resolve) => {
    const running = app.listen(0, "127.0.0.1", () => resolve(running));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/hr`;
  return (path, body, actor = "owner", method = body ? "POST" : "GET") => fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(actor ? { "X-Test-Staff": actor } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
}

test("面试批量导入校验整批、跳过重复并沿用待入职流程", async (t) => {
  setDbMode("memory");
  resetHrStore();
  const call = await openHrApi(t);
  const day = "2026-11-27";
  const rows = [
    { sourceRow: 5, candidateName: "测试甲", phone: "00000000001", position: "运营助理", attendance: "已到访",
      result: "待入职", expectedJoin: "2026-11-30", notificationResult: "11/30入职" },
    { sourceRow: 6, candidateName: "测试乙", phone: "00000000002", position: "运营助理", attendance: "已到访",
      result: "未通过", note: "示例说明" }
  ];
  assert.equal((await call("/interviews/import", { day, rows }, false)).status, 401);
  const invalid = await call("/interviews/import", { day, rows: [rows[0], { ...rows[1], expectedJoin: "2026-11-31" }] });
  assert.equal(invalid.status, 400);
  assert.match((await invalid.json()).error, /第 6 行.*预计入职时间/);
  assert.deepEqual((await (await call("/interviews")).json()).interviews, []);

  const results = await Promise.all(Array.from({ length: 2 }, async () => {
    const response = await call("/interviews/import", { day, rows });
    assert.equal(response.status, 201);
    return response.json();
  }));
  assert.equal(results.reduce((sum, row) => sum + row.imported, 0), 2);
  assert.equal(results.reduce((sum, row) => sum + row.skipped, 0), 2);
  assert.equal(results.reduce((sum, row) => sum + row.pending, 0), 1);
  const { interviews } = await (await call("/interviews")).json();
  assert.ok(interviews.every((row) => row.interviewAt === day));
  const failed = interviews.find((row) => row.candidateName === "测试乙");
  assert.equal(failed.result, "未通过");
  assert.equal(failed.note, rows[1].note);
  assert.equal((await (await call("/recruits")).json()).recruits[0].detail, rows[0].notificationResult);

  const edited = await call("/interviews/" + failed.id, { interviewAt: day + " 14:30" }, "owner", "PUT");
  assert.equal(edited.status, 200);
  assert.equal((await edited.json()).interview.interviewAt, day + " 14:30");
});

test("有招聘编辑权的同事可下载模板和导入，只读同事不能导入", async (t) => {
  setDbMode("memory");
  resetHrStore();
  resetPeopleStore();
  resetSiteAcl();
  t.after(() => { resetSiteAcl(); resetPeopleStore(); resetHrStore(); });
  const full = { edit: true };
  const readOnly = { enter: true };
  const users = {};
  for (const [key, name, cap] of [["editor", "测试招聘编辑", full], ["viewer", "测试招聘只读", readOnly]]) {
    const { person } = await createPerson({ name, username: key, department: "人事部" });
    assert.ok(person);
    const grant = await savePersonSiteAcl("罗成", name, { modules: { hr: { ...full, features: { "hr.recruit": cap } } } });
    assert.equal(grant.ok, true);
    users[key] = { username: key, displayName: name };
  }
  users.legacy = { username: "legacy-hr", department: "人事部" };
  users.outside = { username: "outside", department: "运营部" };
  const call = await openHrApi(t, users);
  const body = { day: "2026-12-03", rows: [{ candidateName: "授权导入测试" }] };
  assert.equal((await call("/interviews/template", undefined, false)).status, 401);
  assert.equal((await call("/interviews/import", body, "outside")).status, 403);
  assert.equal((await (await call("/interviews", undefined, "viewer")).json()).canImport, false);
  assert.equal((await call("/interviews/import", body, "viewer")).status, 403);
  assert.equal((await call("/interviews/template", undefined, "viewer")).status, 403);
  assert.equal((await (await call("/interviews", undefined, "legacy")).json()).canImport, true);
  assert.equal((await (await call("/interviews", undefined, "editor")).json()).canImport, true);
  const template = await call("/interviews/template", undefined, "editor");
  assert.equal(template.status, 200);
  assert.match(template.headers.get("content-type"), /spreadsheetml/);
  assert.match(template.headers.get("content-disposition"), /^attachment/);
  assert.equal(template.headers.get("cache-control"), "private, no-store");
  const expected = await readFile(new URL("../src/modules/hr/interview-template.xlsx", import.meta.url));
  assert.deepEqual(Buffer.from(await template.arrayBuffer()), expected);
  assert.equal((await call("/interviews/import", body, "editor")).status, 201);
});

test("面试批量写入失败时回滚，释放导入锁", async (t) => {
  resetHrStore();
  const actions = [];
  let inserts = 0;
  const connection = {
    async beginTransaction() { actions.push("begin"); },
    async query(sql) {
      if (sql.includes("GET_LOCK")) { actions.push("lock"); return [[{ acquired: 1 }]]; }
      if (sql.includes("RELEASE_LOCK")) { actions.push("unlock"); return [[{ released: 1 }]]; }
      if (sql.startsWith("SELECT")) return [[]];
      if (++inserts === 2) throw new Error("模拟第二条记录写入失败");
      return [{ insertId: 1 }];
    },
    async commit() { actions.push("commit"); },
    async rollback() { actions.push("rollback"); },
    release() { actions.push("release"); }
  };
  setPoolForTests({ async query() { return [[]]; }, async getConnection() { return connection; } });
  t.after(() => { setPoolForTests(null); setDbMode("memory"); resetHrStore(); });
  await assert.rejects(importInterviews({
    day: "2026-11-27",
    rows: [{ candidateName: "测试甲" }, { candidateName: "测试乙" }]
  }, "测试"), /模拟第二条记录写入失败/);
  assert.deepEqual(actions, ["begin", "lock", "rollback", "unlock", "release"]);
});
