import { workTaskActionFeature } from '../people/work-permissions.js';
import { saveComposerImages } from './composer-images.js';
/* 工作任务：发布、执行、检查走同一条记录。 */
import { createHash, randomUUID } from "node:crypto";
import { dbMode, query, getPool } from "../profile/auth.js";
import { access, organizationContext, canAssign, taskVisible, canEditTask, canReviewTask, canReplyToTask, allowedReviewers, reviewerOptions, managedRecord, taskScope, taskAssigneeIds, isTaskAssignee } from './center-access.js';
import { fault, copy, writeRecord, records, record, ensureCenterSchema } from './center-db.js';
import { deliverNotice } from './notice-delivery.js';
import { taskNoticePlan, taskNoticeCurrent } from './task-notices.js';
import { matchPerson, orgPeople } from "./store.js";
import { parseRichContent, bindRichFiles, richPlainText } from "./rich-content.js";

const tasks = new Map();
const fileBytes = new Map();
const tails = new Map();
let readyP = null;
let notify = null;

const QUEUES = new Set(["published", "mine", "review", "all", "team"]);
const ACTION_LABEL = {
  publish: "发布任务",
  start: "开始执行",
  submit: "提交检查",
  approve: "检查通过",
  return: "退回修改"
};

function fail(error, statusCode = 400) {
  return { ok: false, error, statusCode };
}

function shanghaiStamp(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function cleanId(value) {
  const text = String(value || "").trim();
  return /^[A-Za-z0-9-]{8,64}$/.test(text) ? text : "";
}

function clip(value, max) {
  return String(value || "").trim().slice(0, max);
}

function assigneeSelection(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(id => clip(id, 80)).filter(Boolean))];
}

function progressFromNote(note) {
  const normalized = note.normalize('NFKC');
  const readings = normalized.matchAll(/(?:已完成|完成了|(?:当前|整体|总体|任务)?(?:完成度|进度)(?:约为|为|达到|更新至|约)?)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(?:%|\/\s*(\d+)(?![\d.]))/g);
  const values = new Set();
  for (const [, amount, total] of readings) {
    const progress = total === undefined ? Number(amount) : Number(amount) / Number(total) * 100;
    if (Number.isFinite(progress) && progress <= 100) values.add(Math.round(progress));
  }
  return values.size === 1 ? [...values][0] : null;
}

function clock(value) {
  const text = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(text)) return '';
  const parsed = new Date(text + '+08:00');
  return Number.isNaN(parsed.getTime()) || new Date(parsed.getTime()+8*3600000).toISOString().slice(0,16)!==text ? '' : text;
}

function lock(id, fn) {
  const prev = tails.get(id) || Promise.resolve();
  const run = prev.then(fn, fn);
  tails.set(id, run.then(() => {}, () => {}));
  return run;
}

export function setTaskNotifier(fn) {
  notify = fn || null;
}

export function resetTaskStore() {
  tasks.clear();
  fileBytes.clear();
  tails.clear();
  readyP = null;
  notify = null;
}

async function loadStoredTasks() {
  const [rows] = await query("SELECT body FROM work_report_task");
  tasks.clear();
  for (const row of rows) {
    try {
      const task = JSON.parse(row.body);
      if (task?.id) tasks.set(String(task.id), task);
    } catch {
      /* 坏记录不进入列表。 */
    }
  }
}

