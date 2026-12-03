import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { setDbMode, setPoolForTests } from "../src/modules/profile/auth.js";
import { hrRouter } from "../src/modules/hr/router.js";
import { importInterviews, resetHrStore } from "../src/modules/hr/store.js";

test("面试批量导入校验整批、跳过重复并沿用待入职流程", async (t) => {
  setDbMode("memory");
  resetHrStore();
  const app = express();
  app.use(express.json());
  app.use("/api/hr", (req, _res, next) => {
    if (req.headers["x-test-staff"]) req.user = { username: "罗成", displayName: "罗成" };
    next();
  }, hrRouter);
  const server = await new Promise((resolve) => {
    const running = app.listen(0, "127.0.0.1", () => resolve(running));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/hr`;
  const call = (path, body, auth = true, method = body ? "POST" : "GET") => fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(auth ? { "X-Test-Staff": "1" } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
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

  const edited = await call("/interviews/" + failed.id, { interviewAt: day + " 14:30" }, true, "PUT");
  assert.equal(edited.status, 200);
  assert.equal((await edited.json()).interview.interviewAt, day + " 14:30");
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
