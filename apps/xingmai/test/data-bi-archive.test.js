import assert from "node:assert/strict";
import test from "node:test";
import { archiveDays, BI_META_DAY, BI_PATHS, captureBiPages, createBiArchiveWorker } from "../src/modules/data/bi-archive.js";
import { createBiArchiveReader } from "../src/modules/data/bi-archive-reader.js";
import { createDataOperations } from "../src/modules/data/operations.js";

const oct1 = "2026-10-01", oct2 = "2026-10-02";
const morning = new Date("2026-10-03T02:10:00+08:00");
const shops = {
  1: { id: "1", shopName: "甲店" },
  2: { id: "2", shopName: "乙店" }
};

function memoryStore() {
  const entries = new Map();
  const key = (day, name) => day + "/" + name;
  return {
    read: async (day, name) => entries.get(key(day, name)),
    save: async (day, name, data, rows, savedAt) => {
      entries.set(key(day, name), { day, key: name, data, rows, savedAt });
    },
    inventory: async () => [...entries.values()],
    locked: async task => task()
  };
}

function fixture() {
  const store = memoryStore();
  const calls = [];
  const erp = {
    listErpShopMeta: async () => ({ names: shops }),
    async erpPost(path, params) {
      calls.push([path, params]);
      const day = (params.startDate ?? params.startTime)?.slice(0, 10);
      const shopIds = (params.shopIds ?? [params.shopId]).map(Number);
      const n = day === oct1 ? 100 : 200;
      const row = shopId => ({
        shopId, productId: shopId * 10, ...(params.dimension === "sku" ? { skuId: shopId * 100 } : {}),
        productName: "测试商品", categoryName: "台灯", salesAmount: n * shopId, orderCount: 2,
        skuImg: "//img11.360buyimg.com/popshop/example.jpg",
        metrics: { refundAmount: 10, refundRate: 1000 / (n * shopId), profit: 20 }
      });
      const records = shopIds.map(row);
      const summary = { salesAmount: records.reduce((sum, item) => sum + item.salesAmount, 0), metrics: { refundAmount: 10 * records.length } };
      switch (path) {
        case BI_PATHS.channel: return { list: records, summary };
        case BI_PATHS.catalog:
        case BI_PATHS.detail: return { records, total: records.length, summary };
        case BI_PATHS.categories: return [{ thirdCategoryId: 11, categoryName: "台灯", payAmount: summary.salesAmount }];
        case BI_PATHS.brands: return { records: [{ brandId: 123, brandName: "测试", payAmount: summary.salesAmount }], total: 1 };
        case BI_PATHS.cards: return [{ cardId: "1", cardName: "新品", value: records.length }];
        case BI_PATHS.history: return [{ date: day, salesAmount: summary.salesAmount }];
        case BI_PATHS.live: return [{ shopId: 1, todayPayAmount: 50 }, { shopId: 2, todayPayAmount: 60 }];
        case BI_PATHS.groups: return [{ name: "测试分组", details: [{ shopId: 1 }, { shopId: 2 }] }];
        default: throw new Error("unexpected request " + path);
      }
    }
  };
  return { store, calls, erp, options: { store, loadErp: async () => erp, clock: () => morning, yieldMs: 0, detailYieldMs: 0, jobsPerRun: 100 } };
}

test("dates include October 1 and save a day after the next 02:00 at UTC+8", () => {
  assert.deepEqual(archiveDays("2026-10-03", 1), [oct1]);
  assert.deepEqual(archiveDays("2026-10-03", 2), [oct1, oct2]);
  const run = archiveDays("2026-12-03", 9);
  assert.equal(run.length, 63);
  assert.equal(run[0], oct1);
  assert.equal(run.at(-1), "2026-12-02");
});

test("capture rejects a repeat or short page instead of silently marking it complete", async () => {
  const pages = [{ id: "1" }, { id: "2" }, { id: "3" }];
  const capture = await captureBiPages(async ({ pageNum }) => ({
    records: pages.slice((pageNum - 1) * 2, pageNum * 2), total: 3, summary: { salesAmount: 30 }
  }), row => row.id, 2);
  assert.deepEqual(capture.records, pages);
  assert.equal(capture.summary.salesAmount, 30);
  await assert.rejects(captureBiPages(async () => ({ records: pages.slice(0, 2), total: 3 }), row => row.id, 2),
    { code: "BI_PAGE_UNSTABLE" });
  await assert.rejects(captureBiPages(async ({ pageNum }) => ({ records: pageNum === 1 ? pages.slice(0, 2) : [], total: 3 }),
    row => row.id, 2), /提前结束/);
});

test("worker persists all datasets and restarting does not request completed days again", async () => {
  const { store, calls, options } = fixture();
  await createBiArchiveWorker(options).run();
  assert.equal((await store.read(oct1, "complete")).data.shopCount, 2);
  assert.equal((await store.read(oct2, "complete")).data.shopCount, 2);
  assert.equal((await store.read(oct2, "catalog:sku:active")).data.total, 2);
  assert.equal((await store.read(oct1, "detail:2:spu")).data.records.length, 1);
  const count = calls.length;
  await createBiArchiveWorker(options).run();
  assert.equal(calls.length, count);
  await createBiArchiveWorker({ ...options, clock: () => new Date("2026-10-04T02:10:00+08:00") }).run();
  assert.equal((await store.read("2026-10-03", "complete")).data.shopCount, 2);
  assert.equal(calls.slice(count).some(([, p]) => (p.startTime ?? p.startDate)?.startsWith(oct2)), false);
});

