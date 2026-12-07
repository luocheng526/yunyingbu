import assert from "node:assert/strict";
import test from "node:test";
import { resetPeopleStore } from "../src/modules/people/store.js";
import {
  classifyLeave,
  classifySchedule,
  dingPublic,
  dingUserOf,
  inRemindWindow,
  loadAttendance,
  proposeBinds,
  resetDingStore,
  saveAppConfig,
  saveBinds,
  saveNotifyWebhook,
  sendBatchWorkNotice,
  sendTaskNotice,
  setDingTransport,
  shanghaiNow,
  shiftWindow,
  syncBinds
} from "../src/modules/work/dingtalk.js";
import { diaryObligation, resetDiaryStore, runDiaryReminder, saveDiaryRest, saveDiarySettings, saveDingBinds } from "../src/modules/work/diary.js";
import { resetWorkStore, saveMembers } from "../src/modules/work/store.js";
import { savedAttendance, syncAttendanceSnapshot } from "../src/modules/work/attendance-snapshot.js";
import { exportCenterRecords, importCenterRecords, record, resetCenterRecords, writeRecord } from "../src/modules/work/center-db.js";

const luocheng = { username: "罗成", displayName: "罗成" };
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });

test("请假失败快照按间隔重读，成功后保存全天请假并停止重试", async t => {
  resetCenterRecords();
  resetDingStore();
  for (const [name, value] of Object.entries({ DINGTALK_CLIENT_ID: "leave-key", DINGTALK_CLIENT_SECRET: "leave-secret" })) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => previous === undefined ? delete process.env[name] : (process.env[name] = previous));
  }
  t.after(() => { resetDingStore(); resetCenterRecords(); });

  const date = "2026-12-07";
  const now = hm => new Date(date + "T" + hm + ":00+08:00");
  const id = "work-attendance:" + date;
  const people = Array.from({ length: 21 }, (_, index) => ({ id: index + 1 }));
  await saveBinds(people.map(person => ({ personId: person.id, userid: "leave-" + person.id })));
  const request = { date, people, useSchedule: false, useLeave: true };
  const batchSizes = [];
  let fail = true;
  setDingTransport(async (url, options) => {
    if (String(url).endsWith("/accessToken")) return { json: async () => ({ accessToken: "test-token" }) };
    assert.equal(new URL(url).pathname, "/topapi/attendance/getleavestatus");
    const { userid_list, start_time } = JSON.parse(options.body);
    const users = userid_list.split(",");
    batchSizes.push(users.length);
    if (users.length === 1 && fail) throw new Error("temporary leave failure");
    const leave_status = users.length === 1 ? [{
      userid: users[0], start_time, end_time: start_time + 86400000 - 1, duration_percent: 100
    }] : [];
    return { json: async () => ({ errcode: 0, result: { leave_status, has_more: false } }) };
  });

  await syncAttendanceSnapshot(request, { now: now("10:00") });
  assert.deepEqual(batchSizes, [20, 1]);
  assert.equal((await record(id)).status, "needs_review");
  assert.equal((await savedAttendance(request)).get(21).pending, true);
  const persisted = exportCenterRecords();
  resetCenterRecords();
  importCenterRecords(persisted);
  await syncAttendanceSnapshot(request, { now: now("10:01") });
  assert.deepEqual(batchSizes, [20, 1]);
  fail = false;
  await Promise.all([
    syncAttendanceSnapshot(request, { now: now("10:02") }),
    syncAttendanceSnapshot(request, { now: now("10:02") })
  ]);
  assert.deepEqual(batchSizes, [20, 1, 20, 1]);
  assert.equal((await savedAttendance(request)).get(21).exempt, true);
  assert.equal((await record(id)).status, "ready");
  await syncAttendanceSnapshot(request, { now: now("10:30") });
  assert.deepEqual(batchSizes, [20, 1, 20, 1]);

  const saved = await record(id);
  const legacyPeople = Object.fromEntries(Object.entries(saved.people).map(([personId, entry]) => [
    personId, { binding: entry.binding, mark: { pending: true, reason: "钉钉请假接口失败" } }
  ]));
  await writeRecord("attendance", id, { date, settings: saved.settings, status: "needs_review", people: legacyPeople }, saved.revision);
  fail = true;
  await syncAttendanceSnapshot(request, { now: now("11:00"), retryOnly: true });
  await syncAttendanceSnapshot(request, { now: now("11:10"), retryOnly: true });
  await syncAttendanceSnapshot(request, { now: now("12:00"), retryOnly: true });
  assert.equal((await record(id)).attempts, 3);
  assert.equal((await record(id)).status, "needs_review");
  assert.deepEqual(batchSizes, [20, 1, 20, 1, 20, 1, 20, 1]);
});

