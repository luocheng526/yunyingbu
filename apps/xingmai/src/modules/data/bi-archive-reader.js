import { archiveError, BI_ARCHIVE_START, BI_META_DAY, BI_PATHS } from "./bi-archive.js";
import { shanghaiYmd, shiftYmd, ymdList } from "./erp-days.js";

const ADDITIVE = /(?:Amount|Cost|Profit|Fee|Bill|Trade|Deduct|Refund|Count|Cnt|Commission|Freight|Qty|Num|Estimate|Sales|CostOld|AmountOld)$/i;
const DISTINCT = new Set(["productCount", "skuCount"]);
const RATES = {
  refundRate: [["refundAmount"], ["salesAmount", "payAmount"]],
  profitRate: [["profit"], ["salesAmount", "payAmount"]],
  promotionRate: [["totalPromotionCost", "promotionCost"], ["salesAmount", "payAmount"]],
  productCostRate: [["totalProductCost", "productCost"], ["salesAmount", "payAmount"]],
  netProductCostRate: [["totalNetProductCost", "netProductCost"], ["netAmount", "netSalesAmount"]]
};

function id(value) {
  return String(value ?? "");
}

function number(value) {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function first(row, keys) {
  for (const key of keys) {
    const n = number(row[key]);
    if (n !== null) return n;
  }
  return null;
}

function fields(row) {
  return row.metrics ? { ...row, ...row.metrics } : row;
}

function addMetrics(total, row) {
  for (const [key, val] of Object.entries(fields(row))) {
    if (DISTINCT.has(key) || (key !== "profit" && !ADDITIVE.test(key))) continue;
    const n = number(val);
    if (n !== null) total[key] = (total[key] ?? 0) + n;
  }
  return total;
}

function rates(total, percentage) {
  for (const [name, [amountKeys, baseKeys]] of Object.entries(RATES)) {
    const amount = first(total, amountKeys), base = first(total, baseKeys);
    if (amount !== null && base) total[name] = amount / base * (percentage ? 100 : 1);
  }
  return total;
}

function totalOf(rows, percentage = true) {
  return rates(rows.reduce(addMetrics, {}), percentage);
}

function sameScope(set, ids = []) {
  return set.size === ids.length && ids.every(value => set.has(id(value)));
}

function productId(row) {
  return id(row.productId ?? row.spuId);
}

function identity(row, scope, dimension) {
  return [id(row.shopId ?? scope), productId(row), dimension === "sku" ? id(row.skuId) : ""].join("/");
}

function combine(groups, key, row) {
  let group = groups.get(key);
  if (!group) {
    group = { row, totals: {}, count: 0 };
    groups.set(key, group);
  }
  group.count += 1;
  if (!group.row.skuImg && row.skuImg) group.row = { ...group.row, skuImg: row.skuImg };
  addMetrics(group.totals, row);
}

function combined(groups, { percentage = true, stripSku = false } = {}) {
  return [...groups.values()].map(({ row, totals, count }) => {
    // Keep descriptive fields and single-day values. Multi-day ratios use the corresponding monetary totals.
    const merged = count === 1 ? { ...row } : { ...row, ...rates(totals, percentage) };
    if (count > 1) {
      merged.metrics = row.metrics ? totals : undefined;
      for (const key of Object.keys(row)) {
        if ((key.endsWith("Rate") || DISTINCT.has(key)) && !Object.hasOwn(totals, key)) delete merged[key];
      }
    }
    if (stripSku) delete merged.skuId;
    return merged;
  });
}

function previousStart(end, cycleType, width) {
  if (cycleType === 3) return end.slice(0, 4) + "-01-01";
  if (cycleType === 2) return end.slice(0, 7) + "-01";
  if (cycleType === 1) {
    const weekday = new Date(end + "T00:00:00Z").getUTCDay();
    return shiftYmd(end, -((weekday + 6) % 7));
  }
  return shiftYmd(end, 1 - width);
}

async function addPeriods(rows, params, readRows, identity) {
  if (!rows.length || !params.periods) return;
  const mapped = new Map(rows.map(row => [identity(row), row]));
  for (const row of rows) row.periods = [];
  const width = ymdList(params.startDate, params.endDate).length;
  let from = params.startDate, to = params.endDate;
  for (let i = 0; i < params.periods && to >= BI_ARCHIVE_START; i += 1) {
    const startDate = from < BI_ARCHIVE_START ? BI_ARCHIVE_START : from;
    const results = new Map();
    let valid = true;
    for (const day of ymdList(startDate, to)) {
      const daily = await readRows(day);
      if (!daily) { valid = false; break; }
      for (const row of daily) {
        const key = identity(row);
        if (!mapped.has(key)) continue;
        if (!results.has(key)) results.set(key, {});
        addMetrics(results.get(key), row);
      }
    }
    if (valid) {
      for (const [key, metrics] of results) {
        mapped.get(key).periods.push({ startDate, endDate: to, metrics: rates(metrics, true) });
      }
    }
    to = shiftYmd(from, -1);
    from = previousStart(to, params.cycleType, width);
  }
}

function paged(rows, summary, params) {
  const { pageNum = 1, pageSize = 50, orderBy = "salesAmount" } = params;
  const ascending = params.asc === true || params.orderDirection === "asc";
  const total = rows.length;
  rows.sort((a, b) => {
    const left = number(fields(a)[orderBy]), right = number(fields(b)[orderBy]);
    if (left === null || right === null) return Number(left === null) - Number(right === null);
    return (ascending ? 1 : -1) * (left - right);
  });
  return { total, records: rows.slice((pageNum - 1) * pageSize, pageNum * pageSize), summary };
}

export function createBiArchiveReader({ store, clock = () => new Date() }) {
  async function required(day, key) {
    const record = await store.read(day, key);
    if (!record) throw archiveError(day === BI_META_DAY ? "报表资料正在入库，请稍后刷新" : day + " 的报表正在入库，请稍后刷新");
    return record;
  }

  function daysFor(params, partial = false) {
    const from = id(params.startDate ?? params.startTime).slice(0, 10);
    const to = id(params.endDate ?? params.endTime).slice(0, 10);
    const yesterday = shanghaiYmd(-1, clock());
    if (!partial && to > yesterday) throw archiveError("历史报表最晚可查到昨天，今天的数据次日入库", 400);
    if (!partial && from < BI_ARCHIVE_START) throw archiveError("归档数据从 " + BI_ARCHIVE_START + " 开始，请调整日期", 400);
    return ymdList(from < BI_ARCHIVE_START ? BI_ARCHIVE_START : from, to > yesterday ? yesterday : to);
  }

  function scopedRows(channel, shops) {
    return channel.list.filter(row => shops.has(id(row.shopId)));
  }

  async function channel(params, shops) {
    const groups = new Map(), summaries = [];
    const days = daysFor(params);
    for (const day of days) {
      const { data } = await required(day, "channel");
      const rows = scopedRows(data, shops);
      summaries.push(sameScope(shops, data.shopIds) && data.summary ? data.summary : totalOf(rows));
      for (const row of rows) combine(groups, id(row.shopId), row);
    }
    const list = combined(groups);
    await addPeriods(list, params, async day => {
      const record = await store.read(day, "channel");
      return record ? scopedRows(record.data, shops) : null;
    }, row => id(row.shopId));
    return { list, summary: summaries.length === 1 ? summaries[0] : totalOf(summaries) };
  }

  async function categoryNames(day, selected, optional) {
    if (!selected.size) return new Set();
    const snapshot = await (optional ? store.read(day, "categories") : required(day, "categories"));
    if (!snapshot) return null;
    const { data } = snapshot;
    return new Set(data.filter(row => selected.has(id(row.thirdCategoryId ?? row.categoryId)))
      .map(row => row.thirdCategoryName ?? row.categoryName).filter(Boolean));
  }

  async function products(params, shops, detail = false) {
    const groups = new Map(), summaries = [];
    const skuIds = new Set((params.skuIds ?? []).map(id));
    const productIds = new Set((params.productIds ?? []).map(id));
    const categoryIds = new Set((params.categoryIds ?? []).map(id));
    const stripSku = params.dimension === "spu" && skuIds.size > 0;
    const dimension = stripSku ? "sku" : params.dimension;
    const catalogKey = "catalog:" + dimension + (params.includeZero ? "" : ":active");
    const keyFor = row => identity(row, params.shopId, params.dimension);
    async function daily(day, optional = false) {
      let data;
      if (detail) {
        const { data: dayChannel } = await required(day, "channel");
        if (!scopedRows(dayChannel, shops).length) return { rows: [], data: { records: [] } };
        data = (await required(day, "detail:" + params.shopId + ":" + dimension)).data;
      } else {
        data = (await (optional ? store.read(day, catalogKey) : required(day, catalogKey)))?.data;
        if (!data) return null;
      }
      const names = await categoryNames(day, categoryIds, optional);
      if (!names) return null;
      const rows = data.records.filter(row => {
        if (!shops.has(id(row.shopId ?? params.shopId))) return false;
        const categoryId = id(row.thirdCategoryId ?? row.categoryId);
        return (!skuIds.size || skuIds.has(id(row.skuId))) &&
          (!productIds.size || productIds.has(productId(row))) &&
          (!categoryIds.size || (categoryId ? categoryIds.has(categoryId) : names.has(row.categoryName)));
      });
      return { rows, data };
    }
    for (const day of daysFor(params)) {
      const { rows, data } = await daily(day);
      const exactScope = detail || sameScope(shops, data.shopIds);
      const originalSummary = exactScope && !skuIds.size && !productIds.size && !categoryIds.size &&
        rows.length === data.records.length && data.summary;
      summaries.push(originalSummary || totalOf(rows));
      for (const row of rows) combine(groups, keyFor(row), row);
    }
    const result = paged(combined(groups, { stripSku }), summaries.length === 1 ? summaries[0] : totalOf(summaries), params);
    await addPeriods(result.records, params, async day => (await daily(day, true))?.rows, keyFor);
    return result;
  }

  async function taxonomy(params, shops, key) {
    const groups = new Map();
    for (const day of daysFor(params)) {
      const { data } = await required(day, "channel");
      const requests = sameScope(shops, data.shopIds) ? [key] : scopedRows(data, shops).map(row => key + ":" + row.shopId);
      for (const dataset of requests) {
        const snapshot = (await required(day, dataset)).data;
        for (const row of Array.isArray(snapshot) ? snapshot : snapshot.records) {
          const rowId = key === "categories" ? row.thirdCategoryId ?? row.categoryId : row.brandId ?? row.brandName;
          combine(groups, id(rowId), row);
        }
      }
    }
    const rows = combined(groups, { percentage: false });
    return key === "categories" ? rows : paged(rows, null, params);
  }

  async function trends(params, shops, monthly) {
    const trend = new Map(), incomplete = new Set();
    for (const day of daysFor(params, true)) {
      const key = monthly ? day.slice(0, 7) : day;
      const channel = await store.read(day, "channel");
      if (!channel) {
        incomplete.add(key);
        continue;
      }
      const whole = sameScope(shops, channel.data.shopIds);
      if (!monthly && whole) {
        const history = await store.read(day, "history");
        if (history?.data.length) {
          trend.set(day, { ...history.data[0], date: day });
          continue;
        }
      }
      const current = trend.get(key) ?? (monthly ? { yearMonth: key } : { date: key });
      const rows = whole && channel.data.summary ? [channel.data.summary] : scopedRows(channel.data, shops);
      for (const row of rows) addMetrics(current, row);
      trend.set(key, rates(current, monthly));
    }
    return [...trend].filter(([key]) => !incomplete.has(key)).map(([, data]) => data);
  }

  async function cards(shops) {
    const all = (await store.read(BI_META_DAY, "cards:all"))?.data;
    if (all && sameScope(shops, all.shopIds)) return all.records;
    if (shops.size === 1) return (await required(BI_META_DAY, "cards:" + [...shops][0])).data.records;
    const totals = new Map();
    for (const shop of shops) {
      const { data } = await required(BI_META_DAY, "cards:" + shop);
      for (const row of data.records) {
        const value = number(row.value);
        const key = id(row.cardId ?? row.cardName);
        const total = totals.get(key) ?? { ...row, value: null, rate: null, chainRate: null };
        if (value !== null) total.value = (total.value ?? 0) + value;
        totals.set(key, total);
      }
    }
    return [...totals.values()];
  }

  return {
    async listErpShopMeta() {
      return (await required(BI_META_DAY, "directory")).data;
    },
    async realtimeSnapshot() {
      const { data, savedAt } = await required(BI_META_DAY, "live");
      if (shanghaiYmd(0, new Date(savedAt)) !== shanghaiYmd(0, clock())) {
        throw archiveError("今天的实时销售快照正在更新，请稍后刷新");
      }
      return { data, savedAt };
    },
    async erpPost(path, params) {
      const shops = new Set((params.shopIds ?? (params.shopId == null ? [] : [params.shopId])).map(id));
      switch (path) {
        case BI_PATHS.channel: return channel(params, shops);
        case BI_PATHS.catalog: return products(params, shops);
        case BI_PATHS.detail: return products(params, shops, true);
        case BI_PATHS.categories: return taxonomy(params, shops, "categories");
        case BI_PATHS.brands: return taxonomy(params, shops, "brands");
        case BI_PATHS.history: return trends(params, shops, false);
        case BI_PATHS.compare: return trends(params, shops, true);
        case BI_PATHS.groups: return (await required(BI_META_DAY, "groups")).data;
        case BI_PATHS.cards: return cards(shops);
        default: throw new Error("不支持的归档报表");
      }
    }
  };
}
