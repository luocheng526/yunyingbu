import assert from "node:assert/strict";
import test from "node:test";
import express, { Router } from "express";
import { createDataOperations } from "../src/modules/data/operations.js";
import { attachDataReports } from "../src/modules/data/router.js";

const range = { from: "2026-11-14", to: "2026-11-14" };
const authorized = { id: "1", shopName: "可见店铺" };
const denied = { id: "2", shopName: "其他店铺" };

function kit(respond, all = false) {
  const calls = [];
  const erp = {
    async listErpShopMeta() { return { names: { 1: authorized, 2: denied } }; },
    async erpPost(path, body) {
      calls.push({ path, body });
      return respond(path, body);
    }
  };
  const operations = createDataOperations({
    loadErp: async () => erp,
    getAccess: async user => ({ all, allows: shop => user?.username === "staff" && shop.id === authorized.id }),
    now: () => new Date("2026-12-02T02:15:00Z")
  });
  return { operations, calls };
}

const staff = { username: "staff" };

test("BI product searches pass exact IDs, dimension, period and a scoped page to the ERP", async () => {
  const { operations, calls } = kit(() => ({
    total: 21, summary: { metrics: { salesAmount: 100, refundRate: 25 } },
    records: [{ shopId: "1", productId: "100000000000991", skuId: "0123", metrics: { salesAmount: 40, refundRate: 25 } }]
  }));
  const result = await operations.catalog(staff, {
    ...range, shopIds: "1", productIds: "100000000000991", skuIds: "0123",
    dimension: "sku", page: "2", view: "cycle", cycle: "week", includeZero: "true"
  });
  assert.deepEqual(calls, [{
    path: "/product/jd/stat/channel/product/overview",
    body: {
      shopIds: [1], startDate: range.from, endDate: range.to, pageNum: 2, pageSize: 20,
      dimension: "sku", includeZero: true, categoryIds: [], productIds: ["100000000000991"], skuIds: ["0123"],
      orderBy: "salesAmount", orderDirection: "desc", periods: 7, cycleType: 1
    }
  }]);
  assert.deepEqual(result.pagination, { page: 2, pageSize: 20, pages: 2, count: 21 });
  assert.equal(result.records[0].skuId, "0123");
  assert.equal(result.values.refundRate, 0.25);
  await assert.rejects(operations.catalog(staff, { ...range, shopIds: "1,2" }), { dataStatus: 403 });
  await assert.rejects(operations.catalog(staff, { ...range, skuIds: "not-an-ID" }), { dataStatus: 400 });
  assert.equal(calls.length, 1);
});

test("channel and ranked shop detail use scoped reports and reject out-of-scope rows", async () => {
  const { operations, calls } = kit(path => path.endsWith("overview")
    ? { list: [{ shopId: "1", metrics: { salesAmount: 120 }, periods: [{ date: range.from, metrics: { salesAmount: 120 } }] }],
      summary: { metrics: { salesAmount: 120, promotionRate: 21 } } }
    : { records: [{ shopId: 1, productId: "151", metrics: { salesAmount: 40 } }], summary: {} });
  const all = await operations.channel(staff, range);
  assert.equal(all.records[0].payAmount, 120);
  assert.equal(all.records[0].periods[0].from, range.from);
  assert.equal(all.values.promotionRate, 0.21);
  const selected = await operations.detail(staff, { ...range, erpShopId: "1", dimension: "spu" });
  assert.equal(selected.records[0].productId, "151");
  assert.deepEqual(calls[0].body.shopIds, [1]);
  assert.equal(calls[1].body.pageSize, 50);
  assert.equal(calls[1].body.dimension, "spu");
  const foreign = kit(() => ({ list: [{ shopId: "2" }], summary: {} })).operations;
  await assert.rejects(foreign.channel(staff, range), { dataStatus: 502 });
  await assert.rejects(operations.detail(staff, { ...range, erpShopId: "2" }), { dataStatus: 403 });
});

test("category options keep the hierarchy and only request visible shops", async () => {
  const { operations, calls } = kit(() => [
    { thirdCategoryId: "748", categoryName: "加湿器", firstCategoryName: "家用电器", secondCategoryName: "生活电器" },
    { thirdCategoryId: "749", categoryName: "净化器", firstCategoryName: "家用电器", secondCategoryName: "生活电器" }
  ]);
  const data = await operations.categoryOptions(staff, range);
  assert.deepEqual(calls[0].body.shopIds, [1]);
  assert.equal(data.records[0].name, "家用电器");
  assert.deepEqual(data.records[0].children[0].children.map(node => node.id), ["748", "749"]);
});

test("production access resolver requires a signed-in user before loading dependencies", async () => {
  const operations = createDataOperations({ loadErp: () => assert.fail("ERP should not load before sign-in") });
  await assert.rejects(operations.options(null), { dataStatus: 401 });
});

