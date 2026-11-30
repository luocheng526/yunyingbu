import test from "node:test";
import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import {
  applyManualCells,
  buildWeekColumns,
  buildWeekPack,
  lastDays,
  shiftYmd,
  mdLabel,
  postDingTalk,
  resetWeekStore,
  saveWeekCells,
  saveWeekShot,
  seedRowsFromLive,
  seedRowsFromOrg,
  setWeekStorePath,
  groupWeekRowsByLead,
  matchWeekShop,
  sheetMetricsToCells,
  weekOwner,
  weekLead,
  weekTeamKey
} from "../src/modules/home/week-report.js";
import { homeRouter } from "../src/modules/home/router.js";
import { readWeekArchive } from "../src/modules/home/week-archive.js";
import { paintWeekInk } from "../src/modules/home/week-ink-patch.js";
import { shanghaiYmd } from "../src/modules/home/local-paid.js";

const homeJs = paintWeekInk(readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../public/shared/modules/home.js"),
  "utf8"
));

test("week tab sits beside 实时 and keeps the five-times spreadsheet headers", () => {
  assert.match(homeJs, /label: "近七天业绩汇总"/);
  assert.match(homeJs, /function weekTableHtml/);
  assert.match(homeJs, /function drawWeekPng/);
  assert.match(homeJs, /data-week-schedule/);
  assert.doesNotMatch(homeJs, /data-week-wps/);
  assert.match(homeJs, /一键发送图片/);
  assert.match(homeJs, /id="xm-hm-week"/);
  assert.match(homeJs, /data-week-send/);
  assert.match(homeJs, /拿店日期/);
  assert.match(homeJs, /店铺所在类目/);
  assert.match(homeJs, /推广费用占比/);
  assert.match(homeJs, /面板总业绩/);
  assert.match(homeJs, /韩梦凯五倍店铺/);
  assert.match(paintWeekInk(homeJs), /\.xm-hm-week-table td\.is-up\{background:#00b050;color:#000\}/);
  assert.match(paintWeekInk(homeJs), /\.xm-hm-week-table td\.is-down\{background:#ff0000;color:#000\}/);
  assert.match(paintWeekInk(homeJs), /ctx\.fillStyle = "#000";/);
  assert.doesNotMatch(paintWeekInk(homeJs), /\.xm-hm-week-table td\.is-up\{background:#00b050;color:#fff\}/);
});

test("week ink patch turns green/red GMV numbers black", () => {
  const old =
    '.xm-hm-week-table td.is-up{background:#00b050;color:#fff}' +
    '.xm-hm-week-table td.is-down{background:#ff0000;color:#fff}' +
    'ctx.fillStyle = bg === "#00b050" || bg === "#ff0000" ? "#fff" : "#111";';
  const next = paintWeekInk(old);
  assert.match(next, /td\.is-up\{background:#00b050;color:#000\}/);
  assert.match(next, /td\.is-down\{background:#ff0000;color:#000\}/);
  assert.match(next, /ctx\.fillStyle = "#000";/);
  assert.doesNotMatch(next, /td\.is-up\{background:#00b050;color:#fff\}/);
  assert.doesNotMatch(next, /bg === "#00b050" \|\| bg === "#ff0000" \? "#fff"/);
});

test("last seven day labels and crawler seed plus manual overlay", () => {
  const days = lastDays(7, "2026-11-16");
  assert.equal(days[0].ymd, "2026-11-10");
  assert.equal(days[6].label, mdLabel("2026-11-16"));
  const layout = buildWeekColumns("2026-11-16");
  const keys = layout.columns.map((col) => col.key);
  assert.equal(keys.includes("shop"), true);
  assert.equal(keys.includes("gmv_2026-11-10"), true);
  assert.equal(keys.includes("gmv_2026-11-16"), false);
  assert.equal(keys.includes("fee_2026-11-15"), true);
  assert.equal(keys.includes("feeRate_2026-11-14"), true);
  assert.equal(keys.includes("monthFee"), true);
  assert.equal(keys.includes("profit_01"), true);
  assert.equal(keys.includes("mtd_2026-11-15"), true);
  assert.equal(keys.includes("register"), true);
  assert.equal(keys.includes("marginMtd_2026-11-15"), true);
  assert.equal(keys.includes("marginMtd_2026-11-14"), false);
  const seeded = seedRowsFromLive(
    [
      { shopName: "DIKTT潮流生活旗舰店", source: "han", liveAmount: 11194, paidAmount: 2000 },
      { shopName: "沈店", source: "shen", liveAmount: 800 }
    ],
    "han",
    "2026-11-16"
  );
  assert.equal(seeded.length, 1);
  assert.equal(seeded[0].shop, "DIKTT潮流生活旗舰店");
  assert.equal(seeded[0].cells["gmv_2026-11-16"], 11194);
  const mixed = applyManualCells(seeded, { "han|DIKTT潮流生活旗舰店|stage": "稳定店铺33%-35%" }, "han");
  assert.equal(mixed[0].cells.stage, "稳定店铺33%-35%");
});

test("headers match the 甄选五倍业绩统计 spreadsheet on 2026-11-22", () => {
  const labels = buildWeekColumns("2026-11-22").columns.map((col) => col.label);
  assert.deepEqual(labels, [
    "拿店日期",
    "当月职级",
    "所属人",
    "店铺阶段",
    "店铺名称",
    "店铺所在类目",
    "11.15号",
    "11.16号",
    "11.17号",
    "11.18号",
    "11.19号",
    "11.20号",
    "11.21号",
    "11.19号推广费用",
    "11.20号推广费用",
    "11.21号推广费用",
    "11.19号推广费用占比",
    "11.20号推广费用占比",
    "11.21号推广费用占比",
    "当月费比",
    "11.15号利润",
    "11.16号利润",
    "11.17号利润",
    "11.18号利润",
    "11.19号利润",
    "11.20号利润",
    "11.21号利润",
    "1.1-1.31号利润",
    "2.1-2.28号利润",
    "3.1-3.31号利润",
    "4.1-4.30号利润",
    "5.1-5.31号利润",
    "6.1-30号利润",
    "7.1-7.31号利润",
    "8.1-31号利润",
    "9.1-30号利润",
    "10.1-31号利润",
    "11.1-17号利润",
    "11.1-18号利润",
    "11.1-19号利润",
    "11.1-20号利润",
    "11.1-21号利润",
    "5.1-5.31号大毛利率",
    "6.1-30号大毛利率",
    "7.1-7.31号大毛利率",
    "8.1-31号大毛利率",
    "9.1-30号大毛利率",
    "10.1-31号大毛利率",
    "11.1-21号大毛利率",
    "访客数",
    "订单数",
    "店铺上新数",
    "在售",
    "京仓SPU个数",
    "近15天退货率",
    "近30天退货率",
    "店铺所在类目",
    "本月推广总费用",
    "面板总业绩",
    "登记日期"
  ]);
});

test("week pack seeds operating org shops into han and shen", () => {
  setWeekStorePath(join(osTmp(), "home-week-test.json"));
  resetWeekStore();
  setWeekStorePath(join(osTmp(), "home-week-test.json"));
  assert.equal(weekTeamKey({ team: "精铺组 韩梦凯" }), "han");
  assert.equal(weekTeamKey({ team: "沈子晗组" }), "shen");
  assert.equal(weekOwner({ operator: "张航", reserve: "张文静", supervisor: "高丽男", manager: "沈子晗" }), "张航");
  assert.equal(weekOwner({ operator: "", reserve: "张文静", supervisor: "高丽男", manager: "沈子晗" }), "张文静");
  assert.equal(weekOwner({ operator: "—", reserve: "", supervisor: "高丽男", manager: "沈子晗" }), "高丽男");
  assert.equal(weekOwner({ manager: "沈子晗" }), "沈子晗");
  const seeded = seedRowsFromOrg(
    [
      { store: "韩店A", team: "精铺组 韩梦凯", manager: "小韩", enabled: true },
      { store: "关店C", team: "精铺组 韩梦凯", manager: "小韩", enabled: false },
      { store: "停店D", team: "沈子晗组", manager: "小沈", statusKey: "closed" }
    ],
    "han"
  );
  assert.equal(seeded.length, 1);
  assert.equal(seeded[0].shop, "韩店A");
  assert.equal(seeded[0].cells.owner, "小韩");
  assert.equal(seeded[0].cells.gmv_2026, undefined);
  const pack = buildWeekPack(
    [
      { store: "韩店A", team: "精铺组 韩梦凯", manager: "小韩", enabled: true },
      { store: "沈店B", team: "沈子晗组", manager: "小沈", enabled: true },
      { store: "关店C", team: "精铺组 韩梦凯", manager: "小韩", enabled: false }
    ],
    "2026-11-16"
  );
  assert.equal(pack.ok, true);
  assert.equal(pack.title, "甄选五倍业绩统计");
  assert.equal(pack.source, "org+manual");
  const han = pack.teams.find((item) => item.key === "han");
  const shen = pack.teams.find((item) => item.key === "shen");
  assert.equal(han.rows.map((row) => row.shop).join(), "韩店A");
  assert.equal(shen.rows.map((row) => row.shop).join(), "沈店B");
  assert.equal(han.rows[0].cells.owner, "小韩");
  assert.equal(han.rows[0].cells["gmv_2026-11-16"], undefined);
  assert.equal(han.foot.map((item) => item.label).join(), "韩梦凯精铺组近七天业绩,无清洁统计,清洁统计");
  assert.equal(han.kpis.some((item) => item.key === "over10k"), true);
  assert.equal(weekLead({ supervisor: "高丽男", operator: "杨禄", manager: "沈子晗" }), "高丽男");
  assert.equal(weekLead({ reserve: "张文静", operator: "郭桂良", manager: "沈子晗" }), "张文静");
  const grouped = groupWeekRowsByLead(
    seedRowsFromOrg(
      [
        { store: "HYEGIIR健康器械旗舰店", team: "沈子晗组", supervisor: "高丽男", manager: "沈子晗", enabled: true },
        { store: "DIKTT个护健康旗舰店", team: "沈子晗组", operator: "张航", manager: "沈子晗", enabled: true },
        { store: "HYEGIIR官方旗舰店", team: "沈子晗组", supervisor: "高丽男", operator: "杨禄", manager: "沈子晗", enabled: true },
        { store: "RASW家居旗舰店", team: "沈子晗组", reserve: "张文静", operator: "张文静", manager: "沈子晗", enabled: true },
        { store: "MGXEK旗舰店", team: "沈子晗组", supervisor: "张鹏", operator: "王梓萱", manager: "沈子晗", enabled: true },
        { store: "RASW健康电器旗舰店", team: "沈子晗组", reserve: "张文静", operator: "郭桂良", manager: "沈子晗", enabled: true },
        { store: "RASW栀悦专卖店", team: "沈子晗组", reserve: "张文静", manager: "沈子晗", enabled: true },
        { store: "DIKTT两季电器旗舰店", team: "沈子晗组", operator: "张航", manager: "沈子晗", enabled: true },
        { store: "HYEGIIR养生器械旗舰店", team: "沈子晗组", supervisor: "高丽男", operator: "崔安琪", manager: "沈子晗", enabled: true }
      ],
      "shen"
    )
  );
  assert.deepEqual(
    grouped.map((row) => `${row.lead}|${row.cells.owner}|${row.shop}`),
    [
      "高丽男|高丽男|HYEGIIR健康器械旗舰店",
      "高丽男|杨禄|HYEGIIR官方旗舰店",
      "高丽男|崔安琪|HYEGIIR养生器械旗舰店",
      "张航|张航|DIKTT个护健康旗舰店",
      "张航|张航|DIKTT两季电器旗舰店",
      "张文静|张文静|RASW家居旗舰店",
      "张文静|郭桂良|RASW健康电器旗舰店",
      "张文静|张文静|RASW栀悦专卖店",
      "张鹏|王梓萱|MGXEK旗舰店"
    ]
  );
  resetWeekStore();
});

test("sheet rows match webpage shops by name not row order", () => {
  const web = [
    { shop: "HYEGIIR官方旗舰店", team: "shen", formerNames: "HYEGIIR医疗保健旗舰店" },
    { shop: "HYEGIIR医疗保健旗舰店", team: "shen" },
    { shop: "LUCYLEE养生器械桦野曼专卖店", team: "han" },
    { shop: "DIKTT个护健康旗舰店", team: "shen" },
    { shop: "RASW生活电器旗舰", team: "shen" },
    { shop: "RASW栀砚专卖店", team: "shen" }
  ];
  assert.equal(matchWeekShop("HYEGIIR医疗保健旗舰店", web), "HYEGIIR医疗保健旗舰店");
  assert.equal(matchWeekShop("HYEGIIR官方旗舰店", web), "HYEGIIR官方旗舰店");
  assert.equal(matchWeekShop("LUCYLEE养生器械旗舰店", web), "LUCYLEE养生器械桦野曼专卖店");
  assert.equal(matchWeekShop("DIKTT潮流护理旗舰店", web), "DIKTT个护健康旗舰店");
  assert.equal(matchWeekShop("RASW生活电器旗舰店", web), "RASW生活电器旗舰");
  assert.equal(matchWeekShop("RASW栀悦专卖店", web), "RASW栀砚专卖店");
  const patched = sheetMetricsToCells(
    [
      { shop: "DIKTT潮流护理旗舰店", team: "shen", cat: "个护健康", gmv: { "2026-11-18": 14653 }, fee: { "2026-11-22": 5192 }, feeRate: { "2026-11-22": 0.4001 } },
      { shop: "RASW栀悦专卖店", team: "shen", cat: "厨房卫浴", gmv: { "2026-11-22": 6667 }, fee: { "2026-11-22": 3853 }, feeRate: { "2026-11-22": 0.5779 } }
    ],
    web,
    ["2026-11-18", "2026-11-22"]
  );
  assert.equal(patched.unmatched.length, 0);
  assert.equal(patched.cells["shen|DIKTT个护健康旗舰店|gmv_2026-11-18"], 14653);
  assert.equal(patched.cells["shen|DIKTT个护健康旗舰店|cat"], "个护健康");
  assert.equal(patched.cells["shen|RASW栀砚专卖店|gmv_2026-11-22"], 6667);
  assert.equal(patched.cells["shen|DIKTT个护健康旗舰店|fee_2026-11-22"], 5192);
  assert.equal(patched.cells["shen|DIKTT个护健康旗舰店|feeRate_2026-11-22"], 0.4001);
  assert.equal(patched.cells["shen|RASW栀砚专卖店|fee_2026-11-22"], 3853);
  assert.equal(patched.cells["shen|RASW栀砚专卖店|feeRate_2026-11-22"], 0.5779);
});

function osTmp() {
  return tmpdir();
}

test("week-report route and png shot", async () => {
  const file = join(osTmp(), `home-week-route-${Date.now()}.json`);
  setWeekStorePath(file);
  resetWeekStore();
  setWeekStorePath(file);
  saveWeekCells({ cells: { "han|手工店|stage": "上升店铺35%" } });
  const app = express();
  app.use(express.json());
  app.use("/api/home", homeRouter());
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/api/home/week-report`);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.ok(json.columns.some((col) => col.key === "shop"));
    assert.ok(json.teams.some((team) => team.rows.some((row) => row.shop === "手工店")));
    const id = saveWeekShot(Buffer.from([137, 80, 78, 71]));
    const png = await fetch(`http://127.0.0.1:${port}/api/home/week-shot/${id}.png`);
    assert.equal(png.status, 200);
    assert.equal((await png.arrayBuffer()).byteLength, 4);
    const miss = await fetch(`http://127.0.0.1:${port}/api/home/week-shot/nope.png`);
    assert.equal(miss.status, 404);
    const send = await fetch(`http://127.0.0.1:${port}/api/home/week-send`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: Buffer.from("png-bytes")
    });
    const sent = await send.json();
    assert.equal(send.status, 401);
    assert.equal(sent.ok, false);
    assert.match(String(sent.error || ""), /登录/);
  } finally {
    resetWeekStore();
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});

test("week-report fills BI payments, fees and profit without overwriting saved cells or inventing monthly totals", async () => {
  const file = join(osTmp(), `home-week-org-${Date.now()}.json`);
  setWeekStorePath(file);
  resetWeekStore();
  setWeekStorePath(file);
  const layout = buildWeekColumns(shanghaiYmd());
  const dates = layout.days.map(day => day.ymd);
  const monthStart = dates[6].slice(0, 8) + "01";
  saveWeekCells({ cells: {
    [`han|韩店|gmv_${dates[0]}`]: "123",
    [`han|韩店|dailyProfit_${dates[2]}`]: "-12",
    [`han|韩店|monthSpend_${dates[6]}`]: "630",
    "han|韩店|ret15": "8.50%"
  } });
  const sheet = (date, rows, pageNo = 1) => ({
    reportId: "qdfx_dplb", dim: "all", status: "done", startOn: date, endOn: date, pageNo,
    payload: { raw: { data: { columnData: rows } } }
  });
  const entry = (date, gmv, shopId = "101", platform = "JD") =>
    ({ shopId, platform, date, gmv, shopName: "日报里的旧店名" });
  const month = { ...sheet(monthStart, [
    { ...entry(monthStart + "~" + dates[6], 5000), tghf: 700, profit: -125.36 }
  ]), endOn: dates[6] };
  let archiveAvailable = true;
  let reads = 0;
  const listWeekSheets = async query => {
    reads++;
    if (query.startOn === monthStart && query.endOn === dates[6]) return [month];
    assert.deepEqual(query, { reportId: "qdfx_dplb", dim: "all", daily: true, from: shiftYmd(dates[6], -29), to: dates[6] });
    if (!archiveAvailable) throw new Error("archive unavailable");
    return [
      sheet(dates[0], [entry(dates[0], 800)]),
      sheet(dates[1], [entry(dates[1], 0)]),
      sheet(dates[2], [{ ...entry(dates[2], "4,500.25"), profit: 10 }, { ...entry(dates[2], 400, "202"), profit: 5 }]),
      sheet(dates[2], [entry(dates[2], 4500.25)], 2),
      sheet(dates[3], [entry(dates[3], 50), entry(dates[3], 100)]),
      sheet(dates[4], [
        entry(dates[3], 700), entry(dates[4], 600, "101", "TM"), { ...entry(dates[4], 900), sumLine: true },
        { ...entry(dates[4], "", "101"), tghf: 500, tghfXseZb: 1.2, profit: -3.25 },
        { ...entry(dates[4], 100, "202"), tghf: 0, profit: 0 }
      ]),
      { ...sheet(dates[5], [entry(dates[5], 700)]), endOn: dates[6] },
      { ...sheet(dates[6], [entry(dates[6], 700)]), status: "failed" }
    ];
  };
  const app = express();
  app.get("/api/people/org/stores", (req, res) => {
    assert.match(String(req.headers.cookie || ""), /sid=org-week/);
    res.json({
      ok: true,
      stores: [
        { storeName: "韩店", storeId: "101", platform: "JD", team: "精铺组 韩梦凯", operator: "小陈", manager: "韩梦凯", statusKey: "operating" },
        {
          storeName: "沈店",
          shopId: "202",
          team: "沈子晗组",
          operator: "",
          reserve: "张文静",
          supervisor: "高丽男",
          manager: "沈子晗",
          statusKey: "operating"
        },
        { storeName: "停店", team: "精铺组 韩梦凯", manager: "韩梦凯", statusKey: "closed" }
      ]
    });
  });
  app.use("/api/home", homeRouter({ listWeekSheets, listWeekSheetHeads: async () => [month] }));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/api/home/week-report`, {
      headers: { cookie: "sid=org-week" }
    });
    const json = await res.json();
    assert.equal(json.ok, true);
    const han = json.teams.find((team) => team.key === "han");
    const shen = json.teams.find((team) => team.key === "shen");
    assert.equal(han.rows.map((row) => row.shop).join(), "韩店");
    assert.equal(shen.rows.map((row) => row.shop).join(), "沈店");
    assert.equal(han.rows[0].cells.owner, "小陈");
    assert.equal(shen.rows[0].cells.owner, "张文静");
    assert.equal(han.rows[0].source, "org");
    assert.equal(json.source, "org+manual+bi");
    assert.equal(reads, monthStart === dates[6] ? 1 : 2);
    assert.deepEqual(dates.map(date => han.rows[0].cells[`gmv_${date}`]), ["123", 0, 4500.25, undefined, undefined, undefined, undefined]);
    assert.equal(shen.rows[0].cells[`gmv_${dates[2]}`], 400);
    assert.equal(han.rows[0].cells[`dailyProfit_${dates[2]}`], "-12");
    assert.equal(han.rows[0].cells[`fee_${dates[4]}`], 500);
    assert.equal(han.rows[0].cells[`feeRate_${dates[4]}`], "120.00%");
    assert.equal(han.rows[0].cells[`dailyProfit_${dates[4]}`], -3.25);
    assert.equal(shen.rows[0].cells[`fee_${dates[4]}`], 0);
    assert.equal(shen.rows[0].cells[`dailyProfit_${dates[4]}`], 0);
    assert.equal(json.grandSummary.foot[0].cells[`gmv_${dates[2]}`], 4900.25);
    assert.equal(json.grandSummary.foot[0].cells[`feeRate_${dates[4]}`], "0.00%");
    assert.equal(json.grandSummary.foot[0].cells[`dailyProfit_${dates[2]}`], -7);
    assert.equal(shen.rows[0].cells[`mtd_${dates[6]}`], undefined);
    if (monthStart !== dates[6]) {
      assert.equal(han.rows[0].cells[`mtd_${dates[6]}`], -125.36);
      assert.equal(han.rows[0].cells.monthFee, "14.00%");
    }
    assert.equal(han.rows[0].cells.monthSpend, "630");
    assert.equal(han.rows[0].cells.ret15, "8.50%");
    assert.equal(han.rows[0].cells.ret30, undefined);
    assert.match(han.note, /3\/7/);
    archiveAvailable = false;
    const fallback = await fetch(`http://127.0.0.1:${port}/api/home/week-report`, {
      headers: { cookie: "sid=org-week" }
    }).then(response => response.json());
    assert.equal(fallback.teams[0].rows[0].cells[`gmv_${dates[0]}`], "123");
    assert.match(fallback.teams[0].note, /BI 店铺日报暂时无法读取/);
  } finally {
    resetWeekStore();
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});

test("week-report route returns 401 when org center is not logged in", async () => {
  const app = express();
  app.get("/api/people/org/stores", (_req, res) => {
    res.status(401).json({ ok: false, error: "请先登录" });
  });
  app.use("/api/home", homeRouter());
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/api/home/week-report`);
    assert.equal(res.status, 401);
    const json = await res.json();
    assert.equal(json.ok, false);
  } finally {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});

test("monthly archive totals require every day for each shop and reset at month boundaries", async () => {
  const layout = buildWeekColumns("2028-03-05");
  const shops = [
    { store: "完整店", shopId: "301", platform: "JD", team: "han", enabled: true },
    { store: "缺数店", shopId: "302", platform: "JD", team: "han", enabled: true }
  ];
  const sheets = layout.days.map(({ ymd }, index) => ({
    reportId: "qdfx_dplb", dim: "all", pageNo: 1, status: "done", startOn: ymd, endOn: ymd,
    payload: shops.filter(shop => shop.shopId === "301" || index !== 3).map(shop => ({
      shopId: shop.shopId, platform: "JD", date: ymd, gmv: 100, tghf: 18, profit: index < 3 ? 1000 : -1.5
    }))
  }));
  const { cells } = await readWeekArchive(shops, layout, {
    readSheets: async () => sheets, readHeads: async () => sheets
  });
  const first = cells.get("han|完整店|");
  const second = cells.get("han|缺数店|");
  assert.equal(first["dailyProfit_2028-02-29"], 1000);
  assert.equal(first["mtd_2028-02-29"], undefined);
  assert.equal(first["mtd_2028-03-01"], -1.5);
  assert.equal(first["mtd_2028-03-04"], -6);
  assert.equal(first.monthSpend, 72);
  assert.equal(first.monthFee, "18.00%");
  assert.equal(second["mtd_2028-03-04"], undefined);
  assert.equal(second.monthSpend, undefined);
  assert.equal(second["dailyProfit_2028-03-04"], -1.5);
});

test("refund rates use the exact BI range or its amount-weighted rate with full shop coverage", async () => {
  const layout = buildWeekColumns("2026-11-30");
  const last = "2026-11-29", first15 = "2026-11-15", first30 = "2026-10-31";
  const shops = [
    { store: "完整店", shopId: "401", platform: "JD", team: "han", enabled: true },
    { store: "缺一天店", shopId: "402", platform: "JD", team: "han", enabled: true },
    { store: "区间报表店", shopId: "403", platform: "JD", team: "shen", enabled: true },
    { store: "零退款店", shopId: "404", platform: "JD", team: "shen", enabled: true }
  ];
  const sheet = (from, to, rows) => ({
    reportId: "qdfx_dplb", dim: "all", pageNo: 1, status: "done", startOn: from, endOn: to, payload: { rows }
  });
  const daily = lastDays(30, last).map(({ ymd }) => sheet(ymd, ymd, shops.filter(shop =>
    shop.shopId !== "403" && (shop.shopId !== "402" || ymd !== first30)).map(shop => ({
    shopId: shop.shopId, platform: "JD", date: ymd, gmv: ymd === last ? 600 : 100,
    refund: shop.shopId === "404" ? 0 : ymd === last ? 120 : 10,
    refundRatio: 0.98
  }))));
  const exact = sheet(first15, last, [{ shopId: "403", platform: "JD", date: first15 + "~" + last, gmv: 620, refundRatio: "21.51%" }]);
  const { cells } = await readWeekArchive(shops, layout, {
    readHeads: async () => [exact],
    readSheets: async query => {
      if (query.startOn) {
        assert.equal(query.startOn, first15);
        assert.equal(query.endOn, last);
        return [exact];
      }
      assert.equal(query.from, first30);
      assert.equal(query.to, last);
      return daily;
    }
  });
  assert.equal(cells.get("han|完整店|").ret15, "13.00%");
  assert.equal(cells.get("han|完整店|").ret30, "11.71%");
  assert.equal(cells.get("han|缺一天店|").ret15, "13.00%");
  assert.equal(cells.get("han|缺一天店|").ret30, undefined);
  assert.equal(cells.get("shen|区间报表店|").ret15, "21.51%");
  assert.equal(cells.get("shen|区间报表店|").ret30, undefined);
  assert.equal(cells.get("shen|零退款店|").ret15, "0.00%");
});

test("dingtalk webhook rejects non-ding hosts", async () => {
  const out = await postDingTalk({ webhook: "https://example.com/x", title: "t", text: "x" });
  assert.equal(out.ok, false);
});