test("a run completes yesterday with bounded concurrency even with a small backfill batch", async () => {
  const { store, erp, options } = fixture();
  const manyShops = Object.fromEntries(Array.from({ length: 15 }, (_, i) => {
    const id = String(i + 1);
    return [id, { id, shopName: "店铺 " + id }];
  }));
  let inFlight = 0, peak = 0;
  const source = {
    listErpShopMeta: async () => ({ names: manyShops }),
    async erpPost(...args) {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      try {
        await new Promise(resolve => setTimeout(resolve, 1));
        const [path, params] = args;
        const response = await erp.erpPost(...args);
        if (path === BI_PATHS.detail && params.shopId === 1 && params.dimension === "sku") {
          const unassigned = { ...response.records[0], skuId: null, dimension: "spu" };
          return { ...response, records: [...response.records, unassigned], total: response.total + 1 };
        }
        return response;
      } finally {
        inFlight -= 1;
      }
    }
  };
  const worker = createBiArchiveWorker({ ...options, loadErp: async () => source, concurrency: 3, jobsPerRun: 1 });
  const first = await worker.run();
  assert.equal(peak, 3);
  assert.equal((await store.read(oct2, "complete")).data.shopCount, 15);
  const detail = (await store.read(oct2, "detail:1:sku")).data.records;
  assert.deepEqual(detail.map(row => row.skuId), [100, null]);
  assert.equal(await store.read(oct1, "complete"), undefined);
  assert.equal(first.more, true);
  const snapshots = (await store.inventory()).filter(row => row.day === oct2).length;
  const second = await worker.run();
  assert.equal(second.collected.some(key => key.startsWith(oct2)), false);
  assert.equal((await store.inventory()).filter(row => row.day === oct2).length, snapshots);
});

test("older detail batches resume with the remaining datasets and mark a completed day", async () => {
  const { store, calls, options } = fixture();
  const worker = createBiArchiveWorker({ ...options, detailJobsPerRun: 5 });
  const first = await worker.run();
  assert.equal(first.more, true);
  assert.equal((await store.read(oct2, "complete")).data.shopCount, 2);
  assert.equal(await store.read(oct1, "complete"), undefined);
  const saved = (await store.inventory()).filter(row => row.day === oct1 && row.key.includes(":") && !row.key.startsWith("catalog:"));
  assert.equal(saved.length, 5);
  const count = calls.length;
  const resumed = await createBiArchiveWorker({ ...options, detailJobsPerRun: 5 }).run();
  assert.equal(resumed.more, false);
  assert.equal(calls.length - count, 3);
  assert.equal((await store.read(oct1, "complete")).data.shopCount, 2);
});

test("archived channel, detail and product queries use scoped snapshots with sorting and filters", async () => {
  const { store, calls, options } = fixture();
  await createBiArchiveWorker(options).run();
  const hits = calls.length;
  const reader = createBiArchiveReader({ store, clock: () => morning });
  const service = createDataOperations({
    now: () => morning, loadErp: async () => reader,
    getAccess: async user => user.all ? { all: true } : { all: false, allows: shop => shop.id === "1" }
  });
  const range = { from: oct1, to: oct2 };
  const channel = await service.channel({ all: true }, { ...range, view: "cycle", cycle: "day" });
  assert.equal(channel.values.payAmount, 900);
  assert.equal(channel.records.find(row => row.erpShopId === "1").payAmount, 300);
  assert.equal(channel.records.find(row => row.erpShopId === "1").refundRate, 20 / 300);
  const daily = await service.channel({ all: true }, { from: oct2, to: oct2, view: "cycle" });
  assert.deepEqual(daily.records[0].periods.map(row => [row.from, row.payAmount]), [[oct2, 200], [oct1, 100]]);
  const details = await service.detail({}, { ...range, erpShopId: "1", dimension: "spu" });
  assert.equal(details.values.payAmount, 300);
  assert.equal(details.records[0].imageUrl, "https://img11.360buyimg.com/popshop/example.jpg");
  await assert.rejects(service.detail({}, { ...range, erpShopId: "2" }), { dataStatus: 403 });
  const goods = await service.catalog({}, { ...range, categoryIds: "11", skuIds: "100", dimension: "spu", includeZero: true });
  assert.equal(goods.records.length, 1);
  assert.equal(goods.records[0].payAmount, 300);
  assert.equal(goods.records[0].skuId, "");
  assert.equal((await service.catalog({}, { ...range, productIds: "20" })).pagination.count, 0);
  assert.equal((await service.goodsCards({ all: true }, {})).records[0].value, 2);
  const live = await service.realtime({}, {});
  assert.equal(live.live.todayPayAmount, 50);
  assert.equal(live.live.updatedAt, morning.toISOString());
  assert.equal(calls.length, hits);
});

test("missing archive is distinct from a successful empty response", async () => {
  const store = memoryStore();
  await store.save(BI_META_DAY, "directory", { names: shops }, 2, morning.getTime());
  await store.save(oct1, "channel", { list: [], shopIds: ["1", "2"] }, 0, morning.getTime());
  const reader = createBiArchiveReader({ store, clock: () => morning });
  const params = date => ({ shopIds: [1, 2], startDate: date, endDate: date });
  assert.deepEqual((await reader.erpPost(BI_PATHS.channel, params(oct1))).list, []);
  await assert.rejects(reader.erpPost(BI_PATHS.channel, params(oct2)), { dataStatus: 503 });
  await assert.rejects(reader.erpPost(BI_PATHS.channel, params("2026-10-03")), { dataStatus: 400 });
  await assert.rejects(reader.erpPost(BI_PATHS.channel, params("2026-09-30")), { dataStatus: 400 });
  assert.deepEqual(await reader.erpPost(BI_PATHS.compare, { ...params(oct1), endDate: oct2 }), []);
});
