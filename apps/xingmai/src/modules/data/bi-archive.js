import { isDeepStrictEqual, promisify } from "node:util";
import { gzip, gunzip } from "node:zlib";
import { shanghaiYmd, shanghaiHour, shiftYmd, ymdList } from "./erp-days.js";

export const BI_ARCHIVE_START = "2026-01-01";
export const BI_META_DAY = "1970-01-01";
const COLLECTION_HOUR = 8;
const REVIEW_START = "2026-12-04";
const DAILY_REVIEW_LAG_DAYS = 2;
const OVERVIEW_CHECK_MS = 5 * 60_000;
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

const stageSchema = `CREATE TABLE IF NOT EXISTS data_bi_archive_stage (
  report_day CHAR(10) NOT NULL,
  review_day CHAR(10) NOT NULL,
  dataset VARCHAR(90) NOT NULL,
  payload LONGBLOB NOT NULL,
  row_count INT UNSIGNED NOT NULL,
  saved_at BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (report_day, review_day, dataset)
) ENGINE=InnoDB`;

const reviewSchema = `CREATE TABLE IF NOT EXISTS data_bi_archive_reviews (
  report_day CHAR(10) NOT NULL PRIMARY KEY,
  review_day CHAR(10) NOT NULL,
  checked_at BIGINT UNSIGNED NOT NULL,
  changed_datasets INT UNSIGNED NOT NULL
) ENGINE=InnoDB`;

export function archiveError(message, dataStatus = 503) {
  return Object.assign(new Error(message), { dataStatus });
}

export function archiveDays(today = shanghaiYmd(), hour = shanghaiHour()) {
  return ymdList(BI_ARCHIVE_START, shiftYmd(today, hour < COLLECTION_HOUR ? -2 : -1));
}

export function archiveReviewDays(today = shanghaiYmd(), hour = shanghaiHour()) {
  const through = hour < COLLECTION_HOUR ? shiftYmd(today, -1) : today;
  const byDay = new Map();
  function schedule(day, due, kind) {
    if (day >= BI_ARCHIVE_START && (!byDay.has(day) || byDay.get(day).due < due)) {
      byDay.set(day, { day, due, kind });
    }
  }
  for (const due of ymdList(REVIEW_START, through)) {
    schedule(shiftYmd(due, -DAILY_REVIEW_LAG_DAYS), due, "daily");
  }
  for (let month = REVIEW_START.slice(0, 7) + "-01"; month <= through;) {
    const due = month.slice(0, 7) + "-03";
    if (due >= REVIEW_START && due <= through) {
      const previousEnd = shiftYmd(month, -1);
      for (const day of ymdList(previousEnd.slice(0, 7) + "-01", previousEnd)) schedule(day, due, "monthly");
    }
    month = shiftYmd(month, 32).slice(0, 7) + "-01";
  }
  return [...byDay.values()].sort((a, b) => b.due.localeCompare(a.due) || b.day.localeCompare(a.day));
}

function collectedBeforeCutoff(day, inventory) {
  const due = shiftYmd(day, 1);
  if (due < REVIEW_START) return false;
  const midnight = Date.parse(due + "T00:00:00+08:00");
  const cutoff = midnight + COLLECTION_HOUR * 3_600_000;
  return REQUIRED.some(key => {
    const savedAt = inventory.get(day + "/" + key)?.savedAt;
    return savedAt >= midnight && savedAt < cutoff;
  });
}

function reviewTargets(today, hour, days, inventory) {
  const pending = new Map(archiveReviewDays(today, hour).map(item => [item.day, item]));
  for (const day of days) {
    if (!pending.has(day) && collectedBeforeCutoff(day, inventory)) {
      pending.set(day, { day, due: shiftYmd(day, 1), kind: "early-collection" });
    }
  }
  return [...pending.values()].sort((a, b) => b.due.localeCompare(a.due) || b.day.localeCompare(a.day));
}

