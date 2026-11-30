import { listSheets, readState, SHOP_FINANCE_VERIFIED, writeState, writeVerifiedDailySheets } from "./persist.js";
import { overviewRows } from "./saved-overview.js";
import { inspectDayResponse } from "./shop-day.js";
import { eachDay } from "./time.js";

const reportId = "qdfx_dplb";
const stateKey = "november-shop-finance-2026";
const first = "2026-11-01", last = "2026-11-29";
const shopIds = ["16107402", "13341301", "13479474", "13320250", "13760886"];
const scopes = [
  ...["2026-11-28", last].flatMap(date => shopIds.map((shopId, index) => ({ platform: "JD", shopId, date, pageNo: 201 + index }))),
  ...eachDay(first, last).map(date => ({ platform: "JD", shopId: "81732029", date, pageNo: 206 }))
];
const batchSize = 10;
const temporary = new Set(["collector_busy", "login_busy", "server_login_required", "login_expired", "session_changed",
  "identity_changed", "login_conflict", "upstream_cooldown", "request_failed", "upstream_pending", "timeout"]);
const accessBlocked = new Set(["permission_denied", "device_restricted", "account_disabled"]);
const day = value => String(value || "").replaceAll("/", "-");
const scopeKey = scope => scope.date + ":" + scope.shopId;
const amount = value => (typeof value === "number" || typeof value === "string" && value.trim() !== "") &&
  Number.isFinite(Number(String(value).replaceAll(",", "")));
const complete = row => [row.gmv, row.tghf, row.profit].every(amount);
const detailRow = row => row && !row.sumLine;

export function archivedShopFinance(response, scope, columns) {
  const parsed = inspectDayResponse("channel_shop_table", response, null, {}, scope);
  if (parsed.status !== "received") return { reason: parsed.status };
  const rows = parsed.rows.filter(detailRow);
  if (rows.length !== 1) return { reason: "ambiguous_shop_row" };
  const [row] = rows;
  if (row.platform !== scope.platform || String(row.shopId) !== scope.shopId || day(row.date) !== scope.date ||
      !row.shopName || !complete(row)) return { reason: "finance_scope_unverified" };
  return { sheet: {
    reportId, dim: "all", startOn: scope.date, endOn: scope.date, pageNo: scope.pageNo,
    status: "done", kind: "list", pageSize: 1, rowCount: 1, totalRows: 1,
    errorText: SHOP_FINANCE_VERIFIED, payload: { rows, columnInfo: columns || [], total: 1 }
  } };
}

export function createNovemberShopRecovery({
  discover, request, read = listSheets, save = writeVerifiedDailySheets,
  readProgress = readState, saveProgress = writeState, now = Date.now
}) {
  let running = false;
  let settled = false;
  const load = () => readProgress(stateKey, { items: {}, retryAt: 0 });
  async function status() {
    const state = await load();
    return { running, blockedReason: state.blockedReason || null, items: scopes.map(scope => ({
      shopId: scope.shopId, date: scope.date, ...state.items[scopeKey(scope)]
    })) };
  }
  async function tick() {
    if (settled || running) return false;
    running = true;
    try {
      const state = await load();
      const pending = scopes.filter(scope => !state.items[scopeKey(scope)]);
      if (!pending.length) { settled = true; return false; }
      if (now() < state.retryAt) return false;
      const update = () => saveProgress(stateKey, state);
      async function defer(reason, retryAfterMs = 60000) {
        state.blockedReason = reason;
        state.retryAt = now() + retryAfterMs;
        await update();
        return false;
      }
      const sheets = await read({ reportId, dim: "all", daily: true, from: first, to: last });
      const archived = new Map(sheets.filter(sheet => sheet.status === "done" && sheet.pageNo > 0)
        .flatMap(sheet => overviewRows(sheet.payload).rows.filter(row => detailRow(row) && row.platform === "JD" && day(row.date) === sheet.startOn)
          .map(row => [scopeKey({ date: sheet.startOn, shopId: String(row.shopId) }), row])));
      const needed = pending.filter(scope => {
        const id = scopeKey(scope);
        if (!archived.has(id)) return true;
        state.items[id] = complete(archived.get(id)) ? { status: "verified" } : { status: "unavailable", reason: "existing_partial_row" };
        return false;
      });
      if (needed.length !== pending.length) await update();
      if (!needed.length) { settled = true; return true; }

      const source = await discover();
      if (!source.ok) return defer(source.reason || "shop_discovery_failed", source.retryAfterMs);
      const visible = new Set(source.shops.filter(shop => shop.platform === "JD").map(shop => String(shop.shopId)));
      state.blockedReason = null;
      state.retryAt = 0;
      const authorized = needed.filter(scope => {
        if (visible.has(scope.shopId)) return true;
        state.items[scopeKey(scope)] = { status: "unavailable", reason: "not_visible_in_bi" };
        return false;
      });
      await update();
      for (const scope of authorized.slice(0, batchSize)) {
        const id = scopeKey(scope);
        let result;
        try {
          const response = await request(scope, source.owner, globalThis.AbortSignal.timeout(20000));
          result = archivedShopFinance(response, scope, response.payload?.data?.columnInfo);
          if (accessBlocked.has(result.reason)) return defer(result.reason, 15 * 60000);
          if (temporary.has(result.reason)) return defer(result.reason, response.retryAfterMs);
        } catch (error) {
          if (error?.name === "TimeoutError" || error?.name === "AbortError") return defer("timeout");
          throw error;
        }
        if (result.sheet) {
          await save([result.sheet], globalThis.AbortSignal.timeout(30000));
          state.items[id] = { status: "verified" };
        } else {
          state.items[id] = { status: "unavailable", reason: result.reason };
        }
        await update();
      }
      settled = authorized.length <= batchSize;
      return true;
    } finally {
      running = false;
    }
  }
  async function recheckVisibility() {
    if (running) return { ok: false, statusCode: 409, reason: "collector_busy" };
    running = true;
    try {
      const state = await load();
      const denied = Object.keys(state.items).filter(key => state.items[key].reason === "not_visible_in_bi");
      for (const key of denied) delete state.items[key];
      if (denied.length) {
        await saveProgress(stateKey, state);
        settled = false;
      }
      return { ok: true, pending: denied.length };
    } finally {
      running = false;
    }
  }
  return { tick, status, recheckVisibility };
}
