import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { resetPeopleStore, patchPerson } from '../src/modules/people/store.js';
import { resetWorkStore, getSettings } from '../src/modules/work/store.js';
import { obligationBundle, resetDiaryStore, resetOrgMemo, saveDiaryRest, saveDiarySettings } from '../src/modules/work/diary.js';
import { resetCenterRecords, record, records, writeRecord, exportCenterRecords, importCenterRecords, DEFAULT_SETTINGS } from '../src/modules/work/center-db.js';
import { organizationContext } from '../src/modules/work/center-access.js';
import { resetTaskStore, importTasks, setTaskNotifier } from '../src/modules/work/tasks.js';
import { saveSettings, saveDaily, centerData } from '../src/modules/work/center.js';
import { saveBinds, resetDingStore, setDingTransport } from '../src/modules/work/dingtalk.js';
import { taskReminderPlan, dailyReminderPlan, deliverReminder, runWorkReminders, reminderStatus } from '../src/modules/work/reminders.js';
import { deliverDailyNotices } from '../src/modules/work/notice-delivery.js';
import { enableDesktopReminders, unreadDesktopNotices } from '../src/modules/work/desktop-notices.js';
import { workRouter } from '../src/modules/work/router.js';

const director = { username: '罗成' }, operator = { username: '张文静' };
const at = value => new Date('2026-11-23T' + value + '+08:00');
const context = overrides => ({ active: [{ id: '4', name: '执行人' }, { id: '8', name: '验收人' }], config: { ...DEFAULT_SETTINGS, ...overrides } });
const task = extra => ({ id: 'reminder-task-1', title: '验证任务', assignee: '4', reviewer: '8', status: '进行中', due_at: '2026-11-23T18:00', ...extra });
const item = extra => ({ id: 'reminder:test', reminderKind: 'task_due', personId: '4', personName: '张文静', title: '即将截止', text: '测试提醒', url: 'https://zx.xingmaierp.cc/work', ...extra });

beforeEach(async () => {
  resetPeopleStore(); resetWorkStore(); resetOrgMemo(); resetCenterRecords(); resetTaskStore(); resetDingStore();
  await patchPerson(3,{name:'罗成',username:'罗成',role:'总监'});
  setTaskNotifier(async () => false);
  await saveBinds([{ personId: 4, userid: 'ding-test-4' }, { personId: 8, userid: 'ding-test-8' }]);
});

test('due, overdue and next-day reminders respect Shanghai boundaries and terminal states', () => {
  const ctx = context();
  assert.equal(taskReminderPlan([task()], ctx, at('16:59')).length, 0);
  const due = taskReminderPlan([task()], ctx, at('17:00'))[0];
  assert.equal(due.reminderKind, 'task_due'); assert.equal(due.personId, '4');
  assert.equal(taskReminderPlan([task()], ctx, at('18:00'))[0].reminderKind, 'task_overdue');
  assert.equal(taskReminderPlan([task({ status: '已完成' }), task({ status: '已取消' })], ctx, at('19:00')).length, 0);
  assert.equal(taskReminderPlan([task()], ctx, new Date('2026-11-24T08:59+08:00')).length, 0);
  const tomorrow = taskReminderPlan([task()], ctx, new Date('2026-11-24T09:00+08:00'))[0];
  assert.notEqual(tomorrow.id, taskReminderPlan([task()], ctx, at('18:00'))[0].id);
});

test('pending review notifies reviewer at review threshold, including legacy submission events', () => {
  const pending = task({ status: '待检查', submitted_at: '2026-11-22T18:00' });
  assert.equal(taskReminderPlan([pending], context(), at('16:59:59')).length, 0);
  const notices = taskReminderPlan([pending], context(), at('18:00'));
  assert.equal(notices.length, 1); assert.equal(notices[0].personId, '8');
  assert.equal(notices[0].reminderKind, 'review_late'); assert.match(notices[0].url, /tab=taskReview/);
  assert.equal(taskReminderPlan([task({ status: '待检查', events: [{ action: '提交检查', at: '2026-11-22T18:00' }] })], context(), at('18:00')).length, 1);
  assert.equal(taskReminderPlan([task({ status: '待检查' })], context(), at('18:00')).length, 0);
});

