import { Router } from 'express';
import { access, diarySettingsScopes, isTaskAssignee } from './center-access.js';
import { day, fault, record, records, stamp, validDay, writeRecord } from './center-db.js';
import { eligibility } from './center-reporting.js';
import { diarySummary } from './diary.js';
import { reminderTasks } from './tasks.js';
import { model } from '../../../public/shared/modules/work-performance-model.js';
import { reviewItems, snapshot, state as ledgerState } from '../../../public/shared/modules/work-performance-ledger.js';

const bucket = 'assistant-pay';
const ownerNames = new Set(['罗成', 'luocheng']);
const assigneeRoles = new Set(['助理', '运营助理']);
const managers = new Set(['主管', '经理']);
const metrics = { listing: '上品', optimization: '优化', sourcing: '选品' };
const proofKeys = ['main', 'display', 'basic', 'skuInfo', 'detail', 'materials', 'mainVideo'];
const profiles = new Set(['shop', 'tasks']);
const results = new Set(['approved', 'returned']);
const qualityKinds = new Set(['basic', 'evidence']);
const number = value => Number.isSafeInteger(value) && value >= 0;
const text = (value, length = 250) => typeof value === 'string' ? value.trim().slice(0, length) : '';
const has = (value, key) => Object.hasOwn(value || {}, key);

const groups = [
  { id: 'output', title: '有效产出', points: 45, color: 'blue' },
  { id: 'quality', title: '交付质量', points: 40, color: 'purple' },
  { id: 'tasks', title: '任务履约', points: 15, color: 'teal' },
];
const rules = {
  listing: { label: '合格上品', group: 'output', dailyTarget: 3, points: 15 },
  sourcing: { label: '有效选品', group: 'output', dailyTarget: 1, points: 20 },
  optimization: { label: '有效优化', group: 'output', dailyTarget: 2, points: 10 },
  basic: { label: '商品基础合规', group: 'quality', points: 25 },
  evidence: { label: '成果凭证与变更', group: 'quality', points: 15 },
  completion: { label: '独立任务验收', group: 'tasks', points: 10 },
  timeliness: { label: '独立任务按时提交', group: 'tasks', points: 5 },
};
const taskPoints = { listing: 10, sourcing: 13, optimization: 7, completion: 20, timeliness: 10 };
const taskRules = Object.fromEntries(Object.entries(rules).map(([key, rule]) => [key, { ...rule, points: taskPoints[key] ?? rule.points }]));

export function performanceScope(user, ctx) {
  const actor = ctx.me;
  const owner = ownerNames.has(String(user?.username || '').toLowerCase()) && (ownerNames.has(String(actor?.username || '').toLowerCase()) || actor?.employeeNo === 'XM001');
  const allowed = Boolean(actor?.id && actor.status !== '离职' && (owner || managers.has(actor.role) && actor.orgRole !== '储备'));
  const within = person => assigneeRoles.has(person?.role) && person.status !== '离职';
  const subordinate = person => person.ancestorIds?.includes(actor.id);
  return { allowed, owner, read: person => allowed && within(person) && (owner || subordinate(person)), edit: person => allowed && within(person) && Boolean(subordinate(person)) };
}

function monthBounds(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '')) fault('请选择有效的考核月份');
  const from = `${month}-01`, last = new Date(`${from}T00:00:00Z`);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const end = last.toISOString().slice(0, 10);
  const today = day();
  if (from > today) fault('该考核月份尚未开始');
  const to = end < today ? end : today;
  const days = Array.from({ length: +to.slice(8) }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);
  return { from, to, days, today, partial: today <= end };
}

function monthsForToday() {
  const current = day().slice(0, 7);
  const prior = new Date(`${current}-01T00:00:00Z`);
  prior.setUTCDate(0);
  return [current, prior.toISOString().slice(0, 7)];
}

async function readMonth(month) {
  const entry = await record(`${bucket}:${month}`);
  return entry || { month, revision: 0, settings: { bases: {}, profiles: {}, locked: {}, targets: {} }, quality: {}, exemptions: {}, ledger: {} };
}

