import { promisify } from "node:util";
import { gzip, gunzip } from "node:zlib";
import { shanghaiYmd, shanghaiHour, shiftYmd, ymdList } from "./erp-days.js";

export const BI_ARCHIVE_START = "2026-10-01";
export const BI_META_DAY = "1970-01-01";
const pack = promisify(gzip);
const unpack = promisify(gunzip);
const LOCK = "xingmai.bi-archive.v1";
const REQUIRED = ["channel", "catalog:sku", "catalog:spu", "catalog:sku:active", "catalog:spu:active", "categories", "brands", "history"];
const DIMENSIONS = ["sku", "spu"];
const META_REFRESH_MS = 15 * 60_000;
const RETRY_MS = 5 * 60_000;

export const BI_PATHS = {
  channel: "/product/jd/stat/channel/overview",
  catalog: "/product/jd/stat/channel/product/overview",
  detail: "/product/jd/stat/channel/detail",
  categories: "/product/channel/category/list",
  brands: "/product/channel/brand/page",
  groups: "/product/channel/group/list",
  live: "/product/board/realtimeSalesRevenue",
  cards: "/product/card/list",
  history: "/product/board/salesTrend",
  compare: "/product/jd/stat/channel/compare/list"
};

const schema = `CREATE TABLE IF NOT EXISTS data_bi_archive (
  report_day CHAR(10) NOT NULL,
  dataset VARCHAR(90) NOT NULL,
  payload LONGBLOB NOT NULL,
  row_count INT UNSIGNED NOT NULL,
  saved_at BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (report_day, dataset)
) ENGINE=InnoDB`;

export function archiveError(message, dataStatus = 503) {
  return Object.assign(new Error(message), { dataStatus });
}

export function archiveDays(today = shanghaiYmd(), hour = shanghaiHour()) {
  return ymdList(BI_ARCHIVE_START, shiftYmd(today, hour < 2 ? -2 : -1));
}

export function createBiArchiveStore({
  loadDb = () => import("../profile/auth.js")
} = {}) {
  let ready;
  async function pool() {
    const db = await loadDb();
    if (db.dbMode() !== "mysql") throw archiveError("报表数据库还未就绪");
    const connectionPool = await db.getPool();
    ready ??= connectionPool.query(schema).catch(error => { ready = null; throw error; });
    await ready;
    return connectionPool;
  }
  async function query(sql, values) {
    return (await pool()).query(sql, values);
  }
  return {
    async read(day, dataset) {
      const [rows] = await query("SELECT payload, saved_at FROM data_bi_archive WHERE report_day = ? AND dataset = ?", [day, dataset]);
      const row = rows[0];
      return row ? { data: JSON.parse((await unpack(row.payload)).toString("utf8")), savedAt: Number(row.saved_at) } : null;
    },
    async save(day, dataset, data, rows, at = Date.now()) {
      const payload = await pack(JSON.stringify(data));
      await query(`INSERT INTO data_bi_archive (report_day, dataset, payload, row_count, saved_at) VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE payload=VALUES(payload), row_count=VALUES(row_count), saved_at=VALUES(saved_at)`,
      [day, dataset, payload, rows, at]);
    },
    async inventory() {
      const [rows] = await query("SELECT report_day, dataset, row_count, saved_at FROM data_bi_archive ORDER BY report_day, dataset");
      return rows.map(row => ({ day: row.report_day, key: row.dataset, rows: Number(row.row_count), savedAt: Number(row.saved_at) }));
    },
    async locked(task) {
      const connection = await (await pool()).getConnection();
      let acquired = false;
      try {
        const [rows] = await connection.query("SELECT GET_LOCK(?, 0) AS acquired", [LOCK]);
        acquired = Number(rows[0]?.acquired) === 1;
        return acquired ? await task() : { skipped: "locked" };
      } finally {
        try {
          if (acquired) await connection.query("SELECT RELEASE_LOCK(?)", [LOCK]);
        } finally {
          connection.release();
        }
      }
    }
  };
}

function rowsOf(value, key = "records") {
  const rows = value?.[key] ?? (key === "records" ? value?.list : value?.records);
  if (!Array.isArray(rows)) throw archiveError("ERP 报表返回格式异常", 502);
  return rows;
}

function array(value) {
  if (!Array.isArray(value)) throw archiveError("ERP 报表返回格式异常", 502);
  return value;
}