test('review reminder uses the final hour of the current submission, independently of the task deadline', () => {
  const pending = task({ status: '待检查', due_at: '2026-11-30T18:00', submitted_at: '2026-11-22T18:00' });
  const ctx = context({ dueSoonMinutes: 15 });
  const [notice] = taskReminderPlan([pending], ctx, at('17:00'));
  assert.equal(notice.reminderKind, 'review_due');
  assert.equal(notice.personId, '8');
  assert.equal(notice.desktopOnly, true);
  assert.match(notice.text, /2026-11-23 18:00/);
  assert.match(notice.url, /tab=taskReview/);
  assert.equal(taskReminderPlan([pending], ctx, at('17:59:59'))[0].id, notice.id);
  assert.equal(taskReminderPlan([pending], ctx, at('18:00'))[0].reminderKind, 'review_late');
  const resubmitted = { ...pending, submitted_at: '2026-11-22T18:30' };
  assert.deepEqual(taskReminderPlan([resubmitted], ctx, at('17:29:59')), []);
  assert.notEqual(taskReminderPlan([resubmitted], ctx, at('17:30'))[0].id, notice.id);
  const submission = { id: 'first', action: '提交检查', at: pending.submitted_at };
  const firstCycle = taskReminderPlan([{ ...pending, events: [submission] }], ctx, at('17:30'))[0];
  const secondCycle = taskReminderPlan([{ ...pending, events: [submission, { ...submission, id: 'second' }] }], ctx, at('17:30'))[0];
  assert.notEqual(firstCycle.id, secondCycle.id);
  assert.deepEqual(taskReminderPlan([pending], context({ taskReminders: false }), at('17:00')), []);
  assert.deepEqual(taskReminderPlan([{ ...pending, status: '已完成' }], ctx, at('17:00')), []);
});

test('scheduler delivers a review reminder once to the reviewer’s desktop before expiry', async () => {
  await saveSettings(director, { revision: 0, dailyReminders: false });
  importTasks({ tasks: [task({ status: '待检查', submitted_at: '2026-11-22T18:00' })] });
  const sends = [];
  const options = { send: async userid => { sends.push(userid); return 'work'; } };
  assert.equal((await runWorkReminders(at('17:00'), options)).sent, 0);
  assert.deepEqual(await unreadDesktopNotices('8', at('17:00')), []);
  await enableDesktopReminders('8');
  assert.equal((await runWorkReminders(at('17:01'), options)).sent, 1);
  assert.equal((await runWorkReminders(at('17:02'), options)).sent, 0);
  const [notice] = await unreadDesktopNotices('8', at('17:02'));
  assert.equal(notice.reminderKind, 'review_due');
  assert.equal(notice.button, '立即验收');
  assert.equal((await record(notice.id)).channel, 'desktop');
  assert.deepEqual(await unreadDesktopNotices('4', at('17:02')), []);
  assert.deepEqual(await unreadDesktopNotices('8', at('18:00')), []);
  assert.deepEqual(sends, []);
});

