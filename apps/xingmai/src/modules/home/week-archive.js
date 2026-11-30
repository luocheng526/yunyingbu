import { listSheetHeads, listSheets } from "../bound/persist.js";
import { legacyRows } from "../bound/saved-data.js";
import { sumSavedRows } from "../bound/saved-rollup.js";
import { cellKey, shiftYmd, weekTeamKey } from "./week-report.js";
import { formatWeekPercent, reportNumber } from "./week-totals.js";

const reportId = "qdfx_dplb";
const validId = value => /^\d{1,24}$/.test(value);
const validPlatform = value => /^[A-Z]{2,8}$/.test(value);
const columns = ["gmv", "tghf", "tghfXseZb", "profit", "refund", "refundRatio"];
const filters = { reportId, dim: "all" };
const saved = sheet => sheet.reportId === reportId && sheet.dim === "all" &&
  sheet.status === "done" && sheet.pageNo > 0;
const spanKey = (from, to) => from === to ? from : from + "~" + to;

function periodDays(from, to) {
  const days = [];
  for (let day = from; day <= to; day = shiftYmd(day, 1)) days.push(day);
  return days;
}

async function readPeriodSheets(periods, refundPeriods, firstDay, readHeads, readSheets) {
  const from = [periods[0].from, firstDay].sort()[0];
  const heads = (await readHeads({ ...filters, from, to: periods.at(-1).ymd })).filter(saved);
  const available = new Set(heads.map(sheet => spanKey(sheet.startOn, sheet.endOn)));
  const reads = new Map();
  const earlierByMonth = new Map();
  for (const { from, ymd: to } of [...periods, ...refundPeriods]) {
    const key = spanKey(from, to);
    if (from !== to && available.has(key)) reads.set(key, { startOn: from, endOn: to });
  }
  for (const { from, ymd: to, days } of periods) {
    if (from >= firstDay || !days.every(day => available.has(day))) continue;
    const earlierTo = to < firstDay ? to : shiftYmd(firstDay, -1);
    if (!earlierByMonth.has(from) || earlierByMonth.get(from) < earlierTo) earlierByMonth.set(from, earlierTo);
  }
  for (const [from, to] of earlierByMonth) reads.set("daily:" + from, { from, to, daily: true });
  // Start from lightweight coverage heads and read only months that can yield a
  // complete period, plus exact saved ranges. A gap never becomes a partial total.
  const sheets = [];
  for (const query of reads.values()) {
    const found = await readSheets({ ...filters, ...query }).catch(() => []);
    sheets.push(...found);
  }
  return sheets;
}

function rateNumber(value) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text.endsWith("%")) return reportNumber(value);
  const percent = reportNumber(text.slice(0, -1));
  return percent == null ? null : percent / 100;
}

function collectMetrics(previous, row) {
  const values = previous || {};
  for (const field of columns) {
    const value = field === "refundRatio" ? rateNumber(row[field]) : reportNumber(row[field]);
    if (value == null) continue;
    values[field] = !Object.hasOwn(values, field) || values[field] === value ? value : null;
  }
  return values;
}

function periodAmount(records, period, field) {
  const exact = records.get(spanKey(period.from, period.ymd))?.[field];
  if (exact != null) return exact;
  let total = 0;
  for (const day of period.days) {
    const value = records.get(day)?.[field];
    if (value == null) return null;
    total += value;
  }
  return Number(total.toFixed(2));
}

function periodRefundRate(records, period) {
  const key = spanKey(period.from, period.ymd);
  const exact = records.get(key)?.refundRatio;
  if (exact != null) return exact;
  const rows = period.days.map(day => records.get(day));
  if (rows.some(row => row?.refund == null || row?.gmv == null)) return null;
  // Use the same amount-weighted calculation as the saved BI range report.
  return sumSavedRows(rows, () => key, key)[0]?.refundRatio ?? null;
}

