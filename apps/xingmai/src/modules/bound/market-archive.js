import { createHash } from "node:crypto";
import { dbMode } from "../profile/auth.js";
import { marketArchiveIdentity as profile, requestMarketReport } from "./collect.js";
import { marketRequest, readMarketReport } from "./market.js";
import { createMarketArchiveStore } from "./market-archive-store.js";
import { readState, writeState } from "./persist.js";
import { createRequestPacer } from "./request-pacer.js";

export const MARKET_ARCHIVE_FROM = "2024-01";
export const MARKET_ARCHIVE_TO = "2026-11";
const INSIGHT = "marketInsight";
const CAP = "marketCap";
const OWNER_STATE = "market-archive-owner-v1";
const EXCLUDED_ROOT = "宠物/宠物食品及用品";
const CATEGORY_REPORTS = new Set(["categories", "distribution", "cap"]);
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

const REPORT_LIST_KEYS = ["columnData", "constituteList", "categoryList", "dataList", "channelList", "platforms",
  "goodsList", "shopList", "brandList", "list", "rows", "records"];

function listFrom(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return null;
  return value[REPORT_LIST_KEYS.find(key => Array.isArray(value[key]))] ?? null;
}

function idsFromCategory(row) {
  if (row == null) return [];
  const values = typeof row === "object" ? [row.categoryId, row.cateId, row.id, row.value, row.leafId] : [row];
  return values.map(value => String(value ?? "")).filter(value => ID_RE.test(value) && value !== "0");
}

function excludedCategoryName(value) {
  return typeof value === "string" && value.replace(/[\s\u00a0]+/gu, "").replaceAll("／", "/")
    .split(/[>＞›]+/u).includes(EXCLUDED_ROOT);
}

function categoryNameMatches(row) {
  if (typeof row === "string") return excludedCategoryName(row);
  return [row?.categoryName, row?.cateName, row?.name, row?.label, row?.fullCategoryName, row?.fullCateName,
    row?.fullPath, row?.categoryPath, row?.parentName, row?.secondName].some(excludedCategoryName);
}

function categoryPath(row) {
  return [row?.cateIdList, row?.categoryIdList, row?.fullPath, row?.categoryPath]
    .flatMap(value => Array.isArray(value) ? value : typeof value === "string" ? value.split(/[>＞›]+/u) : []);
}

function parentIds(row) {
  return [row?.pid, row?.parentId, row?.parentCategoryId, row?.parentCateId].flatMap(idsFromCategory);
}

function childrenOf(row) {
  return Array.isArray(row?.children) ? row.children : [];
}

// Keep only the in-scope rows and never persist totals calculated over omitted categories.
export function excludeMarketCategory(data, blocked = new Set()) {
  const rows = listFrom(data);
  if (!rows?.length) return data;
  const omitted = new Set();
  function omitRows(items, inherited = false) {
    for (const row of items) {
      if (!row || typeof row !== "object") continue;
      const path = categoryPath(row);
      for (const part of path) if (categoryNameMatches(part)) idsFromCategory(part).forEach(id => blocked.add(id));
      const ids = idsFromCategory(row);
      const ancestors = [...parentIds(row), ...path.flatMap(idsFromCategory)];
      const omit = inherited || categoryNameMatches(row) || path.some(categoryNameMatches) ||
        ids.some(id => blocked.has(id)) || ancestors.some(id => blocked.has(id));
      if (omit) {
        omitted.add(row);
        ids.forEach(id => blocked.add(id));
      }
      omitRows(childrenOf(row), omit);
    }
  }
  let prior;
  do { prior = blocked.size; omitRows(rows); } while (blocked.size > prior);
  if (!omitted.size) return data;
  function filterRows(items) {
    return items.filter(row => !omitted.has(row)).map(row => childrenOf(row).length ? { ...row, children: filterRows(row.children) } : row);
  }
  const filtered = filterRows(rows);
  if (Array.isArray(data)) return filtered;
  const listKey = REPORT_LIST_KEYS.find(key => data[key] === rows);
  const result = { [listKey]: filtered };
  for (const key of ["month", "endMonth", "columnInfo", "tableKey"]) if (Object.hasOwn(data, key)) result[key] = data[key];
  if (Object.hasOwn(data, "total")) result.total = filtered.length;
  return result;
}

function excludedIdsKey(owner) {
  return "market-excluded-" + owner.slice(0, 40);
}

async function readExcludedCategories(owner) {
  return readState(excludedIdsKey(owner), {});
}

async function saveExcludedCategories(owner, scope) {
  return writeState(excludedIdsKey(owner), scope);
}

