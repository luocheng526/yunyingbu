import test from "node:test";
import assert from "node:assert/strict";
import { archivedShopFinance, createNovemberShopRecovery } from "../src/modules/bound/november-shop-recovery.js";
import { createSavedOverview } from "../src/modules/bound/saved-overview.js";
import { DAILY_VERIFIED, listSheets, resetBoundStore, writeSheet } from "../src/modules/bound/persist.js";

const scope = { platform: "JD", shopId: "16107402", date: "2026-11-28", pageNo: 201 };
const sample = ({ platform, shopId, date }) => ({ platform, shopId, date, shopName: "原店名", gmv: 100, profit: -5.25, tghf: 0 });
const result = rows => ({ httpStatus: 200, payload: { code: 0, data: { columnInfo: [], columnData: rows } } });

test("财务补采只接受店铺、平台和日期唯一且指标完整的 BI 明细", () => {
  const row = sample(scope);
  assert.deepEqual(archivedShopFinance(result([row]), scope).sheet.payload.rows, [row]);
  assert.equal(archivedShopFinance(result([{ ...row, shopId: "111" }]), scope).reason, "scope_mismatch");
  assert.equal(archivedShopFinance(result([{ ...row, date: "2026-11-29" }]), scope).reason, "date_unverified");
  assert.equal(archivedShopFinance(result([{ ...row, tghf: null }]), scope).reason, "finance_scope_unverified");
  assert.equal(archivedShopFinance(result([row, row]), scope).reason, "ambiguous_shop_row");
  assert.equal(archivedShopFinance(result([]), scope).reason, "empty");
});

test("补采行出现在已保存日报，优先使用后来正式归档的同店同日行", async t => {
  resetBoundStore();
  t.after(resetBoundStore);
  const regular = { reportId: "qdfx_dplb", dim: "all", startOn: scope.date, endOn: scope.date,
    pageNo: 1, pageSize: 100, rowCount: 1, totalRows: 1, status: "done", errorText: DAILY_VERIFIED };
  const another = sample({ ...scope, shopId: "111" }), row = sample(scope);
  await writeSheet({ ...regular, payload: { rows: [another] } });
  await writeSheet(archivedShopFinance(result([row]), scope).sheet);
  const overview = createSavedOverview();
  const query = { from: scope.date, to: scope.date, reports: "saved_shops", refresh: "1" };
  assert.deepEqual((await overview(query)).records.saved_shops.rows, [another, row]);
  const authoritative = { ...row, tghf: 42 };
  await writeSheet({ ...regular, rowCount: 2, totalRows: 2, payload: { rows: [another, authoritative] } });
  assert.deepEqual((await listSheets({ reportId: regular.reportId })).map(s => s.pageNo), [1]);
  assert.deepEqual((await overview(query)).records.saved_shops.rows, [another, authoritative]);
});

test("按已有归档跳过已补项，遵守退避，只查当前 BI 账号可见的指定店铺", async () => {
  let time = 0, state;
  const requests = [], saved = [];
  const recovery = createNovemberShopRecovery({
    now: () => time,
    readProgress: async (_key, fallback) => state || fallback,
    saveProgress: async (_key, next) => { state = globalThis.structuredClone(next); },
    discover: async () => ({ ok: true, owner: "known-account", shops: [{ platform: "JD", shopId: scope.shopId }] }),
    read: async () => [{ status: "done", pageNo: 1, startOn: scope.date, payload: { rows: [sample(scope)] } }],
    request: async (shop, owner) => {
      assert.equal(owner, "known-account");
      requests.push([shop.shopId, shop.date]);
      return requests.length === 1 ? { blocked: "upstream_cooldown", retryAfterMs: 5000 } : result([sample(shop)]);
    },
    save: async sheets => { saved.push(...sheets); }
  });
  assert.equal(await recovery.tick(), false);
  assert.equal(await recovery.tick(), false);
  assert.deepEqual(requests, [[scope.shopId, "2026-11-29"]]);
  time = 5000;
  assert.equal(await recovery.tick(), true);
  assert.equal(await recovery.tick(), false);
  assert.equal(saved.length, 1);
  assert.equal((await recovery.status()).items.filter(item => item.status === "verified").length, 2);
  assert.equal((await recovery.status()).items.filter(item => item.reason === "not_visible_in_bi").length, 37);
  assert.deepEqual(await recovery.recheckVisibility(), { ok: true, pending: 37 });
  assert.equal(await recovery.tick(), true);
  assert.equal(requests.length, 2);
});
