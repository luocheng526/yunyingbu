import { listSheetHeads, listSheets } from "../bound/persist.js";
import { legacyRows } from "../bound/saved-data.js";
import { cellKey, shiftYmd, weekTeamKey } from "./week-report.js";
import { formatWeekPercent, reportNumber } from "./week-totals.js";

const reportId = "qdfx_dplb";
const validId = value => /^\d{1,24}$/.test(value);
const validPlatform = value => /^[A-Z]{2,8}$/.test(value);
const columns = ["gmv", "tghf", "tghfXseZb", "profit"];
const filters = { reportId, dim: "all" };
const saved = sheet => sheet.reportId === reportId && sheet.dim === "all" &&
  sheet.status === "done" && sheet.pageNo > 0;
const spanKey = (from, to) => from === to ? from : from + "~" + to;

function periodDays(from, to) {
  const days = [];
  for (let day = from; day <= to; day = shiftYmd(day, 1)) days.push(day);
  return days;
}

async function readPeriodSheets(periods, firstDay, readHeads, readSheets) {
  const heads = (await readHeads({ ...filters, from: periods[0].from, to: periods.at(-1).ymd })).filter(saved);
  const available = new Set(heads.map(sheet => spanKey(sheet.startOn, sheet.endOn)));
  const reads = new Map();
  const earlierByMonth = new Map();
  for (const { from, ymd: to, days } of periods) {
    const key = spanKey(from, to);
    if (from !== to && available.has(key)) reads.set(key, { startOn: from, endOn: to });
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

function collectMetrics(previous, row) {
  const values = previous || {};
  for (const field of columns) {
    const value = reportNumber(row[field]);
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

export async function readWeekArchive(shops, layout, { readSheets = listSheets, readHeads = listSheetHeads } = {}) {
  const cells = new Map();
  const roster = shops.filter(shop => shop.enabled && weekTeamKey(shop) && validId(shop.shopId));
  if (!roster.length) return { cells };

  const { days, feeDays } = layout;
  const firstDay = days[0].ymd, lastDay = days.at(-1).ymd;
  const periods = layout.columns.filter(col => col.from)
    .map(col => ({ ...col, days: periodDays(col.from, col.ymd) }));
  const periodKeys = new Set(periods.map(col => spanKey(col.from, col.ymd)));
  const dates = new Set([...days.map(day => day.ymd), ...periods.flatMap(col => col.days)]);
  const wantedIds = new Set(roster.map(shop => shop.shopId));
  const byId = new Map();
  const [recent, historical] = await Promise.all([
    readSheets({ ...filters, daily: true, from: firstDay, to: lastDay }),
    readPeriodSheets(periods, firstDay, readHeads, readSheets).catch(() => [])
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
