import test from "node:test";
import assert from "node:assert/strict";
import { setPoolForTests } from "../src/modules/profile/auth.js";
import { createDingClient } from "../src/modules/hr/dingtalk.js";
import { startDingStream } from "../src/modules/hr/stream.js";
import { pullLeaves, readStoredBoard, startScheduler, stopScheduler, syncScheduledLeaves } from "../src/modules/hr/sync.js";
import { createStaff, latestSync, listLeaves, listPunches, listQuotas, readEffortMonth, readHrHome, recordSync, replaceDayPunches, replaceLeavesInRange, replaceQuotas, resetHrStore, saveDingUsers, saveEffortMonth } from "../src/modules/hr/store.js";

test("定向审批同步只拉相关员工，保留其他员工请假和已存调休余额", async () => {
  resetHrStore();
  const day = "2026-11-27";
  const startAt = day + " 09:00";
  const endAt = day + " 18:00";
  await saveDingUsers([{ userId: "first" }, { userId: "second" }]);
  await replaceLeavesInRange(["first", "second"], startAt, endAt, [
    { dingtalkUserId: "first", startAt, endAt, recordKey: "old-first" },
    { dingtalkUserId: "second", startAt, endAt, recordKey: "other-employee" }
  ]);
  await replaceQuotas([{ personId: 2, leaveCode: "comp", leaveName: "调休", balanceHours: 12 }]);
  const calls = [];
  const client = {
    configured: () => true,
    async listLeaveStatus(userIds) {
      calls.push(["leave", userIds]);
      return userIds.includes("first") ? [{
        userid: "first", leave_code: "comp",
        start_time: Date.parse(day + "T09:00+08:00"), end_time: Date.parse(day + "T18:00+08:00")
      }] : [];
    },
    async listVacationTypes(userId) {
      calls.push(["types", userId]);
      return [{ leave_code: "comp", leave_name: "调休" }];
    },
    async listVacationQuota(_operator, _code, userIds) {
      calls.push(["quota", userIds]);
      return [];
    }
  };

  await pullLeaves(day, day, client, { userIds: ["first", "unknown"] });
  assert.deepEqual(calls, [["leave", ["first"]], ["types", "first"]]);
  const leaves = await listLeaves();
  assert.equal(leaves.find((row) => row.dingtalkUserId === "first").leaveName, "调休");
  assert.equal(leaves.find((row) => row.dingtalkUserId === "second").recordKey, "other-employee");
  assert.equal((await listQuotas())[0].balanceHours, 12);
  await pullLeaves(day, day, client, { userIds: ["unknown"] });
  await pullLeaves(day, day, client);
  assert.deepEqual(calls.slice(2), [["leave", ["first", "second"]], ["quota", ["first", "second"]]]);
});

test("定时请假同步补齐最近两周，随后覆盖昨天和今天，同日只查询一次", async () => {
  resetHrStore();
  const today = "2026-12-01";
  const tomorrow = "2026-12-02";
  const name = "请假同步测试员工";
  await saveDingUsers([{ userId: "one", userName: name, department: "技术部" }]);
  const staff = await createStaff({ name, dingtalkUserId: "one", department: "技术部" }, "测试", { rosterActor: "罗成" });
  await replaceLeavesInRange(["one"], "2026-11-17 00:00", "2026-11-17 23:59", [
    { dingtalkUserId: "one", startAt: "2026-11-17 09:00", endAt: "2026-11-17 18:00", recordKey: "older-record" }
  ]);
  const calls = [];
  const client = {
    configured: () => true,
    async listLeaveStatus(ids, from, to) {
      calls.push([ids, from, to]);
      if (calls.length > 1) throw new Error("模拟钉钉读取失败");
      return [{ userid: "one", leave_code: "comp", leave_name: "调休",
        start_time: Date.parse(`${today}T09:00:00+08:00`), end_time: Date.parse(`${today}T18:00:00+08:00`) }];
    },
    async listVacationTypes() { return []; },
    async listVacationQuota() { assert.fail("定时请假任务不需要查询余额"); }
  };

  await syncScheduledLeaves(today, client);
  await syncScheduledLeaves(today, client);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(0, 2), [["one"], Date.parse("2026-11-18T00:00:00+08:00")]);
  assert.equal((await listLeaves({ date: today }))[0].personId, staff.orgPersonId);
  assert.equal((await listLeaves({ date: "2026-11-17" }))[0].recordKey, "older-record");
  assert.equal(Boolean((await latestSync("attendance-leave")).ok), true);
  assert.equal((await readStoredBoard(today)).saved, true);

  await syncScheduledLeaves(tomorrow, client);
  await syncScheduledLeaves(tomorrow, client);
  assert.equal(calls[1][1], Date.parse(`${today}T00:00:00+08:00`));
  assert.equal(calls.length, 2);
  assert.equal(Boolean((await latestSync("attendance-leave")).ok), false);
  assert.equal((await listLeaves({ date: today }))[0].leaveName, "调休");
});