test("应用凭证只保存在服务端，返回值里没有密钥", async () => {
  setDingTransport(async (url) => {
    if (String(url).includes("accessToken")) {
      return { json: async () => ({ accessToken: "token", expireIn: 7200 }) };
    }
    return { json: async () => ({ errcode: 33012, errmsg: "无效的USERID" }) };
  });
  try {
    const saved = await saveAppConfig({ agentId: "10001", clientId: "dingabc123", clientSecret: "secret-value-1" });
    assert.equal(saved.ok, true);
    assert.equal(JSON.stringify(saved).includes("secret-value-1"), false);
    assert.equal(dingPublic().agent, true);
    const rejected = await saveAppConfig({ agentId: "1", clientId: "dingabc123", clientSecret: "secret-value-1" });
    assert.equal(rejected.ok, false);
    const masked = await saveAppConfig({ agentId: "10001", clientId: "dingabc123", clientSecret: "pL83****Ks1Y" });
    assert.equal(masked.ok, false);
    setDingTransport(async () => ({ json: async () => ({ code: "invalidClientIdOrSecret" }) }));
    const rejectedSecret = await saveAppConfig({ agentId: "10001", clientId: "dingabc123", clientSecret: "secret-value-1" });
    assert.equal(rejectedSecret.ok, false);
    assert.equal(rejectedSecret.error, "应用凭证没有通过");
  } finally {
    resetDingStore();
    setDingTransport(globalThis.fetch);
  }
});

test("同一个应用只补 AgentId，另一个应用不会覆盖已有密钥", async () => {
  const prevId = process.env.DINGTALK_CLIENT_ID;
  const prevSecret = process.env.DINGTALK_CLIENT_SECRET;
  process.env.DINGTALK_CLIENT_ID = "dingabc123";
  process.env.DINGTALK_CLIENT_SECRET = "secret-value-1";
  setDingTransport(async (url) => {
    if (String(url).includes("accessToken")) {
      return { json: async () => ({ accessToken: "token", expireIn: 7200 }) };
    }
    return { json: async () => ({ errcode: 33012, errmsg: "无效的USERID" }) };
  });
  try {
    const saved = await saveAppConfig({ agentId: "10001", clientId: "dingabc123" });
    assert.equal(saved.ok, true);
    assert.equal(JSON.stringify(saved).includes("secret-value-1"), false);
    const mismatch = await saveAppConfig({ agentId: "10002", clientId: "dingother999" });
    assert.equal(mismatch.ok, false);
    assert.equal(dingPublic().agent, true);
  } finally {
    if (prevId === undefined) {
      delete process.env.DINGTALK_CLIENT_ID;
    } else {
      process.env.DINGTALK_CLIENT_ID = prevId;
    }
    if (prevSecret === undefined) {
      delete process.env.DINGTALK_CLIENT_SECRET;
    } else {
      process.env.DINGTALK_CLIENT_SECRET = prevSecret;
    }
    resetDingStore();
    setDingTransport(globalThis.fetch);
  }
});

test("排班休息和排班上班按当天班次区分", () => {
  assert.equal(classifySchedule([]), "none");
  assert.equal(classifySchedule([{ is_rest: "Y" }, { is_rest: "Y" }]), "rest");
  assert.equal(classifySchedule([{ is_rest: "N", check_type: "OnDuty" }]), "work");
});

