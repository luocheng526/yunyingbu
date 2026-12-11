import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { fetchAllShopPages, getHomeArchivedKpis, mapErpKpis } from "../src/modules/home/erp-kpis.js";
import { createHomeKpiArchive, createHomeKpiCollector, homeKpiCollectionDays } from "../src/modules/home/erp-kpi-archive.js";

test("maps Xingmai shop summary onto homepage company fields", () => {
  const shopPage = {
    summary: {
      payAmount: 855933.41,
      refundAmount: 206561.69,
      profit: 414158.46,
      orderCount: 3241,
      totalPromotionCost: 362476.05,
      promotionRate: 0.4234862733,
      platformCost: 47718.34,
      salesCost: 410194.39,
      totalProductCost: 21827.6,
      invalidAmount: 266.0,
      jdStoreOrderCount: 2218,
      jdStoreOrderRate: 0.68435668,
      totalNetProductCost: 21791.6
    },
    records: [{ shopId: "25014981", shopName: "HYEGIIR医疗保健旗舰店", payAmount: 85607.81, totalPromotionCost: 32250.35 }]
  };
  const trend = [{ date: "2026-09-11", netSkuNum: 3762, promotionCost: 362476.05 }];
  const mapped = mapErpKpis(shopPage, trend);
  assert.equal(mapped.summary.payAmount, 855933.41);
  assert.equal(mapped.summary.totalPromotionCost, 362476.05);
  assert.equal(mapped.summary.platformFee, 47718.34);
  assert.equal(mapped.summary.saleFee, 410194.39);
  assert.equal(mapped.summary.goodsCost, 21827.6);
  assert.equal(mapped.summary.invalidAmount, 266.0);
  assert.equal(mapped.summary.jdOrders, 2218);
  assert.equal(mapped.summary.jdRatio, 0.68435668);
  assert.equal(mapped.summary.netSkuNum, 3762);
  assert.equal(mapped.summary.netGoodsCost, 21791.6);
  assert.equal(Math.round(mapped.summary.netSales * 100) / 100, 649371.72);
  assert.equal(mapped.records[0].shopId, "25014981");
});

test("ERP shop pages keep fetching until the last short page", async () => {
  const calls = [];
  const erp = {
    async erpPost(path, body) {
      calls.push({ path, pageNum: body.pageNum, pageSize: body.pageSize });
      if (body.pageNum === 1) {
        return { total: 3, records: [{ shopId: "1" }, { shopId: "2" }] };
      }
      return { total: 3, records: [{ shopId: "3" }] };
    }
  };
  const page = await fetchAllShopPages(erp, { payTimeStart: "2026-09-11 00:00:00", payTimeEnd: "2026-09-11 23:59:59" }, 2);
  assert.equal(page.records.length, 3);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].pageSize, 2);
});

test("homepage sums saved shop-day amounts and recalculates rates after applying shop scope", async () => {
  const shop = { storeId: "1", storeName: "可看的店" };
  const idle = { storeId: "2", storeName: "闲置店", statusKey: "idle" };
  const foreign = { storeId: "3", storeName: "其他店" };
  const first = "2026-12-09", last = "2026-12-10";
  const saved = new Map([
    [first, { records: [
      { shopId: "1", payAmount: 100, totalPromotionCost: 50, refundAmount: 20, profit: 12, jdOrders: 1, orderCount: 2 },
      { shopId: "2", payAmount: 1200 }
    ] }],
    [last, { records: [
      { shopId: "1", payAmount: 900, totalPromotionCost: 90, refundAmount: 20, profit: 88, jdOrders: 3, orderCount: 8 },
      { shopId: "3", payAmount: 4800 }
    ] }]
  ]);
  const result = await getHomeArchivedKpis({ from: first, to: last }, {
    getDutyStores: async () => ({ stores: [shop, idle, foreign], allowed: [shop, idle] }),
    archive: { readRange: async (from, to) => {
      assert.deepEqual([from, to], [first, last]);
      return { names: {}, days: saved };
    } },
    queue: days => assert.deepEqual(days, []),
    now: () => new Date("2026-12-11T01:00:00Z")
  });
  assert.equal(result.source, "mysql-xingmai-erp");
  assert.equal(result.dutyInfo.availableDays, 2);
  assert.deepEqual(result.records.map(row => row.shopId), ["1"]);
  assert.equal(result.dutyTotals.payAmount, 1000);
  assert.equal(result.dutyTotals.promotionRate, 0.14);
  assert.equal(result.dutyTotals.refundRate, 0.04);
  assert.equal(result.dutyTotals.profitRate, 0.1);
  assert.equal(result.dutyTotals.jdRatio, 0.4);
});

