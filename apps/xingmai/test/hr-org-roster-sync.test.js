import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import { hrRouter } from "../src/modules/hr/router.js";
import { createRecruitDemand, createStaff, resetHrStore, saveDingUsers, saveEffortMonth } from "../src/modules/hr/store.js";
import { effortReport } from "../src/modules/hr/sync.js";
import { peopleRouter } from "../src/modules/people/router.js";
import { resetSiteAcl, savePersonSiteAcl } from "../src/modules/people/site-acl.js";
import { resetPeopleStore } from "../src/modules/people/store.js";
import { authRouter } from "../src/modules/profile/auth.js";

test.beforeEach(() => {
  resetPeopleStore();
  resetSiteAcl();
  resetHrStore();
});

async function openApi(t) {
  const app = express();
  app.use(express.json(), (req, _res, next) => {
    const account = req.get("x-test-account");
    req.user = req.get("x-test-hr")
      ? { username: "人事测试", department: "人事部" }
      : { username: account ? decodeURIComponent(account) : "罗成", displayName: "罗成" };
    next();
  });
  app.use("/api/people", peopleRouter);
  app.use("/api/hr", hrRouter);
  app.use("/api/auth", authRouter);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return async (path, { method = "GET", body, hrOnly = false, account, status = 200 } = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: {
        "Content-Type": "application/json", ...(hrOnly ? { "x-test-hr": "1" } : {}),
        ...(account ? { "x-test-account": encodeURIComponent(account) } : {})
      },
      body: body && JSON.stringify(body)
    });
    const result = await response.json();
    assert.equal(response.status, status, result.error || path);
    return result;
  };
}

test("查看历史奋斗时长时实时核对当前名册和钉钉目录", async (t) => {
  const api = await openApi(t);
  const department = "韩梦凯运营中心";
  const { staff } = await api("/hr/staff", {
    method: "POST", status: 201,
    body: { name: "对齐测试员工", position: "运营", department }
  });
  const current = await api("/hr/effort?month=2026-11");
  const rosterSize = current.choices.people.length;
  const { people } = await api("/hr/roster");
  const currentOpsRoster = people.filter((person) => String(person.department || person.center).includes("运营")).length;
  assert.equal(current.currentRoster, currentOpsRoster);
  assert.ok(current.watch.orgMiss.some((person) => person.personId === staff.orgPersonId));
  const historicalPerson = { name: staff.name, department, hours: 12.5, days: [{ date: "2026-11-24", hours: 12.5 }] };
  await saveEffortMonth("2026-11", {
    hours: 12.5, roster: 1, people: [historicalPerson], unmatched: 1,
    watch: { conflict: true, compared: "0/1", orgMiss: [{ name: staff.name }] }
  });
  await saveDingUsers([{ userId: "current-user", userName: staff.name, department }]);
  const fixed = await api("/hr/effort?month=2026-11");
  assert.equal(fixed.saved, true);
  assert.equal(fixed.hours, 12.5);
  assert.equal(fixed.currentRoster, currentOpsRoster);
  assert.equal(fixed.roster, 1);
  assert.deepEqual(fixed.people, [historicalPerson]);
  assert.equal(fixed.watch.compared, `1/${rosterSize}`);
  assert.equal(fixed.unmatched, current.unmatched - 1);
  assert.equal(fixed.watch.orgMiss.some((person) => person.personId === staff.orgPersonId), false);
  assert.equal(fixed.watch.pairs[0].personId, staff.orgPersonId);
  assert.deepEqual(fixed.choices.users.map((user) => user.userId), ["current-user"]);

  await saveDingUsers([]);
  const later = await api("/hr/effort?month=2026-11");
  assert.equal(later.hours, fixed.hours);
  assert.equal(later.unmatched, current.unmatched);
  assert.equal(later.watch.compared, current.watch.compared);
});