test("整天请假免报，半天假只标记仍要交", () => {
  assert.equal(classifyLeave([{ duration_percent: 100 }]), "full");
  assert.equal(classifyLeave([{ duration_percent: 50 }]), "half");
  const shift = shiftWindow([
    { is_rest: "N", plan_check_time: "2026-11-18 09:00:00" },
    { is_rest: "N", plan_check_time: "2026-11-18 18:00:00" }
  ]);
  const start = Date.parse("2026-11-18T09:00:00+08:00");
  const end = Date.parse("2026-11-18T18:00:00+08:00");
  assert.equal(classifyLeave([{ start_time: start, end_time: end }], shift), "full");
  assert.equal(classifyLeave([{ start_time: start, end_time: start + 4 * 3600 * 1000 }], shift), "half");
});

test("工号一致自动绑定，重名只给出待核对", () => {
  const people = [
    { id: 4, name: "张文静", employeeNo: "SZ002" },
    { id: 8, name: "杨润泽", employeeNo: "NO-MATCH" },
    { id: 9, name: "崔安琪", employeeNo: "" },
    { id: 11, name: "高丽男", employeeNo: "" }
  ];
  const users = [
    { userid: "u4", name: "张文静", jobNumber: "SZ002" },
    { userid: "a", name: "杨润泽", jobNumber: "SZ006" },
    { userid: "b", name: "杨润泽", jobNumber: "OTHER" },
    { userid: "c1", name: "崔安琪", jobNumber: "X1" },
    { userid: "c2", name: "崔安琪", jobNumber: "X2" },
    { userid: "g", name: "高丽男", jobNumber: "" }
  ];
  const rows = proposeBinds(people, users);
  assert.equal(rows[0].confirmed, true);
  assert.equal(rows[0].userid, "u4");
  assert.equal(rows[1].confirmed, false);
  assert.equal(rows[1].match, "重名待核对");
  assert.equal(rows[2].confirmed, false);
  assert.equal(rows[2].candidates.length, 2);
  assert.equal(rows[3].confirmed, true);
  assert.equal(rows[3].match, "姓名");
});

test("同步通讯录仅补绑未绑定且身份明确的在职人员", async () => {
  const people = [
    { id: 1, name: "原手动绑定" },
    { id: 2, name: "唯一匹配" },
    { id: 3, name: "工号冲突", employeeNo: "XM3" },
    { id: 4, name: "账号已被占用" },
    { id: 5, name: "离职员工", status: "离职" }
  ];
  const list = [
    { userid: "another-ding", name: "原手动绑定" },
    { userid: "new-ding", name: "唯一匹配" },
    { userid: "conflicting-id", name: "工号冲突", job_number: "OTHER3" },
    { userid: "manual-ding", name: "账号已被占用" },
    { userid: "departed-ding", name: "离职员工" }
  ];
  setDingTransport(async url => ({ json: async () =>
    String(url).includes("accessToken") ? { accessToken: "token" } :
    String(url).includes("/corpconversation/asyncsend_v2") ? { errcode: 33012 } :
    String(url).includes("/user/list") ? { errcode: 0, result: { list, has_more: false } } :
    { errcode: 0, result: [] }
  }));
  try {
    assert.ok((await saveAppConfig({ agentId: "10001", clientId: "dingabc123", clientSecret: "fixture-secret" })).ok);
    await saveBinds([{ personId: 1, userid: "manual-ding", match: "人工" }]);
    const proposals = await syncBinds(people);
    assert.equal(dingUserOf(1), "manual-ding");
    assert.equal(dingUserOf(2), "new-ding");
    assert.equal(dingUserOf(3), "");
    assert.equal(dingUserOf(4), "");
    assert.equal(dingUserOf(5), "");
    assert.equal(proposals.find(row => row.personId === 3).match, "工号不一致");
    assert.equal(proposals.find(row => row.personId === 4).match, "绑定冲突待核对");
    await syncBinds(people);
    assert.equal(dingUserOf(1), "manual-ding");
    assert.equal(dingUserOf(2), "new-ding");
  } finally {
    resetDingStore();
    setDingTransport(globalThis.fetch);
  }
});