test("请假写入失败时回滚整个替换", async (t) => {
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
  const startAt = "2026-12-01 09:00";
  const endAt = "2026-12-01 18:00";
  await assert.rejects(replaceLeavesInRange(["employee"], startAt, endAt,
    [{ dingtalkUserId: "employee", recordKey: "one", startAt, endAt }], { clearUnattributed: false }), /insert failure/);
  assert.deepEqual(actions, ["begin", "delete", "insert", "rollback", "release"]);
});

test("服务重启时先等 MySQL，按持久化记录跳过已完成的当天同步", async (t) => {
  resetHrStore();
  const prior = process.env.DINGTALK_CALLS;
  process.env.DINGTALK_CALLS = "daily";
  t.after(() => {
    stopScheduler();
    setPoolForTests(null);
    resetHrStore();
    if (prior === undefined) delete process.env.DINGTALK_CALLS;
    else process.env.DINGTALK_CALLS = prior;
  });
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-12-01T15:09:53+08:00") });
  const external = [];
  const client = {
    configured: () => true,
    async listUsers() { external.push("通讯录"); return []; },
    async listAttendance() { external.push("打卡"); return []; },
    async listLeaveStatus() { external.push("请假"); return []; }
  };
  let completedTicks = 0;
  startScheduler(client, { afterDaily: () => { completedTicks += 1; } });
  const drain = () => new Promise(resolve => setImmediate(resolve));
  await drain();
  assert.deepEqual(external, []);
  assert.equal(completedTicks, 0);

  const persisted = new Map([
    ["today", "2026-12-01"], ["daily", "2026-11-30"], ["attendance-leave", "2026-12-01"],
    ["effort", "2026-11-30"], ["effort-month", "2026-11"]
  ]);
  const reads = [];
  setPoolForTests({ async query(sql, [kind] = []) {
    if (!sql.includes("SELECT * FROM hr_sync_runs WHERE run_kind")) return [[]];
    reads.push(kind);
    const date = persisted.get(kind);
    return [date ? [{ run_kind: kind, work_date: date, ok_flag: 1 }] : []];
  } });
  t.mock.timers.tick(1000);
  await drain();
  assert.deepEqual(reads, ["today", "daily", "attendance-leave", "daily", "effort", "effort-month"]);
  assert.deepEqual(external, []);
  assert.equal(completedTicks, 1);
});

test("重新启动后补拉已失败的考勤，通讯录出错时用缓存，空结果不会清除打卡", async (t) => {
  resetHrStore();
  const prior = process.env.DINGTALK_CALLS;
  process.env.DINGTALK_CALLS = "daily";
  t.after(() => {
    stopScheduler();
    resetHrStore();
    if (prior === undefined) delete process.env.DINGTALK_CALLS;
    else process.env.DINGTALK_CALLS = prior;
  });
  const today = "2026-12-02";
  const yesterday = "2026-12-01";
  const workingHour = Date.parse(today + "T10:00:00+08:00");
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: workingHour });
  await saveDingUsers([{ userId: "employee", userName: "打卡测试员工" }]);
  await replaceDayPunches(yesterday, ["employee"], [{
    dingtalkUserId: "employee", workDate: yesterday, checkType: "OnDuty", recordId: "stored"
  }]);
  await recordSync("today", today, false, "早上拉取失败");
  await recordSync("daily", yesterday, false, "早上拉取失败");
  await recordSync("attendance-leave", today, true, "已同步请假");
  await recordSync("effort", yesterday, true, "已留档奋斗时长");

  const calls = [];
  const client = {
    configured: () => true,
    async listUsers() {
      calls.push("通讯录");
      throw Error("通讯录刷新失败");
    },
    async listAttendance(ids, day) {
      assert.deepEqual(ids, ["employee"]);
      calls.push(day);
      if (day === yesterday) return [];
      return [{ userId: "employee", checkType: "OnDuty", timeResult: "Normal", userCheckTime: workingHour }];
    }
  };
  t.mock.timers.setTime(Date.parse(today + "T14:15:00+08:00"));
  const drain = () => new Promise(resolve => setImmediate(resolve));
  startScheduler(client, { requireMysql: false });
  await drain();
  assert.deepEqual(calls, ["通讯录", today, yesterday]);
  assert.equal(Boolean((await latestSync("today")).ok), true);
  assert.equal(Boolean((await latestSync("daily")).ok), false);
  assert.equal((await listPunches({ date: today })).length, 1);
  assert.equal((await listPunches({ date: yesterday }))[0].recordId, "stored");

  t.mock.timers.tick(15 * 60 * 1000);
  await drain();
  assert.deepEqual(calls, ["通讯录", today, yesterday, "通讯录", yesterday]);
  t.mock.timers.tick(15 * 60 * 1000);
  await drain();
  assert.equal(calls.length, 5);
  assert.equal((await listPunches({ date: yesterday }))[0].recordId, "stored");
});