test("历史奋斗时长补齐已确认的角色和组织姓名，沿用原始工时", async (t) => {
  const api = await openApi(t);
  const department = "韩梦凯运营中心";
  const { staff } = await api("/hr/staff", {
    method: "POST", status: 201,
    body: { name: "角色补齐测试", position: "助理", department }
  });
  const archivedPerson = {
    userId: "matched-later", name: staff.name, department, hours: 1.6,
    days: [{ date: "2026-11-24", offAt: "2026-11-24 19:36", hours: 1.6 }],
    personId: 0, orgName: "", role: "", posts: []
  };
  await saveEffortMonth("2026-11", {
    hours: 1.6, people: [archivedPerson],
    ranks: [{ id: "assistant", title: "助理排行", rows: [
      { userId: `org-${staff.orgPersonId}`, name: staff.name, personId: staff.orgPersonId, hours: 0 }
    ] }]
  });
  await saveDingUsers([{ userId: archivedPerson.userId, userName: staff.name, department }]);
  const report = await api("/hr/effort?month=2026-11");
  const [person] = report.people;
  assert.equal(person.role, "助理");
  assert.equal(person.orgName, staff.name);
  assert.equal(person.personId, staff.orgPersonId);
  assert.equal(person.hours, archivedPerson.hours);
  assert.deepEqual(person.days, archivedPerson.days);
  assert.deepEqual(report.ranks[0].rows, [person]);
  assert.equal(report.hours, 1.6);

  await saveDingUsers([{ userId: "other-account", userName: staff.name, department }]);
  const unmatched = await api("/hr/effort?month=2026-11");
  assert.deepEqual(unmatched.people, [archivedPerson]);
});

test("组织中心移除运营岗位后，历史奋斗时长只保留主管排行", async (t) => {
  const api = await openApi(t);
  const department = "韩梦凯运营中心";
  const name = "岗位变更测试";
  const { person } = await api("/people", {
    method: "POST", status: 201,
    body: { name, role: "运营", department, supervisor: name, operator: name }
  });
  const archived = {
    userId: "current-lead", personId: person.id, name, orgName: name, department,
    role: "主管、运营", posts: ["主管", "运营"], hours: 52.5,
    days: [{ date: "2026-11-24", offAt: "2026-11-24 19:30", hours: 1.5 }]
  };
  const unmatched = { userId: "old-operator", name: "历史员工", role: "运营", posts: ["运营"], hours: 49 };
  await saveEffortMonth("2026-11", {
    participants: 2, hours: 101.5, people: [archived, unmatched],
    ranks: [
      { id: "operator", title: "运营排行", rows: [archived, unmatched] },
      { id: "lead", title: "主管/储备/经理排行", rows: [archived] }
    ]
  });
  await saveDingUsers([{ userId: archived.userId, userName: name, department }]);
  const oldReport = await api("/hr/effort?month=2026-11");
  assert.equal(oldReport.ranks[0].rows[0].userId, archived.userId);

  await api(`/people/${person.id}`, { method: "PATCH", body: { operator: "" } });
  const current = await api("/hr/effort?month=2026-11");
  assert.deepEqual(current.ranks[0].rows, [unmatched]);
  assert.deepEqual(current.ranks[1].rows, [current.people[0]]);
  assert.equal(current.people[0].role, "主管");
  assert.deepEqual(current.people[0].posts, ["主管"]);
  assert.deepEqual(current.people[0].days, archived.days);
  assert.equal(current.people[0].hours, 52.5);
  assert.equal(current.participants, 2);
  assert.equal(current.hours, 101.5);
});

test("按月归档和读取的奋斗参与人数均包含名单内零工时员工", async (t) => {
  const api = await openApi(t);
  const month = "2026-12";
  const workDate = "2026-12-01";
  const department = "韩梦凯运营中心";
  const users = ["加班员工", "准点下班", "请假员工", "新入职员工"].map((userName, index) => ({
    userId: `user-${index}`, userName, department
  }));
  const punches = ["22:00", "18:00", ""].map((time, index) => ({
    dingtalkUserId: users[index].userId, department, workDate, checkType: "OffDuty",
    checkAt: time ? `${workDate} ${time}` : ""
  }));
  const archived = effortReport({ month, users, punches });
  assert.equal(archived.participants, 4);
  assert.equal(archived.hours, 4);
  assert.equal(archived.average, 1);
  assert.equal(archived.teams[0].participants, 4);
  assert.equal(archived.people.filter((person) => person.hours === 0).length, 3);

  await saveEffortMonth(month, {
    ...archived, participants: 1, average: 4,
    teams: [{ ...archived.teams[0], participants: 1 }]
  });
  const current = await api(`/hr/effort?month=${month}`);
  assert.equal(current.participants, 4);
  assert.equal(current.average, 1);
  assert.deepEqual(current.people, archived.people);
  assert.deepEqual(current.teams, archived.teams);
});

