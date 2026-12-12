import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createGrant, createShop, patchPerson, resetPeopleStore } from '../src/modules/people/store.js';
import { day, resetCenterRecords } from '../src/modules/work/center-db.js';
import { getDiary, resetOrgMemo, saveDiary, saveDiaryImage } from '../src/modules/work/diary.js';
import { resetWorkStore } from '../src/modules/work/store.js';
import { resetTaskStore } from '../src/modules/work/tasks.js';
import { workRouter } from '../src/modules/work/router.js';
import { model } from '../public/shared/modules/work-performance-model.js';

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+jmYAAAAASUVORK5CYII=';
const director = '罗成';
const manager = '沈子晗';
const supervisor = '杨润泽';
const assistant = '陈明婧';
const shopWeights = { listing: 15, sourcing: 20, optimization: 10, basic: 25, evidence: 15, completion: 10, timeliness: 5 };
const groups = { listing: 'output', sourcing: 'output', optimization: 'output', basic: 'quality', evidence: 'quality', completion: 'tasks', timeliness: 'tasks', reporting: 'reports' };
const rulesFor = weights => Object.fromEntries(Object.entries(weights).map(([key, points]) => [key, { points, group: groups[key] }]));

test('product quality waits for every reported SKU in each group in trial and full-month scoring', () => {
  const rules = rulesFor(shopWeights);
  const through = '2026-12-10';
  const window = { through, elapsedDays: 10, totalDays: 31 };
  const product = (sku, proofs = 1) => ({ sku, proofs });
  const report = (shopId, date, listing, optimization, unidentified = 0) => ({
    shopId, date, metrics: { listing: { products: listing }, optimization: { products: optimization, unidentified } },
  });
  const review = (shopId, metric, sku, result, date = through) => ({
    kind: metric === 'listing' ? 'basic' : 'evidence', product: { shopId, metric, sku }, result, date,
  });
  const stores = [
    report(1, '2026-12-09', [product('UP')], [product('A'), product('B', 0)]),
    report(1, through, [product('UP')], [product('A')]),
    report(2, through, [], [product('A')]),
    report(2, '2026-12-11', [], [product('C')]),
  ];
  const reviews = [review('1', 'listing', 'UP', 'approved'), review(1, 'optimization', 'A', 'approved'),
    { kind: 'evidence', result: 'approved', date: through }, review(1, 'optimization', 'OLD', 'approved')];
  const read = (qualityReviews, storeReports = stores, isTrial = true) => {
    const person = { bonusCents: 120000, targets: { listing: 10, sourcing: 0, optimization: 10 }, records: [], shops: [],
      assignedTasks: [], pendingClaims: [], reports: [], qualityReviews, imported: { storeReports } };
    return (isTrial ? model.calculateTrial(person, rules, window, qualityReviews) : model.calculate(person, rules)).metrics;
  };
  const metric = (items, key) => items.find(item => item.key === key);
  let trial = read(reviews);
  assert.equal(metric(trial, 'basic').earned, 32.69);
  assert.deepEqual([metric(trial, 'evidence').checked, metric(trial, 'evidence').target, metric(trial, 'evidence').earned], [1, 3, null]);
  assert.equal(metric(read(reviews, stores, false), 'evidence').earned, null);
  const outcomes = [...reviews, review(1, 'optimization', 'B', 'returned'), review(2, 'optimization', 'A', 'approved')];
  trial = read(outcomes);
  assert.deepEqual([metric(trial, 'evidence').checked, metric(trial, 'evidence').target, metric(trial, 'evidence').earned], [3, 3, 13.07]);
  assert.equal(metric(read(outcomes, stores, false), 'evidence').earned, null);
  const complete = [...outcomes, review(2, 'optimization', 'C', 'returned', '2026-12-11')];
  assert.equal(metric(read(complete, stores, false), 'evidence').earned, 9.81);
  const missingSku = [...stores, report(2, through, [], [], 1)];
  assert.deepEqual([metric(read(complete, missingSku), 'evidence').pendingReview, metric(read(complete, missingSku), 'evidence').earned], [1, null]);
  const revoked = outcomes.map(item => item.product?.sku === 'B' ? { ...item, result: null } : item);
  assert.equal(metric(read(revoked), 'evidence').earned, null);
});

