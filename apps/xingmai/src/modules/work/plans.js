import { access } from './center-access.js';
import { day, fault, record, records, validDay, writeRecord } from './center-db.js';

const statuses = new Set(['todo', 'doing', 'blocked', 'done']);
const planId = /^plan:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

async function planAccess(user) {
  const ctx = await access(user);
  if (!ctx.permissions.any()) fault('组织中心未授予工作中心功能权限', 403);
  return ctx;
}

function view(plan) {
  const { id, planKind, personId, period, date, title, note, status, prior, revision } = plan;
  return { id, kind: planKind, owner: personId, period, date, title, note, status, prior, revision };
}

export async function listPlans(user) {
  const ctx = await planAccess(user);
  const people = ctx.visiblePeople.map(person => ({
    id: person.id,
    name: person.name,
    groupId: person.teamId || 'administration',
    group: person.teamName || '未分组',
  }));
  const visible = new Set(people.map(person => person.id));
  const plans = (await records('plan')).filter(plan => visible.has(plan.personId));
  return { ok: true, today: day(), viewer: ctx.me.id, canWrite: ctx.permissions.any('edit'), people, items: plans.map(view) };
}

function readSchedule(input) {
  const { kind, period, date } = input;
  if (!['week', 'month'].includes(kind) || typeof period !== 'string' || typeof date !== 'string') fault('请选择计划周期和日期');
  if (kind === 'month') {
    if (!validDay(period + '-01') || (date && (!validDay(date) || date.slice(0, 7) !== period))) fault('计划日期应在所选月份内');
  } else {
    const start = Date.parse(period);
    if (!validDay(period) || new Date(start).getUTCDay() !== 1 || !validDay(date) || date < period || Date.parse(date) - start >= 7 * 86400000) fault('计划日期应在所选周内');
  }
  if (typeof input.title !== 'string' || !input.title.trim() || input.title.length > 90) fault('请输入 90 字以内的计划名称');
  if (typeof input.note !== 'string' || input.note.length > 350) fault('详细内容最多 350 字');
  return { planKind: kind, period, date, title: input.title.trim(), note: input.note.trim() };
}

export async function savePlan(user, id, input = {}) {
  const { me, permissions } = await planAccess(user);
  if (!permissions.any('edit')) fault('组织中心未授予工作中心编辑权限', 403);
  if (typeof id !== 'string' || !planId.test(id) || !input || !Number.isSafeInteger(input.revision) || input.revision < 0) fault('计划或版本无效');
  const previous = await record(id);
  if ((previous && (previous.kind !== 'plan' || previous.personId !== me.id)) || (!previous && input.revision)) fault('计划不存在', 404);

  const next = input.action === 'status'
    ? previous && { ...previous }
    : { ...previous, ...readSchedule(input), personId: me.id, status: previous?.status || 'todo', prior: previous?.prior || 'todo' };
  if (!next) fault('计划不存在', 404);
  if (input.action === 'status' || (previous && Object.hasOwn(input, 'status'))) {
    if (!statuses.has(input.status)) fault('计划状态无效');
    if (input.status === 'done' && next.status !== 'done') next.prior = next.status;
    next.status = input.status;
  }

  function unchanged(current) {
    return current?.kind === 'plan' && current.personId === me.id &&
      ['planKind', 'period', 'date', 'title', 'note', 'status', 'prior'].every(key => current[key] === next[key]);
  }
  if (unchanged(previous)) return { ok: true, item: view(previous) };
  try {
    return { ok: true, item: view(await writeRecord('plan', id, next, input.revision)) };
  } catch (error) {
    if (error.statusCode !== 409) throw error;
    const current = await record(id);
    if (unchanged(current)) return { ok: true, item: view(current) };
    throw error;
  }
}