test("组织中心维护岗位和分组，在离职状态由智能人事更新", async (t) => {
  const api = await openApi(t);
  const legacy = await createStaff({ name: "同步测试", phone: "13800000000", salary: "保留档案" });
  const { person } = await api("/people", {
    method: "POST", status: 201,
    body: { name: legacy.name, role: "运营", lineManager: "韩梦凯", supervisor: "甲组长" }
  });
  const { staff: [linked] } = await api("/hr/staff?status=在职");
  assert.equal(linked.id, legacy.id);
  assert.equal(linked.orgPersonId, person.id);
  assert.equal(linked.group, "甲组长");
  await api(`/people/${person.id}`, {
    method: "PATCH", body: { status: "离职" }, status: 409
  });
  const csv = await api("/people/import", { method: "POST", body: { rows: [{ name: person.name, 状态: "离职" }] } });
  assert.match(csv.failed[0].error, /智能人事/);
  await api(`/people/${person.id}`, { method: "PATCH", body: { name: "改名测试", role: "助理", supervisor: "乙组长" } });
  await api(`/hr/staff/${legacy.id}`, { method: "PUT", body: { status: "离职", leftOn: "2026-12-01" } });
  assert.equal((await api("/people")).people.find((row) => row.id === person.id).status, "离职");
  const { staff: [departed] } = await api("/hr/staff?status=离职");
  assert.deepEqual(
    [departed.id, departed.name, departed.position, departed.group, departed.phone, departed.salary],
    [legacy.id, "改名测试", "助理", "乙组长", "13800000000", "保留档案"]
  );
  assert.equal(Object.hasOwn(departed, "password"), false);
  await api("/people/remove", { method: "POST", body: { ids: [person.id] } });
  assert.deepEqual((await api("/hr/staff")).staff, []);
});

test("智能人事新增、分组、离职导入和删除使用组织中心名册", async (t) => {
  const api = await openApi(t);
  const { staff } = await api("/hr/staff", {
    method: "POST", status: 201,
    body: { name: "人事新增", position: "运营", department: "韩梦凯运营中心", group: "甲组长", note: "内部备注" }
  });
  const getMember = async () => (await api("/people")).people.find((person) => person.id === staff.orgPersonId);
  const member = await getMember();
  assert.equal(member.supervisor, "甲组长");
  assert.equal(Object.hasOwn(member, "note"), false);
  assert.equal(member.accountPending, true);
  assert.equal(member.username, "");
  assert.equal(member.password, "");
  await api(`/hr/staff/${staff.id}`, {
    method: "PUT", body: { status: "试用期", group: "乙组长", position: "助理" }
  });
  const changed = await getMember();
  assert.deepEqual([changed.status, changed.supervisor, changed.role], ["在职", "乙组长", "助理"]);
  const imported = await api("/hr/staff/import", {
    method: "POST", body: { departures: true, rows: [{ name: staff.name, leftOn: "2026-11-25" }] }
  });
  assert.deepEqual([imported.added, imported.updated], [0, 1]);
  assert.equal((await getMember()).status, "离职");
  assert.equal((await api("/hr/staff?status=离职")).staff[0].leftOn, "2026-11-25");
  await api(`/hr/staff/${staff.id}`, { method: "DELETE" });
  assert.equal(await getMember(), undefined);
  assert.deepEqual((await api("/hr/staff")).staff, []);
});

