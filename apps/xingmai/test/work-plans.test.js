import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import express from 'express';
import { resetPeopleStore, patchPerson } from '../src/modules/people/store.js';
import { resetCenterRecords } from '../src/modules/work/center-db.js';
import { resetOrgMemo } from '../src/modules/work/diary.js';
import { workRouter } from '../src/modules/work/router.js';
import { listPlans, savePlan } from '../src/modules/work/plans.js';
import { importTasks, resetTaskStore } from '../src/modules/work/tasks.js';

test('plan reporting groups follow the viewer’s direct branches and retain groups without plans', async () => {
  resetPeopleStore();
  resetCenterRecords();
  resetTaskStore();
  await patchPerson(3, { name: '罗成', username: '罗成', role: '总监' });
  await patchPerson(4, { role: '储备', lineManager: '沈子晗' });
  await patchPerson(9, { role: '储备', supervisor: '杨润泽' });
  await patchPerson(11, { role: '主管', lineManager: '沈子晗' });
  await patchPerson(14, { role: '主管', lineManager: '沈子晗' });
  await patchPerson(5, { role: '助理', supervisor: '杨润泽', reserve: '崔安琪' });
  resetOrgMemo();

  const owner = { username: '陈明婧' };
  const itemId = 'plan:' + randomUUID();
  await savePlan(owner, itemId, { kind: 'week', period: '2026-12-07', date: '2026-12-09',
    revision: 0, title: '小组周计划', note: '' });

  const director = await listPlans({ username: '罗成' });
  const manager = await listPlans({ username: '沈子晗' });
  const supervisor = await listPlans({ username: '杨润泽' });
  const peer = await listPlans({ username: '韩梦凯' });
  const employee = await listPlans(owner);
  const ownerGroup = data => data.people.find(person => person.name === owner.username)?.reportingGroupId;

  assert.ok(director.reportingGroups.some(group => group.id === '1' && group.name === '沈子晗组'));
  assert.equal(ownerGroup(director), '1');
  for (const name of ['张文静组', '张鹏组', '杨润泽组', '高丽男组']) {
    assert.ok(manager.reportingGroups.some(group => group.name === name), name);
  }
  assert.equal(ownerGroup(manager), '8');
  assert.deepEqual(manager.items.map(item => item.id), [itemId]);
  assert.ok(supervisor.reportingGroups.some(group => group.id === '9' && group.name === '崔安琪组'));
  assert.equal(ownerGroup(supervisor), '9');
  assert.equal(ownerGroup(peer), undefined);
  assert.deepEqual(peer.items, []);
  assert.deepEqual(employee.reportingGroups, []);
});

