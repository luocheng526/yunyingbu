import { createHash } from "node:crypto";
import { dbMode, query } from "../profile/auth.js";
import { ensureCenterSchema, record, serial, writeRecord } from "./center-db.js";
import { dingUserOf, loadAttendance } from "./dingtalk.js";

const KIND = "attendance";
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

export function syncAttendanceSnapshot(request) {
  if (!enabled(request)) return Promise.resolve();
  const id = keyFor(request.date);
  return serial("attendance-sync:" + id, async () => {
    const bindings = bindingsFor(request.people);
    if (![...bindings.values()].some(Boolean)) return;
    const initial = { date: request.date, status: "syncing", settings: settingsKey(request) };
    // Persist the claim before asking DingTalk so a restart or another worker
    // cannot repeat a batch whose outcome is unknown.
    if (!await claim(id, initial)) return;
    let marks;
    try {
      marks = await loadAttendance({ ...request, fresh: true });
    } catch {
      await writeRecord(KIND, id, { ...initial, status: "failed" }, 1);
      return;
    }
    const people = {};
    let pending = 0;
    for (const [personId, binding] of bindings) {
      if (!binding) continue;
      const mark = marks.get(personId);
      if (!mark || mark.pending) pending++;
      if (mark) people[personId] = { binding, mark };
    }
    await writeRecord(KIND, id, {
      ...initial, status: pending ? "needs_review" : "ready", people,
      syncedAt: new Date().toISOString()
    }, 1);
  });
}