test("人事查看权限可维护专属档案，共用字段沿用成员编辑权限", async (t) => {
  const api = await openApi(t);
  await api("/people", { method: "POST", body: { name: "权限测试", status: "在职" }, status: 201 });
  const { staff: [employee] } = await api("/hr/staff", { hrOnly: true });
  await api(`/hr/staff/${employee.id}`, { method: "PUT", body: { note: "人事记录" }, hrOnly: true });
  await api(`/hr/staff/${employee.id}`, {
    method: "PUT", body: { status: "离职", note: "拒绝时不保存" }, hrOnly: true, status: 403
  });
  const { staff: [saved] } = await api("/hr/staff", { hrOnly: true });
  assert.deepEqual([saved.status, saved.note], ["在职", "人事记录"]);
});

test("在职模板保存有权维护的档案字段，逐行说明未改的组织字段", async (t) => {
  const api = await openApi(t);
  const { staff: employee } = await api("/hr/staff", { method: "POST", status: 201,
    body: { name: "档案导入测试", position: "运营", department: "技术部", status: "试用期" } });
  const { staff: other } = await api("/hr/staff", { method: "POST", status: 201,
    body: { name: "状态导入测试", status: "试用期" } });
  const rows = [
    { name: employee.name, department: "后端部门", position: "主管", status: "转正", graduatedOn: "2024年7月（已毕业）", sourceRow: "甄选第 3 行" },
    { name: other.name, status: "离职", leftOn: "2026-11-30", graduatedOn: "2023年9月", sourceRow: "甄选第 4 行" },
    { name: "缺少组织记录", sourceRow: "甄选第 5 行" }
  ];
  const submit = (body) => api("/hr/staff/import", { method: "POST", body, hrOnly: true });
  const result = await submit({ rows });
  assert.deepEqual([result.added, result.updated, result.unchanged], [0, 2, 0]);
  assert.deepEqual(result.limited, [
    { line: "甄选第 3 行", fields: ["岗位", "部门"] },
    { line: "甄选第 4 行", fields: ["在职状态"] }
  ]);
  assert.equal(result.failed.length, 1);
  assert.equal(result.failed[0].line, "甄选第 5 行");
  assert.match(result.failed[0].error, /未匹配到已有员工/);
  const { staff } = await api("/hr/staff");
  const saved = staff.find((row) => row.id === employee.id);
  assert.deepEqual([saved.department, saved.position, saved.status, saved.employmentStage, saved.graduatedOn],
    ["技术部", "运营", "在职", "转正", "2024-07"]);
  const kept = staff.find((row) => row.id === other.id);
  assert.deepEqual([kept.status, kept.leftOn, kept.employmentStage, kept.graduatedOn], ["在职", "", "试用期", "2023-09"]);
  const retry = await submit({ rows });
  assert.deepEqual([retry.updated, retry.unchanged, retry.limited.length], [0, 2, 2]);
  const leave = await submit({ departures: true, rows: [{ name: saved.name, leftOn: "2026-11-30" }] });
  assert.equal(leave.updated, 0);
  assert.match(leave.failed[0].error, /智能人事编辑权限/);
});

