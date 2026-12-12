import { readFileSync } from "node:fs";

const SOURCE = "xingmai-erp";
const standardCategoryPaths = JSON.parse(readFileSync(new URL("./category-paths.json", import.meta.url), "utf8"));
const DAY = 86_400_000;
const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0") + ":00");
const shanghaiDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" });
const shanghaiHour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", hour: "2-digit", hourCycle: "h23" });

function fail(status, message) {
  return Object.assign(new Error(message), { dataStatus: status });
}

function number(value) {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function first(row, ...fields) {
  for (const field of fields) {
    const value = number(row[field]);
    if (value !== null) return value;
  }
  return null;
}

function sum(rows, field) {
  const values = rows.map(row => number(row[field])).filter(value => value !== null);
  return values.length ? values.reduce((total, value) => total + value, 0) : null;
}

function ratio(amount, pay) {
  return amount !== null && pay !== null && pay !== 0 ? amount / pay : null;
}

function dayTime(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return NaN;
  const stamp = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value ? stamp : NaN;
}

function period(query, now) {
  const today = shanghaiDate.format(now);
  const { from, to } = query;
  if (!Number.isFinite(dayTime(from)) || !Number.isFinite(dayTime(to)) || from > to || to > today) {
    throw fail(400, "请选择有效的支付日期，结束日期不能晚于今天");
  }
  return { from, to, payTimeStart: from + " 00:00:00", payTimeEnd: to + " 23:59:59" };
}

function shopKey(value) {
  return String(value ?? "").trim();
}

function shopNameKey(value) {
  return shopKey(value).replace(/\s+/g, "").replace(/旗舰店$/, "旗舰");
}

function shopToken(id) {
  const parsed = Number(id);
  return Number.isSafeInteger(parsed) && String(parsed) === id ? parsed : id;
}

const LEGACY_FULL_ACCESS = new Set(["罗成", "luocheng", "韩梦凯", "沈子晗"]);

export function goodsReportAccess(user) {
  return accessFor(user, true);
}

async function accessFor(user, goodsReport = false) {
  const username = shopKey(user?.username);
  if (!username) throw fail(401, "请先登录");
  const [people, org, acl, policy] = await Promise.all([
    import("../people/store.js"),
    import("../people/org-board.js"),
    import("../people/site-acl.js"),
    import("../people/access-policy.js")
  ]);
  await Promise.all([people.hydratePeopleRoster(), org.hydrateOrgStores(), acl.hydrateSiteAcl()]);
  const actor = acl.canonicalActor(username);
  const scope = policy.storeScope(actor);
  if (scope.configured) {
    if (goodsReport) {
      // ERP directory IDs and organization roster IDs belong to different systems.
      return {
        all: acl.effectiveSiteAcl(actor).implicit === "max",
        allows: shop => scope.can(shop.shopName, "see") && scope.can(shop.shopName, "enter")
      };
    }
    return {
      all: scope.full("see") && scope.full("enter"),
      allows: shop => [shop.id, shop.shopName].some(key => scope.can(key, "see") && scope.can(key, "enter"))
    };
  }
  if (LEGACY_FULL_ACCESS.has(actor)) return { all: true };
  const lead = acl.canonicalPerson(username);
  if (!lead) return { all: false, allows: () => false };
  const members = people.listPeople().filter(person =>
    person.name === lead.name || [person.lineManager, person.supervisor, person.reserve].includes(lead.name) ||
    (lead.role === "经理" && /运营中心$/.test(lead.center || "") && person.center === lead.center)
  );
  const names = new Set(members.flatMap(person => person.visibleShops || []).map(item =>
    shopNameKey(typeof item === "string" ? item : item.shopName || item.name)
  ).filter(Boolean));
  const operators = new Set(members.map(person => shopKey(person.id)).filter(Boolean));
  return { all: false, allows: shop => names.has(shopNameKey(shop.shopName)) || operators.has(shopKey(shop.operatorId)) };
}

const SHOP_FIELDS = {
  payAmount: ["payAmount", "salesAmount"],
  orderCount: ["orderCount"],
  netOrderCount: ["netOrderCount", "netOrderCnt"],
  invalidAmount: ["invalidAmount", "invalidOrderAmount"],
  refundAmount: ["refundAmount"],
  netSales: ["netSalesAmount", "netAmount", "netSales"],
  promotionCost: ["totalPromotionCost", "promotionCost", "adCost"],
  profit: ["profit"],
  platformFee: ["platformCost", "platformFee"],
  saleFee: ["salesCost", "saleFee"],
  goodsCost: ["totalProductCost", "productCost"],
  netGoodsCost: ["totalNetProductCost", "netProductCost"],
  dropshipCount: ["dfOrderCount"],
  invalidCount: ["invalidOrderCount"],
  customFee: ["customFee"],
  materialFee: ["materialCost"],
  packFee: ["packCost"]
};

function metrics(row) {
  const values = Object.fromEntries(Object.entries(SHOP_FIELDS).map(([key, fields]) => [key, first(row, ...fields)]));
  return addRates(values, row);
}

function addRates(values, fields = {}) {
  const { payAmount, refundAmount, profit, promotionCost, goodsCost, netGoodsCost } = values;
  return {
    ...values,
    refundRate: first(fields, "refundRate") ?? ratio(refundAmount, payAmount),
    profitRate: first(fields, "profitRate") ?? ratio(profit, payAmount),
    promotionRate: first(fields, "promotionRate", "promotionCostRate") ?? ratio(promotionCost, payAmount),
    goodsCostRate: first(fields, "totalProductCostRate", "productCostRate") ?? ratio(goodsCost, payAmount),
    netGoodsCostRate: first(fields, "totalNetProductCostRate", "netProductCostRate") ?? ratio(netGoodsCost, payAmount)
  };
}

const CATEGORY_MONEY = ["payAmount", "refundAmount", "netSales", "invalidAmount", "promotionCost", "profit", "platformFee"];

function categoryAmounts(rows) {
  const values = rows.map(metrics);
  return Object.fromEntries(CATEGORY_MONEY.map(field => [field, sum(values, field)]));
}

function categoryIsMoreComplete(legacyPay, category) {
  return category?.payAmount != null && (legacyPay == null || category.payAmount - legacyPay > 0.01);
}

function shopValues(raw, live, category, realtimeDay) {
  const values = metrics(raw || {});
  const useCategory = categoryIsMoreComplete(values.payAmount, category);
  if (useCategory) {
    for (const field of CATEGORY_MONEY) values[field] = category[field];
    for (const field of ["orderCount", "netOrderCount", "saleFee", "goodsCost", "netGoodsCost", "dropshipCount", "invalidCount"]) {
      values[field] = null;
    }
  } else if (category) {
    for (const field of CATEGORY_MONEY) values[field] ??= category[field];
  }
  if (realtimeDay && live) {
    values.payAmount = first(live, realtimeDay + "PayAmount") ?? values.payAmount;
    if (realtimeDay === "today") values.orderCount = first(live, "todayOrderCnt") ?? values.orderCount;
  }
  return addRates(values);
}

function summary(shops, trend, category, includeToday) {
  const values = Object.fromEntries(Object.keys(SHOP_FIELDS).map(field => [field, sum(shops, field)]));
  const dayPay = sum(trend, "payAmount");
  const dailyReady = trend.length > 0 && dayPay != null && (includeToday
    ? dayPay > 0 && dayPay >= Math.max(values.payAmount ?? 0, category?.payAmount ?? 0) - 0.01
    : dayPay > 0 || !categoryIsMoreComplete(dayPay, category) && !(values.payAmount > 0));
  if (dailyReady) {
    for (const field of Object.keys(SHOP_FIELDS)) values[field] = sum(trend, field) ?? values[field];
  } else if (category) {
    const useCategory = categoryIsMoreComplete(values.payAmount, category);
    for (const field of CATEGORY_MONEY) {
      if (useCategory || values[field] == null) values[field] = category[field] ?? values[field];
    }
    if (useCategory) {
      values.orderCount = null;
      values.netOrderCount = null;
    }
  }
  if (!dailyReady && shops.some(shop => shop.payAmount > 0 && shop.orderCount == null)) values.orderCount = null;
  if (!dailyReady && shops.some(shop => shop.payAmount > 0 && shop.netOrderCount == null)) values.netOrderCount = null;
  return { values: addRates(values), dailyReady };
}

function pageRecords(result) {
  if (!Array.isArray(result?.records)) throw fail(502, "星脉 ERP 返回格式异常");
  return result.records;
}

async function allShops(erp, range, shopIds) {
  const records = [];
  const pageSize = 100;
  for (let pageNum = 1; ; pageNum += 1) {
    const page = await erp.erpPost("/product/jd/order/shop/page", {
      pageNum, pageSize, shopIds, filters: [], orderBy: "payAmount", asc: false,
      payTimeStart: range.payTimeStart, payTimeEnd: range.payTimeEnd
    });
    const rows = pageRecords(page);
    records.push(...rows);
    const total = number(page.total);
    const pages = number(page.totalPages);
    if (total !== null && records.length >= total) break;
    if (pages !== null && pageNum >= pages) {
      if (total !== null && records.length < total) throw fail(502, "星脉 ERP 店铺分页不完整");
      break;
    }
    if (!rows.length) {
      if (total !== null && records.length < total) throw fail(502, "星脉 ERP 店铺分页不完整");
      break;
    }
    if (total === null && pages === null && rows.length < pageSize) break;
    if (pageNum >= 40) throw fail(502, "星脉 ERP 店铺分页超出范围");
  }
  return records;
}

function limitedInteger(value, defaultValue, max) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : defaultValue;
}

