import { overviewRows } from './saved-overview.js';
import { addDays } from './time.js';

export const shopReport = { reportId: 'qdfx_dplb', dim: 'all' };
const repairDate = '2026-11-29';
const repairVerifiedAfter = Date.parse('2026-11-30T15:32:00+08:00');
const metrics = ['gmv', 'tghf', 'profit'];
const identity = row => row.platform + ':' + row.shopId;
const numeric = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') &&
  Number.isFinite(Number(String(value).replaceAll(',', '')));
const detail = row => row && !row.sumLine && /^[A-Z]{2,8}$/.test(row.platform || '') && /^\d{1,24}$/.test(String(row.shopId));

function archiveTime(value) {
  if (typeof value !== 'string' || !value) return null;
  const utc = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? value.replace(' ', 'T') + 'Z' : value;
  const time = Date.parse(utc);
  return Number.isFinite(time) ? time : null;
}

export function shopFinanceRechecks(through, now, heads) {
  const previousDay = addDays(through, -1);
  const recent = new Set([through, previousDay, repairDate]);
  const reports = new Map(heads.filter(row => row.reportId === shopReport.reportId && row.dim === shopReport.dim &&
    row.startOn === row.endOn && row.pageNo === 1 && row.startOn <= through &&
    (recent.has(row.startOn) || row.startOn >= repairDate)).map(row => [row.startOn, row]));
  const checkpoints = new Map();
  for (const date of reports.keys()) {
    const next = addDays(date, 1), later = addDays(date, 2);
    const reached = [next + 'T12:00:00+08:00', next + 'T18:00:00+08:00', later + 'T12:00:00+08:00']
      .map(value => Date.parse(value)).filter(time => time <= now);
    if (reached.length) checkpoints.set(date, reached.at(-1));
  }
  if (repairDate <= through && repairVerifiedAfter <= now) {
    checkpoints.set(repairDate, Math.max(checkpoints.get(repairDate) || 0, repairVerifiedAfter));
  }
  return [...checkpoints].flatMap(([date, checkpoint]) => {
    const head = reports.get(date);
    if (!head) return [];
    const updatedAt = archiveTime(head.updatedAt);
    const verified = updatedAt != null && updatedAt >= checkpoint;
    return verified && !recent.has(date) ? [] : [{ date, checkpoint, updatedAt, verified }];
  }).sort((a, b) => b.date.localeCompare(a.date));
}

export function mergeShopFinanceRecheck(previous, fresh) {
  const base = fresh[0];
  const dated = row => String(row.date || '').replaceAll('/', '-') === base.startOn;
  const oldRows = previous.flatMap(sheet => overviewRows(sheet.payload).rows).filter(row => detail(row) && dated(row));
  const newRows = fresh.flatMap(sheet => overviewRows(sheet.payload).rows);
  const oldById = new Map(oldRows.map(row => [identity(row), row]));
  const incoming = new Map(newRows.filter(row => detail(row) && dated(row)).map(row => [identity(row), row]));
  const byId = new Map(oldById);
  let refreshed = 0, skipped = 0;
  for (const [key, row] of incoming) {
    const old = oldById.get(key);
    if (!metrics.every(field => numeric(row[field])) || numeric(old?.refund) && !numeric(row.refund)) { skipped++; continue; }
    byId.set(key, row);
    refreshed++;
  }
  if (!refreshed) return { reason: 'finance_metrics_missing' };
  const repairRow = incoming.get('JD:16501691');
  if (base.startOn === repairDate && (!repairRow || byId.get('JD:16501691') !== repairRow || Number(String(repairRow.tghf).replaceAll(',', '')) <= 0)) {
    return { reason: 'verified_spend_not_returned' };
  }
  const rows = [...byId.values()];
  const retained = rows.length - refreshed;
  const summary = newRows.find(row => row.sumLine === true || row.sumLine === 1);
  if (!retained && !skipped && summary) rows.unshift(summary);
  const pageSize = 100;
  const columnInfo = overviewRows(base.payload).columns;
  const sheets = Array.from({ length: Math.ceil(rows.length / pageSize) }, (_, index) => {
    const pageRows = rows.slice(index * pageSize, (index + 1) * pageSize);
    return { ...base, pageNo: index + 1, kind: 'list', rowCount: pageRows.length, pageSize, totalRows: rows.length,
      payload: { rows: pageRows, columnInfo, total: rows.length } };
  });
  return { sheets, refreshed, retained };
}