test("人事编辑可建档和办理在离职，组织中心显式开通后才能登录", async (t) => {
  const api = await openApi(t);
  await api("/people", { method: "POST", status: 201, body: { name: "人事测试", department: "人事部" } });
  const full = { see: true, enter: true, edit: true };
  await savePersonSiteAcl("罗成", "人事测试", { modules: { hr: { ...full, features: { "hr.staff": full } } } });
  const { staff } = await api("/hr/staff", { method: "POST", status: 201, hrOnly: true,
    body: { name: "账号流程测试", department: "技术部", position: "助理" } });
  const getMember = async () => (await api("/people")).people.find((row) => row.id === staff.orgPersonId);
  const login = (username, password, status) => api("/auth/login", { method: "POST", status, body: { username, password } });
  const path = `/people/${staff.orgPersonId}/account`;
  assert.deepEqual([(await getMember()).accountPending, (await getMember()).username], [true, ""]);
  await login(staff.name, "ChangeMe123!", 401);
  await api(path, { method: "POST", hrOnly: true, status: 403, body: { username: "new-member", password: "Test-only987!" } });
  await api(`/people/${staff.orgPersonId}`, { method: "PATCH", status: 409, body: { password: "Test-only987!" } });
  await api(path, { method: "POST", status: 400, body: { username: "luocheng", password: "Test-only987!" } });
  assert.equal((await getMember()).accountPending, true);
  await api(path, { method: "POST", body: { username: "new-member", password: "Test-only987!" } });
  assert.deepEqual([(await getMember()).accountPending, (await getMember()).username], [false, "new-member"]);
  await login("new-member", "Test-only987!", 200);
  await api(path, { method: "POST", status: 409, body: { username: "other-member", password: "Test-only987!" } });
  await api(`/hr/staff/${staff.id}`, { method: "PUT", hrOnly: true, body: { status: "离职", leftOn: "2026-12-01" } });
  assert.equal((await getMember()).status, "离职");
  await login("new-member", "Test-only987!", 401);
  await api(`/hr/staff/${staff.id}`, { method: "PUT", hrOnly: true, body: { status: "在职" } });
  assert.equal((await getMember()).status, "在职");
  assert.equal((await api("/hr/staff")).staff.find(row => row.id === staff.id).leftOn, "");
  await login("new-member", "Test-only987!", 200);
});

test("找不到组织成员的旧档案可核对后纳入，部门中原有分组格式仍可识别", async (t) => {
  const api = await openApi(t);
  const legacy = await createStaff({ name: "旧档案", department: "运营二组（甲组长）", note: "原档案" });
  assert.equal((await api("/hr/staff")).staff[0].needsOrganization, true);
  const { staff } = await api(`/hr/staff/${legacy.id}`, {
    method: "PUT", body: { syncOrganization: true, position: "助理" }
  });
  assert.deepEqual([staff.id, staff.needsOrganization, staff.group, staff.position, staff.note],
    [legacy.id, false, "甲组长", "助理", "原档案"]);
});

test("旧运营区档案统一显示运营中心名称，仍能同步到对应经理", async (t) => {
  const api = await openApi(t);
  const legacy = await createStaff({ name: "旧一区档案", department: "运营一区（韩梦凯）" });
  await createStaff({ name: "旧二区档案", department: "运营二区（沈子晗）", status: "离职" });
  const { staff: rows } = await api("/hr/staff");
  assert.deepEqual(rows.map(({ department, needsOrganization }) => [department, needsOrganization]).sort(),
    [["沈子晗运营中心", true], ["韩梦凯运营中心", true]]);
  const { staff } = await api(`/hr/staff/${legacy.id}`, {
    method: "PUT", body: { syncOrganization: true }
  });
  assert.deepEqual([staff.department, staff.lineManager, staff.needsOrganization], ["韩梦凯运营中心", "韩梦凯", false]);
});

test("招聘转入职时两边创建同一人员，重试保留原记录", async (t) => {
  const api = await openApi(t);
  const { recruit } = await api("/hr/recruits", {
    method: "POST", status: 201, body: { name: "招聘测试", position: "运营", recordDate: "2026-11-27" }
  });
  const path = `/hr/recruits/${recruit.id}/join`;
  const { staff } = await api(path, { method: "POST", body: {} });
  assert.equal((await api(path, { method: "POST", body: {} })).already, true);
  const { people } = await api("/people");
  assert.equal(people.filter((person) => person.name === recruit.name).length, 1);
  assert.equal(people.find((person) => person.id === staff.orgPersonId).status, "在职");
  assert.equal((await api("/hr/staff")).staff[0].id, staff.id);
});

