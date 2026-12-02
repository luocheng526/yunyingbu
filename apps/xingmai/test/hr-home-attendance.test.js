import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import express from "express";
import { hrRouter } from "../src/modules/hr/router.js";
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

test("请假列表按钉钉 ID 补姓名，历史记录找不到姓名时显示提示", async (t) => {
  resetHrStore();
  const date = "2025-11-04";
  const directoryId = "01234567890123456789";
  const punchId = "12345678901234567890";
  const unknownId = "10987654321098765432";
  const directory = [{ userId: directoryId, userName: "通讯录员工" }, { userId: unknownId, userName: unknownId }];
  await saveDingUsers(directory);
  const ids = [directoryId, punchId, unknownId, "former-account", "external-account"];
  await replaceLeaves(ids, ids.map((id) => ({
    dingtalkUserId: id,
    personId: id === "external-account" ? 26 : id === "former-account" ? 42 : 0,
    recordKey: id,
    leaveName: "调休",
    startAt: `${date} 09:00`,
    endAt: `${date} 18:00`
  })));

  const app = express();
  app.use((req, _res, next) => {
    req.user = { username: "罗成" };
    next();
  });
  app.use("/api/hr", hrRouter);
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/hr/timeoff`);
  assert.equal(response.status, 200);
  const { leaves } = await response.json();
  assert.equal(leaves.length, 4);
  assert.equal(leaves.find((row) => row.dingtalkUserId === directoryId).userName, "通讯录员工");

  const source = readFileSync(new URL("../public/shared/modules/hr.js", import.meta.url), "utf8");
  const context = {
    document: { getElementById: () => ({}) },
    Option: function (text, value) { this.text = text; this.value = value; }
  };
  vm.runInNewContext(source.trimEnd().replace(/\}\(\);$/, "; globalThis.renderClock = renderClock; }();"), context);
  const panel = { querySelector: () => null, innerHTML: "" };
  const results = { querySelector: () => null, firstElementChild: {}, innerHTML: "" };
  const controls = {
    "[data-clock]": panel,
    "[data-clock-leave-month]": { value: date.slice(0, 7) },
    "[data-clock-leave-type]": { options: [], replaceChildren(...options) { this.options = options; } },
    "[data-clock-leave-count]": {},
    "[data-clock-leave-legend]": {},
    "[data-clock-leave-results]": results
  };
  const root = {
    querySelector: (selector) => controls[selector] || null,
    getAttribute: (attribute) => attribute === "data-clock-view" ? "leave" : null
  };
  context.renderClock(root, {
    month: date.slice(0, 7),
    leaves,
    punches: [{ dingtalkUserId: punchId, userName: "留档员工", workDate: date, checkType: "OnDuty" }],
    staff: [{ orgPersonId: 42, name: "离职员工", status: "离职" }]
  });
  const nameCells = [...results.innerHTML.matchAll(/<th scope="row" class="hr-leave-person"><strong>([^<]*)<\/strong>/g)].map((match) => match[1]);
  assert.deepEqual(nameCells.sort(), ["通讯录员工", "留档员工", "姓名未匹配", "离职员工"].sort());
});

test("本月迟到满三次才显示，同一天重复打卡只算一次", () => {
  const source = readFileSync(new URL("../public/shared/modules/hr.js", import.meta.url), "utf8");
  const context = {};
  vm.runInNewContext(source.trimEnd().replace(/\}\(\);$/, "; Object.assign(globalThis, {clockAttendanceRows, clockMonthlyLatePeople}); }();"), context);
  const punch = (personId, date, overrides = {}) => ({
    personId, dingtalkUserId: `user-${personId}`, userName: `员工${personId}`, workDate: date,
    checkType: "OnDuty", timeResult: "Late", checkAt: `${date} 09:10`, ...overrides
  });
  const punches = [
    punch(1, "2026-12-01"),
    punch(1, "2026-12-02", { timeResult: "SeriousLate" }),
    punch(1, "2026-12-02", { checkType: "OffDuty", timeResult: "Normal", checkAt: "2026-12-02 18:00" }),
    punch(1, "2026-12-03"),
    punch(1, "2026-12-03", { dingtalkUserId: "alternate-user" }),
    punch(2, "2026-12-01"),
    punch(2, "2026-12-02"),
    punch(2, "2026-11-30"),
    punch(2, "2026-12-09"),
    punch(3, "2026-12-01"),
    punch(3, "2026-12-02"),
    punch(3, "2026-12-03"),
    punch(3, "2026-12-04"),
    punch(3, "2026-12-05", { checkType: "OffDuty" })
  ];
  const { rows } = context.clockAttendanceRows(punches, [], []);
  const people = context.clockMonthlyLatePeople(rows, "2026-12", "2026-12-08");
  assert.deepEqual(Array.from(people, ({ name, lateCount }) => [name, lateCount]), [["员工1", 3], ["员工3", 4]]);
});
