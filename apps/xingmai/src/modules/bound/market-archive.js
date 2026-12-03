import { createHash } from "node:crypto";
import { dbMode } from "../profile/auth.js";
import { requestMarketReport } from "./collect.js";
import { marketRequest, readMarketReport } from "./market.js";
import { createMarketArchiveStore } from "./market-archive-store.js";
import { readState, writeState } from "./persist.js";
import { createRequestPacer } from "./request-pacer.js";

export const MARKET_ARCHIVE_FROM = "2024-01";
export const MARKET_ARCHIVE_TO = "2026-11";
const INSIGHT = "marketInsight";
const CAP = "marketCap";
const OWNER_STATE = "market-archive-owner-v1";
const SOURCE_RECHECK_MS = 6 * 60 * 60_000;
const VIEWS = [INSIGHT, CAP];
const PLATFORMS = ["TX", "DY", "DYNEW", "PDD"];
const RANKS = ["product", "shop", "brand"];
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const ID_RE = /^\d{1,24}$/;
const PRIORITY = { platforms: 0, scope: 1, categories: 1, distribution: 2, cap: 3, ranking: 4, trend: 7, keywords: 8 };
const sha = value => createHash("sha256").update(value).digest("hex");

export function shiftMarketMonth(value, offset) {
  const d = new Date(value + "-01T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 7);
}

export const MARKET_ARCHIVE_MONTHS = Object.freeze(Array.from({ length: 35 }, (_, i) => shiftMarketMonth(MARKET_ARCHIVE_FROM, i)));

function monthEnd(value) {
  const [year, month] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

function archivedMonth(month) {
  return typeof month === "string" && MONTH_RE.test(month) && month >= MARKET_ARCHIVE_FROM && month <= MARKET_ARCHIVE_TO;
}

export function marketArchiveJob(input) {
  const report = input.report;
  if (typeof report !== "string" || !Object.hasOwn(PRIORITY, report)) return null;
  const view = ["cap", "trend", "keywords"].includes(report) || input.view === CAP ? CAP : INSIGHT;
  const args = { report, view, platform: input.platform ?? "TX", category: input.category ?? "0", level: input.level ?? "1" };
  if (report === "scope") {
    if (!PLATFORMS.includes(args.platform) || !ID_RE.test(args.category) || !/^[1-5]$/.test(args.level)) return null;
    args.leaf = input.leaf === true;
    return { args, priority: PRIORITY.scope, key: sha(JSON.stringify([view, report, args.platform, args.category])) };
  }
  if (!["platforms", "categories"].includes(report)) {
    args.month = input.month ?? (report === "keywords" ? input.date?.slice?.(0, 7) : report === "cap" ? MARKET_ARCHIVE_TO : undefined);
    if (!archivedMonth(args.month)) return null;
  }
  if (report === "distribution") {
    args.startMonth = input.startMonth;
    if (!archivedMonth(args.startMonth)) return null;
  }
  if (report === "ranking") args.rank = input.rank;
  if (report === "keywords") {
    args.period = "month";
    args.date = monthEnd(args.month);
    if (input.period && input.period !== args.period || input.date && input.date !== args.date) return null;
  }
  const spec = marketRequest(args);
  if (!spec) return null;
  const id = [args.view, report, spec.path, spec.body ?? spec.query];
  return {
    args, key: sha(JSON.stringify(id)),
    priority: report === "distribution" && args.startMonth !== args.month ? 5 : PRIORITY[report]
  };
}

function listFrom(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return null;
  return [value.columnData, value.constituteList, value.categoryList, value.dataList, value.channelList, value.platforms,
    value.goodsList, value.shopList, value.brandList, value.list, value.rows, value.records].find(Array.isArray) ?? null;
}

function findPlatforms(data) {
  const rows = listFrom(data);
  if (!rows) return null;
  const mapped = rows.map(row => typeof row === "string" ? row : row?.platform ?? row?.channel ?? row?.code ?? row?.value ?? row?.pluginChannel ?? row?.channelCode);
  if (rows.length && !mapped.some(value => typeof value === "string")) return null;
  return [...new Set(mapped.filter(code => PLATFORMS.includes(code)))];
}

function categoryRows(rows, view, parent = "0") {
  const found = [];
  for (const row of rows ?? []) {
    const id = String((view === CAP && row?.categoryId) || row?.cateId || row?.categoryId || row?.id || row?.value || "");
    if (!ID_RE.test(id) || id === "0" || id === parent || row.isAllPerm === false || row.isAuth === false) continue;
    found.push({ id, leaf: row.yz === "Y" || row.isLeaf === true || row.leaf === true });
  }
  return found;
}

function firstScope(args, { id, leaf }, level) {
  const common = { view: args.view, platform: args.platform, category: id, level: String(level) };
  const result = leaf || level >= 5 ? [] : [{ ...common, report: "categories" }];
  for (const month of MARKET_ARCHIVE_MONTHS) {
    if (args.view === CAP) {
      result.push({ ...common, month, report: "cap" });
    } else {
      for (const offset of [0, -2, -5, -11]) {
        const startMonth = shiftMarketMonth(month, offset);
        if (archivedMonth(startMonth)) result.push({ ...common, month, startMonth, report: "distribution" });
      }
      if (id !== "0" && args.platform === "TX") {
        for (const rank of RANKS) result.push({ ...common, month, report: "ranking", rank });
      }
    }
  }
  return result;
}

export function marketArchiveFollowups(args, data) {
  if (args.report === "platforms") {
    return (findPlatforms(data) ?? []).flatMap(platform => [
      { report: "categories", view: args.view, platform, category: "0" },
      ...(args.view === INSIGHT ? [{ report: "scope", view: args.view, platform, category: "0", level: "1", leaf: true }] : [])
    ]);
  }
  if (args.report === "categories" || args.report === "distribution" && args.month === args.startMonth) {
    const level = args.category === "0" ? 1 : Number(args.level) + 1;
    if (level > 5) return [];
    return categoryRows(listFrom(data), args.view, args.category).map(row => ({
      report: "scope", view: args.view, platform: args.platform, category: row.id, level: String(level), leaf: row.leaf
    }));
  }
  if (args.report === "cap") {
    const level = String(Math.min(Number(args.level) + 1, 5));
    return categoryRows(listFrom(data), CAP, args.category).flatMap(({ id }) => [
      { ...args, report: "trend", category: id, level },
      ...(args.platform === "TX" ? [{ ...args, report: "keywords", category: id, level }] : [])
    ]);
  }
  return [];
}

function mayStillPublish(args) {
  return args.month === MARKET_ARCHIVE_TO && (args.report === "cap" || args.report === "ranking");
}

function datasetResult(args, data) {
  if (data === null) return mayStillPublish(args) ? { status: "pending", message: "旧站尚未提供该月报表，服务器会继续复查。" } : { status: "empty" };
  if (args.report === "platforms") {
    const platforms = findPlatforms(data);
    return platforms === null ? { status: "failed", message: "旧站平台列表格式未核验。" } :
      { status: platforms.length ? "ready" : "empty", data: platforms };
  }
  const rows = listFrom(data);
  if (!rows || typeof rows !== "object") return { status: "failed", message: "旧站报表结构未核验。" };
  if (args.report === "trend") {
    if (rows.length && !rows.some(row => typeof row?.month === "string" && MONTH_RE.test(row.month))) {
      return { status: "failed", message: "旧站未提供可核验的趋势月份。" };
    }
    const points = rows.filter(row => archivedMonth(row?.month) && row.month <= args.month);
    return { status: points.length ? "ready" : "empty", data: points };
  }
  const reported = data?.month ?? data?.endMonth;
  if (args.month && typeof reported === "string" && MONTH_RE.test(reported) && reported !== args.month) {
    return { status: mayStillPublish(args) && reported < args.month ? "pending" : "unavailable",
      message: "旧站返回 " + reported + "，与请求月份 " + args.month + " 不同。" };
  }
  return { status: rows.length ? "ready" : "empty", data };
}

const store = createMarketArchiveStore();
const pacer = createRequestPacer({ intervalMs: 900 });

async function profile() {
  const link = await readState("session", null);
  const id = link?.passwordIdentity;
  const verified = link?.provider === "PASSWORD" ||
    (link?.authGeneration && link.qrIdentityGeneration === link.authGeneration);
  const owner = id?.userId && id?.companyId ? sha(JSON.stringify(id)) : "";
  return { owner, connected: Boolean(owner && verified && ["logged_in", "collecting"].includes(link?.phase) && Object.keys(link?.cookies ?? {}).length) };
}

async function ownerForRead(identity) {
  return identity.owner || await readState(OWNER_STATE, "");
}

async function fetchJob(job, owner) {
  return readMarketReport(job.args, spec => pacer.run(
    () => requestMarketReport({ ...spec, ownerHash: owner, exclusive: true }),
    { deferCooldown: true, signal: spec.signal }
  ), AbortSignal.timeout(25000));
}

export function createMarketArchiveWorker({
  archive = store, getProfile = profile, request = fetchJob, clock = Date.now,
  remember = owner => writeState(OWNER_STATE, owner), jobsPerRun = 12
} = {}) {
  let holdUntil = 0;
  return async function run() {
    if (clock() < holdUntil) return;
    await archive.locked(async () => {
      const identity = await getProfile();
      if (!identity.connected) return;
      const owner = identity.owner;
      await remember(owner);
      await archive.enqueue(owner, VIEWS.map(view => marketArchiveJob({ view, report: "platforms" })));
      for (let i = 0; i < jobsPerRun; i++) {
        const job = await archive.next(owner, clock());
        if (!job) break;
        if (job.args.report === "scope") {
          const { category, level, leaf } = job.args;
          await archive.enqueue(owner, firstScope(job.args, { id: category, leaf }, Number(level)).map(marketArchiveJob).filter(Boolean));
          await archive.save(owner, job, { status: "ready", attempts: 0, savedAt: clock() });
          continue;
        }
        const response = await request(job, owner);
        const now = clock();
        if (response.status === 200) {
          const result = datasetResult(job.args, response.body.data);
          const followups = result.status === "ready" ? marketArchiveFollowups(job.args, result.data) : [];
          await archive.enqueue(owner, followups.map(marketArchiveJob).filter(Boolean));
          await archive.save(owner, job, { ...result, attempts: job.attempts, savedAt: now,
            retryAt: result.status === "pending" ? now + SOURCE_RECHECK_MS : 0 });
          continue;
        }
        const connection = response.body.connection === true;
        const defer = response.status === 429 || response.status === 503 || connection;
        const attempts = job.attempts + (defer ? 0 : 1);
        const sourcePending = response.status === 502 && attempts >= 5 && mayStillPublish(job.args);
        const status = response.status === 403 ? "unavailable" : attempts >= 5 && !sourcePending ? "failed" : "pending";
        const backoff = connection ? 5 * 60_000 : Math.max(response.retryAfterMs ?? 0, Math.min(60 * 60_000, 30_000 * 2 ** attempts));
        await archive.save(owner, job, { status, attempts, retryAt: status === "pending" ? now + (sourcePending ? SOURCE_RECHECK_MS : backoff) : 0, message: response.body.error });
        if (defer || response.status >= 500) {
          holdUntil = now + (connection || response.status === 429 ? backoff : 15000);
          break;
        }
      }
    });
  };
}

const runArchive = createMarketArchiveWorker();
let timer;
let running = false;
export function startMarketArchive() {
  if (timer || process.env.BOUND_MARKET_ARCHIVE === "0") return;
  const run = async () => {
    if (running || dbMode() !== "mysql") return;
    running = true;
    try { await runArchive(); }
    catch (error) { console.error("Boundary market archive paused:", error.code || error.name); }
    finally { running = false; }
  };
  timer = setInterval(run, 15000);
  timer.unref?.();
}

export async function marketArchiveStatus() {
  const identity = await profile();
  const owner = await ownerForRead(identity);
  const coverage = owner && dbMode() === "mysql" ? await store.coverage(owner) : [];
  return { from: MARKET_ARCHIVE_FROM, to: MARKET_ARCHIVE_TO, months: MARKET_ARCHIVE_MONTHS.length,
    connected: identity.connected, storage: "mysql", coverage: coverage.filter(row => row.report !== "scope") };
}

export async function retryMarketArchive() {
  const identity = await profile();
  if (!identity.connected || dbMode() !== "mysql") return null;
  return store.retry(identity.owner);
}

export async function readArchivedMarket(input, {
  archive = store, getProfile = profile, getOwner = ownerForRead, database = () => dbMode() === "mysql"
} = {}) {
  const job = input.report === "latest" ? null : marketArchiveJob(input);
  if (input.report === "scope" || input.report !== "latest" && !job) {
    return { status: 400, body: { error: "归档范围为 2024 年 1 月至 2026 年 11 月。关键词按所选月份读取。" } };
  }
  if (input.report === "latest") {
    return { status: 200, body: { data: { month: MARKET_ARCHIVE_TO, competeMonth: MARKET_ARCHIVE_TO }, source: "archive" } };
  }
  const identity = await getProfile();
  const owner = await getOwner(identity);
  let row;
  if (owner && database()) {
    if (job.args.report === "cap" && !input.month) {
      const keys = MARKET_ARCHIVE_MONTHS.map(month => marketArchiveJob({ ...job.args, month }).key);
      row = await archive.newest(owner, keys);
    }
    row ||= await archive.get(owner, job.key);
  }
  if (row?.status === "ready" || row?.status === "empty") {
    return { status: 200, body: { data: row.data, source: "archive", savedAt: row.savedAt, month: row.month ?? job.args.month } };
  }
  if (row?.status === "unavailable" || row?.status === "failed") {
    return { status: 422, body: { error: row.message || "该范围暂无可用归档。", state: row.status } };
  }
  if (!identity.connected) {
    return { status: 409, body: { error: "所选报表尚未归档。请到「连接旧站」登录以恢复采集。", connection: true } };
  }
  return { status: 202, body: { error: row?.message || "该报表尚未归档。服务器正在按月补采，请稍后查看。", state: "pending" } };
}