test("面试通过转为待入职，再使用实际入职信息登记同一员工档案", async (t) => {
  const api = await openApi(t);
  const { interview } = await api("/hr/interviews", {
    method: "POST", status: 201, body: {
      candidateName: "面试流程测试", position: "运营", phone: "000-0000-801", education: "本科",
      interviewAt: "2026-12-02 09:00", expectedJoin: "2026-12-15", notificationResult: "已通知"
    }
  });
  assert.deepEqual((await api("/hr/recruits")).recruits, []);
  const interviewPath = "/hr/interviews/" + interview.id;
  const pass = () => api(interviewPath, { method: "PUT", body: { result: "通过" } });
  const outcomes = await Promise.all([pass(), pass()]);
  const [pending] = (await api("/hr/recruits")).recruits;
  assert.ok(outcomes.every(({ interview }) => interview.pendingRecruitId === pending.id));
  assert.equal(pending.sourceInterviewId, interview.id);
  assert.equal(pending.education, "本科");
  assert.equal(pending.detail, "已通知");
  await api("/hr/recruits/" + pending.id, { method: "PUT", body: { note: "待入职已补充资料" } });
  await pass();
  assert.equal((await api("/hr/recruits")).recruits[0].note, "待入职已补充资料");

  const path = "/hr/recruits/" + pending.id + "/join";
  const body = { joinedOn: "2026-12-16", department: "人事部", position: "人事助理", jobNumber: "FLOW-001" };
  const attempts = await Promise.all([api(path, { method: "POST", body }), api(path, { method: "POST", body })]);
  const { staff } = attempts.find((attempt) => !attempt.already);
  assert.equal(attempts.filter((attempt) => attempt.already).length, 1);
  const entries = (await api("/hr/staff")).staff.filter((person) => person.name === pending.name);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, staff.id);
  assert.equal(entries[0].joinedOn, "2026-12-16");
  assert.equal(entries[0].jobNumber, "FLOW-001");
  assert.equal(entries[0].department, "人事部");
  assert.equal(entries[0].position, "人事助理");
  assert.equal(entries[0].education, "本科");
  assert.equal((await pass()).interview.pendingRecruitId, null);
  assert.equal((await api("/hr/recruits")).recruits.filter((person) => !person.joined).length, 0);
});

test("通过面试可关联符合姓名、岗位和手机的既有待入职记录", async (t) => {
  const api = await openApi(t);
  const { recruit } = await api("/hr/recruits", { method: "POST", status: 201, body: {
    name: "已登记候选人", position: "运营", phone: "000-0000-802", recordDate: "2026-12-02", note: "保留登记备注"
  } });
  const { interview } = await api("/hr/interviews", { method: "POST", status: 201, body: {
    candidateName: recruit.name, position: recruit.position, phone: recruit.phone, interviewAt: "2026-12-02 10:00", result: "通过"
  } });
  assert.equal(interview.pendingRecruitId, recruit.id);
  const { recruits } = await api("/hr/recruits");
  assert.equal(recruits.length, 1);
  assert.equal(recruits[0].sourceInterviewId, interview.id);
  assert.equal(recruits[0].note, "保留登记备注");
});

test("招聘需求独立填报，作者取自登录账号且每人只能编辑自己填报的记录", async (t) => {
  const api = await openApi(t);
  const path = "/hr/recruit-demands";
  const draft = {
    position: "运营助理", department: "运营部", headcount: 3, expectedOn: "2026-12-18",
    requirements: "熟悉店铺后台", createdBy: "可伪造的请求字段",
    localityRequirement: "本地", graduationRequirement: "刚毕业", educationRequirement: "大专及以上"
  };
  await api("/hr/recruits", { method: "POST", status: 201, body: { name: "待入职示例", recordDate: "2026-12-02" } });
  assert.deepEqual((await api(path, { hrOnly: true })).demands, []);

  await api(path, { method: "POST", hrOnly: true, status: 403, body: draft });
  await api(path, { method: "POST", account: "仅HR查看", status: 403, body: draft });
  await api(path, { method: "POST", status: 400, body: { ...draft, headcount: 1.5 } });
  await api(path, { method: "POST", status: 400, body: { ...draft, localityRequirement: "无效" } });
  const { demand: luo } = await api(path, { method: "POST", status: 201, account: "luocheng", body: draft });
  const { demand: han } = await api(path, { method: "POST", status: 201, account: "韩梦凯", body: draft });
  const { demand: shen } = await api(path, { method: "POST", status: 201, account: "沈子晗", body: draft });
  assert.deepEqual([luo.createdBy, han.createdBy, shen.createdBy], ["罗成", "韩梦凯", "沈子晗"]);
  await api(path + "/" + han.id, { method: "PUT", account: "沈子晗", status: 403, body: { headcount: 5 } });
  await api(path + "/" + han.id, { method: "PUT", account: "韩梦凯", body: { headcount: 5, status: "已结束" } });
  const { author, demands } = await api(path, { hrOnly: true });
  assert.equal(author, "");
  assert.equal(demands.length, 3);
  const updated = demands.find((row) => row.id === han.id);
  assert.equal(updated.headcount, 5);
  assert.equal(updated.status, "已结束");
  assert.equal(updated.requirements, draft.requirements);
  assert.equal(updated.localityRequirement, "本地");
  assert.equal(updated.graduationRequirement, "刚毕业");
  assert.equal(updated.educationRequirement, "大专及以上");
  assert.equal(updated.genderRequirement, "不限");
});

