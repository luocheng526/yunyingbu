import { dbMode } from "../profile/auth.js";
import { createDingClient, dingCallsEnabled, readDingEnv } from "./dingtalk.js";
import {
  countSyncRuns,
  latestSync,
  listBoardMetrics,
  listDingUsers,
  listLeaves,
  listLinks,
  listPunches,
  listStaff,
  markLatePunches,
  readAttendanceScope,
  readBoardPunches,
  readBoardStamp,
  readEffortMonth,
  saveEffortMonth,
  recordSync,
  replaceDayPunches,
  renameCoveringLeaves,
  replaceLeavesInRange,
  replaceOvertime,
  replaceQuotas,
  saveBoardDay,
  saveDingUsers,
  saveLinks
} from "./store.js";

const TIME_LABEL = {
  Normal: "正常",
  Early: "早退",
  Late: "迟到",
  SeriousLate: "严重迟到",
  Absenteeism: "旷工迟到",
  NotSigned: "未打卡"
};

const HR_VIEWERS = new Set(["罗成", "韩梦凯", "沈子晗", "luocheng"]);

export function canSeeHr(user, people = [], dingUsers = []) {
  const names = [user && user.username, user && user.displayName, user && user.name]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  if (names.some((name) => HR_VIEWERS.has(name) || HR_VIEWERS.has(name.toLowerCase()))) return true;
  const bags = [user && user.department, user && user.center, user && user.title, user && user.role];
  for (const person of people || []) {
    if (!person) continue;
    const personNames = [person.name, person.username].map((value) => String(value || "").trim());
    if (!names.some((name) => personNames.includes(name))) continue;
    bags.push(person.department, person.center, person.role);
  }
  for (const ding of dingUsers || []) {
    if (!ding) continue;
    const dingName = String(ding.userName || ding.name || "").trim();
    if (!names.includes(dingName)) continue;
    bags.push(ding.department);
  }
  const text = bags.map((value) => String(value || "")).join(" ");
  return text.includes("人事") || text.includes("技术");
}

export function publicPerson(row) {
  return {
    id: Number(row.id),
    name: String(row.name || "").trim(),
    role: String(row.role || "").trim(),
    status: String(row.status || "").trim(),
    employeeNo: String(row.employeeNo || row.employee_no || "").trim(),
    phone: String(row.phone || row.mobile || "").trim(),
    department: String(row.department || row.center || "").trim(),
    center: String(row.center || "").trim(),
    board: String(row.board || "").trim(),
    director: String(row.director || "").trim(),
    lineManager: String(row.lineManager || "").trim(),
    supervisor: String(row.supervisor || "").trim(),
    reserve: String(row.reserve || "").trim(),
    operator: String(row.operator || "").trim(),
    assistant: String(row.assistant || "").trim()
  };
}

export function normKey(value) {
  return String(value || "").replace(/\s+/g, "").toLowerCase();
}

export function normPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("86") && digits.length > 11) return digits.slice(-11);
  return digits;
}

export function matchRoster(people, dingUsers) {
  const active = (people || []).filter((person) => person && person.id && person.status !== "离职");
  const byJob = new Map();
  const byPhone = new Map();
  for (const user of dingUsers || []) {
    const job = normKey(user.jobNumber);
    const phone = normPhone(user.mobile);
    if (job) byJob.set(job, [...(byJob.get(job) || []), user]);
    if (phone) byPhone.set(phone, [...(byPhone.get(phone) || []), user]);
  }
  const pending = [];
  for (const person of active) {
    const job = normKey(person.employeeNo);
    const phone = normPhone(person.phone);
    if (!job && !phone) {
      pending.push({ personId: person.id, reason: "没有工号或手机号" });
      continue;
    }
    const hits = new Map();
    for (const user of job ? byJob.get(job) || [] : []) hits.set(user.userId, "job_number");
    for (const user of phone ? byPhone.get(phone) || [] : []) {
      if (!hits.has(user.userId)) hits.set(user.userId, "phone");
    }
    if (hits.size === 1) {
      const [dingtalkUserId, matchBy] = [...hits.entries()][0];
      pending.push({
        personId: person.id,
        dingtalkUserId,
        matchBy,
        employeeNo: person.employeeNo || "",
        reason: ""
      });
    } else if (hits.size > 1) {
      pending.push({ personId: person.id, reason: "对应到多名钉钉用户" });
    } else {
      pending.push({ personId: person.id, reason: "钉钉里没有相同工号或手机号" });
    }
  }
  const owners = new Map();
  for (const row of pending) {
    if (!row.dingtalkUserId) continue;
    owners.set(row.dingtalkUserId, [...(owners.get(row.dingtalkUserId) || []), row]);
  }
  const links = [];
  const skipped = [];
  for (const row of pending) {
    if (!row.dingtalkUserId) {
      skipped.push({ personId: row.personId, reason: row.reason });
      continue;
    }
    if ((owners.get(row.dingtalkUserId) || []).length > 1) {
      skipped.push({ personId: row.personId, reason: "多名在职人员对上同一个钉钉用户" });
      continue;
    }
    links.push({
      personId: row.personId,
      dingtalkUserId: row.dingtalkUserId,
      matchBy: row.matchBy,
      employeeNo: row.employeeNo
    });
  }
  return { links, skipped };
}

export function shanghaiParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(now);
  const pick = (type) => parts.find((part) => part.type === type)?.value || "";
  return { year: pick("year"), month: pick("month"), day: pick("day"), hour: Number(pick("hour")), minute: pick("minute") };
}

