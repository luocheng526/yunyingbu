import { Router } from "express";
import * as store from "./competition-store.js";
import { FEATURE, businessTime, competitorInput, configuredFeed, day, httpError, id, productInput, quoteInput, text } from "./competition-domain.js";
import { collectSavedItem, collectShop, exportReport, reportSummary, startCompetitionSchedule } from "./competition-service.js";
import { getCompetitionErpImage, listCompetitionErpGoods } from "./erp.js";
import { jdProductLink, jdLinkSku, readJdMainImage } from "./competition-jd.js";
import { browserCollectorPackage } from "./competition-browser-package.js";
import { browserScheduleInput } from "./competition-browser-schedule.js";

const browserErrors = {
  login: "京东需要重新登录",
  blocked: "京东要求验证或暂时无法打开商品",
  no_price: "商品页未显示可确认的主售价"
};
const browserShops = access => access.stores.filter(access.edit).map(shop => String(shop.id));

function uuid(value) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)) {
    throw httpError("取价请求参数不正确");
  }
  return value;
}

async function accessFor(name) {
  const acl = await import("../people/site-acl.js");
  const actor = acl.canonicalActor(name);
  const stores = acl.listSiteAclStores(actor);
  return { actor, stores: stores.filter(shop => acl.storeAllowed(actor, shop.id, "enter", stores)),
    edit: shop => acl.featureAllowed(actor, FEATURE, "edit", stores) && acl.storeAllowed(actor, shop.id, "edit", stores),
    enter: acl.featureAllowed(actor, FEATURE, "enter", stores) };
}

async function recipients(shopId) {
  const { listPeople } = await import("../people/store.js");
  const { dingUserOf, readyDing } = await import("../work/dingtalk.js");
  await readyDing();
  const people = await listPeople();
  const results = [];
  for (const person of people) {
    const userid = dingUserOf(person.id);
    if (!userid) continue;
    const access = await accessFor(person.username || person.name);
    if (!access.enter) continue;
    const allowed = access.stores.find(shop => String(shop.id) === shopId && shop.operator === person.name);
    if (allowed) results.push({ id: String(person.id), userid, storeName: allowed.storeName });
  }
  return results;
}