export async function readWeekArchive(shops, layout, { readSheets = listSheets, readHeads = listSheetHeads } = {}) {
  const cells = new Map();
  const roster = shops.filter(shop => shop.enabled && weekTeamKey(shop) && validId(shop.shopId));
  if (!roster.length) return { cells };

  const { days, feeDays } = layout;
  const lastDay = days.at(-1).ymd;
  const refundPeriods = [15, 30].map(length => {
    const from = shiftYmd(lastDay, 1 - length);
    return { key: "ret" + length, from, ymd: lastDay, days: periodDays(from, lastDay) };
  });
  const firstDay = refundPeriods.at(-1).from;
  const periods = layout.columns.filter(col => col.from)
    .map(col => ({ ...col, days: periodDays(col.from, col.ymd) }));
  const periodKeys = new Set([...periods, ...refundPeriods].map(col => spanKey(col.from, col.ymd)));
  const dates = new Set([...refundPeriods.at(-1).days, ...periods.flatMap(col => col.days)]);
  const wantedIds = new Set(roster.map(shop => shop.shopId));
  const byId = new Map();
  const [recent, historical] = await Promise.all([
    readSheets({ ...filters, daily: true, from: firstDay, to: lastDay }),
    readPeriodSheets(periods, refundPeriods, firstDay, readHeads, readSheets).catch(() => [])
  ]);
  const sheets = recent.concat(historical);
  for (const sheet of sheets) {
    const key = spanKey(sheet.startOn, sheet.endOn);
    if (!saved(sheet) || (!dates.has(key) && !periodKeys.has(key))) continue;
    for (const row of legacyRows(sheet.payload)) {
      const id = String(row.shopId);
      if (!wantedIds.has(id) || row.sumLine || !validPlatform(row.platform) ||
          String(row.date).replaceAll("/", "-") !== key) continue;
      if (!byId.has(id)) byId.set(id, new Map());
      const platforms = byId.get(id);
      if (!platforms.has(row.platform)) platforms.set(row.platform, new Map());
      const records = platforms.get(row.platform);
      records.set(key, collectMetrics(records.get(key), row));
    }
  }

  const matched = new Map();
  for (const shop of roster) {
    const platforms = byId.get(shop.shopId);
    const platform = shop.platform || (platforms?.size === 1 ? platforms.keys().next().value : "");
    const records = platforms?.get(platform);
    if (!records) continue;
    const identity = `${platform}:${shop.shopId}`;
    const key = cellKey(weekTeamKey(shop), shop.store, "");
    matched.set(identity, matched.has(identity) ? null : { key, records });
  }
  for (const entry of matched.values()) {
    if (!entry) continue;
    const { records } = entry;
    const values = {};
    const set = (key, value) => { if (value != null && value !== "") values[key] = value; };
    for (const { ymd } of days) {
      const record = records.get(ymd);
      set("gmv_" + ymd, record?.gmv);
      set("dailyProfit_" + ymd, record?.profit);
    }
    for (const { ymd } of feeDays) {
      const record = records.get(ymd);
      set("fee_" + ymd, record?.tghf);
      if (record?.tghf != null) {
        const rate = record.tghfXseZb ?? (record.gmv ? record.tghf / record.gmv : null);
        set("feeRate_" + ymd, formatWeekPercent(rate));
      }
    }
    for (const period of refundPeriods) set(period.key, formatWeekPercent(periodRefundRate(records, period)));
    for (const period of periods) set(period.key, periodAmount(records, period, "profit"));
    const month = periods.at(-1);
    if (month.from.slice(0, 7) === layout.ymd.slice(0, 7)) {
      const spend = periodAmount(records, month, "tghf");
      const gmv = periodAmount(records, month, "gmv");
      set("monthSpend", spend);
      if (spend != null && gmv) set("monthFee", formatWeekPercent(spend / gmv));
    }
    if (Object.keys(values).length) cells.set(entry.key, values);
  }
  return { cells };
}