test('work plans persist through HTTP requests and are visible to authorized teammates only', async t => {
  resetPeopleStore();
  resetCenterRecords();
  resetTaskStore();
  await patchPerson(3, { name: '罗成', username: '罗成', role: '总监' });
  await patchPerson(11, { role: '主管' });
  await patchPerson(5, { role: '助理', supervisor: '杨润泽' });
  await patchPerson(7, { role: '助理', supervisor: '高丽男' });
  resetOrgMemo();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { username: decodeURIComponent(req.get('x-test-user')) };
    next();
  });
  app.use('/api/work', workRouter);
  const server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/work/center';
  const request = async (user, id, body) => {
    const response = await fetch(body ? base : base + '?view=plans', {
      method: body ? 'PUT' : 'GET',
      headers: { 'x-test-user': encodeURIComponent(user), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify({ ...body, resource: 'plan', id }) : undefined,
    });
    return { status: response.status, data: await response.json() };
  };
  const owner = '陈明婧', lead = '杨润泽', peer = '王博';
  const id = 'plan:' + randomUUID();
  const input = { kind: 'week', period: '2026-12-07', date: '2026-12-09', revision: 0, title: '整理周计划', note: '交付计划明细\n核对日期' };
  const created = await request(owner, id, input);
  assert.equal(created.status, 200, created.data.error);
  assert.equal(created.data.item.status, 'todo');
  assert.equal(created.data.item.note, input.note);
  assert.deepEqual(await request(owner, id, input), created);
  assert.deepEqual((await request(owner)).data.items, [created.data.item]);
  assert.deepEqual((await request(lead)).data.items, [created.data.item]);
  assert.deepEqual((await request(peer)).data.items, []);
  assert.equal((await request(lead, id, { ...input, revision: 1 })).status, 404);
  assert.equal((await request(peer, id, { action: 'status', revision: 1, status: 'done' })).status, 404);
  assert.equal((await request('不存在的账号')).status, 403);

  const select = status => request(owner, id, { action: 'status', revision: 1, status });
  const concurrent = await Promise.all([select('doing'), select('blocked')]);
  assert.deepEqual(concurrent.map(result => result.status).sort(), [200, 409]);
  const updated = concurrent.find(result => result.status === 200).data.item;
  const complete = await request(owner, id, { action: 'status', revision: updated.revision, status: 'done' });
  assert.equal(complete.data.item.prior, updated.status);
  assert.equal((await request(lead)).data.items[0].status, 'done');
  const restored = await request(owner, id, { action: 'status', revision: complete.data.item.revision, status: updated.status });
  assert.equal(restored.data.item.status, updated.status);

  const monthId = 'plan:' + randomUUID();
  const monthly = { ...input, kind: 'month', period: '2026-12', date: '', title: '整理月计划' };
  assert.equal((await request(owner, monthId, { ...monthly, date: '2027-01-01' })).status, 400);
  assert.equal((await request(owner, monthId, monthly)).status, 200);
  assert.equal((await request(owner)).data.items.length, 2);

  const wholeId = 'plan:' + randomUUID();
  const whole = { ...input, schedule: 'week', date: '', title: '本周内完成' };
  const wholePlan = (await request(owner, wholeId, whole)).data.item;
  assert.deepEqual([wholePlan.date, wholePlan.startDate, wholePlan.endDate], ['', '2026-12-07', '2026-12-13']);
  const betweenId = 'plan:' + randomUUID();
  const range = { ...input, schedule: 'range', date: '', title: '跨日计划', startDate: '2026-12-10', endDate: '2026-12-12' };
  assert.equal((await request(owner, betweenId, { ...range, endDate: '2026-12-08' })).status, 400);
  assert.equal((await request(owner, betweenId, { ...range, endDate: '2026-12-14' })).status, 400);
  const between = (await request(owner, betweenId, range)).data.item;
  assert.deepEqual([between.date, between.startDate, between.endDate], ['', range.startDate, range.endDate]);
  const completeRange = (await request(owner, betweenId, { action: 'status', revision: between.revision, status: 'done' })).data.item;
  assert.deepEqual([completeRange.startDate, completeRange.endDate, completeRange.status], [range.startDate, range.endDate, 'done']);
  assert.ok((await request(lead)).data.items.some(item => item.id === wholeId && item.schedule === 'week'));

  const published = { id: 'published-to-owner', title: '核对活动清单', status: '待执行', due_at: '2026-12-11T18:00',
    assignee: '5', publisher: '8', reviewer: '8', revision: 1, events: [] };
  const privateTask = { ...published, id: 'owner-only', title: '确认库存', publisher: '3', reviewer: '3' };
  const hiddenTask = { ...privateTask, id: 'other-team-task', assignee: '7' };
  importTasks({ tasks: [published, privateTask, hiddenTask] });
  const searchTasks = async (user, q) => (await fetch(base + '?' + new URLSearchParams({ view: 'plan-tasks', q }), {
    headers: { 'x-test-user': encodeURIComponent(user) },
  })).json();
  const task = { id: published.id, title: published.title, status: published.status, dueDate: '2026-12-11' };
  assert.equal((await request(owner)).data.canLinkTasks, true);
  assert.deepEqual((await searchTasks(owner, '活动')).tasks, [task]);
  assert.deepEqual((await searchTasks(owner, '库存')).tasks.map(item => item.id), [privateTask.id]);
  assert.equal((await request(owner, betweenId, { ...range, revision: completeRange.revision, taskId: hiddenTask.id })).status, 404);

  const linked = await request(owner, betweenId, { ...range, revision: completeRange.revision, taskId: published.id });
  assert.equal(linked.status, 200, linked.data.error);
  assert.deepEqual(linked.data.item.task, task);
  assert.deepEqual((await request(lead)).data.items.find(item => item.id === betweenId).task, task);
  const statusOnly = await request(owner, betweenId, { action: 'status', revision: linked.data.item.revision, status: 'doing' });
  assert.deepEqual(statusOnly.data.item.task, task);
  assert.equal((await searchTasks(owner, '活动')).tasks[0].status, published.status);

  const monthLink = await request(owner, monthId, { ...monthly, revision: 1, taskId: privateTask.id });
  assert.equal(monthLink.data.item.task.id, privateTask.id);
  const teamMonth = (await request(lead)).data.items.find(item => item.id === monthId);
  assert.equal(teamMonth.task, undefined);
  assert.equal(teamMonth.taskUnavailable, undefined);
  importTasks({ tasks: [published, hiddenTask] });
  const retained = await request(owner, monthId, { ...monthly, revision: monthLink.data.item.revision, note: '编辑计划内容' });
  assert.equal(retained.data.item.taskUnavailable, true);
  const unlinked = await request(owner, monthId, { ...monthly, revision: retained.data.item.revision, taskId: '' });
  assert.equal(unlinked.status, 200, unlinked.data.error);
  assert.equal(unlinked.data.item.taskUnavailable, undefined);

  const pendingMonth = await request(owner, monthId, { ...monthly, revision: unlinked.data.item.revision, taskId: published.id });
  assert.equal(pendingMonth.status, 200, pendingMonth.data.error);
  const act = async (user, action, revision) => {
    const response = await fetch(base.replace(/center$/, 'tasks/action'), {
      method: 'POST',
      headers: { 'x-test-user': encodeURIComponent(user), 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: published.id, action, revision, note: '活动清单核对完成' }),
    });
    const result = await response.json();
    assert.equal(response.status, 200, result.error);
    return result.task;
  };
  const submitted = await act(owner, 'submit', published.revision);
  assert.equal(submitted.status, '待检查');
  const beforeApproval = (await request(owner)).data.items;
  assert.equal(beforeApproval.find(item => item.id === betweenId).status, 'doing');
  assert.equal(beforeApproval.find(item => item.id === monthId).status, 'todo');
  const approved = await act(lead, 'approve', submitted.revision);
  assert.equal(approved.status, '已完成');
  for (const user of [owner, lead]) {
    const plans = (await request(user)).data.items;
    for (const planId of [betweenId, monthId]) {
      const plan = plans.find(item => item.id === planId);
      assert.equal(plan.status, 'done');
      assert.equal(plan.completedByTask, true);
      assert.equal(plan.task.status, '已完成');
    }
  }
  const tryRestore = await request(owner, monthId, { action: 'status', status: 'todo', revision: pendingMonth.data.item.revision });
  assert.equal(tryRestore.status, 200, tryRestore.data.error);
  assert.equal(tryRestore.data.item.status, 'done');
  const newLinkedPlan = await request(owner, 'plan:' + randomUUID(), { ...input, taskId: published.id });
  assert.equal(newLinkedPlan.status, 200, newLinkedPlan.data.error);
  assert.equal(newLinkedPlan.data.item.status, 'done');

  for (const draft of [input, monthly]) {
    const inProgressId = 'plan:' + randomUUID();
    assert.equal((await request(owner, inProgressId, { ...draft, status: 'invalid' })).status, 400);
    const inProgress = await request(owner, inProgressId, { ...draft, status: 'doing' });
    assert.equal(inProgress.status, 200, inProgress.data.error);
    assert.equal(inProgress.data.item.status, 'doing');
    const markedDone = await request(owner, inProgressId, { action: 'status', revision: inProgress.data.item.revision, status: 'done' });
    assert.equal(markedDone.data.item.prior, 'doing');
    assert.equal((await request(lead)).data.items.find(item => item.id === inProgressId).status, 'done');
  }

  const postponedId = 'plan:' + randomUUID();
  const initialRange = (await request(owner, postponedId, range)).data.item;
  const incomplete = { action: 'status', status: 'incomplete', revision: initialRange.revision };
  assert.equal((await request(owner, postponedId, { ...incomplete, incompleteReason: '   ' })).status, 400);
  const reason = '供应商周五才能确认';
  const kept = (await request(owner, postponedId, { ...incomplete, incompleteReason: reason })).data.item;
  assert.deepEqual([kept.status, kept.incompleteReason, kept.period], ['incomplete', reason, range.period]);
  const move = { ...incomplete, revision: kept.revision, incompleteReason: reason, postpone: true };
  const moved = (await request(owner, postponedId, move)).data.item;
  assert.deepEqual([moved.id, moved.period, moved.startDate, moved.endDate, moved.postponedFrom],
    [postponedId, '2026-12-14', '2026-12-17', '2026-12-19', '2026-12-10']);
  assert.equal((await request(owner, postponedId, move)).status, 409);
  assert.deepEqual((await request(lead)).data.items.find(item => item.id === postponedId), moved);

  const movedMonth = (await request(owner, 'plan:' + randomUUID(),
    { ...monthly, date: '2026-12-29', status: 'incomplete', incompleteReason: reason, postpone: true })).data.item;
  assert.deepEqual([movedMonth.period, movedMonth.date, movedMonth.status, movedMonth.incompleteReason],
    ['2027-01', '2027-01-05', 'incomplete', reason]);
  const movedWholeWeek = (await request(owner, 'plan:' + randomUUID(),
    { ...whole, period: '2026-12-28', status: 'incomplete', incompleteReason: reason, postpone: true })).data.item;
  assert.deepEqual([movedWholeWeek.period, movedWholeWeek.startDate, movedWholeWeek.endDate],
    ['2027-01-04', '2027-01-04', '2027-01-10']);
});
