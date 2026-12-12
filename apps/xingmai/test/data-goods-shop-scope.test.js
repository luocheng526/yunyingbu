import assert from "node:assert/strict";
import test from "node:test";
import express, { Router } from "express";
import { createDataOperations, goodsReportAccess } from "../src/modules/data/operations.js";
import { attachDataReports } from "../src/modules/data/router.js";
import { siteAclGuard } from "../src/modules/people/site-acl-guard.js";
import { resetSiteAcl, savePersonSiteAcl } from "../src/modules/people/site-acl.js";
import { listOrgStores, resetOrgBoard } from "../src/modules/people/org-board.js";
import { resetPeopleStore } from "../src/modules/people/store.js";

test("goods-only readers see their current ERP shops, cards and catalog through the site guard", async () => {
  resetPeopleStore();
  resetOrgBoard();
  resetSiteAcl();
  const [first, second, other] = listOrgStores({}, "罗成");
  const read = { see: true, enter: true, edit: false };
  const user = { username: "陈明婧" };
  async function grant(shops, goods = true) {
    const result = await savePersonSiteAcl("罗成", user.username, {
      modules: { data: { ...read, features: { [goods ? "data.goods" : "data.shops"]: read } } },
      stores: Object.fromEntries(shops.map(shop => [shop.id, read]))
    });
    assert.equal(result.ok, true, result.error);
  }
  await grant([first, second]);
  // The denied ERP shop's ID coincides with an authorized organization row ID.
  const foreign = String(first.id);
  const names = {
    9001: { id: "9001", shopName: first.storeName }, 9002: { id: "9002", shopName: second.storeName },
    [foreign]: { id: foreign, shopName: other.storeName }
  };
  const calls = [];
  const erp = {
    async listErpShopMeta() { return { names }; },
    async erpPost(path, body) {
      calls.push(body);
      if (path.endsWith("/card/list")) return [{ cardName: "在售商品", value: body.shopIds.length }];
      if (path.endsWith("/group/list")) return [{ name: "分组", details: Object.keys(names).map(shopId => ({ shopId })) }];
      if (path.endsWith("/category/list")) return [{ thirdCategoryId: 9, categoryName: "家居" }];
      return { total: body.shopIds.length, records: body.shopIds.map(shopId => ({ shopId, productId: "11" })) };
    }
  };
  const goods = createDataOperations({ loadErp: async () => erp, getAccess: goodsReportAccess });
  const reports = Router();
  attachDataReports(reports, createDataOperations(), undefined, goods);
  const app = express();
  app.use(express.json(), (req, res, next) => { req.user = user; next(); }, siteAclGuard);
  app.use("/api/data", reports);
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise(resolve => server.once("listening", resolve));
    const get = path => fetch("http://127.0.0.1:" + server.address().port + "/api/data/" + path);
    const catalog = (shopIds = "") => fetch("http://127.0.0.1:" + server.address().port + "/api/data/goods/catalog", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: "2026-11-14", to: "2026-11-14", shopIds })
    });
    const records = async response => { assert.equal(response.status, 200); return (await response.json()).records; };
    assert.deepEqual((await records(await get("goods/shops"))).map(row => row.erpShopId).sort(), ["9001", "9002"]);
    assert.deepEqual((await records(await catalog())).map(row => row.erpShopId), ["9001", "9002"]);
    assert.deepEqual((await records(await catalog("9001,9002"))).map(row => row.erpShopId), ["9001", "9002"]);
    assert.equal((await records(await get("goods/cards?shopIds=9002")))[0].value, 1);
    assert.equal((await records(await get("goods/category-tree?from=2026-11-14&to=2026-11-14")))[0].name, "家居");
    assert.deepEqual((await (await get("goods/groups")).json()).groups[0].members.map(row => row.erpShopId).sort(), ["9001", "9002"]);
    assert.equal((await catalog("9001," + foreign)).status, 403);
    assert.equal((await get("overview/options")).status, 403);
    await grant([second]);
    assert.equal((await catalog("9001")).status, 403);
    assert.deepEqual((await records(await catalog())).map(row => row.erpShopId), ["9002"]);
    await grant([]);
    const before = calls.length;
    assert.deepEqual(await records(await catalog()), []);
    assert.deepEqual(await records(await get("goods/cards")), []);
    assert.equal(calls.length, before);
    await grant([second], false);
    assert.equal((await get("goods/shops")).status, 403);
    assert.equal((await catalog()).status, 403);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
