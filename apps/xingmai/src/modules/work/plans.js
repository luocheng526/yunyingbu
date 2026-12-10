import { access, canReadTaskDetails, isTaskAssignee, taskScope, taskVisible } from './center-access.js';
import { day, fault, record, records, validDay, writeRecord } from './center-db.js';
import { reminderTasks, visibleTasks } from './tasks.js';

const statuses = new Set(['todo', 'doing', 'blocked', 'done']);
const planId = /^plan:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

async function planAccess(user) {
  const ctx = await access(user);
  if (!ctx.permissions.any()) fault('组织中心未授予工作中心功能权限', 403);
  return ctx;
}

function taskSummary({ id, title, status, due_at }) {
  return { id, title, status, dueDate: due_at?.slice(0, 10) || '' };
}

function canSeeLinkedTask(ctx, task) {
  return task && canReadTaskDetails(ctx.permissions) && taskVisible(ctx, taskScope(task));
}

function view(plan, task, ctx) {
  const { id, planKind, personId, period, date, schedule, startDate, endDate, title, note, status, prior, revision } = plan;
  const item = { id, kind: planKind, owner: personId, period, date, schedule, startDate, endDate, title, note, status, prior, revision };
  if (task?.status === '已完成') {
    item.status = 'done';
    item.completedByTask = true;
  }
  if (canSeeLinkedTask(ctx, task)) item.task = taskSummary(task);
  else if (plan.taskId && personId === ctx.me.id) item.taskUnavailable = true;
  return item;
}

function canLinkTasks(permissions) {
  return permissions.any('edit') && canReadTaskDetails(permissions);
}

export async function listPlanTasks(user, value = '') {
  const { permissions } = await planAccess(user);
  if (!canLinkTasks(permissions)) fault('当前账号无权关联任务', 403);
  if (typeof value !== 'string' || value.length > 90) fault('请输入 90 字以内的任务关键词');
  const { ctx, rows } = await visibleTasks(user);
  const query = value.trim().toLowerCase();
  const relevant = task => Number(isTaskAssignee(task, ctx.me.id) || task.publisher === ctx.me.id);
  const matches = rows.filter(task => task.title.toLowerCase().includes(query));
  matches.sort((a, b) => relevant(b) - relevant(a) || (b.created_at || '').localeCompare(a.created_at || '') || a.id.localeCompare(b.id));
  return { ok: true, tasks: matches.slice(0, 30).map(taskSummary), hasMore: matches.length > 30 };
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
  const taskIds = new Set(plans.map(plan => plan.taskId).filter(Boolean));
  const tasks = taskIds.size ? (await reminderTasks()).filter(task => taskIds.has(task.id)) : [];
  const byId = new Map(tasks.map(task => [task.id, task]));
  return { ok: true, today: day(), viewer: ctx.me.id, canWrite: ctx.permissions.any('edit'), canLinkTasks: canLinkTasks(ctx.permissions),
    people, items: plans.map(plan => view(plan, byId.get(plan.taskId), ctx)) };
}

function readSchedule(input) {
  const { kind, period, date = '' } = input;
  if (!['week', 'month'].includes(kind) || typeof period !== 'string' || typeof date !== 'string') fault('请选择计划周期和日期');
  let schedule = 'day';
  let startDate = date, endDate = date;
  if (kind === 'month') {
    if (!validDay(period + '-01') || (date && (!validDay(date) || date.slice(0, 7) !== period))) fault('计划日期应在所选月份内');
  } else {
    const start = Date.parse(period);
    if (!validDay(period) || new Date(start).getUTCDay() !== 1) fault('计划周期应从周一开始');
    const weekEnd = new Date(start + 6 * 86400000).toISOString().slice(0, 10);
    schedule = input.schedule ?? 'day';
    if (schedule === 'week') {
      startDate = period;
      endDate = weekEnd;
    } else if (schedule === 'range') {
      startDate = input.startDate;
      endDate = input.endDate;
    } else if (schedule !== 'day') fault('请选择有效的周计划时间类型');
    if (typeof startDate !== 'string' || typeof endDate !== 'string' || !validDay(startDate) || !validDay(endDate) ||
      startDate < period || endDate > weekEnd || startDate > endDate) fault('计划日期应在所选周内，开始日期不能晚于结束日期');
  }
  if (typeof input.title !== 'string' || !input.title.trim() || input.title.length > 90) fault('请输入 90 字以内的计划名称');
  if (typeof input.note !== 'string' || input.note.length > 350) fault('详细内容最多 350 字');
  return { planKind: kind, period, date: schedule === 'day' ? date : '', schedule, startDate, endDate, title: input.title.trim(), note: input.note.trim() };
}

export async function savePlan(user, id, input = {}) {
  const ctx = await planAccess(user);
  const { me, permissions } = ctx;
  if (!permissions.any('edit')) fault('组织中心未授予工作中心编辑权限', 403);
  if (typeof id !== 'string' || !planId.test(id) || !input || !Number.isSafeInteger(input.revision) || input.revision < 0) fault('计划或版本无效');
  const previous = await record(id);
  if ((previous && (previous.kind !== 'plan' || previous.personId !== me.id)) || (!previous && input.revision)) fault('计划不存在', 404);

  const next = input.action === 'status'
    ? previous && { ...previous }
    : { ...previous, ...readSchedule(input), personId: me.id, status: previous?.status || 'todo', prior: previous?.prior || 'todo' };
  if (!next) fault('计划不存在', 404);
  if (input.action !== 'status' && Object.hasOwn(input, 'taskId')) {
    if (typeof input.taskId !== 'string' || input.taskId.length > 128) fault('请选择有效的关联任务');
    if (input.taskId !== (previous?.taskId || '')) {
      if (!canLinkTasks(permissions)) fault('当前账号无权关联任务', 403);
      next.taskId = input.taskId;
    }
  }
  const [linkedTask] = next.taskId ? await reminderTasks(next.taskId) : [];
  if (next.taskId && next.taskId !== previous?.taskId && !canSeeLinkedTask(ctx, linkedTask)) fault('关联任务不存在或你无权查看', 404);
  if (input.action === 'status' || (previous && Object.hasOwn(input, 'status'))) {
    if (!statuses.has(input.status)) fault('计划状态无效');
    if (linkedTask?.status !== '已完成') {
      if (input.status === 'done' && next.status !== 'done') next.prior = next.status;
      next.status = input.status;
    }
  }
  const result = plan => ({ ok: true, item: view(plan, linkedTask, ctx) });

  function unchanged(current) {
    return current?.kind === 'plan' && current.personId === me.id &&
      ['planKind', 'period', 'date', 'schedule', 'startDate', 'endDate', 'title', 'note', 'status', 'prior', 'taskId'].every(key => current[key] === next[key]);
  }
  if (unchanged(previous)) return result(previous);
  try {
    return result(await writeRecord('plan', id, next, input.revision));
  } catch (error) {
    if (error.statusCode !== 409) throw error;
    const current = await record(id);
    if (unchanged(current)) return result(current);
    throw error;
  }
}