test("shop access is enforced before querying, including an empty scope and an explicit denied selection", async () => {
  const { operations, calls } = kit(() => assert.fail("ERP should receive no business query"));
  await assert.rejects(operations.shops(staff, { ...range, from: "2026-11-31" }), { dataStatus: 400 });
  await assert.rejects(operations.goods(staff, { ...range, erpShopId: "2" }), { dataStatus: 403 });
  await assert.rejects(operations.categories(staff, range), { dataStatus: 403 });
  assert.deepEqual((await operations.options(staff)).records, [{ erpShopId: "1", shopName: "可见店铺" }]);
  assert.deepEqual((await operations.shops({}, range)).records, []);
  assert.deepEqual((await operations.goods({}, range)).pagination, { page: 1, pageSize: 20, pages: 1, count: 0 });
  assert.equal(calls.length, 0);
});

test("shop report filters upstream rows and calculates rate from scoped amounts", async () => {
  const { operations, calls } = kit(() => ({ total: 2, totalPages: 1, records: [
    { shopId: "1", payAmount: 200, refundAmount: 20, invalidAmount: 0, netAmount: 174, promotionCost: 32, salesCost: 17 },
    { shopId: "2", payAmount: 900, refundAmount: 50 }
  ] }));
  const result = await operations.shops(staff, range);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.body.shopIds.length === 1 && call.body.shopIds[0] === 1));
  assert.equal(calls[0].body.payTimeEnd, "2026-11-14 23:59:59");
  assert.deepEqual(result.records.map(row => row.erpShopId), ["1"]);
  assert.equal(result.records[0].invalidAmount, 0);
  assert.equal(result.records[0].platformFee, null);
  assert.equal(result.report.values.payAmount, 200);
  assert.equal(result.report.values.refundRate, 0.1);
  assert.equal(result.report.values.netSales, 174);
  assert.equal(result.report.values.promotionRate, 0.16);
});

test("company payment uses ERP daily salesAmount while missing store metrics remain missing", async () => {
  const { operations } = kit(path => path.endsWith("salesTrend")
    ? [{ date: range.from, salesAmount: 360, orderCount: "12", refundAmount: 30 }]
    : { total: 1, totalPages: 1, records: [{ shopId: "1", profit: 45 }] }, true);
  const result = await operations.shops(staff, range);
  assert.equal(result.records[0].payAmount, null);
  assert.equal(result.report.values.payAmount, 360);
  assert.equal(result.report.values.orderCount, 12);
  assert.equal(result.report.values.refundAmount, 30);
  assert.equal(result.report.history[0].date, range.from);
  assert.equal(result.report.hasCompanyDailyTotals, true);
});

test("a fee-only row gets named store sales and refund from scoped ERP categories", async () => {
  const { operations, calls } = kit((path, body) => {
    if (path.endsWith("category/list")) {
      assert.deepEqual(body.shopIds, [1]);
      return [
        { payAmount: 100, orderCount: 4, refundAmount: 15, netSalesAmount: 83 },
        { payAmount: 40, orderCount: 4, refundAmount: 5, netSalesAmount: 35 }
      ];
    }
    assert.match(path, /shop\/page$/);
    return { total: 1, totalPages: 1, records: [{ shopId: "1", payAmount: 0, orderCount: 0, profit: -6 }] };
  });
  const result = await operations.shops(staff, range);
  assert.equal(calls.length, 2);
  assert.equal(result.records[0].shopName, "可见店铺");
  assert.equal(result.records[0].payAmount, 140);
  assert.equal(result.records[0].refundAmount, 20);
  assert.equal(result.records[0].netSales, 118);
  assert.equal(result.records[0].orderCount, null);
  assert.equal(result.report.values.orderCount, null);
});

test("today does not replace ERP live sales with zeros in the company daily report", async () => {
  const today = "2026-12-02";
  const { operations } = kit((path, body) => {
    if (path.endsWith("salesTrend")) return [{ date: today, salesAmount: 0, orderCount: 0, refundAmount: 0 }];
    if (path.endsWith("realtimeSalesRevenue")) return [{ shopId: "1", todayPayAmount: 125, todayOrderCnt: 3 }];
    if (path.endsWith("category/list")) return body.shopIds.includes(1) ? [{ payAmount: 120, refundAmount: 22 }] : [];
    return { total: 0, totalPages: 0, records: [] };
  }, true);
  const result = await operations.shops(staff, { from: today, to: today });
  assert.equal(result.report.values.payAmount, 125);
  assert.equal(result.report.values.orderCount, 3);
  assert.equal(result.report.values.refundAmount, 22);
  assert.equal(result.report.history[0].payAmount, null);
  assert.equal(result.report.hasCompanyDailyTotals, false);
});

test("real-time comparison uses ERP hours, preserves zeros, and excludes future and other shops", async () => {
  const { operations } = kit(path => {
    assert.match(path, /realtimeSalesRevenue$/);
    return [
      { shopId: "1", todayPayAmount: 96, yesterdayPayAmount: 72, todayHourlyData: { "00:00": 0, "10:00": 96, "11:00": 250 }, yesterdayHourlyData: { "10:00": 30 } },
      { shopId: "2", todayPayAmount: 1000, todayHourlyData: { "10:00": 1000 } }
    ];
  });
  const scoped = await operations.realtime(staff, {});
  assert.equal(scoped.live.todayPayAmount, 96);
  assert.equal(scoped.live.today[0], 0);
  assert.equal(scoped.live.today[1], null);
  assert.equal(scoped.live.today[10], 96);
  assert.equal(scoped.live.today[11], null);
  assert.equal(scoped.live.yesterday[10], 30);
  assert.equal(scoped.live.shopsWithData, 1);
});

