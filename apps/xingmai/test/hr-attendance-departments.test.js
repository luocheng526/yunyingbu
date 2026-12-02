import assert from "node:assert/strict";
import test from "node:test";
import { listBoardMetrics, listDingUsers, listPunches, readBoardPunches, readEffortMonth, replaceDayPunches,
  resetHrStore, saveBoardDay, saveDingUsers, saveEffortMonth } from "../src/modules/hr/store.js";

const day = "2026-12-01";
const oldHan = "运营一区（韩梦凯）";
const oldShen = " 运营二区 (沈子晗) ";
const han = "韩梦凯运营中心";
const shen = "沈子晗运营中心";

test("考勤和钉钉人员目录的运营区旧称读取为运营中心", async () => {
  resetHrStore();
  const departments = [oldHan, oldShen, "运营二组（组长）"];
  const users = departments.map((department, index) => ({ userId: `user-${index}`, department }));
  await saveDingUsers(users);
  await replaceDayPunches(day, users.map(row => row.userId), users.map(({ userId, department }) => ({
    dingtalkUserId: userId, department, checkType: "OnDuty", timeResult: "Normal"
  })));
  const expected = [han, shen, departments[2]];
  assert.deepEqual((await listDingUsers()).map(row => row.department), expected);
  assert.deepEqual((await listPunches({ date: day })).map(row => row.department), expected);
});

test("历史考勤归并同一个中心的统计，姓名所带的部门也使用新称", async () => {
  resetHrStore();
  const legacy = { department: oldHan, userName: "历史考勤" };
  const board = { staff: 6, departments: [
    { name: oldHan, count: 2, punched: 1, leave: 1 },
    { name: han, count: 3, punched: 3, leave: 0 },
    { name: oldShen, count: 1, punched: 1, leave: 0 }
  ] };
  await saveBoardDay(day, { teams: [{ id: "ops", board, punches: [legacy], roster: [legacy] }] });
  const [{ board: renamed }] = (await listBoardMetrics([day]))[day];
  assert.equal(renamed.staff, 6);
  assert.deepEqual(renamed.departments, [
    { name: han, count: 5, punched: 4, leave: 1 },
    { name: shen, count: 1, punched: 1, leave: 0 }
  ]);
  const { ops } = await readBoardPunches(day);
  assert.equal(ops.punches[0].department, han);
  assert.equal(ops.roster[0].department, han);
  assert.equal(legacy.department, oldHan);
  assert.equal(board.departments[0].name, oldHan);
});

test("奋斗时长报表、排名、人员和对齐名单统一使用运营中心名称", async () => {
  resetHrStore();
  const row = { department: oldHan, orgDepartment: oldShen, name: "历史人员", hours: 12.1 };
  await saveEffortMonth("2026-11", {
    hours: 22.1,
    teams: [
      { name: oldHan, roster: 2, participants: 1, hours: 12.1, average: 6.1 },
      { name: han, roster: 1, participants: 1, hours: 10, average: 10 }
    ],
    ranks: [{ id: "sample", rows: [row] }], people: [row],
    choices: { users: [row], people: [row] }, watch: { pairs: [row], dingMiss: [row], orgMiss: [row] }
  });
  const { report } = await readEffortMonth("2026-11");
  assert.equal(report.hours, 22.1);
  assert.deepEqual(report.teams, [{ name: han, roster: 3, participants: 2, hours: 22.1, average: 7.37 }]);
  const lists = [report.people, report.ranks[0].rows, report.choices.people, report.choices.users,
    report.watch.pairs, report.watch.dingMiss, report.watch.orgMiss];
  for (const [item] of lists) assert.deepEqual([item.department, item.orgDepartment, item.hours], [han, shen, 12.1]);
});