test("关联招聘需求后，待入职占用名额，入职转为已入职，取消释放名额", async (t) => {
  const api = await openApi(t);
  const { demand } = await api("/hr/recruit-demands", {
    method: "POST", status: 201, body: { position: "运营助理", department: "运营部", headcount: 3 }
  });
  const progress = async () => {
    const { demands } = await api("/hr/recruit-demands");
    const { headcount, pendingCount, joinedCount, remainingCount } = demands.find((row) => row.id === demand.id);
    return [headcount, pendingCount, joinedCount, remainingCount];
  };
  const arrange = async (candidateName) => (await api("/hr/interviews", {
    method: "POST", status: 201, body: { candidateName, position: "运营助理", interviewAt: "2026-12-02 09:00" }
  })).interview;
  const pass = async (interview, body = { result: "通过", demandId: demand.id }) => (await api("/hr/interviews/" + interview.id, {
    method: "PUT", body
  })).interview;
  const first = await arrange("需求测试候选人");
  await api("/hr/interviews/" + first.id, { method: "PUT", status: 404, body: { result: "通过", demandId: 9999 } });
  assert.equal((await api("/hr/interviews")).interviews[0].result, "待定");
  assert.deepEqual(await progress(), [3, 0, 0, 3]);
  const { pendingRecruitId } = await pass(first);
  assert.equal((await pass(first)).pendingRecruitId, pendingRecruitId);
  assert.deepEqual(await progress(), [3, 1, 0, 2]);
  await api("/hr/recruits/" + pendingRecruitId + "/join", { method: "POST", body: {
    joinedOn: "2026-12-02", department: "运营部", jobNumber: "FLOW-DEMAND"
  } });
  assert.deepEqual(await progress(), [3, 0, 1, 2]);

  const second = await arrange("取消待入职候选人");
  const { pendingRecruitId: cancelId } = await pass(second);
  assert.deepEqual(await progress(), [3, 1, 1, 1]);
  await api("/hr/recruits/" + cancelId, { method: "PUT", body: { demandId: "" } });
  assert.deepEqual(await progress(), [3, 0, 1, 2]);
  await api("/hr/recruits/" + cancelId, { method: "PUT", body: { demandId: demand.id } });
  assert.deepEqual(await progress(), [3, 1, 1, 1]);
  await api("/hr/recruits/" + cancelId + "/cancel", { method: "POST" });
  await api("/hr/recruits/" + cancelId + "/cancel", { method: "POST" });
  assert.equal((await pass(second)).pendingRecruitId, null);
  await api("/hr/recruits/" + cancelId + "/join", { method: "POST", status: 409, body: {} });
  assert.deepEqual(await progress(), [3, 0, 1, 2]);
});

