import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import express from "express";
import { createShopDayRouter } from "../src/modules/bound/shop-day-router.js";
import { marketArchiveIdentity, requestMarketReport, requestShopDayReport, setBoundFetch, setOperatingCollectionPaused } from "../src/modules/bound/collect.js";
import { resetBoundStore, writeState } from "../src/modules/bound/persist.js";

test("operating pause blocks shop reports and preserves archived routes and market collection", async () => {
  const directory = await mkdtemp(join(tmpdir(), "bound-operating-pause-"));
  resetBoundStore();
  let vendorRequests = 0, discoverRequests = 0;
  setBoundFetch(async (url, request) => {
    vendorRequests++;
    assert.equal(new URL(url).hostname, "biplugs.ecbis.cn");
    assert.equal(request.headers.Cookie, "sid=fixture");
    assert.equal(request.headers.Referer, "https://hejun.ecbis.cn/workTable/marketCap");
    assert.equal(request.headers["access-code"], undefined);
    assert.match(request.headers["access-referer"], /^[A-Za-z0-9+/=]+XTTI\d+$/);
    assert.match(request.headers["X-Request-Started-At"], /^\d+$/);
    return Response.json({ code: 0, data: [{ key: "TX" }] });
  });
  const app = express();
  app.use(express.json());
  app.use(createShopDayRouter({ directory, discover: async () => { discoverRequests++; return { ok: false, reason: "test" }; } }));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (url, body) => fetch(base + url, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(body) });
  try {
    await writeState("session", { provider:"PASSWORD",phase:"logged_in",deviceId:"fixture",cookies:{sid:"fixture"},
      passwordIdentity:{userId:"test",companyId:""} });
    assert.equal((await post("/collection-control",{ paused:true })).status, 200);
    assert.deepEqual(await (await fetch(base+"/collection-control")).json(), { ok:true, paused:true });
    const denied = await post("/goods-backfill/run-now",{});
    assert.equal(denied.status,409);
    assert.equal((await denied.json()).reason,"operating_collection_paused");
    assert.equal((await (await fetch(base+"/goods-backfill")).json()).paused,true);
    assert.equal((await fetch(base + "/saved/options")).status,200);
    assert.equal((await requestShopDayReport({reportId:"channel_operating"})).blocked,"operating_collection_paused");
    assert.equal(discoverRequests,0);
    const {owner} = await marketArchiveIdentity();
    const source = await requestMarketReport({ market:true, marketView:"marketCap", method:"get",
      path:"/category/getChannelListByPlugin", query:{pluginType:"marketCap"}, ownerHash:owner });
    assert.equal(source.payload.code,0);
    assert.equal(vendorRequests,1);
    assert.equal((await post("/collection-control",{ paused:false })).status,200);
    assert.deepEqual(await (await fetch(base+"/collection-control")).json(), { ok:true, paused:false });
  } finally {
    await new Promise(resolve => server.close(resolve));
    await setOperatingCollectionPaused(false);
    resetBoundStore();
    setBoundFetch(globalThis.fetch);
    await rm(directory, { recursive: true, force: true });
  }
});
