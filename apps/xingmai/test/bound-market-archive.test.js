import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { linkStatus, marketArchiveIdentity } from "../src/modules/bound/collect.js";
import { resetBoundStore, writeState } from "../src/modules/bound/persist.js";
import {
  createMarketArchiveWorker, MARKET_ARCHIVE_MONTHS, marketArchiveFollowups, marketArchiveStatus,
  marketArchiveJob, readArchivedMarket, excludeMarketCategory
} from "../src/modules/bound/market-archive.js";

function storage() {
  const jobs = new Map();
  const storageKey = (owner, key) => owner + "/" + key;
  return {
    jobs,
    async locked(work) { await work(); },
    async enqueue(owner, list) {
      for (const job of list) {
        const key = storageKey(owner, job.key);
        if (!jobs.has(key)) jobs.set(key, { ...job, owner, status: "pending", attempts: 0 });
      }
    },
    async next(owner, now) {
      return [...jobs.values()].filter(job => job.owner === owner && job.status === "pending" && (job.retryAt ?? 0) <= now)
        .sort((a,b) => a.priority - b.priority || String(b.args.month ?? "").localeCompare(String(a.args.month ?? "")))[0];
    },
    async save(owner, job, result) { Object.assign(jobs.get(storageKey(owner, job.key)), result); },
    async get(owner, key) { return jobs.get(storageKey(owner, key)); }
  };
}

test("verified passwords without a company ID can start market archiving", async () => {
  resetBoundStore();
  const identity = { userId: "account-without-company", companyId: "" };
  const owner = createHash("sha256").update(JSON.stringify(identity)).digest("hex");
  const state = { provider: "PASSWORD", phase: "logged_in", passwordIdentity: identity,
    deviceId: "test-device", authGeneration: "login-v1", cookies: { sid: "test-only" } };
  try {
    await writeState("session", state);
    assert.equal((await linkStatus()).batchLoginReady, true);
    assert.deepEqual(await marketArchiveIdentity(), { owner, connected: true });
    assert.equal((await marketArchiveStatus()).connected, true);
    await writeState("session", { ...state, provider: "WECHAT", qrIdentityGeneration: "old" });
    assert.equal((await marketArchiveStatus()).connected, false);
    await writeState("session", { ...state, provider: "WECHAT", qrIdentityGeneration: "login-v1" });
    assert.equal((await marketArchiveStatus()).connected, true);
    await writeState("session", { ...state, cookies: {} });
    assert.deepEqual(await marketArchiveIdentity(), { owner, connected: false });
  } finally { resetBoundStore(); }
});

test("the requested archive spans 35 whole months and validates report scope", () => {
  assert.equal(MARKET_ARCHIVE_MONTHS.length, 35);
  assert.equal(MARKET_ARCHIVE_MONTHS[0], "2024-01");
  assert.equal(MARKET_ARCHIVE_MONTHS.at(-1), "2026-11");
  assert.equal(MARKET_ARCHIVE_MONTHS.filter(m => m.endsWith("-12")).length, 2);
  assert.equal(marketArchiveJob({ report:"cap", month:"2023-12", category:"117" }), null);
  assert.equal(marketArchiveJob({ report:"cap", month:"2026-12", category:"117" }), null);
  assert.equal(marketArchiveJob({ report:"distribution", month:"2024-01", startMonth:"2023-02" }), null);
  const keywords = marketArchiveJob({ report:"keywords", month:"2024-02", category:"117", period:"month" });
  assert.equal(keywords.args.date, "2024-02-29");
  assert.equal(marketArchiveJob({ report:"keywords", month:"2024-02", category:"117", period:"day" }), null);
  const root = marketArchiveJob({ report:"categories", view:"marketCap", category:"117", level:"1" });
  assert.equal(root.key, marketArchiveJob({ report:"categories", view:"marketCap", category:"117", level:"2" }).key);
});