test("older ERP daily archives contribute only their saved fields, and date gaps can be backfilled", async () => {
  const day1 = "2026-12-08", day2 = "2026-12-09", day3 = "2026-12-10";
  const db = {
    dbMode: () => "mysql",
    getPool: async () => ({ async query(sql, params) {
      if (sql.startsWith("CREATE TABLE")) return [];
      if (sql.includes("report_day BETWEEN")) return [[
        { day: day3, payload: gzipSync(JSON.stringify({ records: [{ shopId: "1", payAmount: 80, jdOrders: 3, orderCount: 5 }] })) }
      ]];
      if (sql.includes("FROM data_bi_archive")) return [[]];
      assert.match(sql, /FROM data_erp_shop_days/);
      assert.deepEqual(params, [[day1, day2]]);
      return [[
        { day: day1, shopId: "1", shopName: "旧名", payAmount: 10, orderCount: 1 },
        { day: day1, shopId: "1", shopName: "新名", payAmount: 20, orderCount: 2 }
      ]];
    } })
  };
  const shop = { storeId: "1", storeName: "新名" };
  const result = await getHomeArchivedKpis({ from: day1, to: day3 }, {
    getDutyStores: async () => ({ stores: [shop], allowed: [shop] }),
    archive: createHomeKpiArchive({ loadDb: async () => db }),
    queue: days => assert.deepEqual(days, [day1, day2]),
    now: () => new Date("2026-12-11T01:00:00Z")
  });
  assert.equal(result.dutyInfo.expectedDays, 3);
  assert.equal(result.dutyInfo.availableDays, 2);
  assert.equal(result.dutyInfo.legacyDays, 1);
  assert.equal(result.dutyTotals.payAmount, 100);
  assert.equal(result.dutyTotals.orderCount, 7);
  assert.equal(result.dutyTotals.jdOrders, null);
  assert.equal(result.dutyTotals.jdRatio, null);
});

test("recovers yesterday from the existing Xingmai ERP archive while the order report is pending", async () => {
  const day = "2026-12-10";
  const shop = { storeId: "1", storeName: "运营店" };
  const shop2 = { storeId: "2", storeName: "其他店" };
  const db = {
    dbMode: () => "mysql",
    getPool: async () => ({ async query(sql, params) {
      if (sql.startsWith("CREATE TABLE")) return [];
      if (sql.includes("report_day BETWEEN")) return [[]];
      assert.match(sql, /FROM data_bi_archive WHERE dataset = 'channel'/);
      assert.deepEqual(params, [[day]]);
      return [[{ day, payload: gzipSync(JSON.stringify({ list: [
        { shopId: 1, metrics: { salesAmount: 662833.74, totalPromotionCost: 311995.85,
          refundAmount: 158718.66, orderCount: 3610, profit: 143020.26 } },
        { shopId: 2, metrics: { salesAmount: 5000, orderCount: 10 } }
      ] })) }]];
    } })
  };
  const result = await getHomeArchivedKpis({ from: day, to: day }, {
    getDutyStores: async () => ({ stores: [shop, shop2], allowed: [shop] }),
    archive: createHomeKpiArchive({ loadDb: async () => db }),
    queue: days => assert.deepEqual(days, [day]),
    now: () => new Date("2026-12-11T01:00:00Z")
  });
  assert.equal(result.dutyInfo.availableDays, 1);
  assert.equal(result.dutyTotals.payAmount, 662833.74);
  assert.equal(result.dutyTotals.orderCount, 3610);
  assert.equal(result.dutyTotals.profit, 143020.26);
  assert.equal(result.dutyTotals.jdOrders, null);
  assert.equal(Math.round(result.dutyTotals.promotionRate * 100), 47);
});

test("the background collector prioritizes today's snapshot and fills older requests independently", async () => {
  const stamp = new Date("2026-12-11T01:00:00Z");
  const today = "2026-12-11", older = "2025-01-01";
  const range = homeKpiCollectionDays(today);
  assert.equal(range.at(-1), "2025-01-21");
  const saved = new Map(range.slice(1).map(day => [day, stamp.getTime()]));
  saved.set("1970-01-01", stamp.getTime());
  const collected = [];
  const collector = createHomeKpiCollector({
    archive: {
      inventory: async () => saved,
      directory: async () => ({ names: { 1: { id: "1" } } }),
      save: async (day, data) => {
        assert.deepEqual(data.records, [{ shopId: "1" }]);
        saved.set(day, stamp.getTime());
      }
    },
    loadDirectory: () => assert.fail("an up-to-date directory must be reused"),
    collectDay: async (day, shops) => {
      assert.deepEqual(shops, ["1"]);
      collected.push(day);
      return [{ shopId: "1" }];
    },
    now: () => stamp
  });
  collector.queue([older]);
  await Promise.all([collector.run(), collector.run()]);
  await collector.run();
  assert.deepEqual(collected, [today, older]);
});