function restricted(entry, people) {
  const allowed = new Set(people.map(person => person.id));
  const filter = values => Object.fromEntries(Object.entries(values || {}).filter(([id]) => allowed.has(id)));
  return { revision: entry.revision, settings: Object.fromEntries(Object.entries(entry.settings).map(([key, values]) => [key, filter(values)])), quality: filter(entry.quality), exemptions: filter(entry.exemptions), ledger: filter(entry.ledger) };
}

function products(item) {
  return (item?.products || []).filter(product => String(product.sku || '').trim()).map(product => ({
    sku: String(product.sku).trim(), proofs: proofKeys.filter(key => product[key]?.id).length + (product.extraProofs || []).filter(proof => proof.image?.id).length,
  }));
}

async function sourceRows(ctx, people, bounds) {
  const ids = new Set(people.map(p => p.id));
  const { from, to } = bounds;
  return diarySummary({ from, to }, id => ids.has(String(id)), () => true, diarySettingsScopes(ctx.me), id => diarySettingsScopes(ctx.byId.get(String(id))));
}

function linkedTask(task, to) {
  const due = task.due_at.slice(0, 10);
  return {
    reference: task.id, title: task.title, shop: task.shop_name || '—', publisher: task.publisher_name || '',
    dueAt: due, deadline: task.due_at, acceptedAt: task.accepted_submission_at || null, completedAt: task.completed_at?.slice(0, 10),
    state: task.status === '已完成' ? 'approved' : task.status === '待检查' ? 'pending' : 'unfinished',
    category: !task.category ? 'unclassified' : /商品上架|选品|商品优化/.test(task.category) ? 'output' : 'other',
    dueForScore: due <= to,
  };
}

async function buildMonth(ctx, scope, month, entry, onlyIds) {
  const bounds = monthBounds(month);
  const { from, to, today, days } = bounds;
  const people = ctx.active.filter(person => scope.read(person) && (!onlyIds || onlyIds.has(person.id)));
  const [report, taskRows, dailyRows, attendance] = await Promise.all([
    sourceRows(ctx, people, bounds), reminderTasks(), records('daily'),
    Promise.all(days.map(async date => [date, await eligibility(ctx, date, people)])),
  ]);
  const assigned = taskRows.filter(task => task.due_at?.slice(0, 7) === month && task.status !== '已取消' && !/^(?:测试|demo\b|test\b)/i.test(task.title || ''));
  const sourceInfo = { kind: 'work-center', from, to, partial: bounds.partial, sourcingAvailable: report.metrics.some(item => item.id === '选品'), roster: people.length };
  const dailyByDate = new Map(dailyRows.filter(row => row.submittedAt && row.date >= from && row.date <= to).map(row => [JSON.stringify([String(row.personId), row.date]), row]));
  const deadline = ctx.config.deadline || '20:00';
  const now = Date.now();
  const result = people.map(person => {
    const reviews = (entry.quality[person.id] || []).filter(review => review.result);
    const stores = report.rows.filter(row => String(row.personId) === person.id).map(row => ({
      date: row.day, shop: row.shopName || '—', shopId: String(row.shopId),
      metrics: Object.fromEntries(Object.entries(metrics).map(([key, name]) => [key, { products: products(row.items?.[name]) }])),
    }));
    const rejected = new Set(reviews.filter(review => review.result === 'returned' && review.product).map(review => JSON.stringify([review.product.metric, review.product.shopId, review.product.sku])));
    const acceptedRecords = stores.flatMap(row => Object.entries(row.metrics).flatMap(([metric, item]) => item.products.filter(product => product.proofs > 0 && !rejected.has(JSON.stringify([metric, row.shopId, product.sku]))).map(product => ({
      deliveryId: JSON.stringify([metric, row.shopId, product.sku]), reference: product.sku, shop: row.shop, source: '店铺日报', [metric]: 1, ...Object.fromEntries(Object.keys(metrics).filter(key => key !== metric).map(key => [key, 0])),
    }))));
    const reports = attendance.map(([date, status]) => {
      const obligation = status.get(person.id);
      const known = dailyByDate.get(JSON.stringify([person.id, date]));
      if (obligation && !obligation.required) return { date, status: 'exempt', reason: obligation.reason };
      if (known) return { date, status: 'submitted', late: Date.parse(known.submittedAt) > Date.parse(`${date}T${deadline}+08:00`), reason: '工作中心日报' };
      if (!obligation || obligation.pending) return { date, status: 'pending', reason: obligation?.reason || '应交状态待核对' };
      if (date === today && Date.parse(`${date}T${deadline}+08:00`) > now) return { date, status: 'pending', awaitingDeadline: true, reason: '尚未截止' };
      return { date, status: 'missing', reason: '应交日报缺交' };
    });
    return {
      id: person.id, name: person.name, team: person.teamName, role: person.role, canEdit: scope.edit(person),
      color: 'blue', bonusCents: 120000, shops: [...new Set(stores.map(row => row.shop))],
      records: acceptedRecords, pendingClaims: [], plans: [], reports, qualityReviews: [],
      assignedTasks: assigned.filter(task => isTaskAssignee(task, person.id)).map(task => linkedTask(task, to)),
      imported: { storeReports: stores, sourcingAvailable: sourceInfo.sourcingAvailable },
    };
  });
  return { month, people: result, sourceInfo };
}