test("discovery on both views creates durable monthly work for permitted scopes", async () => {
  const archive = storage();
  let connected = false, remembered = "";
  const old = marketArchiveJob({ report:"platforms", view:"marketInsight" });
  await archive.enqueue("tenant-one", [old]);
  await archive.save("tenant-one", old, { status:"failed", message:"旧站平台列表格式未核验。" });
  let repaired = 0;
  archive.retryLegacyDiscoveryFailures = async owner => {
    await archive.save(owner, old, { status:"pending", message:"" });
    repaired++;
  };
  const calls = [];
  const request = async ({ args }, owner) => {
    calls.push([args,owner]);
    if (args.report === "platforms") return { status:200, body:{data:[{key:"TX",name:"淘系"},{key:"PDD",name:"拼多多",disabled:true}]} };
    if (args.report === "categories") {
      return { status:200, body:{data:args.category === "0" ? [
        { categoryId:"117", name:"分类", isLeaf:true }, { categoryId:"556", isAllPerm:false }
      ] : []} };
    }
    return {status:200,body:{data:[]}};
  };
  const run = createMarketArchiveWorker({ archive, getProfile: async () => ({ owner:"tenant-one", connected }),
    remember: async owner => { remembered = owner; }, request, jobsPerRun: 10, clock: () => 1000 });
  await run();
  assert.equal(calls.length, 0);
  connected = true;
  await run();
  assert.equal(remembered, "tenant-one");
  const jobs = [...archive.jobs.values()].map(j => j.args);
  const cap = jobs.filter(j => j.report === "cap" && j.category === "117");
  assert.deepEqual(cap.map(j => j.month).sort(), MARKET_ARCHIVE_MONTHS);
  assert.equal(jobs.filter(j => j.report === "ranking" && j.rank === "brand" && j.category === "117").length, 35);
  assert.equal(jobs.filter(j => j.report === "distribution" && j.category === "0" && j.month === j.startMonth).length, 35);
  assert.equal(jobs.some(j => j.category === "556"), false);
  assert.equal(jobs.some(j => j.platform === "PDD"), false);
  const count = archive.jobs.size;
  await run();
  assert.equal(archive.jobs.size, count);
  assert.equal(calls.filter(([args]) => args.report === "platforms").length, 2);
  assert.equal(repaired, 1);
});

test("cap rows discover their original trends and keywords once for the selected month", () => {
  const jobs = marketArchiveFollowups(
    { report:"cap", view:"marketCap", platform:"TX", category:"22", level:"1", month:"2026-07" },
    { columnInfo:[], columnData:[{categoryId:"33"}, {categoryId:"44", isAuth:false}] }
  ).map(marketArchiveJob);
  assert.deepEqual(jobs.map(job => [job.args.report, job.args.category, job.args.month]), [
    ["trend","33","2026-07"], ["keywords","33","2026-07"]
  ]);
});

test("mismatched months are not stored as valid data and offline lookup does not call the vendor", async () => {
  const archive = storage(), owner = "same-tenant";
  const cap = marketArchiveJob({ report:"cap", category:"117", month:"2024-01" });
  const trend = marketArchiveJob({ report:"trend", category:"117", month:"2024-01" });
  await archive.enqueue(owner, [cap, trend]);
  const run = createMarketArchiveWorker({ archive, getProfile: async () => ({owner,connected:true}), remember:async()=>{},
    request: async ({args}) => ({status:200,body:{data:args.report === "cap" ? {
      month:"2026-11",columnData:[{categoryId:"177"}]
    } : args.report === "trend" ? [{month:"2023-12",gmv:90}, {month:"2024-01",gmv:100}, {month:"2024-02",gmv:200}] : []}}),
    clock:() => 1000, jobsPerRun:8 });
  await run();
  const opts = { archive, getProfile: async()=>({owner,connected:false}), getOwner:async()=>owner, database:()=>true };
  const rejected = await readArchivedMarket(cap.args, opts);
  assert.equal(rejected.status, 422);
  assert.match(rejected.body.error, /2026-11.*2024-01/);
  const accepted = await readArchivedMarket(trend.args, opts);
  assert.equal(accepted.status, 200);
  assert.deepEqual(accepted.body.data,[{month:"2024-01",gmv:100}]);
  assert.equal(accepted.body.source,"archive");
  const disconnected = await readArchivedMarket({...cap.args,month:"2024-02"}, opts);
  assert.equal(disconnected.status,409);
  assert.equal(disconnected.body.connection,true);
  assert.equal((await readArchivedMarket({...cap.args,month:"2024-02"}, {...opts,getProfile:async()=>({owner,connected:true})})).status,202);
});

test("a cooldown pauses the queue and retries the same checkpoint without duplicating data", async () => {
  const archive = storage(), owner = "tenant-1";
  let time=1000, hits=0;
  const run = createMarketArchiveWorker({ archive, getProfile: async()=>({owner,connected:true}), remember:async()=>{},
    clock:()=>time, jobsPerRun:1,
    request:async()=> ++hits === 1 ? {status:429,retryAfterMs:90000,body:{error:"冷却"}} : {status:200,body:{data:[]}} });
  await run();
  time += 80000;
  await run();
  assert.equal(hits,1);
  time += 10000;
  await run();
  assert.equal(hits,2);
  assert.equal([...archive.jobs.values()].filter(j=>j.status==="empty").length,1);
});

