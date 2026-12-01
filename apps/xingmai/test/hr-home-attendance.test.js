import assert from "node:assert/strict";
import test from "node:test";
import { buildHrHome, listLeaves, readHrHome, replaceDayPunches, replaceLeaves, resetHrStore, saveDingUsers } from "../src/modules/hr/store.js";

const day = "2026-12-01";
const previousDay = "2026-11-30";
const followingDay = "2026-12-02";
const attendance = (home) => home.todos.slice(0, 3);

test("待办按人分别统计迟到、旷工和当日请假，未打卡单独保留", () => {
  const punch = (dingtalkUserId, userName, timeResult, extras = {}) => ({
    workDate: day, checkType: "OnDuty", dingtalkUserId, userName, timeResult, ...extras
  });
  const home = buildHrHome({
    today: day,
    staff: [
      { orgPersonId: 42, name: "旧请假记录员工", joinedOn: "2026-09-03" },
      { orgPersonId: 43, name: "已请假员工", dingtalkUserId: "approved" }
    ],
    punches: [
      punch("late-1", "迟到甲", "Late"), punch("late-1", "迟到甲", "Late"),
      punch("late-2", "迟到乙", "SeriousLate"),
      punch("absent", "旷工甲", "Absenteeism", { label: "旷工迟到", lateMinutes: 90 }),
      punch("absent", "旷工甲", "Late"),
      punch("approved", "已请假员工", "Absenteeism"),
      punch("missing", "未打卡甲", "NotSigned", { label: "未打卡" }),
      punch("yesterday", "昨日迟到", "Late", { workDate: previousDay }),
      punch("off-duty", "下班打卡", "Late", { checkType: "OffDuty" })
    ],
    leaves: [
      { dingtalkUserId: "late-1", startAt: `${day} 14:00`, endAt: `${day} 18:00` },
      { dingtalkUserId: "leave-1", startAt: `${previousDay} 14:00`, endAt: `${day} 12:00` },
      { dingtalkUserId: "leave-1", startAt: `${day} 14:00`, endAt: `${day} 18:00` },
      { personId: 42, startAt: day },
      { personId: 43, dingtalkUserId: "approved-previous-account", startAt: day },
      { dingtalkUserId: "future", startAt: followingDay }
    ],
    users: [{ userId: "leave-1", userName: "当天请假" }],
    recruits: [{ name: "待入职员工", expectedJoin: followingDay }]
  });
  assert.deepEqual(attendance(home).map(({ kind, title }) => [kind, title]),
    [["late", "迟到 2 人"], ["absent", "旷工 1 人"], ["leave", "请假 4 人"]]);
  assert.deepEqual(new Set(home.todos[0].names), new Set(["迟到甲", "迟到乙"]));
  assert.deepEqual(home.todos[1].names, ["旷工甲"]);
  assert.deepEqual(new Set(home.todos[2].names), new Set(["迟到甲", "当天请假", "旧请假记录员工", "已请假员工"]));
  assert.deepEqual(home.todos.slice(3).map(({ kind }) => kind), ["probation", "recruit"]);
});

test("看板从已经留档的打卡记录和当天请假记录读取，空分类显示零", async () => {
  resetHrStore();
  await saveDingUsers([{ userId: "leave-one", userName: "只请假无打卡" }]);
  await replaceDayPunches(day, ["punch-one"], [{ dingtalkUserId: "punch-one", userName: "缺卡员工", timeResult: "NotSigned", checkType: "OnDuty" }]);
  await replaceLeaves(["leave-one"], [
    { dingtalkUserId: "leave-one", recordKey: "old", startAt: `${previousDay} 09:00`, endAt: `${previousDay} 18:00` },
    { dingtalkUserId: "leave-one", recordKey: "today", startAt: `${day} 09:00`, endAt: `${followingDay} 18:00` }
  ]);
  assert.deepEqual((await listLeaves({ date: day })).map(({ recordKey }) => recordKey), ["today"]);
  assert.deepEqual(attendance(await readHrHome({ today: day })).map(({ title, names }) => [title, names]),
    [["迟到 0 人", []], ["旷工 0 人", []], ["请假 1 人", ["只请假无打卡"]]]);
});