function scorePerson(person, period, entry) {
  const profile = entry.settings.locked[person.id] || entry.settings.profiles[person.id];
  const qualityReviews = (entry.quality[person.id] || []).filter(review => review.result);
  const reports = model.applyManualExemptions(person.reports, entry.exemptions[person.id]);
  const window = model.monthTrialWindow(period.sourceInfo);
  const plan = model.applyPlan({ ...person, reports, qualityReviews }, { bonusCents: entry.settings.bases[person.id], targets: entry.settings.targets[person.id] }, rules, true, window);
  const applied = profile === 'tasks' ? taskRules : rules;
  const result = model.calculate(plan, applied);
  const trial = model.calculateTrial(plan, applied, window, qualityReviews);
  if (!period.sourceInfo.sourcingAvailable && plan.targets.sourcing > 0 && !trial) result.blockers.push({ count: 1, reason: '选品目标已设置，独立选品记录待接入' });
  return { ...result, trial, profile, locked: Boolean(entry.settings.locked[person.id]), metrics: trial?.metrics ?? result.metrics, points: trial?.score ?? result.score, amount: profile ? trial?.amount ?? result.paid : null };
}

function validateSettings(entry, id, input) {
  const values = input && typeof input === 'object' ? input : {};
  const settings = entry.settings;
  if (has(values, 'bonus') && !number(values.bonus)) fault('绩效基数格式有误');
  if (values.profile && !profiles.has(values.profile)) fault('请选择有效分工');
  if (values.locked && values.locked !== values.profile) fault('请先设置分工');
  if (settings.locked[id] && (values.profile !== settings.locked[id] || values.locked !== settings.locked[id])) fault('本月分工已锁定', 409);
  const targets = Object.fromEntries(Object.entries(values.targets || {}).filter(([key]) => has(metrics, key)));
  if (!Object.values(targets).every(number)) fault('月目标必须为非负整数');
  for (const [key, value] of Object.entries({ bases: values.bonus, profiles: values.profile, locked: values.locked, targets: Object.keys(targets).length ? targets : undefined })) {
    if (value === undefined) delete settings[key][id];
    else settings[key][id] = value;
  }
}

function validateExemptions(input, bounds, previous, actor) {
  return Object.fromEntries(Object.entries(input || {}).map(([date, item]) => {
    if (!bounds.days.includes(date) || !item?.id || !text(item.reason, 120)) fault('免交日期或原因不符合当前月份');
    if (previous?.[date]?.id === item.id) return [date, previous[date]];
    return [date, { id: text(item.id, 100), reason: text(item.reason, 120), scope: item.scope === 'all' ? 'all' : 'person', actor, at: stamp() }];
  }));
}

