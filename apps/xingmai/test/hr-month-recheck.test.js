import test from "node:test";
import assert from "node:assert/strict";
import { setPoolForTests } from "../src/modules/profile/auth.js";
import { createDingClient } from "../src/modules/hr/dingtalk.js";
import { monthRecheckStatus, monthlyPunchDates, recheckPreviousMonth, startMonthRecheck } from "../src/modules/hr/month-recheck.js";
import { latestSync, listLeaves, listPunches, recordSync, replaceDayPunches, resetHrStore, saveDingUsers } from "../src/modules/hr/store.js";
import { readStoredBoard, startScheduler, stopScheduler } from "../src/modules/hr/sync.js";

test("月结只接受已结束的有效月份，闰月按实际天数", () => {
  assert.equal(monthlyPunchDates("2026-11", "2026-12-01").length, 30);
  assert.equal(monthlyPunchDates("2024-02", "2024-03-01").at(-1), "2024-02-29");
  assert.deepEqual(monthlyPunchDates("2026-12", "2026-12-01"), []);
  assert.deepEqual(monthlyPunchDates("2026-13", "2026-12-01"), []);
});

test("月结首次回查30天，失败及空结果保留旧记录，重跑只补问题日期", async t => {
  resetHrStore();
  t.after(resetHrStore);
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-01T15:00+08:00") });
  const old = process.env.DINGTALK_CALLS;
  process.env.DINGTALK_CALLS = "daily";
  t.after(() => {
    if (old === undefined) delete process.env.DINGTALK_CALLS;
    else process.env.DINGTALK_CALLS = old;
  });
  const row = { personId: 91, dingtalkUserId: "employee", userName: "旧名称", department: "运营部",
    checkType: "OnDuty", timeResult: "Late", label: "迟到", checkAt: "2026-11-03 09:10", recordId: "prior" };
  await saveDingUsers([{ userId: "employee", name: "新名称", department: "后端组" }]);
  await replaceDayPunches("2026-11-03", ["employee"], [row]);
  await replaceDayPunches("2026-11-04", ["employee"], [row]);
  await replaceDayPunches("2026-11-05", ["departed"], [{ ...row, dingtalkUserId: "departed", recordId: "departed-prior" }]);
  let fault = true;
  const calls = [];
  const leaveCalls = [];
  const options = { client: {
    configured: () => true,
    async listAttendance(ids, date) {
      assert.deepEqual(ids, ["employee"]);
      calls.push(date);
      if (fault && date === "2026-11-03") throw Error("upstream failed");
      if (fault && date === "2026-11-04") return [];
      return [{ userId: "employee", id: "new", checkType: "OnDuty", timeResult: "Normal",
        userCheckTime: Date.parse(date + "T09:00:00+08:00") }];
    },
    async listLeaveStatus(ids, from, to) {
      leaveCalls.push([ids, from, to]);
      return [];
    }
  } };
  const first = startMonthRecheck("2026-11", options);
  assert.equal(startMonthRecheck("2026-11", options), first);
  await first;
  assert.equal(calls.length, 30);
  assert.equal((await listPunches({ date: "2026-11-03" }))[0].recordId, "prior");
  assert.equal((await listPunches({ date: "2026-11-04" }))[0].recordId, "prior");
  const partial = await monthRecheckStatus("2026-11");
  assert.equal(partial.status, "incomplete");
  assert.equal(partial.leaveStatus, "complete");
  assert.equal(partial.checkedDays, 28);
  assert.deepEqual(partial.failedDates, ["2026-11-03", "2026-11-04"]);
  const departed = (await readStoredBoard("2026-11-05")).boards.find(team => team.id === "total").punches;
  assert.ok(departed.some(row => row.recordId === "departed-prior"));

  fault = false;
  await startMonthRecheck("2026-11", options);
  assert.deepEqual(calls.slice(30), ["2026-11-03", "2026-11-04"]);
  const updated = (await listPunches({ date: "2026-11-03" }))[0];
  assert.equal(updated.recordId, "new");
  assert.equal(updated.personId, 91);
  assert.equal(updated.department, "运营部");
  assert.equal((await monthRecheckStatus("2026-11")).status, "complete");
  assert.equal(leaveCalls.length, 1);
  await startMonthRecheck("2026-11", options);
  assert.equal(calls.length, 32);
  await startMonthRecheck("2026-11", { ...options, date: "2026-11-05" });
  assert.deepEqual(calls.slice(32), ["2026-11-05"]);
  assert.equal(leaveCalls[1][1], Date.parse("2026-11-05T00:00:00+08:00"));
});