async function setup() {
  if (dbMode() === "mysql") {
    await query(
      `CREATE TABLE IF NOT EXISTS work_report_task (
      id VARCHAR(64) NOT NULL PRIMARY KEY,
      body MEDIUMTEXT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );
    await query(
      `CREATE TABLE IF NOT EXISTS work_report_task_file (
      id VARCHAR(64) NOT NULL PRIMARY KEY,
      task_id VARCHAR(64) NOT NULL,
      name VARCHAR(120) NOT NULL,
      mime VARCHAR(80) NOT NULL,
      bytes MEDIUMBLOB NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );
    await loadStoredTasks();
  }
  const shared = [...tasks.values()].filter(task => taskAssigneeIds(task).length > 1 &&
    !['已完成', '已取消'].includes(task.status));
  if (!shared.length) return;
  const { byId } = await organizationContext();
  for (const task of shared) {
    try {
      await saveTaskBatch(splitLegacyTask(task, byId), [], task.revision || 0);
    } catch (error) {
      if (dbMode() !== 'mysql' || error.statusCode !== 409) throw error;
      await loadStoredTasks();
      const current = tasks.get(task.id);
      if (!current || taskAssigneeIds(current).length > 1) throw error;
    }
  }
}

async function ready() {
  if (!readyP) {
    readyP = setup().catch((err) => {
      readyP = null;
      throw err;
    });
  }
  return readyP;
}

async function peopleMap() {
  const list = await orgPeople();
  return new Map(list.filter((person) => person.status !== "离职").map((person) => [String(person.id), person]));
}

async function meOf(user) {
  const person = await matchPerson(user);
  if (!person || person.status === "离职") {
    return null;
  }
  return { id: String(person.id), name: person.name };
}

function view(task) {
  const publicTask = { ...task };
  delete publicTask.legacy_shared_events;
  return copy(publicTask);
}
function assignmentSnapshot(person) {
  return {
    team_id: person?.teamId || '', team_name: person?.teamName || '', supervisor_id: person?.supervisorId || '',
    scope_ids: person?.scopeIds || [], manager_ids: person?.managerIds || [], team_leader_id: person?.teamLeaderId || '',
    team_kind: person?.teamKind || '', department: person?.department || '', board: person?.board || '',
    assignee_role: person?.role || '', assignee_name: person?.name || ''
  };
}
function memberTaskId(taskId, assignee) {
  return createHash('sha256').update(taskId + ':' + assignee).digest('hex');
}
function splitLegacyTask(task, people) {
  // Keep the original ID and audit history while routing active work to individual tasks.
  const assignees = taskAssigneeIds(task);
  const collaborators = (task.collaborators || []).filter(id => !assignees.includes(id));
  const events = task.events || [];
  return assignees.map(assignee => {
    const primary = assignee === task.assignee;
    const reassigned = events.findLastIndex(event => {
      const changes = event.changes || {};
      return Array.isArray(changes.assignees?.before) && Array.isArray(changes.assignees.after)
        ? changes.assignees.before.includes(assignee) && !changes.assignees.after.includes(assignee)
        : changes.assignee?.before === assignee && changes.assignee.after !== assignee;
    });
    const history = [], keptIds = new Set();
    let reviewActor = '';
    for (const [index, event] of events.entries()) {
      let keep = true;
      if (event.action === '提交检查') {
        reviewActor = event.actor;
        keep = index > reassigned && event.actor === assignee;
      } else if (event.action === '退回修改') {
        keep = index > reassigned && reviewActor === assignee;
        reviewActor = '';
      } else if (['开始执行', '更新进度'].includes(event.action)) {
        keep = index > reassigned && event.actor === assignee;
      } else if (event.replyTo) {
        keep = keptIds.has(event.replyTo);
      }
      if (keep) {
        history.push(event);
        keptIds.add(event.id);
      }
    }
    const submitted = history.findLast(event => ['提交检查', '退回修改'].includes(event.action));
    const lastSubmission = history.findLast(event => event.action === '提交检查');
    const awaitingReview = submitted?.action === '提交检查';
    const execution = history.findLast(event => ['开始执行', '更新进度', '退回修改'].includes(event.action));
    const progress = history.findLast(event => event.changes?.progress)?.changes.progress.after ?? 0;
    return {
      ...task, ...(primary ? { legacy_shared_events: events } : assignmentSnapshot(people.get(assignee))),
      id: primary ? task.id : memberTaskId(task.id, assignee), batch_id: task.id, legacy_batch: true,
      assignee, assignees: [assignee], collaborators,
      revision: (task.revision || 0) + 1, events: history,
      status: awaitingReview ? '待检查' : execution ? '进行中' : '待执行',
      submitted_at: lastSubmission?.at || '',
      first_submitted_at: history.find(event => event.action === '提交检查')?.at || '',
      started_at: history.find(event => ['开始执行', '更新进度', '提交检查'].includes(event.action))?.at || '',
      execution_progress: progress, progress: awaitingReview ? 100 : progress,
      returned: submitted?.action === '退回修改', return_count: history.filter(event => event.action === '退回修改').length,
      blocked: Boolean(execution?.id && execution.id === events.at(-1)?.id && task.blocked)
    };
  });
}
async function saveTaskBatch(batch, files = [], expected = 0, notices = []) {
  const [task, ...others] = batch;
  if (dbMode() === 'mysql') {
    await ensureCenterSchema();
    const conn = await (await getPool()).getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query('SELECT body FROM work_report_task WHERE id = ? FOR UPDATE', [task.id]);
      const old = rows.length ? JSON.parse(rows[0].body) : null;
      if ((old?.revision || 0) !== expected) fault('任务已经更新，请刷新后操作', 409);
      for (const file of files) await conn.query('INSERT INTO work_report_task_file (id,task_id,name,mime,bytes) VALUES (?,?,?,?,?)', [file.id, task.id, file.name, file.mime, file.bytes]);
      await conn.query('INSERT INTO work_report_task (id,body) VALUES (?,?) ON DUPLICATE KEY UPDATE body=VALUES(body)', [task.id, JSON.stringify(task)]);
      for (const member of others) {
        await conn.query('INSERT INTO work_report_task (id,body) VALUES (?,?)', [member.id, JSON.stringify(member)]);
      }
      for (const notice of notices) await conn.query('INSERT IGNORE INTO work_center_record (id,kind,revision,body) VALUES (?,?,?,?)', [notice.id, 'notice', 1, JSON.stringify(notice)]);
      await conn.commit();
    } catch (error) { await conn.rollback(); throw error; } finally { conn.release(); }
  } else {
    if ((tasks.get(task.id)?.revision || 0) !== expected || others.some(member => tasks.has(member.id))) {
      fault('任务已经更新，请刷新后操作', 409);
    }
    for (const notice of notices) await writeRecord('notice', notice.id, notice);
  }
  for (const file of files) fileBytes.set(file.id, file.bytes);
  for (const member of batch) tasks.set(member.id, copy(member));
}
export async function visibleTasks(user) {
  await ready(); const ctx = await access(user);
  if (dbMode() === 'mysql') {
    await loadStoredTasks();
  }
  return { ctx, rows: [...tasks.values()].map(t => taskScope(t, ctx)).filter(t => taskVisible(ctx, t)).map(view) };
}
// Scheduler reads persisted tasks without impersonating an employee.
export async function reminderTasks(id) {
  await ready();
  if (dbMode() === 'mysql') {
    const [rows] = await query('SELECT body FROM work_report_task' + (id ? ' WHERE id = ?' : ''), id ? [id] : []);
    return rows.map(row => JSON.parse(row.body));
  }
  return [...tasks.values()].filter(task => !id || task.id === id).map(copy);
}
export function exportTasks() { return { tasks: [...tasks.values()].map(copy), files: [...fileBytes.entries()].map(([id, bytes]) => [id, bytes.toString('base64')]) }; }
export function importTasks(data) { tasks.clear(); fileBytes.clear(); readyP=null; for (const task of data?.tasks || []) tasks.set(task.id, copy(task)); for (const [id, bytes] of data?.files || []) fileBytes.set(id, Buffer.from(bytes,'base64')); }


