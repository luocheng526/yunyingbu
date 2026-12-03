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

test("本月生日明细与卡片人数一致，按日期列出在职员工且仅返回月日", () => {
  const staff = [
    { name: "稍后生日", department: "技术部", birthday: "1990-12-22" },
    { name: "已经过生日", department: "人事部", birthday: "1994-12-01" },
    { name: "当天生日", birthday: "1995-12-12" },
    { name: "其他月份", birthday: "1997-11-30" },
    { name: "已离职员工", birthday: "1998-12-12", leftOn: "2026-12-11" },
    { name: "尚未入职员工", birthday: "1999-12-12", joinedOn: "2026-12-13" },
    { name: "未填写生日" }
  ];
  const { birthday } = buildHrHome({ staff, today: "2026-12-12", range: "7" }).kpis;
  assert.equal(birthday.value, birthday.rows.length);
  assert.deepEqual(birthday.next, { name: "当天生日", date: "12-12" });
  assert.deepEqual(birthday.rows, [
    { name: "已经过生日", department: "人事部", date: "12-01" },
    { name: "当天生日", department: "未分部门", date: "12-12" },
    { name: "稍后生日", department: "技术部", date: "12-22" }
  ]);
  const empty = buildHrHome({ staff, today: "2027-01-01" }).kpis.birthday;
  assert.equal(empty.value, 0);
  assert.deepEqual(empty.rows, []);
});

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
  const directory = [{ userId: directoryId, userName: "通讯录员工", department: "技术部" }, { userId: unknownId, userName: unknownId }];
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
  assert.equal(leaves.find((row) => row.dingtalkUserId === directoryId).department, "技术部");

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
    punches: [{ dingtalkUserId: punchId, userName: "留档员工", department: "运营二组（测试主管）", workDate: date, checkType: "OnDuty" }],
    staff: [
      { dingtalkUserId: directoryId, department: "运营中心" },
      { orgPersonId: 42, name: "离职员工", status: "离职" }
    ]
  });
  const nameCells = [...results.innerHTML.matchAll(/<th scope="row" class="hr-leave-person"><strong>([^<]*)<\/strong>/g)].map((match) => match[1]);
  assert.deepEqual(nameCells.sort(), ["通讯录员工", "留档员工", "姓名未匹配", "离职员工"].sort());
  const departments = Object.fromEntries([...results.innerHTML.matchAll(
    /<th scope="row" class="hr-leave-person"><strong>([^<]*)<\/strong>.*?<\/th>\s*<td class="hr-leave-department">([^<]*)<\/td>/g
  )].map(([, name, department]) => [name, department]));
  assert.equal(departments["留档员工"], "运营二组（测试主管）");
  assert.equal(departments["通讯录员工"], "技术部");
  assert.equal(departments["姓名未匹配"], "—");
});

test("考勤管理统一排除指定部门，历史明细和导出使用相同范围", () => {
  const source = readFileSync(new URL("../public/shared/modules/hr.js", import.meta.url), "utf8");
  const context = {};
  vm.runInNewContext(source.trimEnd().replace(/\}\(\);$/, "; globalThis.clockView = clockView; }();"), context);
  const month = "2025-11";
  const latest = "2025-11-30";
  const history = "2025-10-31";
  const staff = [
    { orgPersonId: 1, dingtalkUserId: "included", name: "人事员工", department: "人事部" },
    { orgPersonId: 2, dingtalkUserId: "trade", name: "工商员工", department: "工商部" },
    { orgPersonId: 3, dingtalkUserId: "support", name: "客服员工", department: "客服部" }
  ];
  const punch = (dingtalkUserId, department, workDate = latest, personId = 0) => ({
    dingtalkUserId, personId, userName: dingtalkUserId, department, workDate, checkType: "OnDuty",
    timeResult: "Late", checkAt: workDate + " 09:05"
  });
  const punches = [
    punch("included", "人事部", latest, 1),
    punch("trade", "", latest, 2),
    punch("support", "", latest, 3),
    ...["2025-11-28", "2025-11-29", latest].map((date) => punch("data", "数据维护", date, 4)),
    punch("automation", " 影刀 ", latest)
  ];
  const leaves = [
    { personId: 2, dingtalkUserId: "trade" },
    { dingtalkUserId: "data" },
    { dingtalkUserId: "leave-only", department: "影刀" },
    { personId: 1, dingtalkUserId: "included" }
  ];
  const filters = { "data-clock-dept": "工商部" };
  const root = { getAttribute: (name) => filters[name] || null };
  const data = {
    month, staff, punches, leaves,
    overtime: [{ personId: 1, workDate: latest, hours: 2 }, { personId: 4, workDate: latest, hours: 5 }]
  };
  const view = context.clockView(root, data);
  assert.equal(view.expected, 1);
  assert.equal(view.came, 1);
  assert.deepEqual(Array.from(view.depts), ["人事部"]);
  assert.deepEqual(Array.from(view.rows, (row) => row.id), ["included"]);
  assert.deepEqual(Array.from(view.leaves, (row) => row.dingtalkUserId), ["included"]);
  assert.equal(view.monthlyLatePeople.length, 0);
  assert.equal(view.otHours, 2);
  assert.equal(view.series.at(-1).active, 1);

  filters["data-clock-date"] = history;
  const historical = context.clockView(root, {
    ...data, detailDate: history,
    detailPunches: [punch("included", "人事部", history, 1), punch("historical-only", "客服部", history)]
  });
  assert.deepEqual(Array.from(historical.rows, (row) => row.id), ["included"]);
});

