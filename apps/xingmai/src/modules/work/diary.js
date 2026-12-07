/* 工作汇报店铺日报。 */
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { dbMode, getPool, query } from "../profile/auth.js";
import { record, records, scopedDiaryRecord, writeRecord } from "./center-db.js";
import { usesDesktopReminders } from './desktop-notices.js';
import { listGrants, listPeople, listShops, hydratePeopleRoster } from "../people/store.js";
import { hydrateOrgStores } from "../people/org-board.js";
import { savedAttendance, syncAttendanceSnapshot } from "./attendance-snapshot.js";
import {
  claimReminder,
  confirmedBinds,
  dingUserOf,
  dingPublic,
  discoverAgent,
  inRemindWindow,
  probeAttendance,
  readyDing,
  releaseReminder,
  resetDingStore,
  saveAppConfig,
  saveBinds,
  sendTaskNotice,
  sendWorkNotice,
  workLink,
  shanghaiNow,
  syncBinds
} from "./dingtalk.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);
const POSITIONS = ["运营", "助理", "店长", "主管", "经理", "总监", "储备"];
const PERSONAL = "__personal__";
const MAX_CATALOG_NODES = 80;
const CUSTOM_FIELD_PREFIX = "custom-";
const CATALOG_KIND = "diary-catalog";

const DEFAULT_NODES = [
  { id: "goods", kind: "section", parent: "", name: "商品与评价", enabled: true },
  { id: "ops", kind: "section", parent: "", name: "活动与库存", enabled: true },
  { id: "orders", kind: "section", parent: "", name: "订单处置", enabled: true },
  { id: "other", kind: "section", parent: "", name: "其他与备注", enabled: true },
  { id: "products", kind: "lane", parent: "goods", name: "商品维护", enabled: true },
  { id: "上品", kind: "metric", parent: "products", name: "上品", enabled: true },
  { id: "优化", kind: "metric", parent: "products", name: "优化商品数", unit: "款", enabled: true },
  { id: "新增SPU", kind: "metric", parent: "products", name: "新增SPU", unit: "个", enabled: true },
  { id: "新增单品", kind: "metric", parent: "products", name: "新增单品", unit: "个", enabled: true },
  { id: "reviews", kind: "lane", parent: "goods", name: "评价与热销", enabled: true },
  { id: "评价合并", kind: "metric", parent: "reviews", name: "评价合并", enabled: true },
  { id: "差评整改", kind: "metric", parent: "reviews", name: "差评整改", enabled: true },
  { id: "评价数", kind: "metric", parent: "reviews", name: "找到的评价数", unit: "条", enabled: true },
  { id: "穿热销数量", kind: "metric", parent: "reviews", name: "穿热销数量", unit: "个", enabled: true },
  { id: "campaign", kind: "lane", parent: "ops", name: "活动提报", enabled: true },
  { id: "报名活动", kind: "metric", parent: "campaign", name: "报名活动", enabled: true },
  { id: "一键低价商品", kind: "metric", parent: "campaign", name: "一键低价商品", enabled: true },
  { id: "新增活动提报", kind: "metric", parent: "campaign", name: "新增活动提报", enabled: true },
  { id: "stock", kind: "lane", parent: "ops", name: "仓储库存", enabled: true },
  { id: "新增入仓量", kind: "metric", parent: "stock", name: "新增入仓量", enabled: true },
  { id: "库存调整", kind: "metric", parent: "stock", name: "库存调整", enabled: true },
  { id: "exceptions", kind: "lane", parent: "orders", name: "订单跟进", enabled: true },
  { id: "即将超时订单", kind: "metric", parent: "exceptions", name: "即将超时订单", unit: "单", enabled: true },
  { id: "违约单处置记录", kind: "metric", parent: "exceptions", name: "违约单处置记录", unit: "份", enabled: true },
  { id: "misc", kind: "lane", parent: "other", name: "其他工作", enabled: true },
  { id: "开直播", kind: "extra", parent: "misc", name: "开直播", enabled: true },
  { id: "做短视频", kind: "extra", parent: "misc", name: "做短视频", enabled: true },
  { id: "活动复盘", kind: "extra", parent: "misc", name: "活动复盘", enabled: true },
  { id: "商品素材管理", kind: "extra", parent: "misc", name: "商品素材管理", enabled: true },
  { id: "主图", kind: "choice", parent: "优化", name: "主图", enabled: true },
  { id: "详情", kind: "choice", parent: "优化", name: "详情", enabled: true },
  { id: "标题", kind: "choice", parent: "优化", name: "标题", enabled: true },
  { id: "SKU名", kind: "choice", parent: "优化", name: "SKU名", enabled: true },
  { id: "商品素材", kind: "choice", parent: "优化", name: "商品素材", enabled: true },
  { id: "短标题", kind: "choice", parent: "优化", name: "短标题", enabled: true },
  { id: "商品属性", kind: "choice", parent: "优化", name: "商品属性", enabled: true },
  { id: "主图视频", kind: "choice", parent: "优化", name: "主图视频", enabled: true },
  { id: "详情视频", kind: "choice", parent: "优化", name: "详情视频", enabled: true },
  { id: "问答", kind: "choice", parent: "优化", name: "问答", enabled: true },
  { id: "备注", kind: "note", parent: "misc", name: "备注", enabled: true }
];

let ready = false;
let catalog = { revision: 1, nodes: cloneNodes(DEFAULT_NODES) };
let catalogWrites = Promise.resolve();
let policy = {
  revision: 1,
  positions: ["运营", "助理"],
  delivery: { revision: 1, useSchedule: false, useLeave: false, remind: false, remindAt: "18:00", operatorPersonId: 0 }
};
let reports = new Map();
let images = new Map();
let rests = new Map();
let rosterReader = async () => ({
  memberDept() {
    return "";
  },
  templateFilled() {
    return false;
  },
  templateLabels() {
    return [];
  },
  deptName() {
    return "";
  }
});

function cloneNodes(list) {
  return (Array.isArray(list) ? list : []).map((node) => ({
    id: String(node.id || ""),
    kind: String(node.kind || ""),
    parent: String(node.parent || ""),
    name: String(node.name || ""),
    unit: String(node.unit || ""),
    ...(node.deleted ? { deleted: true } : {}),
    enabled: !node.deleted && node.enabled !== false
  }));
}

function nowStamp() {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

export function todayShanghai() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
}

export function bindRoster(reader) {
  rosterReader = reader;
}

export function resetDiaryStore() {
  resetOrgMemo();
  resetDingStore();
  ready = false;
  catalog = { revision: 1, nodes: cloneNodes(DEFAULT_NODES) };
  catalogWrites = Promise.resolve();
  policy = {
    revision: 1,
    positions: ["运营", "助理"],
    delivery: { revision: 1, useSchedule: false, useLeave: false, remind: false, remindAt: "18:00", operatorPersonId: 0 }
  };
  reports = new Map();
  images = new Map();
  rests = new Map();
}

function reportKey(personId, date, shopKey) {
  return `${Number(personId)}|${date}|${shopKey}`;
}

function restKey(personId, date) {
  return `${Number(personId)}|${date}`;
}

function parseDate(raw, { allowFuture = false } = {}) {
  const value = String(raw || "").trim();
  if (!DATE_RE.test(value)) {
    return "";
  }
  if (!allowFuture && value > todayShanghai()) {
    return "";
  }
  return value;
}

function legacyCatalog(nodes) {
  const ids = new Set(nodes.map((node) => node.id));
  return ids.has("lane-goods") && !ids.has("上品");
}

function enabledNodes(nodes) {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const enabled = (node) => {
    if (!node || node.enabled === false) {
      return false;
    }
    if (!node.parent) {
      return true;
    }
    return enabled(byId.get(node.parent));
  };
  return nodes.filter(enabled);
}

function publicCatalog() {
  return { revision: catalog.revision, nodes: cloneNodes(catalog.nodes.filter(node => !node.deleted)) };
}

function combinedCatalogLanes(nodes, includeDeleted = false) {
  const byId = new Map(nodes.map(node => [node.id, node]));
  return nodes.flatMap(node => {
    const section = byId.get(node.parent);
    if ((!includeDeleted && node.deleted) || node.kind !== "lane" || section?.kind !== "section" || section.id === "other") return [];
    return [{ id: node.id, sectionId: section.id, section: section.name,
      lane: node.id === "campaign" ? "价格星级" : node.name, enabled: node.enabled && section.enabled }];
  });
}

function combinedCatalogFields(nodes, includeDeleted = false) {
  const lanes = new Map(combinedCatalogLanes(nodes, includeDeleted).map(lane => [lane.id, lane]));
  return nodes.flatMap(node => {
    const lane = lanes.get(node.parent);
    if ((!includeDeleted && node.deleted) || node.kind !== "metric" || !lane) return [];
    if (lane.sectionId === "ops" && !node.id.startsWith(CUSTOM_FIELD_PREFIX) && !["一键低价商品", "新增入仓量"].includes(node.id)) return [];
    if (["新增SPU", "新增单品", "违约单处置记录"].includes(node.id)) return [];
    const fixedName = node.id === "上品";
    const fixedUnit = node.id === "一键低价商品";
    return [{ id: node.id, laneId: lane.id, sectionId: lane.sectionId, section: lane.section, lane: lane.lane,
      name: fixedName ? "新增商品数" : node.name, unit: fixedUnit ? "勾选" : node.unit,
      enabled: node.enabled, fixedName, fixedUnit }];
  });
}