test("日报批量工作通知超过五人时移除 OA 状态栏", async () => {
  const sends = [];
  setDingTransport(async (url, options) => {
    if (String(url).includes("accessToken")) return { json: async () => ({ accessToken: "token" }) };
    if (!String(url).includes("/corpconversation/asyncsend_v2")) return { json: async () => ({ errcode: 33012 }) };
    const request = JSON.parse(options.body);
    if (request.userid_list === "0") return { json: async () => ({ errcode: 33012 }) };
    sends.push(request);
    const ok = request.userid_list.split(",").length <= 5 || !request.msg.oa.status_bar;
    return { json: async () => ok ? { errcode: 0, task_id: 123 } : { errcode: 400, errmsg: "OA 状态栏最多 5 人" } };
  });
  try {
    assert.ok((await saveAppConfig({ agentId: "10001", clientId: "dingabc123", clientSecret: "fixture-secret" })).ok);
    const item = { title: "日报催交", text: "请填写日报", url: "https://zx.xingmaierp.cc/work" };
    const users = Array.from({ length: 40 }, (_, i) => "ding-" + i);
    assert.equal(await sendBatchWorkNotice(users.slice(0, 5), item), 123);
    assert.equal(await sendBatchWorkNotice(users, item), 123);
    assert.ok(sends[0].msg.oa.status_bar);
    assert.equal(sends[1].msg.oa.status_bar, undefined);
    assert.deepEqual(sends[1].userid_list.split(","), users);
    assert.equal(sends[1].to_all_user, false);
  } finally {
    resetDingStore();
    setDingTransport(globalThis.fetch);
  }
});

test("钉钉免报、半天假和待核对会写进当天应报状态", async () => {
  resetPeopleStore();
  resetWorkStore();
  const person = { id: 4, role: "运营", name: "张文静" };
  const base = {
    person,
    date: today,
    onRoster: true,
    templateFilled: false,
    templateLabels: [],
    bundle: { shops: [], grants: [] },
    reportsByPerson: new Map()
  };
  const rest = await diaryObligation({
    ...base,
    attendance: new Map([[4, { exempt: true, pending: false, half: false, reason: "钉钉排班休息" }]])
  });
  assert.equal(rest.status, "免报");
  assert.equal(rest.note, "钉钉排班休息");
  const half = await diaryObligation({
    ...base,
    attendance: new Map([[4, { exempt: false, pending: false, half: true, reason: "钉钉半天假，当天仍要交" }]])
  });
  assert.equal(half.status, "未报");
  assert.match(half.note, /半天假/);
  const pending = await diaryObligation({
    ...base,
    attendance: new Map([[4, { exempt: false, pending: true, half: false, reason: "没有排班数据" }]])
  });
  assert.equal(pending.status, "待核对");
  await saveDiaryRest(luocheng, { personId: 4, date: today, rest: true }, true);
  const manual = await diaryObligation({
    ...base,
    attendance: new Map([[4, { exempt: false, pending: true, half: false, reason: "钉钉排班接口失败" }]])
  });
  assert.equal(manual.status, "免报");
  assert.equal(manual.note, "已登记休息");
});