test("月度招聘明细按填报日、面试日和实际入职日分别筛选", async (t) => {
  const api = await openApi(t);
  const demand = { position: "运营助理", department: "运营部", headcount: 2 };
  await createRecruitDemand({ ...demand, position: "上月需求", status: "已结束" }, "罗成", new Date("2026-11-30T15:59:59Z"));
  await createRecruitDemand(demand, "韩梦凯", new Date("2026-11-30T16:00:00Z"));
  for (const [month, title] of [["2026-11", "十一"], ["2026-12", "十二"]]) {
    await api("/hr/interviews", { method: "POST", status: 201, body: {
      candidateName: title + "月面试", interviewAt: month + "-12 09:00"
    } });
  }
  const { recruit } = await api("/hr/recruits", { method: "POST", status: 201, body: {
    name: "跨月入职", recordDate: "2026-11-25", expectedJoin: "2026-11-30"
  } });
  await api("/hr/recruits/" + recruit.id + "/join", { method: "POST", body: {
    joinedOn: "2026-12-01", department: "人事部", position: "助理", jobNumber: "MONTH-001"
  } });
  const november = await api("/hr/recruit-monthly?month=2026-11");
  assert.deepEqual(november.demands.map((row) => row.position), ["上月需求"]);
  assert.deepEqual(november.interviews.map((row) => row.candidateName), ["十一月面试"]);
  assert.deepEqual(november.joined, []);
  const december = await api("/hr/recruit-monthly?month=2026-12", { hrOnly: true });
  assert.deepEqual(december.demands.map((row) => row.position), ["运营助理"]);
  assert.deepEqual(december.interviews.map((row) => row.candidateName), ["十二月面试"]);
  assert.deepEqual(december.joined.map((row) => [row.name, row.joinedOn]), [["跨月入职", "2026-12-01"]]);
  assert.equal(december.joined[0].phone, undefined);
  await api("/hr/recruit-monthly?month=2026-13", { status: 400 });
});

test("奋斗时长按原始分钟累计，再将个人和团队时长保留两位小数", () => {
  const month = "2026-12";
  const department = "韩梦凯运营中心";
  const users = ["分钟测试", "零工时"].map((userName, index) => ({userId: String(index), userName, department}));
  const punches = [
    ["2026-12-01", "18:05"], ["2026-12-01", "18:07"],
    ["2026-12-02", "18:07"], ["2026-12-03", "18:01"]
  ].map(([workDate, time]) => ({
    dingtalkUserId: "0", department, workDate, checkType: "OffDuty", checkAt: workDate + " " + time
  }));
  const report = effortReport({month, users, punches});
  assert.deepEqual(report.people[0].days.map(day => day.hours), [0.12, 0.12, 0.02]);
  assert.equal(report.totalMinutes, 15);
  assert.equal(report.hours, 0.25);
  assert.equal(report.people[0].hours, 0.25);
  assert.equal(report.average, 0.13);
  assert.equal(report.teams[0].hours, 0.25);
  assert.equal(report.teams[0].average, 0.13);
});

test("旧存档按可核对的打卡时间恢复精度，缺少时间的记录沿用已存数值", async (t) => {
  const api = await openApi(t);
  const department = "韩梦凯运营中心";
  const recovered = {userId: "time", name: "有记录", department, hours: 0.2, days: [
    {date: "2026-11-01", offAt: "2026-11-01 18:07", hours: 0.1},
    {date: "2026-11-02", offAt: "2026-11-02 18:07", hours: 0.1}
  ]};
  const fallback = {userId: "no-time", name: "无打卡时间", department, hours: 1.6, days: [
    {date: "2026-11-03", hours: 1.6}
  ]};
  await saveEffortMonth("2026-11", {
    roster: 2, hours: 1.8, people: [fallback, recovered],
    ranks: [{id: "assistant", title: "助理排行", rows: [fallback, recovered]}],
    teams: [{name: department, roster: 2, hours: 1.8, average: 0.9}]
  });
  const report = await api("/hr/effort?month=2026-11");
  assert.equal(report.hours, 1.83);
  assert.equal(report.average, 0.92);
  assert.deepEqual(report.teams[0], {name: department, roster: 2, participants: 2, hours: 1.83, average: 0.92});
  assert.deepEqual(report.people[0], fallback);
  assert.equal(report.people[1].hours, 0.23);
  assert.deepEqual(report.people[1].days.map(day => day.hours), [0.12, 0.12]);
  assert.deepEqual(report.ranks[0].rows, report.people);
});
