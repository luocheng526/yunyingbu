import { Router } from "express";
import { orgNavFlags } from "../home/nav-items.js";

const owners = { shen: "沈子晗", han: "韩梦凯" };
const rankingLimit = 150;
const failure = (status, message) => Object.assign(new Error(message), { status });
const dayInChina = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" });

function validDate(day) {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + "T00:00:00Z");
  return Number.isFinite(+date) && date.toISOString().startsWith(day);
}

// Organization row IDs are not ERP IDs. Resolve the business shop ID first,
// then use an unambiguous current shop name for missing or outdated IDs.
export function centerShopIds(stores, directory, center) {
  const byId = new Set(directory.map(shop => String(shop.erpShopId)));
  const byName = new Map();
  for (const shop of directory) {
    const name = shop.shopName?.trim();
    if (name) byName.set(name, byName.has(name) ? null : String(shop.erpShopId));
  }
  const assignments = new Map();
  for (const store of stores) {
    const id = [store.shopId, store.storeId].map(value => String(value ?? "").trim()).find(value => byId.has(value))
      || byName.get(store.storeName?.trim());
    if (!id) continue;
    const owner = store.manager?.trim() || store.team?.replace(/^精铺组\s*/, "").trim();
    if (!assignments.has(id)) assignments.set(id, new Set());
    assignments.get(id).add(owner);
  }
  return [...assignments].filter(([, names]) => names.size === 1 && names.has(owners[center])).map(([id]) => id);
}

export async function readTopGoods(user, center, { from, to }, read) {
  if (!user?.username) throw failure(401, "请先登录");
  if (!Object.hasOwn(owners, center)) throw failure(404, "运营中心不存在");
  const leaf = user.siteAcl?.paths?.["/" + center + "/top100-products"];
  if (!orgNavFlags(user)[center] || (user.siteAcl?.configured && leaf && !leaf.enter)) throw failure(403, "没有此运营中心的访问权限");
  if (!validDate(from) || !validDate(to) || from > to || to > dayInChina.format(new Date())) {
    throw failure(400, "请选择有效的支付日期范围");
  }
  const [org, directory] = await Promise.all([read("/api/people/org/stores"), read("/api/data/goods/shops")]);
  if (!org.ok || !Array.isArray(org.stores) || directory.source !== "mysql-bi-archive" || !Array.isArray(directory.records)) {
    throw failure(502, "无法读取店铺归属或授权店铺");
  }
  const ids = centerShopIds(org.stores, directory.records, center);
  const result = { from, to, shopCount: ids.length, records: [] };
  if (!ids.length) return result; // An empty shopIds filter means all shops to the catalog.
  const params = { from, to, shopIds: ids.join(","), dimension: "spu", sort: "profit", direction: "desc", pageSize: 50, includeZero: false };
  const seen = new Set();
  for (let page = 1; result.records.length < rankingLimit; page++) {
    const report = await read("/api/data/goods/catalog", { ...params, page });
    if (report.source !== "mysql-bi-archive" || !Array.isArray(report.records)) throw failure(502, "商品总览归档读取失败");
    for (const row of report.records) {
      if (!ids.includes(String(row.erpShopId))) throw failure(502, "商品归属与所选中心不一致");
      const key = row.erpShopId + "/" + row.productId;
      if (seen.has(key)) continue;
      seen.add(key);
      if (row.profit != null && row.profit !== "" && Number.isFinite(Number(row.profit))) result.records.push(row);
    }
    if (report.records.length < params.pageSize || page >= report.pagination.pages) break;
  }
  result.records.sort((a, b) => Number(b.profit) - Number(a.profit));
  result.records = result.records.slice(0, rankingLimit);
  return result;
}

// The existing report endpoints enforce the caller's store permissions and
// read the BI database. Keep the destination on this service's own listener.
function sessionReader(req) {
  return async (route, body) => {
    const response = await fetch("http://127.0.0.1:" + req.socket.localPort + route, {
      method: body ? "POST" : "GET", redirect: "error",
      headers: { cookie: req.headers.cookie || "", "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json();
    if (!response.ok) throw failure(response.status, data.error || "商品总览读取失败");
    return data;
  };
}

export function topGoodsRouter(openSource = async req => ({ user: req.user, read: sessionReader(req) })) {
  const router = Router();
  router.get("/:center", async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    try {
      const { user, read } = await openSource(req);
      res.json(await readTopGoods(user, req.params.center, req.query, read));
    } catch (error) {
      const status = [400, 401, 403, 404, 502, 503].includes(error.status) ? error.status : 502;
      res.status(status).json({ error: error.data?.error || (error.status ? error.message : "暂时无法读取数据库归档，请稍后重试") });
    }
  });
  return router;
}