test("考勤人数按应出勤名册统计，名册外打卡和重复账号不会多算", () => {
  const source = readFileSync(new URL("../public/shared/modules/hr.js", import.meta.url), "utf8");
  const context = {};
  vm.runInNewContext(source.trimEnd().replace(/\}\(\);$/, "; globalThis.clockView = clockView; }();"), context);
  const date = "2025-11-30";
  const month = date.slice(0, 7);
  const staff = [
    { id: 1, orgPersonId: 91, dingtalkUserId: "bound", name: "已绑定员工" },
    { id: 2, orgPersonId: 92, name: "未绑定员工" },
    { id: 3, name: "换号员工", jobNumber: "003" },
    { id: 4, orgPersonId: 94, name: "请假员工" },
    { id: 5, orgPersonId: 95, name: "已离职员工", status: "离职", leftOn: date },
    { id: 6, orgPersonId: 96, name: "待入职员工", joinedOn: "2025-12-01" }
  ];
  const punch = (dingtalkUserId, userName, fields = {}) => ({
    dingtalkUserId, userName, workDate: date, checkType: "OnDuty", checkAt: `${date} 08:53`, ...fields
  });
  const punches = [
    punch("bound", "已绑定员工"),
    punch("legacy", "未绑定员工", { timeResult: "Late" }),
    punch("old-account", "换号员工", { jobNumber: "003" }),
    punch("new-account", "换号员工", { jobNumber: "003" }),
    punch("not-on-roster", "名册外人员"),
    punch("departed", "已离职员工", { personId: 95 }),
    punch("future", "待入职员工", { personId: 96 })
  ];
  const leaves = [{ personId: 94, startAt: `${date} 00:00`, endAt: `${date} 23:59`, leaveName: "调休" }];
  const view = context.clockView({ getAttribute: () => null }, { month, staff, punches, leaves });
  assert.equal(view.expected, 4);
  assert.equal(view.came, 3);
  assert.equal(view.leave, 1);
  assert.equal(view.absent, 0);
  assert.equal(view.rate(view.came), 75);
  assert.equal(view.series.at(-1).active, 3);
  assert.equal(view.rows.length, 4);
  assert.equal(view.rows.filter((row) => row.name === "换号员工").length, 1);
  assert.equal(view.rows.some((row) => row.name === "名册外人员"), false);

  const detailFor = (status) => context.clockView({
    getAttribute: (attribute) => attribute === "data-clock-status" ? status : null
  }, { month, staff, punches, leaves });
  const actual = detailFor("实际出勤");
  assert.equal(actual.rows.length, actual.came);
  assert.deepEqual(Array.from(actual.rows, (row) => row.status).sort(), ["正常", "正常", "迟到"]);
  assert.deepEqual(Array.from(detailFor("迟到").rows, (row) => row.name), ["未绑定员工"]);
  assert.deepEqual(Array.from(detailFor("请假").rows, (row) => row.name), ["请假员工"]);
  assert.equal(detailFor("缺勤").rows.length, 0);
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
