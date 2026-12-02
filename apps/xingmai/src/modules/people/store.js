import { stateSync } from "./state-sync.js";
const sync = stateSync();
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CENTERS = [
  "沈子晗运营中心",
  "韩梦凯运营中心",
  "数据中心",
  "版本发布中心",
  "个人中心",
  "其他",
  "人员管理"
];

export const POSTS = ["店长", "运营", "主管", "经理", "储备", "助理", "总监"];
export const PEOPLE_BOARDS = [
  { id: "ops", name: "运营部门管理" },
  { id: "hr", name: "人事部" },
  { id: "tech", name: "技术部" },
  { id: "backend", name: "后端部门" },
  { id: "hrTech", name: "待确认部门" }
];
const BOARD_IDS = new Set(PEOPLE_BOARDS.map((row) => row.id));
const DEPARTMENT_NAMES = { hr: "人事部", tech: "技术部" };
const BOARD_NAME_TO_ID = {
  运营部门管理: "ops",
  运营部: "ops",
  运营: "ops",
  人事和技术部门: "hrTech",
  人事技术: "hrTech",
  人事: "hr",
  人事部: "hr",
  人事部门: "hr",
  技术: "tech",
  技术部: "tech",
  技术部门: "tech",
  后端部门: "backend",
  后端: "backend"
};

export function normalizeBoard(value) {
  const raw = String(value || "").trim();
  if (BOARD_IDS.has(raw)) {
    return raw;
  }
  return Object.hasOwn(BOARD_NAME_TO_ID, raw) ? BOARD_NAME_TO_ID[raw] : "ops";
}

export function boardOf(person) {
  const board = normalizeBoard(person?.board);
  return board === "hrTech" ? rosterDepartment(person.department, person.center) || board : board;
}

function knownBoard(value) {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }
  if (BOARD_IDS.has(raw) || Object.hasOwn(BOARD_NAME_TO_ID, raw)) {
    return normalizeBoard(raw);
  }
  return "";
}

function rosterDepartment(...values) {
  return values.map(knownBoard).find((board) => Object.hasOwn(DEPARTMENT_NAMES, board));
}

function boardFromInput(input, fallback = "ops") {
  const item = input && typeof input === "object" ? input : {};
  const board = knownBoard(item.board) || knownBoard(item.部门管理) || normalizeBoard(fallback);
  return board === "hrTech"
    ? rosterDepartment(item.department, item.部门, item.center, item.所属中心) || board
    : board;
}

function assignRosterBoard(person, board) {
  if (Object.hasOwn(DEPARTMENT_NAMES, board)) {
    // Work reporting still uses the shared group code. The roster uses the recorded department.
    person.board = "hrTech";
    person.department = DEPARTMENT_NAMES[board];
  } else {
    person.board = board;
  }
}
export const SHOP_KINDS = ["店铺", "店群"];
export const INITIAL_PASSWORD = "ChangeMe123!";

function withLogin(person) {
  if (person.accountPending === true) return { ...person, username: "", password: "" };
  const name = String(person.name || "").trim();
  const username = String(person.username || name).trim() || name;
  const password = String(person.password || INITIAL_PASSWORD).trim() || INITIAL_PASSWORD;
  return { ...person, username, password };
}

const STATUSES = new Set(["在职", "离职"]);