function productImage(logo) {
  if (typeof logo !== "string" || logo.length > 260) return null;
  const imagePath = logo.trim();
  return /^jfs\/(?:[a-z0-9_-]+\/)+[a-z0-9_-]+\.(?:png|jpe?g|webp|avif|gif)$/i.test(imagePath)
    ? "https://img10.360buyimg.com/n1/" + imagePath
    : null;
}

function skuImage(value) {
  if (typeof value !== "string" || value.length > 1024) return null;
  const source = value.trim();
  if (/^(?:https?:)?\/\//i.test(source)) {
    let url;
    try {
      url = new URL(source, "https://img30.360buyimg.com");
    } catch {
      return null;
    }
    if (!/(?:^|\.)360buyimg\.com$/i.test(url.hostname) || url.username || url.password || url.port || url.pathname === "/") {
      return null;
    }
    url.protocol = "https:";
    return url.href;
  }
  const path = source.replace(/^\/+/, "").replace(/^popshop\//i, "");
  if (!/^(?:[a-z0-9_-]+\/)*[a-z0-9_!.-]+\.(?:png|jpe?g|webp|avif|gif)$/i.test(path)) return null;
  return "https://img30.360buyimg.com/popshop/" + path;
}

function product(row, shop) {
  const pay = first(row, "payAmount", "salesAmount");
  const rawRate = first(row, "refundRate");
  const refundRate = rawRate === null ? null : rawRate > 1 ? rawRate / 100 : rawRate;
  return {
    shopName: shop.shopName,
    erpShopId: shop.id,
    productId: shopKey(row.productId ?? row.spuId),
    productName: row.productName || row.skuName || "",
    imageUrl: skuImage(row.skuImg) ?? productImage(row.logo) ?? productImage(row.image),
    skuId: shopKey(row.skuId),
    growthStage: row.growthStage || "",
    orderCount: first(row, "orderCount"),
    netOrderCount: first(row, "netOrderCount", "netOrderCnt"),
    skuCount: first(row, "skuNum"),
    payAmount: pay,
    netSales: first(row, "netSalesAmount", "netAmount"),
    invalidAmount: first(row, "invalidAmount", "invalidOrderAmount"),
    profit: first(row, "profit"),
    promotionCost: first(row, "totalPromotionCost", "promotionCost"),
    netGoodsCost: first(row, "totalNetProductCost", "netProductCost"),
    refundRate,
    refundAmount: first(row, "totalRefundAmount", "refundAmount") ?? (pay !== null && refundRate !== null ? pay * refundRate : null)
  };
}

function biMetrics(raw = {}) {
  const row = { ...raw, ...raw.metrics };
  for (const key of Object.keys(row)) {
    if (key.endsWith("Rate") && number(row[key]) !== null) row[key] = number(row[key]) / 100;
  }
  return metrics(row);
}

function scopeIds(value, max, label) {
  if (value == null || value === "") return [];
  if (typeof value !== "string") throw fail(400, label + "格式无效");
  const ids = [...new Set(value.split(/[\s,，]+/).filter(Boolean))];
  if (ids.length > max || ids.some(id => !/^\d{1,25}$/.test(id))) throw fail(400, label + "格式无效或数量超出限制");
  return ids;
}

function biResult(result, key) {
  const records = result?.[key] ?? (key === "records" ? result?.list : result?.records);
  if (!Array.isArray(records)) throw fail(502, "星脉 ERP 返回格式异常");
  return records;
}

function biPeriods(row) {
  return Array.isArray(row.periods) ? row.periods.map(period => ({
    from: period.startDate ?? period.payTimeStart ?? period.date ?? "",
    to: period.endDate ?? period.payTimeEnd ?? period.date ?? "",
    ...biMetrics(period)
  })) : [];
}

function biProduct(row, shop) {
  const raw = { ...row, ...row.metrics };
  return {
    ...product(raw, shop),
    ...biMetrics(row),
    productId: shopKey(row.productId ?? row.spuId),
    skuId: shopKey(row.skuId),
    skuCount: first(raw, "skuNum"),
    productName: row.productName || row.skuName || "",
    promoteSkuIds: Array.isArray(row.promoteSkuIds) ? row.promoteSkuIds.join("、") : String(row.promoteSkuIds || ""),
    periods: biPeriods(row)
  };
}

function cycleOptions(query) {
  if (query.view !== "cycle") return {};
  const cycleType = { week: 1, month: 2, year: 3 }[query.cycle];
  return { periods: 7, ...(cycleType ? { cycleType } : {}) };
}

function rankOrder(query) {
  const fields = { payAmount: "salesAmount", orderCount: "orderCount", promotionCost: "promotionCost", profit: "profit", refundAmount: "refundAmount", skuCount: "skuNum" };
  return { orderBy: Object.hasOwn(fields, query.sort) ? fields[query.sort] : fields.payAmount, orderDirection: query.direction === "asc" ? "asc" : "desc" };
}

function categoryTree(rows) {
  const root = new Map();
  for (const row of rows) {
    const id = shopKey(row.thirdCategoryId ?? row.categoryId);
    const parents = [row.firstCategoryName, row.secondCategoryName].filter(Boolean);
    const names = [...(parents.length ? parents : standardCategoryPaths[id] || []), row.thirdCategoryName || row.categoryName]
      .filter(Boolean).flatMap(name => String(name).split(/\s*[/>›]\s*/)).filter(Boolean);
    if (!/^\d{1,25}$/.test(id) || !names.length) continue;
    let siblings = root;
    for (const [index, name] of names.entries()) {
      const key = index === names.length - 1 ? id : "group:" + names.slice(0, index + 1).join("/");
      if (!siblings.has(key)) siblings.set(key, { id: key, name, children: new Map() });
      siblings = siblings.get(key).children;
    }
  }
  const project = map => [...map.values()].map(node => ({ ...node, children: project(node.children) }));
  return project(root);
}

function comparison(records, now) {
  const hour = Number(shanghaiHour.format(now));
  const today = HOURS.map((key, index) => index <= hour ? sum(records.map(row => ({ amount: row.todayHourlyData?.[key] })), "amount") : null);
  const yesterday = HOURS.map(key => sum(records.map(row => ({ amount: row.yesterdayHourlyData?.[key] })), "amount"));
  return {
    throughHour: hour,
    todayPayAmount: sum(records, "todayPayAmount"),
    yesterdayPayAmount: sum(records, "yesterdayPayAmount"),
    today,
    yesterday,
    updatedAt: now.toISOString(),
    coverage: {
      today: HOURS.map(key => records.filter(row => number(row.todayHourlyData?.[key]) !== null).length),
      yesterday: HOURS.map(key => records.filter(row => number(row.yesterdayHourlyData?.[key]) !== null).length)
    }
  };
}

export function createDataOperations({
  loadErp = () => import("./erp.js"),
  getAccess = accessFor,
  now = () => new Date()
} = {}) {
  let directoryRequest;
  let realtimeRequest;
  const categoryCache = new Map();
  let detailQueue = Promise.resolve();

  async function context(user, key) {
    const access = await getAccess(user);
    const erp = await loadErp();
    if (!directoryRequest) {
      directoryRequest = erp.listErpShopMeta().finally(() => { directoryRequest = null; });
    }
    const meta = await directoryRequest;
    const available = Object.values(meta.names).filter(shop => access.all || access.allows(shop));
    const requested = Array.isArray(key) ? key : shopKey(key) ? [shopKey(key)] : [];
    const selected = new Set(requested);
    const shops = new Map(available.filter(shop => !selected.size || selected.has(shop.id)).map(shop => [shop.id, shop]));
    if (shops.size < selected.size) throw fail(403, "没有所选店铺的数据权限");
    return { erp, shops, wholeCompany: access.all && !selected.size };
  }

  async function realtimeRows(erp, shops) {
    if (!realtimeRequest) {
      realtimeRequest = erp.erpPost("/product/board/realtimeSalesRevenue", {}).finally(() => { realtimeRequest = null; });
    }
    const rows = await realtimeRequest;
    if (!Array.isArray(rows)) throw fail(502, "星脉 ERP 实时数据格式异常");
    return rows.filter(row => shops.has(shopKey(row.shopId)));
  }

  async function categoriesFor(erp, range, ids) {
    const data = await erp.erpPost("/product/channel/category/list", {
      startTime: range.payTimeStart,
      endTime: range.payTimeEnd,
      thirdCategoryIds: [],
      shopIds: ids.map(shopToken)
    });
    if (!Array.isArray(data)) throw fail(502, "星脉 ERP 品类数据格式异常");
    return data;
  }

  function shopCategories(erp, range, id) {
    const key = [range.from, range.to, id].join("|");
    const hit = categoryCache.get(key);
    if (hit && hit.until > Date.now()) return hit.request;
    if (categoryCache.size >= 1000) categoryCache.delete(categoryCache.keys().next().value);
    const entry = { until: Infinity };
    const request = detailQueue.then(() => categoriesFor(erp, range, [id]));
    // The ERP rejects bursts of individual category reports. Space requests shared by all page loads.
    detailQueue = request.catch(() => {}).then(() => new Promise(resolve => setTimeout(resolve, 150)));
    entry.request = request.then(rows => {
      entry.until = Date.now() + 180_000;
      return rows.length ? categoryAmounts(rows) : null;
    }).catch(() => {
      if (categoryCache.get(key) === entry) categoryCache.delete(key);
      return null;
    });
    categoryCache.set(key, entry);
    return entry.request;
  }

  return {
    async channel(user, query) {
      const range = period(query, now());
      const { erp, shops } = await context(user);
      if (!shops.size) return { ok: true, range, records: [], values: {}, shopCount: 0 };
      const result = await erp.erpPost("/product/jd/stat/channel/overview", {
        startDate: range.from, endDate: range.to, shopIds: [...shops.keys()].map(shopToken),
        dimension: "shop", onlyHasData: true, ...cycleOptions(query)
      });
      const records = biResult(result, "list").map(row => {
        const id = shopKey(row.shopId);
        if (!shops.has(id)) throw fail(502, "星脉 ERP 返回的店铺范围与查询不一致");
        return {
          erpShopId: id, shopName: shops.get(id).shopName, companyName: row.companyName || "",
          ...biMetrics(row), periods: biPeriods(row)
        };
      });
      return { ok: true, range, records, values: biMetrics(result.summary), shopCount: records.length };
    },

    async detail(user, query) {
      const range = period(query, now());
      const id = shopKey(query.erpShopId);
      if (!id) throw fail(400, "请选择店铺");
      const { erp, shops } = await context(user, id);
      const dimension = query.dimension === "spu" ? "spu" : "sku";
      const result = await erp.erpPost("/product/jd/stat/channel/detail", {
        shopId: shopToken(id), startDate: range.from, endDate: range.to,
        dimension, ...rankOrder(query), pageNum: 1, pageSize: 50
      });
      const records = biResult(result, "records").slice(0, 50).map(row => {
        if (row.shopId != null && shopKey(row.shopId) !== id) throw fail(502, "星脉 ERP 返回的商品范围与查询不一致");
        return biProduct(row, shops.get(id));
      });
      return { ok: true, records, values: biMetrics(result.summary), dimension };
    },

    async catalog(user, query) {
      const range = period(query, now());
      const selection = scopeIds(query.shopIds || query.erpShopId, 300, "店铺");
      const { erp, shops } = await context(user, selection);
      const page = limitedInteger(query.page, 1, 10000);
      const pageSize = limitedInteger(query.pageSize, 20, 50);
      const dimension = query.dimension === "sku" ? "sku" : "spu";
      const productIds = scopeIds(query.productIds, 50, "商品 ID");
      const skuIds = scopeIds(query.skuIds, 50, "SKU ID");
      const categoryIds = scopeIds(query.categoryIds, 3000, "类目").map(shopToken);
      if (!shops.size) return {
        ok: true, records: [], values: {}, pagination: { page, pageSize, pages: 1, count: 0 }
      };
      const result = await erp.erpPost("/product/jd/stat/channel/product/overview", {
        shopIds: [...shops.keys()].map(shopToken), startDate: range.from, endDate: range.to,
        pageNum: page, pageSize, dimension, includeZero: query.includeZero === true || query.includeZero === "true",
        categoryIds, productIds, skuIds, ...rankOrder(query), ...cycleOptions(query)
      });
      const records = biResult(result, "records").map(row => {
        const shop = shops.get(shopKey(row.shopId));
        if (!shop) throw fail(502, "星脉 ERP 返回的商品范围与查询不一致");
        return biProduct(row, shop);
      });
      const count = number(result.total) ?? records.length;
      return {
        ok: true, records, values: biMetrics(result.summary),
        pagination: { page, pageSize, pages: Math.max(1, Math.ceil(count / pageSize)), count }
      };
    },

    async biHistory(user, query) {
      const range = period(query, now());
      const { erp, shops } = await context(user, query.erpShopId);
      const start = new Date(dayTime(range.to) - 29 * DAY).toISOString().slice(0, 10);
      const rows = shops.size ? await erp.erpPost("/product/board/salesTrend", {
        type: 0, startDate: start + " 00:00:00", endDate: range.payTimeEnd, shopIds: [...shops.keys()].map(shopToken)
      }) : [];
      if (!Array.isArray(rows)) throw fail(502, "星脉 ERP 经营数据格式异常");
      return { ok: true, records: rows.filter(row => row.date).map(row => ({ name: row.date, ...metrics(row) })) };
    },

    async biCompare(user, query) {
      const { erp, shops } = await context(user, query.erpShopId);
      const currentYear = Number(shanghaiDate.format(now()).slice(0, 4));
      const years = [query.yearA ?? currentYear - 1, query.yearB ?? currentYear].map(Number);
      if (years.some(year => !Number.isInteger(year) || year < 2020 || year > currentYear)) throw fail(400, "请选择有效的对比年份");
      const series = await Promise.all(years.map(async year => {
        const rows = shops.size ? await erp.erpPost("/product/jd/stat/channel/compare/list", {
          startDate: year + "-01-01", endDate: year + "-12-31", shopIds: [...shops.keys()].map(shopToken)
        }) : [];
        if (!Array.isArray(rows)) throw fail(502, "星脉 ERP 业绩对比格式异常");
        return rows.map(row => ({ name: row.yearMonth, ...biMetrics(row) })).filter(row => row.name);
      }));
      return { ok: true, years, series };
    },

    async biCategories(user, query) {
      const range = period(query, now());
      const { erp, shops } = await context(user, query.erpShopId);
      const ids = [...shops.keys()];
      const raw = ids.length ? await categoriesFor(erp, range, ids) : [];
      const records = raw.map(row => ({
        id: shopKey(row.thirdCategoryId ?? row.categoryId), name: row.categoryName || row.thirdCategoryName || "",
        path: [row.firstCategoryName, row.secondCategoryName].filter(Boolean),
        productCount: first(row, "productCount"), ...metrics(row)
      })).filter(row => row.name);
      return { ok: true, records };
    },

    async categoryOptions(user, query) {
      const range = period(query, now());
      const { erp, shops } = await context(user, scopeIds(query.shopIds, 300, "店铺"));
      const rows = shops.size ? await categoriesFor(erp, range, [...shops.keys()]) : [];
      return { ok: true, records: categoryTree(rows) };
    },

    async goodsCards(user, query) {
      const { erp, shops } = await context(user, scopeIds(query.shopIds, 300, "店铺"));
      const rows = shops.size ? await erp.erpPost("/product/card/list", { shopIds: [...shops.keys()].map(shopToken) }) : [];
      if (!Array.isArray(rows)) throw fail(502, "星脉 ERP 商品指标格式异常");
      return {
        ok: true,
        records: rows.filter(card => card.cardName).map(card => ({
          name: card.cardName, description: card.ruleDesc || "", value: number(card.value),
          rate: number(card.rate), change: number(card.chainRate), fixed: card.cardType === "fixed"
        }))
      };
    },

    async biBrands(user, query) {
      const range = period(query, now());
      const { erp, shops } = await context(user, query.erpShopId);
      if (!shops.size) return { ok: true, records: [] };
      const data = await erp.erpPost("/product/channel/brand/page", {
        startTime: range.payTimeStart, endTime: range.payTimeEnd, shopIds: [...shops.keys()].map(shopToken),
        thirdCategoryIds: [], pageNum: 1, pageSize: 50, orderBy: "payAmount", asc: false
      });
      const records = biResult(data, "records").map(row => ({ name: row.brandName, ...metrics(row) })).filter(row => row.name);
      return { ok: true, records };
    },

    async shops(user, query) {
      const range = period(query, now());
      const { erp, shops, wholeCompany } = await context(user, query.erpShopId);
      const time = now();
      const today = shanghaiDate.format(time);
      const yesterday = shanghaiDate.format(new Date(time.getTime() - DAY));
      const realtimeField = range.from === range.to && (range.from === today ? "today" : range.from === yesterday ? "yesterday" : "");
      const ids = [...shops.keys()];
      const [raw, daily, live, categoryRows] = await Promise.all([
        ids.length ? allShops(erp, range, ids.map(shopToken)).catch(() => null) : [],
        wholeCompany ? erp.erpPost("/product/board/salesTrend", { startDate: range.payTimeStart, endDate: range.payTimeEnd }).catch(() => null) : [],
        realtimeField && ids.length ? realtimeRows(erp, shops).catch(() => []) : [],
        ids.length ? categoriesFor(erp, range, ids).catch(() => null) : []
      ]);
      if (!raw && !categoryRows && !daily?.length && !live.length) throw fail(502, "星脉 ERP 暂时无法读取经营数据");
      const liveByShop = new Map(live.map(row => [shopKey(row.shopId), row]));
      const byShop = new Map((raw || []).map(row => [shopKey(row.shopId ?? row.id), row]).filter(([id]) => shops.has(id)));
      for (const id of liveByShop.keys()) if (!byShop.has(id)) byShop.set(id, {});
      const category = categoryRows?.length ? categoryAmounts(categoryRows) : null;
      const existingPay = sum([...byShop.values()].map(metrics), "payAmount");
      const checkAllShops = categoryIsMoreComplete(existingPay, category);
      const needsCategory = category ? ids.filter(id => {
        const row = byShop.get(id);
        return checkAllShops || row && first(row, "refundAmount") === null;
      }) : [];
      const details = ids.length === 1
        ? new Map([[ids[0], category]])
        : new Map(await Promise.all(needsCategory.map(async id => [id, await shopCategories(erp, range, id)])));
      for (const [id, detail] of details) if (detail && !byShop.has(id)) byShop.set(id, {});
      const records = [...byShop].map(([id, row]) => ({
        erpShopId: id, shopName: shops.get(id).shopName,
        ...shopValues(row, liveByShop.get(id), details.get(id), realtimeField)
      }));
      const history = Array.isArray(daily) ? daily.map(row => ({ date: row.date, ...metrics(row) })).filter(row => row.date) : [];
      const totals = summary(records, history, category, range.to === today);
      if (range.to === today && !totals.dailyReady) {
        for (const row of history) {
          if (row.date === today && !(row.payAmount > 0)) {
            Object.assign(row, metrics({}));
          }
        }
      }
      records.sort((a, b) => (b.payAmount ?? -Infinity) - (a.payAmount ?? -Infinity) || a.shopName.localeCompare(b.shopName, "zh"));
      return {
        ok: true, source: SOURCE, range, records,
        report: {
          values: totals.values, history, shopCount: records.length, company: wholeCompany,
          hasCompanyDailyTotals: totals.dailyReady,
          incompleteShopPayments: records.some(row => row.payAmount === null),
          incompleteShopRefunds: records.some(row => row.payAmount > 0 && row.refundAmount === null),
          incompleteShopOrders: records.some(row => row.payAmount > 0 && row.orderCount === null)
        }
      };
    },

    async realtime(user, query) {
      const { erp, shops } = await context(user, query.erpShopId);
      if (shops.size && erp.realtimeSnapshot) {
        const { data, savedAt } = await erp.realtimeSnapshot();
        const records = data.filter(row => shops.has(shopKey(row.shopId)));
        return { ok: true, live: { ...comparison(records, new Date(savedAt)), shopsWithData: records.length, shopsInScope: shops.size } };
      }
      const records = shops.size ? await realtimeRows(erp, shops) : [];
      return { ok: true, source: SOURCE, live: { ...comparison(records, now()), shopsWithData: records.length, shopsInScope: shops.size } };
    },

    async options(user) {
      const { shops } = await context(user);
      const records = [...shops.values()].map(shop => ({ erpShopId: shop.id, shopName: shop.shopName }));
      records.sort((a, b) => a.shopName.localeCompare(b.shopName, "zh"));
      return { ok: true, source: SOURCE, records };
    },

    async categories(user, query) {
      const range = period(query, now());
      const { erp, wholeCompany } = await context(user, query.erpShopId);
      if (!wholeCompany) throw fail(403, "品类汇总需要全公司店铺数据权限");
      const data = await erp.erpPost("/product/channel/category/list", {
        startTime: range.payTimeStart, endTime: range.payTimeEnd, thirdCategoryIds: []
      });
      if (!Array.isArray(data)) throw fail(502, "星脉 ERP 品类数据格式异常");
      const categories = data.map(row => ({
        name: row.categoryName || "", productCount: first(row, "productCount"), ...metrics(row)
      })).filter(row => row.name);
      categories.sort((a, b) => (b.payAmount ?? -Infinity) - (a.payAmount ?? -Infinity));
      return { ok: true, source: SOURCE, categories };
    },

    async groups(user, query) {
      const { erp, shops } = await context(user, query.erpShopId);
      const data = shops.size ? await erp.erpPost("/product/channel/group/list", {}) : [];
      if (!Array.isArray(data)) throw fail(502, "星脉 ERP 店铺分组格式异常");
      const groups = data.flatMap(row => {
        const members = [...new Set((row.details || []).map(item => shopKey(item.shopId)))]
          .map(id => shops.get(id)).filter(Boolean);
        return members.length ? [{
          name: row.name || "未命名分组",
          members: members.map(shop => ({ erpShopId: shop.id, shopName: shop.shopName }))
        }] : [];
      });
      return { ok: true, source: SOURCE, groups };
    },

    async goods(user, query) {
      const range = period(query, now());
      const { erp, shops } = await context(user, query.erpShopId);
      const page = limitedInteger(query.page, 1, 10000);
      const pageSize = limitedInteger(query.pageSize, 20, 50);
      if (!shops.size) return { ok: true, source: SOURCE, records: [], pagination: { page, pageSize, pages: 1, count: 0 } };
      const result = await erp.erpPost("/product/jd/order/product/page", {
        payTimeStart: range.payTimeStart, payTimeEnd: range.payTimeEnd,
        pageNum: page, pageSize, shopIds: [...shops.keys()].map(shopToken), orderBy: "payAmount", asc: false
      });
      const raw = pageRecords(result);
      // A result from an unrequested shop invalidates ERP pagination as well as the rows.
      if (raw.some(row => !shops.has(shopKey(row.shopId)))) throw fail(502, "星脉 ERP 返回的商品范围与查询不一致");
      const records = raw.map(row => product(row, shops.get(shopKey(row.shopId))));
      const count = number(result.total) ?? records.length;
      const pages = Math.max(1, number(result.totalPages) ?? Math.ceil(count / pageSize));
      return { ok: true, source: SOURCE, records, pagination: { page, pageSize, pages, count } };
    }
  };
}