export function shanghaiToday(now = new Date()) {
  const parts = shanghaiParts(now);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function addDays(ymd, days) {
  const [year, month, day] = ymd.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return utc.toISOString().slice(0, 10);
}

export function shanghaiClock(value = Date.now()) {
  const ms = typeof value === "number" ? value : Date.parse(String(value || ""));
  if (!Number.isFinite(ms) || ms <= 0) return "";
  return formatShanghai(ms);
}

export function formatShanghai(value) {
  const ms = Number(value);
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date(ms));
  const pick = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}`;
}

export function punchesFromDing(records, usersById, workDate) {
  const out = [];
  for (const record of records || []) {
    const userId = String(record.userId || "").trim();
    if (!userId) continue;
    const user = usersById.get(userId) || {};
    const timeResult = String(record.timeResult || "");
    const signed = timeResult && timeResult !== "NotSigned";
    out.push({
      personId: Number(user.personId) || 0,
      dingtalkUserId: userId,
      userName: user.userName || user.name || "",
      jobNumber: user.jobNumber || "",
      department: user.department || "",
      workDate,
      checkType: record.checkType === "OffDuty" ? "OffDuty" : "OnDuty",
      timeResult,
      label: TIME_LABEL[timeResult] || "",
      checkAt: signed ? formatShanghai(record.userCheckTime) : "",
      recordId: String(record.id || record.recordId || `${userId}-${record.checkType || "OnDuty"}`)
    });
  }
  return out;
}

function effortMinutes(workDate, checkAt) {
  const clock = String(checkAt || "").match(/^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})/);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(workDate || "")) || !clock) return null;
  const start = Date.parse(`${workDate}T18:00:00+08:00`);
  const end = Date.parse(`${clock[1]}T${clock[2]}:${clock[3]}:00+08:00`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0, (end - start) / 60000);
}

export function effortHours(workDate, checkAt) {
  return roundEffortHours(effortMinutes(workDate, checkAt) / 60);
}

function sumEffortMinutes(days) {
  if (!days?.length) return null;
  let minutes = 0;
  for (const day of days) {
    const duration = effortMinutes(day.date, day.offAt);
    if (duration === null) return null;
    minutes += duration;
  }
  return minutes;
}

export function effortFromPunches(punches, month = "") {
  const people = new Map();
  for (const row of punches || []) {
    if (!String(row.department || "").includes("运营")) continue;
    if (row.checkType !== "OffDuty" || !row.checkAt) continue;
    const day = String(row.workDate || "");
    if (month && !day.startsWith(month)) continue;
    const minutes = effortMinutes(day, row.checkAt);
    if (!(minutes > 0)) continue;
    const key = String(row.dingtalkUserId || row.userName || "");
    if (!key) continue;
    if (!people.has(key)) {
      people.set(key, {
        userId: String(row.dingtalkUserId || ""),
        name: row.userName || "",
        department: row.department || "",
        minutes: 0,
        days: []
      });
    }
    const person = people.get(key);
    if (row.userName) person.name = row.userName;
    if (row.department) person.department = row.department;
    const same = person.days.find((item) => item.date === day);
    if (same) {
      if (String(row.checkAt) > String(same.offAt)) {
        person.minutes += minutes - same.minutes;
        same.offAt = row.checkAt;
        same.minutes = minutes;
      }
    } else {
      person.days.push({ date: day, offAt: row.checkAt, minutes });
      person.minutes += minutes;
    }
  }
  return [...people.values()]
    .map(({ minutes, days, ...person }) => ({
      ...person,
      hours: roundEffortHours(minutes / 60),
      days: days.sort((a, b) => a.date.localeCompare(b.date)).map(({ minutes: dayMinutes, ...day }) => ({
        ...day, hours: roundEffortHours(dayMinutes / 60)
      }))
    }))
    .sort((a, b) => b.hours - a.hours || String(a.name).localeCompare(String(b.name), "zh"));
}

export const EFFORT_RANKS = [
  { id: "assistant", title: "助理排行", roles: ["助理"] },
  { id: "operator", title: "运营排行", roles: ["运营"] },
  { id: "lead", title: "主管/储备/经理排行", roles: ["主管", "储备", "经理"] }
];

function roundEffortHours(value) {
  return Math.round((value + Number.EPSILON * Math.abs(value)) * 100) / 100;
}

function personName(value) {
  return String(value || "").replace(/\s+/g, "");
}

export function isOpsDepartment(name) {
  return String(name || "").includes("运营");
}

const POST_BLANK = new Set(["", "无", "—", "-", "点击填写", "空", "（空）", "暂无"]);
const ORG_MANAGERS = new Set(["罗成", "韩梦凯", "沈子晗"]);
const POST_FIELDS = [
  ["经理", "lineManager"],
  ["主管", "supervisor"],
  ["储备", "reserve"],
  ["运营", "operator"],
  ["助理", "assistant"]
];

function cleanPost(value) {
  const text = String(value || "").trim();
  return POST_BLANK.has(text) ? "" : text;
}

export function isEffortPerson(person) {
  if (!person || person.status === "离职") return false;
  const department = String(person.department || "");
  const center = String(person.center || "");
  if (department === "人员管理" || center === "人员管理") return false;
  if (person.board && person.board !== "ops") return false;
  if (person.board === "ops") return true;
  return isOpsDepartment(department) || isOpsDepartment(center) || department === "其他" || center === "其他";
}

export function orgPostSets(people = []) {
  const rows = (people || []).filter(isEffortPerson);
  const sets = Object.fromEntries(POST_FIELDS.map(([label]) => [label, new Set()]));
  const hasColumns = rows.some((person) => POST_FIELDS.some(([, field]) => cleanPost(person[field])));
  if (!hasColumns) {
    for (const person of rows) {
      const role = String(person.role || "").trim();
      if (sets[role]) sets[role].add(personName(person.name));
    }
    return sets;
  }
  for (const person of rows) {
    const name = personName(person.name);
    for (const [label, field] of POST_FIELDS) {
      const raw = String(person[field] || "").trim();
      let value = cleanPost(raw);
      if ((label === "运营" && raw === "运营") || (label === "助理" && raw === "助理") || (label === "储备" && raw === "储备") || (label === "经理" && raw === "经理")) {
        value = cleanPost(name);
      }
      if (label === "主管" && (raw === "主管" || raw === "主管/储备")) value = cleanPost(name);
      if (!value) continue;
      if ((label === "主管" || label === "储备") && ORG_MANAGERS.has(value)) continue;
      if (label === "经理" && value === "罗成") continue;
      sets[label].add(personName(value));
    }
  }
  return sets;
}

function postsOf(name, sets) {
  const key = personName(name);
  if (!key) return [];
  return POST_FIELDS.map(([label]) => label).filter((label) => sets[label].has(key));
}

function effortPosts(name, orgName, sets) {
  return [...new Set([...postsOf(name, sets), ...postsOf(orgName, sets)])];
}

export function pairEffort(dingUsers, people, links = []) {
  const ding = (dingUsers || []).filter((user) => user && user.userId && isOpsDepartment(user.department));
  const org = (people || []).filter((person) => person && person.id && person.status !== "离职" && isOpsDepartment(person.department || person.center));
  const allPeople = new Map((people || []).filter((person) => person && person.id && person.status !== "离职").map((person) => [Number(person.id), person]));
  const dingById = new Map(ding.map((user) => [String(user.userId), user]));
  const usedPeople = new Set();
  const usedUsers = new Set();
  const pairs = [];
  function take(person, user, matchBy) {
    if (!person || !user || usedPeople.has(Number(person.id)) || usedUsers.has(String(user.userId))) return;
    usedPeople.add(Number(person.id));
    usedUsers.add(String(user.userId));
    pairs.push({
      personId: Number(person.id),
      userId: String(user.userId),
      matchBy,
      person: {
        id: Number(person.id),
        name: person.name || "",
        role: person.role || "",
        department: person.department || person.center || "",
        employeeNo: person.employeeNo || ""
      },
      user: {
        userId: String(user.userId),
        name: user.userName || user.name || "",
        department: user.department || "",
        jobNumber: user.jobNumber || ""
      }
    });
  }
  for (const link of links || []) {
    if (!link || link.matchBy !== "manual") continue;
    take(allPeople.get(Number(link.personId)), dingById.get(String(link.dingtalkUserId)), "manual");
  }
  const jobUsers = new Map();
  const jobPeople = new Map();
  for (const user of ding) {
    const job = normKey(user.jobNumber);
    if (!job || usedUsers.has(String(user.userId))) continue;
    jobUsers.set(job, [...(jobUsers.get(job) || []), user]);
  }
  for (const person of org) {
    const job = normKey(person.employeeNo);
    if (!job || usedPeople.has(Number(person.id))) continue;
    jobPeople.set(job, [...(jobPeople.get(job) || []), person]);
  }
  for (const [job, users] of jobUsers) {
    const found = jobPeople.get(job) || [];
    if (users.length === 1 && found.length === 1) take(found[0], users[0], "job_number");
  }
  const nameUsers = new Map();
  const namePeople = new Map();
  for (const user of ding) {
    const name = personName(user.userName || user.name);
    if (!name || usedUsers.has(String(user.userId))) continue;
    nameUsers.set(name, [...(nameUsers.get(name) || []), user]);
  }
  for (const person of org) {
    const name = personName(person.name);
    if (!name || usedPeople.has(Number(person.id))) continue;
    namePeople.set(name, [...(namePeople.get(name) || []), person]);
  }
  for (const [name, users] of nameUsers) {
    const found = namePeople.get(name) || [];
    if (users.length === 1 && found.length === 1) take(found[0], users[0], "name");
  }
  return {
    pairs,
    dingMiss: ding.filter((user) => !usedUsers.has(String(user.userId))).map((user) => ({
      userId: String(user.userId),
      name: user.userName || user.name || "",
      department: user.department || "",
      jobNumber: user.jobNumber || "",
      reason: "钉钉里有这个人，组织中心对不上"
    })),
    orgMiss: org.filter((person) => !usedPeople.has(Number(person.id))).map((person) => ({
      personId: Number(person.id),
      name: person.name || "",
      role: person.role || "",
      department: person.department || person.center || "",
      employeeNo: person.employeeNo || "",
      reason: "组织中心里有这个人，钉钉对不上"
    }))
  };
}

function effortRosterAlignment(users, people, links) {
  const paired = pairEffort(users, people, links);
  const ding = (users || []).filter((user) => user && user.userId && isOpsDepartment(user.department));
  const org = (people || []).filter((person) => person && person.id && person.status !== "离职" && isOpsDepartment(person.department || person.center));
  const unmatched = paired.dingMiss.length + paired.orgMiss.length;
  const alignment = {
    unmatched,
    choices: {
      people: org.map((person) => ({
        id: Number(person.id),
        name: person.name || "",
        role: person.role || "",
        department: person.department || person.center || "",
        employeeNo: person.employeeNo || ""
      })),
      users: ding.map((user) => ({
        userId: String(user.userId),
        name: user.userName || user.name || "",
        department: user.department || "",
        jobNumber: user.jobNumber || ""
      }))
    },
    watch: {
      conflict: unmatched > 0,
      compared: `${ding.length}/${org.length}`,
      pairs: paired.pairs.map((row) => ({
        personId: row.personId,
        userId: row.userId,
        matchBy: row.matchBy,
        name: row.user.name,
        orgName: row.person.name,
        role: row.person.role,
        department: row.user.department,
        orgDepartment: row.person.department
      })),
      dingMiss: paired.dingMiss,
      orgMiss: paired.orgMiss
    }
  };
  return { ding, pairs: paired.pairs, alignment };
}

function withMonthlyEffortParticipation(report) {
  const participants = report.roster ?? report.people?.length ?? report.participants ?? 0;
  const hours = Number.isFinite(report.totalMinutes) ? report.totalMinutes / 60 : (report.hours || 0);
  const result = {
    ...report,
    participants,
    hours: roundEffortHours(hours),
    average: participants ? roundEffortHours(hours / participants) : 0
  };
  if (Array.isArray(report.teams)) {
    result.teams = report.teams.map((team) => ({
      ...team,
      participants: team.roster ?? team.participants ?? 0
    }));
  }
  return result;
}

export function effortReport({ month = "", users = [], punches = [], people = [], links = [] } = {}) {
  const safeMonth = /^\d{4}-\d{2}$/.test(String(month || "")) ? String(month) : "";
  const hoursByUser = new Map(effortFromPunches(punches, safeMonth).map((row) => [row.userId, row]));
  const { ding, pairs, alignment } = effortRosterAlignment(users, people, links);
  const pairByUser = new Map(pairs.map((row) => [row.userId, row]));
  const rows = ding.map((user) => {
    const effort = hoursByUser.get(String(user.userId));
    const pair = pairByUser.get(String(user.userId));
    return {
      userId: String(user.userId),
      name: user.userName || user.name || effort?.name || "",
      department: user.department || "",
      jobNumber: user.jobNumber || "",
      hours: effort?.hours || 0,
      days: effort?.days || [],
      personId: pair?.personId || 0,
      orgName: pair?.person.name || "",
      role: pair?.person.role || "",
      matchBy: pair?.matchBy || ""
    };
  }).sort((a, b) => b.hours - a.hours || String(a.name).localeCompare(String(b.name), "zh"));
  let totalMinutes = 0;
  const teams = [...rows.reduce((map, row) => {
    const name = row.department || "未分部门";
    if (!map.has(name)) map.set(name, { name, roster: 0, minutes: 0 });
    const team = map.get(name);
    const minutes = sumEffortMinutes(row.days) ?? 0;
    team.roster += 1;
    team.minutes += minutes;
    totalMinutes += minutes;
    return map;
  }, new Map()).values()].map(({ minutes, ...team }) => ({
    ...team,
    hours: roundEffortHours(minutes / 60),
    average: team.roster ? roundEffortHours(minutes / (60 * team.roster)) : 0
  })).sort((a, b) => b.average - a.average || a.name.localeCompare(b.name, "zh"));
  const sets = orgPostSets(people);
  for (const row of rows) {
    const posts = effortPosts(row.name, row.orgName, sets);
    row.posts = posts;
    if (posts.length) row.role = posts.join("、");
  }
  const seen = new Set(rows.flatMap((row) => [personName(row.name), personName(row.orgName)]).filter(Boolean));
  const ranked = rows.concat((people || []).filter(isEffortPerson).flatMap((person) => {
    const key = personName(person.name);
    if (!key || seen.has(key)) return [];
    const posts = postsOf(person.name, sets);
    if (!posts.length) return [];
    seen.add(key);
    const lead = personName(person.supervisor || person.lineManager || "");
    const team = rows.find((row) => lead && personName(row.department).includes(lead));
    return [{
      userId: `org-${person.id}`,
      name: person.name || "",
      department: team ? team.department : (person.department || person.center || ""),
      jobNumber: person.employeeNo || "",
      hours: 0,
      days: [],
      personId: Number(person.id),
      orgName: person.name || "",
      role: posts.join("、"),
      posts,
      matchBy: ""
    }];
  }));
  const ranks = EFFORT_RANKS.map((rank) => ({
    id: rank.id,
    title: rank.title,
    rows: ranked.filter((row) => (row.posts || [row.role]).some((post) => rank.roles.includes(post))).sort((a, b) => b.hours - a.hours || String(a.name).localeCompare(String(b.name), "zh"))
  }));
  return withMonthlyEffortParticipation({
    month: safeMonth,
    roster: rows.length,
    totalMinutes,
    teams,
    ranks,
    people: rows,
    ...alignment
  });
}

export function overtimeFromColumns(columnVals, personId) {
  let hours = 0;
  for (const column of columnVals || []) {
    for (const cell of column.column_vals || column.columnVals || []) {
      const value = Number(cell.value);
      if (Number.isFinite(value) && value > 0) hours += value;
    }
  }
  const rounded = Math.round(hours * 10) / 10;
  if (!(rounded > 0)) return [];
  return [{ personId, hours: rounded, source: "ding" }];
}

function dayBounds(workDate) {
  const [year, month, day] = workDate.split("-").map(Number);
  const start = Date.UTC(year, month - 1, day, -8, 0, 0);
  return { startMs: start, endMs: start + 24 * 60 * 60 * 1000 - 1 };
}

export async function loadRoster() {
  try {
    const mod = await import("../people/store.js");
    if (typeof mod.listPeople !== "function") return [];
    const rows = await mod.listPeople();
    return (rows || []).map(publicPerson).filter((person) => person.id && person.status !== "离职");
  } catch {
    return [];
  }
}

function leaveCovers(leave, day) {
  const start = String(leave.startAt || "").slice(0, 10);
  const end = String(leave.endAt || "").slice(0, 10) || start;
  return Boolean(start) && start <= day && end >= day;
}

export const BOARD_TEAMS = [
  { id: "ops", title: "甄选运营团队看板" },
  { id: "backend", title: "后端团队看板" },
  { id: "total", title: "总看板" }
];

export function teamOf(department) {
  const name = String(department || "");
  if (name.includes("综合")) return "skip";
  if (name.includes("运营") || name.includes("人事") || name.includes("技术")) return "ops";
  return "backend";
}

export function usersForTeam(users, team) {
  return (users || []).filter((user) => {
    const kind = teamOf(user && user.department);
    if (kind === "skip") return false;
    if (team === "total") return true;
    return kind === team;
  });
}

export function boardPack({ date, users = [], punches = [], leaves = [], dates = [] }) {
  return BOARD_TEAMS.map((team) => {
    const picked = usersForTeam(users, team.id);
    const ids = new Set(picked.map((user) => user.userId));
    const scopedPunches = punches.filter((row) => ids.has(row.dingtalkUserId));
    const scopedLeaves = leaves.filter((row) => ids.has(row.dingtalkUserId));
    const days = dates.map((day) => {
      const one = buildBoard({ date: day, users: picked, punches: scopedPunches, leaves: scopedLeaves });
      return { date: day, expected: one.expected, punched: one.punched, late: one.late, leave: one.leave };
    });
    return {
      id: team.id,
      title: team.title,
      board: buildBoard({ date, users: picked, punches: scopedPunches, leaves: scopedLeaves }),
      days,
      punches: rowsForDay(picked, scopedPunches, date, scopedLeaves),
      roster: teamRoster({ date, users: picked, punches: scopedPunches, leaves: scopedLeaves })
    };
  });
}

export function shouldPullYesterday(parts, latest, yesterday, now = Date.now(), attendanceSyncedAt) {
  if (!parts || Number(parts.hour) < 10) return false;
  if (latest?.workDate === yesterday && latest.ok) {
    return Date.parse(latest.createdAt) < Date.parse(attendanceSyncedAt);
  }
  if (latest?.workDate === yesterday && latest.createdAt) {
    const at = Date.parse(latest.createdAt);
    if (Number.isFinite(at) && now - at < 6 * 60 * 60 * 1000) return false;
  }
  return true;
}

export function previousMonth(today) {
  const [year, month] = String(today || "").split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function daysOfMonth(yearMonth) {
  const [year, month] = String(yearMonth || "").split("-").map(Number);
  if (!year || !month) return [];
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days = [];
  for (let day = 1; day <= count; day += 1) days.push(`${yearMonth}-${String(day).padStart(2, "0")}`);
  return days;
}

export function shouldArchiveEffortMonth(parts, latest, today) {
  if (!parts || Number(parts.day) !== 1 || Number(parts.hour) < 10) return false;
  const month = previousMonth(today);
  if (latest && latest.ok && latest.workDate === month) return false;
  return true;
}

export function emptyEffortReport(month = "") {
  return {
    month: String(month || ""),
    participants: 0,
    roster: 0,
    hours: 0,
    average: 0,
    unmatched: 0,
    teams: [],
    ranks: EFFORT_RANKS.map((rank) => ({ id: rank.id, title: rank.title, rows: [] })),
    people: [],
    choices: { people: [], users: [] },
    watch: { conflict: false, compared: "0/0", pairs: [], dingMiss: [], orgMiss: [] }
  };
}

export function leaveNameFromApprove(item) {
  const biz = Number(item?.biz_type ?? item?.bizType);
  const tag = String(item?.tag_name || item?.tagName || "").trim();
  const sub = String(item?.sub_type || item?.subType || "").trim();
  const leaveLike = biz === 3 || /假|调休/.test(tag) || /假|调休/.test(sub);
  if (!leaveLike) return "";
  if (sub && sub !== "请假") return sub;
  return tag || sub || "请假";
}

export function attendanceStatus({ leaveName = "", lateLabel = "", labels = [], punched = false, duration = "" } = {}) {
  const leave = String(leaveName || "").trim();
  if (leave) {
    const amount = Number(duration);
    const full = duration === "" || !Number.isFinite(amount) || amount >= 100;
    if (full || !punched) return leave;
    if (lateLabel) return `${lateLabel}、${leave}`;
    return `上班、${leave}`;
  }
  if (lateLabel) return lateLabel;
  const text = [...new Set((labels || []).filter(Boolean))];
  if (text.includes("早退")) return "早退";
  if (text.includes("严重迟到")) return "严重迟到";
  if (text.includes("旷工迟到")) return "旷工迟到";
  if (text.includes("迟到")) return "迟到";
  if (punched || text.includes("正常")) return "上班";
  return "未打卡";
}

export function rowsForDay(users, punches, date, leaves = []) {
  const day = String(date || "");
  const byUser = new Map();
  for (const user of users || []) {
    if (user && user.userId) byUser.set(user.userId, user);
  }
  const rows = (punches || []).filter((row) => row.workDate === day).map((row) => {
    const user = byUser.get(row.dingtalkUserId) || {};
    return {
      ...row,
      userName: row.userName || user.userName || user.name || "",
      jobNumber: row.jobNumber || user.jobNumber || "",
      department: row.department || user.department || ""
    };
  });
  const seen = new Set(rows.map((row) => row.dingtalkUserId));
  for (const user of byUser.values()) {
    if (seen.has(user.userId)) continue;
    rows.push({
      personId: Number(user.personId) || 0,
      dingtalkUserId: user.userId,
      userName: user.userName || user.name || "",
      jobNumber: user.jobNumber || "",
      department: user.department || "",
      workDate: day,
      checkType: "OnDuty",
      timeResult: "",
      label: "",
      checkAt: "",
      recordId: ""
    });
  }
  const leaveByUser = new Map();
  for (const leave of leaves || []) {
    if (!leaveCovers(leave, day)) continue;
    const userId = String(leave.dingtalkUserId || "");
    if (userId && !leaveByUser.has(userId)) leaveByUser.set(userId, leave);
  }
  const grouped = new Map();
  for (const row of rows) {
    const userId = String(row.dingtalkUserId || "");
    if (!grouped.has(userId)) grouped.set(userId, []);
    grouped.get(userId).push(row);
  }
  for (const [userId, userRows] of grouped) {
    const labels = userRows.map((row) => row.label).filter(Boolean);
    const lateRow = userRows.find((row) => row.timeResult === "Late" || row.timeResult === "SeriousLate" || row.timeResult === "Absenteeism" || Number(row.lateMinutes) > 0);
    const punched = userRows.some((row) => row.checkAt);
    const leave = leaveByUser.get(userId);
    const status = attendanceStatus({
      leaveName: leave ? (leave.leaveName || "请假") : "",
      duration: leave ? leave.duration || "" : "",
      lateLabel: lateRow ? (lateRow.label || TIME_LABEL[lateRow.timeResult] || "迟到") : "",
      labels,
      punched
    });
    for (const row of userRows) row.status = status;
  }
  return rows;
}

export function lateMinutes(planAt, checkAt) {
  const plan = Date.parse(`${String(planAt || "").replace(" ", "T")}:00+08:00`);
  const actual = Date.parse(`${String(checkAt || "").replace(" ", "T")}:00+08:00`);
  if (!Number.isFinite(plan) || !Number.isFinite(actual) || actual <= plan) return 0;
  return Math.round((actual - plan) / 60000);
}

export function teamRoster({ date, users = [], punches = [], leaves = [] }) {
  const day = String(date || "");
  const byUser = new Map();
  for (const row of punches || []) {
    if (row.workDate !== day || !row.dingtalkUserId) continue;
    if (!byUser.has(row.dingtalkUserId)) {
      byUser.set(row.dingtalkUserId, { on: "", off: "", planAt: "", minutes: 0, label: "", late: false });
    }
    const item = byUser.get(row.dingtalkUserId);
    if (row.checkType === "OffDuty") {
      if (!item.off || String(row.checkAt || "") > item.off) item.off = row.checkAt || "";
    } else if (!item.on || String(row.checkAt || "") > item.on) {
      item.on = row.checkAt || "";
    }
    if (row.timeResult === "Late" || row.timeResult === "SeriousLate" || row.timeResult === "Absenteeism" || Number(row.lateMinutes) > 0) {
      item.late = true;
      item.planAt = row.planAt || item.planAt;
      item.minutes = Number(row.lateMinutes) || item.minutes || lateMinutes(row.planAt, row.checkAt);
      item.label = row.label || TIME_LABEL[row.timeResult] || "迟到";
    }
  }
  const leaveByUser = new Map();
  for (const leave of leaves || []) {
    if (!leaveCovers(leave, day)) continue;
    const userId = String(leave.dingtalkUserId || "");
    if (userId && !leaveByUser.has(userId)) leaveByUser.set(userId, leave);
  }
  return (users || []).filter((user) => user && user.userId).map((user) => {
    const punch = byUser.get(user.userId) || { on: "", off: "", planAt: "", minutes: 0, label: "", late: false };
    const leave = leaveByUser.get(user.userId);
    return {
      userId: user.userId,
      name: user.userName || user.name || "",
      department: user.department || "",
      jobNumber: user.jobNumber || "",
      onLeave: Boolean(leave),
      leaveName: leave ? (leave.leaveName || "请假") : "",
      leaveStart: leave ? leave.startAt || "" : "",
      leaveEnd: leave ? leave.endAt || "" : "",
      leaveDuration: leave ? String(leave.duration || "") : "",
      punched: Boolean(punch.on || punch.off),
      on: punch.on,
      off: punch.off,
      late: punch.late,
      planAt: punch.planAt,
      lateMinutes: punch.minutes,
      lateLabel: punch.label
    };
  });
}

export function buildBoard({ date, users = [], punches = [], leaves = [] }) {
  const day = String(date || "");
  const directory = users.filter((user) => user && user.userId);
  const onLeave = new Set();
  for (const leave of leaves) {
    if (!leaveCovers(leave, day)) continue;
    const userId = String(leave.dingtalkUserId || "");
    if (userId) onLeave.add(userId);
  }
  const punched = new Set();
  const late = new Set();
  for (const row of punches) {
    if (row.workDate !== day) continue;
    const userId = String(row.dingtalkUserId || "");
    if (!userId) continue;
    if (row.checkAt) punched.add(userId);
    if (row.timeResult === "Late" || row.timeResult === "SeriousLate" || row.timeResult === "Absenteeism" || Number(row.lateMinutes) > 0) late.add(userId);
  }
  const leaveCount = directory.filter((user) => onLeave.has(user.userId)).length;
  const deptMap = new Map();
  for (const user of directory) {
    const name = user.department || "未分部门";
    if (!deptMap.has(name)) deptMap.set(name, { name, count: 0, punched: 0, leave: 0 });
    const bucket = deptMap.get(name);
    bucket.count += 1;
    if (punched.has(user.userId)) bucket.punched += 1;
    if (onLeave.has(user.userId)) bucket.leave += 1;
  }
  return {
    date: day,
    staff: directory.length,
    expected: Math.max(0, directory.length - leaveCount),
    punched: punched.size,
    late: late.size,
    leave: leaveCount,
    departments: [...deptMap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh"))
  };
}

export async function alignRoster(client = createDingClient(), roster = null) {
  if (!client.configured()) {
    await recordSync("align", "", false, "钉钉还没配置");
    return { configured: false, links: await listLinks(), skipped: [] };
  }
  const people = roster || (await loadRoster());
  const users = await client.listUsers();
  const matched = matchRoster(people, users);
  await saveLinks(matched.links, { keepManual: true });
  await recordSync("align", shanghaiToday(), true, `对齐 ${matched.links.length} 人，未对齐 ${matched.skipped.length} 人`);
  return { configured: true, ...matched };
}

export async function refreshDirectory(client = createDingClient(), { requireUsers = false } = {}) {
  if (!client.configured()) {
    return [];
  }
  const today = shanghaiToday();
  const latest = await latestSync("directory");
  if (latest && latest.ok && latest.workDate === today) {
    const cached = await listDingUsers();
    if (cached.length || !requireUsers) return cached;
  }
  const users = await client.listUsers();
  if (requireUsers && !users.some((user) => String(user.userId || "").trim())) {
    throw new Error("钉钉通讯录为空");
  }
  const saved = await saveDingUsers(users);
  await recordSync("directory", today, true, `通讯录 ${saved.length} 人`);
  return saved;
}

async function directoryForScheduledAttendance(today, client) {
  try {
    return await refreshDirectory(client, { requireUsers: true });
  } catch (error) {
    await recordSync("directory", today, false, error.message || "钉钉通讯录同步失败");
    if (error.capped || error.paused) throw error;
    const cached = await listDingUsers();
    if (!cached.length) throw error;
    return cached;
  }
}

export async function pullDay(workDate, { client = createDingClient(), userIds = null, historical = false, directory = null } = {}) {
  if (!client.configured()) {
    return { configured: false, punches: [] };
  }
  const scope = await readAttendanceScope();
  let users = directory ?? await listDingUsers();
  if (!users.length && !directory) users = await refreshDirectory(client);
  const personByUser = new Map(scope.links.map((link) => [link.dingtalkUserId, link.personId]));
  const usersById = new Map(users.map((user) => [user.userId, { ...user, personId: personByUser.get(user.userId) || 0 }]));
  const chosen = users.filter((user) => scope.includes(user) && (!userIds || userIds.includes(user.userId)));
  const ids = chosen.map((user) => user.userId);
  if (!ids.length) {
    if (!users.length) {
      await recordSync("attendance", workDate, true, "钉钉通讯录是空的，打卡表留空");
    }
    return { configured: true, punches: [], users: 0 };
  }
  const records = await client.listAttendance(ids, workDate);
  if (historical) {
    const savedPunches = (await listPunches({ date: workDate })).filter(scope.includes);
    if (savedPunches.length && !records.length) throw new Error("钉钉返回空结果，保留原打卡记录");
    for (const row of savedPunches) {
      const user = usersById.get(row.dingtalkUserId);
      if (!user) continue;
      usersById.set(row.dingtalkUserId, {
        ...user, personId: user.personId || row.personId,
        userName: row.userName || user.userName, department: row.department || user.department
      });
    }
  }
  const punches = punchesFromDing(records, usersById, workDate).filter(scope.includes);
  if (!directory || punches.length) await replaceDayPunches(workDate, ids, punches);
  await recordSync("attendance", workDate, true, punches.length ? `钉钉 ${ids.length} 人，写入打卡 ${punches.length} 条` : `钉钉 ${ids.length} 人，这一天没有打卡结果`);
  return { configured: true, punches, users: ids.length };
}

function leaveMs(value) {
  const num = Number(value);
  if (Number.isFinite(num) && num > 0) return num;
  const parsed = Date.parse(String(value || ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

const leaveTypesCache = new WeakMap();

async function loadLeaveTypes(client, userIds) {
  const names = new Map();
  for (const opUserId of userIds.slice(0, 8)) {
    try {
      const types = await client.listVacationTypes(opUserId);
      for (const type of types || []) {
        const code = String(type.leave_code || type.leaveCode || "");
        const name = String(type.leave_name || type.leaveName || "").trim();
        if (code && name) names.set(code, name);
      }
      if (names.size) break;
    } catch (error) {
      if (error.paused || error.capped) throw error;
    }
  }
  return names;
}

function leaveTypesFor(client, userIds) {
  const cached = leaveTypesCache.get(client);
  if (cached?.pending) return cached.pending;
  if (cached?.until > Date.now()) return cached.names;
  const pending = loadLeaveTypes(client, userIds).then((names) => {
    const minutes = names.size ? 60 : 5;
    leaveTypesCache.set(client, { names, until: Date.now() + minutes * 60 * 1000 });
    return names;
  }, (error) => {
    leaveTypesCache.delete(client);
    throw error;
  });
  leaveTypesCache.set(client, { pending });
  return pending;
}

export async function pullLeaves(startDate, endDate, client = createDingClient(), {
  userIds: selected = null,
  refreshBalances = selected === null
} = {}) {
  if (!client.configured()) return { configured: false, leaves: [], quotas: [] };
  let directory = await listDingUsers();
  if (!directory.length) directory = await refreshDirectory(client);
  const scope = await readAttendanceScope();
  const directoryIds = directory.filter(scope.includes).map((user) => user.userId).filter(Boolean);
  const userIds = selected === null ? directoryIds : directoryIds.filter((id) => selected.includes(id));
  if (!userIds.length) {
    return { configured: true, users: 0, leaves: [], quotas: [] };
  }
  const staff = await listStaff();
  const personByUser = new Map(staff.filter((person) => person.dingtalkUserId && person.orgPersonId)
    .map((person) => [person.dingtalkUserId, person.orgPersonId]));
  for (const link of scope.links) personByUser.set(link.dingtalkUserId, link.personId);
  const { startMs } = dayBounds(startDate);
  const { endMs } = dayBounds(endDate);
  const leaveRows = await client.listLeaveStatus(userIds, startMs, endMs);
  const typeName = leaveRows.length || refreshBalances ? await leaveTypesFor(client, directoryIds) : new Map();
  const known = new Set(userIds);
  const leaves = [];
  for (const row of leaveRows) {
    const userId = String(row.userid || "");
    if (!known.has(userId)) continue;
    const code = String(row.leave_code || "");
    const named = String(row.leave_name || row.leaveName || "").trim();
    const start = leaveMs(row.start_time);
    const end = leaveMs(row.end_time);
    if (!start || !end || start > end) throw new Error("钉钉返回的请假起止时间无效");
    leaves.push({
      personId: personByUser.get(userId) || 0,
      dingtalkUserId: userId,
      leaveCode: code,
      leaveName: named || typeName.get(code) || "请假",
      startAt: formatShanghai(start),
      endAt: formatShanghai(end),
      duration: String(row.duration_percent ?? row.duration ?? ""),
      durationUnit: row.duration_unit,
      recordKey: `${userId}-${code}-${start}-${end}`
    });
  }
  await replaceLeavesInRange(userIds, `${startDate} 00:00`, `${endDate} 23:59`, leaves, { clearUnattributed: selected === null });

  if (!refreshBalances) return { configured: true, users: userIds.length, leaves, quotas: [] };

  const compTypes = [...typeName.entries()].filter(([, name]) => name.includes("调休"));
  const quotas = [];
  for (const [code, name] of compTypes) {
    try {
      const quotaRows = await client.listVacationQuota(userIds[0], code, userIds);
      for (const row of quotaRows) {
        const userId = String(row.userid || "");
        if (!known.has(userId)) continue;
        const quotaHours = Number(row.quota_num_per_hour ?? row.quota_num_per_day ?? 0);
        const usedHours = Number(row.used_num_per_hour ?? row.used_num_per_day ?? 0);
        quotas.push({
          personId: personByUser.get(userId) || 0,
          leaveCode: code,
          leaveName: name,
          quotaHours,
          usedHours,
          balanceHours: Math.round((quotaHours - usedHours) * 10) / 10
        });
      }
    } catch {
      /* 余额读不到时，请假记录仍然保留 */
    }
  }
  if (compTypes.length) await replaceQuotas(quotas);
  return { configured: true, users: userIds.length, leaves, quotas };
}

export async function pullLeaveAndOvertime(workDate, client = createDingClient()) {
  if (!client.configured()) return { configured: false };
  const pulled = await pullLeaves(workDate, workDate, client);
  const scope = await readAttendanceScope();
  const links = scope.links.filter(scope.includes);
  const overtime = [];
  for (const link of links) {
    try {
      const columns = await client.listOvertimeHours(link.dingtalkUserId, workDate);
      overtime.push(...overtimeFromColumns(columns, link.personId));
    } catch {
      /* 这一人的加班列读不到就留空，不用别的数填上 */
    }
  }
  if (links.length) await replaceOvertime(workDate, links.map((link) => link.personId), overtime);
  await recordSync("leave", workDate, true, `请假和调休 ${pulled.leaves.length} 条，调休余额 ${pulled.quotas.length} 条，加班 ${overtime.length} 条`);
  return { configured: true, quotas: pulled.quotas, overtime, leaves: pulled.leaves };
}

export async function refreshLeaves(client = createDingClient()) {
  const yesterday = addDays(shanghaiToday(), -1);
  if (!client.configured()) {
    await recordSync("leave", yesterday, false, "钉钉还没配置");
    return { configured: false, leaves: [] };
  }
  const from = addDays(yesterday, -30);
  const pulled = await pullLeaves(from, yesterday, client);
  const today = shanghaiToday();
  for (let offset = 0; offset <= 30; offset += 1) {
    const day = addDays(from, offset);
    if (day >= today) continue;
    await saveBoardSnapshot(day);
  }
  await recordSync("leave", yesterday, true, `请假和调休 ${pulled.leaves.length} 条，已写回看板`);
  return pulled;
}

function emptyBoard(date) {
  return { date, staff: 0, expected: 0, punched: 0, late: 0, leave: 0, departments: [] };
}

export async function saveBoardSnapshot(date, { historical = false } = {}) {
  const scope = await readAttendanceScope();
  const users = (await listDingUsers()).filter(scope.includes);
  const userByPerson = new Map(scope.links.map((link) => [link.personId, link.dingtalkUserId]));
  const leaves = (await listLeaves({ date })).filter(scope.includes).map((row) => ({
    ...row,
    dingtalkUserId: row.dingtalkUserId || userByPerson.get(row.personId) || ""
  }));
  const punches = (await listPunches({ date })).filter(scope.includes);
  let boardUsers = users;
  if (historical) {
    const byId = new Map(users.map(user => [user.userId, user]));
    for (const row of punches) {
      const user = byId.get(row.dingtalkUserId) || {};
      byId.set(row.dingtalkUserId, {
        ...user, userId: row.dingtalkUserId, personId: row.personId || user.personId,
        userName: row.userName || user.userName, department: row.department || user.department,
        jobNumber: row.jobNumber || user.jobNumber
      });
    }
    boardUsers = [...byId.values()];
  }
  const packed = boardPack({ date, users: boardUsers, punches, leaves, dates: [date] });
  const teams = packed.map((team) => ({
    id: team.id,
    title: team.title,
    board: team.board,
    punches: team.punches,
    roster: team.roster
  }));
  await saveBoardDay(date, { teams });
  return { date, teams };
}

function unpackTeam(raw) {
  if (Array.isArray(raw)) return { punches: raw, roster: [] };
  if (!raw || typeof raw !== "object") return { punches: [], roster: [] };
  return { punches: raw.punches || [], roster: raw.roster || [] };
}

export async function pullLate(workDate, client = createDingClient(), options = {}) {
  if (!client.configured()) return [];
  if (typeof client.listDayDetail !== "function" && typeof client.listUpdatedata !== "function") return [];
  const scope = await readAttendanceScope();
  const directory = (await listDingUsers()).filter(scope.includes);
  const byUser = new Map(directory.map((user) => [user.userId, user]));
  let ids = directory.map((user) => user.userId).filter(Boolean);
  if (options.onlyOpen) {
    const open = new Set();
    const punches = await listPunches({ date: workDate });
    for (const row of punches) {
      if (row.timeResult === "Late" || row.timeResult === "SeriousLate" || row.timeResult === "Absenteeism" || row.timeResult === "NotSigned") {
        open.add(row.dingtalkUserId);
      }
    }
    const leaves = await listLeaves();
    for (const leave of leaves) {
      const name = String(leave.leaveName || "");
      if ((name === "" || name === "请假") && leaveCovers(leave, workDate) && leave.dingtalkUserId) open.add(leave.dingtalkUserId);
    }
    ids = ids.filter((id) => open.has(id));
  }
  const found = [];
  const names = [];
  const queue = ids.slice();
  async function one(userId) {
    let detail = { results: [], approves: [] };
    try {
      if (typeof client.listDayDetail === "function") detail = (await client.listDayDetail(userId, workDate)) || detail;
      else if (typeof client.listUpdatedata === "function") detail.results = (await client.listUpdatedata(userId, workDate)) || [];
    } catch {
      return;
    }
    for (const item of detail.approves || []) {
      const leaveName = leaveNameFromApprove(item);
      if (leaveName && leaveName !== "请假") names.push({ dingtalkUserId: userId, leaveName });
    }
    for (const item of detail.results || []) {
      const timeResult = String(item.time_result || item.timeResult || "");
      const checkType = String(item.check_type || item.checkType || "OnDuty");
      if (checkType === "OffDuty") continue;
      if (timeResult !== "Late" && timeResult !== "SeriousLate" && timeResult !== "Absenteeism") continue;
      const user = byUser.get(userId) || {};
      const planAt = formatShanghai(item.plan_check_time || item.planCheckTime);
      const checkAt = formatShanghai(item.user_check_time || item.userCheckTime);
      found.push({
        dingtalkUserId: userId,
        userName: user.userName || user.name || "",
        jobNumber: user.jobNumber || "",
        department: user.department || "",
        timeResult,
        label: TIME_LABEL[timeResult] || "迟到",
        planAt,
        checkAt,
        minutes: lateMinutes(planAt, checkAt)
      });
    }
  }
  const workers = [0, 1, 2, 3].map(async () => {
    while (queue.length) {
      const userId = queue.shift();
      if (userId) await one(userId);
    }
  });
  await Promise.all(workers);
  if (found.length) await markLatePunches(workDate, found);
  if (names.length) await renameCoveringLeaves(workDate, names);
  return found;
}

export async function readStoredBoard(date) {
  const dates = [];
  for (let offset = 6; offset >= 0; offset -= 1) dates.push(addDays(date, -offset));
  const metrics = await listBoardMetrics(dates);
  const punches = await readBoardPunches(date);
  const boards = BOARD_TEAMS.map((team) => {
    const packed = unpackTeam(punches && punches[team.id]);
    const current = (metrics[date] || []).find((item) => item.id === team.id);
    const board = current ? current.board : emptyBoard(date);
    const days = dates.map((day) => {
      const found = (metrics[day] || []).find((item) => item.id === team.id);
      const one = found ? found.board : emptyBoard(day);
      return { date: day, expected: one.expected || 0, punched: one.punched || 0, late: one.late || 0, leave: one.leave || 0 };
    });
    return {
      id: team.id,
      title: team.title,
      board,
      days,
      punches: packed.punches,
      roster: packed.roster
    };
  });
  return {
    saved: Boolean(metrics[date]),
    updatedAt: shanghaiClock(await readBoardStamp(date)),
    boards,
    board: boards[0].board,
    days: boards[0].days,
    punches: boards[0].punches
  };
}

export async function refreshBoardDay(workDate, client = createDingClient()) {
  const raw = String(workDate || "");
  const day = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : shanghaiToday();
  if (!client.configured()) {
    await recordSync("refresh", day, false, "钉钉还没配置");
    return { configured: false, workDate: day, updatedAt: "" };
  }
  await refreshDirectory(client);
  const pulled = await pullDay(day, { client });
  const leaves = await pullLeaves(day, day, client);
  const late = await pullLate(day, client, { onlyOpen: true });
  await saveBoardSnapshot(day);
  const updatedAt = shanghaiClock(await readBoardStamp(day));
  await recordSync("refresh", day, true, `已刷新 ${day}，打卡 ${pulled.punches?.length || 0} 条，请假 ${leaves.leaves?.length || 0} 条，迟到 ${late.length} 人`);
  return {
    configured: true,
    workDate: day,
    updatedAt,
    punches: pulled.punches?.length || 0,
    leaveCount: leaves.leaves?.length || 0,
    lateCount: late.length
  };
}

export async function archiveDay(workDate, kind = "daily", client = createDingClient(), { attendanceOnly = false, directory = null } = {}) {
  const day = String(workDate || "");
  if (!client.configured()) {
    await recordSync(kind, day, false, "钉钉还没配置");
    return { configured: false, workDate: day };
  }
  if (!directory) await refreshDirectory(client);
  const pulled = await pullDay(day, { client, directory });
  let leaveCount = 0;
  let lateCount = 0;
  let message = `已留档 ${day}，打卡 ${pulled.punches?.length || 0} 条`;
  if (!attendanceOnly) {
    try {
      const leaves = await pullLeaves(day, day, client);
      leaveCount = leaves.leaves?.length || 0;
    } catch (err) {
      await recordSync(directory ? "leave" : kind, day, false, err.message || "这一天的请假没有抓下来");
    }
    lateCount = (await pullLate(day, client, { onlyOpen: true })).length;
    message += `，请假 ${leaveCount} 条，迟到 ${lateCount} 人`;
  }
  await saveBoardSnapshot(day);
  if (directory && !pulled.punches.length) {
    throw new Error(pulled.users ? "钉钉返回空结果，保留原打卡记录" : "没有可同步的考勤人员");
  }
  await recordSync(kind, day, true, message);
  return { configured: true, workDate: day, users: pulled.users, punches: pulled.punches, leaveCount, lateCount };
}

export async function archiveYesterday(client = createDingClient()) {
  return archiveDay(addDays(shanghaiToday(), -1), "daily", client);
}

export async function syncScheduledLeaves(today, client) {
  const kind = "attendance-leave";
  const lastRun = await latestSync(kind);
  if (lastRun?.workDate === today) return;
  const earliest = addDays(today, -13);
  const from = lastRun?.ok && lastRun.workDate >= earliest && lastRun.workDate < today ? lastRun.workDate : earliest;
  try {
    const result = await pullLeaves(from, today, client, { refreshBalances: false });
    if (!result.users) throw new Error(result.configured ? "钉钉通讯录为空" : "钉钉还没配置");
    for (let date = from; date <= today; date = addDays(date, 1)) {
      await saveBoardSnapshot(date, { historical: date < today });
    }
    await recordSync(kind, today, true, `${from} 至 ${today}，同步请假 ${result.leaves.length} 条`);
  } catch (error) {
    await recordSync(kind, today, false, String(error.message || "请假记录未同步"));
  }
}

async function readEffortRoster() {
  const [scope, users, people] = await Promise.all([readAttendanceScope(), listDingUsers(), loadRoster()]);
  return {
    scope,
    currentRoster: people.filter((person) => isOpsDepartment(person.department || person.center)).length,
    users: users.filter(scope.includes),
    people: people.filter((person) => scope.includes({ personId: person.id })),
    links: scope.links.filter(scope.includes)
  };
}

export async function archiveEffortMonth(yearMonth) {
  const month = /^\d{4}-\d{2}$/.test(String(yearMonth || "")) ? String(yearMonth) : "";
  if (!month) return { saved: false, month: "" };
  const { scope, users, people, links } = await readEffortRoster();
  const byId = new Map(users.map((user) => [user.userId, user]));
  const punches = (await listPunches({ month })).filter(scope.includes).map((row) => {
    const user = byId.get(row.dingtalkUserId) || {};
    return {
      ...row,
      userName: row.userName || user.userName || "",
      department: row.department || user.department || ""
    };
  });
  const report = effortReport({ month, users, punches, people, links });
  const saved = await saveEffortMonth(month, report);
  return { saved: true, month, updatedAt: shanghaiClock(saved.savedAt), hours: report.hours };
}

function applyCurrentEffortRoles(report, pairs, people) {
  const byUser = new Map(pairs.map((pair) => [pair.userId, pair]));
  const sets = orgPostSets(people);
  const updatedByUser = new Map();
  const rows = (report.people || []).map((row) => {
    const userId = String(row.userId || "");
    const pair = byUser.get(userId);
    if (!pair || (row.personId && Number(row.personId) !== pair.personId)) return row;

    const orgName = pair.person.name;
    const posts = postsOf(orgName, sets);
    const patched = {
      ...row, orgName, posts,
      personId: pair.personId,
      matchBy: pair.matchBy,
      role: posts.join("、") || pair.person.role
    };
    updatedByUser.set(userId, patched);
    return patched;
  });
  if (!updatedByUser.size) return report;

  const updatedRows = [...updatedByUser.values()];
  const replacedPlaceholders = new Set(updatedRows.map((row) => `org-${row.personId}`));
  const ranks = (report.ranks || EFFORT_RANKS.map(({ id, title }) => ({ id, title }))).map((rank) => {
    const roles = EFFORT_RANKS.find((entry) => entry.id === rank.id)?.roles;
    if (!roles) return rank;
    const candidates = updatedRows.filter((row) => row.posts.some((post) => roles.includes(post)));
    const rankRows = (rank.rows || []).filter((row) =>
      !updatedByUser.has(String(row.userId)) && (!replacedPlaceholders.has(row.userId) || row.hours > 0));
    return {
      ...rank,
      rows: rankRows.concat(candidates)
        .sort((a, b) => b.hours - a.hours || String(a.name).localeCompare(String(b.name), "zh"))
    };
  });
  return { ...report, people: rows, ranks };
}

function withPreciseArchivedEffort(report) {
  const updatedPeople = new Map();
  const teamAdjustments = new Map();
  let hours = Number(report.hours) || 0;
  function recoverTimes(person) {
    const minutes = sumEffortMinutes(person.days);
    if (minutes === null) return null;
    const archivedHours = Number(person.hours);
    const dayHours = person.days.reduce((sum, day) => sum + Number(day.hours), 0);
    // Rebuild the total only when the archived daily records account for it.
    if (!Number.isFinite(archivedHours) || !Number.isFinite(dayHours) || Math.abs(dayHours - archivedHours) > 0.001) return null;
    return {
      adjustment: minutes / 60 - archivedHours,
      row: {
        ...person,
        hours: roundEffortHours(minutes / 60),
        days: person.days.map((day) => ({ ...day, hours: effortHours(day.date, day.offAt) }))
      }
    };
  }
  const people = (report.people || []).map((person) => {
    const recovered = recoverTimes(person);
    if (!recovered) return person;
    const { row: updated, adjustment } = recovered;
    if (person.userId) updatedPeople.set(String(person.userId), updated);
    const teamName = person.department || "未分部门";
    teamAdjustments.set(teamName, (teamAdjustments.get(teamName) || 0) + adjustment);
    hours += adjustment;
    return updated;
  }).sort((a, b) => b.hours - a.hours || String(a.name).localeCompare(String(b.name), "zh"));

  const teams = (report.teams || []).map((team) => {
    const preciseHours = (Number(team.hours) || 0) + (teamAdjustments.get(team.name) || 0);
    return {
      ...team,
      hours: roundEffortHours(preciseHours),
      average: team.roster ? roundEffortHours(preciseHours / team.roster) : team.average
    };
  }).sort((a, b) => b.average - a.average || a.name.localeCompare(b.name, "zh"));

  const ranks = report.ranks?.map((rank) => ({
    ...rank,
    rows: (rank.rows || []).map((person) => {
      const updated = person.userId && updatedPeople.get(String(person.userId));
      if (updated) return { ...person, hours: updated.hours, days: updated.days };
      return recoverTimes(person)?.row ?? person;
    }).sort((a, b) => b.hours - a.hours || String(a.name).localeCompare(String(b.name), "zh"))
  }));
  return { ...report, hours, people, teams, ranks };
}

export async function readStoredEffort(yearMonth) {
  const month = /^\d{4}-\d{2}$/.test(String(yearMonth || "")) ? String(yearMonth) : shanghaiToday().slice(0, 7);
  const [row, { currentRoster, users, people, links }] = await Promise.all([readEffortMonth(month), readEffortRoster()]);
  const { alignment, pairs } = effortRosterAlignment(users, people, links);
  if (!row?.report) return { ...emptyEffortReport(month), ...alignment, currentRoster, saved: false, updatedAt: "" };
  const archive = Number.isFinite(row.report.totalMinutes) ? row.report : withPreciseArchivedEffort(row.report);
  const report = withMonthlyEffortParticipation(applyCurrentEffortRoles(archive, pairs, people));
  return { ...report, ...alignment, month, currentRoster, saved: true, updatedAt: shanghaiClock(row.savedAt) };
}

export async function runToday(client = createDingClient()) {
  const day = shanghaiToday();
  if (!readDingEnv().configured) {
    await recordSync("today", day, false, "钉钉还没配置");
    return { configured: false };
  }
  await refreshDirectory(client);
  const pulled = await pullDay(day, { client });
  await recordSync("today", day, true, `今日 ${pulled.users || 0} 人，打卡 ${pulled.punches?.length || 0} 条`);
  return { configured: true, workDate: day, punches: pulled.punches, users: pulled.users };
}

export async function runDaily(workDate, client = createDingClient()) {
  if (!readDingEnv().configured) {
    await recordSync("daily", workDate, false, "钉钉还没配置");
    return { configured: false };
  }
  const directory = await refreshDirectory(client);
  const days = [];
  for (let offset = 6; offset >= 0; offset -= 1) days.push(addDays(workDate, -offset));
  let punches = [];
  for (const day of days) {
    const pulled = await pullDay(day, { client });
    punches = punches.concat(pulled.punches || []);
  }
  await recordSync("attendance", workDate, true, `钉钉 ${directory.length} 人，近 7 天打卡 ${punches.length} 条`);
  return { configured: true, punches, users: directory.length };
}

const attendanceRetryDelay = 10 * 60 * 1000;
const attendanceMaxAttempts = 3;
let timer = null;

export function startScheduler(client = createDingClient({ scheduled: true }), { afterDaily, requireMysql = true } = {}) {
  if (timer || (requireMysql && String(process.env.XM_DB || "").toLowerCase() === "memory")) return;
  const tick = async () => {
    if (!dingCallsEnabled(process.env, { scheduled: true }) || !client.configured()) return;
    const fullSync = dingCallsEnabled();
    const now = new Date();
    const parts = shanghaiParts(now);
    const today = shanghaiToday(now);
    const yesterday = addDays(today, -1);
    if (parts.hour >= 10) {
      let directoryTask;
      for (const [kind, workDate] of [["today", today], ["daily", yesterday]]) {
        const last = await latestSync(kind);
        if (last?.workDate === workDate && (last.ok ||
          now.getTime() - Date.parse(last.createdAt) < attendanceRetryDelay ||
          await countSyncRuns(kind, workDate) >= attendanceMaxAttempts)) continue;
        try {
          directoryTask ??= directoryForScheduledAttendance(today, client);
          await archiveDay(workDate, kind, client, { attendanceOnly: !fullSync, directory: await directoryTask });
        } catch (err) {
          await recordSync(kind, workDate, false, String(err.message || "打卡结果没有留档").slice(0, 180));
        }
      }
      if (!fullSync) await syncScheduledLeaves(today, client);

      const daily = await latestSync("daily");
      if (daily?.ok && daily.workDate === yesterday) {
        if (shouldPullYesterday(parts, await latestSync("effort"), yesterday, Date.now(), daily.createdAt)) {
          try {
            await archiveEffortMonth(yesterday.slice(0, 7));
            await recordSync("effort", yesterday, true, `已留档 ${yesterday.slice(0, 7)} 的奋斗时长`);
          } catch (err) {
            await recordSync("effort", yesterday, false, String(err.message || "奋斗时长没有留档").slice(0, 180));
          }
        }
        if (shouldArchiveEffortMonth(parts, await latestSync("effort-month"), today)) {
          const month = previousMonth(today);
          try {
            await archiveEffortMonth(month);
            await recordSync("effort-month", month, true, `${month} 奋斗时长已覆盖`);
          } catch (err) {
            await recordSync("effort-month", month, false, String(err.message || "上月奋斗时长没有覆盖").slice(0, 180));
          }
        }
      }
      await afterDaily?.({ today, client });
    }
  };
  let running = false;
  const check = () => {
    if (running) return;
    running = true;
    tick().catch(() => {}).finally(() => { running = false; });
  };
  // Align checks to wall-clock quarter hours so the first daily run starts at 10:00.
  const interval = 15 * 60 * 1000;
  const scheduleCheck = () => {
    // The database holds today's completed runs. Starting before it is ready can repeat them.
    const waitingForMysql = requireMysql && dbMode() !== "mysql";
    timer = setTimeout(scheduleCheck, waitingForMysql ? 1000 : interval - (Date.now() % interval));
    timer.unref?.();
    if (!waitingForMysql) check();
  };
  scheduleCheck();
}

export function stopScheduler() {
  if (timer) clearTimeout(timer);
  timer = null;
}