const PEOPLE_SEED = [
  { id: 1, name: "沈子晗", role: "经理", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ001", department: "沈子晗运营中心", managerId: null },
  { id: 2, name: "韩梦凯", role: "经理", center: "韩梦凯运营中心", status: "在职", demo: true, employeeNo: "HK001", department: "韩梦凯运营中心", managerId: null },
  { id: 3, name: "管理员", role: "经理", center: "人员管理", status: "在职", demo: true, employeeNo: "XM001", department: "人员管理", managerId: null },
  { id: 4, name: "张文静", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ002", department: "沈子晗运营中心", managerId: 1 },
  { id: 5, name: "陈明婧", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ003", department: "沈子晗运营中心", managerId: 1 },
  { id: 6, name: "郭桂良", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ004", department: "沈子晗运营中心", managerId: 1 },
  { id: 7, name: "王博", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ005", department: "沈子晗运营中心", managerId: 1 },
  { id: 8, name: "杨润泽", role: "主管", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ006", department: "沈子晗运营中心", managerId: 1 },
  { id: 9, name: "崔安琪", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ007", department: "沈子晗运营中心", managerId: 8 },
  { id: 10, name: "郭哲宁", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ008", department: "沈子晗运营中心", managerId: 8 },
  { id: 11, name: "高丽男", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ009", department: "沈子晗运营中心", managerId: 1 },
  { id: 12, name: "栗静萱", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ010", department: "沈子晗运营中心", managerId: 1 },
  { id: 13, name: "杨禄", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ011", department: "沈子晗运营中心", managerId: 1 },
  { id: 14, name: "张鹏", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ012", department: "沈子晗运营中心", managerId: 1 },
  { id: 15, name: "王梓萱", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ013", department: "沈子晗运营中心", managerId: 1 },
  { id: 16, name: "秦怡硕", role: "运营", center: "沈子晗运营中心", status: "在职", demo: true, employeeNo: "SZ014", department: "沈子晗运营中心", managerId: 1 }
];

const SHOP_SEED = [
  { id: 1, name: "RASW家居旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 2, name: "RASW生活电器旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 3, name: "RASW健康电器旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 4, name: "飒望居家旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 5, name: "SAWAAG居家布艺旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 6, name: "RASW居家旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "杨润泽包", demo: true },
  { id: 7, name: "飒望家居日用旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "杨润泽包", demo: true },
  { id: 8, name: "飒望旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "杨润泽包", demo: true },
  { id: 9, name: "RASW潮流生活旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "杨润泽包", demo: true },
  { id: 10, name: "HYEGIIR健康器械旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 11, name: "DIKTT个护健康旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 12, name: "HYEGIIR医疗保健旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 13, name: "HYEGIIR养生器械旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 14, name: "MGXEK旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 15, name: "SAWAAG生活日用旗舰店", kind: "店铺", pack: "沈子晗包", bundle: "", demo: true },
  { id: 16, name: "沈子晗包", kind: "店群", pack: "沈子晗包", bundle: "", demo: true },
  { id: 17, name: "杨润泽包", kind: "店群", pack: "杨润泽包", bundle: "", demo: true }
];

const GRANT_SEED = [
  { id: 1, personId: 1, shopId: 16, role: "经理", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 2, personId: 8, shopId: 17, role: "主管", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 3, personId: 4, shopId: 1, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 4, personId: 5, shopId: 2, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 5, personId: 6, shopId: 3, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 6, personId: 7, shopId: 4, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 7, personId: 7, shopId: 5, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 8, personId: 8, shopId: 6, role: "主管", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 9, personId: 9, shopId: 7, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 10, personId: 8, shopId: 8, role: "主管", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 11, personId: 8, shopId: 9, role: "主管", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 12, personId: 10, shopId: 9, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 13, personId: 11, shopId: 10, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 14, personId: 12, shopId: 11, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 15, personId: 13, shopId: 12, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 16, personId: 14, shopId: 13, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 17, personId: 15, shopId: 14, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false },
  { id: 18, personId: 16, shopId: 15, role: "运营", startOn: "2026-01-01", endOn: "", revoked: false }
];

function clone(row) {
  return { ...row };
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

let nextPersonId = 17;
let nextShopId = 18;
let nextGrantId = 19;
let people = PEOPLE_SEED.map(clone);
let shops = SHOP_SEED.map(clone);
let grants = GRANT_SEED.map(clone);
const loginFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "data", "people-logins.json");
const rosterFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "data", "people-roster.json");
let loginOverlay = loadLoginOverlay();
applyLoginOverlay();
let rosterPersistMode = "memory";
let orgStoreSource = () => null;
export function registerOrgStoreSource(read) { orgStoreSource = read; }
function masterStores() { return orgStoreSource(); }
function assignedStore(person, row) {
  if (person.status !== "在职") return false;
  return ["director", "manager", "supervisor", "reserve", "operator", "assistant"]
    .some(key => String(row[key] || "").trim() === person.name);
}

function loadLoginOverlay() {
  try {
    const parsed = JSON.parse(fs.readFileSync(loginFile, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    /* keep empty */
  }
  return {};
}

function saveLoginOverlay() {
  try {
    fs.mkdirSync(path.dirname(loginFile), { recursive: true });
    fs.writeFileSync(loginFile, JSON.stringify(loginOverlay, null, 2) + "\n", "utf8");
  } catch {
    /* ignore missing disk */
  }
}

function rememberLogin(person) {
  if (person.accountPending === true) return;
  loginOverlay[String(person.id)] = {
    username: person.username,
    password: person.password,
    role: person.role
  };
  saveLoginOverlay();
}

function applyLoginOverlay() {
  for (const person of people) {
    if (person.accountPending === true) continue;
    const saved = loginOverlay[String(person.id)];
    if (!saved) {
      continue;
    }
    if (saved.username) {
      person.username = saved.username;
    }
    if (saved.password) {
      person.password = saved.password;
    }
    if (saved.role) {
      person.role = saved.role;
    }
  }
}

export function resetPeopleStore() {
  rosterPersistMode = "memory";
  nextPersonId = 17;
  nextShopId = 18;
  nextGrantId = 19;
  people = PEOPLE_SEED.map(clone);
  shops = SHOP_SEED.map(clone);
  grants = GRANT_SEED.map(clone);
  loginOverlay = {};
  try {
    fs.unlinkSync(loginFile);
  } catch {
    /* no overlay file */
  }
}

function runningUnderNodeTest() {
  return Boolean(process.env.NODE_TEST_CONTEXT) || process.execArgv.includes("--test") || process.argv.includes("--test");
}

function snapshotRoster() {
  return {
    people,
    shops,
    grants,
    loginOverlay,
    nextPersonId,
    nextShopId,
    nextGrantId
  };
}

function applyRosterSnapshot(data) {
  if (!data || !Array.isArray(data.people)) {
    return false;
  }
  people = data.people.map((row) => {
    const next = clone(row);
    if (next.reserve == null) {
      next.reserve = "";
    }
    const board = normalizeBoard(next.board);
    assignRosterBoard(next, board);
    return next;
  });
  shops = Array.isArray(data.shops) ? data.shops.map(clone) : shops;
  grants = Array.isArray(data.grants) ? data.grants.map(clone) : grants;
  nextPersonId = Number(data.nextPersonId) || people.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1;
  nextShopId = Number(data.nextShopId) || (shops.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1);
  nextGrantId = Number(data.nextGrantId) || (grants.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1);
  if (data.loginOverlay && typeof data.loginOverlay === "object") {
    loginOverlay = { ...data.loginOverlay };
    applyLoginOverlay();
  }
  return true;
}

function readRosterFile() {
  if (runningUnderNodeTest()) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(rosterFile, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeRosterFile(snapshot = snapshotRoster()) {
  if (runningUnderNodeTest()) {
    return false;
  }
  try {
    fs.mkdirSync(path.dirname(rosterFile), { recursive: true });
    fs.writeFileSync(rosterFile, JSON.stringify(snapshot) + "\n", "utf8");
    return true;
  } catch {
    return false;
  }
}

async function mysqlAuth() {
  try {
    const auth = await import("../profile/auth.js");
    if (typeof auth.dbMode === "function" && auth.dbMode() === "mysql" && typeof auth.query === "function") {
      return auth;
    }
  } catch {
    /* local / test has no profile auth */
  }
  return null;
}

async function readMysqlRoster() {
  const auth = await mysqlAuth();
  if (!auth) {
    return null;
  }
  const { query } = auth;
  await query(
    "CREATE TABLE IF NOT EXISTS people_roster_board (id TINYINT NOT NULL PRIMARY KEY, payload LONGTEXT NOT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)"
  );
  const [boardRows] = await query("SELECT payload FROM people_roster_board WHERE id = 1");
  const raw = boardRows && boardRows[0] ? boardRows[0].payload : "";
  if (!raw) {
    return null;
  }
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  return parsed && typeof parsed === "object" ? parsed : null;
}

async function writeMysqlRoster(snapshot) {
  const auth = await mysqlAuth();
  if (!auth) {
    return false;
  }
  const { query } = auth;
  const payload = JSON.stringify(snapshot);
  await query(
    "CREATE TABLE IF NOT EXISTS people_roster_board (id TINYINT NOT NULL PRIMARY KEY, payload LONGTEXT NOT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)"
  );
  await query(
    "INSERT INTO people_roster_board (id, payload) VALUES (1, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload)",
    [payload]
  );
  return true;
}

// The production roster retained pilot flags after these identities were
// verified against the staff directory and current store assignments.
const VERIFIED_PILOT_IDENTITIES = new Map([
  [1, ["沈子晗", "SZ001"]],
  [2, ["韩梦凯", "HK001"]],
  [4, ["张文静", "SZ002"]],
  [5, ["陈明婧", "SZ003"]],
  [6, ["郭桂良", "SZ004"]],
  [8, ["杨润泽", "SZ006"]],
  [9, ["崔安琪", "SZ007"]],
  [11, ["高丽男", "SZ009"]],
  [12, ["栗静萱", "SZ010"]],
  [13, ["杨禄", "SZ011"]],
  [14, ["张鹏", "SZ012"]],
  [15, ["王梓萱", "SZ013"]],
  [16, ["秦怡硕", "SZ014"]]
]);

function isVerifiedPilotMember(person) {
  const identity = VERIFIED_PILOT_IDENTITIES.get(person.id);
  return person.demo === true && person.status === "在职"
    && identity?.[0] === person.name && identity[1] === person.employeeNo;
}

export async function migrateVerifiedRosterMembers(query, stores, staff) {
  const assigned = new Set((stores || [])
    .filter(store => !store.demo && store.status !== "停用")
    .flatMap(store => [store.manager, store.supervisor, store.reserve, store.operator, store.assistant]));
  const active = new Set(staff.filter(person => person.status === "在职"
    && staff.filter(record => record.name === person.name).length === 1).map(person => person.name));
  for (let attempt = 0; attempt < 3; attempt++) {
    const [rows] = await query("SELECT payload FROM people_roster_board WHERE id = 1");
    const raw = rows[0]?.payload;
    if (!raw) return 0;
    const roster = JSON.parse(raw);
    const members = Array.isArray(roster.people) ? roster.people : [];
    const accounts = members.map(person => {
      const saved = roster.loginOverlay?.[String(person.id)];
      return withLogin({
        ...person,
        username: saved?.username || person.username,
        password: saved?.password || person.password
      });
    });
    const verified = members.filter((person, index) => {
      const { username, password } = accounts[index];
      return isVerifiedPilotMember(person) && assigned.has(person.name) && active.has(person.name)
        && username === person.name && password !== INITIAL_PASSWORD
        && !accounts.some((other, i) => i !== index && (other.name === person.name || other.username === username));
    });
    if (!verified.length) return 0;

    for (const employee of verified) employee.demo = false;
    // Retry against the current snapshot if another process saved the roster.
    const [result] = await query(
      "UPDATE people_roster_board SET payload = ? WHERE id = 1 AND BINARY payload = BINARY ?",
      [JSON.stringify(roster), raw]
    );
    if (result.affectedRows === 1) return verified.length;
  }
  return 0;
}

export function peopleRosterPersistMode() {
  return rosterPersistMode;
}

export async function hydratePeopleRoster() {
  if (runningUnderNodeTest()) return { ok: true, mode: rosterPersistMode, people: people.length };
  await sync.read(async () => {
    const mysql = await mysqlAuth();
    if (mysql) {
      // A database failure must not revive stale file permissions.
      const data = await readMysqlRoster();
      if (data) return { data, mode: "mysql" };
    }
    return { data: readRosterFile(), mode: "file" };
  }, result => { if (applyRosterSnapshot(result.data)) rosterPersistMode = result.mode; });
  return { ok: true, mode: rosterPersistMode, people: people.length };
}

export async function persistPeopleRoster() {
  if (runningUnderNodeTest()) return { ok: true, mode: rosterPersistMode };
  return sync.write(snapshotRoster(), async snapshot => {
    try {
      if (await writeMysqlRoster(snapshot)) {
        rosterPersistMode = "mysql"; writeRosterFile(snapshot);
        return { ok: true, mode: rosterPersistMode };
      }
    } catch { throw Object.assign(new Error("组织中心保存失败，数据库未确认写入"), { statusCode: 503 }); }
    if (writeRosterFile(snapshot)) {
      rosterPersistMode = "file"; return { ok: true, mode: rosterPersistMode };
    }
    throw Object.assign(new Error("组织中心保存失败，无法持久化"), { statusCode: 503 });
  });
}

function findPerson(id) {
  return people.find((row) => row.id === Number(id));
}

function findShop(id) {
  return shops.find((row) => row.id === Number(id));
}

function managerNameOf(person) {
  if (!person.managerId) {
    return "";
  }
  const manager = findPerson(person.managerId);
  return manager ? manager.name : "";
}

function mapLineRole(role) {
  const raw = String(role || "").trim();
  if (raw === "店长") {
    return "运营";
  }
  if (raw === "主管/储备") {
    return "主管";
  }
  return raw;
}

function centerOfManager(name) {
  const raw = String(name || "");
  if (raw.includes("韩梦凯")) {
    return "韩梦凯运营中心";
  }
  if (raw.includes("沈子晗")) {
    return "沈子晗运营中心";
  }
  return "";
}

function roleOfStoredName(name) {
  const who = String(name || "").trim();
  if (!who) {
    return "";
  }
  const hit = people.find((row) => row.name === who);
  return mapLineRole(hit && hit.role);
}

function splitLeadFields(supervisor, reserve) {
  let nextSupervisor = String(supervisor || "").trim();
  let nextReserve = String(reserve || "").trim();
  if (!nextReserve && nextSupervisor && (nextSupervisor === "储备" || roleOfStoredName(nextSupervisor) === "储备")) {
    nextReserve = nextSupervisor;
    nextSupervisor = "";
  }
  if (nextSupervisor === "主管/储备") {
    nextSupervisor = "主管";
  }
  return { supervisor: nextSupervisor, reserve: nextReserve };
}

export function orgLineOf(person = {}) {
  const role = mapLineRole(person.role);
  const self = String(person.name || "").trim();
  const line = {
    director: self === "罗成" || role === "总监" ? self : "罗成",
    manager: role === "经理" ? self : "",
    supervisor: role === "主管" ? self : "",
    reserve: role === "储备" ? self : "",
    operator: role === "运营" ? self : "",
    assistant: role === "助理" ? self : ""
  };
  let current = person.managerId ? findPerson(person.managerId) : null;
  const seen = new Set();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    const parentRole = mapLineRole(current.role);
    if (parentRole === "总监" && line.director === "罗成") {
      line.director = current.name;
    } else if (parentRole === "经理" && !line.manager) {
      line.manager = current.name;
    } else if (parentRole === "主管" && !line.supervisor) {
      line.supervisor = current.name;
    } else if (parentRole === "储备" && !line.reserve) {
      line.reserve = current.name;
    } else if (parentRole === "运营" && !line.operator && role === "助理") {
      line.operator = current.name;
    }
    current = current.managerId ? findPerson(current.managerId) : null;
  }
  if (!line.manager) {
    line.manager = centerOfManager(person.center || person.department)
      ? (String(person.center || person.department).includes("韩梦凯") ? "韩梦凯" : "沈子晗")
      : role === "总监"
        ? ""
        : line.manager;
  }
  const stored = splitLeadFields(
    pickStoredLine(person, ["supervisor"], line.supervisor),
    pickStoredLine(person, ["reserve"], line.reserve)
  );
  return {
    director: pickStoredLine(person, ["director"], line.director),
    manager: pickStoredLine(person, ["lineManager", "manager"], line.manager),
    supervisor: stored.supervisor,
    reserve: stored.reserve,
    operator: pickStoredLine(person, ["operator"], line.operator),
    assistant: pickStoredLine(person, ["assistant"], line.assistant)
  };
}

function pickStoredLine(person, keys, derived) {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(person, key) && person[key] != null) {
      return String(person[key]);
    }
  }
  return derived;
}

function stampOrgLine(person, line, options = {}) {
  for (const key of ["director", "lineManager", "supervisor", "reserve", "operator", "assistant"]) {
    const value = line[key];
    if (options.skipEmpty && !String(value || "").trim()) {
      continue;
    }
    person[key] = value;
  }
}

function applyLinePatch(found, input) {
  input = { ...input };
  const fields = { 总监: "director", 经理: "lineManager", 主管: "supervisor", 储备: "reserve", 运营: "operator", 助理: "assistant" };
  const explicitRole = mapLineRole(input.role) || Object.keys(fields).find(role =>
    [fields[role], role].some(key => Object.hasOwn(input, key) && String(input[key]).trim() === found.name));
  if (explicitRole && fields[explicitRole]) {
    for (const field of Object.values(fields)) {
      if (field !== fields[explicitRole] && found[field] === found.name && !Object.hasOwn(input, field)) input[field] = "";
    }
    input[fields[explicitRole]] = found.name;
    found.role = explicitRole;
  }
  const managerChanged = ["lineManager", "manager", "经理"].some(key => Object.hasOwn(input, key));
  if (managerChanged) {
    const manager = input.lineManager ?? input.manager ?? input.经理;
    const nextCenter = centerOfManager(manager) || "其他";
    if (!Object.hasOwn(input, "center")) {
      if (found.department === found.center) found.department = nextCenter;
      found.center = nextCenter;
    }
  }
  const aliases = [
    "director",
    "lineManager",
    "supervisor",
    "reserve",
    "operator",
    "assistant",
    "manager",
    "总监",
    "经理",
    "主管",
    "储备",
    "运营",
    "助理",
    "主管/储备"
  ];
  if (!aliases.some((key) => Object.prototype.hasOwnProperty.call(input, key))) {
    return;
  }
  const current = orgLineOf(found);
  const applied = applyOrgLine({
    name: found.name,
    role: found.role,
    center: found.center,
    department: found.department,
    director: current.director,
    lineManager: current.manager,
    supervisor: current.supervisor,
    reserve: current.reserve,
    operator: current.operator,
    assistant: current.assistant,
    ...input,
    name: found.name
  });
  if (applied.role) {
    found.role = applied.role;
  }
  if (applied.center) {
    found.center = applied.center;
  }
  if (applied.department) {
    found.department = applied.department;
  }
  found.managerId = applied.managerId;
  stampOrgLine(found, applied);
  const forced = [
    ["director", ["director", "总监"]],
    ["lineManager", ["lineManager", "经理"]],
    ["supervisor", ["supervisor", "主管"]],
    ["reserve", ["reserve", "储备"]],
    ["operator", ["operator", "运营"]],
    ["assistant", ["assistant", "助理"]]
  ];
  for (const [field, keys] of forced) {
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(input, key)) {
        found[field] = String(input[key] == null ? "" : input[key]).trim();
        break;
      }
    }
  }
}

function inferRoleFromLine(name, line, fallback) {
  if (line.assistant === name) {
    return "助理";
  }
  if (line.operator === name) {
    return "运营";
  }
  if (line.reserve === name) {
    return "储备";
  }
  if (line.supervisor === name) {
    return "主管";
  }
  if (line.manager === name) {
    return "经理";
  }
  if (line.director === name) {
    return "总监";
  }
  return fallback || "";
}

export function orgRoleOf(person, line = orgLineOf(person)) {
  const name = String(person.name || "").trim();
  return name ? inferRoleFromLine(name, line, person.role) : person.role || "";
}

function resolveManagerIdByName(managerName) {
  const name = String(managerName || "").trim();
  if (!name || name.includes("罗成")) {
    return null;
  }
  const exact = people.find((row) => row.name === name);
  if (exact) {
    return exact.id;
  }
  const loose = people.find((row) => name.includes(row.name) || row.name.includes(name));
  return loose ? loose.id : null;
}

export function applyOrgLine(input = {}) {
  const name = String(input.name || input.姓名 || "").trim();
  const director = String(input.director || input.总监 || "").trim() || "罗成";
  const lineManager = String(input.lineManager || input.manager || input.经理 || "").trim();
  const leads = splitLeadFields(
    String(input.supervisor || input.主管 || input["主管/储备"] || "").trim(),
    String(input.reserve || input.储备 || "").trim()
  );
  const supervisor = leads.supervisor;
  const reserve = leads.reserve;
  const operator = String(input.operator || input.运营 || "").trim();
  const assistant = String(input.assistant || input.助理 || "").trim();
  let role = mapLineRole(input.role || input.岗位);
  if (!role) {
    role = inferRoleFromLine(name, {
      director,
      manager: lineManager,
      supervisor,
      reserve,
      operator,
      assistant
    });
  }
  const center =
    String(input.center || input.所属中心 || "").trim() ||
    centerOfManager(lineManager) ||
    centerOfManager(supervisor) ||
    centerOfManager(reserve) ||
    "其他";
  const department = String(input.department || input.部门 || "").trim() || center;
  const managerName =
    String(input.managerName || input.上级 || "").trim() ||
    [supervisor, reserve, lineManager, director].find((item) => item && item !== name && !String(item).includes("罗成")) ||
    "";
  let managerId = input.managerId;
  if (managerId === "" || managerId == null) {
    managerId = resolveManagerIdByName(managerName);
  } else {
    managerId = Number(managerId);
  }
  return {
    name,
    role,
    center,
    department,
    managerId,
    director,
    lineManager,
    supervisor,
    reserve,
    operator,
    assistant
  };
}

function grantActive(grant, person) {
  if (grant.revoked) {
    return false;
  }
  if (person && person.status === "离职") {
    return false;
  }
  if (grant.endOn && grant.endOn < today()) {
    return false;
  }
  return true;
}

function expandShopNames(shop) {
  if (!shop) {
    return [];
  }
  if (shop.kind !== "店群") {
    return [shop.name];
  }
  return shops
    .filter((row) => row.kind === "店铺" && (row.pack === shop.name || row.bundle === shop.name))
    .map((row) => row.name);
}

function visibleShopsOf(person) {
  const current = masterStores();
  if (current !== null && !person.demo) return [...new Set(current.filter(row => assignedStore(person, row)).map(row => row.storeName).filter(Boolean))];
  const names = [];
  for (const grant of grants) {
    if (grant.personId !== person.id || !grantActive(grant, person)) {
      continue;
    }
    for (const name of expandShopNames(findShop(grant.shopId))) {
      if (!names.includes(name)) {
        names.push(name);
      }
    }
  }
  return names;
}

function presentPerson(person) {
  const row = withLogin(person);
  const line = orgLineOf(person);
  return {
    ...clone(row),
    board: normalizeBoard(person.board),
    rosterBoard: boardOf(person),
    managerName: managerNameOf(person),
    director: line.director,
    lineManager: line.manager,
    supervisor: line.supervisor,
    reserve: line.reserve || "",
    operator: line.operator,
    assistant: line.assistant,
    visibleShops: visibleShopsOf(person)
  };
}

function presentGrant(grant) {
  const person = findPerson(grant.personId);
  const shop = findShop(grant.shopId);
  return {
    ...clone(grant),
    personName: person ? person.name : "",
    shopName: shop ? shop.name : "",
    active: grantActive(grant, person)
  };
}

export function listPeople() {
  return people.map(presentPerson);
}

export function listShops() {
  const current = masterStores();
  if (current !== null) return current.map(row => ({ id: row.id, name: row.storeName, kind: "店铺", pack: "", bundle: "", demo: false }));
  return shops.map(clone);
}

export function listGrants() {
  const current = masterStores();
  if (current !== null) return people.filter(person => !person.demo).flatMap(person => current.filter(row => assignedStore(person, row)).map(row => ({
    id: `org-${person.id}-${row.id}`, personId: person.id, shopId: row.id, personName: person.name,
    shopName: row.storeName, role: person.role, startOn: "", endOn: "", revoked: false, active: true
  })));
  return grants.map(presentGrant);
}

export function reconcilePeople() {
  const employedNoGrant = listPeople()
    .filter((person) => person.status === "在职" && person.visibleShops.length === 0)
    .map((person) => ({ id: person.id, name: person.name }));
  const grantOnLeft = listGrants()
    .filter((grant) => {
      const person = findPerson(grant.personId);
      return person && person.status === "离职" && !grant.revoked;
    })
    .map((grant) => ({
      personName: grant.personName,
      shopName: grant.shopName
    }));
  return { employedNoGrant, grantOnLeft };
}

function applyCreatePerson(input, { deferAccount = false } = {}) {
  const line = applyOrgLine(input || {});
  const name = line.name;
  const role = line.role || "运营";
  let center = line.center;
  if (!CENTERS.includes(center)) {
    center = centerOfManager(line.lineManager) || centerOfManager(line.supervisor) || "其他";
  }
  const statusRaw = typeof input.status === "string" ? input.status.trim() : typeof input.状态 === "string" ? input.状态.trim() : "在职";
  const status = STATUSES.has(statusRaw) ? statusRaw : "在职";
  const employeeNo = typeof input.employeeNo === "string" ? input.employeeNo.trim() : "";
  const department = line.department || center;
  let managerId = line.managerId;
  if (managerId != null && !findPerson(managerId)) {
    managerId = null;
  }

  if (!name) {
    return { ok: false, statusCode: 400, error: "姓名为必填" };
  }

  const usernameRaw = typeof input.username === "string" ? input.username.trim() : typeof input.账号 === "string" ? input.账号.trim() : "";
  const passwordRaw = typeof input.password === "string" ? input.password.trim() : typeof input.登录密码 === "string" ? input.登录密码.trim() : "";
  const person = {
    id: nextPersonId++,
    name,
    role,
    center,
    status,
    demo: false,
    employeeNo,
    department,
    managerId,
    ...(deferAccount ? { accountPending: true } : {
      username: usernameRaw || name,
      password: passwordRaw || INITIAL_PASSWORD
    })
  };
  assignRosterBoard(person, boardFromInput(input));
  stampOrgLine(person, line, { skipEmpty: true });
  people.push(person);
  rememberLogin(person);
  return { ok: true, person: presentPerson(person) };
}

export async function createPerson(input, options) {
  const result = applyCreatePerson(input, options);
  if (result.ok) {
    await persistPeopleRoster();
  }
  return result;
}

export const PEOPLE_IMPORT_HEADERS = ["姓名", "总监", "经理", "主管", "储备", "运营", "助理", "状态", "账号", "登录密码"];

export async function importPeople(rows, board) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) {
    return { ok: false, statusCode: 400, error: "请按模板导入至少一行" };
  }
  const importBoard = normalizeBoard(board);
  let created = 0;
  let updated = 0;
  const failed = [];
  list.forEach((raw, index) => {
    const line = index + 2;
    const item = raw && typeof raw === "object" ? raw : {};
    const org = applyOrgLine(item);
    const name = org.name;
    const department = org.department;
    const role = org.role || "运营";
    const center = org.center;
    const status = String(item.状态 || item.status || "").trim();
    const username = String(item.账号 || item.username || "").trim();
    const password = String(item.登录密码 || item.password || "").trim();
    let boardId = boardFromInput(item, importBoard);
    if (!name) {
      failed.push({ line, error: "姓名为必填" });
      return;
    }
    let managerId = org.managerId;
    if (managerId != null && !findPerson(managerId)) {
      managerId = null;
    }
    const sameName = people.filter((row) => String(row.name || "").trim() === name);
    let found = sameName.find((row) => boardOf(row) === boardId);
    if (!found && boardId === "hrTech") {
      const matches = sameName.filter((row) => normalizeBoard(row.board) === "hrTech");
      if (matches.length > 1) {
        failed.push({ line, error: "人事部和技术部有同名人员，请选择具体部门后导入" });
        return;
      }
      if (matches.length === 1) {
        found = matches[0];
        boardId = boardOf(found);
      }
    }
    if (status && status !== (found?.status || "在职")) {
      failed.push({ line, error: "请在智能人事办理入职或离职" });
      return;
    }
    if (found) {
      const result = applyPatchPerson(found.id, {
        status,
        username: username || found.username || found.name,
        ...(password ? { password } : {})
      });
      if (!result.ok) {
        failed.push({ line, error: result.error });
        return;
      }
      found.name = name;
      found.role = role;
      found.center = center;
      found.department = department || found.department || center;
      found.managerId = managerId;
      assignRosterBoard(found, boardId);
      found.orgRevision = Number(found.orgRevision || 0) + 1;
      stampOrgLine(found, org, { skipEmpty: true });
      rememberLogin(withLogin(found));
      updated += 1;
      return;
    }
    const createdRow = applyCreatePerson({
      name,
      role,
      center,
      status,
      department,
      managerId,
      username,
      password,
      board: boardId,
      director: org.director,
      lineManager: org.lineManager,
      supervisor: org.supervisor,
      reserve: org.reserve,
      operator: org.operator,
      assistant: org.assistant
    });
    if (!createdRow.ok) {
      failed.push({ line, error: createdRow.error });
      return;
    }
    created += 1;
  });
  await persistPeopleRoster();
  return { ok: true, created, updated, failed, persist: rosterPersistMode };
}

function applyPatchPerson(id, input) {
  const found = findPerson(id);
  if (!found) {
    return { ok: false, statusCode: 404, error: "人员不存在" };
  }
  if (found.accountPending === true && (Object.hasOwn(input, "username") || Object.hasOwn(input, "password"))) {
    return { ok: false, statusCode: 409, error: "请使用开通账号填写新人的账号和初始密码" };
  }
  if (typeof input.status === "string" && input.status.trim()) {
    const status = input.status.trim();
    if (!STATUSES.has(status)) {
      return { ok: false, statusCode: 400, error: "状态仅支持在职或离职" };
    }
    found.status = status;
    if (status === "离职") {
      const endOn = today();
      for (const grant of grants) {
        if (grant.personId === found.id && !grant.endOn) {
          grant.endOn = endOn;
        }
      }
    }
  }
  if (Object.prototype.hasOwnProperty.call(input, "username")) {
    const username = typeof input.username === "string" ? input.username.trim() : "";
    if (!username) {
      return { ok: false, statusCode: 400, error: "账号不能为空" };
    }
    const taken = people.some(
      (row) => row.id !== found.id && String(row.username || row.name).trim() === username
    );
    if (taken) {
      return { ok: false, statusCode: 400, error: "账号已被占用" };
    }
    found.username = username;
  }
  if (Object.prototype.hasOwnProperty.call(input, "password")) {
    const password = typeof input.password === "string" ? input.password.trim() : "";
    if (!password) {
      return { ok: false, statusCode: 400, error: "密码不能为空" };
    }
    if (password.length < 6 || password.length > 128) {
      return { ok: false, statusCode: 400, error: "密码为 6–128 位" };
    }
    found.password = password;
  }
  if (Object.prototype.hasOwnProperty.call(input, "name") || Object.prototype.hasOwnProperty.call(input, "姓名")) {
    const name = String(input.name || input.姓名 || "").trim();
    if (!name) {
      return { ok: false, statusCode: 400, error: "姓名不能为空" };
    }
    const taken = people.some((row) => row.id !== found.id && row.name === name);
    if (taken) {
      return { ok: false, statusCode: 400, error: "姓名已被占用" };
    }
    found.name = name;
  }
  if (typeof input.role === "string" && input.role.trim()) {
    found.role = input.role.trim();
  }
  applyLinePatch(found, input);
  if (["role", "director", "lineManager", "manager", "supervisor", "reserve", "operator", "assistant", "board", "department", "center", "总监", "经理", "主管", "储备", "运营", "助理"].some(key => Object.hasOwn(input, key))) found.orgRevision = Number(found.orgRevision || 0) + 1;
  for (const key of ["department", "center"]) {
    if (Object.hasOwn(input, key)) found[key] = String(input[key] ?? "").trim();
  }
  if (Object.hasOwn(input, "board")) assignRosterBoard(found, normalizeBoard(input.board));
  rememberLogin(withLogin(found));
  if (
    Object.prototype.hasOwnProperty.call(input, "username") ||
    Object.prototype.hasOwnProperty.call(input, "password") ||
    Object.prototype.hasOwnProperty.call(input, "role")
  ) {
    rememberLogin(withLogin(found));
  }
  return { ok: true, person: presentPerson(found) };
}

export async function patchPerson(id, input) {
  if (Object.hasOwn(input, "name") || Object.hasOwn(input, "姓名")) {
    const previous = findPerson(id);
    if (previous) {
      const { preservePersonAcl } = await import("./site-acl.js");
      await preservePersonAcl(previous);
    }
  }
  const result = applyPatchPerson(id, input);
  if (result.ok) {
    await persistPeopleRoster();
  }
  return result;
}

export async function openPersonAccount(id, input = {}) {
  const person = findPerson(id);
  if (!person) return { ok: false, statusCode: 404, error: "人员不存在" };
  if (person.accountPending !== true || person.status !== "在职") {
    return { ok: false, statusCode: 409, error: "只有在职且待开账号的成员可以开通" };
  }
  const username = typeof input.username === "string" ? input.username.trim() : "";
  const password = typeof input.password === "string" ? input.password.trim() : "";
  if (!username || username.length > 40) return { ok: false, statusCode: 400, error: "请输入 1–40 个字符的账号" };
  if (password.length < 6 || password.length > 128) return { ok: false, statusCode: 400, error: "初始密码为 6–128 位" };
  const loginName = username.toLowerCase();
  if (["罗成", "管理员", "luocheng"].includes(loginName) || people.some((row) => row.id !== person.id &&
    String(row.username || row.name).trim().toLowerCase() === loginName)) {
    return { ok: false, statusCode: 400, error: "账号已被占用" };
  }
  const previous = { ...person };
  Object.assign(person, { username, password, accountPending: false });
  rememberLogin(person);
  try {
    await persistPeopleRoster();
  } catch (error) {
    Object.assign(person, previous);
    delete person.username;
    delete person.password;
    delete loginOverlay[String(person.id)];
    saveLoginOverlay();
    throw error;
  }
  return { ok: true, person: presentPerson(person) };
}

export async function patchPeoplePasswords(ids, password) {
  const next = typeof password === "string" ? password.trim() : "";
  if (!next) {
    return { ok: false, statusCode: 400, error: "密码不能为空" };
  }
  if (next.length < 6 || next.length > 128) {
    return { ok: false, statusCode: 400, error: "密码为 6–128 位" };
  }
  const list = Array.isArray(ids) ? ids : [];
  if (!list.length) {
    return { ok: false, statusCode: 400, error: "请先勾选人员" };
  }
  const updated = [];
  for (const id of list) {
    const found = findPerson(id);
    if (!found || found.accountPending === true) {
      continue;
    }
    found.password = next;
    rememberLogin(withLogin(found));
    updated.push(presentPerson(found));
  }
  if (!updated.length) {
    return { ok: false, statusCode: 404, error: "人员不存在" };
  }
  await persistPeopleRoster();
  return { ok: true, updated: updated.length, people: updated };
}

const PROTECTED_NAMES = new Set(["管理员"]);

async function persistRemovedPeople(ids) {
  try {
    const auth = await import("../profile/auth.js");
    if (typeof auth.dbMode !== "function" || auth.dbMode() !== "mysql" || typeof auth.query !== "function") {
      return;
    }
    const { query } = auth;
    for (const id of ids) {
      await query("DELETE FROM people_grants WHERE person_id = ?", [id]);
      await query("UPDATE people SET manager_id = NULL WHERE manager_id = ?", [id]);
      await query("DELETE FROM people WHERE id = ?", [id]);
    }
  } catch {
    /* keep memory delete even if disk write is missing */
  }
}

export async function removePeople(ids) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))];
  if (!list.length) {
    return { ok: false, statusCode: 400, error: "请先勾选人员" };
  }
  const removed = [];
  const skipped = [];
  for (const id of list) {
    const found = findPerson(id);
    if (!found) {
      continue;
    }
    if (PROTECTED_NAMES.has(found.name)) {
      skipped.push(found.name);
      continue;
    }
    people = people.filter((row) => row.id !== found.id);
    grants = grants.filter((grant) => grant.personId !== found.id);
    delete loginOverlay[String(found.id)];
    removed.push({ id: found.id, name: found.name });
  }
  if (!removed.length) {
    return { ok: false, statusCode: skipped.length ? 400 : 404, error: skipped.length ? "管理员不能删" : "人员不存在" };
  }
  const removedIds = new Set(removed.map((row) => row.id));
  const remainingNames = new Set(people.map((row) => row.name));
  const removedNames = new Set(removed.map((row) => row.name).filter((name) => !remainingNames.has(name)));
  for (const row of people) {
    if (removedIds.has(Number(row.managerId))) row.managerId = null;
    for (const field of ["director", "lineManager", "manager", "supervisor", "reserve", "operator", "assistant"]) {
      if (removedNames.has(String(row[field] || "").trim())) row[field] = "";
    }
  }
  // Queue the roster snapshot before legacy SQL can yield to a concurrent roster read.
  await persistPeopleRoster();
  saveLoginOverlay();
  await persistRemovedPeople(removedIds);
  return { ok: true, removed: removed.length, people: removed, skipped };
}

export async function createShop(input) {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const kind = typeof input.kind === "string" ? input.kind.trim() : "店铺";
  const pack = typeof input.pack === "string" ? input.pack.trim() : "";
  const bundle = typeof input.bundle === "string" ? input.bundle.trim() : "";
  if (!name) {
    return { ok: false, statusCode: 400, error: "店铺名称为必填" };
  }
  if (!SHOP_KINDS.includes(kind)) {
    return { ok: false, statusCode: 400, error: "类型仅支持店铺或店群" };
  }
  const shop = { id: nextShopId++, name, kind, pack, bundle, demo: false };
  shops.push(shop);
  await persistPeopleRoster();
  return { ok: true, shop: clone(shop) };
}

export async function createGrant(input) {
  const person = findPerson(input.personId);
  const shop = findShop(input.shopId);
  const role = typeof input.role === "string" ? input.role.trim() : "运营";
  if (!person || !shop) {
    return { ok: false, statusCode: 400, error: "人员和店铺均为必填" };
  }
  const grant = {
    id: nextGrantId++,
    personId: person.id,
    shopId: shop.id,
    role: role || "运营",
    startOn: typeof input.startOn === "string" ? input.startOn : "",
    endOn: typeof input.endOn === "string" ? input.endOn : "",
    revoked: false
  };
  grants.push(grant);
  await persistPeopleRoster();
  return { ok: true, grant: presentGrant(grant) };
}

function personFromMysqlRow(row) {
  return {
    id: Number(row.id),
    name: row.name,
    role: row.role,
    center: row.center,
    status: row.status,
    demo: Boolean(row.demo),
    employeeNo: row.employee_no || "",
    department: row.department || "",
    managerId: row.manager_id == null ? null : Number(row.manager_id),
    username: row.username || row.name,
    password: row.password || INITIAL_PASSWORD,
    board: "ops"
  };
}

function shopFromMysqlRow(row) {
  return {
    id: Number(row.id),
    name: row.name,
    kind: row.kind,
    pack: row.pack || "",
    bundle: row.bundle || "",
    demo: Boolean(row.demo)
  };
}

function grantFromMysqlRow(row) {
  return {
    id: Number(row.id),
    personId: Number(row.person_id),
    shopId: Number(row.shop_id),
    role: row.role,
    startOn: row.start_on || "",
    endOn: row.end_on || "",
    revoked: Boolean(row.revoked)
  };
}

/**
 * notes-store.js 启动时会 import 这个名字。缺导出则闸门试载失败并回滚。
 * 本仓库没有 profile/auth 时保持内存花名册；线上有 MySQL 时灌入 people / people_shops / people_grants。
 */
export async function hydrateFromMysql() {
  try {
    const auth = await import("../profile/auth.js");
    if (typeof auth.dbMode !== "function" || auth.dbMode() !== "mysql" || typeof auth.query !== "function") {
      loginOverlay = { ...loadLoginOverlay(), ...loginOverlay };
      applyLoginOverlay();
      await hydratePeopleRoster();
      const { hydrateOrgStores } = await import("./org-board.js");
      await hydrateOrgStores();
      const { hydrateSiteAcl } = await import("./site-acl.js");
      await hydrateSiteAcl();
      return { ok: true, mode: "memory" };
    }
    const roster = await hydratePeopleRoster();
    if (roster.mode === "mysql" || roster.mode === "file") {
      const { hydrateOrgStores } = await import("./org-board.js");
      const org = await hydrateOrgStores();
      if (roster.mode === "mysql" && org.mode === "mysql" && people.some(isVerifiedPilotMember)) {
        const { listStaff } = await import("../hr/store.js");
        if (await migrateVerifiedRosterMembers(auth.query, masterStores(), await listStaff())) {
          await hydratePeopleRoster();
          writeRosterFile();
        }
      }
      const { hydrateSiteAcl } = await import("./site-acl.js");
      await hydrateSiteAcl();
      return { ok: true, mode: roster.mode, people: people.length, shops: shops.length, grants: grants.length, stores: org.stores };
    }
    const { query } = auth;
    const [personRows] = await query(
      // 组织中心不接钉钉：people 只读这些列，禁止加钉钉字段，禁止同步通讯录。
      "SELECT id, name, role, center, status, demo, employee_no, department, manager_id FROM people ORDER BY id ASC"
    );
    const [shopRows] = await query("SELECT id, name, kind, pack, bundle, demo FROM people_shops ORDER BY id ASC");
    const [grantRows] = await query(
      "SELECT id, person_id, shop_id, role, start_on, end_on, revoked FROM people_grants ORDER BY id ASC"
    );
    if (personRows && personRows.length) {
      people = personRows.map(personFromMysqlRow);
      nextPersonId = people.reduce((max, row) => Math.max(max, row.id), 0) + 1;
    }
    if (shopRows && shopRows.length) {
      shops = shopRows.map(shopFromMysqlRow);
      nextShopId = shops.reduce((max, row) => Math.max(max, row.id), 0) + 1;
    }
    if (grantRows && grantRows.length) {
      grants = grantRows.map(grantFromMysqlRow);
      nextGrantId = grants.reduce((max, row) => Math.max(max, row.id), 0) + 1;
    }
    loginOverlay = { ...loadLoginOverlay(), ...loginOverlay };
    applyLoginOverlay();
    const { hydrateOrgStores } = await import("./org-board.js");
    const org = await hydrateOrgStores();
    const { hydrateSiteAcl } = await import("./site-acl.js");
    await hydrateSiteAcl();
    return { ok: true, mode: "mysql", people: people.length, shops: shops.length, grants: grants.length, stores: org.stores };
  } catch {
    loginOverlay = { ...loadLoginOverlay(), ...loginOverlay };
    applyLoginOverlay();
    try {
      const { hydrateOrgStores } = await import("./org-board.js");
      await hydrateOrgStores();
      const { hydrateSiteAcl } = await import("./site-acl.js");
      await hydrateSiteAcl();
    } catch {
      /* org board stays on memory seed */
    }
    return { ok: true, mode: "memory" };
  }
}