function takeFiles(input) {
  const list = Array.isArray(input?.files) ? input.files : [];
  if (list.length > 3) {
    return fail("最多上传 3 个附件，合计 3 MB");
  }
  const files = [];
  let total = 0;
  for (const item of list) {
    const name = clip(String(item?.name || "").split(/[/\\]/).pop(), 80);
    if (!/\.(png|jpe?g|webp|gif|bmp|pdf|txt|csv|xlsx?|docx?|pptx?|zip)$/i.test(name)) return fail('附件支持图片、PDF、Office 文档、文本和 ZIP');
    if (!name) {
      return fail("附件缺少文件名");
    }
    const bytes = Buffer.isBuffer(item.bytes)
      ? item.bytes
      : Buffer.from(String(item.data || ""), "base64");
    if (!bytes.length) {
      return fail("请移除空文件");
    }
    total += bytes.length;
    if (total > 3 * 1024 * 1024) {
      return fail("最多上传 3 个附件，合计 3 MB");
    }
    files.push({ name, mime: clip(item.mime, 80) || "application/octet-stream", bytes });
  }
  return { ok: true, files };
}

// Failures remain in the durable outbox; they never undo a committed task.
async function dispatchNotices(notices, ctx, options = {}) {
  const result = { sent: 0, failed: 0, blocked: 0, skipped: 0, cancelled: 0 };
  const activeIds = new Set(ctx.active.map(p => p.id));
  for (const item of notices) {
    try {
      const current = () => reminderTasks(item.taskId).then(rows => taskNoticeCurrent(item, rows[0], activeIds, options.now));
      if (!await current()) {
        const row = await record(item.id);
        if (row && !row.sentAt && (row.deliveryStatus !== 'sending' || Date.parse(row.leaseUntil || '') <= (options.now || new Date()).getTime())) await writeRecord('notice', row.id, { ...row, deliveryStatus: 'cancelled', lastError: '', nextAttemptAt: null }, row.revision);
        result.cancelled++; continue;
      }
      const injected = notify ? { resolveUser: id => String(id), send: async () => notify(item.personId, item.title, item.text, item.url, item.card) } : {};
      result[await deliverNotice(item, { ...options, ...injected, isCurrent: current })]++;
    } catch { result.failed++; console.error('任务通知记录失败，将在下一轮重试', item.id); }
  }
  return result;
}
export async function retryTaskNotices(ctx, options = {}) {
  const pending = (await records('notice')).filter(n => n.eventKind && !n.sentAt && n.deliveryStatus !== 'cancelled');
  return dispatchNotices(pending, ctx, options);
}