test("昨日打卡失败不生成奋斗时长，补档成功后重算旧报表并更新看板", async (t) => {
  resetHrStore();
  const prior = process.env.DINGTALK_CALLS;
  process.env.DINGTALK_CALLS = "daily";
  t.after(() => {
    stopScheduler();
    resetHrStore();
    if (prior === undefined) delete process.env.DINGTALK_CALLS;
    else process.env.DINGTALK_CALLS = prior;
  });
  const today = "2026-12-02";
  const yesterday = "2026-12-01";
  const month = "2026-12";
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse(today + "T10:00:00+08:00") });
  await recordSync("today", today, true, "已留档");
  await recordSync("daily", yesterday, false, "昨天的打卡未同步");
  await recordSync("attendance-leave", today, true, "已同步请假");
  const client = {
    configured: () => true,
    listUsers: () => assert.fail("无需重新拉取通讯录"),
    listAttendance: () => assert.fail("无需重新请求钉钉打卡")
  };
  const drain = () => new Promise((resolve) => setImmediate(resolve));
  startScheduler(client, { requireMysql: false });
  await drain();
  assert.equal(await readEffortMonth(month), null);
  assert.equal(await latestSync("effort"), null);
  stopScheduler();

  await saveDingUsers([{ userId: "employee", userName: "测试员工", department: "韩梦凯运营中心" }]);
  await saveEffortMonth(month, { hours: 0, teams: [{ name: "韩梦凯运营中心", average: 0 }] });
  await recordSync("effort", yesterday, true, "旧版在打卡补齐前标记成功");
  t.mock.timers.setTime(Date.parse(today + "T14:29:25+08:00"));
  await replaceDayPunches(yesterday, ["employee"], [{
    dingtalkUserId: "employee", userName: "测试员工", department: "韩梦凯运营中心",
    workDate: yesterday, checkType: "OffDuty", checkAt: yesterday + " 19:30:00"
  }]);
  await recordSync("daily", yesterday, true, "已补齐打卡");

  startScheduler(client, { requireMysql: false });
  await drain();
  assert.equal((await readEffortMonth(month)).report.hours, 1.5);
  const { teams } = await readHrHome({ today });
  assert.deepEqual(teams, [{ name: "韩梦凯运营中心", value: 1.5, unit: "小时" }]);
  const repaired = await latestSync("effort");
  assert.equal(Boolean(repaired.ok), true);
  assert.equal(repaired.createdAt, new Date().toISOString());

  t.mock.timers.tick(15 * 60 * 1000);
  await drain();
  assert.deepEqual(await latestSync("effort"), repaired);
});

test("通讯录更新过程中写入失败时回滚，保留上次同步的名单", async (t) => {
  resetHrStore();
  const actions = [];
  const connection = {
    async beginTransaction() { actions.push("begin"); },
    async query(sql) {
      if (sql.startsWith("DELETE")) actions.push("delete");
      else {
        actions.push("insert");
        throw Error("目录写入失败");
      }
    },
    async commit() { actions.push("commit"); },
    async rollback() { actions.push("rollback"); },
    release() { actions.push("release"); }
  };
  setPoolForTests({ async query() { return [[]]; }, async getConnection() { return connection; } });
  t.after(() => { setPoolForTests(null); resetHrStore(); });
  await assert.rejects(saveDingUsers([{ userId: "employee" }]), /目录写入失败/);
  assert.deepEqual(actions, ["begin", "delete", "insert", "rollback", "release"]);
});

test("暂停时考勤请求和 Stream 连接均不会访问钉钉", async (t) => {
  const old = process.env.DINGTALK_CALLS;
  process.env.DINGTALK_CALLS = "off";
  t.after(() => {
    if (old === undefined) delete process.env.DINGTALK_CALLS;
    else process.env.DINGTALK_CALLS = old;
  });
  const fetchImpl = () => assert.fail("暂停期间发生外部请求");
  const client = createDingClient({
    env: { DINGTALK_CALLS: "off", DINGTALK_CORP_ID: "test", DINGTALK_CLIENT_ID: "test", DINGTALK_CLIENT_SECRET: "test" },
    fetchImpl
  });
  assert.equal(client.configured(), true);
  assert.deepEqual(startDingStream({ client, fetchImpl }), { started: false });
  await assert.rejects(client.listLeaveStatus(["first"], 1, 2), { paused: true });
});