export async function captureBiPages(call, identity, pageSize = 100) {
  let metadata;
  const records = [];
  const seen = new Set();
  let declaredTotal;
  for (let pageNum = 1; pageNum <= 2000; pageNum += 1) {
    const result = await call({ pageNum, pageSize });
    const rows = rowsOf(result);
    const totalValue = result.total ?? result.totalCount;
    const total = totalValue == null || totalValue === "" ? null : Number(totalValue);
    if (total !== null && (!Number.isSafeInteger(total) || total < 0)) throw archiveError("ERP 分页总数无效", 502);
    if (declaredTotal != null && total != null && total !== declaredTotal) throw archiveError("ERP 的分页总数发生变化，稍后重试", 502);
    declaredTotal ??= total;
    metadata ??= result;
    for (const row of rows) {
      const key = identity(row);
      if (!key) throw archiveError("ERP 分页返回无编号的记录，稍后重试", 502);
      if (seen.has(key)) {
        throw Object.assign(archiveError("ERP 分页顺序不稳定", 502), { code: "BI_PAGE_UNSTABLE", firstPage: metadata });
      }
      seen.add(key);
      records.push(row);
    }
    if (declaredTotal != null && records.length >= declaredTotal) {
      if (records.length !== declaredTotal) throw archiveError("ERP 分页条数与总数不符", 502);
      return { ...metadata, records, total: declaredTotal, list: undefined };
    }
    if (!rows.length || (declaredTotal == null && rows.length < pageSize)) {
      if (declaredTotal != null) throw archiveError("ERP 分页提前结束，稍后重试", 502);
      return { ...metadata, records, total: records.length, list: undefined };
    }
  }
  throw archiveError("ERP 分页超过归档上限", 502);
}

function keyed(items) {
  return new Map(items.map(item => [item.day + "/" + item.key, item]));
}

function id(value) {
  return String(value ?? "");
}

function dataShopIds(channel) {
  return [...new Set(rowsOf(channel, "list").map(row => id(row.shopId)).filter(Boolean))];
}

function token(value) {
  const n = Number(value);
  return Number.isSafeInteger(n) && String(n) === value ? n : value;
}

function productIdentity(row, dimension, fallbackShop = "") {
  const product = id(row.productId ?? row.spuId);
  const sku = id(row.skuId);
  const shop = id(row.shopId ?? fallbackShop);
  return shop && product && (dimension !== "sku" || sku) ? [shop, product, dimension === "sku" ? sku : ""].join("/") : "";
}

function requirements(shopIds) {
  return REQUIRED.concat(shopIds.flatMap(shop =>
    DIMENSIONS.map(dimension => "detail:" + shop + ":" + dimension).concat("categories:" + shop, "brands:" + shop)));
}