export async function taskContext(user) {
  await ready(); const ctx = await access(user);
  return { ok:true, me:ctx.me.id, role:ctx.me.role, today:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date()),
    people:ctx.active.filter(p => canAssign(ctx,p) || p.id === ctx.me.id).map(p=>({id:p.id,name:p.name,role:p.role,teamId:p.teamId,teamName:p.teamName,supervisorId:p.supervisorId})),
    reviewers:reviewerOptions(ctx).map(p=>({id:p.id,name:p.name})), canPublish:ctx.active.some(p=>canAssign(ctx,p)) };
}
export async function listTasks(user, queue) {
  if (!QUEUES.has(String(queue||''))) return fail('任务列表不存在');
  const {ctx,rows} = await visibleTasks(user);
  return {ok:true, me:ctx.me.id, rows:rows.filter(t => queue==='published' ? t.publisher===ctx.me.id : queue==='mine' ? isTaskAssignee(t,ctx.me.id) || (t.collaborators||[]).includes(ctx.me.id) : queue==='review' ? t.reviewer===ctx.me.id : true).sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)))};
}

export async function publishTask(user, input) {
  const permission = (await access(user)).permissions;
  if (!permission.can("publish", "edit")) return fail("组织中心未授予发布与管理任务权限",403);
  await ready();
  const ctx = await access(user); const me = ctx.me;
  const id = cleanId(input?.id) || randomUUID();
  return lock(id, async () => {
    if (dbMode() === 'mysql' && !tasks.has(id)) {
      const [rows] = await query('SELECT id FROM work_report_task WHERE id = ?', [id]);
      if (rows.length) await loadStoredTasks();
    }
    const existing = tasks.get(id);
    if (existing) {
      if (existing.publisher !== me.id) {
        return fail("这条任务不是你发布的", 403);
      }
      const batch = existing.batch_id ? [...tasks.values()].filter(task => task.batch_id === existing.batch_id) : [existing];
      return { ok: true, task: view(existing), tasks: batch.map(view), duplicate: true };
    }
    const title = clip(input?.title, 200);
    const description = clip(input?.description, 4000);
    const criteria = clip(input?.criteria, 2000);
    if (!title) {
      return fail("请填写任务标题");
    }
    const people = await peopleMap();
    const assignees = assigneeSelection(input?.assignees ?? [input?.assignee]);
    const assignee = assignees[0];
    if (!assignee) return fail('请至少选择一位负责人');
    const reviewer = String(input?.reviewer || me.id);
    if (assignees.includes(reviewer)) return fail('检查人和执行人必须为不同人员');
    const target = ctx.byId.get(assignee);
    if (assignees.some(id=>!canAssign(ctx,ctx.byId.get(id)))) return fail('没有向此员工分派任务的权限',403);
    if (assignees.some(id=>!allowedReviewers(ctx,ctx.byId.get(id)).some(p=>p.id===reviewer))) return fail('验收人不在所有负责人的授权范围内',403);
    const parentId = String(input?.parent_id || '');
    const parent = parentId ? tasks.get(parentId) : null;
    if (parentId && (!parent || !taskVisible(ctx,parent) || (!(ctx.director||ctx.manager&&managedRecord(ctx,parent)) && !isTaskAssignee(parent,me.id)))) return fail('无权拆分此任务',403);
    if (parent && ['已完成','已取消','待检查'].includes(parent.status)) return fail('父任务当前状态不能拆分');
    const collaborators = [...new Set(Array.isArray(input?.collaborators) ? input.collaborators.map(String) : [])].filter(id=>!assignees.includes(id));
    if (collaborators.some(id=>!canAssign(ctx,ctx.byId.get(id)))) return fail('协作人不在可分派范围内',403);
    const shopId = String(input?.shop_id || '');
    if (shopId && !ctx.bundle.shops.some(s=>String(s.id)===shopId && assignees.every(id=>ctx.byId.get(id).visibleShops.includes(s.name)))) return fail('店铺须在所有负责人的职责范围内');
    const category = ctx.config.categories?.includes(input?.category) ? input.category : '';
    if (!people.has(assignee) || !people.has(reviewer)) {
      return fail("请选择执行人和检查人");
    }
    const startAt = clock(input?.start_at);
    const dueAt = clock(input?.due_at);
    if (!startAt || !dueAt) {
      return fail("请填写计划开始和截止时间");
    }
    if (dueAt < startAt) {
      return fail("截止时间不能早于开始时间");
    }
    const packed = takeFiles(input);
    if (!packed.ok) {
      return packed;
    }
    let descriptionDoc;
    let criteriaDoc;
    try {
      descriptionDoc = parseRichContent(input?.description_doc, packed.files, 4000);
      criteriaDoc = parseRichContent(input?.criteria_doc, packed.files, 2000);
    } catch (err) {
      return fail(err.message);
    }
    const now = shanghaiStamp();
    const eventId = randomUUID();
    const files = packed.files.map((file) => ({ id: randomUUID(), name: file.name, bytes: file.bytes, mime: file.mime, taskId: id }));

    const task = {
      id,
      title,
      description: richPlainText(descriptionDoc, description),
      criteria: richPlainText(criteriaDoc, criteria),
      description_doc: bindRichFiles(descriptionDoc, files),
      criteria_doc: bindRichFiles(criteriaDoc, files),
      publisher: me.id,
      created_at: now,
      ...assignmentSnapshot(target),
      publisher_role: me.role, source: me.role + '发布', parent_id: parentId, collaborators,
      assignee_name: target.name, publisher_name: me.name, reviewer_name: ctx.byId.get(reviewer)?.name || '',
      shop_id: shopId, shop_name: ctx.bundle.shops.find(s=>String(s.id)===shopId)?.name || '',
      category, priority: ['紧急','高','普通','低'].includes(input?.priority) ? input.priority : '普通',
      original_due_at: dueAt, progress: 0, returned: false, return_count: 0, blocked: false, delayed: false,
      assignee,
      assignees,
      reviewer,
      start_at: startAt,
      due_at: dueAt,
      status: "待执行",
      revision: 1,
      updated_at: now,
      files: files.map((file) => ({ id: file.id, name: file.name, mime: file.mime })),
      events: [
        {
          id: eventId,
          action: ACTION_LABEL.publish,
          actor: me.id,
          actor_name: me.name,
          at: now,
          note: "",
          files: files.map((file) => ({ id: file.id, name: file.name }))
        }
      ]
    };
    const batch = assignees.map((personId, index) => ({
      ...task, ...assignmentSnapshot(ctx.byId.get(personId)),
      id: index === 0 ? id : memberTaskId(id, personId), assignee: personId, assignees: [personId],
      ...(assignees.length > 1 ? { batch_id: id } : {}),
      events: index === 0 ? task.events : [{ ...task.events[0], id: randomUUID() }]
    }));
    const notices = batch.flatMap(member => taskNoticePlan('publish', member, {}, member.events[0], ctx));
    await saveTaskBatch(batch, files, 0, notices);
    await dispatchNotices(notices, ctx);
    return { ok: true, task: view(batch[0]), tasks: batch.map(view) };
  });
}