function findPlatforms(data) {
  const rows = listFrom(data);
  if (!rows) return null;
  const mapped = rows.filter(row => !row?.disabled).map(row => typeof row === "string" ? row :
    row?.key ?? row?.platform ?? row?.channel ?? row?.code ?? row?.value ?? row?.pluginChannel ?? row?.channelCode);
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
  if (CATEGORY_REPORTS.has(args.report)) data = excludeMarketCategory(data);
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
    return platforms === null ? { status: "failed", message: "旧站平台列表缺少可识别的平台代码。" } :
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
  remember = owner => writeState(OWNER_STATE, owner), jobsPerRun = 12,
  readExcluded = readExcludedCategories, saveExcluded = saveExcludedCategories
} = {}) {
  let holdUntil = 0;
  const checkedDiscovery = new Set();
  return async function run() {
    if (clock() < holdUntil) return;
    await archive.locked(async () => {
      const identity = await getProfile();
      if (!identity.connected) return;
      const owner = identity.owner;
      await remember(owner);
      const excluded = await readExcluded(owner);
      if (!checkedDiscovery.has(owner)) {
        await archive.retryLegacyDiscoveryFailures?.(owner);
        checkedDiscovery.add(owner);
      }
      await archive.enqueue(owner, VIEWS.map(view => marketArchiveJob({ view, report: "platforms" })));
      for (let i = 0; i < jobsPerRun; i++) {
        const job = await archive.next(owner, clock());
        if (!job) break;
        const { platform, category } = job.args;
        const blocked = new Set(excluded[platform] || []);
        if (blocked.has(category)) {
          await archive.save(owner, job, { status: "excluded", attempts: job.attempts });
          continue;
        }
        if (job.args.report === "scope") {
          const { category, level, leaf } = job.args;
          await archive.enqueue(owner, firstScope(job.args, { id: category, leaf }, Number(level)).map(marketArchiveJob).filter(Boolean));
          await archive.save(owner, job, { status: "ready", attempts: 0, savedAt: clock() });
          continue;
        }
        const response = await request(job, owner);
        const now = clock();
        if (response.status === 200) {
          const data = CATEGORY_REPORTS.has(job.args.report) ? excludeMarketCategory(response.body.data, blocked) : response.body.data;
          if (blocked.size !== (excluded[platform]?.length || 0)) {
            excluded[platform] = [...blocked];
            await saveExcluded(owner, excluded);
          }
          if (blocked.has(category)) {
            await archive.save(owner, job, { status: "excluded", attempts: job.attempts });
            continue;
          }
          const result = datasetResult(job.args, data);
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
    connected: identity.connected, storage: "mysql", coverage: coverage.filter(row => row.report !== "scope" && row.status !== "excluded") };
}

export async function retryMarketArchive() {
  const identity = await profile();
  if (!identity.connected || dbMode() !== "mysql") return null;
  return store.retry(identity.owner);
}

const CAP_VISIBLE_COLUMNS = [
  ["gmv", "销售额"], ["gmvGrow", "销售额环比"], ["payCount", "支付人数"], ["unitPrice", "客单价"],
  ["visitorCount", "访客数"], ["parentGmv", "父行业销售额"], ["parentBuyerCount", "父行业支付人数"],
  ["parentBuyerShare", "较父行业支付人数占比"]
];
const VISIBLE_NUMBER = /^(?:--|[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?[万亿%]?)$/u;
const visibleValue = value => typeof value === "string" && value.length <= 35 && VISIBLE_NUMBER.test(value);
const visibleName = value => typeof value === "string" && value.length > 0 && value.length <= 150 &&
  value === value.trim() && !/[\r\n]/u.test(value);

function visibleImportEntries(input, blocked) {
  const { month, platform, insight, cap } = input ?? {};
  if (!archivedMonth(month) || platform !== "TX" ||
      insight?.source !== "https://hejun.ecbis.cn/workTable/marketInsight" ||
      cap?.source !== "https://hejun.ecbis.cn/workTable/marketCap" ||
      !Array.isArray(insight.rows) || !insight.rows.length || insight.rows.length > 100 ||
      !Array.isArray(cap.rows) || cap.rows.length !== cap.total || !cap.total ||
      cap.columns?.length !== CAP_VISIBLE_COLUMNS.length ||
      !CAP_VISIBLE_COLUMNS.every(([,label], i) => cap.columns[i] === label)) return null;

  const distribution = [];
  const ids = new Set();
  for (const row of insight.rows) {
    if (!Array.isArray(row) || row.length !== 6) return null;
    const [cateId, cateName, gmv, gmvYoy, buyerCount, buyerYoy] = row;
    if (typeof cateId !== "string" || !ID_RE.test(cateId) || cateId === "0" || ids.has(cateId) ||
        blocked.has(cateId) || !visibleName(cateName) || excludedCategoryName(cateName) ||
        ![gmv, gmvYoy, buyerCount, buyerYoy].every(visibleValue)) return null;
    ids.add(cateId);
    distribution.push({ cateId, cateName, gmv, gmvYoy, buyerCount, buyerYoy });
  }
  if (!ids.has(cap.category)) return null;

  const columnData = [];
  for (const row of cap.rows) {
    if (!Array.isArray(row) || row.length !== 3 + CAP_VISIBLE_COLUMNS.length) return null;
    const [rank, secondName, name, ...metrics] = row;
    const index = columnData.length + 1;
    if (rank !== String(index) || ![secondName, name].every(visibleName) ||
        [secondName, name].some(excludedCategoryName) || !metrics.every(visibleValue)) return null;
    const values = Object.fromEntries(CAP_VISIBLE_COLUMNS.map(([key], i) => [key, metrics[i]]));
    columnData.push({ index, secondName, name, ...values });
  }
  const roots = distribution.map(({ cateId, cateName }) => ({ cateId, cateName }));
  const entry = (view, report, data, args = {}) => ({ job: marketArchiveJob({ view, report, platform, ...args }), data });
  const sourceCapture = { method: "visible-report", precision: "display" };
  return [
    entry(INSIGHT, "platforms", [platform]), entry(CAP, "platforms", [platform]),
    entry(INSIGHT, "categories", roots), entry(CAP, "categories", roots),
    entry(INSIGHT, "distribution", { rows: distribution, sourceCapture: { ...sourceCapture, url: insight.source } },
      { month, startMonth: month }),
    entry(CAP, "cap", { month, total: cap.total, columnData, sourceCapture: { ...sourceCapture, url: cap.source },
      columnInfo: CAP_VISIBLE_COLUMNS.map(([columnKey, columnName]) => ({ columnKey, columnName })) },
      { category: cap.category, month })
  ];
}

export async function importVisibleMarketReports(input) {
  const owner = await ownerForRead(await profile());
  if (!owner || dbMode() !== "mysql") return { status: 409, body: { error: "请先连接旧站以确定数据归属。" } };
  const excluded = await readExcludedCategories(owner);
  const entries = visibleImportEntries(input, new Set(excluded.TX || []));
  if (!entries) return { status: 400, body: { error: "报表范围、类目、页数或指标格式不符。" } };
  await store.importVisibleReports(owner, entries, Date.now());
  return { status: 200, body: { ok: true, month: input.month, insightRows: input.insight.rows.length, capRows: input.cap.total } };
}

export async function readArchivedMarket(input, {
  archive = store, getProfile = profile, getOwner = ownerForRead, database = () => dbMode() === "mysql",
  readExcluded = readExcludedCategories
} = {}) {
  const job = input.report === "latest" ? null : marketArchiveJob(input);
  if (input.report === "scope" || input.report !== "latest" && !job) {
    return { status: 400, body: { error: "归档范围为 2024 年 1 月至 2026 年 11 月。关键词按所选月份读取。" } };
  }
  if (input.report === "latest") {
    const data = { month: MARKET_ARCHIVE_TO, competeMonth: MARKET_ARCHIVE_TO };
    if (database() && input.view === INSIGHT && !input.rank && ID_RE.test(input.category ?? "0")) {
      const owner = await getOwner(await getProfile());
      const scope = { report: "distribution", view: INSIGHT, platform: input.platform, category: input.category };
      const annual = marketArchiveJob({ ...scope, month: MARKET_ARCHIVE_TO, startMonth: shiftMarketMonth(MARKET_ARCHIVE_TO, -11) });
      if (owner && annual && (await archive.get(owner, annual.key))?.status !== "ready") {
        const keys = MARKET_ARCHIVE_MONTHS.map(month => marketArchiveJob({ ...scope, month, startMonth: month }).key);
        const latest = await archive.newest(owner, keys, { readyOnly: true });
        if (latest) Object.assign(data, { month: latest.month, duration: "1" });
      }
    }
    return { status: 200, body: { data, source: "archive" } };
  }
  const identity = await getProfile();
  const owner = await getOwner(identity);
  let row;
  const excluded = owner && database() ? await readExcluded(owner) : {};
  const blocked = new Set(excluded[job.args.platform] || []);
  if (blocked.has(job.args.category)) return { status: 404, body: { error: "该类目已排除在归档范围之外。" } };
  if (owner && database()) {
    if (job.args.report === "cap" && !input.month) {
      const keys = MARKET_ARCHIVE_MONTHS.map(month => marketArchiveJob({ ...job.args, month }).key);
      row = await archive.newest(owner, keys);
    }
    row ||= await archive.get(owner, job.key);
  }
  if (row?.status === "ready" || row?.status === "empty") {
    const data = CATEGORY_REPORTS.has(job.args.report) ? excludeMarketCategory(row.data, blocked) : row.data;
    return { status: 200, body: { data, source: "archive", savedAt: row.savedAt, month: row.month ?? job.args.month } };
  }
  if (row?.status === "unavailable" || row?.status === "failed") {
    return { status: 422, body: { error: row.message || "该范围暂无可用归档。", state: row.status } };
  }
  if (!identity.connected) {
    return { status: 409, body: { error: "所选报表尚未归档。请到「连接旧站」登录以恢复采集。", connection: true } };
  }
  return { status: 202, body: { error: row?.message || "该报表尚未归档。服务器正在按月补采，请稍后查看。", state: "pending" } };
}