test("同一员工同一天的未交提醒只发一次", async () => {
  resetPeopleStore();
  resetWorkStore();
  resetDingStore();
  process.env.DINGTALK_CLIENT_ID = "test-client";
  process.env.DINGTALK_CLIENT_SECRET = "test-secret";
  process.env.DINGTALK_AGENT_ID = "100";
  process.env.DINGTALK_NOTIFY_WEBHOOK = "https://oapi.dingtalk.com/robot/send?access_token=abcdefghij1234567890";
  const calls = [];
  setDingTransport(async (url, options) => {
    calls.push(String(options?.body || ""));
    if (String(url).includes("accessToken")) {
      return { json: async () => ({ accessToken: "token", expireIn: 7200 }) };
    }
    return { json: async () => ({ errcode: 0, task_id: 123, processQueryKey: "test-process" }) };
  });
  try {
    await saveMembers(luocheng, { personId: 4, deptCode: "ops" });
    const remindAt = shanghaiNow().hm;
    assert.equal(inRemindWindow(remindAt, remindAt), true);
    await saveDiarySettings(luocheng, { delivery: { remind: true, remindAt, useSchedule: false, useLeave: false } }, true);
    await saveDingBinds(luocheng, { binds: [{ personId: 4, userid: "u4" }] }, true);
    const first = await runDiaryReminder(new Date());
    const second = await runDiaryReminder(new Date());
    assert.equal(first.sent, 1);
    assert.equal(second.sent, 0);
    const notices = calls.filter((body) => body.includes("去填日报"));
    assert.equal(notices.length, 1);
    assert.match(notices[0], /@张文静/);
    assert.doesNotMatch(notices[0], /@u4/);
    assert.match(notices[0], /zx\.xingmaierp\.cc\/work/);
  } finally {
    delete process.env.DINGTALK_CLIENT_ID;
    delete process.env.DINGTALK_CLIENT_SECRET;
    delete process.env.DINGTALK_AGENT_ID;
    delete process.env.DINGTALK_NOTIFY_WEBHOOK;
    setDingTransport(globalThis.fetch);
    resetDingStore();
    resetWorkStore();
  }
});

test("通知群地址只收钉钉域名，保存后 @ 走这条地址", async () => {
  resetDingStore();
  delete process.env.DINGTALK_NOTIFY_WEBHOOK;
  const bad = await saveNotifyWebhook("https://example.com/robot/send?access_token=abcdefghij1234567890");
  assert.equal(bad.ok, false);
  const saved = await saveNotifyWebhook("https://oapi.dingtalk.com/robot/send?access_token=abcdefghij1234567890");
  assert.equal(saved.ok, true);
  delete process.env.DINGTALK_NOTIFY_WEBHOOK;
  const called = [];
  setDingTransport(async (url, options) => {
    called.push(String(url));
    const body = JSON.parse(options.body);
    assert.deepEqual(body.at.atUserIds, ["u4"]);
    assert.equal(body.at.isAtAll, false);
    return { json: async () => ({ errcode: 0, errmsg: "ok" }) };
  });
  try {
    const channel = await sendTaskNotice("u4", "新的工作任务", "保存后的通知群。", "https://zx.xingmaierp.cc/work?tab=todo");
    assert.equal(channel, "at");
    assert.equal(called.length, 1);
    assert.match(called[0], /^https:\/\/oapi\.dingtalk\.com\/robot\/send\?/);
  } finally {
    delete process.env.DINGTALK_NOTIFY_WEBHOOK;
    setDingTransport(globalThis.fetch);
    resetDingStore();
  }
});

