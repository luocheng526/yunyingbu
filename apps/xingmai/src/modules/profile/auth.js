import { promisify } from "node:util";
import { createHash, randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { Router } from "express";
import {
  createLoginDeviceVerifier, deviceVerificationPolicy, deviceVerificationTarget, LOGIN_DEVICE_COOKIE, LoginVerificationError,
  loginDeviceToken, loginDeviceVerificationEnabled, makeLoginDeviceToken, TRUSTED_DEVICE_MS
} from "./login-device-verification.js";
import {
  createLoginDeviceRulesStore, editableLoginDeviceRules, loginDeviceRuleUpdate, LOGIN_DEVICE_RULES_SCHEMA
} from "./login-device-rules.js";
import { locationChanged, loginLocation, mostPreciseLocation, warmLoginLocations } from "./login-location.js";

let mysqlLib = null;

async function loadMysql() {
  if (!mysqlLib) {
    mysqlLib = await import("mysql2/promise");
  }
  return mysqlLib.default || mysqlLib;
}

// xm-mysql 0.1.50  连接池放进已有 auth.js。线上不能新建目录，只能改已有文件。
// xm-session-persist 0.1.52  登录态写入 xm_sessions，重启后 Cookie 仍有效。

let pool = null;
let mode = "memory";

export function dbMode() {
  return mode;
}

export function setDbMode(next) {
  mode = next === "mysql" ? "mysql" : "memory";
}

export function mysqlConfig() {
  const socketPath = String(process.env.MYSQL_SOCKET || "").trim();
  const database = String(process.env.MYSQL_DATABASE || "xingmai").trim() || "xingmai";
  const user = String(process.env.MYSQL_USER || "root").trim() || "root";
  const password = process.env.MYSQL_PASSWORD == null ? "" : String(process.env.MYSQL_PASSWORD);
  const base = {
    user,
    password,
    charset: "utf8mb4",
    timezone: "local"
  };
  if (socketPath) {
    return { ...base, socketPath, database };
  }
  return {
    ...base,
    host: String(process.env.MYSQL_HOST || "127.0.0.1").trim() || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    database
  };
}

export function setPoolForTests(next) {
  pool = next;
  mode = next ? "mysql" : "memory";
}

export async function getPool() {
  if (!pool) {
    const mysql = await loadMysql();
    const cfg = mysqlConfig();
    pool = mysql.createPool({
      ...cfg,
      waitForConnections: true,
      connectionLimit: 10,
      connectTimeout: 2000,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      namedPlaceholders: false
    });
  }
  return pool;
}

export const SCHEMA_SQL = [
  `CREATE TABLE IF NOT EXISTS xm_users (
    username VARCHAR(64) NOT NULL PRIMARY KEY,
    display_name VARCHAR(128) NOT NULL,
    email VARCHAR(255) NOT NULL DEFAULT '',
    phone VARCHAR(64) NOT NULL DEFAULT '',
    password_hash VARCHAR(512) NOT NULL,
    updated_at DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS han_tasks (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(500) NOT NULL,
    status VARCHAR(32) NOT NULL,
    owner VARCHAR(64) NOT NULL,
    created_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS han_brief (
    id TINYINT NOT NULL PRIMARY KEY,
    text MEDIUMTEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS shen_tasks (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(500) NOT NULL,
    status VARCHAR(32) NOT NULL,
    owner VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS shen_brief (
    id TINYINT NOT NULL PRIMARY KEY,
    text MEDIUMTEXT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS people (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    role VARCHAR(64) NOT NULL,
    center VARCHAR(128) NOT NULL,
    status VARCHAR(16) NOT NULL,
    demo TINYINT NOT NULL DEFAULT 0
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS data_cards (
    card_key VARCHAR(64) NOT NULL PRIMARY KEY,
    label VARCHAR(128) NOT NULL,
    value INT NOT NULL,
    unit VARCHAR(16) NOT NULL,
    sort_n INT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS data_events (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    event_time VARCHAR(32) NOT NULL,
    event_type VARCHAR(32) NOT NULL,
    summary VARCHAR(500) NOT NULL,
    sort_n INT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS notes (
    id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    text TEXT NOT NULL,
    created_at VARCHAR(64) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS xm_sessions (
    sid VARCHAR(128) NOT NULL PRIMARY KEY,
    username VARCHAR(64) NOT NULL,
    created_at BIGINT NOT NULL,
    expires_at BIGINT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS xm_login_trusted_devices (
    policy_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    device_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires_at BIGINT NOT NULL,
    PRIMARY KEY (policy_key, device_hash),
    KEY ix_login_trusted_device_expires (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  LOGIN_DEVICE_RULES_SCHEMA,
  `CREATE TABLE IF NOT EXISTS xm_me_avatars (
    username VARCHAR(64) NOT NULL PRIMARY KEY,
    mime VARCHAR(64) NOT NULL,
    body LONGBLOB NOT NULL,
    updated_at BIGINT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS xm_me_devices (
    sid VARCHAR(128) NOT NULL PRIMARY KEY,
    username VARCHAR(64) NOT NULL,
    ua VARCHAR(512) NOT NULL DEFAULT '',
    ip VARCHAR(64) NOT NULL DEFAULT '',
    device VARCHAR(128) NOT NULL DEFAULT '',
    city VARCHAR(64) NOT NULL DEFAULT '',
    created_at BIGINT NOT NULL,
    expires_at BIGINT NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS xm_me_browser_sessions (
    sid VARCHAR(128) NOT NULL PRIMARY KEY,
    browser_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires_at BIGINT NOT NULL,
    KEY ix_browser_session_expires (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS xm_me_notices (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    username VARCHAR(64) NOT NULL,
    kind VARCHAR(32) NOT NULL,
    title VARCHAR(128) NOT NULL,
    detail VARCHAR(500) NOT NULL DEFAULT '',
    created_at BIGINT NOT NULL,
    read_flag TINYINT NOT NULL DEFAULT 0
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS xm_me_login_location (
    username VARCHAR(64) NOT NULL PRIMARY KEY,
    location_json VARCHAR(512) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS release_tickets (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    version VARCHAR(128) NOT NULL,
    applicant VARCHAR(128) NOT NULL DEFAULT '',
    source VARCHAR(128) NOT NULL DEFAULT '',
    module VARCHAR(128) NOT NULL DEFAULT '',
    summary TEXT NOT NULL,
    files MEDIUMTEXT NOT NULL,
    acceptance TEXT NOT NULL,
    restart TINYINT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL,
    priority INT NOT NULL DEFAULT 0,
    demo TINYINT NOT NULL DEFAULT 0,
    submitted_at DATETIME NOT NULL,
    reviewer VARCHAR(128) NULL,
    reviewed_at DATETIME NULL,
    reject_reason TEXT NULL,
    publish_started_at DATETIME NULL,
    publish_finished_at DATETIME NULL,
    log MEDIUMTEXT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

const SESSION_MS_DEFAULT = 7 * 24 * 60 * 60 * 1000;
const SESSION_MS_REMEMBER = 30 * 24 * 60 * 60 * 1000;

export async function ensureDatabase() {
  const mysql = await loadMysql();
  const cfg = mysqlConfig();
  const { database, ...admin } = cfg;
  const conn = await mysql.createConnection(admin);
  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database.replace(/`/g, "")}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await conn.end();
  }
  warmLoginLocations();
}

export async function ensureSchema(target) {
  const db = target || (await getPool());
  for (const sql of SCHEMA_SQL) {
    await db.query(sql);
  }
}

export async function query(sql, params = []) {
  const db = await getPool();
  return db.query(sql, params);
}

// xm-async-scrypt 0.1.43  启动仍同步播种；登录/改密走异步，避免堵住事件循环。
const scryptAsync = promisify(scrypt);

export const COOKIE_NAME = "mk_sid";
const BROWSER_COOKIE = "mk_browser_id";
const BROWSER_COOKIE_MS = 180 * 24 * 60 * 60 * 1000;
export const DEMO_USERNAME = "罗成";
export const DEMO_INITIAL_PASSWORD = "ChangeMe123!";

const KEYLEN = 64;
const users = new Map();
const sessions = new Map();

function hashPasswordSync(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEYLEN);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEYLEN);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

async function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") {
    return false;
  }
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  try {
    const salt = Buffer.from(parts[1], "hex");
    const expected = Buffer.from(parts[2], "hex");
    if (!salt.length || !expected.length) {
      return false;
    }
    const actual = await scryptAsync(password, salt, expected.length);
    if (actual.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function seed() {
  users.set(DEMO_USERNAME, {
    username: DEMO_USERNAME,
    displayName: "罗成",
    email: "luocheng@demo.local",
    phone: "",
    passwordHash: hashPasswordSync(DEMO_INITIAL_PASSWORD)
  });
}

function resolveUser(username) {
  const trimmed = username.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed === DEMO_USERNAME || trimmed.toLowerCase() === "luocheng") {
    return users.get(DEMO_USERNAME) ?? null;
  }
  return users.get(trimmed) ?? null;
}

// Organization credentials are authoritative for real roster members. Read the
// persisted roster on every login so resets, imports and another process's edits
// take effect without restarting or accepting an obsolete xm_users password.
async function rosterCredential(username) {
  if (username === DEMO_USERNAME || username.toLowerCase() === "luocheng") return null;
  const roster = await import("../people/store.js");
  await roster.hydratePeopleRoster();
  const people = roster.listPeople().filter((person) => !person.demo);
  const matches = people.filter((person) => String(person.username || person.name).trim() === username);
  if (matches.length > 1) return { blocked: true };
  if (matches.length === 1) return { person: matches[0], roster, people };
  const previous = resolveUser(username);
  // A renamed roster account must not fall back to its old authentication row.
  if (previous && people.some((person) => person.name === previous.displayName)) return { blocked: true };
  return null;
}

function matchesRosterPassword(password, person) {
  if (!person || person.status !== "在职" || !person.password) return false;
  const digest = (value) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(password), digest(String(person.password)));
}

async function authenticateUser(username, password) {
  const credential = await rosterCredential(username);
  const existing = resolveUser(username);
  if (!credential) {
    return existing && await verifyPassword(password, existing.passwordHash) ? { user: existing, credential } : null;
  }
  if (credential.blocked || !matchesRosterPassword(password, credential.person)) return null;
  const person = credential.person;
  const user = {
    ...(existing || {}),
    username,
    displayName: existing?.displayName || person.name,
    email: existing?.email || "",
    phone: existing?.phone || "",
    department: person.department || "",
    center: person.center || "",
    passwordHash: existing && await verifyPassword(password, existing.passwordHash)
      ? existing.passwordHash : await hashPassword(password)
  };
  return { user, credential };
}

seed();

function nowSql() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

export async function persistUser(user) {
  if (dbMode() !== "mysql" || !user) {
    return;
  }
  await query(
    `INSERT INTO xm_users (username, display_name, email, phone, password_hash, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       display_name = VALUES(display_name),
       email = VALUES(email),
       phone = VALUES(phone),
       password_hash = VALUES(password_hash),
       updated_at = VALUES(updated_at)`,
    [user.username, user.displayName, user.email, user.phone, user.passwordHash, nowSql()]
  );
}

export async function hydrateFromMysql() {
  const [rows] = await query(
    "SELECT username, display_name, email, phone, password_hash FROM xm_users"
  );
  if (rows.length) {
    users.clear();
    for (const row of rows) {
      users.set(row.username, {
        username: row.username,
        displayName: row.display_name,
        email: row.email,
        phone: row.phone,
        passwordHash: row.password_hash
      });
    }
    if (!users.has(DEMO_USERNAME)) {
      seed();
      await persistUser(users.get(DEMO_USERNAME));
    }
    try {
      await hydrateSessionsFromMysql();
    } catch (err) {
      console.error("session hydrate failed", err);
    }
    try {
      await hydrateAvatarsFromMysql();
    } catch (err) {
      console.error("avatar hydrate failed", err);
    }
    return;
  }
  for (const user of users.values()) {
    await persistUser(user);
  }
  try {
    await hydrateSessionsFromMysql();
  } catch (err) {
    console.error("session hydrate failed", err);
  }
  try {
    await hydrateAvatarsFromMysql();
  } catch (err) {
    console.error("avatar hydrate failed", err);
  }
}

async function hydrateSessionsFromMysql() {
  if (dbMode() !== "mysql") {
    return;
  }
  const now = Date.now();
  await query("DELETE FROM xm_sessions WHERE expires_at < ?", [now]);
  if (loginDeviceVerificationEnabled()) {
    try {
      await query("DELETE FROM xm_login_trusted_devices WHERE expires_at <= ?", [now]);
    } catch (error) {
      console.error("Trusted device cleanup failed", error.code || error.name);
    }
  }
  const [rows] = await query(
    "SELECT sid, username, created_at, expires_at FROM xm_sessions WHERE expires_at >= ?",
    [now]
  );
  sessions.clear();
  for (const row of rows || []) {
    sessions.set(String(row.sid), {
      username: row.username,
      createdAt: Number(row.created_at),
      expiresAt: Number(row.expires_at)
    });
  }
  try {
    await ensureDeviceTable();
    const [devices] = await query(
      "SELECT sid, ua, ip, device, city FROM xm_me_devices WHERE expires_at >= ?",
      [now]
    );
    for (const row of devices || []) {
      const session = sessions.get(String(row.sid));
      if (!session) continue;
      session.ua = row.ua || "";
      session.ip = row.ip || "";
      session.device = row.device || "";
      session.city = row.city || "";
    }
  } catch (err) {
    console.error("device hydrate failed", err);
  }
  try {
    await query("DELETE FROM xm_me_browser_sessions WHERE expires_at < ?", [now]);
    const [browserRows] = await query("SELECT sid, browser_key FROM xm_me_browser_sessions WHERE expires_at >= ?", [now]);
    for (const row of browserRows) {
      const session = sessions.get(String(row.sid));
      if (session) session.browserKey = row.browser_key;
    }
  } catch (error) {
    console.error("Browser sessions hydrate failed", error.code || error.name);
  }
}

async function persistSession(sid, username, createdAt, expiresAt) {
  if (dbMode() !== "mysql") {
    return;
  }
  await query(
    `INSERT INTO xm_sessions (sid, username, created_at, expires_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       username = VALUES(username),
       created_at = VALUES(created_at),
       expires_at = VALUES(expires_at)`,
    [sid, username, createdAt, expiresAt]
  );
}

async function dropSessions(sids) {
  if (dbMode() !== "mysql" || !sids.length) {
    return;
  }
  const where = sids.length === 1 ? "sid = ?" : "sid IN (?)";
  const params = sids.length === 1 ? sids : [sids];
  await query(`DELETE FROM xm_sessions WHERE ${where}`, params);
  try {
    await ensureDeviceTable();
    await query(`DELETE FROM xm_me_devices WHERE ${where}`, params);
  } catch (err) {
    console.error("device delete failed", err);
  }
  try {
    await query(`DELETE FROM xm_me_browser_sessions WHERE ${where}`, params);
  } catch (error) {
    console.error("Browser sessions cleanup failed", error.code || error.name);
  }
}

const DEVICE_TABLE_SQL = SCHEMA_SQL.find((sql) => sql.includes("xm_me_devices"));
const NOTICE_TABLE_SQL = SCHEMA_SQL.find((sql) => sql.includes("xm_me_notices"));
const AVATAR_TABLE_SQL = SCHEMA_SQL.find((sql) => sql.includes("xm_me_avatars"));
const profileNotices = [];
const avatars = new Map();
let deviceTableReady = false;
let noticeTableReady = false;
let avatarTableReady = false;
const AVATAR_MAX = 512 * 1024;
const AVATAR_TYPES = {
  "image/jpeg": true,
  "image/jpg": true,
  "image/png": true,
  "image/gif": true,
  "image/webp": true
};

async function ensureDeviceTable() {
  if (deviceTableReady || dbMode() !== "mysql" || !DEVICE_TABLE_SQL) {
    return;
  }
  await query(DEVICE_TABLE_SQL);
  deviceTableReady = true;
}

async function ensureNoticeTable() {
  if (noticeTableReady || dbMode() !== "mysql" || !NOTICE_TABLE_SQL) {
    return;
  }
  await query(NOTICE_TABLE_SQL);
  noticeTableReady = true;
}

async function ensureAvatarTable() {
  if (avatarTableReady || dbMode() !== "mysql" || !AVATAR_TABLE_SQL) {
    return;
  }
  await query(AVATAR_TABLE_SQL);
  avatarTableReady = true;
}

function normalizedIp(value) {
  const ip = String(value || "").trim();
  const ipv4 = ip.replace(/^::ffff:/i, "");
  return isIP(ipv4) === 4 ? ipv4 : isIP(ip) === 6 ? ip : "";
}

function requestIp(req) {
  const peer = normalizedIp(req?.socket?.remoteAddress);
  // Nginx overwrites X-Real-IP before forwarding to the loopback listener.
  if (peer === "127.0.0.1" || peer === "::1") {
    return normalizedIp(req.headers?.["x-real-ip"]) || peer;
  }
  return peer;
}

function shanghaiTime(ms) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  })
    .format(new Date(ms))
    .replace(/\//g, "-");
}

function parseDevice(ua) {
  const text = String(ua || "");
  let os = "未知系统";
  if (/iPhone/i.test(text)) os = "iPhone";
  else if (/iPad/i.test(text)) os = "iPad";
  else if (/Android/i.test(text)) os = "Android";
  else if (/Mac OS X|Macintosh/i.test(text)) os = "Mac";
  else if (/Windows/i.test(text)) os = "Windows";
  else if (/Linux/i.test(text)) os = "Linux";
  let browser = "未知浏览器";
  if (/Edg\//i.test(text)) browser = "Edge";
  else if (/Chrome\//i.test(text) && !/Edg\//i.test(text)) browser = "Chrome";
  else if (/Firefox\//i.test(text)) browser = "Firefox";
  else if (/Safari\//i.test(text) && !/Chrome/i.test(text)) browser = "Safari";
  return os + " · " + browser;
}

function liveSessionsFor(username) {
  const now = Date.now();
  const name = String(username || "");
  const out = [];
  for (const [sid, session] of sessions.entries()) {
    if (!session || session.username !== name) continue;
    if (session.expiresAt && Number(session.expiresAt) < now) continue;
    out.push({ sid, ...session });
  }
  out.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
  return out;
}

function latestBrowserSessions(newestFirst) {
  const seen = new Set();
  return newestFirst.filter(({ username, browserKey }) => {
    if (!browserKey) return true;
    const key = username + ":" + browserKey;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sameBrowser(left, right) {
  return Boolean(left?.browserKey && left.browserKey === right?.browserKey && left.username === right.username);
}

function publicSession(session, currentSid, currentSession) {
  return {
    sid: session.sid,
    device: session.device || "未知设备",
    city: session.city || session.ip || "未知地点",
    ip: normalizedIp(session.ip),
    time: shanghaiTime(Number(session.createdAt) || Date.now()),
    current: session.sid === currentSid || sameBrowser(session, currentSession),
    legacy: !session.browserKey,
    kind: /iPhone|Android|iPad/i.test(String(session.device || "")) ? "phone" : "monitor"
  };
}

function isDeviceOwner(username) {
  return username === "罗成" || username.toLowerCase() === "luocheng";
}

async function managedLoginDevices(username) {
  const roster = await import("../people/store.js");
  await roster.hydratePeopleRoster();
  const members = new Map();
  const names = new Map();
  for (const person of roster.listPeople()) {
    if (person.demo) continue;
    members.set(person.username, members.has(person.username) ? null : person);
    names.set(person.name, (names.get(person.name) || 0) + 1);
  }
  const owner = isDeviceOwner(username);
  const manager = members.get(username);
  if (!owner && (manager?.status !== "在职" || manager.role !== "经理" || names.get(manager.name) !== 1)) {
    return null;
  }

  const now = Date.now();
  const active = [];
  for (const session of sessions.values()) {
    if (session.expiresAt <= now) continue;
    const person = members.get(session.username);
    if (!owner && (session.username === username || isDeviceOwner(session.username) || person?.lineManager !== manager.name)) {
      continue;
    }
    active.push(session);
  }
  active.sort((a, b) => b.createdAt - a.createdAt);
  const items = latestBrowserSessions(active).map((session) => {
    const person = members.get(session.username);
    return {
      name: person?.name || resolveUser(session.username)?.displayName || session.username,
      department: person?.department || person?.center || "",
      device: session.device || "未知设备",
      ip: normalizedIp(session.ip),
      legacy: !session.browserKey,
      time: shanghaiTime(Number(session.createdAt) || now)
    };
  });
  return { scope: owner ? "all" : "team", items };
}

async function persistDevice(sid, session) {
  if (dbMode() !== "mysql" || !sid || !session) return;
  await ensureDeviceTable();
  await query(
    `INSERT INTO xm_me_devices (sid, username, ua, ip, device, city, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       username = VALUES(username),
       ua = VALUES(ua),
       ip = VALUES(ip),
       device = VALUES(device),
       city = VALUES(city),
       created_at = VALUES(created_at),
       expires_at = VALUES(expires_at)`,
    [sid, session.username, session.ua || "", session.ip || "", session.device || "", session.city || "", session.createdAt, session.expiresAt]
  );
}

async function persistBrowserSession(sid, session) {
  if (dbMode() !== "mysql") return;
  try {
    await query(
      `INSERT INTO xm_me_browser_sessions (sid, browser_key, expires_at) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE browser_key = VALUES(browser_key), expires_at = VALUES(expires_at)`,
      [sid, session.browserKey, session.expiresAt]
    );
  } catch (error) {
    console.error("Browser session storage failed", error.code || error.name);
  }
}

function makeNotice(username, kind, title, detail) {
  return {
    id: `${Date.now().toString(36)}-${randomBytes(6).toString("hex")}`,
    username,
    kind,
    title,
    detail: String(detail || "").slice(0, 500),
    createdAt: Date.now(),
    read: false
  };
}

function rememberNotice(item) {
  profileNotices.unshift(item);
  if (profileNotices.length > 500) profileNotices.length = 500;
  return item;
}

async function persistNotice(item, executor) {
  await executor.query(
    `INSERT INTO xm_me_notices (id, username, kind, title, detail, created_at, read_flag)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [item.id, item.username, item.kind, item.title, item.detail, item.createdAt, item.read ? 1 : 0]
  );
}

async function addNotice(username, kind, title, detail) {
  const item = rememberNotice(makeNotice(username, kind, title, detail));
  if (dbMode() !== "mysql") return;
  try {
    await ensureNoticeTable();
    await persistNotice(item, await getPool());
  } catch (error) {
    console.error("Notice storage failed", error.code || error.name);
  }
}

function publicNotice(item) {
  const legacyIpChange = item.kind === "remote" && item.title === "异地登录";
  return {
    id: item.id,
    kind: legacyIpChange ? "ip-change" : item.kind,
    title: legacyIpChange ? "登录 IP 变化" : item.title,
    detail: item.detail,
    time: shanghaiTime(item.createdAt),
    at: item.createdAt,
    read: Boolean(item.read)
  };
}

async function listNotices(username) {
  const items = new Map(profileNotices.filter((item) => item.username === username).map((item) => [item.id, item]));
  if (dbMode() === "mysql") {
    await ensureNoticeTable();
    const [rows] = await query(
      "SELECT id, kind, title, detail, created_at, read_flag FROM xm_me_notices WHERE username = ? ORDER BY created_at DESC, id DESC LIMIT 100",
      [username]
    );
    for (const row of rows) {
      items.set(row.id, { ...row, createdAt: Number(row.created_at), read: Number(row.read_flag) !== 0 });
    }
  }
  return [...items.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 100).map(publicNotice);
}

const lastLoginLocations = new Map();

async function remoteLoginNotice(session, location, priorSessions) {
  if (!location) return null;
  const { username, device, ip } = session;
  const priorIp = priorSessions.find((previous) => previous.ip)?.ip;
  const previousSessionLocation = priorIp && priorIp !== ip
    ? await loginLocation(priorIp, dbMode() === "mysql")
    : null;
  function check(previous) {
    if (!locationChanged(previous, location)) return null;
    return makeNotice(username, "remote", "异地登录提醒",
      `本次登录 IP 归属地为 ${location.label}，与上次的 ${previous.label} 不同。登录 IP：${ip}，设备：${device}。若非本人操作，请退出陌生设备并修改密码。`);
  }
  if (dbMode() !== "mysql") {
    const previous = lastLoginLocations.get(username) || previousSessionLocation;
    const notice = check(previous);
    lastLoginLocations.set(username, mostPreciseLocation(previous, location));
    return notice && publicNotice(rememberNotice(notice));
  }
  await ensureNoticeTable();
  const connection = await (await getPool()).getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(
      "INSERT IGNORE INTO xm_me_login_location (username, location_json) VALUES (?, '')",
      [username]
    );
    const [[row]] = await connection.query(
      "SELECT location_json FROM xm_me_login_location WHERE username = ? FOR UPDATE",
      [username]
    );
    const previous = row.location_json ? JSON.parse(row.location_json) : previousSessionLocation;
    const notice = check(previous);
    await connection.query("UPDATE xm_me_login_location SET location_json = ? WHERE username = ?", [
      JSON.stringify(mostPreciseLocation(previous, location)), username
    ]);
    if (notice) await persistNotice(notice, connection);
    await connection.commit();
    return notice && publicNotice(rememberNotice(notice));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

function avatarPublicUrl(username) {
  const row = avatars.get(String(username || "").trim());
  if (!row) return "";
  return "/api/profile/avatar?t=" + encodeURIComponent(String(row.updatedAt));
}

function parseAvatarDataUrl(image) {
  const text = String(image || "").trim();
  const match = text.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return { ok: false, error: "请上传图片文件" };
  const mime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  if (!AVATAR_TYPES[mime]) return { ok: false, error: "头像仅支持 jpg、png、gif、webp" };
  let body;
  try {
    body = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  } catch {
    return { ok: false, error: "图片无法读取" };
  }
  if (!body.length) return { ok: false, error: "图片无法读取" };
  if (body.length > AVATAR_MAX) return { ok: false, error: "头像请小于 512KB" };
  return { ok: true, mime, body };
}

async function persistAvatarRow(username, row) {
  if (dbMode() !== "mysql") return;
  await ensureAvatarTable();
  await query(
    `INSERT INTO xm_me_avatars (username, mime, body, updated_at)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE mime = VALUES(mime), body = VALUES(body), updated_at = VALUES(updated_at)`,
    [username, row.mime, row.body, row.updatedAt]
  );
}

async function clearAvatar(username) {
  avatars.delete(username);
  if (dbMode() !== "mysql") {
    return { ok: true, avatarUrl: "" };
  }
  try {
    await ensureAvatarTable();
    await query("DELETE FROM xm_me_avatars WHERE username = ?", [username]);
  } catch (err) {
    console.error("avatar clear failed", err);
  }
  return { ok: true, avatarUrl: "" };
}

async function saveAvatar(username, image) {
  if (!String(image || "").trim()) {
    return clearAvatar(username);
  }
  const parsed = parseAvatarDataUrl(image);
  if (!parsed.ok) return parsed;
  const row = { mime: parsed.mime, body: parsed.body, updatedAt: Date.now() };
  avatars.set(username, row);
  try {
    await persistAvatarRow(username, row);
  } catch (err) {
    console.error("avatar persist failed", err);
  }
  return { ok: true, avatarUrl: avatarPublicUrl(username) };
}

async function hydrateAvatarsFromMysql() {
  if (dbMode() !== "mysql") return;
  await ensureAvatarTable();
  const [rows] = await query("SELECT username, mime, body, updated_at FROM xm_me_avatars");
  avatars.clear();
  for (const row of rows || []) {
    if (!row.username || !row.body) continue;
    avatars.set(row.username, {
      mime: row.mime || "image/jpeg",
      body: Buffer.isBuffer(row.body) ? row.body : Buffer.from(row.body),
      updatedAt: Number(row.updated_at) || Date.now()
    });
  }
}


export function resetStoreForTests() {
  setPoolForTests(null);
  setDbMode("memory");
  users.clear();
  sessions.clear();
  avatars.clear();
  profileNotices.length = 0;
  lastLoginLocations.clear();
  deviceTableReady = false;
  noticeTableReady = false;
  avatarTableReady = false;
  loginDeviceVerifier = defaultLoginDeviceVerifier;
  loginDeviceRuleStore = defaultLoginDeviceRuleStore;
  seed();
}

export function addUserForTests(input = {}) {
  const username = String(input.username || "").trim();
  if (!username) {
    return null;
  }
  const user = {
    username,
    displayName: String(input.displayName || username).trim() || username,
    email: String(input.email || "").trim(),
    phone: String(input.phone || "").trim(),
    department: String(input.department || "").trim(),
    center: String(input.center || "").trim(),
    passwordHash: hashPasswordSync(String(input.password || DEMO_INITIAL_PASSWORD))
  };
  users.set(username, user);
  return user;
}

export function publicProfile(user) {
  if (!user) {
    return null;
  }
  const desk = String(user.desk || "");
  const preferred = desk === "hr" ? "/hr" : "/home";
  const accessPaths = user.siteAcl?.paths || {};
  const home = !user.siteAcl?.configured || accessPaths[preferred]?.enter ? preferred
    : Object.keys(accessPaths).find(key => key !== "/me" && accessPaths[key].enter) || "/me";
  return {
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    phone: user.phone,
    desk,
    home,
    board: String(user.board || ""),
    department: String(user.department || ""),
    center: String(user.center || ""),
    role: String(user.role || ""),
    lineManager: String(user.lineManager || ""),
    supervisor: String(user.supervisor || ""),
    director: String(user.director || ""),
    siteAcl: user.siteAcl || null,
    visibleShops: Array.isArray(user.visibleShops) ? user.visibleShops.map((item) => String(item)) : [],
    avatarUrl: avatarPublicUrl(user.username)
  };
}

async function mergePeopleBoard(people) {
  if (dbMode() !== "mysql") {
    return Array.isArray(people) ? people : [];
  }
  const list = Array.isArray(people) ? people : [];
  const tries = [
    "SELECT id, name, username, board, role, center, department, manager_id FROM people",
    "SELECT id, username, board, manager_id FROM people"
  ];
  for (const sql of tries) {
    try {
      const [rows] = await query(sql);
      const extra = new Map(
        (rows || []).map((row) => [
          Number(row.id),
          {
            username: String(row.username || "").trim(),
            board: String(row.board || "").trim(),
            name: String(row.name || "").trim(),
            role: String(row.role || "").trim(),
            center: String(row.center || "").trim(),
            department: String(row.department || "").trim(),
            managerId: row.manager_id == null || row.manager_id === "" ? null : Number(row.manager_id)
          }
        ])
      );
      return list.map((person) => {
        const patch = extra.get(Number(person.id)) || {};
        return {
          ...person,
          username: person.username || patch.username || "",
          board: person.board || patch.board || "",
          role: person.role || patch.role || "",
          center: person.center || patch.center || "",
          department: person.department || patch.department || "",
          managerId: person.managerId != null ? person.managerId : patch.managerId
        };
      });
    } catch {
      /* 组织中心表字段因版本不同，换一条 SQL */
    }
  }
  return list;
}

export async function resolveDesk(user) {
  if (!user) {
    return "";
  }
  try {
    const { canSeeStaffNav, hrDeskFromOrg } = await import("../home/nav-items.js");
    const roster = await import("../people/store.js");
    const org = await import("../people/org-board.js");
    const acl = await import("../people/site-acl.js");
    await roster.hydratePeopleRoster();
    await org.hydrateOrgStores();
    await acl.hydrateSiteAcl();
    user.siteAcl = acl.navVisibility(user.username);
    if (canSeeStaffNav(user)) {
      user.desk = "";
      return "";
    }
    let people = [];
    try {
      const { listPeople } = await import("../people/store.js");
      people = await listPeople();
    } catch {
      people = [];
    }
    // The maintained roster is authoritative; legacy people rows can be stale.
    let fromWork = "";
    try {
      const work = await import("../work/store.js");
      if (typeof work.deskOf === "function") {
        fromWork = String((await work.deskOf(user)) || "");
      }
    } catch {
      fromWork = "";
    }
    const aliases = [user.username, user.displayName, user.name]
      .map((value) => String(value || "").trim())
      .filter(Boolean);
    const me =
      people.find(
        (person) => aliases.includes(String(person.username || "")) || aliases.includes(String(person.name || ""))
      ) || null;
    if (me) {
      user.board = String(me.board || "");
      user.department = String(me.department || "");
      user.center = String(me.center || "");
      user.role = String(me.role || "");
      user.lineManager = String(me.lineManager || "");
      user.supervisor = String(me.supervisor || "");
      user.director = String(me.director || "");
      user.visibleShops = Array.isArray(me.visibleShops) ? me.visibleShops.map((item) => String(item)) : [];
    }
    const fromOrg = hrDeskFromOrg(user, people);
    const desk = (me ? fromOrg : fromWork) === "hr" ? "hr" : "";
    user.desk = desk;
    return desk;
  } catch {
    user.desk = user.desk || "";
    return String(user.desk || "");
  }
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const out = {};
  if (!header) {
    return out;
  }
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) {
      continue;
    }
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

export function currentUser(req) {
  const sid = parseCookies(req)[COOKIE_NAME];
  const session = sid ? sessions.get(sid) : null;
  if (!session) {
    return null;
  }
  if (session.expiresAt && Number(session.expiresAt) < Date.now()) {
    sessions.delete(sid);
    return null;
  }
  return users.get(session.username) ?? null;
}

function cookieSecure(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return proto === "https" || req.secure === true;
}

function browserCookie(req) {
  const key = parseCookies(req)[BROWSER_COOKIE];
  return /^[a-f0-9]{64}$/.test(key || "") ? key : "";
}

function setBrowserCookie(res, req, key) {
  res.cookie(BROWSER_COOKIE, key, {
    httpOnly: true, secure: cookieSecure(req), sameSite: "lax", path: "/api", maxAge: BROWSER_COOKIE_MS
  });
}

function setSessionCookie(res, req, sid, maxAgeSec) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(sid)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${Math.max(1, Number(maxAgeSec) || 0)}`
  ];
  if (cookieSecure(req)) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearSessionCookie(res, req) {
  const parts = [`${COOKIE_NAME}=`, "HttpOnly", "Path=/", "SameSite=Lax", "Max-Age=0"];
  if (req && cookieSecure(req)) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

function sendProfile(res, user, details = {}) {
  res.set("Cache-Control", "private, no-store");
  res.json({ ok: true, ...publicProfile(user), ...details });
}

async function employeeProfile(user) {
  const roster = await import("../people/store.js");
  try {
    await roster.hydratePeopleRoster();
  } catch (error) {
    console.error("employee roster lookup failed", error.code || error.name);
    return {};
  }
  const people = roster.listPeople().filter((person) => !person.demo);
  const [person, duplicate] = people.filter((person) => person.username === user.username);
  if (!person || duplicate || person.status !== "在职") return {};

  let staff;
  if (dbMode() === "mysql") {
    try {
      const [linked] = await query(
        "SELECT job_number, phone, joined_on FROM hr_staff WHERE org_person_id = ?", [person.id]
      );
      if (linked.length === 1) staff = linked[0];
      if (!linked.length && person.employeeNo && people.filter((row) => row.employeeNo === person.employeeNo).length === 1) {
        const [legacy] = await query(
          `SELECT job_number, phone, joined_on FROM hr_staff
           WHERE org_person_id IS NULL AND job_number = ? AND person_name = ? LIMIT 2`,
          [person.employeeNo, person.name]
        );
        if (legacy.length === 1) staff = legacy[0];
      }
    } catch (error) {
      console.error("employee profile lookup failed", error.code || error.name);
    }
  }

  const managerName = [person.managerName, person.supervisor, person.reserve, person.lineManager, person.director]
    .find((name) => name && name !== person.name);
  return {
    name: person.name,
    department: person.department || person.center || "",
    role: person.role || "",
    employeeNo: staff?.job_number || person.employeeNo || "",
    joinedOn: staff?.joined_on || "",
    staffPhone: staff?.phone || "",
    managerName: managerName || ""
  };
}

export function requireAuth(req, res, next) {
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ ok: false, error: "未登录" });
    return;
  }
  req.user = user;
  next();
}

export const authRouter = Router();

const defaultLoginDeviceVerifier = createLoginDeviceVerifier({
  async findTrusted(policyKey, deviceHash, now) {
    const [rows] = await query(
      "SELECT 1 FROM xm_login_trusted_devices WHERE policy_key = ? AND device_hash = ? AND expires_at > ?",
      [policyKey, deviceHash, now]
    );
    return rows.length > 0;
  },
  async saveTrusted(policyKey, deviceHash, expiresAt) {
    await query(
      `INSERT INTO xm_login_trusted_devices (policy_key, device_hash, expires_at) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)`,
      [policyKey, deviceHash, expiresAt]
    );
  }
});
let loginDeviceVerifier = defaultLoginDeviceVerifier;
const defaultLoginDeviceRuleStore = createLoginDeviceRulesStore(async (sql, params) => {
  if (dbMode() !== "mysql") {
    throw new LoginVerificationError(503, "登录验证规则暂时无法读取，请联系管理员");
  }
  return query(sql, params);
});
let loginDeviceRuleStore = defaultLoginDeviceRuleStore;

export function setLoginDeviceVerifierForTests(verifier) {
  loginDeviceVerifier = verifier;
}

export function setLoginDeviceRuleStoreForTests(store) {
  loginDeviceRuleStore = store;
}

authRouter.post("/login", async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!username || !password) {
    res.status(401).json({ ok: false, error: "请输入用户名和密码" });
    return;
  }
  let auth;
  try {
    auth = await authenticateUser(username, password);
  } catch {
    res.status(503).json({ ok: false, error: "账号同步暂时失败，请稍后重试" });
    return;
  }
  if (!auth) {
    res.status(401).json({ ok: false, error: "用户名或密码错误" });
    return;
  }
  const { user, credential } = auth;
  const challengeId = typeof req.body?.challengeId === "string" ? req.body.challengeId : "";
  try {
    const verification = {
      username: user.username,
      owner: isDeviceOwner(user.username),
      person: credential?.person,
      people: credential?.people,
      roleOf: credential?.roster.orgRoleOf || ((person) => person.role)
    };
    const target = deviceVerificationTarget(verification);
    const additionalRule = target && !target.required && target.managerName &&
      await loginDeviceRuleStore.required(verification.person.id, target.managerName, target.role);
    const policy = deviceVerificationPolicy({ ...verification, additionalRule });
    if (policy) {
      if (!cookieSecure(req)) {
        throw new LoginVerificationError(400, "请通过 HTTPS 打开登录页后再进行验证");
      }
      if (loginDeviceVerifier === defaultLoginDeviceVerifier && dbMode() !== "mysql") {
        throw new LoginVerificationError(503, "登录验证暂时不可用，请联系管理员");
      }
      const token = loginDeviceToken(parseCookies(req)[LOGIN_DEVICE_COOKIE]);
      if (challengeId) {
        await loginDeviceVerifier.verify(policy, token, challengeId, req.body?.code);
      } else if (!await loginDeviceVerifier.isTrusted(policy, token)) {
        const browserToken = token || makeLoginDeviceToken();
        const confirmation = await loginDeviceVerifier.begin(policy, browserToken, user.username);
        res.cookie(LOGIN_DEVICE_COOKIE, browserToken, {
          httpOnly: true, secure: true, sameSite: "lax", path: "/api/auth/login", maxAge: TRUSTED_DEVICE_MS
        });
        res.status(202).json(confirmation);
        return;
      }
    } else if (challengeId) {
      throw new LoginVerificationError(400, "登录状态已变化，请重新登录", { restartVerification: true });
    }
    if (credential) {
      // Publish the roster account only after the required login checks pass.
      await persistUser(user);
      users.set(user.username, user);
    }
  } catch (error) {
    if (error instanceof LoginVerificationError) {
      if (error.details.retryAfter) res.set("Retry-After", String(error.details.retryAfter));
      res.status(error.status).json({ ok: false, error: error.message, ...error.details });
      return;
    }
    console.error("Login verification or account storage failed", error.code || error.name);
    res.status(503).json({ ok: false, error: "登录暂时无法完成，请稍后重试" });
    return;
  }
  const ip = requestIp(req);
  const location = await loginLocation(ip, dbMode() === "mysql").catch((error) => {
    console.error("Login IP lookup failed", error.code || error.name);
    return null;
  });
  const sid = `${Date.now().toString(36)}-${randomBytes(12).toString("hex")}`;
  const createdAt = Date.now();
  const remember = Boolean(req.body?.remember);
  const maxAgeMs = remember ? SESSION_MS_REMEMBER : SESSION_MS_DEFAULT;
  const expiresAt = createdAt + maxAgeMs;
  const previousSid = parseCookies(req)[COOKIE_NAME];
  const previous = currentUser(req)?.username === user.username ? sessions.get(previousSid) : null;
  const browserKey = browserCookie(req) || previous?.browserKey || randomBytes(32).toString("hex");
  if (previous && !previous.browserKey) {
    previous.browserKey = browserKey;
    await persistBrowserSession(previousSid, previous);
  }
  const session = {
    username: user.username,
    createdAt,
    expiresAt,
    browserKey,
    ua: String((req.headers && req.headers["user-agent"]) || "").slice(0, 512),
    ip,
    device: parseDevice(req.headers && req.headers["user-agent"]),
    city: location?.label.slice(0, 64) || ""
  };
  await Promise.all([
    persistSession(sid, user.username, createdAt, expiresAt).catch((error) => console.error("session persist failed", error)),
    persistDevice(sid, session).catch((error) => console.error("device persist failed", error)),
    persistBrowserSession(sid, session)
  ]);
  const others = liveSessionsFor(user.username);
  sessions.set(sid, session);
  setSessionCookie(res, req, sid, Math.floor(maxAgeMs / 1000));
  setBrowserCookie(res, req, browserKey);
  const securityNotice = await remoteLoginNotice(session, location, others).catch((error) => {
    console.error("Login location storage failed", error.code || error.name);
    return null;
  });
  const otherDevices = latestBrowserSessions(others).filter((other) => !sameBrowser(other, session));
  if (otherDevices.length) {
    await addNotice(
      user.username,
      "multi",
      "多客户端登录",
      "本账号已有 " + otherDevices.length + " 台其他设备在线，本次从 " + session.device + "（" + (session.city || ip || "未知地点") + "）登录"
    );
  }
  await resolveDesk(user);
  res.json({ ok: true, remember, user: publicProfile(user), ...(securityNotice ? { securityNotice } : {}) });
});

authRouter.post("/logout", (req, res) => {
  const sid = parseCookies(req)[COOKIE_NAME];
  if (sid) {
    sessions.delete(sid);
    dropSessions([sid]).catch(function (err) {
      console.error("session delete failed", err);
    });
  }
  clearSessionCookie(res, req);
  res.json({ ok: true });
});

authRouter.get("/me", async (req, res) => {
  const user = currentUser(req);
  if (!user) {
    res.status(401).json({ ok: false, error: "未登录" });
    return;
  }
  await resolveDesk(user);
  sendProfile(res, user);
});

export const profileRouter = Router();
profileRouter.use(requireAuth);

function requireLoginDeviceRuleOwner(req, res, next) {
  res.set("Cache-Control", "private, no-store");
  if (!isDeviceOwner(req.user.username)) {
    res.status(403).json({ ok: false, error: "只有罗成可以管理登录验证码规则" });
    return;
  }
  next();
}

async function loginDeviceRuleSettings(includeSavedRules) {
  if (!loginDeviceVerificationEnabled()) return { teams: [], people: [] };
  const roster = await import("../people/store.js");
  await roster.hydratePeopleRoster();
  const rows = includeSavedRules ? await loginDeviceRuleStore.list() : [];
  return editableLoginDeviceRules(roster.listPeople().filter((person) => !person.demo),
    roster.orgRoleOf || ((person) => person.role), rows);
}

profileRouter.route("/login-device-rules")
  .get(requireLoginDeviceRuleOwner, async (_req, res) => {
    try {
      res.json({ ok: true, ...await loginDeviceRuleSettings(true) });
    } catch {
      res.status(503).json({ ok: false, error: "登录验证码规则暂时无法读取" });
    }
  })
  .patch(requireLoginDeviceRuleOwner, async (req, res) => {
    try {
      const update = loginDeviceRuleUpdate(await loginDeviceRuleSettings(false), req.body);
      if (!update) {
        res.status(400).json({ ok: false, error: "请选择已开通邮箱验证的团队、成员或职级" });
        return;
      }
      await loginDeviceRuleStore.set(update.kind, update.key, update.enabled);
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false, error: "登录验证码规则暂时无法保存" });
    }
  });

profileRouter.get("/", async (req, res, next) => {
  try {
    sendProfile(res, req.user, await employeeProfile(req.user));
  } catch (error) {
    next(error);
  }
});

profileRouter.put("/", async (req, res, next) => {
  const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
  const phone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
  const fields = { displayName, email, phone };
  try {
    await persistUser({ ...req.user, ...fields });
    Object.assign(req.user, fields);
    sendProfile(res, req.user, await employeeProfile(req.user));
  } catch (error) {
    next(error);
  }
});

profileRouter.post("/password", async (req, res) => {
  const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  const confirmPassword = typeof req.body?.confirmPassword === "string" ? req.body.confirmPassword : "";

  if (!currentPassword || !newPassword || !confirmPassword) {
    res.status(400).json({ ok: false, error: "请填写当前密码、新密码和确认新密码" });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ ok: false, error: "新密码至少 8 位" });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ ok: false, error: "两次新密码不一致" });
    return;
  }
  if (newPassword === currentPassword) {
    res.status(400).json({ ok: false, error: "新密码不能与当前密码相同" });
    return;
  }
  let credential;
  try {
    credential = await rosterCredential(req.user.username);
  } catch {
    res.status(503).json({ ok: false, error: "账号同步暂时失败，请稍后重试" });
    return;
  }
  const currentMatches = credential
    ? !credential.blocked && matchesRosterPassword(currentPassword, credential.person)
    : await verifyPassword(currentPassword, req.user.passwordHash);
  if (!currentMatches) {
    res.status(403).json({ ok: false, error: "当前密码错误" });
    return;
  }
  // Keep personal-center changes in the same source used by organization login.
  // The roster's password format trims surrounding whitespace.
  if (credential && newPassword !== newPassword.trim()) {
    res.status(400).json({ ok: false, error: "密码首尾不能包含空格" });
    return;
  }
  if (newPassword.length > 128) {
    res.status(400).json({ ok: false, error: "密码不能超过 128 位" });
    return;
  }
  const updated = { ...req.user, passwordHash: await hashPassword(newPassword) };
  try {
    await persistUser(updated);
    if (credential) {
      const result = await credential.roster.patchPerson(credential.person.id, { password: newPassword });
      if (!result.ok) throw new Error("roster password update failed");
    }
  } catch {
    res.status(503).json({ ok: false, error: "密码同步失败，请稍后重试" });
    return;
  }
  Object.assign(req.user, updated);
  users.set(updated.username, req.user);
  res.json({ ok: true, message: "密码已更新" });
});

profileRouter.get("/avatar", (req, res) => {
  const row = avatars.get(req.user.username);
  if (!row) {
    res.status(404).json({ ok: false, error: "暂无头像" });
    return;
  }
  res.setHeader("Content-Type", row.mime);
  res.setHeader("Cache-Control", "private, max-age=60");
  res.send(row.body);
});

profileRouter.post("/avatar", async (req, res) => {
  const result = await saveAvatar(req.user.username, req.body?.image);
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  res.json({ ok: true, avatarUrl: result.avatarUrl });
});

profileRouter.get("/sessions", (req, res) => {
  const currentSid = parseCookies(req)[COOKIE_NAME] || "";
  const currentSession = sessions.get(currentSid);
  if (currentSession) {
    const currentBrowser = browserCookie(req);
    if (!currentSession.browserKey) {
      currentSession.browserKey = currentBrowser || randomBytes(32).toString("hex");
      void persistBrowserSession(currentSid, currentSession);
    }
    if (!currentBrowser) setBrowserCookie(res, req, currentSession.browserKey);
    if (!currentSession.device) {
      currentSession.ua = String((req.headers && req.headers["user-agent"]) || currentSession.ua || "");
      currentSession.device = parseDevice(currentSession.ua);
      persistDevice(currentSid, currentSession).catch(function (err) {
        console.error("device backfill failed", err);
      });
    }
  }
  const items = latestBrowserSessions(liveSessionsFor(req.user.username))
    .map((item) => publicSession(item, currentSid, currentSession));
  res.set("Cache-Control", "private, no-store");
  res.json({ ok: true, currentSid, items });
});

profileRouter.get("/sessions/managed", async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const result = await managedLoginDevices(req.user.username);
    if (!result) {
      res.status(403).json({ ok: false, error: "无权查看他人的登录设备" });
      return;
    }
    res.json({ ok: true, ...result });
  } catch {
    res.status(503).json({ ok: false, error: "登录设备暂时无法读取" });
  }
});

profileRouter.delete("/sessions/:sid", async (req, res) => {
  const currentSid = parseCookies(req)[COOKIE_NAME] || "";
  const sid = String(req.params.sid || "");
  if (!sid) {
    res.status(400).json({ ok: false, error: "缺少会话" });
    return;
  }
  const session = sessions.get(sid);
  if (sid === currentSid || sameBrowser(session, sessions.get(currentSid))) {
    res.status(400).json({ ok: false, error: "不能退出当前设备" });
    return;
  }
  if (!session || session.username !== req.user.username) {
    res.status(404).json({ ok: false, error: "会话不存在" });
    return;
  }
  const sids = [sid];
  for (const [otherSid, other] of sessions) {
    if (otherSid !== sid && sameBrowser(session, other)) sids.push(otherSid);
  }
  try {
    await dropSessions(sids);
  } catch (error) {
    console.error("Session delete failed", error.code || error.name);
    res.status(503).json({ ok: false, error: "暂时无法退出此设备，请重试" });
    return;
  }
  for (const removedSid of sids) sessions.delete(removedSid);
  res.json({ ok: true });
});

profileRouter.get("/notices", async (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const items = await listNotices(req.user.username);
    res.json({ ok: true, unread: items.filter((item) => !item.read).length, items });
  } catch (error) {
    next(error);
  }
});

profileRouter.post("/notices/read", async (req, res, next) => {
  const username = req.user.username;
  const cutoff = Date.now();
  try {
    if (dbMode() === "mysql") {
      await ensureNoticeTable();
      await query("UPDATE xm_me_notices SET read_flag = 1 WHERE username = ? AND created_at <= ? AND read_flag = 0", [username, cutoff]);
    }
    for (const item of profileNotices) {
      if (item.username === username && item.createdAt <= cutoff) item.read = true;
    }
    res.json({ ok: true, unread: 0 });
  } catch (error) {
    next(error);
  }
});
