import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import express from 'express';
import { resetPeopleStore, patchPerson } from '../src/modules/people/store.js';
import { resetCenterRecords } from '../src/modules/work/center-db.js';
import { resetOrgMemo } from '../src/modules/work/diary.js';
import { workRouter } from '../src/modules/work/router.js';

test('work plans persist through HTTP requests and are visible to authorized teammates only', async t => {
  resetPeopleStore();
  resetCenterRecords();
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
});
