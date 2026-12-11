import assert from "node:assert/strict";
import test from "node:test";
import { archiveDays, archiveReviewDays, BI_META_DAY, BI_PATHS, captureBiPages, createBiArchiveStore, createBiArchiveWorker } from "../src/modules/data/bi-archive.js";
import { createBiArchiveReader } from "../src/modules/data/bi-archive-reader.js";
import { createDataOperations } from "../src/modules/data/operations.js";

const jan1 = "2026-01-01", jan2 = "2026-01-02";
const morning = new Date("2026-01-03T08:10:00+08:00");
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

function withReviews(store) {
  const stages = new Map(), checks = new Map();
  return {
    stages, checks,
    store: {
      ...store,
      stage(reviewDay) {
        if (!stages.has(reviewDay)) stages.set(reviewDay, memoryStore());
        return stages.get(reviewDay);
      },
      reviews: async () => [...checks.values()],
      async publishReview(day, reviewDay) {
        const stage = stages.get(reviewDay);
        assert.ok(await stage.read(day, "complete"));
        assert.ok(await stage.read(day, "brands"));
        for (const snapshot of (await stage.inventory()).filter(row => row.day === day)) {
          await store.save(day, snapshot.key, snapshot.data, snapshot.rows, snapshot.savedAt);
        }
        checks.set(day, { day, due: reviewDay });
      }
    }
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
      const n = day === jan1 ? 100 : 200;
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

test("dates include January 1 and save a day after the next 08:00 at UTC+8", () => {
  assert.deepEqual(archiveDays("2026-01-03", 7), [jan1]);
  assert.deepEqual(archiveDays("2026-01-03", 8), [jan1, jan2]);
  const run = archiveDays("2026-12-03", 9);
  assert.equal(run.length, 336);
  assert.equal(archiveDays("2026-10-01", 8).length, 273);
  assert.equal(run[0], jan1);
  assert.equal(run.at(-1), "2026-12-02");
});

test("checks review two days back every day, plus the previous month on day 3", () => {
  assert.deepEqual(archiveReviewDays("2026-12-04", 7), []);
  const first = { day: "2026-12-02", due: "2026-12-04", kind: "daily" };
  const second = { day: "2026-12-03", due: "2026-12-05", kind: "daily" };
  const third = { day: "2026-12-04", due: "2026-12-06", kind: "daily" };
  assert.deepEqual(archiveReviewDays("2026-12-04", 8), [first]);
  assert.deepEqual(archiveReviewDays("2026-12-05", 7), [first]);
  assert.deepEqual(archiveReviewDays("2026-12-05", 8), [second, first]);
  assert.deepEqual(archiveReviewDays("2026-12-06", 8), [third, second, first]);
  assert.equal(archiveReviewDays("2027-01-03", 7).some(job => job.kind === "monthly"), false);
  const december = archiveReviewDays("2027-01-03", 8).filter(job => job.kind === "monthly");
  assert.equal(december.length, 31);
  assert.equal(december[0].day, "2026-12-31");
  assert.equal(december.at(-1).day, "2026-12-01");
  assert.ok(december.every(job => job.due === "2027-01-03"));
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
  assert.equal((await store.read(jan1, "complete")).data.shopCount, 2);
  assert.equal((await store.read(jan2, "complete")).data.shopCount, 2);
  assert.equal((await store.read(jan2, "catalog:sku:active")).data.total, 2);
  assert.equal((await store.read(jan1, "detail:2:spu")).data.records.length, 1);
  const count = calls.length;
  await createBiArchiveWorker(options).run();
  assert.equal(calls.length, count);
  await createBiArchiveWorker({ ...options, clock: () => new Date("2026-01-04T08:10:00+08:00") }).run();
  assert.equal((await store.read("2026-01-03", "complete")).data.shopCount, 2);
  assert.equal(calls.slice(count).some(([, p]) => (p.startTime ?? p.startDate)?.startsWith(jan2)), false);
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
  assert.equal((await store.read(jan2, "complete")).data.shopCount, 15);
  const detail = (await store.read(jan2, "detail:1:sku")).data.records;
  assert.deepEqual(detail.map(row => row.skuId), [100, null]);
  assert.equal(await store.read(jan1, "complete"), undefined);
  assert.equal(first.more, true);
  const snapshots = (await store.inventory()).filter(row => row.day === jan2).length;
  const second = await worker.run();
  assert.equal(second.collected.some(key => key.startsWith(jan2)), false);
  assert.equal((await store.inventory()).filter(row => row.day === jan2).length, snapshots);
});

test("older detail batches resume with the remaining datasets and mark a completed day", async () => {
  const { store, calls, options } = fixture();
  const worker = createBiArchiveWorker({ ...options, detailJobsPerRun: 5 });
  const first = await worker.run();
  assert.equal(first.more, true);
  assert.equal((await store.read(jan2, "complete")).data.shopCount, 2);
  assert.equal(await store.read(jan1, "complete"), undefined);
  const saved = (await store.inventory()).filter(row => row.day === jan1 && row.key.includes(":") && !row.key.startsWith("catalog:"));
  assert.equal(saved.length, 5);
  const count = calls.length;
  const resumed = await createBiArchiveWorker({ ...options, detailJobsPerRun: 5 }).run();
  assert.equal(resumed.more, false);
  assert.equal(calls.length - count, 3);
  assert.equal((await store.read(jan1, "complete")).data.shopCount, 2);
});

test("a daily review publishes only after every dataset passes, and resumes an interrupted review", async () => {
  const { store, erp, calls, options } = fixture();
  const reviewedDay = "2026-12-02", due = "2026-12-04", yesterday = "2026-12-03";
  await createBiArchiveWorker({
    ...options, clock: () => new Date("2026-12-03T08:10:00+08:00"), jobsPerRun: 0
  }).run();
  assert.ok(await store.read(reviewedDay, "complete"));
  const lastChannel = (await store.read(reviewedDay, "channel")).data.summary.salesAmount;
  const { store: reviewable, stages, checks } = withReviews(store);
  let now = new Date("2026-12-04T07:59:00+08:00"), failBrand = true;
  const source = {
    ...erp,
    async erpPost(path, params) {
      const value = await erp.erpPost(path, params);
      const day = (params.startDate ?? params.startTime)?.slice(0, 10);
      if (day === reviewedDay && path === BI_PATHS.channel) value.summary.salesAmount = lastChannel + 500;
      if (day === reviewedDay && path === BI_PATHS.brands && params.shopIds.length === 2 && failBrand) {
        throw Object.assign(new Error("brand request failed"), { statusCode: 502 });
      }
      return value;
    }
  };
  const configuration = { ...options, store: reviewable, loadErp: async () => source, clock: () => now, jobsPerRun: 0 };
  let worker = createBiArchiveWorker(configuration);
  await worker.run();
  assert.equal(await store.read(yesterday, "channel"), undefined);
  assert.equal(stages.size, 0);

  now = new Date("2026-12-04T08:00:00+08:00");
  await worker.run();
  assert.ok(await store.read(yesterday, "complete"));
  assert.equal((await stages.get(due).read(reviewedDay, "channel")).data.summary.salesAmount, lastChannel + 500);
  assert.equal((await store.read(reviewedDay, "channel")).data.summary.salesAmount, lastChannel);
  assert.equal(checks.size, 0);

  failBrand = false;
  const before = calls.length;
  // A new worker keeps the staged data in the store and only fetches what is missing.
  worker = createBiArchiveWorker(configuration);
  await worker.run();
  assert.deepEqual(calls.slice(before).map(([path]) => path), [BI_PATHS.brands]);
  assert.equal((await store.read(reviewedDay, "channel")).data.summary.salesAmount, lastChannel + 500);
  assert.deepEqual(await reviewable.reviews(), [{ day: reviewedDay, due }]);
  await worker.run();
  assert.equal(calls.length, before + 1);
});

test("archives created by the previous 02:00 schedule are corrected after 08:00", async () => {
  const { store, erp, options } = fixture();
  const day = "2026-12-03", due = "2026-12-04";
  let now = new Date("2026-12-04T08:00:00+08:00");
  await createBiArchiveWorker({ ...options, clock: () => now, jobsPerRun: 0 }).run();
  const original = (await store.read(day, "channel")).data;
  await store.save(day, "channel", original, original.list.length, Date.parse("2026-12-04T02:00:00+08:00"));
  const { store: reviewable, checks } = withReviews(store);
  const timedErp = {
    ...erp,
    async erpPost(path, params) {
      const result = await erp.erpPost(path, params);
      if (path === BI_PATHS.channel && params.startDate === day) result.summary.salesAmount += 100;
      return result;
    }
  };
  const worker = createBiArchiveWorker({
    ...options, store: reviewable, clock: () => now, loadErp: async () => timedErp, jobsPerRun: 0
  });
  now = new Date("2026-12-04T07:59:00+08:00");
  await worker.run();
  assert.equal(checks.size, 0);
  assert.equal((await store.read(day, "channel")).data.summary.salesAmount, original.summary.salesAmount);
  now = new Date("2026-12-04T08:00:00+08:00");
  await worker.run();
  assert.deepEqual(checks.get(day), { day, due });
  assert.equal((await store.read(day, "channel")).data.summary.salesAmount, original.summary.salesAmount + 100);
});

test("yesterday's overview captures ERP changes throughout the day and retries without publishing partial data", async () => {
  const { store, erp, calls, options } = fixture();
  const day = "2026-01-02";
  let now = morning, channelCost = 3, historyCost = 3, historyUnavailable = false, reverseShops = false;
  const updates = [];
  const refreshable = {
    ...store,
    async saveOverview(day, channel, history, at) {
      await store.save(day, "channel", channel, channel.list.length, at);
      await store.save(day, "history", history, history.length, at);
      updates.push(day);
    }
  };
  const source = {
    ...erp,
    async erpPost(path, params) {
      const result = await erp.erpPost(path, params);
      if (path === BI_PATHS.channel && params.startDate === day) {
        result.summary.totalPromotionCost = channelCost;
        if (reverseShops) result.list.reverse();
      }
      if (path === BI_PATHS.history && result[0].date === day) {
        if (historyUnavailable) throw Object.assign(new Error("history unavailable"), { statusCode: 502 });
        result[0].totalPromotionCost = historyCost;
      }
      return result;
    }
  };
  const worker = createBiArchiveWorker({
    ...options, store: refreshable, loadErp: async () => source, clock: () => now
  });
  await worker.run();
  const costs = async () => [
    (await store.read(day, "channel")).data.summary.totalPromotionCost,
    (await store.read(day, "history")).data[0].totalPromotionCost
  ];
  assert.deepEqual(await costs(), [3, 3]);
  const initialCalls = calls.length;
  channelCost = historyCost = 374;
  now = new Date("2026-01-03T08:14:00+08:00");
  await worker.run();
  assert.equal(calls.length, initialCalls);
  assert.deepEqual(await costs(), [3, 3]);
  now = new Date("2026-01-03T08:15:00+08:00");
  await worker.run();
  assert.deepEqual(await costs(), [374, 374]);
  assert.deepEqual(calls.slice(initialCalls).map(([path]) => path), [BI_PATHS.channel, BI_PATHS.history]);
  reverseShops = true;
  now = new Date("2026-01-03T08:30:00+08:00");
  await worker.run();
  assert.deepEqual(updates, [day]);

  historyCost = 380;
  now = new Date("2026-01-03T08:40:00+08:00");
  await worker.run();
  assert.deepEqual(await costs(), [374, 380]);
  channelCost = 380;
  historyUnavailable = true;
  now = new Date("2026-01-03T08:50:00+08:00");
  await worker.run();
  assert.deepEqual(await costs(), [374, 380]);
  historyUnavailable = false;
  now = new Date("2026-01-03T08:54:00+08:00");
  await worker.run();
  assert.deepEqual(await costs(), [374, 380]);
  now = new Date("2026-01-03T08:55:00+08:00");
  await worker.run();
  assert.deepEqual(await costs(), [380, 380]);
  assert.deepEqual(updates, [day, day, day]);
});

test("the refreshed channel and history are saved in a single archive write", async () => {
  const writes = [];
  const pool = { async query(sql, args) { if (args) writes.push([sql, args]); } };
  const store = createBiArchiveStore({ loadDb: async () => ({ dbMode: () => "mysql", getPool: async () => pool }) });
  await store.saveOverview(jan1, { list: [{ shopId: "1" }] }, [{ date: jan1 }], 123);
  assert.equal(writes.length, 1);
  const [sql, args] = writes[0];
  assert.match(sql, /VALUES\s*\(\?, \?, \?, \?, \?\), \(\?, \?, \?, \?, \?\)/);
  assert.deepEqual(args.filter(value => !Buffer.isBuffer(value)), [jan1, "channel", 1, 123, jan1, "history", 1, 123]);
});

test("publishing a complete review updates the archive and review marker in one transaction", async () => {
  const trace = [];
  const connection = {
    async beginTransaction() { trace.push("begin"); },
    async query(sql, params) {
      trace.push([sql, params]);
      if (sql.includes("FOR UPDATE")) return [[]];
      if (sql.includes("dataset = 'complete'")) return [[{ dataset: "complete" }]];
      return [{ affectedRows: 1 }];
    },
    async commit() { trace.push("commit"); },
    async rollback() { trace.push("rollback"); },
    release() { trace.push("release"); }
  };
  const pool = { query: async () => {}, getConnection: async () => connection };
  const store = createBiArchiveStore({ loadDb: async () => ({ dbMode: () => "mysql", getPool: async () => pool }) });
  await store.publishReview("2026-12-02", "2026-12-04", 100);
  assert.equal(trace[0], "begin");
  assert.match(trace[3][0], /saved\.payload <> staged\.payload/);
  assert.match(trace[6][0], /INSERT INTO data_bi_archive_reviews/);
  assert.deepEqual(trace[6][1], ["2026-12-02", "2026-12-04", 100, 3]);
  assert.deepEqual(trace.slice(-2), ["commit", "release"]);

  const query = connection.query;
  connection.query = async (sql, args) => {
    if (sql.includes("dataset = 'complete'")) return [[]];
    return query(sql, args);
  };
  trace.length = 0;
  await assert.rejects(store.publishReview("2026-12-02", "2026-12-04", 100), /回查结果尚未采齐/);
  assert.deepEqual(trace.slice(-2), ["rollback", "release"]);
  assert.equal(trace.some(item => Array.isArray(item) && /UPDATE data_bi_archive saved/.test(item[0])), false);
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
  const range = { from: jan1, to: jan2 };
  const channel = await service.channel({ all: true }, { ...range, view: "cycle", cycle: "day" });
  assert.equal(channel.values.payAmount, 900);
  assert.equal(channel.records.find(row => row.erpShopId === "1").payAmount, 300);
  assert.equal(channel.records.find(row => row.erpShopId === "1").refundRate, 20 / 300);
  const daily = await service.channel({ all: true }, { from: jan2, to: jan2, view: "cycle" });
  assert.deepEqual(daily.records[0].periods.map(row => [row.from, row.payAmount]), [[jan2, 200], [jan1, 100]]);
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
  await store.save(jan1, "channel", { list: [], shopIds: ["1", "2"] }, 0, morning.getTime());
  const reader = createBiArchiveReader({ store, clock: () => morning });
  const params = date => ({ shopIds: [1, 2], startDate: date, endDate: date });
  assert.deepEqual((await reader.erpPost(BI_PATHS.channel, params(jan1))).list, []);
  await assert.rejects(reader.erpPost(BI_PATHS.channel, params(jan2)), { dataStatus: 503 });
  await assert.rejects(reader.erpPost(BI_PATHS.channel, params("2026-01-03")), { dataStatus: 400 });
  await assert.rejects(reader.erpPost(BI_PATHS.channel, params("2025-12-31")), { dataStatus: 400 });
  assert.deepEqual(await reader.erpPost(BI_PATHS.compare, { ...params(jan1), endDate: jan2 }), []);
});
