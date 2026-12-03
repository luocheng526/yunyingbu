import { Router } from "express";
import { getOverview } from "./overview.js";
import { startErpDayJobs, summarizeDays } from "./erp-days.js";
import { createDataOperations } from "./operations.js";

export const dataRouter = Router();

export function attachDataReports(router, operations = createDataOperations()) {
  function report(action, overrides = {}) {
    return async (req, res) => {
      res.set("Cache-Control", "private, no-store");
      try {
        const input = req.method === "POST" ? req.body : req.query;
        res.json(await operations[action](req.user, { ...input, ...overrides }));
      } catch (error) {
        const status = error.dataStatus || 502;
        res.status(status).json({
          ok: false,
          error: error.dataStatus ? error.message : "星脉 ERP 暂时无法读取，请稍后重试"
        });
      }
    };
  }

  router.get("/overview/report", report("shops"));
  router.get("/overview/options", report("options"));
  router.get("/overview/realtime", report("realtime"));
  router.get("/overview/categories", report("categories"));
  router.get("/overview/groups", report("groups"));
  router.get("/overview/hot-goods", report("goods", { page: 1, pageSize: 10 }));
  router.get("/shops/report", report("shops"));
  router.get("/shops/options", report("options"));
  router.get("/goods/report", report("goods"));
  router.get("/goods/options", report("options"));
  router.get("/overview/channel", report("channel"));
  router.get("/shops/detail", report("detail"));
  router.get("/goods/catalog", report("catalog"));
  router.post("/goods/catalog", report("catalog"));
  router.get("/goods/category-tree", report("categoryOptions"));
  router.get("/goods/cards", report("goodsCards"));
  router.get("/bi/history", report("biHistory"));
  router.get("/bi/compare", report("biCompare"));
  router.get("/bi/categories", report("biCategories"));
  router.get("/bi/brands", report("biBrands"));
}

attachDataReports(dataRouter);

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
