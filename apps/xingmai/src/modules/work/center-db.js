import { randomUUID } from 'node:crypto';
import { RIGHTS_ROLES } from '../people/org-board.js';
import { dbMode, getPool, query } from '../profile/auth.js';

const memory = new Map();
let readyPromise;
const tails = new Map();
const shanghaiDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' });
export const copy = value => structuredClone(value);
export const stamp = () => new Date().toISOString();
export const day = (value = new Date()) => shanghaiDate.format(value);
export function fault(message, status = 400) { throw Object.assign(new Error(message), { statusCode: status }); }
export function validDay(value) { return /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value; }
export function serial(key, fn) {
  const pending = (tails.get(key) || Promise.resolve()).then(fn, fn);
  const tail = pending.catch(() => {}); tails.set(key, tail);
  tail.finally(() => { if (tails.get(key) === tail) tails.delete(key); });
  return pending;
}
export async function ensureCenterSchema() {
  if (dbMode() !== 'mysql') return;
  if (!readyPromise) readyPromise = (async () => {
    await query(`CREATE TABLE IF NOT EXISTS work_center_migrations (id VARCHAR(80) PRIMARY KEY, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await query(`CREATE TABLE IF NOT EXISTS work_center_record (id VARCHAR(120) PRIMARY KEY, kind VARCHAR(24) NOT NULL, revision INT NOT NULL, body MEDIUMTEXT NOT NULL, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX work_center_kind (kind)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await query('INSERT IGNORE INTO work_center_migrations (id) VALUES (?)', ['20261123-work-center-v2']);
  })().catch(error => { readyPromise = null; throw error; });
  return readyPromise;
}
export async function records(kind) {
  await ensureCenterSchema();
  if (dbMode() !== 'mysql') return [...memory.values()].filter(row => row.kind === kind).map(copy);
  const [rows] = await query('SELECT body FROM work_center_record WHERE kind = ?', [kind]);
  return rows.map(row => JSON.parse(row.body));
}
export async function unreadTaskReplies(personId) {
  await ensureCenterSchema();
  if (dbMode() !== 'mysql') {
    return [...memory.values()].filter(row=>row.kind==='notice'&&row.eventKind==='task_reply'&&row.personId===personId&&!row.readAt&&row.deliveryStatus!=='cancelled').map(copy);
  }
  const [rows] = await query(`SELECT body FROM work_center_record WHERE kind = 'notice' AND JSON_VALID(body)
    AND JSON_UNQUOTE(JSON_EXTRACT(body, '$.eventKind')) = 'task_reply'
    AND JSON_UNQUOTE(JSON_EXTRACT(body, '$.personId')) = ?
    AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(body, '$.readAt')), 'null') IN ('null', '')
    AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(body, '$.deliveryStatus')), '') <> 'cancelled'`, [personId]);
  return rows.map(row=>JSON.parse(row.body));
}
export async function record(id) {
  await ensureCenterSchema();
  if (dbMode() !== 'mysql') return memory.has(id) ? copy(memory.get(id)) : null;
  const [rows] = await query('SELECT body FROM work_center_record WHERE id = ?', [id]);
  return rows.length ? JSON.parse(rows[0].body) : null;
}
export async function scopedDiaryRecord(kind, scopes) {
  const ids = scopes.map(scope => `${kind}:${scope}`);
  if (!ids.length) return null;
  if (dbMode() !== 'mysql') {
    const id = ids.find(key => memory.has(key));
    return id ? copy(memory.get(id)) : null;
  }
  await ensureCenterSchema();
  const [rows] = await query(`SELECT id, body FROM work_center_record WHERE id IN (${ids.map(()=>'?').join(',')})`, ids);
  const byId = new Map(rows.map(row => [row.id,row.body]));
  const id = ids.find(key => byId.has(key));
  return id ? JSON.parse(byId.get(id)) : null;
}
export async function writeRecord(kind, id, data, expected = 0, related = null) {
  await ensureCenterSchema();
  return serial('record:' + id, async () => {
    if (dbMode() !== 'mysql') {
      const previous = memory.get(id);
      if ((previous?.revision || 0) !== Number(expected)) fault('记录已更新，请刷新后重试', 409);
      const next = { ...copy(data), id, kind, revision: Number(expected) + 1, updatedAt: stamp() };
      related?.validate();
      memory.set(id, next);
      related?.apply();
      return copy(next);
    }
    const conn = await (await getPool()).getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query('SELECT revision FROM work_center_record WHERE id = ? FOR UPDATE', [id]);
      if ((rows[0]?.revision || 0) !== Number(expected)) fault('记录已更新，请刷新后重试', 409);
      const next = { ...copy(data), id, kind, revision: Number(expected) + 1, updatedAt: stamp() };
      await conn.query('INSERT INTO work_center_record (id,kind,revision,body) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE revision=VALUES(revision),body=VALUES(body)', [id, kind, next.revision, JSON.stringify(next)]);
      if (related) await related.write(conn);
      await conn.commit();
      related?.apply();
      return next;
    } catch (error) { await conn.rollback(); throw error; } finally { conn.release(); }
  });
}

export function withNotice(related, notice) {
  const next = { ...notice, kind: 'notice', revision: 1, updatedAt: stamp() };
  return {
    validate() { related?.validate(); },
    async write(conn) {
      await related?.write(conn);
      await conn.query('INSERT IGNORE INTO work_center_record (id,kind,revision,body) VALUES (?,?,?,?)',
        [next.id, next.kind, next.revision, JSON.stringify(next)]);
    },
    apply() {
      related?.apply();
      if (dbMode() !== 'mysql' && !memory.has(next.id)) memory.set(next.id, copy(next));
    },
  };
}
export async function audit(actor, action, before, after, reason = '') {
  return writeRecord('audit', randomUUID(), { actor, action, before, after, reason, at: stamp() });
}
export const REPORT_POLICY_ROLES = RIGHTS_ROLES.map(role => role === '助理' ? '运营助理' : role);
export function normalizeReportPolicyRoles(roles) {
  return [...new Set(roles.map(role => {
    if (role === '助理') return '运营助理';
    if (role === '员工') return '储备';
    return role;
  }))];
}
export const DEFAULT_SETTINGS = {
  categories: ['日常工作','商品上架','商品优化','选品测品','付费推广','店铺经营','退货治理','数据分析','人员管理','临时工作','其他'],
  roleOverrides: {}, teamOverrides: {}, reportingOverrides: {}, taskTemplates: [],
  reportRoles: ['主管','运营','运营助理'], weekdays: [1,2,3,4,5], restDays: [],
  deadline: '18:00', allowLate: true, reviewHours: 24, staleHours: 48,
  taskReminders: true, dailyReminders: true, dueSoonMinutes: 60, repeatReminderAt: '09:00',
  requiredAttachmentCategories: [],
  reportFields: { 主管: ['团队主要工作','主动发现的问题','已解决问题','未解决问题','员工指导与培养','明日团队计划','需要经理支持'], 运营: ['店铺经营','商品优化','选品测品','推广调整','退货治理','未完成原因','明日计划'], 助理: ['商品上架','主图与详情优化','商品维护','遇到的问题','明日计划'] }
};
export async function settings() {
  const result={...copy(DEFAULT_SETTINGS),...(await record('settings')||{})};
  result.reportRoles=normalizeReportPolicyRoles(result.reportRoles);
  result.reportFields['运营助理'] ||= result.reportFields['助理']||[];
  return result;
}
export function resetCenterRecords() { memory.clear(); readyPromise = null; tails.clear(); }
export function exportCenterRecords() { return [...memory.values()].map(copy); }
export function importCenterRecords(rows) { memory.clear(); for (const row of rows || []) memory.set(row.id, copy(row)); }