export function createBiArchiveStore({
  loadDb = () => import("../profile/auth.js")
} = {}) {
  let ready;
  async function pool() {
    const db = await loadDb();
    if (db.dbMode() !== "mysql") throw archiveError("报表数据库还未就绪");
    const connectionPool = await db.getPool();
    ready ??= Promise.all([schema, stageSchema, reviewSchema].map(sql => connectionPool.query(sql)))
      .catch(error => { ready = null; throw error; });
    await ready;
    return connectionPool;
  }
  async function query(sql, values) {
    return (await pool()).query(sql, values);
  }
  function unpackRow(row) {
    return row ? unpack(row.payload).then(payload => ({ data: JSON.parse(payload.toString("utf8")), savedAt: Number(row.saved_at) })) : null;
  }
  function inventoryRows(rows) {
    return rows.map(row => ({ day: row.report_day, key: row.dataset, rows: Number(row.row_count), savedAt: Number(row.saved_at) }));
  }
  async function saveReports(day, reports, at) {
    const values = await Promise.all(reports.map(async ({ key, data, rows }) =>
      [day, key, await pack(JSON.stringify(data)), rows, at]));
    await query(`INSERT INTO data_bi_archive (report_day, dataset, payload, row_count, saved_at) VALUES
      ${values.map(() => "(?, ?, ?, ?, ?)").join(", ")}
      ON DUPLICATE KEY UPDATE payload=VALUES(payload), row_count=VALUES(row_count), saved_at=VALUES(saved_at)`,
    values.flat());
  }
  return {
    async read(day, dataset) {
      const [rows] = await query("SELECT payload, saved_at FROM data_bi_archive WHERE report_day = ? AND dataset = ?", [day, dataset]);
      return unpackRow(rows[0]);
    },
    async save(day, dataset, data, rows, at = Date.now()) {
      await saveReports(day, [{ key: dataset, data, rows }], at);
    },
    async saveOverview(day, channel, history, at) {
      await saveReports(day, [
        { key: "channel", data: channel, rows: channel.list.length },
        { key: "history", data: history, rows: history.length }
      ], at);
    },
    async inventory() {
      const [rows] = await query("SELECT report_day, dataset, row_count, saved_at FROM data_bi_archive ORDER BY report_day, dataset");
      return inventoryRows(rows);
    },
    async reviews() {
      const [rows] = await query("SELECT report_day, review_day, checked_at, changed_datasets FROM data_bi_archive_reviews");
      return rows.map(row => ({ day: row.report_day, due: row.review_day, checkedAt: Number(row.checked_at), changed: Number(row.changed_datasets) }));
    },
    stage(reviewDay) {
      return {
        async read(day, dataset) {
          const [rows] = await query(`SELECT payload, saved_at FROM data_bi_archive_stage
            WHERE report_day = ? AND review_day = ? AND dataset = ?`, [day, reviewDay, dataset]);
          return unpackRow(rows[0]);
        },
        async save(day, dataset, data, rows, at) {
          const payload = await pack(JSON.stringify(data));
          await query(`INSERT INTO data_bi_archive_stage (report_day, review_day, dataset, payload, row_count, saved_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE payload=VALUES(payload), row_count=VALUES(row_count), saved_at=VALUES(saved_at)`,
          [day, reviewDay, dataset, payload, rows, at]);
        },
        async inventory(day) {
          const [rows] = await query(`SELECT report_day, dataset, row_count, saved_at FROM data_bi_archive_stage
            WHERE report_day = ? AND review_day = ?`, [day, reviewDay]);
          return inventoryRows(rows);
        }
      };
    },
    async publishReview(day, due, checkedAt) {
      const connection = await (await pool()).getConnection();
      const scope = [day, due];
      try {
        await connection.beginTransaction();
        const [previous] = await connection.query(
          "SELECT review_day FROM data_bi_archive_reviews WHERE report_day = ? FOR UPDATE", [day]);
        if (previous[0]?.review_day >= due) {
          await connection.commit();
          return;
        }
        const [completed] = await connection.query(`SELECT dataset FROM data_bi_archive_stage
          WHERE report_day = ? AND review_day = ? AND dataset = 'complete'`, scope);
        if (!completed.length) throw archiveError("回查结果尚未采齐");
        const [updated] = await connection.query(`UPDATE data_bi_archive saved
          JOIN data_bi_archive_stage staged ON staged.report_day = saved.report_day AND staged.dataset = saved.dataset
          SET saved.payload = staged.payload, saved.row_count = staged.row_count, saved.saved_at = staged.saved_at
          WHERE staged.report_day = ? AND staged.review_day = ?
          AND (saved.row_count <> staged.row_count OR saved.payload <> staged.payload)`, scope);
        const [inserted] = await connection.query(`INSERT INTO data_bi_archive (report_day, dataset, payload, row_count, saved_at)
          SELECT staged.report_day, staged.dataset, staged.payload, staged.row_count, staged.saved_at
          FROM data_bi_archive_stage staged
          LEFT JOIN data_bi_archive saved ON saved.report_day = staged.report_day AND saved.dataset = staged.dataset
          WHERE staged.report_day = ? AND staged.review_day = ? AND saved.dataset IS NULL`, scope);
        const [removed] = await connection.query(`DELETE saved FROM data_bi_archive saved
          LEFT JOIN data_bi_archive_stage staged ON staged.report_day = saved.report_day
          AND staged.dataset = saved.dataset AND staged.review_day = ?
          WHERE saved.report_day = ? AND staged.dataset IS NULL`, [due, day]);
        await connection.query(`INSERT INTO data_bi_archive_reviews (report_day, review_day, checked_at, changed_datasets)
          VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE review_day=VALUES(review_day),
          checked_at=VALUES(checked_at), changed_datasets=VALUES(changed_datasets)`,
        [day, due, checkedAt, updated.affectedRows + inserted.affectedRows + removed.affectedRows]);
        await connection.query("DELETE FROM data_bi_archive_stage WHERE report_day = ? AND review_day <= ?", scope);
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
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

function channelSnapshot(data) {
  return {
    shops: new Set(data.shopIds.map(id)),
    rows: new Map(data.list.map(row => [id(row.shopId), row])),
    summary: data.summary
  };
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
  // The ERP's SKU detail also includes explicit SPU rows for amounts without an assigned SKU.
  return shop && product && (dimension !== "sku" || sku || row.dimension === "spu")
    ? [shop, product, dimension === "sku" ? sku : ""].join("/")
    : "";
}

function requirements(shopIds) {
  return REQUIRED.concat(shopIds.flatMap(shop =>
    DIMENSIONS.map(dimension => "detail:" + shop + ":" + dimension).concat("categories:" + shop, "brands:" + shop)));
}

export function createBiArchiveWorker({
  store, loadErp = () => import("./erp.js"), clock = () => new Date(),
  yieldMs = 125, concurrency = 4, jobsPerRun = 96,
  detailYieldMs = 75, detailConcurrency = 6, detailJobsPerRun = 256
} = {}) {
  let active;
  const failures = new Map();
  let nextErp = 0;
  let nextOverviewCheck = 0;

  function run() {
    if (!active) active = store.locked(work).finally(() => { active = null; });
    return active;
  }

  async function work() {
    const now = clock(), today = shanghaiYmd(0, now);
    const hour = shanghaiHour(now);
    const days = archiveDays(today, hour);
    const inventory = keyed(await store.inventory());
    const live = { store, inventory, prefix: "" };
    const erp = await loadErp();
    const collected = [];
    let requestSpacing = yieldMs;

    async function pull(path, payload) {
      for (let attempt = 0; ; attempt += 1) {
        // Space request starts across workers, while allowing previous responses to resolve in parallel.
        while (nextErp > performance.now()) {
          await new Promise(resolve => setTimeout(resolve, nextErp - performance.now()));
        }
        nextErp = performance.now() + requestSpacing;
        try {
          return await erp.erpPost(path, payload, { signal: AbortSignal.timeout(90_000) });
        } catch (error) {
          if (error.statusCode !== 429) throw error;
          nextErp = Math.max(nextErp, performance.now() + 5000);
          if (attempt > 0) throw error;
        }
      }
    }

    function due(day, key, expiry = 0, target = live) {
      const record = target.inventory.get(day + "/" + key);
      return (!record || (expiry && now.getTime() - record.savedAt >= expiry)) &&
        !(failures.get(target.prefix + day + "/" + key) > now.getTime());
    }

    async function save(day, key, fetchData, target = live) {
      const rowKey = day + "/" + key;
      const keyName = target.prefix + rowKey;
      try {
        const { data, rows } = await fetchData();
        const savedAt = clock().getTime();
        await target.store.save(day, key, data, rows, savedAt);
        target.inventory.set(rowKey, { day, key, rows, savedAt });
        failures.delete(keyName);
        collected.push(keyName);
        return true;
      } catch (error) {
        failures.set(keyName, clock().getTime() + RETRY_MS);
        console.warn("[xingmai-bi] 待重试", keyName, error?.dataStatus ? error.message : error?.statusCode || error?.code || "采集失败");
        return false;
      }
    }

    function job(day, key, fetchData, expiry = 0, target = live) {
      return due(day, key, expiry, target) ? { day, key, fetchData, target } : null;
    }

    function arrayJob(day, key, fn, expiry, target) {
      return job(day, key, async () => {
        const data = array(await fn());
        return { data, rows: data.length };
      }, expiry, target);
    }

    async function drain(jobs, workers = concurrency) {
      let index = 0;
      await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, async () => {
        while (index < jobs.length) {
          const { day, key, fetchData, finish, target } = jobs[index++];
          await save(day, key, fetchData, target);
          if (finish) await finish();
        }
      }));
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
    function pages(day, key, path, params, identity, target) {
      return job(day, key, async () => {
        const data = await capture(path, params, identity);
        if (path === BI_PATHS.catalog) {
          const scopeIds = new Set(params.shopIds.map(id));
          if (data.records.some(row => !scopeIds.has(id(row.shopId)))) throw archiveError("商品范围与 ERP 目录不一致", 502);
          data.shopIds = [...scopeIds];
        }
        return { data, rows: data.records.length };
      }, 0, target);
    }

    async function fetchChannel(day) {
      const result = await pull(BI_PATHS.channel, { ...scope(day, shopIds), dimension: "shop", onlyHasData: true });
      const list = rowsOf(result, "list");
      if (list.some(row => !directory.names[id(row.shopId)])) throw archiveError("店铺范围与 ERP 目录不一致", 502);
      return { ...result, list, shopIds };
    }

    function channelJob(day, target) {
      return job(day, "channel", async () => {
        const data = await fetchChannel(day);
        return { data, rows: data.list.length };
      }, 0, target);
    }

    function taxonomyScope(day, ids) {
      return { startTime: day + " 00:00:00", endTime: day + " 23:59:59", thirdCategoryIds: [], shopIds: ids.map(token) };
    }

    function fetchHistory(day) {
      const range = taxonomyScope(day, shopIds);
      return pull(BI_PATHS.history, { type: 0, startDate: range.startTime, endDate: range.endTime, shopIds: range.shopIds });
    }

    async function refreshYesterday(day) {
      if (!store.saveOverview || clock().getTime() < nextOverviewCheck ||
          !["channel", "history"].every(key => inventory.has(day + "/" + key))) return;

      const failure = "overview-refresh";
      try {
        const [channel, rawHistory, savedChannel, savedHistory] = await Promise.all([
          fetchChannel(day), fetchHistory(day), store.read(day, "channel"), store.read(day, "history")
        ]);
        const history = array(rawHistory);
        if (!isDeepStrictEqual(channelSnapshot(channel), channelSnapshot(savedChannel.data)) ||
            !isDeepStrictEqual(history, savedHistory.data)) {
          const at = clock().getTime();
          await store.saveOverview(day, channel, history, at);
          collected.push(day + "/" + failure);
        }
        nextOverviewCheck = clock().getTime() + OVERVIEW_CHECK_MS;
        failures.delete(failure);
      } catch (error) {
        nextOverviewCheck = clock().getTime() + RETRY_MS;
        failures.set(failure, nextOverviewCheck);
        console.warn("[xingmai-bi] 昨日总览稍后重试", error?.dataStatus ? error.message : error?.statusCode || error?.code || "采集失败");
      }
    }

    function brandsJob(day, key, range, target) {
      return pages(day, key, BI_PATHS.brands, { ...range, orderBy: "payAmount", asc: false },
        row => id(row.brandId ?? row.brandName), target);
    }

    function coreJobs(day, target) {
      const jobs = [channelJob(day, target)];
      const base = scope(day, shopIds);
      for (const includeZero of [false, true]) {
        for (const dimension of DIMENSIONS) {
          const key = "catalog:" + dimension + (includeZero ? "" : ":active");
          jobs.push(pages(day, key, BI_PATHS.catalog,
            { ...base, dimension, includeZero, orderBy: "salesAmount", orderDirection: "desc" },
            row => productIdentity(row, dimension), target));
        }
      }
      const range = taxonomyScope(day, shopIds);
      jobs.push(
        arrayJob(day, "history", () => fetchHistory(day), 0, target),
        arrayJob(day, "categories", () => pull(BI_PATHS.categories, range), 0, target),
        brandsJob(day, "brands", range, target)
      );
      return jobs.filter(Boolean);
    }

    function cardsJob(shop) {
      const key = "cards:" + (shop ?? "all");
      return job(BI_META_DAY, key, async () => {
        const scopeIds = shop ? [shop] : shopIds;
        const records = array(await pull(BI_PATHS.cards, { shopIds: scopeIds.map(token) }));
        return { data: { shopIds: scopeIds, records }, rows: records.length };
      }, 24 * 60 * 60_000);
    }

    async function detailPlan(day, target = live) {
      if (target.inventory.has(day + "/complete") || !target.inventory.has(day + "/channel")) return null;
      const channel = (await target.store.read(day, "channel"))?.data;
      if (!channel) return null;
      const ids = dataShopIds(channel);
      if (ids.includes(defaultShop)) {
        ids.splice(ids.indexOf(defaultShop), 1);
        ids.unshift(defaultShop);
      }
      const jobs = [];
      for (const shop of ids) {
        for (const dimension of DIMENSIONS) {
          const key = "detail:" + shop + ":" + dimension;
          jobs.push(pages(day, key, BI_PATHS.detail,
            { ...scope(day, [shop]), shopIds: undefined, shopId: token(shop), dimension, orderBy: "salesAmount", orderDirection: "desc" },
            row => productIdentity(row, dimension, shop), target));
        }
        const range = taxonomyScope(day, [shop]);
        jobs.push(arrayJob(day, "categories:" + shop, () => pull(BI_PATHS.categories, range), 0, target),
          brandsJob(day, "brands:" + shop, range, target));
      }
      return { day, ids, jobs: jobs.filter(Boolean), target };
    }

    async function markComplete({ day, ids, target }) {
      if (due(day, "complete", 0, target) && requirements(ids).every(key => target.inventory.has(day + "/" + key))) {
        await save(day, "complete", async () => ({ data: { shopCount: ids.length }, rows: ids.length }), target);
      }
    }

    async function reviewOneDay() {
      if (!store.reviews) return { more: false };
      const scheduled = reviewTargets(today, hour, days, inventory);
      if (!scheduled.length) return { more: false };
      const checked = new Map((await store.reviews()).map(row => [row.day, row.due]));
      const pending = scheduled.filter(item => (checked.get(item.day) ?? "") < item.due);
      for (const { day, due: reviewDay } of pending) {
        const stage = store.stage(reviewDay);
        const prefix = "review:" + day + ":" + reviewDay + "/";
        const target = { store: stage, inventory: keyed(await stage.inventory(day)), prefix };
        const publishKey = prefix + "publish";
        if (failures.get(publishKey) > now.getTime()) continue;
        const before = target.inventory.size;
        await drain([channelJob(day, target)].filter(Boolean));
        const plan = await detailPlan(day, target);
        const jobs = [...coreJobs(day, target), ...(plan?.jobs ?? [])];
        await drain(jobs);
        if (plan) await markComplete(plan);
        if (target.inventory.has(day + "/complete")) {
          try {
            await store.publishReview(day, reviewDay, clock().getTime());
            for (const key of failures.keys()) {
              if (key.startsWith("review:" + day + ":")) failures.delete(key);
            }
            return { day, more: pending.length > 1 };
          } catch (error) {
            failures.set(publishKey, clock().getTime() + RETRY_MS);
            console.warn("[xingmai-bi] 回查写入稍后重试", day, error?.dataStatus || error?.code || "数据库暂不可用");
          }
        }
        if (jobs.length || target.inventory.size > before) return { day, more: pending.length > 1 };
      }
      return { more: false };
    }

    const newest = days.at(-1);
    const metadata = [
      arrayJob(BI_META_DAY, "live", () => pull(BI_PATHS.live, {}), META_REFRESH_MS),
      cardsJob(null),
      defaultShop && cardsJob(defaultShop),
      arrayJob(BI_META_DAY, "groups", () => pull(BI_PATHS.groups, {}), 24 * 60 * 60_000)
    ].filter(Boolean);
    if (newest && (!store.reviews || !collectedBeforeCutoff(newest, inventory))) {
      await drain([channelJob(newest)].filter(Boolean));
      const plan = await detailPlan(newest);
      await drain([...coreJobs(newest), ...metadata, ...(plan?.jobs ?? [])]);
      if (plan) await markComplete(plan);
    } else {
      await drain(metadata);
    }
    await refreshYesterday(shiftYmd(today, -1));
    const review = await reviewOneDay();
    const older = days.slice(0, -1).reverse().filter(day => day !== review.day);
    const backlog = [...shopIds.filter(shop => shop !== defaultShop).map(cardsJob).filter(Boolean),
      ...older.flatMap(day => coreJobs(day))];
    const firstBatch = backlog.slice(0, jobsPerRun);
    await drain(firstBatch);
    if (backlog.length > jobsPerRun) return { collected, more: true };

    const details = [];
    let more = false;
    for (const day of older) {
      const plan = await detailPlan(day);
      if (!plan) continue;
      if (!plan.jobs.length) {
        await markComplete(plan);
        continue;
      }
      const batch = plan.jobs.slice(0, detailJobsPerRun - details.length);
      let pending = batch.length;
      const finish = async () => {
        pending -= 1;
        if (pending === 0) await markComplete(plan);
      };
      details.push(...batch.map(job => ({ ...job, finish })));
      if (batch.length < plan.jobs.length) {
        more = true;
        break;
      }
    }
    requestSpacing = detailYieldMs;
    await drain(details, detailConcurrency);
    return { collected, more: more || review.more };
  }

  return { run, failures };
}

export const biArchiveStore = createBiArchiveStore();
const worker = createBiArchiveWorker({ store: biArchiveStore });
let timer;

export function startBiArchiveScheduler() {
  if (timer || process.env.NODE_TEST_CONTEXT || process.env.XM_BI_ARCHIVE_JOBS === "0") return;
  async function tick() {
    let delay = 60_000;
    try {
      if ((await worker.run()).more) delay = 250;
    } catch (error) {
      console.warn("[xingmai-bi] 归档稍后重试", error?.dataStatus || error?.code || "数据库或 ERP 暂不可用");
    } finally {
      timer = setTimeout(tick, delay);
      timer.unref();
    }
  }
  // The host initializes the MySQL pool after importing its routes.
  timer = setTimeout(tick, 4000);
  timer.unref();
}

export async function biArchiveStatus(now = new Date()) {
  const [inventory, reviews] = await Promise.all([biArchiveStore.inventory(), biArchiveStore.reviews()]);
  const taipeiDay = shanghaiYmd(0, now), hour = shanghaiHour(now);
  const days = ymdList(BI_ARCHIVE_START, shiftYmd(taipeiDay, -1));
  const indexed = keyed(inventory);
  const flags = days.map(day => ({
    day,
    core: Object.fromEntries(REQUIRED.map(key => [key, indexed.has(day + "/" + key)])),
    complete: indexed.has(day + "/complete")
  }));
  const checked = new Map(reviews.map(item => [item.day, item.due]));
  const pending = reviewTargets(taipeiDay, hour, archiveDays(taipeiDay, hour), indexed)
    .filter(item => (checked.get(item.day) ?? "") < item.due);
  const latestReview = reviews.reduce((latest, review) => review.checkedAt > (latest?.checkedAt ?? 0) ? review : latest, null);
  return {
    ok: true, source: "mysql-bi-archive", from: BI_ARCHIVE_START, to: days.at(-1) ?? null,
    expectedDays: days.length, completeDays: flags.filter(day => day.complete).length,
    coreDays: flags.filter(day => Object.values(day.core).every(Boolean)).length,
    days: flags, retryingDatasets: worker.failures.size,
    schedule: {
      hour: COLLECTION_HOUR, overviewCheckMinutes: OVERVIEW_CHECK_MS / 60_000,
      reviewIntervalDays: 1, reviewLagDays: DAILY_REVIEW_LAG_DAYS, monthlyReviewDay: 3
    },
    reviews: {
      pendingDays: pending.length,
      lastCompleted: latestReview ? { day: latestReview.day, due: latestReview.due, checkedAt: latestReview.checkedAt } : null
    }
  };
}