function currentPhase(review) {
  return !review?.result ? 'pending' : review.result === 'approved' ? 'approved' : review.phase || 'rework';
}

function validateQuality(input, before, person, bounds, actor) {
  if (input !== null && (!Array.isArray(input) || input.length > 2000)) fault('抽查数据格式有误');
  const incoming = input || [];
  if (new Set(incoming.map(item => item?.id)).size !== incoming.length) fault('存在重复的抽查记录');
  const prior = new Map((before || []).map(item => [item.id, item]));
  if ([...prior.values()].some(item => item.product && !incoming.some(review => review.id === item.id))) fault('商品抽查需在汇报明细撤销以保留历史');
  const products = person.imported.storeReports;
  return incoming.map(item => {
    const old = prior.get(item?.id);
    if (!item?.id || !validDay(item.date) || item.date < bounds.from || item.date > bounds.to || !qualityKinds.has(item.kind)) fault('抽查日期或类别不符');
    if (old && JSON.stringify(old) === JSON.stringify(item)) return old;
    if (!item.product && !old?.product) {
      if (!results.has(item.result) || !text(item.reference) || !text(item.reason)) fault('请填写抽查对象、结果和依据');
      return { id: text(item.id, 100), date: item.date, reference: text(item.reference), kind: item.kind, result: item.result, reason: text(item.reason), local: true, reviewer: actor, at: stamp() };
    }
    const { metric, sku, shopId } = item.product || {};
    if (!['listing', 'optimization'].includes(metric) || !sku || !shopId || (metric === 'listing' ? 'basic' : 'evidence') !== item.kind) fault('商品抽查凭证不符');
    const product = products.find(row => row.date === item.date && row.shopId === String(shopId) && row.metrics[metric].products.some(entry => entry.sku === sku));
    const referenceId = JSON.stringify([person.id, metric, String(shopId), sku]);
    if (!product || item.id !== referenceId || old && (old.date !== item.date || old.product?.sku !== sku)) fault('找不到该助理当天的对应商品', 409);
    const history = old?.history || [];
    const change = item.history?.at(-1);
    const permitted = { review: ['pending', 'approved'], rework: ['rework', 'closed'], recheck: ['recheck'], close: ['rework'], revoke: ['approved', 'rework', 'recheck', 'closed'] };
    if (!permitted[change?.action]?.includes(currentPhase(old)) || item.history.length !== history.length + 1) fault('抽查状态已变化，请刷新后重试', 409);
    const action = change.action, reason = text(change.reason), proof = text(change.proof);
    let result = old?.result ?? null, phase = old?.phase || '';
    if (action === 'rework') { if (!reason || !proof) fault('请填写返工凭证和说明'); phase = 'recheck'; }
    if (action === 'close') phase = 'closed';
    if (action === 'revoke') { result = null; phase = ''; }
    if (action === 'review' || action === 'recheck') {
      if (!results.has(change.result) || change.result === 'returned' && !reason) fault('不合格必须填写原因');
      result = change.result; phase = result === 'returned' ? 'rework' : '';
    }
    const reviewEvent = { action, at: stamp(), actor, ...(change.result && ['review', 'recheck'].includes(action) ? { result } : {}), ...(reason ? { reason } : {}), ...(proof ? { proof } : {}) };
    return { id: referenceId, date: item.date, kind: item.kind, result, phase, reference: `${product.shop} · ${sku}`, reason: reviewEvent.result ? reason : old?.reason || '', product: { metric, shopId: String(shopId), shop: product.shop, sku }, history: [...history, reviewEvent], reviewer: actor };
  });
}