test("每月一号10点在每日任务后回查上月，已有30天打卡结果的月份只补查请假", async (t) => {
  resetHrStore();
  t.after(() => { stopScheduler(); resetHrStore(); });
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-12-01T09:59:00+08:00") });
  const old = process.env.DINGTALK_CALLS;
  process.env.DINGTALK_CALLS = "daily";
  t.after(() => {
    if (old === undefined) delete process.env.DINGTALK_CALLS;
    else process.env.DINGTALK_CALLS = old;
  });
  const month = "2026-11";
  await saveDingUsers([{ userId: "one", userName: "排假测试", department: "技术部" }]);
  for (const date of monthlyPunchDates(month)) await recordSync(`punch-recheck:${date}`, date, true, "已有打卡结果");
  await recordSync(`punch-month:${month}`, month, true, "已有打卡回查结果");
  await recordSync("directory", "2026-12-01", true, "已同步通讯录");
  await recordSync("attendance-leave", "2026-11-30", true, "昨日请假已同步");
  const before = await monthRecheckStatus(month);
  assert.equal(before.checkedDays, 30);
  assert.equal(before.punchStatus, "complete");
  assert.equal(before.leaveStatus, "waiting");

  const leaveCalls = [];
  const punchCalls = [];
  const calls = [];
  const monthStart = Date.parse("2026-11-01T00:00:00+08:00");
  let fail = true;
  const client = {
    configured: () => true,
    async listAttendance(_ids, date) { punchCalls.push(date); calls.push("打卡"); return []; },
    async listLeaveStatus(ids, from, to) {
      leaveCalls.push({ ids, from, to, at: Date.now() });
      calls.push(from === monthStart ? "月度请假" : "日常请假");
      if (from !== monthStart) return [];
      if (fail) throw new Error("模拟一次网络失败");
      return [{ userid: "one", leave_code: "personal", leave_name: "事假",
        start_time: Date.parse("2026-11-02T09:00:00+08:00"), end_time: Date.parse("2026-11-02T18:00:00+08:00") }];
    },
    async listVacationTypes() { return []; }
  };
  let finished;
  startScheduler(client, { requireMysql: false, afterDaily: (options) => { finished = recheckPreviousMonth(options); return finished; } });
  const drain = () => new Promise(resolve => setImmediate(resolve));
  await drain();
  t.mock.timers.tick(59_999);
  await drain();
  assert.deepEqual(calls, []);
  t.mock.timers.tick(1);
  await drain();
  await finished;
  assert.deepEqual(calls, ["打卡", "打卡", "日常请假", "月度请假"]);
  assert.deepEqual(punchCalls, ["2026-12-01", "2026-11-30"]);
  assert.equal(leaveCalls[0].from, Date.parse("2026-11-30T00:00:00+08:00"));
  assert.deepEqual(leaveCalls[1], { ids: ["one"], from: monthStart,
    to: Date.parse("2026-11-30T23:59:59.999+08:00"), at: Date.parse("2026-12-01T10:00:00+08:00") });
  assert.equal((await monthRecheckStatus(month)).leaveStatus, "incomplete");
  await recheckPreviousMonth({ today: "2026-12-01", client });
  assert.equal(leaveCalls.length, 2);
  stopScheduler();

  fail = false;
  t.mock.timers.setTime(Date.parse("2026-12-02T10:00:00+08:00"));
  await recheckPreviousMonth({ today: "2026-12-02", client });
  assert.deepEqual(punchCalls, ["2026-12-01", "2026-11-30"]);
  assert.equal(leaveCalls.length, 3);
  assert.equal((await monthRecheckStatus(month)).status, "complete");
  assert.equal((await listLeaves({ date: "2026-11-02" }))[0].leaveName, "事假");
  assert.equal((await readStoredBoard("2026-11-02")).board.leave, 1);
  assert.equal((await latestSync(`punch-month:${month}`)).message, "已有打卡回查结果");

  t.mock.timers.setTime(Date.parse("2027-01-01T10:00:00+08:00"));
  await recheckPreviousMonth({ today: "2027-01-01", client });
  assert.equal(punchCalls.length, 33);
  assert.equal(punchCalls[2], "2026-12-01");
  assert.equal(punchCalls.at(-1), "2026-12-31");
  assert.equal((await monthRecheckStatus("2026-12")).status, "complete");
  await recheckPreviousMonth({ today: "2027-01-01", client });
  assert.equal(leaveCalls.length, 4);
});

test("MySQL 当天记录替换在写入失败时回滚，保留原记录", async t => {
  resetHrStore();
  const actions = [];
  const connection = {
    async beginTransaction() { actions.push("begin"); },
    async query(sql) {
      if (sql.startsWith("DELETE")) actions.push("delete");
      else {
        actions.push("insert");
        throw Error("insert failure");
      }
    },
    async commit() { actions.push("commit"); },
    async rollback() { actions.push("rollback"); },
    release() { actions.push("release"); }
  };
  setPoolForTests({ async query() { return [[]]; }, async getConnection() { return connection; } });
  t.after(() => { setPoolForTests(null); resetHrStore(); });
  await assert.rejects(replaceDayPunches("2026-11-10", ["employee"], [{ dingtalkUserId: "employee" }]), /insert failure/);
  assert.deepEqual(actions, ["begin", "delete", "insert", "rollback", "release"]);
});

test("整月请假会读取第20页之后的记录，分页异常会报错", async () => {
  resetHrStore();
  let stalled = false;
  const client = createDingClient({
    env: { DINGTALK_CALLS: "daily", DINGTALK_CORP_ID: "test", DINGTALK_CLIENT_ID: "test", DINGTALK_CLIENT_SECRET: "test" },
    scheduled: true,
    async fetchImpl(url, request) {
      if (url.startsWith("https://api.dingtalk.com")) return Response.json({ accessToken: "test" });
      const { offset } = JSON.parse(request.body);
      return Response.json({ errcode: 0, result: { has_more: offset < 440, leave_status: stalled ? [] : [{ offset }] } });
    }
  });
  const rows = await client.listLeaveStatus(["one"], 1, 2);
  assert.equal(rows.length, 23);
  assert.equal(rows.at(-1).offset, 440);
  stalled = true;
  await assert.rejects(client.listLeaveStatus(["one"], 1, 2), /分页未完整返回/);
});