test("a late November report remains queued while the default view can open October", async () => {
  const archive = storage(), owner = "connected-tenant";
  const nov = marketArchiveJob({ report:"cap", category:"99", month:"2026-11" });
  const oct = marketArchiveJob({ report:"cap", category:"99", month:"2026-10" });
  const data = { month:"2026-10", columnData:[{categoryId:"100"}] };
  await archive.enqueue(owner, [nov, oct]);
  await archive.save(owner, oct, {status:"ready",savedAt:100,data});
  archive.newest = async (actor, keys) => {
    assert.equal(actor, owner);
    assert.ok(keys.includes(oct.key));
    return {status:"ready",savedAt:100,month:"2026-10",data};
  };
  const run = createMarketArchiveWorker({ archive, getProfile:async()=>({owner,connected:true}),
    remember:async()=>{}, request:async ({args}) => ({status:200,body:{data:args.report === "cap" ? data : []}}),
    clock:()=>1000, jobsPerRun:4 });
  await run();
  assert.equal((await archive.get(owner,nov.key)).status,"pending");
  assert.ok((await archive.get(owner,nov.key)).retryAt>1000);
  const read = { archive,getProfile:async()=>({owner,connected:true}),getOwner:async()=>owner,database:()=>true };
  const implicit = await readArchivedMarket({ report:"cap",category:"99" },read);
  assert.equal(implicit.status,200);
  assert.equal(implicit.body.month,"2026-10");
  const explicit = await readArchivedMarket(nov.args,read);
  assert.equal(explicit.status,202);
  assert.match(explicit.body.error,/2026-10.*2026-11/);
});

test("market archives omit the pet root, nested children, and numeric descendant paths", () => {
  const blocked = new Set();
  const data = {
    month: "2026-10", columnInfo: [], total: 4,
    summary: { gmv: 9999 },
    columnData: [
      { categoryId: "42", pid: "41", name: "宠物食品", gmv: 50 },
      { categoryId: "41", name: "宠物／宠物食品及用品", gmv: 80,
        children: [{ categoryId: "43", name: "宠物用具", gmv: 30 }] },
      { categoryId: "44", cateIdList: [{ value: "41", name: "宠物/宠物食品及用品" }], name: "鸟用零食", gmv: 20 },
      { categoryId: "45", name: "居家日用", gmv: 100 }
    ]
  };
  const result = excludeMarketCategory(data, blocked);
  assert.deepEqual(result, { month:"2026-10", columnInfo:[], total:1, columnData:[data.columnData[3]] });
  assert.deepEqual([...blocked].sort(), ["41", "42", "43", "44"]);
  const scope = marketArchiveFollowups({ report:"categories", view:"marketInsight", platform:"TX", category:"0", level:"1" }, data);
  assert.deepEqual(scope.map(job=>job.category), ["45"]);
});

test("pet IDs identified from original categories block queued reports and subsequent archive reads", async () => {
  const archive = storage(), owner = "pet-filter-test";
  const knownPet = marketArchiveJob({ report:"ranking", view:"marketInsight", platform:"TX", category:"41", month:"2026-10",rank:"product" });
  const root = marketArchiveJob({ report:"categories", view:"marketInsight", platform:"TX", category:"0" });
  await archive.enqueue(owner,[root,knownPet]);
  const requests=[];
  let exclusions={};
  const run=createMarketArchiveWorker({ archive,getProfile:async()=>({owner,connected:true}),remember:async()=>{},
    readExcluded:async()=>exclusions,saveExcluded:async(_owner,value)=>{exclusions=structuredClone(value);},
    jobsPerRun:10,clock:()=>1000,
    request:async({args})=>{
      requests.push(args);
      return {status:200,body:{data:args.report==="platforms"?[]:[
        {categoryId:"41",categoryName:"宠物/宠物食品及用品",children:[{categoryId:"42",name:"宠物食品"}]}
      ]}};
    }
  });
  await run();
  assert.deepEqual(exclusions,{TX:["41","42"]});
  assert.equal(requests.some(x=>x.category==="41"||x.category==="42"),false);
  assert.equal((await archive.get(owner,knownPet.key)).status,"excluded");
  assert.deepEqual((await archive.get(owner,root.key)).data,[]);
  const response=await readArchivedMarket(knownPet.args,{archive,getOwner:async()=>owner,getProfile:async()=>({owner,connected:true}),
    database:()=>true,readExcluded:async()=>exclusions});
  assert.equal(response.status,404);
});