async function writeLedger(entry, id, event, ctx, scope, actor) {
  const history = entry.ledger[id] || [];
  const { bill, payment } = ledgerState(history);
  const note = text(event?.note);
  const at = stamp();
  let next;
  if (event?.type === 'lock' && !bill) {
    const period = await buildMonth(ctx, scope, entry.month, entry, new Set([id]));
    const person = scorePerson(period.people[0], period, entry);
    if (person.amount === null || !person.profile) fault('请先设置分工并核对计分数据');
    const issues = reviewItems(person, entry.month, period.sourceInfo);
    next = { type: 'lock', bill: snapshot(person, period.sourceInfo, issues, issues.length ? 'rehearsal' : 'closing', note) };
  } else if (event?.type === 'reopen' && bill && !payment && note) next = { type: 'reopen', note };
  else if ((event?.type === (payment ? 'correction' : 'payment')) && bill) {
    const value = event.payment;
    if (!number(value?.cents) || !validDay(value.date) || value.date > day() || !text(value.reference, 180)) fault('请填写实发金额、发放日期和凭证');
    const explanation = text(value.note);
    if ((payment || value.cents !== bill.amount) && !explanation) fault('实发有差额或更正记录时，请填写说明');
    next = { type: event.type, payment: { cents: value.cents, date: value.date, reference: text(value.reference, 180), note: explanation } };
  } else fault('结算状态已更新，请刷新后复核', 409);
  entry.ledger[id] = [...history, { ...next, at, actor }];
}

export const performanceRouter = Router();
const wrap = fn => async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  try {
    const ctx = await access(req.user);
    const scope = performanceScope(req.user, ctx);
    if (!scope.allowed) fault('当前账号无助理绩效权限', 403);
    res.json(await fn(req, ctx, scope));
  } catch (error) {
    res.status(error.statusCode || 500).json({ ok: false, error: error.statusCode ? error.message : '助理绩效数据处理失败' });
  }
};

performanceRouter.get('/', wrap(async (req, ctx, scope) => {
  const periods = req.query.month ? [String(req.query.month)] : monthsForToday();
  const data = await Promise.all(periods.map(async month => {
    monthBounds(month);
    const entry = await readMonth(month);
    const period = await buildMonth(ctx, scope, month, entry);
    return { period, entry: restricted(entry, period.people) };
  }));
  return { ok: true, viewer: { name: ctx.me.name, role: ctx.me.role }, rules, groups, months: data.map(item => item.period), state: Object.fromEntries(data.map(item => [item.period.month, item.entry])) };
}));

performanceRouter.post('/', wrap(async (req, ctx, scope) => {
  const { month, field, id, event, revision, changes } = req.body || {};
  const bounds = monthBounds(month);
  const entry = await readMonth(month);
  if (entry.revision !== revision) fault('记录已由其他人更新，请刷新工作中心后重试', 409);
  const actor = ctx.me.name;
  if (field === 'ledger') {
    if (!scope.edit(ctx.byId.get(String(id)))) fault('该助理不在当前编辑范围', 403);
    await writeLedger(entry, String(id), event, ctx, scope, actor);
  } else {
    if (!['settings', 'quality', 'exemptions'].includes(field) || !changes || typeof changes !== 'object' || Array.isArray(changes)) fault('无效的绩效修改');
    const rows = Object.entries(changes);
    if (!rows.every(([target]) => scope.edit(ctx.byId.get(target)))) fault('所选人员超出当前编辑范围', 403);
    const sources = field === 'quality' ? await buildMonth(ctx, scope, month, entry, new Set(Object.keys(changes))) : null;
    for (const [target, input] of rows) {
      if (field === 'settings') validateSettings(entry, target, input);
      else if (field === 'quality') entry.quality[target] = validateQuality(input, entry.quality[target], sources.people.find(item => item.id === target), bounds, actor);
      else entry.exemptions[target] = validateExemptions(input, bounds, entry.exemptions[target], actor);
    }
  }
  const saved = await writeRecord(bucket, `${bucket}:${month}`, entry, revision);
  return { ok: true, record: restricted(saved, ctx.active.filter(scope.read)) };
}));
