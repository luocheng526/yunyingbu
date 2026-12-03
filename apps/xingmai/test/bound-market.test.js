import { once } from "node:events";
import express from "express";
import { boundRouter } from "../src/modules/bound/router.js";
import { resetBoundStore, setBoundFetch } from "../src/modules/bound/store.js";
import assert from "node:assert/strict";
import test from "node:test";
import { createCipheriv } from "node:crypto";
import { marketRequest, readMarketReport } from "../src/modules/bound/market.js";

test("market pages use their own report and category permissions", () => {
  const categories = marketRequest({ report: "categories", view: "marketCap", category: "50013886" });
  assert.equal(categories.path, "/category/getCategoryById");
  assert.deepEqual(categories.query, { platform: "TX", componentModule: "gzt_scdp", isAuth: true, categoryId: "50013886" });
  const distribution = marketRequest({ report: "distribution", category: "0", startMonth: "2025-12", month: "2026-11" });
  assert.equal(distribution.marketView, "marketInsight");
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
  assert.equal((await readMarketReport(query,response(200,"-1"))).body.connection, true);
  assert.equal((await readMarketReport(query,response(200,"0"))).status, 200);
  const diagnostic = await readMarketReport(query,async()=>({httpStatus:200,payload:{code:1402,content:"不向页面发送旧站原始正文"}}));
  assert.match(diagnostic.body.error,/HTTP 200.*1402/);
  assert.doesNotMatch(diagnostic.body.error,/原始正文/);
  assert.equal((await readMarketReport(query,response(403))).status, 403);
  assert.equal((await readMarketReport(query,response(429))).status, 429);
  assert.equal((await readMarketReport(query,response(200,0,"unknown format"))).status, 502);
  assert.equal((await readMarketReport(query,async () => ({ blocked:"server_login_required" }))).body.connection, true);
});


test("the embedded market router protects local archive reads without contacting the vendor", async () => {
  resetBoundStore();
  setBoundFetch(async () => assert.fail("browsing must not contact the vendor"));
  const app = express();
  app.use((req,_res,next)=>{ if(req.get("x-actor")) req.user={username:req.get("x-actor")};next(); });
  app.use("/api/bound",boundRouter);
  const server=app.listen(0,"127.0.0.1");
  await once(server,"listening");
  const market="http://127.0.0.1:"+server.address().port+"/api/bound/market/";
  try {
    const report=market+"report?report=cap&category=50013886&month=2026-10";
    assert.equal((await fetch(report)).status,401);
    assert.equal((await fetch(report,{headers:{"x-actor":"employee"}})).status,403);
    const namedAdmin=await fetch(report,{headers:{"x-actor":"luocheng"}});
    assert.equal(namedAdmin.status,409);
    assert.equal((await namedAdmin.json()).connection,true);
    const status=await fetch(market+"archive-status",{headers:{"x-actor":"luocheng"}});
    assert.deepEqual(await status.json(), {from:"2024-01",to:"2026-11",months:35,connected:false,storage:"mysql",coverage:[]});
    assert.match((await fetch(market+"client.js")).headers.get("content-type"),/javascript/);
    assert.match((await fetch(market+"style.css")).headers.get("content-type"),/text\/css/);
  } finally {
    await new Promise(resolve=>server.close(resolve));
    resetBoundStore();
  }
});