export function createCompetitionRouter({ data = store, getAccess = accessFor, loadErp = listCompetitionErpGoods,
  loadErpImage = getCompetitionErpImage, getFeed = configuredFeed, loadJdImage = readJdMainImage } = {}) {
  const router = Router();
  const queueBrowserQuote = async (owner, shop, product, item, link, sku) => {
    if (/^\d{5,20}$/.test(item.externalId) && item.externalId !== sku) {
      throw httpError("京东商品编号与竞品链接不一致", 422);
    }
    const job = await data.enqueueBrowserQuote(owner, String(shop.id), product, item, { sku, url: link.href });
    const refreshImage = async () => {
      const image = await loadJdImage(sku);
      if (image) await data.saveJdMainImage(product.id, item.id, item.url, image);
    };
    const [collector] = await Promise.all([
      data.browserCollectorStatus(owner),
      refreshImage().catch(error => {
        console.error("competition_main_image_save_failed", error.code || error.name);
      })
    ]);
    return { status: "queued", job, ...collector };
  };
  const handle = fn => async (req, res) => {
    try {
      if (!req.user) throw httpError("未登录", 401);
      const access = await getAccess(req.user.username || req.user.displayName);
      if (!access.enter) throw httpError("没有竞争监控访问权限", 403);
      const shop = req.params.shop == null ? null : access.stores.find(row => String(row.id) === req.params.shop);
      if (req.params.shop != null && !shop) throw httpError("没有该店铺的监控权限", 403);
      if (shop && req.method !== "GET" && !access.edit(shop)) throw httpError("没有该店铺的编辑权限", 403);
      res.set("Cache-Control", "private, no-store");
      await fn(req, res, shop, access);
    } catch (error) {
      if (!error.status) console.error("competition_request_failed", error.code || error.name);
      res.status(error.status || 500).json({ ok: false, error: error.status ? error.message : "竞争监控请求失败，请稍后重试" });
    }
  };

  router.get("/shops", handle((_req, res, _shop, access) => {
    const shops = access.stores.map(shop => ({ id: shop.id, name: shop.storeName, edit: access.edit(shop) }));
    res.json({ ok: true, shops, sourceReady: Boolean(getFeed()), today: businessTime().day });
  }));

  router.get("/browser-collector", handle(async (req, res) => {
    res.json(await data.browserCollectorStatus(req.user.username));
  }));

  router.get("/browser-collector/download", handle(async (_req, res) => {
    res.attachment("zhenxuan-jd-price-collector.zip").send(await browserCollectorPackage());
  }));

  router.post("/browser-collector/connect", handle(async (req, res, _shop, access) => {
    if (!browserShops(access).length) throw httpError("没有竞品取价权限", 403);
    await data.connectBrowserCollector(req.user.username, uuid(req.body?.device));
    res.json({ connected: true });
  }));

  router.post("/browser-collector/claim", handle(async (req, res, _shop, access) => {
    const job = await data.claimBrowserQuote(req.user.username, uuid(req.body?.device), browserShops(access));
    res.json({ job });
  }));

  router.post("/browser-collector/finish", handle(async (req, res, _shop, access) => {
    const body = req.body || {};
    const device = uuid(body.device);
    if (typeof body.sku !== "string" || !/^\d{5,20}$/.test(body.sku)) throw httpError("取价商品编号不正确");
    const error = Object.hasOwn(browserErrors, body.failure) ? browserErrors[body.failure] : null;
    if (!error && (typeof body.price !== "string" || !/^\d{1,7}\.\d{2}$/.test(body.price) || Number(body.price) <= 0)) {
      throw httpError("取价结果缺少有效售价");
    }
    const quote = error ? { source: "local_browser", error } : quoteInput({ listed: body.price }, "local_browser");
    res.json(await data.finishBrowserQuote(req.user.username, device, browserShops(access),
      { id: uuid(body.id), lease: uuid(body.lease), sku: body.sku, quote }));
  }));

  router.get("/browser-collector/jobs/:job", handle(async (req, res, _shop, access) => {
    res.json(await data.browserJobStatus(req.user.username, uuid(req.params.job), browserShops(access)));
  }));

  router.get("/:shop/browser-schedule", handle(async (req, res, shop, access) => {
    if (!access.edit(shop)) throw httpError("没有该店铺的编辑权限", 403);
    res.json(await data.browserSchedule(req.user.username, String(shop.id)));
  }));

  router.put("/:shop/browser-schedule", handle(async (req, res, shop) => {
    res.json(await data.saveBrowserSchedule(req.user.username, String(shop.id), browserScheduleInput(req.body)));
  }));

  router.get("/:shop/erp", handle(async (req, res, shop) => {
    if (!shop.storeId) throw httpError("该店铺缺少 ERP 对应店铺 ID", 409);
    res.json(await loadErp(shop.storeId, req.query.page));
  }));

  router.get("/:shop/board", handle(async (req, res, shop) => {
    const to = day(req.query.to || undefined);
    const from = day(req.query.from || to);
    if (from > to || Date.parse(to) - Date.parse(from) > 90 * 86400000) throw httpError("请选择 90 天以内的有效区间");
    const board = await data.itemHistory(String(shop.id), from, to, req.query.productId ? id(req.query.productId) : null);
    res.json({ ...board, summary: reportSummary(board) });
  }));

  router.get("/:shop/daily", handle(async (req, res, shop) => {
    const report = await data.dailyReport(String(shop.id), day(req.query.date || undefined));
    res.json({ ...report, summary: reportSummary(report) });
  }));

  router.get("/:shop/daily.xlsx", handle(async (req, res, shop) => {
    const date = day(req.query.date || undefined);
    const report = await data.dailyReport(String(shop.id), date);
    res.set("Content-Disposition", "attachment; filename*=UTF-8''" + encodeURIComponent("竞品价格监测日报_" + date + ".xlsx"));
    res.type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").send(exportReport(report));
  }));

  router.post("/:shop/products", handle(async (req, res, shop) => {
    const body = req.body || {};
    let erpProduct;
    if (body.erpId) {
      if (!shop.storeId) throw httpError("该店铺缺少 ERP 对应店铺 ID", 409);
      const found = await loadErp(shop.storeId, body.erpPage);
      const foreignId = text(body.erpId, 90);
      erpProduct = found.records.find(entry => entry.productId === foreignId && entry.shopId === String(shop.storeId));
      if (!erpProduct) throw httpError("ERP 商品已变化，请重新选择", 409);
    }
    const input = productInput(body, erpProduct?.productId);
    input.imageUrl ||= erpProduct?.imageUrl || "";
    res.status(201).json(await data.saveProduct(String(shop.id), input));
  }));

  router.put("/:shop/products/:product", handle(async (req, res, shop) => {
    const existing = await data.getProduct(String(shop.id), id(req.params.product));
    const body = req.body || {};
    const input = productInput({ imageUrl: existing.imageUrl, ...body }, existing.erpId);
    if (existing.erpId && existing.sku !== input.sku) throw httpError("更换 ERP 商品规格请新增监测档案");
    res.json(await data.saveProduct(String(shop.id), input, existing.id));
  }));

  router.get("/:shop/products/:product/main-image", handle(async (req, res, shop) => {
    const product = await data.getProduct(String(shop.id), id(req.params.product));
    const link = jdProductLink(product.url);
    let image = product.imageUrl;
    if (!image && product.erpId && shop.storeId) {
      image = await loadErpImage(String(shop.storeId), product.erpId).catch(() => "");
    }
    if (!image && link) image = await loadJdImage(jdLinkSku(link));
    if (!image) return res.status(404).end();
    res.set("Cache-Control", "private, max-age=600").redirect(image);
  }));

  router.delete("/:shop/products/:product", handle(async (req, res, shop) => {
    await data.archiveProduct(String(shop.id), id(req.params.product));
    res.json({ ok: true });
  }));

  const items = async (req, res, shop, update) => {
    const product = await data.getProduct(String(shop.id), id(req.params.product));
    const body = req.body || {};
    if (!Array.isArray(body.items) || update) {
      const itemId = update ? id(req.params.item) : null;
      const previous = update ? await data.getItem(product.id, itemId) : null;
      const saved = await data.saveItem(product.id, competitorInput(body), itemId);
      let collection;
      if (saved.active && (saved.url || saved.externalId) &&
          (!previous?.active || previous.url !== saved.url || previous.externalId !== saved.externalId)) {
        try {
          const link = jdProductLink(saved.url);
          const sku = link && jdLinkSku(link);
          const feed = getFeed();
          const authorized = feed?.supportsAuthorized?.(saved) ??
            Boolean(saved.externalId && process.env.COMPETITION_PRICE_FEED_URL);
          if (sku && /^\d{5,20}$/.test(sku) && !authorized) {
            collection = await queueBrowserQuote(req.user.username, shop, product, saved, link, sku);
          } else {
            collection = await collectSavedItem(data, feed, product, saved);
          }
        } catch (error) {
          if (!error.status) console.error("competition_initial_collection_failed", error.code || error.name);
          collection = { status: "failed", error: error.status ? error.message : "报价未能保存，请重试采集" };
        }
      }
      res.status(update ? 200 : 201).json({ ...saved, collection });
      return;
    }
    if (!body.items.length || body.items.length > 100) throw httpError("每批可导入 1 至 100 条竞品");
    const results = [];
    for (const [index, item] of body.items.entries()) {
      try {
        const saved = await data.saveItem(product.id, competitorInput(item || {}));
        results.push({ row: index + 1, id: saved.id });
      } catch (error) {
        if (!error.status) throw error;
        results.push({ row: index + 1, error: error.message });
      }
    }
    res.status(201).json({ results });
  };
  router.post("/:shop/products/:product/items", handle((req, res, shop) => items(req, res, shop, false)));
  router.put("/:shop/products/:product/items/:item", handle((req, res, shop) => items(req, res, shop, true)));

  router.post("/:shop/products/:product/items/:item/browser-quote", handle(async (req, res, shop) => {
    const product = await data.getProduct(String(shop.id), id(req.params.product));
    const item = await data.getItem(product.id, id(req.params.item));
    if (!item) throw httpError("竞品不存在", 404);
    if (!item.active) throw httpError("竞品已暂停监测", 409);
    const link = jdProductLink(item.url);
    const sku = link && jdLinkSku(link);
    if (!sku || !/^\d{5,20}$/.test(sku)) throw httpError("该链接不支持京东浏览器取价", 422);
    res.status(202).json(await queueBrowserQuote(req.user.username, shop, product, item, link, sku));
  }));

  router.post("/:shop/products/:product/items/:item/quotes", handle(async (req, res, shop) => {
    const product = await data.getProduct(String(shop.id), id(req.params.product));
    const item = await data.getItem(product.id, id(req.params.item));
    if (!item) throw httpError("竞品不存在", 404);
    res.status(201).json(await data.recordQuote(product, item, quoteInput(req.body || {}, "manual")));
  }));

  router.post("/:shop/products/:product/collect", handle(async (req, res, shop) => {
    const productId = id(req.params.product);
    const result = await collectShop(data, getFeed(), String(shop.id), { productId });
    if (!result) throw httpError("已有价格采集任务正在运行", 409);
    res.json(result);
  }));

  router.post("/:shop/alerts/handle", handle(async (req, res, shop, access) => {
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || !ids.length || ids.length > 100) throw httpError("请选择 1 至 100 条预警");
    res.json({ updated: await data.handleAlerts(String(shop.id), [...new Set(ids.map(id))], access.actor) });
  }));
  return router;
}

export const competitionRouter = createCompetitionRouter();

startCompetitionSchedule({
  store, getRecipients: recipients,
  notify: async (...args) => (await import("../work/dingtalk.js")).sendPrivateWorkNotice(...args)
});