export function createBiArchiveWorker({
  store, loadErp = () => import("./erp.js"), clock = () => new Date(), yieldMs = 200, jobsPerRun = 40
} = {}) {
  let active;
  const failures = new Map();
  let nextErp;

  function run() {
    if (!active) active = store.locked(work).finally(() => { active = null; });
    return active;
  }

  async function work() {
    const now = clock(), today = shanghaiYmd(0, now);
    const days = archiveDays(today, shanghaiHour(now));
    const inventory = keyed(await store.inventory());
    const erp = await loadErp();
    let left = jobsPerRun;
    const collected = [];

    async function pull(path, payload) {
      if (nextErp > Date.now()) await new Promise(resolve => setTimeout(resolve, nextErp - Date.now()));
      try { return await erp.erpPost(path, payload, { signal: AbortSignal.timeout(90_000) }); }
      finally { nextErp = Date.now() + yieldMs; }
    }

    function due(day, key, expiry = 0) {
      const record = inventory.get(day + "/" + key);
      return (!record || (expiry && now.getTime() - record.savedAt >= expiry)) &&
        !(failures.get(day + "/" + key) > now.getTime());
    }

    async function save(day, key, fn) {
      if (left <= 0) return false;
      left -= 1;
      const keyName = day + "/" + key;
      try {
        const { data, rows } = await fn();
        const savedAt = clock().getTime();
        await store.save(day, key, data, rows, savedAt);
        inventory.set(keyName, { day, key, rows, savedAt });
        failures.delete(keyName);
        collected.push(keyName);
        return true;
      } catch (error) {
        failures.set(keyName, now.getTime() + RETRY_MS);
        console.warn("[xingmai-bi] 待重试", keyName, error?.dataStatus ? error.message : error?.statusCode || error?.code || "采集失败");
        return false;
      }
    }

    async function saveArray(day, key, fn) {
      return save(day, key, async () => { const data = array(await fn()); return { data, rows: data.length }; });
    }

    if (due(BI_META_DAY, "directory", 24 * 60 * 60_000)) {
      await save(BI_META_DAY, "directory", async () => {
        const meta = await erp.listErpShopMeta({ signal: AbortSignal.timeout(90_000) });
        const prior = (await store.read(BI_META_DAY, "directory"))?.data;
        const names = { ...prior?.names, ...meta.names };
        if (!Object.keys(names).length) throw archiveError("店铺目录为空", 502);
        return { data: { names }, rows: Object.keys(names).length };
      });
    }
    const directory = (await store.read(BI_META_DAY, "directory"))?.data;
    if (!directory) return { collected };
    const shopIds = Object.values(directory.names)
      .sort((a, b) => a.shopName.localeCompare(b.shopName, "zh")).map(shop => shop.id);
    const defaultShop = shopIds[0];
    if (due(BI_META_DAY, "live", META_REFRESH_MS)) await saveArray(BI_META_DAY, "live", () => pull(BI_PATHS.live, {}));
    if (due(BI_META_DAY, "groups", 24 * 60 * 60_000)) await saveArray(BI_META_DAY, "groups", () => pull(BI_PATHS.groups, {}));

    function scope(day, shops) {
      return { startDate: day, endDate: day, shopIds: shops.map(token) };
    }
    async function capture(path, params, identity) {
      const size = path === BI_PATHS.brands ? 100 : 500;
      const read = filters => captureBiPages(page => pull(path, { ...filters, ...page }), identity, size);
      try {
        return await read(params);
      } catch (error) {
        if (error.code !== "BI_PAGE_UNSTABLE" || !params.dimension) throw error;
        const ids = params.shopIds ?? [];
        const { firstPage } = error;
        const expected = Number(firstPage.total ?? firstPage.totalCount);
        if (ids.length <= 1) {
          if (!Number.isSafeInteger(expected) || expected < 1) throw error;
          const rows = new Map();
          // Different page sizes and sort directions move the boundary within tied rows.
          for (const [pageSize, orderBy, orderDirection] of [
            [500, params.orderBy, "desc"], [431, params.orderBy, "asc"], [379, "orderCount", "desc"]
          ]) {
            for (let pageNum = 1; pageNum <= Math.ceil(expected / pageSize); pageNum += 1) {
              const part = await pull(path, { ...params, orderBy, orderDirection, pageSize, pageNum });
              if (Number(part.total ?? part.totalCount) !== expected) throw archiveError("ERP 分页总数发生变化，稍后重试", 502);
              for (const row of rowsOf(part)) {
                const key = identity(row);
                if (!key) throw archiveError("ERP 分页返回无编号的记录，稍后重试", 502);
                if (!rows.has(key)) rows.set(key, row);
              }
              if (rows.size === expected) return { ...firstPage, records: [...rows.values()], total: expected, list: undefined };
              if (rows.size > expected) throw archiveError("ERP 分页条数与总数不符", 502);
            }
          }
          throw error;
        }
        // For tied rows, some ERP queries have no stable secondary sort. Narrow to disjoint shop scopes.
        const split = Math.ceil(ids.length / 2);
        const a = await capture(path, { ...params, shopIds: ids.slice(0, split) }, identity);
        const b = await capture(path, { ...params, shopIds: ids.slice(split) }, identity);
        const records = [...a.records, ...b.records];
        if (records.length !== expected ||
            new Set(records.map(identity)).size !== records.length) {
          throw archiveError("ERP 分店归档条数与全量不符，稍后重试", 502);
        }
        return { ...firstPage, total: records.length, records, list: undefined };
      }
    }
    async function pages(day, key, path, params, identity) {
      await save(day, key, async () => {
        const data = await capture(path, params, identity);
        if (path === BI_PATHS.catalog) {
          const scopeIds = new Set(params.shopIds.map(id));
          if (data.records.some(row => !scopeIds.has(id(row.shopId)))) throw archiveError("商品范围与 ERP 目录不一致", 502);
          data.shopIds = [...scopeIds];
        }
        return { data, rows: data.records.length };
      });
    }

    const newest = days.at(-1);
    async function collectCore(day) {
      const base = scope(day, shopIds);
      if (due(day, "channel")) await save(day, "channel", async () => {
        const result = await pull(BI_PATHS.channel, { ...base, dimension: "shop", onlyHasData: true });
        const list = rowsOf(result, "list");
        if (list.some(row => !directory.names[id(row.shopId)])) throw archiveError("店铺范围与 ERP 目录不一致", 502);
        return { data: { ...result, list, shopIds }, rows: list.length };
      });
      for (const includeZero of [false, true]) {
        for (const dimension of DIMENSIONS) {
          const key = "catalog:" + dimension + (includeZero ? "" : ":active");
          if (due(day, key)) await pages(day, key, BI_PATHS.catalog,
            { ...base, dimension, includeZero, orderBy: "salesAmount", orderDirection: "desc" },
            row => productIdentity(row, dimension));
        }
      }
      const range = { startTime: day + " 00:00:00", endTime: day + " 23:59:59", thirdCategoryIds: [], shopIds: shopIds.map(token) };
      if (due(day, "history")) await saveArray(day, "history", () => pull(BI_PATHS.history,
        { type: 0, startDate: range.startTime, endDate: range.endTime, shopIds: range.shopIds }));
      if (due(day, "categories")) await saveArray(day, "categories", () => pull(BI_PATHS.categories, range));
      if (due(day, "brands")) await pages(day, "brands", BI_PATHS.brands, { ...range, orderBy: "payAmount", asc: false },
        row => id(row.brandId ?? row.brandName));
    }

    async function collectCards(shop) {
      const key = "cards:" + (shop ?? "all");
      if (due(BI_META_DAY, key, 24 * 60 * 60_000)) await save(BI_META_DAY, key, async () => {
        const scopeIds = shop ? [shop] : shopIds;
        const records = array(await pull(BI_PATHS.cards, { shopIds: scopeIds.map(token) }));
        return { data: { shopIds: scopeIds, records }, rows: records.length };
      });
    }

    async function collectDetails(day, reserve = 0) {
      if (inventory.has(day + "/complete") || !inventory.has(day + "/channel")) return;
      const channel = (await store.read(day, "channel"))?.data;
      if (!channel) return;
      const ids = dataShopIds(channel);
      if (ids.includes(defaultShop)) {
        ids.splice(ids.indexOf(defaultShop), 1);
        ids.unshift(defaultShop);
      }
      for (const shop of ids) {
        if (left <= reserve) break;
        for (const dimension of DIMENSIONS) {
          const key = "detail:" + shop + ":" + dimension;
          if (due(day, key)) await pages(day, key, BI_PATHS.detail,
            { ...scope(day, [shop]), shopIds: undefined, shopId: token(shop), dimension, orderBy: "salesAmount", orderDirection: "desc" },
            row => productIdentity(row, dimension, shop));
        }
        const range = { startTime: day + " 00:00:00", endTime: day + " 23:59:59", thirdCategoryIds: [], shopIds: [token(shop)] };
        if (due(day, "categories:" + shop)) await saveArray(day, "categories:" + shop, () => pull(BI_PATHS.categories, range));
        if (due(day, "brands:" + shop)) await pages(day, "brands:" + shop, BI_PATHS.brands,
          { ...range, orderBy: "payAmount", asc: false }, row => id(row.brandId ?? row.brandName));
      }
      if (requirements(ids).every(key => inventory.has(day + "/" + key))) {
        await store.save(day, "complete", { shopCount: ids.length }, ids.length, now.getTime());
      }
    }
    await collectCards(null);
    if (defaultShop) await collectCards(defaultShop);
    if (newest) {
      await collectCore(newest);
      await collectDetails(newest, Math.max(0, left - 12));
    }
    const older = days.slice(0, -1).reverse();
    for (const day of older) {
      if (left <= 0) break;
      if (REQUIRED.some(key => due(day, key))) await collectCore(day);
    }
    // Single-shop cards refresh independently of the selected reporting date.
    for (const shop of shopIds) {
      if (left <= 0) break;
      await collectCards(shop);
    }
    for (const day of older) {
      if (left <= 0) break;
      await collectDetails(day);
    }
    return { collected };
  }

  return { run, failures };
}