export async function actTask(user, input) {
  const {ctx} = await visibleTasks(user); const me = ctx.me;
  const id=cleanId(input?.id); if(!id) return fail('任务编号无效');
  return lock(id, async()=>{
    const original=tasks.get(id); if(!original || !taskVisible(ctx,original)) return fail('没有这条任务',404);
    const task=copy(original); const revision=Number(input?.revision);
    if(revision!==task.revision) return fail('任务已经更新，请刷新后再操作',409);
    const action=String(input?.action||'');
    if(action==='reply'?!canReplyToTask(ctx,task):!ctx.permissions.can(workTaskActionFeature(action),'edit'))return fail('组织中心未授予此任务操作权限',403);
    const note=clip(input?.note,2000); const now=shanghaiStamp();
    const terminal=['已完成','已取消'].includes(task.status); const editor=canEditTask(ctx,task);
    const actor=isTaskAssignee(task,me.id); const reviewer=task.reviewer===me.id;
    const changed={}; let stored=[], retainedFiles=[], previousSubmission, replyTo;
    const requireNote=()=>{if(!note) fault('请填写说明或原因');};
    if(action==='start') {
      if(!actor || !['待执行','已退回'].includes(task.status)) return fail('当前状态不能开始执行',403);
      task.status='进行中'; task.started_at ||= now;
    } else if(action==='progress') {
      if(!actor || terminal || task.status==='待检查') return fail('无权更新此任务进度',403);
      requireNote();
      const progress=Object.hasOwn(input,'progress')?Number(input.progress):progressFromNote(note);
      if(progress!==null){
        if(!Number.isFinite(progress)||progress<0||progress>100) return fail('进度应在 0～100 之间');
        changed.progress={before:task.progress||0,after:progress}; task.progress=progress;
      }
      task.blocked=Boolean(input?.blocked); task.status='进行中';
    } else if(action==='submit') {
      if(!actor || !['待执行','进行中','已退回','待检查'].includes(task.status)) return fail('无权提交此任务',403);
      if(task.status==='待检查'){
        previousSubmission=task.events.findLast(event=>event.action==='提交检查');
        if(!previousSubmission || previousSubmission.id!==input.submissionId) return fail('请重新打开任务，修改最新提交的成果',409);
        const files=previousSubmission.files||[];
        const keep=input.keepFileIds??files.map(file=>file.id);
        if(!Array.isArray(keep)||keep.some(id=>!files.some(file=>file.id===id)))return fail('请选择本次成果中的附件');
        retainedFiles=files.filter(file=>keep.includes(file.id));
      }else if(input.submissionId)return fail('任务状态已变更，请重新打开任务',409);
      requireNote();
      if([...tasks.values()].some(t=>t.parent_id===id&&!['已完成','已取消'].includes(t.status))) return fail('请先完成所有子任务的验收');
      const packed=takeFiles(input); if(!packed.ok)return packed;
      stored=packed.files.map(f=>({...f,id:randomUUID(),taskId:id}));
      const links=Array.isArray(input?.links)?input.links:[];
      if(links.some(link=>!/^https?:\/\//i.test(String(link)))) return fail('成果链接必须使用 http 或 https');
      changed.links=links.map(link=>String(link).slice(0,1000));
      if(!previousSubmission)task.execution_progress=task.progress||0;
      task.status='待检查'; task.first_submitted_at ||= now; task.submitted_at=now; task.progress=100; task.blocked=false; task.returned=false;
    } else if(action==='approve' || action==='return') {
      if(!reviewer || task.status!=='待检查') return fail('只有指定验收人可以处理待验收任务',403);
      if(action==='return') {
        requireNote();task.status='进行中';task.returned=true;task.return_count=(task.return_count||0)+1;
        task.progress=task.execution_progress??task.events.slice(task.events.findLastIndex(e=>e.changes?.assignee)+1).findLast(e=>e.changes?.progress)?.changes.progress.after??0;
      }
      else {task.status='已完成';task.completed_at=now;task.accepted_submission_at=task.submitted_at||'';task.returned=false;}
    } else if(action==='edit') {
      if(!editor || terminal) return fail('无权修改此任务',403); requireNote();
      const previousAssignees=taskAssigneeIds(task);
      const assignees=Object.hasOwn(input,'assignees')?assigneeSelection(input.assignees):
        Object.hasOwn(input,'assignee')?assigneeSelection([input.assignee,...previousAssignees.slice(1)]):previousAssignees;
      if(!assignees.length)return fail('请至少选择一位负责人');
      if(assignees.length!==1)return fail('单条任务只能指定一位负责人，请在发布时批量分派');
      if(assignees.some(id=>(!previousAssignees.includes(id)||(id===assignees[0]&&id!==task.assignee))&&!canAssign(ctx,ctx.byId.get(id))))return fail('负责人不在授权范围内',403);
      for(const key of ['title','description','criteria','due_at','reviewer','priority']) {
        if(!Object.hasOwn(input,key))continue; const value=clip(input[key],key==='description'?4000:2000);
        if(value===String(task[key]||''))continue;
        if(key==='title'&&!value) return fail('标题不能为空');
        if(key==='due_at'&&(!clock(value)||clock(value)<task.start_at))return fail('截止时间不合法');
        if(key==='priority'&&!['紧急','高','普通','低'].includes(value))return fail('优先级不合法');
        changed[key]={before:task[key]||'',after:value}; task[key]=value;
      }
      if(assignees.includes(task.reviewer))return fail('执行人与验收人不能相同');
      const assignmentChanged=assignees.length!==previousAssignees.length||assignees.some((id,i)=>id!==previousAssignees[i]);
      const reviewerTargets=changed.reviewer?assignees:assignees.filter(id=>!previousAssignees.includes(id)||(id===assignees[0]&&id!==task.assignee));
      if(reviewerTargets.some(id=>!allowedReviewers(ctx,ctx.byId.get(id)).some(p=>p.id===task.reviewer)))return fail('请为调整后的负责人选择授权范围内的验收人',403);
      if(assignmentChanged){
        changed.assignees={before:previousAssignees,after:assignees};
        task.assignees=assignees;
      }
      if(assignees[0]!==task.assignee){
        changed.assignee={before:task.assignee,after:assignees[0]};
        task.assignee=assignees[0];
      }
      // Text edits replace the current text while retaining original rich content in the audit trail.
      for(const key of ['description','criteria']) if(changed[key]) {
        changed[key].beforeDoc=copy(task[key+'_doc']||null);
        const images=(task[key+'_doc']||[]).filter(n=>n.type==='image');
        task[key+'_doc']=[{type:'text',text:task[key]},...images];
      }
      if(changed.assignee){
        if(!previousAssignees.some(id=>assignees.includes(id))){
          task.status='待执行';task.progress=0;task.execution_progress=0;task.blocked=false;task.returned=false;task.submitted_at='';
        }
        task.assignee_name=ctx.byId.get(task.assignee)?.name||'';
      }
      if(changed.reviewer)task.reviewer_name=ctx.byId.get(task.reviewer)?.name||'';
      task.original_due_at ||= original.due_at; task.delayed=task.due_at>task.original_due_at;
    } else if(action==='reply') {
      requireNote();
      replyTo=task.events.find(event=>event.id===input.replyTo);
      if(!replyTo||!['更新进度','提交检查','回复进度'].includes(replyTo.action))return fail('找不到要回复的进度记录',404);
    } else if(action==='cancel') {
      if(!editor || terminal)return fail('无权取消此任务',403); requireNote();
      if([...tasks.values()].some(t=>t.parent_id===id&&!['已完成','已取消'].includes(t.status)))return fail('请先处理未完成子任务');
      task.status='已取消';task.cancelled_at=now;
    } else if(action==='review') {
      if(!canReviewTask(ctx,task) || task.status!=='已完成')return fail('只有总监或管理范围内的经理可以复核已完成任务',403);requireNote();task.manager_review={actor:me.id,at:now,note};
    } else if(action==='confirmTeam') {
      if(!ctx.director || task.team_id)return fail('只有总监可以确认历史任务归属',403);requireNote();
      const lead=ctx.byId.get(String(input.supervisor_id));if(lead?.role!=='主管')return fail('请选择主管');
      changed.team_id={before:'',after:lead.teamId};task.team_id=lead.teamId;task.team_name=lead.teamName;task.supervisor_id=lead.id;
      task.scope_ids=[lead.id,...lead.scopeIds];task.manager_ids=[...lead.managerIds];task.team_leader_id=lead.id;task.department=lead.department;task.board=lead.board;
    } else return fail('不支持此操作');
    const previousImages=action==='edit'?task.composerImages:previousSubmission?.composerImages;
    const composerImages=action==='reply'?[]:await saveComposerImages(input.composerImages,action==='edit'?['description','criteria','note']:['note'],previousImages||[],me.id,{taskId:action==='submit'?task.id:''});
    const eventFiles=stored.map(f=>({id:f.id,name:f.name,mime:f.mime,size:f.bytes.length}));
    for(const file of retainedFiles){
      let size=file.size??fileBytes.get(file.id)?.length;
      if(size==null&&dbMode()==='mysql'){
        const [rows]=await query('SELECT OCTET_LENGTH(bytes) AS size FROM work_report_task_file WHERE id = ?',[file.id]);
        size=rows[0]?.size;
      }
      if(size==null)return fail('原附件无法读取，请移除后重新上传');
      eventFiles.push({...file,size});
    }
    if(eventFiles.length+composerImages.length>3||eventFiles.reduce((n,f)=>n+f.size,0)+composerImages.reduce((n,f)=>n+f.size,0)>3*1024*1024)return fail('图片和附件合计最多 3 个、3 MB');
    if(action==='edit'&&input.composerImages!==undefined) {
      for(const key of ['description','criteria']) {changed[key] ||= {before:task[key]||'',after:task[key]||''};changed[key].beforeDoc ||= copy(original[key+'_doc']||null);task[key+'_doc']=[{type:'text',text:task[key]||''}];}
      changed.composerImages={before:copy(task.composerImages||[]),after:composerImages.filter(i=>i.field!=='note')};
      task.composerImages=composerImages.filter(i=>i.field!=='note');
    }
    const labels={start:'开始执行',progress:'更新进度',submit:'提交检查',approve:'检查通过',return:'退回修改',edit:'修改任务',reply:'回复进度',cancel:'取消任务',review:me.role+'复核',confirmTeam:'确认历史归属'};
    task.revision++;
    if(action!=='reply')task.updated_at=now;
    task.events.push({id:randomUUID(),action:labels[action],actor:me.id,actor_name:me.name,at:now,note,composerImages,changes:changed,files:eventFiles,...(previousSubmission?{revises:previousSubmission.id}:{}),...(replyTo?{replyTo:replyTo.id}:{})});
    const notices = taskNoticePlan(action, task, original, task.events.at(-1), ctx);
    await saveTaskBatch([task],stored,revision,notices);
    await dispatchNotices(notices,ctx);
    return {ok:true,task:view(task)};
  });
}

export async function taskCounts(user) {
  await ready();
  const me = await meOf(user);
  if (!me) {
    return { mine: 0, review: 0 };
  }
  let mine = 0;
  let review = 0;
  for (const task of tasks.values()) {
    if (isTaskAssignee(task,me.id) && ["待执行", "进行中", "已退回"].includes(task.status)) {
      mine += 1;
    }
    if (task.reviewer === me.id && task.status === "待检查") {
      review += 1;
    }
  }
  return { mine, review };
}

export async function readTaskFile(user, fileId, { binary = false } = {}) {
  await ready();
  const me = await meOf(user);
  const id = cleanId(fileId);
  if (!me || !id) {
    return fail("没有这个附件", 404);
  }
  const ctx = await access(user);
  let meta;
  for (const task of tasks.values()) {
    if (!taskVisible(ctx, task)) continue;
    const files = [...(task.files || []), ...(task.events || []).flatMap(event => event.files || [])];
    meta = files.find(file => file.id === id);
    if (meta) break;
  }
  if (!meta) {
    return fail("没有这个附件", 404);
  }
  let bytes = fileBytes.get(id);
  if (!bytes && dbMode() === "mysql") {
    const [rows] = await query("SELECT bytes FROM work_report_task_file WHERE id = ?", [id]);
    bytes = rows[0]?.bytes || null;
  }
  if (!bytes) {
    return fail("没有这个附件", 404);
  }
  const file = { ok: true, name: meta.name, mime: meta.mime || "application/octet-stream" };
  return binary ? { ...file, bytes: Buffer.from(bytes) } : { ...file, data: Buffer.from(bytes).toString("base64") };
}