function publicCombinedDiaryFields(source) {
  return { ok: true, revision: source.revision, sourceScope: source.scopeId || "", fields: combinedCatalogFields(source.nodes),
    sections: source.nodes.filter(node => node.kind === "section" && node.enabled && node.id !== "other")
      .map(node => ({ id: node.id, name: node.name })),
    lanes: combinedCatalogLanes(source.nodes) };
}

async function catalogFor(scopes) {
  const saved = await scopedDiaryRecord(CATALOG_KIND, scopes);
  return saved ? { ...saved.catalog, scopeId: saved.scopeId } : catalog;
}

export async function getCombinedDiaryFields(scopes = []) {
  await readyDiary();
  const [source, proofs] = await Promise.all([catalogFor(scopes), productProofTemplate(scopes)]);
  return { ...publicCombinedDiaryFields(source), ...proofs };
}

function publicPolicy() {
  return {
    revision: policy.revision,
    positions: [...policy.positions],
    options: POSITIONS,
    delivery: { ...policy.delivery },
    integration: { app: false, bound: 0, operator: false, agent: false }
  };
}

function personPositions(person) {
  const found = new Set();
  const role = String(person.role || "").trim();
  if (role) {
    found.add(role);
  }
  String(person.seat || "")
    .split("、")
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((item) => found.add(item));
  return found;
}

function positionRequired(person) {
  const have = personPositions(person);
  return policy.positions.some((item) => have.has(item));
}

function grantOpen(grant, day) {
  if (grant.revoked) {
    return false;
  }
  if (grant.endOn && grant.endOn < day) {
    return false;
  }
  if (grant.startOn && grant.startOn > day) {
    return false;
  }
  return true;
}

function expandShop(shop, allShops) {
  if (!shop) {
    return [];
  }
  if (shop.kind !== "店群") {
    return [shop];
  }
  return allShops.filter(
    (item) => item.kind === "店铺" && (item.pack === shop.name || item.bundle === shop.name)
  );
}

let orgMemo = null;
let orgUntil = 0;

export function loadOrg() {
  const now = Date.now();
  if (orgMemo && now < orgUntil) {
    return orgMemo;
  }
  orgUntil = now;
  orgMemo = Promise.all([hydratePeopleRoster(), hydrateOrgStores()])
    .then(() => Promise.all([listPeople(), listShops(), listGrants()]))
    .then(([people, shops, grants]) => ({ people, shops, grants }))
    .catch((error) => {
      orgMemo = null;
      orgUntil = 0;
      throw error;
    });
  return orgMemo;
}

export function resetOrgMemo() {
  orgMemo = null;
  orgUntil = 0;
}

async function orgBundle() {
  const packed = await loadOrg();
  return {
    people: packed.people.filter((person) => person.status !== "离职"),
    shops: packed.shops,
    grants: packed.grants
  };
}

function shopsFor(personId, day, shops, grants) {
  return shopsForPeople(new Set([Number(personId)]), day, shops, grants);
}

function shopsForPeople(personIds, day, shops, grants) {
  const byId = new Map(shops.map((shop) => [Number(shop.id), shop]));
  const seen = new Map();
  grants
    .filter((grant) => personIds.has(Number(grant.personId)) && grantOpen(grant, day))
    .forEach((grant) => {
      expandShop(byId.get(Number(grant.shopId)), shops).forEach((shop) => {
        if (shop.kind === "店铺") {
          seen.set(String(shop.id), { id: String(shop.id), name: shop.name });
        }
      });
    });
  return [...seen.values()];
}

function reportShopsFor(person, date, bundle, scope) {
  if (scope?.reporterId !== String(person.id)) return shopsFor(person.id, date, bundle.shops, bundle.grants);
  return shopsForPeople(new Set(scope.memberIds.map(Number)), date, bundle.shops, bundle.grants);
}

function manages(viewer, target, byId) {
  let cursor = target;
  const seen = new Set();
  while (cursor && cursor.managerId && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    if (Number(cursor.managerId) === Number(viewer.id)) {
      return true;
    }
    cursor = byId.get(Number(cursor.managerId));
  }
  return false;
}

function leaderShopIds(viewer, day, shops, grants) {
  const ids = new Set();
  grants
    .filter(
      (grant) =>
        Number(grant.personId) === Number(viewer.id) &&
        grantOpen(grant, day) &&
        ["主管", "经理", "店长", "总监"].includes(String(grant.role || ""))
    )
    .forEach((grant) => {
      const shop = shops.find((item) => Number(item.id) === Number(grant.shopId));
      expandShop(shop, shops).forEach((item) => {
        if (item.kind === "店铺") {
          ids.add(String(item.id));
        }
      });
    });
  return ids;
}

function isLeader(viewer, admin, people, shops, grants, day) {
  if (admin) {
    return true;
  }
  if (people.some((person) => Number(person.managerId) === Number(viewer.id))) {
    return true;
  }
  return leaderShopIds(viewer, day, shops, grants).size > 0;
}

