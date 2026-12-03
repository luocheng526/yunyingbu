import { once } from "node:events";
import express from "express";
import { boundRouter } from "../src/modules/bound/router.js";
import { resetBoundStore, setBoundFetch } from "../src/modules/bound/store.js";
import { writeState } from "../src/modules/bound/persist.js";
import assert from "node:assert/strict";
import test from "node:test";
import { createCipheriv } from "node:crypto";
import { marketRequest, readMarketReport } from "../src/modules/bound/market.js";

test("market pages use their own report and category permissions", () => {
  const categories = marketRequest({ report: "categories", view: "marketCap", category: "50013886" });
  assert.equal(categories.path, "/category/getCategoryById");
  assert.deepEqual(categories.query, { platform: "TX", componentModule: "gzt_scdp", isAuth: true, categoryId: "50013886" });
  const distribution = marketRequest({ report: "distribution", category: "0", startMonth: "2025-12", month: "2026-11" });
  assert.equal(distribution.marketAccess, "gzt_scdc");
  assert.equal(distribution.query.endMonth, "2026-11");
  const cap = marketRequest({ report: "cap", category: "50013886", month: "2026-10" });
  assert.equal(cap.path, "/marketcap/getCateListByCategoryId");
  assert.equal(cap.body.cateLevel, 1);
  assert.equal(cap.body.startMonth, "2026-10");
  const rank = marketRequest({ report: "ranking", category: "50013886", month: "2026-10", rank: "brand" });
  assert.equal(rank.path, "/market/insight/getBrandListByCategoryId");
  const trend = marketRequest({ report: "trend", category: "50013886", month: "2026-10" });
  assert.deepEqual(trend.body, { categoryId: "50013886", month: "2026-10", cateLevel: 1 });
  const words = marketRequest({ report: "keywords", category: "50013886", date: "2026-12-02", period: "day7" });
  assert.equal(words.path, "/marketcap/hotSearchWords");
  assert.equal(words.body.beginTime, "2026-11-26");
});

test("invalid market filters make no outbound request", async () => {
  const request = () => assert.fail("must reject before requesting upstream");
  for (const query of [
    { report: "cap", platform: "constructor", category: "500" },
    { report: "cap", category: ["500", "501"] },
    { report: "cap", category: "500", month: "2026-13" },
    { report: "https://example.com/report" },
    { report: "distribution", startMonth: "2026-12", month: "2026-11" },
    { report: "keywords", category: "500", date: "2026-02-30" }
  ]) assert.equal((await readMarketReport(query, request)).status, 400);
});

test("only authenticated report responses are decoded, and empty data is preserved", async () => {
  const query = { report:"cap", category:"500", month:"2026-10" };
  const data = { month: "2026-10", columnInfo: [], columnData: [] };
  const cipher = createCipheriv("aes-128-ecb", Buffer.from("xishuiwangluoMDF","utf8"), null);
  const wrapped = cipher.update(JSON.stringify(data), "utf8", "base64") + cipher.final("base64");
  const response = (status = 200, code = 0, value = wrapped) => async () => ({ httpStatus:status, payload:{ code, data:value } });
  assert.deepEqual(await readMarketReport(query,response()), { status:200, body:{ data } });
  assert.deepEqual(await readMarketReport(query,response(200,0,null)), { status:200, body:{ data:null } });
  assert.equal((await readMarketReport(query,response(401))).body.connection, true);
  assert.equal((await readMarketReport(query,response(403))).status, 403);
  assert.equal((await readMarketReport(query,response(429))).status, 429);
  assert.equal((await readMarketReport(query,response(200,0,"unknown format"))).status, 502);
  assert.equal((await readMarketReport(query,async () => ({ blocked:"server_login_required" }))).body.connection, true);
});


test("the embedded market router only uses the existing vendor session for a signed-in administrator", async () => {
  resetBoundStore();
  const calls = [];
  await writeState("session", { phase: "logged_in", deviceId:"test", cookies:{ sid:"test" } });
  setBoundFetch(async (url, request) => {
    calls.push({ url:String(url), request });
    return Response.json({ code:0, data:{ columnInfo:[], columnData:[] } });
  });
  const app = express();
  app.use((req, _res, next) => {
    const username = req.get("x-actor");
    if (username) req.user = { username };
    next();
  });
  app.use("/api/bound", boundRouter);
  const server = app.listen(0,"127.0.0.1");
  await once(server,"listening");
  const market = "http://127.0.0.1:" + server.address().port + "/api/bound/market/";
  try {
    const report = market + "report?report=cap&category=50013886&month=2026-10";
    assert.equal((await fetch(report)).status, 401);
    assert.equal((await fetch(report,{headers:{"x-actor":"employee"}})).status, 403);
    assert.equal(calls.length,0);
    const namedAdmin = await fetch(report, { headers:{"x-actor":"luocheng"} });
    assert.equal(namedAdmin.status,200);
    assert.deepEqual(await namedAdmin.json(), {data:{columnInfo:[],columnData:[]}});
    assert.equal(calls.length,1);
    assert.match(calls[0].url,/^https:\/\/biplugs\.ecbis\.cn\/prod\/marketcap\/getCateListByCategoryId$/);
    assert.equal(calls[0].request.headers["access-code"],"gzt_scdp");
    assert.equal(calls[0].request.headers.Cookie,"sid=test");
    assert.equal(calls[0].request.redirect,"error");
    assert.match((await fetch(market+"client.js")).headers.get("content-type"),/javascript/);
    assert.match((await fetch(market+"style.css")).headers.get("content-type"),/text\/css/);
  } finally {
    await new Promise(resolve=>server.close(resolve));
    resetBoundStore();
  }
});
