import { promisify } from "node:util";
import { gzip, gunzip } from "node:zlib";
import { setTimeout as sleep } from "node:timers/promises";
import { shanghaiYmd, shiftYmd, ymdList } from "../data/erp-days.js";

const zip = promisify(gzip);
const unzip = promisify(gunzip);
const DIRECTORY_DAY = "1970-01-01";
const MINUTE = 60_000;
const schema = `CREATE TABLE IF NOT EXISTS home_erp_kpi_archive (
  report_day DATE NOT NULL PRIMARY KEY,
  payload MEDIUMBLOB NOT NULL,
  saved_at BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB`;

function optionalArchive(result) {
  return result.catch(error => {
    if (error.code === "ER_NO_SUCH_TABLE") return [[]];
    throw error;
  });
}

export function createHomeKpiArchive({ loadDb = () => import("../profile/auth.js") } = {}) {
  let ready;
  async function pool() {
    const db = await loadDb();
    if (db.dbMode() !== "mysql") throw new Error("星脉 ERP 日报数据库不可用");
    const connection = await db.getPool();
    ready ??= connection.query(schema).catch(error => {
      ready = null;
      throw error;
    });
    await ready;
    return connection;
  }

  async function readRange(from, to) {
    const db = await pool();
    const [saved] = await db.query(
      `SELECT CAST(report_day AS CHAR) AS day, payload FROM home_erp_kpi_archive
        WHERE report_day BETWEEN ? AND ? OR report_day = ?`,
      [from, to, DIRECTORY_DAY]
    );
    const days = new Map(await Promise.all(saved.map(async row =>
      [row.day, JSON.parse((await unzip(row.payload)).toString("utf8"))]
    )));
    const names = days.get(DIRECTORY_DAY)?.names ?? {};
    days.delete(DIRECTORY_DAY);

    const missing = ymdList(from, to).filter(day => !days.has(day));
    if (!missing.length) return { names, days };
    // The data center collects this channel snapshot directly from Xingmai ERP.
    const [channel] = await optionalArchive(db.query(
      "SELECT report_day AS day, payload FROM data_bi_archive WHERE dataset = 'channel' AND report_day IN (?)",
      [missing]
    ));
    for (const row of channel) {
      const data = JSON.parse((await unzip(row.payload)).toString("utf8"));
      if (Array.isArray(data.list)) days.set(row.day, { channelRows: data.list });
    }
    const remaining = missing.filter(day => !days.has(day));
    if (!remaining.length) return { names, days };

    const [legacy] = await optionalArchive(db.query(
      `SELECT CAST(d.day AS CHAR) AS day, d.shop_id AS shopId, d.shop_name AS shopName,
              d.pay_amount AS payAmount, d.refund_amount AS refundAmount,
              d.order_count AS orderCount, d.net_order_count AS netOrderCount,
              d.total_promotion_cost AS totalPromotionCost, d.profit,
              d.invalid_amount AS invalidAmount, d.net_sales AS netSales
         FROM data_erp_shop_days d
        WHERE d.day IN (?)
        ORDER BY d.day, d.pulled_at`,
      [remaining]
    ));
    const grouped = new Map();
    for (const { day, ...row } of legacy) {
      if (!grouped.has(day)) grouped.set(day, new Map());
      grouped.get(day).set(String(row.shopId), row);
    }
    for (const [day, rows] of grouped) {
      days.set(day, { records: [...rows.values()], legacy: true });
    }
    return { names, days };
  }

  return {
    readRange,
    async inventory() {
      const [rows] = await (await pool()).query(
        "SELECT CAST(report_day AS CHAR) AS day, saved_at FROM home_erp_kpi_archive"
      );
      return new Map(rows.map(row => [row.day, Number(row.saved_at)]));
    },
    async directory() {
      const [rows] = await (await pool()).query(
        "SELECT payload FROM home_erp_kpi_archive WHERE report_day = ?", [DIRECTORY_DAY]
      );
      return rows[0] ? JSON.parse((await unzip(rows[0].payload)).toString("utf8")) : null;
    },
    async save(day, data, savedAt) {
      const payload = await zip(JSON.stringify(data));
      await (await pool()).query(
        `INSERT INTO home_erp_kpi_archive (report_day, payload, saved_at) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
           payload = IF(VALUES(saved_at) >= saved_at, VALUES(payload), payload),
           saved_at = GREATEST(saved_at, VALUES(saved_at))`,
        [day, payload, savedAt]
      );
    }
  };
}

export function homeKpiCollectionDays(today) {
  const yearStart = today.slice(0, 4) + "-01-01";
  const width = ymdList(yearStart, today).length;
  // Include the preceding equal-length comparison for the annual preset.
  return ymdList(shiftYmd(yearStart, -Math.max(width, 62)), today).reverse();
}

export function createHomeKpiCollector({ archive, loadDirectory, collectDay, now = () => new Date() }) {
  const requested = new Set();
  const retries = new Map();
  let active;

  function queue(days) {
    for (const day of days) {
      if (requested.size >= 366) break;
      requested.add(day);
    }
  }

  async function tick() {
    const stamp = now();
    const time = stamp.getTime();
    const today = shanghaiYmd(0, stamp);
    const normal = homeKpiCollectionDays(today);
    const inventory = await archive.inventory();
    let directory = await archive.directory();
    if (!directory || time - (inventory.get(DIRECTORY_DAY) ?? 0) >= 60 * MINUTE) {
      const names = await loadDirectory().catch(error => {
        if (!directory) throw error;
        return null;
      });
      if (names && Object.keys(names).length) {
        directory = { names };
        await archive.save(DIRECTORY_DAY, directory, time);
      }
    }
    if (!directory) throw new Error("星脉 ERP 店铺目录为空");
    const shopIds = Object.keys(directory.names);

    for (const day of requested) {
      if (inventory.has(day)) requested.delete(day);
    }
    const days = new Set([normal[1], normal[2], normal[0], ...requested, ...normal]);
    const recent = new Map([[normal[0], 5 * MINUTE], [normal[1], 30 * MINUTE], [normal[2], 60 * MINUTE]]);
    const due = [...days].filter(day => {
      const lastSaved = inventory.get(day);
      return (retries.get(day) ?? 0) <= time &&
        (lastSaved == null || (recent.has(day) && time - lastSaved >= recent.get(day)));
    }).slice(0, 12);
    for (const day of due) {
      try {
        const startedAt = now().getTime();
        const records = await collectDay(day, shopIds);
        await archive.save(day, { records }, startedAt);
        retries.delete(day);
        requested.delete(day);
      } catch (error) {
        retries.set(day, now().getTime() + (recent.has(day) ? MINUTE : 15 * MINUTE));
        console.warn("[home-erp-archive] 日报稍后重试", day, error.statusCode || error.code || "", error.message);
      }
      await sleep(350);
    }
  }

  return {
    queue,
    run() {
      active ??= tick().finally(() => { active = null; });
      return active;
    }
  };
}
