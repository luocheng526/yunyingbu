import { Router } from "express";
import { getOverview } from "./overview.js";
import { startErpDayJobs, summarizeDays } from "./erp-days.js";
import { createDataOperations, goodsReportAccess } from "./operations.js";
import { biArchiveStatus, biArchiveStore, startBiArchiveScheduler } from "./bi-archive.js";
import { createBiArchiveReader } from "./bi-archive-reader.js";

export const dataRouter = Router();

export function attachDataReports(router, operations = createDataOperations(), archivedOperations = operations, goodsOperations = archivedOperations) {
  function report(action, overrides = {}, service = operations) {
    return async (req, res) => {
      res.set("Cache-Control", "private, no-store");
      try {
        const input = req.method === "POST" ? req.body : req.query;
        const data = await service[action](req.user, { ...input, ...overrides });
        res.json(service !== operations ? { ...data, source: "mysql-bi-archive" } : data);
      } catch (error) {
        const status = error.dataStatus || 502;
        res.status(status).json({
          ok: false,
          error: error.dataStatus ? error.message : service !== operations ? "报表数据库暂时无法读取，请稍后重试" : "星脉 ERP 暂时无法读取，请稍后重试"
        });
      }
    };
  }

  const archived = action => report(action, {}, archivedOperations);
  const goodsReport = action => report(action, {}, goodsOperations);
  router.get("/overview/report", report("shops"));
  router.get("/overview/options", archived("options"));
  router.get("/overview/realtime", archived("realtime"));
  router.get("/overview/categories", report("categories"));
  router.get("/overview/groups", archived("groups"));
  router.get("/overview/hot-goods", report("goods", { page: 1, pageSize: 10 }));
  router.get("/shops/report", report("shops"));
  router.get("/shops/options", report("options"));
  router.get("/goods/report", report("goods"));
  router.get("/goods/options", report("options"));
  router.get("/overview/channel", archived("channel"));
  router.get("/shops/detail", archived("detail"));
  router.get("/goods/shops", goodsReport("options"));
  router.get("/goods/groups", goodsReport("groups"));
  router.get("/goods/catalog", goodsReport("catalog"));
  router.post("/goods/catalog", goodsReport("catalog"));
  router.get("/goods/category-tree", goodsReport("categoryOptions"));
  router.get("/goods/cards", goodsReport("goodsCards"));
  router.get("/bi/history", archived("biHistory"));
  router.get("/bi/compare", archived("biCompare"));
  router.get("/bi/categories", archived("biCategories"));
  router.get("/bi/brands", archived("biBrands"));
}

const biArchive = createBiArchiveReader({ store: biArchiveStore });
const loadArchive = async () => biArchive;
attachDataReports(dataRouter, createDataOperations(), createDataOperations({ loadErp: loadArchive }),
  createDataOperations({ loadErp: loadArchive, getAccess: goodsReportAccess }));
startBiArchiveScheduler();

dataRouter.get("/bi/archive-status", async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (!req.user?.username) return res.status(401).json({ ok: false, error: "请先登录" });
  try {
    const status = await biArchiveStatus();
    // Completion flags contain no data from shops outside the caller's scope.
    res.json(status);
  } catch {
    res.status(503).json({ ok: false, error: "报表数据库暂时无法读取，请稍后重试" });
  }
});

function kickJobs() {
  startErpDayJobs();
}

dataRouter.get("/nav", async (_req, res, next) => {
  try {
    const { getNav } = await import("./nav.js");
    res.json(getNav());
  } catch (err) {
    next(err);
  }
});

dataRouter.get("/overview", async (req, res, next) => {
  try {
    kickJobs();
    const from = String(req.query.from || req.query.payTimeStart || "").slice(0, 10);
    const to = String(req.query.to || req.query.payTimeEnd || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
      const local = await summarizeDays({ from, to });
      if (local && local.ok && (local.shops || []).length) {
        res.json(local);
        return;
      }
    }
    res.json(await getOverview());
  } catch (err) {
    next(err);
  }
});

dataRouter.get("/erp-days", async (req, res, next) => {
  try {
    kickJobs();
    res.json(await summarizeDays(req.query));
  } catch (err) {
    next(err);
  }
});

async function pageJson(name, res, next) {
  try {
    const pages = await import("./pages.js");
    res.json(pages[name]());
  } catch (err) {
    next(err);
  }
}

dataRouter.get("/stores/live", (_req, res, next) => pageJson("getStoreLive", res, next));
dataRouter.get("/stores/overview", (_req, res, next) => pageJson("getStoreOverview", res, next));
dataRouter.get("/goods/overview", (_req, res, next) => pageJson("getGoodsOverview", res, next));
dataRouter.get("/placeholder", (_req, res, next) => pageJson("getPlaceholder", res, next));
dataRouter.get("/team", (_req, res, next) => pageJson("getTeamOverview", res, next));
dataRouter.get("/shops", (_req, res, next) => pageJson("getShopOverview", res, next));
dataRouter.get("/goods/board", (_req, res, next) => pageJson("getGoodsBoard", res, next));
dataRouter.get("/live", (_req, res, next) => pageJson("getLiveBoard", res, next));