test('product targets redistribute only the profile product budget in trial and settlement', () => {
  const date = '2026-12-10';
  const window = { through: date, elapsedDays: 31, totalDays: 31 };
  const person = {
    bonusCents: 120000, shops: ['店铺'], assignedTasks: [], pendingClaims: [], reports: [{ date, status: 'submitted' }],
    records: model.productKeys.map(type => ({ reference: type, shop: '店铺', source: '店铺日报', listing: 0, sourcing: 0, optimization: 0, [type]: 1 })),
    qualityReviews: ['listing', 'optimization'].map((type, index) => ({ kind: index ? 'evidence' : 'basic', date, result: 'approved', product: { shopId: '1', metric: type, sku: type } })),
    imported: { sourcingAvailable: true, storeReports: [{ date, shopId: '1',
      metrics: Object.fromEntries(model.productKeys.map(key => [key, { products: [{ sku: key, proofs: 1 }] }])),
    }] },
  };
  for (const [profile, budget, taskCap] of [['shop', 65, 25], ['tasks', 25, 65]]) {
    const matrix = Array.from({ length: 8 }, (_, selection) =>
      Object.fromEntries(model.productKeys.map((key, index) => [key, (selection >> index) & 1])));
    for (const targets of matrix) {
      const productCap = Object.values(targets).some(Boolean) ? budget : 0;
      const expectedTaskCap = productCap ? taskCap : 90;
      for (const period of [window, null]) {
        const rules = model.rulesForProfile(rulesFor(shopWeights), profile);
        const candidate = { ...person, targets };
        const scored = model.assess(candidate, rules, period);
        assert.deepEqual([scored.scoreBasis, scored.points, scored.amount], [productCap + 10, 100, 120000]);
        const planned = model.plannedWeights(rules, targets);
        assert.ok(scored.metrics.filter(metric => metric.group !== 'tasks').every(metric => metric.points === (planned.get(metric.key) ?? 0)));
        assert.deepEqual([...planned], [...model.plannedWeights(rules, Object.fromEntries(Object.entries(targets).map(([key, target]) => [key, target * 50])))]);
        assert.equal(scored.metrics.find(metric => metric.key === 'sourcing').applies, targets.sourcing > 0);
        assert.equal(scored.metrics.find(metric => metric.key === 'basic').applies, targets.listing > 0);
        assert.equal(scored.metrics.find(metric => metric.key === 'evidence').applies, targets.optimization > 0);
        const withUnfinishedTask = model.assess({ ...candidate, assignedTasks: [{ category: 'other', state: 'unfinished', dueAt: date }] }, rules, period);
        const totalCap = productCap + expectedTaskCap + 10;
        assert.deepEqual([withUnfinishedTask.scoreBasis, withUnfinishedTask.points], [totalCap, Number(((productCap + 10) * 100 / totalCap).toFixed(2))]);
        const taskMetrics = withUnfinishedTask.metrics.filter(metric => metric.group === 'tasks');
        assert.equal(taskMetrics.reduce((total, metric) => total + metric.points, 0), expectedTaskCap);
        if (!productCap) assert.deepEqual(taskMetrics.map(metric => metric.points), [60, 30]);
        assert.ok(withUnfinishedTask.metrics.every(metric => metric.points === (planned.get(metric.key) ?? 0)));
      }
    }
  }
  const pending = { ...person, targets: { listing: 1, sourcing: 0, optimization: 0 }, qualityReviews: [], reports: [] };
  const rules = model.rulesForProfile(rulesFor(shopWeights), 'shop');
  assert.deepEqual([model.assess(pending, rules, window).scoreBasis, model.assess(pending, rules, window).points], [65, 37.51]);
  assert.equal(model.assess(pending, rules, null).points, null);

  const withTask = { ...person, targets: { listing: 0, sourcing: 0, optimization: 0 }, reports: [], assignedTasks: [
    { category: 'other', state: 'approved', dueAt: '2026-12-11', completedAt: '2026-12-11', deadline: '2026-12-11T18:00:00+08:00', acceptedAt: '2026-12-11T16:00:00+08:00' },
  ] };
  const beforeDue = model.assess(withTask, rules, window);
  assert.deepEqual([beforeDue.scoreBasis, beforeDue.points, beforeDue.amount], [0, null, null]);
  const afterDue = model.assess(withTask, rules, { ...window, through: '2026-12-11' });
  assert.deepEqual([afterDue.scoreBasis, afterDue.points, afterDue.amount], [90, 100, 120000]);
  const unusedSource = model.assess({ ...person, imported: { ...person.imported, sourcingAvailable: false }, reports: [], targets: { listing: 0, optimization: 0, sourcing: 1 } }, rules, window);
  assert.deepEqual([unusedSource.scoreBasis, unusedSource.points, unusedSource.amount], [65, null, null]);
});

