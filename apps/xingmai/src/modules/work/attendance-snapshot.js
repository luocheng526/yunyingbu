import { createHash } from "node:crypto";
import { dbMode, query } from "../profile/auth.js";
import { ensureCenterSchema, record, serial, writeRecord } from "./center-db.js";
import { dingUserOf, loadAttendance } from "./dingtalk.js";

const KIND = "attendance";
const MINUTE = 60 * 1000;
const RETRY_DELAYS = [2 * MINUTE, 10 * MINUTE];
const SYNC_TIMEOUT = 15 * MINUTE;
const keyFor = date => "work-attendance:" + date;
const fingerprint = value => value ? createHash("sha256").update(String(value)).digest("hex") : "";
const enabled = ({ useSchedule, useLeave }) => useSchedule || useLeave;

function settingsKey({ useSchedule, useLeave, operatorPersonId }) {
  return JSON.stringify([
    Boolean(useSchedule),
    Boolean(useLeave),
    useSchedule ? fingerprint(dingUserOf(operatorPersonId)) : ""
  ]);
}

function bindingsFor(people) {
  return new Map(people.filter(person => person.status !== "离职")
    .map(person => [Number(person.id), fingerprint(dingUserOf(person.id))]));
}

export async function attendanceSnapshotStatus(date) {
  const saved = await record(keyFor(date));
  return { date, status: saved?.status || "waiting", syncedAt: saved?.syncedAt || "" };
}

export async function savedAttendance(request) {
  if (!enabled(request)) return new Map();
  const saved = await record(keyFor(request.date));
  const usable = saved?.settings === settingsKey(request) ? saved.people : null;
  const marks = new Map();
  for (const [personId, binding] of bindingsFor(request.people)) {
    const entry = usable?.[personId];
    if (!binding) {
      marks.set(personId, { pending: false, exempt: false, half: false, reason: "未绑定钉钉" });
    } else if (entry?.binding === binding && entry.mark) {
      marks.set(personId, entry.mark);
    } else {
      marks.set(personId, { pending: true, exempt: false, half: false, reason: "当天排班和请假待核对" });
    }
  }
  return marks;
}

async function claim(id, data) {
  if (dbMode() !== "mysql") {
    if (await record(id)) return false;
    await writeRecord(KIND, id, data);
    return true;
  }
  await ensureCenterSchema();
  const body = JSON.stringify({ ...data, id, kind: KIND, revision: 1 });
  const [result] = await query(
    "INSERT IGNORE INTO work_center_record (id, kind, revision, body) VALUES (?, ?, ?, ?)",
    [id, KIND, 1, body]
  );
  return result.affectedRows === 1;
}

function syncDue(saved, request, now, retryOnly) {
  if (!saved) return !retryOnly;
  if (saved.settings !== settingsKey(request)) return false;
  if (saved.status === "syncing") {
    return !saved.startedAt || now >= Date.parse(saved.startedAt) + SYNC_TIMEOUT;
  }
  if ((saved.attempts || 1) > RETRY_DELAYS.length) return false;
  if (saved.status !== "failed" && saved.status !== "needs_review") return false;
  // Older snapshots only saved the per-person reason.
  const legacyLeaveFailure = saved.retryLeave === undefined && (
    saved.status === "failed" || Object.values(saved.people || {}).some(({ mark }) =>
      mark?.pending && (!request.useSchedule || mark.reason === "钉钉请假接口失败"))
  );
  return request.useLeave && (saved.retryLeave || legacyLeaveFailure) &&
    (!saved.retryAfter || now >= Date.parse(saved.retryAfter));
}

export function syncAttendanceSnapshot(request, { loadPeople, retryOnly = false, now = new Date() } = {}) {
  if (!enabled(request)) return Promise.resolve();
  const id = keyFor(request.date);
  return serial("attendance-sync:" + id, async () => {
    const saved = await record(id);
    if (!syncDue(saved, request, now.getTime(), retryOnly)) return;
    const peopleToSync = request.people || await loadPeople();
    const bindings = bindingsFor(peopleToSync);
    if (![...bindings.values()].some(Boolean)) return;
    const previousAttempts = saved ? saved.attempts || 1 : 0;
    const attempts = saved?.status === "syncing" ? previousAttempts : previousAttempts + 1;
    const initial = { date: request.date, status: "syncing", settings: settingsKey(request),
      attempts, startedAt: now.toISOString(), people: saved?.people, syncedAt: saved?.syncedAt };
    let revision = 1;
    if (saved) {
      try {
        revision = (await writeRecord(KIND, id, initial, saved.revision)).revision;
      } catch (error) {
        if (error.statusCode === 409) return;
        throw error;
      }
    } else if (!await claim(id, initial)) return;
    const retryDelay = RETRY_DELAYS[attempts - 1];
    const retryAfter = retryDelay ? new Date(now.getTime() + retryDelay).toISOString() : undefined;
    let marks;
    try {
      marks = await loadAttendance({ ...request, people: peopleToSync, fresh: true });
    } catch {
      await writeRecord(KIND, id, { ...initial, status: "failed", retryLeave: request.useLeave, retryAfter }, revision);
      return;
    }
    const people = {};
    let pending = 0;
    let retryLeave = false;
    for (const [personId, binding] of bindings) {
      if (!binding) continue;
      const fresh = marks.get(personId);
      const previous = saved?.people?.[personId];
      const mark = fresh?.pending && previous?.binding === binding && previous.mark?.exempt
        ? previous.mark : fresh;
      if (!mark || mark.pending) pending++;
      if (mark?.pending && mark.leaveFailed) retryLeave = true;
      if (mark) people[personId] = { binding, mark };
    }
    await writeRecord(KIND, id, {
      ...initial, status: pending ? "needs_review" : "ready", people,
      retryLeave, retryAfter: retryLeave ? retryAfter : undefined, syncedAt: new Date().toISOString()
    }, revision);
  });
}