export const biArchiveStore = createBiArchiveStore();
const worker = createBiArchiveWorker({ store: biArchiveStore });
let timer;

export function startBiArchiveScheduler() {
  if (timer || process.env.NODE_TEST_CONTEXT || process.env.XM_BI_ARCHIVE_JOBS === "0") return;
  const tick = () => worker.run().catch(error =>
    console.warn("[xingmai-bi] 归档稍后重试", error?.dataStatus || error?.code || "数据库或 ERP 暂不可用"));
  timer = setInterval(tick, 60_000);
  timer.unref();
  // The host initializes the MySQL pool after importing its routes.
  setTimeout(tick, 4000).unref();
}

export async function biArchiveStatus(now = new Date()) {
  const inventory = await biArchiveStore.inventory();
  const days = ymdList(BI_ARCHIVE_START, shanghaiYmd(-1, now));
  const indexed = keyed(inventory);
  const flags = days.map(day => ({
    day,
    core: Object.fromEntries(REQUIRED.map(key => [key, indexed.has(day + "/" + key)])),
    complete: indexed.has(day + "/complete")
  }));
  return {
    ok: true, source: "mysql-bi-archive", from: BI_ARCHIVE_START, to: days.at(-1) ?? null,
    expectedDays: days.length, completeDays: flags.filter(day => day.complete).length,
    coreDays: flags.filter(day => Object.values(day.core).every(Boolean)).length,
    days: flags, retryingDatasets: worker.failures.size
  };
}