test("优先工作通知，不重复发送单聊，两者失败才在群里 @ 对应的人", async () => {
  resetDingStore();
  process.env.DINGTALK_CLIENT_ID = "dingabc123";
  process.env.DINGTALK_CLIENT_SECRET = "secret-value-1";
  process.env.DINGTALK_AGENT_ID = "100";
  delete process.env.DINGTALK_NOTIFY_WEBHOOK;
  const urls = [];
  setDingTransport(async (url) => {
    urls.push(String(url));
    if (String(url).includes("accessToken")) {
      return { json: async () => ({ accessToken: "token", expireIn: 7200 }) };
    }
    if (String(url).includes("oToMessages")) {
      return { json: async () => ({ code: "invalid.chatbot", message: "无效的机器人" }) };
    }
    return { json: async () => ({ errcode: 0, task_id: 123, processQueryKey: "test-process" }) };
  });
  try {
    const channel = await sendTaskNotice("u4", "新的工作任务", "我的任务「1」，截止 2026-11-17 23:59。", "https://zx.xingmaierp.cc/work?tab=taskMine&task=abc");
    assert.equal(channel, "work");
    assert.equal(urls.some((url) => url.includes("robot/ding/send")), false);
    assert.equal(urls.some((url) => url.includes("oToMessages")), false);
    assert.equal(urls.some((url) => url.includes("asyncsend_v2")), true);
    process.env.DINGTALK_NOTIFY_WEBHOOK = "https://oapi.dingtalk.com/robot/send?access_token=test-token";
    const mentioned = [];
    setDingTransport(async (url, options) => {
      if (String(url).includes("accessToken")) return { json: async () => ({ accessToken: "token", expireIn: 7200 }) };
      if (!String(url).includes("/robot/send?")) return { ok: false, json: async () => ({ errcode: 88 }) };
      mentioned.push(String(url));
      const body = JSON.parse(options.body);
      assert.equal(body.msgtype, "markdown");
      assert.deepEqual(body.at.atUserIds, ["u4"]);
      assert.equal(body.at.isAtAll, false);
      assert.match(body.markdown.text, /@u4/);
      assert.match(body.markdown.text, /工作汇报/);
      assert.match(body.markdown.text, /tab=taskReview/);
      return { json: async () => ({ errcode: 0, errmsg: "ok" }) };
    });
    const popped = await sendTaskNotice("u4", "新的工作任务", "第二条单独弹窗。", "https://zx.xingmaierp.cc/work?tab=taskReview&task=abc", "去处理", "张文静");
    assert.equal(popped, "at");
    assert.equal(mentioned.length, 1);
    assert.match(mentioned[0], /^https:\/\/oapi\.dingtalk\.com\/robot\/send/);
  } finally {
    delete process.env.DINGTALK_CLIENT_ID;
    delete process.env.DINGTALK_CLIENT_SECRET;
    delete process.env.DINGTALK_AGENT_ID;
    delete process.env.DINGTALK_NOTIFY_WEBHOOK;
    setDingTransport(globalThis.fetch);
    resetDingStore();
  }
});


test("排班和请假共用进行中的请求，缓存按人员绑定与排班查询人隔离", async (t) => {
  const oldId = process.env.DINGTALK_CLIENT_ID;
  const oldSecret = process.env.DINGTALK_CLIENT_SECRET;
  t.after(() => {
    if (oldId === undefined) delete process.env.DINGTALK_CLIENT_ID;
    else process.env.DINGTALK_CLIENT_ID = oldId;
    if (oldSecret === undefined) delete process.env.DINGTALK_CLIENT_SECRET;
    else process.env.DINGTALK_CLIENT_SECRET = oldSecret;
    resetDingStore();
    setDingTransport();
  });
  resetDingStore();
  process.env.DINGTALK_CLIENT_ID = "ding-test";
  process.env.DINGTALK_CLIENT_SECRET = "test-only";
  await saveBinds([{ personId: 1, userid: "first" }, { personId: 2, userid: "second" }]);

  const requests = [];
  setDingTransport(async (url, { body }) => {
    const route = new URL(url).pathname;
    if (route.endsWith("/accessToken")) return { json: async () => ({ accessToken: "test-token" }) };
    requests.push({ route, body: JSON.parse(body) });
    return { json: async () => ({ errcode: 0, result: { schedules: [], leave_status: [] } }) };
  });
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-27T10:00+08:00") });
  const options = { date: "2026-11-27", people: [{ id: 1 }, { id: 2 }], useSchedule: true, useLeave: true, operatorPersonId: 1 };
  const results = await Promise.all([
    loadAttendance(options),
    loadAttendance({ ...options, people: [...options.people].reverse(), fresh: true }),
    loadAttendance(options)
  ]);
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual(results[1], results[2]);
  assert.equal(requests.length, 2);
  t.mock.timers.tick(9 * 60 * 1000);
  await loadAttendance(options);
  assert.equal(requests.length, 2);
  await loadAttendance({ ...options, operatorPersonId: 2 });
  assert.equal(requests[2].body.op_user_id, "second");
  await saveBinds([{ personId: 2, userid: "rebound" }]);
  await loadAttendance(options);
  assert.equal(requests[4].body.userids, "first,rebound");
  t.mock.timers.tick(10 * 60 * 1000);
  await loadAttendance(options);
  assert.equal(requests.length, 8);
  await loadAttendance({ ...options, fresh: true });
  assert.equal(requests.length, 10);
});