test("goods return scoped totals and exact refund amounts, with separate successful empty results", async () => {
  const { operations, calls } = kit((_path, body) => body.pageNum === 1
    ? { total: 35, totalPages: 2, records: [
      { shopId: "1", productId: "90071992547409937", productName: "商品 A", logo: "jfs/t1/ example.jpg", payAmount: 100, skuNum: 7, netOrderCount: 4, totalRefundAmount: 28, refundRate: 0.2 }
    ] }
    : { total: 0, totalPages: 0, records: [] });
  const firstPage = await operations.goods(staff, range);
  assert.deepEqual(calls[0].body.shopIds, [1]);
  assert.equal(firstPage.pagination.count, 35);
  assert.equal(firstPage.records[0].productId, "90071992547409937");
  assert.equal(firstPage.records[0].netOrderCount, 4);
  assert.equal(firstPage.records[0].skuCount, 7);
  assert.equal(firstPage.records[0].refundAmount, 28);
  assert.equal(firstPage.records[0].imageUrl, null);
  const next = await operations.goods(staff, { ...range, page: "2" });
  assert.deepEqual(next.records, []);
  assert.equal(next.pagination.count, 0);
});

test("product data turns a valid ERP logo into a JD image and keeps missing or invalid logos empty", async () => {
  const { operations } = kit(() => ({
    total: 4, totalPages: 1, records: [
      { shopId: "1", productId: "11", logo: "jfs/t1/589330/15/6793/image.webp" },
      { shopId: "1", productId: "12", logo: "https://untrusted.example/image.jpg" },
      { shopId: "1", productId: "13", logo: "jfs/t1/../../other.jpg" },
      { shopId: "1", productId: "14" }
    ]
  }));
  const page = await operations.goods(staff, range);
  assert.deepEqual(page.records.map(row => row.imageUrl), [
    "https://img10.360buyimg.com/n1/jfs/t1/589330/15/6793/image.webp", null, null, null
  ]);
});

test("BI reports render their SKU image field in both product overview and shop detail", async () => {
  const rows = [
    { shopId: "1", productId: "11", skuImg: "/jfs/t1/589330/15/6793/main.jpg" },
    { shopId: "1", productId: "12", skuImg: "http://img12.360buyimg.com/n1/s450x450_jfs/main.webp" },
    { shopId: "1", productId: "13", skuImg: "//img30.360buyimg.com/popshop/jfs/main.jpg" },
    { shopId: "1", productId: "14", skuImg: "https://360buyimg.com.untrusted.example/main.jpg" },
    { shopId: "1", productId: "15", skuImg: "/jfs/../main.jpg", logo: "jfs/t1/589330/15/6793/legacy.webp" },
    { shopId: "1", productId: "16", skuImg: "/popshop/jfs/main.jpg" },
    { shopId: "1", productId: "17" }
  ];
  const { operations } = kit(() => ({ total: rows.length, records: rows }));
  const expected = [
    "https://img30.360buyimg.com/popshop/jfs/t1/589330/15/6793/main.jpg",
    "https://img12.360buyimg.com/n1/s450x450_jfs/main.webp",
    "https://img30.360buyimg.com/popshop/jfs/main.jpg",
    null,
    "https://img10.360buyimg.com/n1/jfs/t1/589330/15/6793/legacy.webp",
    "https://img30.360buyimg.com/popshop/jfs/main.jpg",
    null
  ];
  const overview = await operations.catalog(staff, range);
  const detail = await operations.detail(staff, { ...range, erpShopId: "1" });
  assert.deepEqual(overview.records.map(row => row.imageUrl), expected);
  assert.deepEqual(detail.records.map(row => row.imageUrl), expected);
});

test("report HTTP routes preserve private responses and reject out-of-scope ERP pagination", async () => {
  const { operations } = kit(() => ({ total: 9, records: [{ shopId: "2", productId: "1" }] }));
  const router = express();
  router.use((req, _res, next) => { req.user = staff; next(); });
  const reports = Router();
  attachDataReports(reports, operations);
  router.use("/api/data", reports);
  const server = router.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));
    const base = "http://127.0.0.1:" + server.address().port;
    const denied = await fetch(base + "/api/data/goods/report?" + new URLSearchParams({ ...range, erpShopId: "2" }));
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("cache-control"), "private, no-store");
    const upstream = await fetch(base + "/api/data/goods/report?" + new URLSearchParams(range));
    assert.equal(upstream.status, 502);
    assert.equal((await upstream.json()).ok, false);
    const options = await fetch(base + "/api/data/goods/options");
    assert.deepEqual((await options.json()).records.map(row => row.erpShopId), ["1"]);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
