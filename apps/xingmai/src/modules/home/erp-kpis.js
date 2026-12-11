import {
  erpShopIdTokens,
  filterRecordsByShopIds,
  inactiveErpIdsFromStores,
  isDutyOrgStore,
  orgStoreErpIds,
  parseIdList
} from "./org-shop-status.js";

function asNum(value) {
  if (value == null || value === "" || value === "—") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function firstNum(row, keys) {
  if (!row || typeof row !== "object") {
    return null;
  }
  for (const key of keys) {
    const n = asNum(row[key]);
    if (n != null) {
      return n;
    }
  }
  return null;
}

function sumField(rows, keys) {
  let total = 0;
  let ok = false;
  for (const row of rows || []) {
    const n = firstNum(row, keys);
    if (n != null) {
      total += n;
      ok = true;
    }
  }
  return ok ? total : null;
}

function payRange(query = {}) {
  const start = String(query.payTimeStart || query.from || "").trim();
  const end = String(query.payTimeEnd || query.to || "").trim();
  if (start && end) {
    return {
      payTimeStart: start.includes(" ") ? start : `${start} 00:00:00`,
      payTimeEnd: end.includes(" ") ? end : `${end} 23:59:59`
    };
  }
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
  return { payTimeStart: `${today} 00:00:00`, payTimeEnd: `${today} 23:59:59` };
}

function normalizeSummary(row, extra = {}) {
  const pay = firstNum(row, ["payAmount"]);
  const refund = firstNum(row, ["refundAmount"]);
  const promo = firstNum(row, ["totalPromotionCost", "promotionCost", "adCost"]);
  const orders = firstNum(row, ["orderCount"]);
  const jdOrders = firstNum(row, ["jdStoreOrderCount", "jdWarehouseOrderCount", "jdOrders"]);
  const jdRatio = firstNum(row, ["jdStoreOrderRate", "jdWarehouseRate", "jdRatio"]);
  const summary = {
    payAmount: pay,
    totalPromotionCost: promo,
    promotionRate: firstNum(row, ["promotionRate", "promotionCostRate"]),
    refundAmount: refund,
    refundRate: firstNum(row, ["refundRate"]),
    profit: firstNum(row, ["profit"]),
    profitRate: firstNum(row, ["profitRate"]),
    orderCount: orders,
    netOrderCount: firstNum(row, ["netOrderCount"]),
    platformFee: firstNum(row, ["platformCost", "platformFee"]),
    saleFee: firstNum(row, ["salesCost", "saleFee", "salesFee"]),
    goodsCost: firstNum(row, ["totalProductCost", "goodsCost", "totalGoodsCost"]),
    invalidAmount: firstNum(row, ["invalidAmount", "invalidOrderAmount"]),
    netSales: firstNum(row, ["netSales", "netSalesAmount", "netAmount"]) ?? (pay != null && refund != null ? pay - refund : null),
    jdOrders,
    jdRatio: jdRatio != null ? jdRatio : jdOrders != null && orders ? jdOrders / orders : null,
    netSkuNum: firstNum(row, ["netSkuNum", "netSalesQty"]) ?? extra.netSkuNum ?? null,
    netGoodsCost: firstNum(row, ["totalNetProductCost", "netGoodsCost", "netJxjPurchaseCost"]),
    todayPayAmount: firstNum(row, ["todayPayAmount"]),
    yesterdayPayAmount: firstNum(row, ["yesterdayPayAmount"])
  };
  if (summary.promotionRate == null && pay && promo != null) {
    summary.promotionRate = promo / pay;
  }
  if (summary.profitRate == null && pay && summary.profit != null) {
    summary.profitRate = summary.profit / pay;
  }
  if (summary.refundRate == null && pay && refund != null) {
    summary.refundRate = refund / pay;
  }
  return summary;
}

function publicShopRow(row) {
  if (!row || typeof row !== "object") {
    return null;
  }
  const mapped = normalizeSummary(row);
  mapped.shopId = String(row.shopId ?? row.id ?? "");
  mapped.shopName = row.shopName || "";
  return mapped.shopId || mapped.shopName ? mapped : null;
}

function summaryFromRecords(records, extra = {}) {
  return normalizeSummary(
    {
      payAmount: sumField(records, ["payAmount"]),
      refundAmount: sumField(records, ["refundAmount"]),
      totalPromotionCost: sumField(records, ["totalPromotionCost", "promotionCost", "adCost"]),
      profit: sumField(records, ["profit"]),
      orderCount: sumField(records, ["orderCount"]),
      netOrderCount: sumField(records, ["netOrderCount"]),
      netSales: sumField(records, ["netSales", "netSalesAmount", "netAmount"]),
      platformCost: sumField(records, ["platformFee", "platformCost"]),
      salesCost: sumField(records, ["saleFee", "salesCost", "salesFee"]),
      totalProductCost: sumField(records, ["goodsCost", "totalProductCost", "totalGoodsCost"]),
      invalidAmount: sumField(records, ["invalidAmount", "invalidOrderAmount"]),
      jdStoreOrderCount: sumField(records, ["jdOrders", "jdStoreOrderCount", "jdWarehouseOrderCount"]),
      totalNetProductCost: sumField(records, ["netGoodsCost", "totalNetProductCost", "netJxjPurchaseCost"]),
      netSkuNum: sumField(records, ["netSkuNum", "netSalesQty"]),
      todayPayAmount: sumField(records, ["todayPayAmount"]),
      yesterdayPayAmount: sumField(records, ["yesterdayPayAmount"])
    },
    extra
  );
}

async function loadErp() {
  try {
    return await import("../data/erp.js");
  } catch {
    return null;
  }
}

async function loadDutyStores(user) {
  const username = String(user?.username || "").trim();
  if (!username) throw Object.assign(new Error("请先登录"), { statusCode: 401 });
  const [people, board, acl, access, responsibility] = await Promise.all([
    import("../people/store.js"), import("../people/org-board.js"), import("../people/site-acl.js"),
    import("../people/access-policy.js"), import("../people/org-acl.js")
  ]);
  await people.hydratePeopleRoster();
  await board.hydrateOrgStores();
  await acl.hydrateSiteAcl();
  const actor = acl.canonicalActor(username);
  const permissions = access.storeScope(actor);
  const legacy = responsibility.scopeOf(actor);
  const stores = permissions.all;
  const allowed = stores.filter(store => {
    if (!isDutyOrgStore(store)) return false;
    if (!permissions.configured) return responsibility.rowMatchesScope(store, legacy);
    const cap = permissions.cap(store);
    return cap.see && cap.enter;
  });
  return { stores, allowed };
}

export function mapErpKpis(shopPage, trendRows, options = {}) {
  let records = (shopPage?.records || []).map(publicShopRow).filter(Boolean);
  const allow = options.allowIds instanceof Set ? options.allowIds : new Set(options.allowIds || []);
  const deny = options.denyIds instanceof Set ? options.denyIds : new Set(options.denyIds || []);
  const filtered = allow.size > 0 || deny.size > 0;
  if (filtered) {
    records = filterRecordsByShopIds(records, allow, deny);
  }
  const trend = Array.isArray(trendRows) ? trendRows : [];
  const extra = {
    netSkuNum: sumField(trend, ["netSkuNum", "netSalesQty"])
  };
  const summary = filtered
    ? summaryFromRecords(records, extra)
    : normalizeSummary(shopPage?.summary || {}, extra);
  if (!filtered) {
    if (summary.totalPromotionCost == null) {
      summary.totalPromotionCost = sumField(trend, ["promotionCost", "totalPromotionCost"]);
    }
    if (summary.platformFee == null) {
      summary.platformFee = sumField(trend, ["platformCost", "platformFee"]);
    }
    if (summary.saleFee == null) {
      summary.saleFee = sumField(trend, ["salesCost", "saleFee"]);
    }
    if (summary.goodsCost == null) {
      summary.goodsCost = sumField(trend, ["totalProductCost", "goodsCost"]);
    }
    if (summary.invalidAmount == null) {
      summary.invalidAmount = sumField(trend, ["invalidAmount"]);
    }
    if (summary.jdOrders == null) {
      summary.jdOrders = sumField(trend, ["jdStoreOrderCount", "jdOrders"]);
    }
    if (summary.netGoodsCost == null) {
      summary.netGoodsCost = sumField(trend, ["totalNetProductCost", "netGoodsCost", "netJxjPurchaseCost"]);
    }
    if (summary.netSkuNum == null) {
      summary.netSkuNum = extra.netSkuNum;
    }
    if (summary.jdRatio == null && summary.jdOrders != null && summary.orderCount) {
      summary.jdRatio = summary.jdOrders / summary.orderCount;
    }
  }
  return { summary, records, filtered };
}

export async function fetchAllShopPages(erp, range, pageSize = 200, shopIds = []) {
  let pageNum = 1;
  let merged = null;
  const records = [];
  const ids = Array.isArray(shopIds) ? shopIds : [];
  for (;;) {
    const page = await erp.erpPost("/product/jd/order/shop/page", {
      pageNum,
      pageSize,
      shopIds: erpShopIdTokens(ids),
      orderBy: "payAmount",
      asc: false,
      filters: [],
      ...range
    });
    if (!merged) {
      merged = page || {};
    }
    const rows = (page && (page.records || page.list)) || [];
    for (const row of rows) {
      records.push(row);
    }
    const total = Number((page && (page.total ?? page.totalCount)) || 0);
    if (!rows.length || rows.length < pageSize || (total && records.length >= total) || pageNum >= 20) {
      break;
    }
    pageNum += 1;
  }
  return { ...(merged || {}), records };
}

async function fetchDutyShopReport(erp, range, shopIds) {
  try {
    return await fetchAllShopPages(erp, range, 200, shopIds);
  } catch (error) {
    // Channel reports use calendar days, while the order report accepts exact timestamps.
    const start = /^(\d{4}-\d{2}-\d{2}) 00:00:00$/.exec(range.payTimeStart);
    const end = /^(\d{4}-\d{2}-\d{2}) 23:59:59$/.exec(range.payTimeEnd);
    if (!start || !end || error.statusCode === 401 || error.statusCode === 403) throw error;

    const report = await erp.erpPost("/product/jd/stat/channel/overview", {
      startDate: start[1], endDate: end[1], shopIds: erpShopIdTokens(shopIds),
      dimension: "shop", onlyHasData: true
    }).catch(() => null);
    if (!Array.isArray(report?.list)) throw error;

    return {
      records: report.list.filter(row => row?.shopId != null).map(row => {
        const fields = { ...row, ...row.metrics };
        // Recalculate ratios from the underlying totals because the channel API returns percentages.
        return {
          shopId: row.shopId,
          shopName: row.shopName,
          payAmount: firstNum(fields, ["salesAmount", "payAmount"]),
          totalPromotionCost: firstNum(fields, ["totalPromotionCost", "promotionCost"]),
          refundAmount: firstNum(fields, ["refundAmount"]),
          profit: firstNum(fields, ["profit"]),
          orderCount: firstNum(fields, ["orderCount"]),
          netOrderCount: firstNum(fields, ["netOrderCount", "netOrderCnt"]),
          platformCost: firstNum(fields, ["platformCost"]),
          salesCost: firstNum(fields, ["salesCost"]),
          totalProductCost: firstNum(fields, ["totalProductCost", "productCost"]),
          invalidAmount: firstNum(fields, ["invalidAmount"]),
          netAmount: firstNum(fields, ["netAmount", "netSalesAmount"]),
          jdStoreOrderCount: firstNum(fields, ["jdStoreOrderCount", "jdStoreOrderCnt"]),
          netSkuNum: firstNum(fields, ["netSkuNum", "netSalesQty"]),
          totalNetProductCost: firstNum(fields, ["totalNetProductCost", "netProductCost"])
        };
      })
    };
  }
}

function erpName(value) {
  return String(value || "").replace(/\s+/g, "").replace(/旗舰店$/, "旗舰").toLowerCase();
}

export async function resolveErpShopScope(query = {}, stores = [], allowed = stores, names = {}) {
  const requested = parseIdList(query, "shopIds");
  const excluded = new Set(parseIdList(query, "excludeShopIds"));
  const directory = Object.values(names);
  const byName = new Map();
  for (const shop of directory) {
    const key = erpName(shop.shopName);
    if (key) byName.set(key, (byName.get(key) || []).concat(String(shop.id)));
  }
  function idsOf(store) {
    const supplied = orgStoreErpIds(store);
    if (!directory.length) return supplied;
    const direct = supplied.filter(id => Object.hasOwn(names, id));
    if (direct.length) return direct;
    const namesToMatch = [store.storeName, ...String(store.formerNames || "").split(/[、,，;]/)];
    const options = new Set(namesToMatch.flatMap(name => byName.get(erpName(name)) || []));
    return options.size === 1 ? [...options] : [];
  }
  for (const id of inactiveErpIdsFromStores(stores)) excluded.add(id);
  for (const store of stores) {
    if (store.kind !== "店群" && !isDutyOrgStore(store)) idsOf(store).forEach(id => excluded.add(id));
  }
  const approved = new Map();
  for (const store of allowed) {
    if (!isDutyOrgStore(store)) continue;
    for (const id of idsOf(store)) {
      if (!excluded.has(id)) approved.set(id, store);
    }
  }
  const selected = requested.length ? requested.filter(id => approved.has(id)) : [...approved.keys()];
  return {
    allowIds: new Set(selected),
    denyIds: excluded,
    shops: approved,
    skipErp: !selected.length
  };
}

function categoryTotals(rows) {
  // Orders in multiple product categories would otherwise be counted repeatedly.
  return normalizeSummary({
    payAmount: sumField(rows, ["payAmount"]),
    refundAmount: sumField(rows, ["refundAmount"]),
    netSales: sumField(rows, ["netSalesAmount"]),
    totalPromotionCost: sumField(rows, ["totalPromotionCost"]),
    profit: sumField(rows, ["profit"]),
    platformCost: sumField(rows, ["platformCost"]),
    invalidAmount: sumField(rows, ["invalidAmount"])
  });
}

function mergeIncompleteTotals(shop, category, todayRows) {
  const categoryUsed = category.payAmount != null &&
    (shop.payAmount == null || category.payAmount - shop.payAmount > 0.01);
  const livePay = sumField(todayRows, ["todayPayAmount"]);
  const liveOrders = sumField(todayRows, ["todayOrderCnt"]);
  if (!categoryUsed && livePay == null && liveOrders == null) {
    return shop.payAmount == null
      ? { summary: normalizeSummary({ totalPromotionCost: shop.totalPromotionCost }), salesSource: "missing" }
      : { summary: shop, salesSource: "shop-day" };
  }
  const money = categoryUsed ? category : shop;
  const pay = livePay ?? money.payAmount;
  const orderCount = liveOrders ?? (categoryUsed ? null : shop.orderCount);
  const promo = money.totalPromotionCost ?? shop.totalPromotionCost;
  const profit = money.profit;
  const refund = money.refundAmount;
  const platform = money.platformFee;
  const summary = {
    ...shop, payAmount: pay, orderCount, refundAmount: refund, netSales: money.netSales,
    totalPromotionCost: promo, profit, platformFee: platform,
    invalidAmount: money.invalidAmount,
    netOrderCount: categoryUsed ? null : shop.netOrderCount,
    jdOrders: categoryUsed ? null : shop.jdOrders,
    jdRatio: categoryUsed || liveOrders != null ? null : shop.jdRatio,
    netSkuNum: categoryUsed ? null : shop.netSkuNum,
    saleFee: categoryUsed ? null : shop.saleFee,
    goodsCost: categoryUsed ? null : shop.goodsCost,
    netGoodsCost: categoryUsed ? null : shop.netGoodsCost,
    refundRate: pay > 0 && refund != null ? refund / pay : null,
    profitRate: pay > 0 && profit != null ? profit / pay : null,
    promotionRate: pay > 0 && promo != null ? promo / pay : null
  };
  return { summary, salesSource: livePay != null ? "realtime" : categoryUsed ? "category" : "shop-day" };
}

export async function getHomeErpKpis(query = {}, {
  user, getDutyStores = loadDutyStores, getErp = loadErp, now = () => new Date()
} = {}) {
  const range = payRange(query);
  const duty = await getDutyStores(user);
  const erp = await getErp();
  if (!erp || typeof erp.erpPost !== "function") {
    return { ok: false, error: "数据中心 ERP 客户端未挂上" };
  }
  const names = duty.allowed.length ? (await erp.listErpShopMeta()).names : {};
  const scope = await resolveErpShopScope(query, duty.stores, duty.allowed, names);
  if (scope.skipErp) {
    const totals = normalizeSummary({});
    return {
      ok: true,
      source: "xingmai-erp",
      range,
      summary: totals,
      dutyTotals: totals,
      dutyInfo: { count: 0, salesSource: "missing" },
      records: [],
      skippedErp: true
    };
  }
  const shopIds = [...scope.allowIds];
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(now());
  const todayOnly = range.payTimeStart === today + " 00:00:00" && range.payTimeEnd === today + " 23:59:59";
  const [shopPage, categories, realtime] = await Promise.all([
    fetchDutyShopReport(erp, range, shopIds),
    erp.erpPost("/product/channel/category/list", {
      startTime: range.payTimeStart, endTime: range.payTimeEnd, thirdCategoryIds: [], shopIds: erpShopIdTokens(shopIds)
    }).catch(() => null),
    todayOnly ? erp.erpPost("/product/board/realtimeSalesRevenue", {}).catch(() => null) : []
  ]);
  const mapped = mapErpKpis(shopPage, [], {
    allowIds: scope.allowIds,
    denyIds: scope.denyIds
  });
  const liveRows = filterRecordsByShopIds(Array.isArray(realtime) ? realtime : [], scope.allowIds, scope.denyIds);
  const { summary, salesSource } = mergeIncompleteTotals(mapped.summary, categoryTotals(Array.isArray(categories) ? categories : []), liveRows);
  const records = mapped.records.map(row => ({ ...row, shopName: scope.shops.get(row.shopId)?.storeName || names[row.shopId]?.shopName || row.shopName }));
  return {
    ok: true,
    source: "xingmai-erp",
    range,
    summary,
    // The site guard removes unscoped summary fields. This aggregate only includes approved ERP IDs.
    dutyTotals: summary,
    dutyInfo: { count: shopIds.length, salesSource, ordersAvailable: summary.orderCount != null },
    records,
    skippedErp: false
  };
}