async function ensureTables() {
  await query(
    `CREATE TABLE IF NOT EXISTS work_report_diary_meta (
      meta_key VARCHAR(32) NOT NULL PRIMARY KEY,
      body MEDIUMTEXT NOT NULL,
      updated_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );
  await query(
    `CREATE TABLE IF NOT EXISTS work_report_diary (
      person_id INT NOT NULL,
      work_date CHAR(10) NOT NULL,
      shop_key VARCHAR(64) NOT NULL,
      status VARCHAR(16) NOT NULL,
      revision INT NOT NULL,
      payload MEDIUMTEXT NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      PRIMARY KEY (person_id, work_date, shop_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );
  await query(
    `CREATE TABLE IF NOT EXISTS work_report_diary_images (
      id VARCHAR(40) NOT NULL PRIMARY KEY,
      person_id INT NOT NULL,
      work_date CHAR(10) NOT NULL,
      shop_key VARCHAR(64) NOT NULL,
      field_key VARCHAR(64) NOT NULL,
      name VARCHAR(200) NOT NULL,
      mime VARCHAR(40) NOT NULL,
      data MEDIUMTEXT NOT NULL,
      created_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );
  await query(
    `CREATE TABLE IF NOT EXISTS work_report_diary_rest (
      person_id INT NOT NULL,
      work_date CHAR(10) NOT NULL,
      rest TINYINT NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      PRIMARY KEY (person_id, work_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
  );
}

async function hydrateMysql() {
  const [metaRows] = await query("SELECT meta_key, body FROM work_report_diary_meta");
  for (const row of metaRows) {
    let body = null;
    try {
      body = JSON.parse(row.body || "null");
    } catch {
      body = null;
    }
    if (row.meta_key === "catalog" && body?.nodes) {
      catalog = { revision: Number(body.revision) || 1, nodes: cloneNodes(body.nodes) };
    }
    if (row.meta_key === "policy" && body) {
      policy = {
        revision: Number(body.revision) || 1,
        positions: Array.isArray(body.positions) ? body.positions.map((item) => String(item)) : ["运营", "助理"],
        delivery: {
          revision: Number(body.delivery?.revision) || 1,
          useSchedule: Boolean(body.delivery?.useSchedule),
          useLeave: Boolean(body.delivery?.useLeave),
          remind: Boolean(body.delivery?.remind),
          remindAt: String(body.delivery?.remindAt || "18:00"),
          operatorPersonId: Number(body.delivery?.operatorPersonId) || 0
        }
      };
    }
  }
  reports = new Map();
  const [reportRows] = await query(
    "SELECT person_id, work_date, shop_key, status, revision, payload FROM work_report_diary"
  );
  for (const row of reportRows) {
    let payload = {};
    try {
      payload = JSON.parse(row.payload || "{}");
    } catch {
      payload = {};
    }
    reports.set(reportKey(row.person_id, row.work_date, row.shop_key), {
      personId: Number(row.person_id),
      date: String(row.work_date),
      shopKey: String(row.shop_key),
      status: String(row.status || "草稿"),
      revision: Number(row.revision) || 1,
      items: payload.items || {},
      extra: payload.extra || [],
      notes: payload.notes || "",
      proofs: payload.proofs || {},
      catalogScopes: payload.catalogScopes || []
    });
  }
  images = new Map();
  const [imageRows] = await query(
    "SELECT id, person_id, work_date, shop_key, field_key, name, mime FROM work_report_diary_images"
  );
  for (const row of imageRows) {
    images.set(String(row.id), {
      id: String(row.id),
      personId: Number(row.person_id),
      date: String(row.work_date),
      shopKey: String(row.shop_key),
      fieldKey: String(row.field_key),
      name: String(row.name || ""),
      mime: String(row.mime || ""),
      data: "",
      loaded: false
    });
  }
  rests = new Map();
  const [restRows] = await query("SELECT person_id, work_date, rest FROM work_report_diary_rest");
  for (const row of restRows) {
    if (Number(row.rest)) {
      rests.set(restKey(row.person_id, row.work_date), true);
    }
  }
}

export async function readyDiary() {
  if (ready) {
    return;
  }
  if (dbMode() === "mysql") {
    await ensureTables();
    await hydrateMysql();
    await readyDing();
  }
  if (legacyCatalog(catalog.nodes)) {
    catalog = { revision: Number(catalog.revision || 1) + 1, nodes: cloneNodes(DEFAULT_NODES) };
    await saveMeta("catalog", catalog);
  }
  ready = true;
}

function fail(statusCode, error) {
  return { ok: false, statusCode, error };
}

function sharedLabels(labels) {
  const names = new Set(catalog.nodes.filter((node) => !node.deleted && node.kind === "metric").map((node) => node.name));
  return (labels || []).map((item) => String(item || "").trim()).filter((item) => item && names.has(item));
}

function reportsByPersonOn(date) {
  const map = new Map();
  for (const row of reports.values()) {
    if (row.date !== date || row.shopKey === PERSONAL) {
      continue;
    }
    const id = Number(row.personId);
    const list = map.get(id);
    if (list) {
      list.push(row);
    } else {
      map.set(id, [row]);
    }
  }
  return map;
}

function attendanceRequest(date, people) {
  const { useSchedule, useLeave, operatorPersonId } = policy.delivery;
  return { date, people, useSchedule, useLeave, operatorPersonId };
}

export async function syncDiaryAttendance(date) {
  await readyDiary();
  if ((!policy.delivery.useSchedule && !policy.delivery.useLeave) || !dingPublic().app) return;
  let bundle;
  const loadPeople = async () => (bundle ??= await orgBundle()).people;
  await syncAttendanceSnapshot(attendanceRequest(date), { loadPeople });
  const yesterday = shiftDate(date, -1);
  await syncAttendanceSnapshot(attendanceRequest(yesterday), { loadPeople, retryOnly: true });
}

export async function obligationBundle(date) {
  await readyDiary();
  const bundle = await orgBundle();
  const attendance = await savedAttendance(attendanceRequest(date, bundle.people));
  return { bundle, reportsByPerson: reportsByPersonOn(date), attendance };
}

export async function diaryObligation({ person, date, onRoster, templateFilled, templateLabels, bundle, reportsByPerson, attendance }) {
  await readyDiary();
  const packed = bundle || (await orgBundle());
  const manualRest = Boolean(rests.get(restKey(person.id, date)));
  const ownShops = shopsFor(person.id, date, packed.shops, packed.grants);
  const mine = reportsByPerson
    ? reportsByPerson.get(Number(person.id)) || []
    : [...reports.values()].filter((row) => row.personId === Number(person.id) && row.date === date && row.shopKey !== PERSONAL);
  const shopDone = mine.some((row) => row.status === "已提交");
  const shopDraft = mine.some((row) => row.status === "草稿");
  const mark = attendance && attendance.get ? attendance.get(Number(person.id)) : attendance || null;
  let exempt = manualRest || Boolean(mark && mark.exempt);
  let shopRequired = !exempt && onRoster && positionRequired(person) && ownShops.length > 0;
  let templateRequired = !exempt && onRoster;
  let status = "自愿";
  if (exempt) {
    status = "免报";
  } else if (templateRequired || shopRequired) {
    const templateOk = !templateRequired || templateFilled;
    const shopOk = !shopRequired || shopDone;
    status = templateOk && shopOk ? "已报" : "未报";
  }
  let note = shopRequired && !shopDone ? "店铺日报未交" : templateRequired && !templateFilled ? "部门事项未填" : "";
  if (manualRest) {
    note = "已登记休息";
  } else if (mark && mark.exempt) {
    note = mark.reason || "免报";
  } else if (mark && mark.pending && status === "未报") {
    status = "待核对";
    note = mark.reason || "待核对钉钉考勤";
  } else if (mark && mark.reason) {
    note = note ? note + " · " + mark.reason : mark.reason;
  }
  return {
    status,
    exempt: status === "免报",
    manualRest,
    onRoster,
    shopRequired,
    templateRequired,
    shopDone,
    shopDraft,
    shopCount: ownShops.length,
    submittedShops: mine.filter((row) => row.status === "已提交").length,
    sharedLabels: sharedLabels(templateLabels),
    note
  };
}

function blankItem() {
  return { count: 0, spus: "", detail: "", actions: [], images: [] };
}

function publicReport(row, shopName) {
  return {
    shopId: row.shopKey,
    shopName: shopName || row.shopKey,
    status: row.status,
    revision: row.revision,
    items: row.items || {},
    extra: row.extra || [],
    notes: row.notes || "",
    proofs: row.proofs || {}
  };
}

async function saveMeta(key, body, execute = query) {
  if (dbMode() !== "mysql") {
    return;
  }
  await execute(
    `INSERT INTO work_report_diary_meta (meta_key, body, updated_at)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE body = VALUES(body), updated_at = VALUES(updated_at)`,
    [key, JSON.stringify(body), nowStamp()]
  );
}

function changeCatalog(prepare) {
  const write = catalogWrites.then(async () => {
    const replace = async (current, execute) => {
      const prepared = prepare(current);
      if (!prepared.ok) return prepared;
      const next = { revision: current.revision + 1, nodes: prepared.nodes };
      await saveMeta("catalog", next, execute);
      return { ok: true, next };
    };
    if (dbMode() !== "mysql") {
      const result = await replace(catalog);
      if (result.ok) catalog = result.next;
      return result;
    }
    const conn = await (await getPool()).getConnection();
    try {
      await conn.beginTransaction();
      await conn.query("INSERT IGNORE INTO work_report_diary_meta (meta_key, body, updated_at) VALUES (?, ?, ?)",
        ["catalog", JSON.stringify(catalog), nowStamp()]);
      const [rows] = await conn.query("SELECT body FROM work_report_diary_meta WHERE meta_key = ? FOR UPDATE", ["catalog"]);
      const saved = JSON.parse(rows[0].body);
      const current = { revision: Number(saved.revision) || 1, nodes: cloneNodes(saved.nodes) };
      const result = await replace(current, conn.query.bind(conn));
      await conn.commit();
      catalog = result.ok ? result.next : current;
      return result;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  });
  catalogWrites = write.catch(() => {});
  return write;
}

export async function saveCombinedDiaryFields(input, scopes = []) {
  await readyDiary();
  const prepare = current => {
    if (Number(input?.revision) !== current.revision ||
        (input.sourceScope !== undefined && input.sourceScope !== (current.scopeId || ""))) {
      return fail(409, "填报项目已更新，请重新打开设置");
    }
    const requestedLanes = input?.lanes ?? [];
    const deletedIds = input?.deletedIds ?? [];
    if (!Array.isArray(deletedIds)) return fail(400, "删除项目无效");
    if (!Array.isArray(requestedLanes) || !Array.isArray(input?.fields) || (!input.fields.length && !requestedLanes.length && !deletedIds.length)) {
      return fail(400, "请提供要保存的子菜单或填报项目");
    }
    const allowed = new Map(combinedCatalogFields(current.nodes).map(field => [field.id, field]));
    const lanes = new Map(combinedCatalogLanes(current.nodes).map(lane => [lane.id, lane]));
    const removed = new Set(deletedIds);
    for (const id of removed) {
      if (!allowed.has(id) && lanes.get(id)?.sectionId !== "goods") return fail(400, "删除项目无效");
    }
    // Include all descendants, including legacy fields and product choices.
    const children = new Map();
    for (const node of current.nodes) {
      if (!children.has(node.parent)) children.set(node.parent, []);
      children.get(node.parent).push(node.id);
    }
    for (const id of removed) {
      for (const child of children.get(id) || []) removed.add(child);
    }
    const laneChanges = new Map();
    const newLanes = new Map();
    for (const entry of requestedLanes) {
      const lane = lanes.get(entry?.id);
      const adding = entry?.id === undefined && entry?.sectionId === "goods" && typeof entry.clientId === "string" &&
        /^new-[a-z0-9-]{1,60}$/i.test(entry.clientId) && !lanes.has(entry.clientId) && !newLanes.has(entry.clientId);
      const name = typeof entry?.name === "string" ? entry.name.trim() : "";
      if (removed.has(entry?.id) || (!adding && lane?.sectionId !== "goods") || laneChanges.has(entry?.id) || typeof entry?.enabled !== "boolean") {
        return fail(400, "子菜单无效");
      }
      if (!name || name.length > 40) return fail(400, "子菜单名称须填写且不超过 40 字");
      const edit = { name, enabled: entry.enabled };
      if (adding) newLanes.set(entry.clientId, { id: "group-" + randomUUID(), parent: "goods", kind: "lane", unit: "", ...edit });
      else laneChanges.set(entry.id, edit);
    }
    const changes = new Map();
    const additions = [];
    for (const entry of input.fields) {
      const field = allowed.get(entry?.id);
      const parent = newLanes.get(entry?.laneId) || lanes.get(entry?.laneId);
      const adding = entry?.id === undefined && parent;
      if (removed.has(entry?.id) || removed.has(entry?.laneId) || (!field && !adding) || changes.has(entry?.id) || typeof entry?.enabled !== "boolean") return fail(400, "填报项目无效");
      const update = { enabled: entry.enabled };
      if (!field?.fixedName) {
        const name = typeof entry.name === "string" ? entry.name.trim() : "";
        if (!name || name.length > 40) return fail(400, "填报项目名称须填写且不超过 40 字");
        update.name = name;
      }
      if (!field?.fixedUnit) {
        if (typeof entry.unit !== "string" || entry.unit.trim().length > 8) return fail(400, "填报单位不超过 8 字");
        update.unit = entry.unit.trim();
      }
      if (adding) additions.push({ id: CUSTOM_FIELD_PREFIX + randomUUID(), parent: parent.id, kind: "metric", ...update });
      else changes.set(field.id, update);
    }
    const nodes = current.nodes.map(node => removed.has(node.id) ? { ...node, deleted: true, enabled: false } :
      { ...node, ...laneChanges.get(node.id), ...changes.get(node.id) })
      .concat([...newLanes.values()], additions);
    if (nodes.filter(node => !node.deleted).length > MAX_CATALOG_NODES) return fail(400, "日报目录项目已达上限");
    return { ok: true, nodes };
  };
  const [scopeId, ...ancestors] = scopes;
  if (scopeId) {
    const key = CATALOG_KIND + ":" + scopeId;
    const saved = await record(key);
    const current = saved ? { ...saved.catalog, scopeId } : await catalogFor(ancestors);
    const result = prepare(current);
    if (!result.ok) return result;
    const next = { revision: current.revision + 1, nodes: result.nodes };
    await writeRecord(CATALOG_KIND, key, { scopeId, catalog: next }, saved?.revision || 0);
    return publicCombinedDiaryFields({ ...next, scopeId });
  }
  const result = await changeCatalog(prepare);
  return result.ok ? publicCombinedDiaryFields(result.next) : result;
}

async function persistReport(conn, row) {
  await conn.query(
    `INSERT INTO work_report_diary (person_id, work_date, shop_key, status, revision, payload, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE status = VALUES(status), revision = VALUES(revision), payload = VALUES(payload), updated_at = VALUES(updated_at)`,
    [
      row.personId,
      row.date,
      row.shopKey,
      row.status,
      row.revision,
      JSON.stringify({ items: row.items, extra: row.extra, notes: row.notes, proofs: row.proofs, catalogScopes: row.catalogScopes }),
      nowStamp()
    ]
  );
}

const PRODUCT_PROOF_FIELDS = new Map([
  ["上品", { main: "商品主图", display: "前端展示" }],
  ["优化", { basic: "基本信息", skuInfo: "SKU信息", main: "主图", detail: "详情图", mainVideo: "主图视频", materials: "商品素材" }]
]);
const PRODUCT_PROOF_TEMPLATE_KIND = "diary-product-proofs";
const TEMPLATE_PROOF_ID = /^t-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const ADDED_PROOF_ID = /^a-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const PROOF_TITLE_LIMIT = 40;

function defaultProductProofTemplates() {
  return Object.fromEntries([...PRODUCT_PROOF_FIELDS].map(([metric, fields]) => [
    metric, Object.entries(fields).map(([id, title]) => ({ id, title, required: true }))
  ]));
}

async function productProofTemplate(scopes) {
  const saved = await scopedDiaryRecord(PRODUCT_PROOF_TEMPLATE_KIND, [...scopes, "default"]);
  return {
    productProofTemplates: saved?.templates || defaultProductProofTemplates(),
    productProofRevision: saved?.revision || 0,
    productProofSource: saved?.scopeId || ""
  };
}

export async function saveProductProofTemplates(input, scopes = []) {
  const scopeId = scopes[0] || "default";
  const key = PRODUCT_PROOF_TEMPLATE_KIND + ":" + scopeId;
  const saved = await record(key);
  const current = await productProofTemplate(scopes);
  if (input.productProofRevision !== current.productProofRevision || input.productProofSource !== current.productProofSource) {
    return fail(409, "商品截图模板已更新，请重新打开设置");
  }
  const templates = {};
  for (const [metric, defaults] of PRODUCT_PROOF_FIELDS) {
    const slots = input.productProofTemplates?.[metric];
    if (!Array.isArray(slots)) return fail(400, "请提供新增商品和优化商品的截图模板");
    const ids = new Set();
    const titles = new Set();
    templates[metric] = [];
    for (const slot of slots) {
      const id = slot?.id;
      const title = typeof slot?.title === "string" ? slot.title.trim() : "";
      if (typeof id !== "string" || (!Object.hasOwn(defaults, id) && !TEMPLATE_PROOF_ID.test(id)) ||
          ids.has(id) || typeof slot.required !== "boolean") return fail(400, "截图模板项目无效");
      if (!title || title.length > PROOF_TITLE_LIMIT || titles.has(title)) {
        return fail(400, "同一模板的截图标题须填写、不能重复，且不超过 40 字");
      }
      ids.add(id);
      titles.add(title);
      templates[metric].push({ id, title, required: slot.required });
    }
  }
  await writeRecord(PRODUCT_PROOF_TEMPLATE_KIND, key, { scopeId, templates }, saved?.revision || 0);
  return getCombinedDiaryFields(scopes);
}
const ORDER_PASTE_FIELDS = new Set(["即将超时订单", "预警单", "违约单", "处置记录", "信息违规"]);
const SKU_PHOTO_FIELDS = new Set([
  "评价合并", "差评整改", "评价数", "穿热销数量",
  "报名活动", "一键低价商品", "新增活动提报", "新增入仓量", "库存调整"
]);

function diaryPhotoMetrics(nodes) {
  return [...SKU_PHOTO_FIELDS, ...combinedCatalogFields(nodes).filter(field =>
    field.id.startsWith(CUSTOM_FIELD_PREFIX)).map(field => field.id)];
}

function standardPhotoMetrics(nodes) {
  return new Set([...diaryPhotoMetrics(nodes), ...combinedCatalogFields(nodes).map(field => field.id)]);
}

function normalizeDiaryProducts(metricId, source, count, shopKey, knownImages, slots, previous, submitting) {
  const defaults = PRODUCT_PROOF_FIELDS.get(metricId);
  const titles = new Map(slots.map(slot => [slot.id, slot.title]));
  const earlier = new Map((previous || []).map(product => [product.position, product]));
  const matchedImage = (position, id, proof) => {
    const image = knownImages.get(String(proof?.id || ""));
    return image?.shopKey === shopKey && image.fieldKey === `${metricId}:${position}:${id}`
      ? { id: image.id, name: image.name } : null;
  };
  const products = new Map();
  for (const product of Array.isArray(source) ? source : []) {
    const position = Number(product?.position);
    if (!Number.isInteger(position) || position < 1 || position > count) continue;
    const entry = { position, sku: String(product.sku ?? "").trim().slice(0, 64) };
    const old = earlier.get(position);
    for (const [kind, fallback] of Object.entries(defaults)) {
      const image = matchedImage(position, kind, product[kind]);
      if (!image) continue;
      const title = old?.[kind]?.id === image.id ? old[kind].title || fallback : titles.get(kind) || fallback;
      entry[kind] = title === fallback ? image : { ...image, title };
    }
    const extraProofs = new Map();
    for (const proof of Array.isArray(product.extraProofs) ? product.extraProofs : []) {
      const id = proof?.id;
      if (typeof id !== "string" || extraProofs.has(id)) continue;
      const extra = ADDED_PROOF_ID.test(id);
      if (!extra && !TEMPLATE_PROOF_ID.test(id)) continue;
      const oldProof = old?.extraProofs?.find(slot => slot.id === id);
      const image = matchedImage(position, id, proof.image);
      if (!extra && !titles.has(id) && (!image || oldProof?.image?.id !== image.id)) continue;
      if (!image && (!extra || submitting)) continue;
      const manualTitle = typeof proof.title === "string" ? proof.title.trim().slice(0, PROOF_TITLE_LIMIT) : "";
      const title = extra ? manualTitle : oldProof?.image?.id === image?.id ? oldProof.title : titles.get(id);
      extraProofs.set(id, { id, title, ...(image ? { image } : {}) });
    }
    if (extraProofs.size) entry.extraProofs = [...extraProofs.values()];
    if (entry.sku || entry.extraProofs || Object.keys(defaults).some(kind => entry[kind])) products.set(position, entry);
  }
  return [...products.values()].sort((left, right) => left.position - right.position);
}

function normalizeReport(input, shopKey, knownImages, previous, standardDetails, effectiveCatalog, proofTemplates, submitting, deleted) {
  const items = {};
  const nodes = effectiveCatalog.nodes;
  const photoFields = standardDetails ? standardPhotoMetrics(nodes) : new Set(diaryPhotoMetrics(nodes));
  const previousItems = previous?.items || {};
  const source = input?.items && typeof input.items === "object" ? input.items : {};
  for (const [key, value] of Object.entries(source)) {
    const id = String(key).slice(0, 64);
    if (deleted.has(id) || (id.startsWith(CUSTOM_FIELD_PREFIX) && !photoFields.has(id))) continue;
    const count = Number(value?.count);
    const skuPhotos = photoFields.has(id);
    const attached = (Array.isArray(value?.images) ? value.images : [])
      .map(image => ({ id: String(image?.id || ""), name: String(image?.name || "").slice(0, 200) }))
      .filter(image => {
        const saved = knownImages.get(image.id);
        return saved && (!saved.fieldKey?.startsWith("通版:") ||
          (skuPhotos && saved.shopKey === shopKey && saved.fieldKey === `通版:${id}`));
      });
    items[id] = {
      count: Number.isFinite(count) ? Math.max(0, Math.min(100000, Math.round(count))) : 0,
      spus: String(value?.spus || "").slice(0, 2200),
      detail: String(value?.detail || "").slice(0, 600),
      actions: Array.isArray(value?.actions) ? value.actions.map((item) => String(item).slice(0, 40)).slice(0, 20) : [],
      images: skuPhotos ? attached : attached.slice(0, 3)
    };
    if (skuPhotos && (value?.sku !== undefined || previous?.items?.[id]?.sku !== undefined)) {
      items[id].sku = String(value?.sku ?? previous?.items?.[id]?.sku ?? "").trim().slice(0, 64);
    }
    if (PRODUCT_PROOF_FIELDS.has(id)) {
      const products = Array.isArray(value?.products) ? value.products : previous?.items?.[id]?.products;
      if (Array.isArray(products)) {
        items[id].products = normalizeDiaryProducts(id, products, items[id].count, shopKey, knownImages,
          proofTemplates[id], previousItems[id]?.products, submitting);
      }
    }
  }
  const inactiveLanes = new Set(combinedCatalogLanes(nodes).filter(lane => !lane.enabled).map(lane => lane.id));
  const hiddenMetrics = new Set(nodes.filter(node => node.kind === "metric" && (!node.enabled || inactiveLanes.has(node.parent)))
    .map(node => node.id));
  for (const [id, item] of Object.entries(previousItems)) {
    if (!Object.hasOwn(items, id) && (hiddenMetrics.has(id) || (id.startsWith(CUSTOM_FIELD_PREFIX) && !photoFields.has(id)))) items[id] = item;
  }
  const proofs = {};
  const proofSource = input?.proofs && typeof input.proofs === "object" ? input.proofs : {};
  for (const [key, value] of Object.entries(proofSource)) {
    proofs[String(key).slice(0, 64)] = (Array.isArray(value) ? value : [])
      .map((image) => ({ id: String(image?.id || ""), name: String(image?.name || "").slice(0, 200) }))
      .filter((image) => knownImages.has(image.id))
      .slice(0, 3);
  }
  return {
    items,
    extra: (Array.isArray(input?.extra) ? input.extra : []).map((item) => String(item).slice(0, 64)).slice(0, 30),
    notes: String(input?.notes || "").slice(0, 2000),
    proofs
  };
}

export async function getDiary(user, queryInput, isAdmin, scopes = [], shopScope = null) {
  await readyDiary();
  const date = parseDate(queryInput?.date || todayShanghai());
  if (!date) {
    return fail(400, "请选择今天或之前的工作日期");
  }
  const bundle = await orgBundle();
  const me = bundle.people.find((person) => namesMatch(user, person));
  if (!me && !isAdmin) {
    return fail(400, "对不上组织中心的人");
  }
  const roster = await rosterReader();
  const labels = me ? roster.templateLabels(me, date) : [];
  const shops = me ? reportShopsFor(me, date, bundle, shopScope) : [];
  const shopNames = new Map(shops.map(shop => [shop.id, shop.name]));
  const mine = me
    ? [...reports.values()]
        .filter((row) => row.personId === Number(me.id) && row.date === date &&
          (!shopScope || row.shopKey === PERSONAL || shopNames.has(row.shopKey)))
        .map((row) => publicReport(row, shopNames.get(row.shopKey) || "岗位日报"))
    : [];
  const [source, proofs] = await Promise.all([catalogFor(scopes), productProofTemplate(scopes)]);
  return {
    ok: true,
    date,
    today: todayShanghai(),
    catalog: { revision: source.revision, nodes: cloneNodes(source.nodes.filter(node => !node.deleted)) },
    catalogSource: source.scopeId || "",
    ...proofs,
    combinedMetricIds: combinedCatalogFields(source.nodes).map(field => field.id),
    combinedDetailFormat: "standard",
    skuPhotoMetrics: diaryPhotoMetrics(source.nodes),
    sharedLabels: sharedLabels(labels),
    shops,
    ...(shopScope?.reporterId === String(me?.id) ? { shopScope: { name: shopScope.name, role: shopScope.role } } : {}),
    mine,
    leader: me ? isLeader(me, isAdmin, bundle.people, bundle.shops, bundle.grants, date) : isAdmin,
    integration: publicPolicy().integration
  };
}

function namesMatch(user, person) {
  const names = [user?.username, user?.displayName, user?.name]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  if (names.includes(person.name) || names.includes(person.username) || names.includes(String(person.employeeNo || ""))) {
    return true;
  }
  const admin = names.some((name) => name === "罗成" || name.toLowerCase() === "luocheng");
  return admin && (person.employeeNo === "XM001" || person.center === "人员管理");
}

function canSeePerson(viewer, author, admin, day, people, shops, grants) {
  if (admin || (viewer && Number(viewer.id) === Number(author.id))) {
    return true;
  }
  if (!viewer) {
    return false;
  }
  const byId = new Map(people.map((person) => [Number(person.id), person]));
  if (manages(viewer, author, byId)) {
    return true;
  }
  const lead = leaderShopIds(viewer, day, shops, grants);
  return shopsFor(author.id, day, shops, grants).some((shop) => lead.has(shop.id));
}

const revisionConflict = "这家店的日报已有新版本，请先对照后再保存";
function assertDiaryRevision(actual, expected) {
  if (actual !== expected) throw Object.assign(new Error(revisionConflict), { statusCode: 409 });
}

export async function prepareDiarySave(user, input, isAdmin, combined = false, scopes = [], shopScope = null) {
  await readyDiary();
  const date = parseDate(input?.date);
  if (!date) {
    return fail(400, "请选择今天或之前的工作日期");
  }
  const status = input?.status === "已提交" ? "已提交" : "草稿";
  const standardDetails = combined && input.detailFormat === "standard";
  const [source, proofs] = await Promise.all([catalogFor(scopes), productProofTemplate(scopes)]);
  if (combined && input.catalogRevision !== undefined &&
      (Number(input.catalogRevision) !== source.revision || input.catalogSource !== (source.scopeId || ""))) {
    return fail(409, "店铺日报设置已更新，请重新打开日报后填写");
  }
  if (combined && input.productProofRevision !== undefined &&
      (input.productProofRevision !== proofs.productProofRevision || input.productProofSource !== proofs.productProofSource)) {
    return fail(409, "商品截图模板已更新，请重新打开日报后填写");
  }
  const bundle = await orgBundle();
  const me = bundle.people.find((person) => namesMatch(user, person));
  if (!me) {
    return fail(400, "对不上组织中心的人");
  }
  if (isAdmin && input?.personId && Number(input.personId) !== Number(me.id)) {
    return fail(403, "只能填自己的店铺日报");
  }
  const allowed = new Map(reportShopsFor(me, date, bundle, shopScope).map((shop) => [shop.id, shop]));
  const incoming = Array.isArray(input?.reports) ? input.reports : [];
  if (combined && (!Array.isArray(input.reports) || !Array.isArray(input.removed))) {
    return fail(400, "店铺日报数据格式有误");
  }
  if (!combined && !incoming.length) {
    return fail(400, "请先添加要填写的店铺");
  }
  const knownImages = new Map(
    [...images.values()].filter((image) => image.personId === Number(me.id) && image.date === date).map((image) => [image.id, image])
  );
  const changes = new Map();
  const selected = new Set();
  const pending = [];
  const deleted = new Set(source.nodes.filter(node => node.deleted).map(node => node.id));
  for (const item of incoming) {
    const shopKey = String(item?.shopId || "").trim();
    if (!allowed.has(shopKey)) {
      return fail(400, "这家店不在你的责权里");
    }
    if (selected.has(shopKey)) return fail(400, "同一家店的日报只能填写一次");
    selected.add(shopKey);
    const key = reportKey(me.id, date, shopKey);
    const current = reports.get(key);
    const revision = Number(item?.revision || 0);
    if ((current?.revision || 0) !== revision) {
      return fail(409, revisionConflict);
    }
    const payload = normalizeReport(item, shopKey, knownImages, current, standardDetails, source,
      proofs.productProofTemplates, status === "已提交", deleted);
    const late = !deleted.has("即将超时订单") && payload.items["即将超时订单"];
    if (status === "已提交" && late && late.count > 0 && !String(late.detail || "").trim()) {
      return fail(400, `${allowed.get(shopKey).name}：请填写即将超时订单的原因`);
    }
    if (combined && status === "已提交") {
      for (const [metricId, fields] of Object.entries(proofs.productProofTemplates)) {
        const item = payload.items[metricId];
        if (deleted.has(metricId) || !item?.count) continue;
        const products = item.products || [];
        const previous = current?.items?.[metricId];
        // Allow editing the rest of an older submission while its product entries stay intact.
        if (current?.status === "已提交" && previous?.count === item.count &&
            isDeepStrictEqual(products, previous.products || [])) continue;
        for (let position = 1; position <= item.count; position++) {
          const record = products[position - 1]?.position === position ? products[position - 1] : {};
          const missing = fields.filter(slot => slot.required && !record[slot.id] &&
            !record.extraProofs?.some(proof => proof.id === slot.id && proof.image)).map(slot => slot.title);
          if (record.extraProofs?.some(proof => proof.image && !proof.title)) missing.push("补充截图标题");
          if (!record.sku) missing.unshift("第一个 SKU");
          if (!missing.length) continue;
          const label = metricId === "上品" ? "新增商品" : "优化商品";
          return fail(400, `${allowed.get(shopKey).name}：请补齐第 ${position} 个${label}的${missing.join("、")}`);
        }
      }
    }
    if (current?.status === "已提交" && status === "草稿") {
      if (combined) {
        pending.push({ shopId: shopKey, revision, ...payload });
        changes.set(key, { row: current, revision, retain: true });
      }
      continue;
    }
    const next = {
      personId: Number(me.id),
      date,
      shopKey,
      status,
      revision: revision + 1,
      catalogScopes: [...new Set([...(current?.catalogScopes || []), source.scopeId].filter(Boolean))],
      ...payload
    };
    changes.set(key, { row: next, revision, remove: false });
  }
  if (combined) {
    for (const item of input.removed) {
      const shopKey = String(item?.shopId || "").trim();
      const key = reportKey(me.id, date, shopKey);
      const row = reports.get(key);
      if (!allowed.has(shopKey) || selected.has(shopKey) || changes.has(key)) {
        return fail(400, "要移出的店铺不在本次日报范围内");
      }
      const revision = Number(item?.revision || 0);
      if (!row || row.status !== "草稿" || row.revision !== revision) return fail(409, revisionConflict);
      changes.set(key, { row, revision, remove: true });
    }
  } else if (status === "草稿") {
    for (const [key, row] of reports) {
      if (row.personId === Number(me.id) && row.date === date && row.status === "草稿" && !selected.has(row.shopKey)) {
        changes.set(key, { row, revision: row.revision, remove: true });
      }
    }
  }
  const ordered = [...changes].sort(([a], [b]) => a.localeCompare(b));
  return {
    ok: true,
    date,
    pending,
    validate() {
      for (const [key, { revision }] of ordered) assertDiaryRevision(reports.get(key)?.revision || 0, revision);
    },
    async write(conn) {
      for (const [, { row, revision, remove, retain }] of ordered) {
        const keys = [row.personId, row.date, row.shopKey];
        const [current] = await conn.query(
          "SELECT revision FROM work_report_diary WHERE person_id = ? AND work_date = ? AND shop_key = ? FOR UPDATE",
          keys
        );
        assertDiaryRevision(current[0]?.revision || 0, revision);
        if (remove) {
          await conn.query("DELETE FROM work_report_diary WHERE person_id = ? AND work_date = ? AND shop_key = ?", keys);
        } else if (!retain) {
          await persistReport(conn, row);
        }
      }
    },
    apply() {
      for (const [key, { row, remove, retain }] of ordered) {
        if (remove) reports.delete(key);
        else if (!retain) reports.set(key, row);
      }
    }
  };
}

export async function saveDiary(user, input, isAdmin) {
  const changes = await prepareDiarySave(user, input, isAdmin);
  if (!changes.ok) return changes;
  if (dbMode() === "mysql") {
    const conn = await (await getPool()).getConnection();
    try {
      await conn.beginTransaction();
      await changes.write(conn);
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  } else {
    changes.validate();
  }
  changes.apply();
  return getDiary(user, { date: changes.date }, isAdmin);
}

function imageId() {
  return `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function saveDiaryImage(user, input, scopes = [], shopScope = null) {
  await readyDiary();
  const date = parseDate(input?.date);
  if (!date) {
    return fail(400, "请选择今天或之前的工作日期");
  }
  const bundle = await orgBundle();
  const me = bundle.people.find((person) => namesMatch(user, person));
  if (!me) {
    return fail(400, "对不上组织中心的人");
  }
  const shopKey = String(input?.shopId || "").trim();
  const allowed = reportShopsFor(me, date, bundle, shopScope);
  if (!allowed.some((shop) => shop.id === shopKey)) {
    return fail(400, "这家店不在你的责权里");
  }
  const mime = String(input?.mime || "").toLowerCase();
  if (!IMAGE_MIME.has(mime)) {
    return fail(400, "截图只接收 png、jpeg、webp");
  }
  const data = String(input?.data || "").replace(/^data:[^,]*,/, "");
  let bytes = 0;
  try {
    bytes = Buffer.from(data, "base64").length;
  } catch {
    return fail(400, "截图读取失败");
  }
  if (!bytes || bytes > 3 * 1024 * 1024) {
    return fail(400, "截图不能为空，每张最大 3 MB");
  }
  const fieldKey = String(input?.fieldKey || "").slice(0, 64);
  const [productMetric, position, kind, ...extra] = fieldKey.split(":");
  const proofFields = PRODUCT_PROOF_FIELDS.get(productMetric);
  const isProductProof = proofFields && extra.length === 0 && /^[1-9]\d{0,5}$/.test(position) &&
    (Object.hasOwn(proofFields, kind) || ADDED_PROOF_ID.test(kind) ||
      (TEMPLATE_PROOF_ID.test(kind) && (await productProofTemplate(scopes)).productProofTemplates[productMetric]
        .some(slot => slot.id === kind)));
  if (proofFields && position && !isProductProof) return fail(409, "截图项目已更新，请重新打开日报后粘贴");
  const isOrderPaste = productMetric === "订单" && ORDER_PASTE_FIELDS.has(position) && kind === undefined;
  const source = await catalogFor(scopes);
  const isSkuPhoto = productMetric === "通版" && standardPhotoMetrics(source.nodes).has(position) && kind === undefined;
  if (input.format === "combined" && productMetric === "通版" && !isSkuPhoto) {
    return fail(409, "填报项目已更新，请重新打开日报后粘贴截图");
  }
  if (!isProductProof && !isOrderPaste && !isSkuPhoto) {
    const existing = [...images.values()].filter(
      image => image.personId === Number(me.id) && image.date === date && image.shopKey === shopKey && image.fieldKey === fieldKey
    );
    if (existing.length >= 3) return fail(400, "每条工作明细最多附 3 张截图");
  }
  const image = {
    id: imageId(),
    personId: Number(me.id),
    date,
    shopKey,
    fieldKey,
    name: String(input?.name || "截图").slice(0, 200),
    mime,
    data,
    loaded: true
  };
  images.set(image.id, image);
  if (dbMode() === "mysql") {
    await query(
      `INSERT INTO work_report_diary_images
        (id, person_id, work_date, shop_key, field_key, name, mime, data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [image.id, image.personId, image.date, image.shopKey, image.fieldKey, image.name, image.mime, image.data, nowStamp()]
    );
  }
  return { ok: true, image: { id: image.id, name: image.name, mime: image.mime } };
}

export async function readDiaryImage(id, viewerId, canReadAuthor) {
  await readyDiary();
  const image = images.get(String(id || ""));
  if (!image) {
    return fail(404, "找不到这张截图");
  }
  if (String(image.personId) !== viewerId) {
    const report = reports.get(reportKey(image.personId, image.date, image.shopKey));
    const hasImage = (items = []) => items.some((item) => item?.id === image.id);
    const referenced = report?.status === "已提交" &&
      (Object.values(report.proofs || {}).some(hasImage) || Object.values(report.items || {}).some((item) =>
        hasImage(item.images) || (item.products || []).some((product) =>
          hasImage(Object.values(product)) || (product.extraProofs || []).some(proof => proof.image?.id === image.id))));
    if (!canReadAuthor(image.personId) || !referenced) return fail(403, "不能查看这张截图");
  }
  if (!image.loaded && dbMode() === "mysql") {
    const [rows] = await query("SELECT data FROM work_report_diary_images WHERE id = ?", [image.id]);
    image.data = rows[0] ? String(rows[0].data || "") : "";
    image.loaded = true;
  }
  return { ok: true, id: image.id, name: image.name, mime: image.mime, data: image.data };
}

function metricValue(report, id) {
  const item = report.items?.[id] || {};
  if (id === "一键低价商品") return Number(item.count) > 0 ? 1 : 0;
  if (id === "违约单处置记录" && (item.detail || item.images?.length)) return 1;
  return Number(item.count) || 0;
}

const hasDiaryText = value => typeof value === "string" && Boolean(value.trim());
const hasDiarySelections = values => Array.isArray(values) && values.some(hasDiaryText);
const hasDiaryImages = images => Array.isArray(images) && images.some(image => image?.id);

function hasDiaryItemContent(item) {
  return Number(item?.count) > 0 || [item?.detail, item?.sku, item?.spus].some(hasDiaryText) ||
    hasDiarySelections(item?.actions) || hasDiaryImages(item?.images) || (Array.isArray(item?.products) && item.products.length > 0);
}

function hasShopDiaryContent(row) {
  return hasDiaryText(row.notes) || hasDiarySelections(row.extra) ||
    Object.values(row.proofs || {}).some(hasDiaryImages) || Object.values(row.items || {}).some(hasDiaryItemContent);
}

export async function diarySummary(queryInput, canReadAuthor, matchesAuthor = () => true, scopes = [], authorScopes) {
  await readyDiary();
  const from = parseDate(queryInput?.from || todayShanghai());
  const to = parseDate(queryInput?.to || from);
  if (!from || !to || to < from) {
    return fail(400, "请选择有效日期范围");
  }
  const bundle = await orgBundle();
  const authors = new Map(bundle.people.filter((person) => canReadAuthor(person.id)).map((person) => [Number(person.id), person]));
  const personFilter = String(queryInput?.personId || "").trim();
  const shopFilter = String(queryInput?.shopId || "").trim();
  const selectedAuthors = [...authors.values()].filter(person =>
    matchesAuthor(person.id) && (!personFilter || String(person.id) === personFilter));
  const selectedIds = new Set(selectedAuthors.map(person => Number(person.id)));
  const visible = [];
  for (const row of reports.values()) {
    if (row.status !== "已提交" || row.date < from || row.date > to || row.shopKey === PERSONAL) {
      continue;
    }
    const author = authors.get(row.personId);
    if (!selectedIds.has(row.personId)) {
      continue;
    }
    if (shopFilter && row.shopKey !== shopFilter) {
      continue;
    }
    if (!hasShopDiaryContent(row)) continue;
    const shop = bundle.shops.find((item) => String(item.id) === row.shopKey);
    visible.push({ row, author, shopName: shop?.name || row.shopKey });
  }
  visible.sort((a, b) => b.row.date.localeCompare(a.row.date) ||
    a.author.name.localeCompare(b.author.name, "zh") || a.shopName.localeCompare(b.shopName, "zh"));
  const savedCatalogs = new Map((await records(CATALOG_KIND)).map(saved => [saved.scopeId, saved.catalog]));
  const effectiveCatalog = scopeIds => savedCatalogs.get(scopeIds.find(id => savedCatalogs.has(id))) || catalog;
  const viewerCatalog = effectiveCatalog(scopes);
  const submittedAuthors = new Set(visible.map(({ row }) => row.personId));
  const activeCatalogs = new Set();
  if (authorScopes) {
    for (const author of selectedAuthors) {
      if (author.status === "离职") continue;
      if (shopFilter && !submittedAuthors.has(Number(author.id)) &&
          !shopsFor(author.id, to, bundle.shops, bundle.grants).some(shop => String(shop.id) === shopFilter)) continue;
      activeCatalogs.add(effectiveCatalog(authorScopes(author.id)));
    }
  } else {
    activeCatalogs.add(viewerCatalog);
  }

  const namedMetrics = new Map();
  const currentSources = new Set([viewerCatalog, ...activeCatalogs]);
  for (const source of currentSources) {
    if (!activeCatalogs.has(source)) continue;
    const activeLanes = new Set(combinedCatalogLanes(source.nodes).filter(lane => lane.enabled).map(lane => lane.id));
    for (const field of combinedCatalogFields(source.nodes)) {
      if (field.enabled && activeLanes.has(field.laneId) && !namedMetrics.has(field.id)) namedMetrics.set(field.id, field);
    }
  }

  // Keep retired fields from visible submissions, including reports from a former team.
  const recordedMetrics = new Set(visible.flatMap(({ row }) => Object.entries(row.items || {})
    .filter(([, item]) => hasDiaryItemContent(item))
    .map(([id]) => id)));
  const pastScopes = new Set(visible.flatMap(({ row }) => row.catalogScopes || []));
  const sources = new Set([...currentSources, ...[...pastScopes].map(id => savedCatalogs.get(id)).filter(Boolean), catalog]);
  for (const source of sources) {
    const fields = new Map(combinedCatalogFields(source.nodes, true).map(field => [field.id, field]));
    for (const node of source.nodes) {
      if (node.kind === "metric" && recordedMetrics.has(node.id) && !namedMetrics.has(node.id)) {
        namedMetrics.set(node.id, fields.get(node.id) || node);
      }
    }
  }
  const metrics = [...namedMetrics.values()];
  metrics.push({ id: "违约单", name: "违约单", unit: "单" });
  const peopleIds = new Set(visible.map((item) => item.author.id));
  const shopIds = new Set(visible.map((item) => item.row.shopKey));
  const totals = {};
  metrics.forEach((node) => {
    totals[node.id] = 0;
  });
  visible.forEach((item) => {
    metrics.forEach((node) => {
      totals[node.id] += metricValue(item.row, node.id);
    });
  });
  const optionPeople = [...authors.values()]
    .map((person) => ({ id: person.id, name: person.name }))
    .sort((a, b) => a.name.localeCompare(b.name, "zh"));
  const optionShops = new Map();
  optionPeople.forEach((person) => {
    shopsFor(person.id, to, bundle.shops, bundle.grants).forEach((shop) => {
      optionShops.set(String(shop.id), shop.name);
    });
  });
  for (const row of reports.values()) {
    if (row.status !== "已提交" || row.date < from || row.date > to || row.shopKey === PERSONAL || !authors.has(row.personId)) continue;
    const shop = bundle.shops.find((item) => String(item.id) === row.shopKey);
    optionShops.set(row.shopKey, shop?.name || row.shopKey);
  }
  return {
    ok: true,
    from,
    to,
    reportCount: visible.length,
    peopleCount: peopleIds.size,
    shopCount: shopIds.size,
    people: optionPeople,
    shops: [...optionShops.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "zh")),
    metrics: metrics.map((node) => ({
      id: node.id,
      name: node.id === "上品" ? "新增商品数" : node.name,
      unit: node.id === "一键低价商品" ? "店次" : node.unit,
      sectionId: node.sectionId,
      total: totals[node.id] || 0
    })),
    rows: visible.map((item) => ({
      ...publicReport(item.row, item.shopName),
      day: item.row.date,
      personId: item.author.id,
      personName: item.author.name
    }))
  };
}

function shiftDate(day, offset) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export async function diaryDuty(user, queryInput, isAdmin) {
  await readyDiary();
  const date = parseDate(queryInput?.date || todayShanghai());
  if (!date) {
    return fail(400, "日期不合法");
  }
  const packed = await obligationBundle(date);
  const bundle = packed.bundle;
  const me = bundle.people.find((person) => namesMatch(user, person));
  if (!me || !isLeader(me, isAdmin, bundle.people, bundle.shops, bundle.grants, date)) {
    return fail(403, "只有负责人可以看提交情况");
  }
  const roster = await rosterReader();
  const rows = [];
  for (const person of bundle.people) {
    const dept = roster.memberDept(person.id);
    const onRoster = Boolean(dept);
    const labels = roster.templateLabels(person, date);
    const filled = roster.templateFilled(person, date);
    const obligation = await diaryObligation({
      person,
      date,
      onRoster,
      templateFilled: filled,
      templateLabels: labels,
      bundle,
      reportsByPerson: packed.reportsByPerson,
      attendance: packed.attendance
    });
    if (!onRoster && !obligation.shopRequired && obligation.status === "自愿" && !obligation.shopDraft && !obligation.shopDone) {
      continue;
    }
    if (!canSeePerson(me, person, isAdmin, date, bundle.people, bundle.shops, bundle.grants)) {
      continue;
    }
    rows.push({
      personId: person.id,
      name: person.name,
      role: person.role,
      deptName: dept ? roster.deptName(dept) : "",
      status: obligation.status,
      template: obligation.templateRequired ? (filled ? "已填" : "未填") : "不用",
      diary: obligation.shopRequired ? (obligation.shopDone ? "已交" : obligation.shopDraft ? "草稿" : "未交") : obligation.shopDone ? "已交" : "不用",
      shops: obligation.submittedShops,
      shopCount: obligation.shopCount,
      manualRest: obligation.manualRest,
      note: obligation.note
    });
  }
  const counted = rows.filter((row) => row.status === "已报" || row.status === "未报");
  const done = counted.filter((row) => row.status === "已报").length;
  return {
    ok: true,
    date,
    summary: {
      should: counted.length,
      done,
      miss: counted.length - done,
      exempt: rows.filter((row) => row.status === "免报").length,
      pending: rows.filter((row) => row.status === "待核对").length,
      people: counted.length,
      shops: rows.reduce((sum, row) => sum + Number(row.shops || 0), 0)
    },
    rows
  };
}

export async function saveDiaryRest(user, input, isAdmin) {
  await readyDiary();
  const date = parseDate(input?.date);
  if (!date) {
    return fail(400, "日期不合法");
  }
  const bundle = await orgBundle();
  const me = bundle.people.find((person) => namesMatch(user, person));
  const target = bundle.people.find((person) => Number(person.id) === Number(input?.personId));
  if (!me || !target) {
    return fail(400, "人员不在组织中心在职名单");
  }
  const byId = new Map(bundle.people.map((person) => [Number(person.id), person]));
  if (!isAdmin && !manages(me, target, byId)) {
    return fail(403, "只能给自己负责的人登记休息");
  }
  const key = restKey(target.id, date);
  const rest = Boolean(input?.rest);
  if (rest) {
    rests.set(key, true);
  } else {
    rests.delete(key);
  }
  if (dbMode() === "mysql") {
    await query(
      `INSERT INTO work_report_diary_rest (person_id, work_date, rest, updated_at)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rest = VALUES(rest), updated_at = VALUES(updated_at)`,
      [target.id, date, rest ? 1 : 0, nowStamp()]
    );
  }
  return diaryDuty(user, { date }, isAdmin);
}

function cleanCatalog(input, current) {
  const nodes = cloneNodes(input?.nodes);
  const kinds = new Set(["section", "lane", "metric", "extra", "note", "choice"]);
  if (!nodes.length || nodes.length > MAX_CATALOG_NODES) {
    return fail(400, "填报项目数量不合法");
  }
  const archived = current.nodes.filter(node => node.deleted);
  const ids = new Set(archived.map(node => node.id));
  for (const node of nodes) {
    if (node.deleted || !node.id || ids.has(node.id) || !kinds.has(node.kind) || !node.name.trim()) {
      return fail(400, "请填写项目名称");
    }
    ids.add(node.id);
    node.name = node.name.trim().slice(0, 40);
    node.unit = node.unit.trim().slice(0, 8);
  }
  return { ok: true, nodes: nodes.concat(archived) };
}

function bindRows(people, proposals) {
  const proposed = new Map((proposals || []).map((row) => [Number(row.personId), row]));
  return people
    .filter((person) => person.status !== "离职")
    .map((person) => {
      const saved = confirmedBinds().find((row) => row.personId === Number(person.id));
      const proposal = proposed.get(Number(person.id));
      return {
        personId: Number(person.id),
        name: person.name,
        employeeNo: person.employeeNo || "",
        department: person.department || "",
        userid: saved?.userid || "",
        match: saved?.match || proposal?.match || "",
        confirmed: Boolean(saved),
        candidates: proposal?.candidates || []
      };
    });
}

export async function getDiarySettings(user, isAdmin) {
  await readyDiary();
  if (!isAdmin) {
    return fail(403, "只有罗成可以改日报设置");
  }
  const bundle = await orgBundle();
  const flags = dingPublic();
  const saved = confirmedBinds();
  return {
    ok: true,
    catalog: publicCatalog(),
    policy: {
      ...publicPolicy(),
      integration: {
        ...flags,
        bound: saved.length,
        operator: saved.some((row) => row.personId === Number(policy.delivery.operatorPersonId))
      }
    },
    binds: bindRows(bundle.people)
  };
}

export async function syncDingBinds(user, isAdmin) {
  await readyDiary();
  if (!isAdmin) {
    return fail(403, "只有罗成可以改日报设置");
  }
  if (!dingPublic().app) {
    return fail(400, "钉钉企业应用未配置");
  }
  const bundle = await orgBundle();
  let proposals = [];
  try {
    proposals = await syncBinds(bundle.people);
  } catch (error) {
    return fail(502, error.publicMessage || "钉钉接口失败");
  }
  const settings = await getDiarySettings(user, true);
  settings.binds = bindRows(bundle.people, proposals);
  return settings;
}

export async function activateDing(user, isAdmin) {
  await readyDiary();
  if (!isAdmin) {
    return fail(403, "只有罗成可以改日报设置");
  }
  if (!dingPublic().app) {
    return fail(400, "钉钉企业应用未配置");
  }
  const bundle = await orgBundle();
  let proposals = [];
  try {
    proposals = await syncBinds(bundle.people);
  } catch (error) {
    return fail(502, error.publicMessage || "钉钉接口失败");
  }
  const agent = await discoverAgent();
  const attendance = await probeAttendance(bundle.people);
  if (attendance.ok && attendance.rows > 0) {
    policy.delivery = {
      ...policy.delivery,
      revision: policy.delivery.revision + 1,
      useSchedule: true,
      operatorPersonId: attendance.personId
    };
  } else if (attendance.ok) {
    policy.delivery = { ...policy.delivery, operatorPersonId: attendance.personId };
  }
  if (attendance.leaveOk) {
    policy.delivery = { ...policy.delivery, useLeave: true };
  }
  policy.delivery = { ...policy.delivery, remind: Boolean(agent.ok) };
  policy.revision += 1;
  await saveMeta("policy", policy);
  const settings = await getDiarySettings(user, true);
  settings.binds = bindRows(bundle.people, proposals);
  settings.activation = {
    agent: Boolean(agent.ok),
    agentNote: agent.error || "",
    appNames: agent.names || [],
    appName: agent.chosenName || "",
    schedule: Boolean(attendance.ok && attendance.rows > 0),
    scheduleRows: attendance.rows || 0,
    leave: Boolean(attendance.leaveOk),
    operator: Boolean(attendance.ok),
    note: attendance.error || ""
  };
  return settings;
}

export async function saveDingApp(user, input, isAdmin) {
  await readyDiary();
  if (!isAdmin) {
    return fail(403, "只有罗成可以改日报设置");
  }
  const saved = await saveAppConfig(input || {});
  if (!saved.ok) {
    return fail(400, saved.error || "应用凭证不完整");
  }
  policy.delivery = {
    ...policy.delivery,
    revision: policy.delivery.revision + 1,
    remind: true,
    remindAt: policy.delivery.remindAt || "18:00"
  };
  policy.revision += 1;
  await saveMeta("policy", policy);
  const settings = await getDiarySettings(user, true);
  settings.activation = { agent: true, remind: true };
  return settings;
}

export async function saveDingBinds(user, input, isAdmin) {
  await readyDiary();
  if (!isAdmin) {
    return fail(403, "只有罗成可以改日报设置");
  }
  const bundle = await orgBundle();
  const known = new Set(bundle.people.map((person) => Number(person.id)));
  const rows = (Array.isArray(input?.binds) ? input.binds : []).filter((row) => known.has(Number(row.personId)));
  await saveBinds(rows.map((row) => ({ personId: row.personId, userid: row.userid, match: "人工" })));
  return getDiarySettings(user, true);
}

export async function noteMemberAdded(personId) {
  await readyDiary();
  const date = shanghaiNow().date;
  const packed = await obligationBundle(date);
  const person = packed.bundle.people.find((item) => Number(item.id) === Number(personId));
  const roster = await rosterReader();
  if (!person || !roster.memberDept(person.id)) {
    return { sent: false };
  }
  const obligation = await diaryObligation({
    person,
    date,
    onRoster: true,
    templateFilled: roster.templateFilled(person, date),
    templateLabels: roster.templateLabels(person, date),
    bundle: packed.bundle,
    reportsByPerson: packed.reportsByPerson,
    attendance: packed.attendance
  });
  if (obligation.status !== "未报") {
    return { sent: false };
  }
  if (await usesDesktopReminders(person.id)) return { sent: false };
  const userid = dingUserOf(person.id);
  if (!userid) {
    return { sent: false };
  }
  const claimed = await claimReminder(person.id, `${date}#new`);
  if (!claimed) {
    return { sent: false };
  }
  try {
    await sendTaskNotice(userid, "待办事项", `今天的日报还没提交。截止日期 ${date}。`, workLink("todo"), "去处理", person.name);
    return { sent: true };
  } catch (error) {
    await releaseReminder(person.id, `${date}#new`);
    return { sent: false, error: error.publicMessage || "钉钉接口失败" };
  }
}

export async function reminderTargets(date) {
  await readyDiary();
  const packed = await obligationBundle(date);
  const roster = await rosterReader();
  const targets = [];
  for (const person of packed.bundle.people) {
    if (!roster.memberDept(person.id)) {
      continue;
    }
    const obligation = await diaryObligation({
      person,
      date,
      onRoster: true,
      templateFilled: roster.templateFilled(person, date),
      templateLabels: roster.templateLabels(person, date),
      bundle: packed.bundle,
      reportsByPerson: packed.reportsByPerson,
      attendance: packed.attendance
    });
    const bind = confirmedBinds().find((row) => row.personId === Number(person.id));
    if (obligation.status === "未报" && bind?.userid) {
      targets.push({ personId: Number(person.id), userid: bind.userid, name: person.name });
    }
  }
  return targets;
}

export async function runDiaryReminder(now = new Date()) {
  await readyDiary();
  const delivery = policy.delivery;
  if (!delivery.remind || !dingPublic().app || !dingPublic().agent) {
    return { sent: 0 };
  }
  const clock = shanghaiNow(now);
  if (!inRemindWindow(delivery.remindAt, clock.hm)) {
    return { sent: 0 };
  }
  const targets = await reminderTargets(clock.date);
  let sent = 0;
  for (const target of targets) {
    if (await usesDesktopReminders(target.personId)) continue;
    const claimed = await claimReminder(target.personId, clock.date);
    if (!claimed) {
      continue;
    }
    try {
      await sendWorkNotice(target.userid, target.name);
      sent += 1;
    } catch (error) {
      await releaseReminder(target.personId, clock.date);
      console.error("日报提醒未发出", error.publicMessage || "钉钉接口失败");
    }
  }
  return { sent };
}

let reminderTimer = null;
export function startDiaryReminder() {
  if (reminderTimer) {
    return;
  }
  reminderTimer = setInterval(() => {
    runDiaryReminder().catch((error) => {
      console.error("日报提醒未发出", error.publicMessage || error.message || "失败");
    });
  }, 30000);
  reminderTimer.unref?.();
}

export async function saveDiarySettings(user, input, isAdmin) {
  await readyDiary();
  if (!isAdmin) {
    return fail(403, "只有罗成可以改日报设置");
  }
  if (Array.isArray(input?.positions)) {
    if (Number(input.revision) && Number(input.revision) !== policy.revision) {
      return fail(409, "日报设置已有新版本");
    }
    policy.positions = input.positions.map((item) => String(item)).filter((item) => POSITIONS.includes(item));
    policy.revision += 1;
  }
  if (input?.delivery) {
    const remindAt = String(input.delivery.remindAt || "18:00");
    if (!/^\d{2}:\d{2}$/.test(remindAt)) {
      return fail(400, "提醒时间不合法");
    }
    policy.delivery = {
      revision: policy.delivery.revision + 1,
      useSchedule: Boolean(input.delivery.useSchedule),
      useLeave: Boolean(input.delivery.useLeave),
      remind: Boolean(input.delivery.remind),
      remindAt,
      operatorPersonId: Number(input.delivery.operatorPersonId) || 0
    };
    policy.revision += 1;
  }
  if (input?.catalog) {
    const result = await changeCatalog(current => Number(input.catalog.revision) && Number(input.catalog.revision) !== current.revision
      ? fail(409, "填报项目已更新，请重新打开设置") : cleanCatalog(input.catalog, current));
    if (!result.ok) return result;
  }
  await saveMeta("policy", policy);
  return getDiarySettings(user, true);
}

export function positionOptions() {
  return POSITIONS;
}