test('daily report weight is separate and scores verified submissions while exempt days do not count', () => {
  const first = '2026-12-01';
  const last = '2026-12-05';
  const window = { through: last, elapsedDays: 5, totalDays: 31 };
  const reports = ['submitted', 'submitted', 'submitted', 'missing', 'exempt'].map((status, index) => ({ date: `2026-12-0${index + 1}`, status }));
  const person = {
    bonusCents: 120000, shops: [], assignedTasks: [], pendingClaims: [], records: [], qualityReviews: [],
    targets: { listing: 0, optimization: 0, sourcing: 0 }, reports, imported: { storeReports: [] },
  };
  for (const profile of ['shop', 'tasks']) {
    const rules = model.rulesForProfile(rulesFor(shopWeights), profile);
    for (const period of [window, null]) {
      const score = model.assess(person, rules, period);
      const report = score.metrics.find(metric => metric.key === 'reporting');
      assert.deepEqual([report.actual, report.target, report.earned, score.scoreBasis, score.points, score.amount], [3, 4, 7.5, 10, 75, 90000]);
      const unverified = { ...person, reports: [...reports, { date: first, status: 'pending' }] };
      assert.equal(model.assess(unverified, rules, period).points, null);
    }
  }
});

test('authorized scopes, product recheck, locked snapshot and payout records survive new requests', async t => {
  resetPeopleStore(); resetWorkStore(); resetOrgMemo(); resetCenterRecords(); resetTaskStore();
  await patchPerson(3, { name: director, username: director, role: '总监' });
  await patchPerson(5, { role: '助理', supervisor, lineManager: manager });
  await patchPerson(7, { role: '助理', lineManager: '韩梦凯' });
  const prior = new Date(`${day()}T00:00:00Z`);
  prior.setUTCDate(prior.getUTCDate() - 1);
  const date = prior.toISOString().slice(0, 10);
  const month = date.slice(0, 7);
  const shop = await createShop({ name: '结算验收店铺' });
  assert.equal(shop.ok, true, shop.error);
  const shopId = String(shop.shop.id);
  const grant = await createGrant({ personId: 5, shopId, role: '助理', startOn: `${month}-01` });
  assert.equal(grant.ok, true, grant.error);
  resetOrgMemo();
  const sku = 'SKU-ASSISTANT-001';
  const image = await saveDiaryImage({ username: assistant }, { date, shopId, fieldKey: '优化:1:basic', name: '凭证.png', mime: 'image/png', data: png });
  assert.equal(image.ok, true, image.error);
  const diary = await getDiary({ username: assistant }, { date }, false);
  assert.equal(diary.ok, true, diary.error);
  const written = await saveDiary({ username: assistant }, { date, status: '已提交', reports: [{ shopId, items: { 优化: { count: 1, products: [{ position: 1, sku, basic: image.image }] } } }] }, false);
  assert.equal(written.ok, true, written.error);

  const app = express();
  app.use((req, _res, next) => { req.user = { username: decodeURIComponent(req.get('x-test-user')) }; next(); });
  app.use('/api/work', workRouter);
  const server = await new Promise(resolve => { const value = app.listen(0, '127.0.0.1', () => resolve(value)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/work/center?view=assistant-efficiency&month=${month}`;
  const request = async (user, body) => {
    const res = await fetch(url, { method: body === undefined ? 'GET' : 'POST', headers: { 'x-test-user': encodeURIComponent(user), 'content-type': 'application/vnd.xm-work+json' }, ...(body === undefined ? {} : { body: JSON.stringify({ month, ...body }) }) });
    return { status: res.status, data: await res.json() };
  };
  const allowed = await request(supervisor);
  assert.equal(allowed.status, 200, allowed.data.error);
  assert.deepEqual(allowed.data.months[0].people.map(person => person.name), [assistant]);
  const managerView = await request(manager);
  assert.equal(managerView.data.months[0].people.some(person => person.id === '5'), true);
  assert.equal((await request(assistant)).status, 403);
  const owner = await request(director);
  assert.equal(owner.status, 200, owner.data.error);
  assert.ok(owner.data.months[0].people.length >= 2);
  assert.equal((await request(supervisor, { field: 'settings', revision: 0, changes: { 7: { bonus: 100, profile: 'shop' } } })).status, 403);
  const settings = await request(supervisor, { field: 'settings', revision: 0, changes: { 5: { bonus: 120000, profile: 'shop', targets: { listing: 0, optimization: 8, sourcing: 0 } } } });
  assert.equal(settings.status, 200, settings.data.error);
  assert.equal((await request(supervisor, { field: 'settings', revision: 0, changes: { 5: { bonus: 100 } } })).status, 409);
  const id = JSON.stringify(['5', 'optimization', shopId, sku]);
  const item = { id, date, kind: 'evidence', product: { shopId, metric: 'optimization', sku }, history: [] };
  const audit = async (revision, history) => request(supervisor, { field: 'quality', revision, changes: { 5: [{ ...item, history }] } });
  const initial = { action: 'review', result: 'returned', reason: '缺少前后对照' };
  const fail = await audit(settings.data.record.revision, [initial]);
  assert.equal(fail.status, 200, fail.data.error);
  assert.equal(fail.data.record.quality[5][0].phase, 'rework');
  const rework = { action: 'rework', reason: '补齐前后截图', proof: '凭证-002' };
  const repaired = await audit(fail.data.record.revision, [initial, rework]);
  assert.equal(repaired.status, 200, repaired.data.error);
  const checked = await audit(repaired.data.record.revision, [initial, rework, { action: 'recheck', result: 'approved' }]);
  assert.equal(checked.status, 200, checked.data.error);
  assert.deepEqual(checked.data.record.quality[5][0].history.map(event => event.action), ['review', 'rework', 'recheck']);
  const locked = await request(supervisor, { field: 'ledger', id: '5', revision: checked.data.record.revision, event: { type: 'lock', bill: { amount: 12345678 } } });
  assert.equal(locked.status, 200, locked.data.error);
  const bill = locked.data.record.ledger[5][0].bill;
  assert.equal(bill.mode, 'rehearsal');
  assert.notEqual(bill.amount, 12345678);
    assert.equal(bill.scoreBasis, 75);
    assert.equal(bill.metrics.find(metric => metric.key === 'evidence').earned, 39);
  assert.equal(bill.metrics.find(metric => metric.key === 'reporting').points, 10);
  assert.equal(bill.amount, bill.gross);
  const payment = await request(supervisor, { field: 'ledger', id: '5', revision: locked.data.record.revision, event: { type: 'payment', payment: { cents: bill.amount, date: day(), reference: 'TEST-1' } } });
  assert.equal(payment.status, 200, payment.data.error);
  const corrected = await request(supervisor, { field: 'ledger', id: '5', revision: payment.data.record.revision, event: { type: 'correction', payment: { cents: bill.amount + 1, date: day(), reference: 'TEST-2', note: '测试更正' } } });
  assert.equal(corrected.status, 200, corrected.data.error);
  const fromManager = await request(manager);
  assert.deepEqual(fromManager.data.state[month].ledger[5].map(event => event.type), ['lock', 'payment', 'correction']);
  assert.equal(fromManager.data.state[month].ledger[5][0].bill.amount, bill.amount);
});
