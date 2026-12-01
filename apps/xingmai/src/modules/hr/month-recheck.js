import { dbMode, getPool } from "../profile/auth.js";
import { createDingClient, dingCallsEnabled } from "./dingtalk.js";
import { latestSync, listDingUsers, recordSync } from "./store.js";
import { archiveEffortMonth, daysOfMonth, pullDay, refreshDirectory, saveBoardSnapshot, shanghaiToday } from "./sync.js";

export const INITIAL_RECHECK_MONTH = "2026-11";
const monthKey = month => "punch-month:" + month;
const dayKey = date => "punch-recheck:" + date;
const jobs = new Map();

export function monthlyPunchDates(month, today = shanghaiToday()) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month < today.slice(0, 7) ? daysOfMonth(month) : [];
}

export async function monthRecheckStatus(month) {
  const dates = monthlyPunchDates(month);
  const [summary, ...runs] = await Promise.all([
    latestSync(monthKey(month)), ...dates.map(date => latestSync(dayKey(date)))
  ]);
  const failedDates = dates.filter((_, index) => runs[index] && !runs[index].ok);
  const pendingDates = dates.filter((_, index) => !runs[index]);
  return {
    month,
    status: jobs.has(month) ? "running" : summary?.ok && !failedDates.length && !pendingDates.length
      ? "complete" : summary || runs.some(Boolean) ? "incomplete" : "waiting",
    totalDays: dates.length,
    checkedDays: dates.length - pendingDates.length - failedDates.length,
    failedDates,
    pendingDates,
    finishedAt: summary?.createdAt || ""
  };
}

async function reconcilePunches(month, selectedDate, client) {
  try {
    const before = await monthRecheckStatus(month);
    const dates = selectedDate ? [selectedDate] : [...before.pendingDates, ...before.failedDates].sort();
    if (!dates.length && (await latestSync(monthKey(month)))?.ok) return;
    if (dates.length && !(await listDingUsers()).length && !(await refreshDirectory(client)).length) {
      throw new Error("钉钉通讯录为空");
    }
    for (const date of dates) {
      try {
        await pullDay(date, { client, historical: true });
        await saveBoardSnapshot(date, { historical: true });
        await recordSync(dayKey(date), date, true, "已回查打卡结果");
      } catch (err) {
        await recordSync(dayKey(date), date, false, "打卡结果回查未完成");
        if (err.capped || err.paused) break;
      }
    }
    await archiveEffortMonth(month);
    const state = await monthRecheckStatus(month);
    const complete = !state.failedDates.length && !state.pendingDates.length;
    if (!selectedDate || complete) {
      await recordSync(monthKey(month), month, complete, `已核对 ${state.checkedDays}/${state.totalDays} 天`);
    }
  } catch {
    if (selectedDate) await recordSync(dayKey(selectedDate), selectedDate, false, "打卡结果回查未完成");
    await recordSync(monthKey(month), month, false, "月度回查未完成");
  }
}

async function runLocked(month, date, client) {
  if (dbMode() !== "mysql") return reconcilePunches(month, date, client);
  const connection = await (await getPool()).getConnection();
  const lock = monthKey(month);
  try {
    const [rows] = await connection.query("SELECT GET_LOCK(?, 0) AS acquired", [lock]);
    if (!Number(rows[0]?.acquired)) return;
    try {
      await reconcilePunches(month, date, client);
    } finally {
      await connection.query("SELECT RELEASE_LOCK(?)", [lock]);
    }
  } finally {
    connection.release();
  }
}

export function startMonthRecheck(month, { date = "", client = createDingClient({ scheduled: true }) } = {}) {
  const dates = monthlyPunchDates(month);
  if (!dates.length || (date && !dates.includes(date))) {
    throw Object.assign(new Error("请选择已结束的月份或该月内的有效日期"), { statusCode: 400 });
  }
  if (!client.configured() || !dingCallsEnabled(process.env, { scheduled: true })) {
    throw Object.assign(new Error("钉钉考勤同步未启用"), { statusCode: 409 });
  }
  if (jobs.has(month)) {
    if (date) throw Object.assign(new Error("该月正在回查，请稍后再提交指定日期"), { statusCode: 409 });
    return jobs.get(month);
  }
  const job = runLocked(month, date, client).finally(() => jobs.delete(month));
  jobs.set(month, job);
  return job;
}

export async function recheckInitialMonth({ today, client }) {
  if (dbMode() !== "mysql" || !monthlyPunchDates(INITIAL_RECHECK_MONTH, today).length) return;
  if (await latestSync(monthKey(INITIAL_RECHECK_MONTH))) return;
  await startMonthRecheck(INITIAL_RECHECK_MONTH, { client });
}