test('desktop feed drops a queued review reminder if the review has already been completed', async t => {
  const now = new Date();
  const pending = task({
    reviewer: '3', status: '待检查', submitted_at: new Date(now.getTime() - 23.5 * 3600000).toISOString()
  });
  importTasks({ tasks: [pending] });
  await enableDesktopReminders('3');
  const [notice] = taskReminderPlan([pending], await organizationContext(), now);
  assert.equal(await deliverReminder(notice, { now }), 'sent');

  const app = express();
  app.use((req, _res, next) => { req.user = director; next(); });
  app.use('/work', workRouter);
  const server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/work/center/notices/desktop`;
  const desktopIds = async () => {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    return (await response.json()).notices.map(item => item.id);
  };
  assert.deepEqual(await desktopIds(), [notice.id]);
  importTasks({ tasks: [{ ...pending, status: '已完成' }] });
  assert.deepEqual(await desktopIds(), []);
});

test('config switches, inactive recipients, invalid dates and changed deadlines are honored', () => {
  assert.equal(taskReminderPlan([task()], context({ taskReminders: false }), at('17:00')).length, 0);
  assert.equal(taskReminderPlan([task({ assignee: 'departed' }), task({ due_at: '' })], context(), at('17:00')).length, 0);
  assert.equal(taskReminderPlan([task()], context({ dueSoonMinutes: 30 }), at('17:00')).length, 0);
  const first = taskReminderPlan([task()], context(), at('17:30'))[0];
  const second = taskReminderPlan([task({ due_at: '2026-11-23T18:30' })], context(), at('17:30'))[0];
  assert.notEqual(first.id, second.id);
  assert.notEqual(first.id, taskReminderPlan([task({ assignee: '8' })], context(), at('17:30'))[0].id);
});

test('new daily roster works when legacy roster is empty; drafts do not count as submission', async () => {
  assert.equal((await getSettings(director)).members.length, 0);
  await saveSettings(director, { revision: 0, reportMembers: ['4'], weekdays: [0,1,2,3,4,5,6], deadline: '18:00' });
  const ctx = await organizationContext();
  assert.equal((await dailyReminderPlan(ctx, at('17:59'))).length, 0);
  const missing = await dailyReminderPlan(ctx, at('18:40')); // catches missed startup window
  assert.equal(missing.length, 1); assert.equal(missing[0].personId, '4');
  assert.match(missing[0].url, /tab=reports/); assert.match(missing[0].url, /date=2026-11-23/);
  await saveDaily(operator, { date: '2026-11-23', submit: false });
  assert.equal((await dailyReminderPlan(ctx, at('19:00'))).length, 1);
  await saveDaily(operator, { date: '2026-11-23', submit: true, revision: 1 });
  assert.equal((await dailyReminderPlan(ctx, at('19:00'))).length, 0);
});

test('daily reminder eligibility exactly matches work center, excludes rest days and manual exemption', async () => {
  await saveSettings(director, { revision: 0, reportMembers: ['4','8'], weekdays: [0,1,2,3,4,5,6] });
  await saveDiaryRest(director, { personId: 8, date: '2026-11-23', rest: true }, true);
  const ctx = await organizationContext(), plan = await dailyReminderPlan(ctx, at('18:00'));
  const page = await centerData(director, { date: '2026-11-23' });
  assert.deepEqual(plan.map(p => p.personId), page.people.filter(p => p.required && p.reportStatus === '未提交').map(p => p.id));
  assert.deepEqual(plan.map(p => p.personId), ['4']);
  assert.equal((await dailyReminderPlan({ ...ctx, config: { ...ctx.config, restDays: ['2026-11-23'] } }, at('18:00'))).length, 0);
  assert.equal((await dailyReminderPlan({ ...ctx, config: { ...ctx.config, weekdays: [] } }, at('18:00'))).length, 0);
  assert.equal((await dailyReminderPlan({ ...ctx, config: { ...ctx.config, dailyReminders: false } }, at('18:00'))).length, 0);
});

test('concurrent workers claim one delivery; durable sent record survives process-state reload', async () => {
  let sent = 0;
  const send = async () => { sent++; await new Promise(resolve => setTimeout(resolve, 10)); return 'at'; };
  await Promise.all([deliverReminder(item(), { now: at('17:00'), send }), deliverReminder(item(), { now: at('17:00'), send })]);
  assert.equal(sent, 1); assert.equal((await records('notice')).length, 1);
  const persisted = exportCenterRecords(); resetCenterRecords(); importCenterRecords(persisted);
  assert.equal(await deliverReminder(item(), { now: at('17:30'), send }), 'skipped'); assert.equal(sent, 1);
});

test('transient failure is persisted, backed off and retried without duplicating site notices', async () => {
  let calls = 0;
  const send = async () => { if (++calls === 1) throw new Error('temporary'); return 'work'; };
  assert.equal(await deliverReminder(item(), { now: at('17:00'), send }), 'failed');
  assert.equal(await deliverReminder(item(), { now: at('17:00:30'), send }), 'skipped');
  assert.equal(await deliverReminder(item(), { now: at('17:01'), send }), 'sent');
  assert.equal(calls, 2); const row = await record(item().id);
  assert.equal(row.attempts, 2); assert.equal(row.lastError, ''); assert.equal(row.channel, 'work');
  assert.equal((await records('notice')).length, 1);
});

test('missing binding is visible and recovers once bound, never counts as sent', async () => {
  const notice = item({ personId: '5', personName: '未绑定人员' }); let sends = 0;
  const send = async () => { sends++; return 'robot'; };
  assert.equal(await deliverReminder(notice, { now: at('18:00'), send }), 'blocked');
  assert.equal(sends, 0);
  const blocked = await record(notice.id);
  assert.equal(blocked.sentAt, undefined);
  assert.equal(blocked.attempts, 0);
  assert.equal(await deliverReminder(notice, { now: at('18:05'), send }), 'skipped');
  assert.equal(await deliverReminder(notice, { now: at('19:00'), send }), 'skipped');
  assert.deepEqual(await record(notice.id), blocked);
  await saveBinds([{ personId: 5, userid: 'newly-bound' }]);
  assert.equal(await deliverReminder(notice, { now: at('19:00:30'), send }), 'sent');
  assert.equal(sends, 1);
  assert.equal((await record(notice.id)).attempts, 1);
});

test('expired lease recovers after crash; unread/read actions do not lose delivery results', async () => {
  await writeRecord('notice', item().id, { ...item(), lease: 'old-process', leaseUntil: at('17:02').toISOString(), attempts: 1 }, 0);
  let calls = 0;
  const send = async () => { calls++; const row = await record(item().id); await writeRecord('notice', row.id, { ...row, readAt: 'read-now' }, row.revision); return 'at'; };
  assert.equal(await deliverReminder(item(), { now: at('17:01'), send }), 'skipped');
  assert.equal(await deliverReminder(item(), { now: at('17:03'), send }), 'sent');
  const row = await record(item().id); assert.equal(calls, 1); assert.equal(row.readAt, 'read-now'); assert.ok(row.sentAt);
});

test('completion during queue processing cancels send; stale failure does not retry after completion', async () => {
  let calls = 0, checks = 0;
  assert.equal(await deliverReminder(item(), { now: at('17:00'), send: async () => { calls++; }, isCurrent: async () => ++checks === 1 }), 'cancelled');
  assert.equal(calls, 0);
  importTasks({ tasks: [task()] });
  await saveSettings(director, { revision: 0, dailyReminders: false });
  const first = await runWorkReminders(at('17:00'), { send: async () => { throw new Error('unavailable'); } });
  assert.equal(first.failed, 1);
  importTasks({ tasks: [task({ status: '已完成' })] });
  const next = await runWorkReminders(at('17:05'), { send: async () => { calls++; return 'at'; } });
  assert.equal(next.candidates, 0); assert.equal(calls, 0);
});

test('scheduler sends one private work notification for all eligible daily recipients', async t => {
  await saveSettings(director, { revision: 0, reportMembers: ['4', '8'], weekdays: [0, 1, 2, 3, 4, 5, 6] });
  const env = { DINGTALK_CLIENT_ID: 'test-key', DINGTALK_CLIENT_SECRET: 'test-secret', DINGTALK_AGENT_ID: '123' };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  t.after(() => setDingTransport());
  const sent = [];
  setDingTransport(async (url, options) => {
    const route = new URL(url).pathname;
    if (route.endsWith('/accessToken')) return { json: async () => ({ accessToken: 'test-token' }) };
    assert.equal(route, '/topapi/message/corpconversation/asyncsend_v2');
    sent.push(JSON.parse(options.body));
    return { json: async () => ({ errcode: 0, task_id: 5678 }) };
  });
  assert.equal((await runWorkReminders(at('18:30'))).sent, 2);
  assert.equal((await runWorkReminders(at('18:31'))).sent, 0);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].userid_list.split(',').sort(), ['ding-test-4', 'ding-test-8']);
  assert.equal(sent[0].to_all_user, false);
  assert.doesNotMatch(JSON.stringify(sent[0].msg), /接收人|张文静/);
  assert.match(sent[0].msg.oa.message_url, /tab=reports/);
  const receipts = (await records('notice')).filter(notice => notice.sentAt);
  assert.equal(receipts.length, 2);
  assert.ok(receipts.every(notice => notice.providerTaskId === '5678'));
});

test('new reminder rules validate input and status endpoint requires director rights', async () => {
  for (const bad of [{ dueSoonMinutes: 0 }, { dueSoonMinutes: 1.5 }, { repeatReminderAt: '25:00' }, { taskReminders: 'yes' }, { dailyReminders: null }]) {
    await assert.rejects(() => saveSettings(director, { revision: 0, ...bad }), /提醒|催办/);
  }
  await saveSettings(director, { revision: 0, taskReminders: false, dailyReminders: false, dueSoonMinutes: 120, repeatReminderAt: '10:00' });
  const ctx = await organizationContext(); assert.equal(ctx.config.taskReminders, false); assert.equal(ctx.config.dueSoonMinutes, 120);
  const app = express(); app.use((req, _res, next) => { req.user = { username: req.headers['x-test-user'] || '张文静' }; next(); }); app.use('/work', workRouter);
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  try {
    const url = `http://127.0.0.1:${server.address().port}/work/center/reminders`;
    assert.equal((await fetch(url)).status, 403);
    const response = await fetch(url, { headers: { 'x-test-user': 'luocheng' } });
    assert.equal(response.status, 200); assert.ok((await response.json()).unbound.length);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

for (const scheduleFails of [false, true]) {
  test(scheduleFails ? '失败批次当天只运行一次，待核对人员不催交' : '17:50只同步一次，催交和页面复用当日数据', async t => {
    const env = { DINGTALK_CLIENT_ID: 'test-key', DINGTALK_CLIENT_SECRET: 'test-secret' };
    for (const [key, value] of Object.entries(env)) {
      const saved = process.env[key];
      process.env[key] = value;
      t.after(() => {
        if (saved === undefined) delete process.env[key];
        else process.env[key] = saved;
      });
    }
    t.after(() => {
      resetDiaryStore();
      setDingTransport();
    });
    await saveSettings(director, { revision: 0, reportMembers: ['4', '8'], weekdays: [0, 1, 2, 3, 4, 5, 6], deadline: '18:00' });
    const policy = await saveDiarySettings(director, { delivery: { useSchedule: true, useLeave: true, operatorPersonId: 4 } }, true);
    assert.equal(policy.ok, true);
    const paths = [];
    setDingTransport(async url => {
      const endpoint = new URL(url).pathname;
      if (endpoint.endsWith('/accessToken')) return { json: async () => ({ accessToken: 'test-token' }) };
      paths.push(endpoint);
      if (endpoint.endsWith('/listbyusers')) {
        if (scheduleFails) return { json: async () => ({ errcode: 500 }) };
        return { json: async () => ({ errcode: 0, result: { schedules: [
          { userid: 'ding-test-4', is_rest: 'N' }, { userid: 'ding-test-8', is_rest: 'N' }
        ] } }) };
      }
      assert.ok(endpoint.endsWith('/getleavestatus'));
      return { json: async () => ({ errcode: 0, result: { leave_status: [
        { userid: 'ding-test-8', duration_percent: 100 }
      ] } }) };
    });
    const reminders = [];
    const options = { sendBatch: async userids => { reminders.push(...userids); return 'test-receipt'; } };
    const date = '2026-11-23';
    const ctx = await organizationContext();
    const page = await centerData(director, { date });
    assert.equal(page.people.find(p => p.id === '4').required, true);
    assert.deepEqual((await dailyReminderPlan(ctx, at('18:00'))).filter(p => ['4', '8'].includes(p.personId)), []);
    await runWorkReminders(at('17:49:59'), options);
    assert.deepEqual(paths, []);

    await runWorkReminders(at('17:50:00'), options);
    assert.deepEqual(paths, ['/topapi/attendance/schedule/listbyusers', '/topapi/attendance/getleavestatus']);
    const saved = exportCenterRecords();
    resetCenterRecords();
    importCenterRecords(saved);
    const savedAttendance = await obligationBundle(date);
    assert.equal(savedAttendance.attendance.get(4).pending, scheduleFails);
    assert.equal(savedAttendance.attendance.get(8).exempt, true);
    await runWorkReminders(at('18:00'), options);
    await runWorkReminders(at('18:15'), options);
    await centerData(director, { date });
    assert.equal(paths.length, 2);
    assert.deepEqual(reminders, scheduleFails ? [] : ['ding-test-4']);

    await saveBinds([{ personId: 8, userid: 'rebound' }]);
    assert.equal((await obligationBundle(date)).attendance.get(8).pending, true);
    assert.equal((await obligationBundle(date)).attendance.get(8).exempt, false);
    assert.equal((await obligationBundle(date)).attendance.get(4).pending, scheduleFails);
    assert.equal((await obligationBundle('2026-11-22')).attendance.get(8).pending, true);
    assert.equal(paths.length, 2);
  });
}

test('daily batch retries only unresolved current recipients after backoff', async () => {
  const first = item({ id: 'daily:test:first', personId: '4', reminderKind: 'daily_missing' });
  const second = item({ id: 'daily:test:second', personId: '8', reminderKind: 'daily_missing' });
  const invalid = item({ id: 'daily:test:invalid', personId: '5', reminderKind: 'daily_missing' });
  let now = at('18:00');
  let secondSubmitted = false;
  const sends = [];
  const options = {
    now: () => now,
    resolveUser: personId => personId === '5' ? 'unintended,recipient' : 'ding-' + personId,
    isCurrent: async candidate => candidate !== second || !secondSubmitted,
    sendBatch: async userids => {
      sends.push(userids);
      if (sends.length === 1) throw Object.assign(new Error('temporarily unavailable'), { code: 88 });
      return 'receipt';
    }
  };
  assert.deepEqual(await deliverDailyNotices([first, second, invalid], options),
    { sent: 0, failed: 2, blocked: 1, skipped: 0, cancelled: 0 });
  assert.equal((await record(first.id)).providerErrorCode, '88');
  now = at('18:00:30');
  assert.equal((await deliverDailyNotices([first, second, invalid], options)).skipped, 3);
  secondSubmitted = true;
  now = at('18:01');
  assert.equal((await deliverDailyNotices([first, second, invalid], options)).sent, 1);
  assert.deepEqual(sends, [['ding-4', 'ding-8'], ['ding-4']]);
  assert.equal((await record(first.id)).providerTaskId, 'receipt');
  assert.equal((await record(first.id)).providerErrorCode, '');
  assert.equal((await record(second.id)).sentAt, undefined);
  assert.equal((await record(invalid.id)).attempts, 0);
});

test('daily work notifications split eligible recipients into groups of at most 100', async () => {
  const items = Array.from({ length: 102 }, (_, index) =>
    item({ id: 'daily:limit:' + index, personId: String(index), reminderKind: 'daily_missing' }));
  const batches = [];
  const result = await deliverDailyNotices(items, {
    resolveUser: personId => personId === '0' ? '' : 'ding-' + personId,
    isCurrent: async () => true,
    sendBatch: async userids => { batches.push(userids); return 'receipt-' + batches.length; }
  });
  assert.equal(result.sent, 101);
  assert.equal(result.blocked, 1);
  assert.deepEqual(batches.map(users => users.length), [100, 1]);
  assert.equal(new Set(batches.flat()).size, 101);
});
