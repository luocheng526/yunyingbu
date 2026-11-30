import { readFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { dbMode, getPool } from "../profile/auth.js";
import { businessTime, changes, httpError } from "./competition-domain.js";
import { jdLinkSku, jdProductLink } from "./competition-jd.js";
import { nextBrowserScheduleRun } from "./competition-browser-schedule.js";

const schemaFile = new URL("./competition-schema.sql", import.meta.url);
const monitoredProduct = "JSON_EXTRACT(p.payload,'$.archivedAt') IS NULL";
let ready;

async function connectionPool() {
  if (dbMode() !== "mysql") throw httpError("竞争监控需要 MySQL 存储", 503);
  const pool = await getPool();
  ready ??= (async () => {
    const schema = await readFile(schemaFile, "utf8");
    for (const statement of schema.split(";").map(part => part.trim()).filter(Boolean)) {
      await pool.query(statement);
    }
  })().catch(error => { ready = undefined; throw error; });
  await ready;
  return pool;
}

async function query(sql, values = [], connection) {
  const [rows] = await (connection || await connectionPool()).execute(sql, values);
  return rows;
}

function unpack(row) {
  if (!row) return null;
  const { payload, ...fields } = row;
  return { ...(typeof payload === "string" ? JSON.parse(payload) : payload), ...fields };
}

async function transaction(write, connection) {
  const conn = connection || await (await connectionPool()).getConnection();
  try {
    await conn.beginTransaction();
    const result = await write(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    if (!connection) conn.release();
  }
}

async function one(sql, values, connection) {
  return unpack((await query(sql, values, connection))[0]);
}

async function many(sql, values) {
  return (await query(sql, values)).map(unpack);
}

export async function locked(key, run, waitSeconds = 0) {
  const conn = await (await connectionPool()).getConnection();
  const name = createHash("sha256").update("competition:" + key).digest("hex");
  let acquired = false;
  try {
    const [rows] = await conn.execute("SELECT GET_LOCK(?, ?) AS acquired", [name, waitSeconds]);
    acquired = Number(rows[0]?.acquired) === 1;
    if (!acquired) return null;
    return await run(conn);
  } finally {
    if (acquired) {
      try { await conn.execute("SELECT RELEASE_LOCK(?)", [name]); }
      catch { conn.destroy(); }
    }
    conn.release();
  }
}

export async function getProduct(shop, productId) {
  const product = await one(`SELECT p.* FROM competition_products p WHERE p.shop_id=? AND p.id=? AND ${monitoredProduct}`, [shop, productId]);
  if (!product) throw httpError("监测商品不存在", 404);
  return product;
}

export function listProducts(shop) {
  return many(`SELECT p.* FROM competition_products p WHERE p.shop_id=? AND ${monitoredProduct} ORDER BY p.id DESC`, [shop]);
}

export async function saveProduct(shop, product, productId = null) {
  try {
    if (productId) {
      await query(`UPDATE competition_products p SET payload=? WHERE p.shop_id=? AND p.id=? AND ${monitoredProduct}`,
        [JSON.stringify(product), shop, productId]);
      return getProduct(shop, productId);
    }
    const key = product.erpId ? JSON.stringify([product.erpId, product.sku]) : null;
    const result = await query("INSERT INTO competition_products (shop_id,erp_key,payload) VALUES (?,?,?)",
      [shop, key && createHash("sha256").update(key).digest("hex"), JSON.stringify(product)]);
    return getProduct(shop, result.insertId);
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw httpError("这件 ERP 商品的该规格已加入监测", 409);
    throw error;
  }
}

export async function archiveProduct(shop, productId) {
  await transaction(async conn => {
    const result = await query(`
      UPDATE competition_products p SET erp_key=NULL, payload=JSON_SET(payload,'$.archivedAt',?)
      WHERE p.shop_id=? AND p.id=? AND ${monitoredProduct}
    `, [new Date().toISOString(), shop, productId], conn);
    if (!result.affectedRows) throw httpError("监测商品不存在", 404);
    await query("UPDATE competition_items SET active=FALSE WHERE product_id=? AND active=TRUE", [productId], conn);
  });
}

export function getItem(productId, itemId) {
  return one("SELECT * FROM competition_items WHERE product_id=? AND id=?", [productId, itemId]);
}

export async function saveItem(productId, item, itemId = null) {
  const { identity, active, ...payload } = item;
  try {
    return await transaction(async conn => {
      const product = await one(`SELECT p.id FROM competition_products p WHERE p.id=? AND ${monitoredProduct} FOR UPDATE`,
        [productId], conn);
      if (!product) throw httpError("监测商品不存在", 404);
      if (itemId) {
        const constants = [productId, itemId];
        const previous = await one("SELECT * FROM competition_items WHERE product_id=? AND id=? FOR UPDATE", constants, conn);
        if (!previous) throw httpError("竞品不存在", 404);
        if (previous.platform !== item.platform || previous.sku !== item.sku ||
            (previous.url && previous.url !== item.url) || (previous.externalId && previous.externalId !== item.externalId)) {
          throw httpError("更换监测规格或已绑定的商品请新增竞品");
        }
        const updated = previous.imageUrl ? { ...payload, imageUrl: previous.imageUrl } : payload;
        await query("UPDATE competition_items SET payload=?,active=?,identity_key=? WHERE product_id=? AND id=?",
          [JSON.stringify(updated), active, identity, ...constants], conn);
        return { ...updated, id: itemId, product_id: productId, active };
      }
      const result = await query("INSERT INTO competition_items (product_id,identity_key,active,payload) VALUES (?,?,?,?)",
        [productId, identity, active, JSON.stringify(payload)], conn);
      return { ...payload, id: result.insertId, product_id: productId, active: Number(active) };
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw httpError("该竞品规格已存在", 409);
    throw error;
  }
}

export async function saveJdMainImage(productId, itemId, productLink, imageUrl) {
  await query(`
    UPDATE competition_items SET payload=JSON_SET(payload,'$.imageUrl',?)
    WHERE product_id=? AND id=? AND active=TRUE AND JSON_UNQUOTE(JSON_EXTRACT(payload,'$.url'))=?
  `, [imageUrl, productId, itemId, productLink]);
}

async function writeQuote(conn, product, item, quote, now, runId, expectedUrl = null) {
    const currentItem = await one("SELECT * FROM competition_items WHERE product_id=? AND id=? FOR UPDATE",
      [product.id, item.id], conn);
    if (!currentItem?.active) throw httpError("竞品已暂停监测", 409);
    if (expectedUrl && jdProductLink(currentItem.url)?.href !== expectedUrl) throw httpError("竞品链接已变化", 409);
    if (runId) {
      const known = await one("SELECT * FROM competition_quotes WHERE item_id=? AND run_id=?", [item.id, runId], conn);
      if (known) return known;
    }
    const previous = await one("SELECT * FROM competition_quotes WHERE item_id=? AND success=TRUE ORDER BY id DESC LIMIT 1",
      [item.id], conn);
    const businessDay = businessTime(now).day;
    const timestamp = now.toISOString();
    const result = await query(
      "INSERT INTO competition_quotes (item_id,run_id,business_day,captured_at,success,payload) VALUES (?,?,?,?,?,?)",
      [item.id, runId, businessDay, timestamp, !quote.error, JSON.stringify(quote)], conn);
    for (const alert of changes(product, currentItem, previous, quote)) {
      await query("INSERT INTO competition_alerts (quote_id,item_id,business_day,kind,payload) VALUES (?,?,?,?,?)",
        [result.insertId, item.id, businessDay, alert.kind, JSON.stringify(alert)], conn);
    }
    return { id: result.insertId, item_id: item.id, captured_at: timestamp, ...quote };
}

export function recordQuote(product, item, quote, now = new Date(), runId = null) {
  return transaction(conn => writeQuote(conn, product, item, quote, now, runId));
}

const browserLeaseMs = 120000;
const browserOnlineMs = 90000;
const deviceHash = device => createHash("sha256").update(device).digest("hex");
const browserQueueLock = owner => "browser-quote:" + owner;
const emptyBrowserSchedule = { mode: "disabled", intervalSeconds: null, dailyAt: null, nextRunAt: null };

export async function connectBrowserCollector(owner, device, now = Date.now()) {
  await query(`
    INSERT INTO competition_browser_collectors (owner,device_hash,last_seen) VALUES (?,?,?)
    ON DUPLICATE KEY UPDATE device_hash=?,last_seen=?
  `, [owner, deviceHash(device), now, deviceHash(device), now]);
}

export async function browserCollectorStatus(owner, now = Date.now()) {
  const collector = await one("SELECT last_seen FROM competition_browser_collectors WHERE owner=?", [owner]);
  return { connected: Boolean(collector), online: Boolean(collector && now - Number(collector.last_seen) < browserOnlineMs) };
}

export async function browserSchedule(owner, shop) {
  const row = await one(`
    SELECT mode,interval_seconds AS intervalSeconds,daily_at AS dailyAt,next_run_at AS nextRunAt
    FROM competition_browser_schedules WHERE owner=? AND shop_id=?
  `, [owner, shop]);
  return row ? { ...row, nextRunAt: row.nextRunAt == null ? null : Number(row.nextRunAt) } : emptyBrowserSchedule;
}

export async function saveBrowserSchedule(owner, shop, schedule, now = Date.now()) {
  const { mode, intervalSeconds, dailyAt } = schedule;
  const nextRunAt = nextBrowserScheduleRun(schedule, now);
  await query(`
    INSERT INTO competition_browser_schedules (owner,shop_id,mode,interval_seconds,daily_at,next_run_at)
    VALUES (?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE mode=?,interval_seconds=?,daily_at=?,next_run_at=?
  `, [owner, shop, mode, intervalSeconds, dailyAt, nextRunAt, mode, intervalSeconds, dailyAt, nextRunAt]);
  return { ...schedule, nextRunAt };
}

const jobIdentity = ({ item_id, sku, url }) => JSON.stringify([item_id, sku, url]);

async function insertBrowserQuotes(conn, owner, shop, jobs, now) {
  for (let offset = 0; offset < jobs.length; offset += 100) {
    const batch = jobs.slice(offset, offset + 100);
    await query(`
      INSERT INTO competition_browser_jobs (id,owner,shop_id,product_id,item_id,sku,url,status,created_at)
      VALUES ${batch.map(() => "(?,?,?,?,?,?,?,'queued',?)").join(",")}
    `, batch.flatMap(job => [job.id, owner, shop, job.product_id, job.item_id, job.sku, job.url, now]), conn);
  }
}

async function queueDueBrowserRounds(conn, owner, shopIds, now) {
  const places = shopIds.map(() => "?").join(",");
  const due = await query(`
    SELECT shop_id,mode,interval_seconds AS intervalSeconds,daily_at AS dailyAt
    FROM competition_browser_schedules
    WHERE owner=? AND next_run_at<=? AND shop_id IN (${places}) FOR UPDATE
  `, [owner, now, ...shopIds], conn);
  for (const schedule of due) {
    const shop = schedule.shop_id;
    const items = await query(`
      SELECT i.* FROM competition_items i
      JOIN competition_products p ON p.id=i.product_id WHERE p.shop_id=? AND i.active=TRUE AND ${monitoredProduct}
    `, [shop], conn);
    const pending = await query(`
      SELECT item_id,sku,url FROM competition_browser_jobs
      WHERE owner=? AND shop_id=? AND status IN ('queued','leased')
    `, [owner, shop], conn);
    const queued = new Set(pending.map(jobIdentity));
    const jobs = [];
    for (const row of items) {
      const item = unpack(row);
      const link = jdProductLink(item.url);
      const sku = link && jdLinkSku(link);
      if (!/^\d{5,20}$/.test(sku) || (/^\d{5,20}$/.test(item.externalId) && sku !== item.externalId)) continue;
      const job = { item_id: item.id, product_id: item.product_id, sku, url: link.href };
      if (!queued.has(jobIdentity(job))) jobs.push({ ...job, id: randomUUID() });
    }
    await insertBrowserQuotes(conn, owner, shop, jobs, now);
    await query("UPDATE competition_browser_schedules SET next_run_at=? WHERE owner=? AND shop_id=?",
      [nextBrowserScheduleRun(schedule, now), owner, shop], conn);
  }
}

export async function enqueueBrowserQuote(owner, shop, product, item, link, now = Date.now()) {
  const jobId = await locked(browserQueueLock(owner), async conn => {
    const existing = await one(`
      SELECT id FROM competition_browser_jobs
      WHERE owner=? AND shop_id=? AND item_id=? AND sku=? AND url=? AND status IN ('queued','leased')
      ORDER BY created_at DESC LIMIT 1
    `, [owner, shop, item.id, link.sku, link.url], conn);
    if (existing) return existing.id;
    const id = randomUUID();
    await insertBrowserQuotes(conn, owner, shop, [{ id, product_id: product.id, item_id: item.id, ...link }], now);
    return id;
  }, 2);
  if (!jobId) throw httpError("该竞品正在提交取价任务", 409);
  return jobId;
}

export async function browserJobStatus(owner, id, shopIds) {
  const job = await one(`
    SELECT j.shop_id,j.status,j.listed,j.error,(${monitoredProduct}) AS monitored
    FROM competition_browser_jobs j JOIN competition_products p ON p.id=j.product_id
    WHERE j.owner=? AND j.id=?
  `, [owner, id]);
  if (!job || !shopIds.includes(String(job.shop_id))) throw httpError("取价任务不存在", 404);
  if (!job.monitored && ["queued", "leased"].includes(job.status)) {
    return { status: "failed", listed: null, error: "自家商品已移出监测" };
  }
  return { status: job.status, listed: job.listed, error: job.error };
}

async function verifyBrowserCollector(conn, owner, device, now) {
  const registered = await one("SELECT device_hash FROM competition_browser_collectors WHERE owner=? FOR UPDATE", [owner], conn);
  if (!registered || registered.device_hash !== deviceHash(device)) throw httpError("请重新连接当前甄选未来账号", 403);
  await query("UPDATE competition_browser_collectors SET last_seen=? WHERE owner=?", [now, owner], conn);
}

export async function claimBrowserQuote(owner, device, shopIds, now = Date.now()) {
  return locked(browserQueueLock(owner), connection => transaction(async conn => {
    await verifyBrowserCollector(conn, owner, device, now);
    if (!shopIds.length) return null;
    await queueDueBrowserRounds(conn, owner, shopIds, now);
    const places = shopIds.map(() => "?").join(",");
    const job = await one(`
      SELECT j.id,j.sku,j.url FROM competition_browser_jobs j
      WHERE j.owner=? AND j.shop_id IN (${places}) AND (j.status='queued' OR (j.status='leased' AND j.lease_until<?))
        AND EXISTS (SELECT 1 FROM competition_products p WHERE p.id=j.product_id AND ${monitoredProduct})
      ORDER BY j.created_at,j.id LIMIT 1 FOR UPDATE
    `, [owner, ...shopIds, now], conn);
    if (!job) return null;
    const lease = randomUUID();
    await query("UPDATE competition_browser_jobs SET status='leased',lease_until=?,lease_key=? WHERE id=?",
      [now + browserLeaseMs, lease, job.id], conn);
    return { ...job, lease };
  }, connection));
}

export async function finishBrowserQuote(owner, device, shopIds, result, now = Date.now()) {
  return transaction(async conn => {
    await verifyBrowserCollector(conn, owner, device, now);
    const job = await one("SELECT * FROM competition_browser_jobs WHERE owner=? AND id=? FOR UPDATE", [owner, result.id], conn);
    if (!job || !shopIds.includes(String(job.shop_id))) throw httpError("取价任务不存在或权限已变化", 404);
    if (job.lease_key !== result.lease || job.sku !== result.sku) throw httpError("取价任务已变化", 409);
    if (job.status === "success" || job.status === "failed") return { status: job.status };
    if (job.status !== "leased" || Number(job.lease_until) < now) throw httpError("取价任务已超时", 409);
    const product = await one(`SELECT p.* FROM competition_products p WHERE p.shop_id=? AND p.id=? AND ${monitoredProduct}`, [job.shop_id, job.product_id], conn);
    let status = result.quote.error ? "failed" : "success";
    let error = result.quote.error ?? null;
    try {
      if (!product) throw httpError("监测商品不存在", 404);
      await writeQuote(conn, product, { id: job.item_id }, result.quote, new Date(now), null, job.url);
    } catch (failure) {
      if (failure.status !== 404 && failure.status !== 409) throw failure;
      status = "failed";
      error = failure.message;
    }
    await query("UPDATE competition_browser_jobs SET status=?,listed=?,error=? WHERE id=?",
      [status, status === "success" ? result.quote.listed : null, error, job.id], conn);
    return { status };
  });
}

export async function itemHistory(shop, from, to, productId = null) {
  const products = productId ? [await getProduct(shop, productId)] : await listProducts(shop);
  const where = ` WHERE p.shop_id=? AND ${monitoredProduct} ` + (productId ? "AND p.id=? " : "");
  const values = productId ? [shop, productId] : [shop];
  const itemsJoin = " FROM competition_items i JOIN competition_products p ON p.id=i.product_id ";
  const historyJoin = " JOIN competition_items i ON i.id=d.item_id JOIN competition_products p ON p.id=i.product_id ";
  const range = "AND d.business_day BETWEEN ? AND ? ";
  const [items, quotes, alerts, latest] = await Promise.all([
    many("SELECT i.*" + itemsJoin + where + "ORDER BY i.id DESC", values),
    many("SELECT d.* FROM competition_quotes d" + historyJoin + where + range + "ORDER BY d.id DESC", [...values, from, to]),
    many("SELECT d.* FROM competition_alerts d" + historyJoin + where + range + "ORDER BY d.id DESC", [...values, from, to]),
    many("SELECT q.*" + itemsJoin + "JOIN competition_quotes q ON q.id=(SELECT MAX(last_q.id) FROM competition_quotes last_q WHERE last_q.item_id=i.id AND last_q.success=TRUE)" + where, values)
  ]);
  return { products, items, quotes, alerts, latest };
}

export async function handleAlerts(shop, ids, actor) {
  const placeholders = ids.map(() => "?").join(",");
  const result = await query(
    "UPDATE competition_alerts a JOIN competition_items i ON i.id=a.item_id JOIN competition_products p ON p.id=i.product_id " +
    `SET a.handled_at=?, a.handled_by=? WHERE p.shop_id=? AND ${monitoredProduct} AND a.handled_at IS NULL AND a.id IN (${placeholders})`,
    [new Date().toISOString(), actor, shop, ...ids]);
  return result.affectedRows;
}

export async function shopIds() {
  return (await query(`SELECT DISTINCT p.shop_id FROM competition_products p WHERE ${monitoredProduct} ORDER BY p.shop_id`)).map(row => row.shop_id);
}

export async function runByDay(shop, date) {
  return one("SELECT * FROM competition_runs WHERE shop_id=? AND business_day=? AND daily=TRUE", [shop, date]);
}

export async function createRun(shop, date, daily) {
  const result = await query(
    "INSERT INTO competition_runs (shop_id,business_day,daily,created_at) VALUES (?,?,?,?)",
    [shop, date, daily ? true : null, new Date().toISOString()]);
  return { id: result.insertId, status: "running" };
}

export async function finishRun(run) {
  await query("UPDATE competition_runs SET status='complete' WHERE id=?", [run.id]);
}

export async function dailyReport(shop, date) {
  const saved = await one("SELECT payload, generated_at FROM competition_reports WHERE shop_id=? AND business_day=?", [shop, date]);
  return saved || itemHistory(shop, date, date);
}

export async function freezeReport(shop, date) {
  const existing = await one("SELECT payload, generated_at FROM competition_reports WHERE shop_id=? AND business_day=?", [shop, date]);
  if (existing) return existing;
  const data = await itemHistory(shop, date, date);
  const now = new Date().toISOString();
  await query("INSERT INTO competition_reports (shop_id,business_day,generated_at,payload) VALUES (?,?,?,?)",
    [shop, date, now, JSON.stringify(data)]);
  return { ...data, generated_at: now };
}

export async function delivered(shop, date, person) {
  return Boolean(await one(
    "SELECT state FROM competition_deliveries WHERE shop_id=? AND business_day=? AND person_id=?", [shop,date,person]));
}

export async function markDelivery(shop, date, person, status, taskId = null) {
  const now = new Date().toISOString();
  const accepted = taskId == null ? null : String(taskId);
  await query("INSERT INTO competition_deliveries (shop_id,business_day,person_id,state,updated_at,accepted_task_id) VALUES (?,?,?,?,?,?) " +
    "ON DUPLICATE KEY UPDATE state=?,updated_at=?,accepted_task_id=?", [shop, date, person, status, now, accepted, status, now, accepted]);
}
