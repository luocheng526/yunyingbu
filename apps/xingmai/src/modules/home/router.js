import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getHomeArchivedKpis, startHomeKpiArchive } from "./erp-kpis.js";
import { getHomeErpPaid } from "./erp-paid.js";
import { HOME_JS_STAMP } from "./asset-ver.js";
import { patchConnectPicker } from "./connect-patch.js";
import { paintWeekInk } from "./week-ink-patch.js";
import {
  getHomeLocalPaid,
  postHomeLocalPaid,
  shanghaiYmd
} from "./local-paid.js";
import {
  beginRelogin,
  beginReloginAll,
  cancelRelogin,
  jingmaiCollectStatus,
  reloginInput,
  reloginScreen,
  reloginState
} from "./jingmai-runner.js";
import { getLive2Board, startLive2Collector, startLive2Round } from "./live2-collect.js";
import { readFeeGoals, saveFeeGoal } from "./fee-goals.js";
import {
  buildWeekPack,
  buildWeekColumns,
  loadWeekOrgShops,
  saveWeekCells,
  dingWebhook,
  getWeekShot,
  readWeekStore
} from "./week-report.js";
import { attachWeekTotals } from "./week-totals.js";
import { readWeekArchive } from "./week-archive.js";

import { registerWeekManagement } from "./week-management.js";
import { reportRevision, publicHistoryImage } from "./week-history.js";

const homeJsPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../public/shared/modules/home.js"
);

const OLD_SHOW_DESK = "      function showDesk(st) {\n        state.desk = st || {};\n";
const KEPT_SHOW_DESK =
  "      function showDesk(st) {\n" +
  "        state.desk = st || {};\n" +
  "        state.desk.open = true;\n" +
  "        if (state.desk.status !== \"ok\" && state.desk.status !== \"done\" && state.desk.status !== \"verify\") {\n" +
  "          state.desk.status = \"screen\";\n" +
  "        }\n";
const OLD_OPENING =
  "        state.desk = { open: true, status: \"opening\", store: name, message: \"正在打开「\" + name + \"」的登录画面\" };\n" +
  "        if (!dead) {\n" +
  "          paint(root, state);\n" +
  "        }\n" +
  "        api(\"/api/home/live-login/one\", { store: name }).then(function (st) {";
const KEPT_OPENING =
  "      function watchOpeningShot(seq, name) {\n" +
  "        var timer = window.setInterval(function () {\n" +
  "          if (dead || seq !== deskSeq || !state.desk || !state.desk.preview) {\n" +
  "            window.clearInterval(timer);\n" +
  "            return;\n" +
  "          }\n" +
  "          var probe = new Image();\n" +
  "          probe.onload = function () {\n" +
  "            if (dead || seq !== deskSeq || !state.desk || !state.desk.preview) {\n" +
  "              return;\n" +
  "            }\n" +
  "            state.desk.status = \"screen\";\n" +
  "            var img = root.querySelector(\"#xm-hm-desk-shot\");\n" +
  "            if (!img) {\n" +
  "              paint(root, state);\n" +
  "              img = root.querySelector(\"#xm-hm-desk-shot\");\n" +
  "            }\n" +
  "            if (img && img.getAttribute(\"src\") !== probe.src) {\n" +
  "              img.src = probe.src;\n" +
  "            }\n" +
  "          };\n" +
  "          probe.src = \"/api/home/live-login/screen?store=\" + encodeURIComponent(name) + \"&t=\" + Date.now();\n" +
  "        }, 1500);\n" +
  "      }\n" +
  "        state.desk = { open: true, status: \"opening\", store: name, preview: true, message: \"正在打开「\" + name + \"」的登录画面\" };\n" +
  "        if (!dead) {\n" +
  "          paint(root, state);\n" +
  "        }\n" +
  "        watchOpeningShot(seq, name);\n" +
  "        api(\"/api/home/live-login/one\", { store: name }).then(function (st) {";
const OLD_DESK_PAINT =
  "        if (!dead) {\n" +
  "          paint(root, state);\n" +
  "        }\n" +
  "        var status = state.desk && state.desk.status;\n" +
  "        if (status === \"screen\" || status === \"verify\") {\n" +
  "          pollDesk();\n" +
  "        }\n";
const KEPT_DESK_PAINT =
  "        var status = state.desk && state.desk.status;\n" +
  "        var img = root.querySelector(\"#xm-hm-desk-shot\");\n" +
  "        if (!dead && !(status === \"screen\" && img)) {\n" +
  "          paint(root, state);\n" +
  "        }\n" +
  "        if (status === \"screen\" || status === \"verify\") {\n" +
  "          pollDesk();\n" +
  "        }\n";
const OLD_DESK_SRC = "              img.src = \"/api/home/live-login/screen?t=\" + Date.now();\n";
const KEPT_DESK_SRC =
  "              if (!img.dataset.busy) {\n" +
  "                img.dataset.busy = \"1\";\n" +
  "                var nextSrc = \"/api/home/live-login/screen?t=\" + Date.now();\n" +
  "                var probe = new Image();\n" +
  "                probe.onload = function () {\n" +
  "                  img.dataset.busy = \"\";\n" +
  "                  if (img.isConnected) img.src = nextSrc;\n" +
  "                };\n" +
  "                probe.onerror = function () { img.dataset.busy = \"\"; };\n" +
  "                probe.src = nextSrc;\n" +
  "              }\n";
const OLD_CLICK_POINT =
  "            y: Math.round((event.clientY - rect.top) * scaleY)\n" +
  "          }).then(function (st) {";
const KEPT_CLICK_POINT =
  "            y: Math.round((event.clientY - rect.top) * scaleY),\n" +
  "            imageWidth: deskShot.naturalWidth || 0,\n" +
  "            imageHeight: deskShot.naturalHeight || 0\n" +
  "          }).then(function (st) {";
const OLD_LIVE_LINK =
  "  function liveLinkOf(row) {\n" +
  "    var t = parseLiveAt(row && (row.capturedAt || row.ingestedAt));\n" +
  "    return Number.isFinite(t) && Date.now() - t <= 6e5\n" +
  "      ? { label: \"在线\", kind: \"on\" }\n" +
  "      : { label: \"掉线\", kind: \"off\" };\n" +
  "  }";
const KEPT_LIVE_LINK =
  "  var liveBoardSlot = \"\";\n" +
  "  function fiveMinuteStamp(stamp) {\n" +
  "    var match = String(stamp || \"\").match(/(\\d{4})[/-](\\d{1,2})[/-](\\d{1,2})[ T](\\d{1,2}):(\\d{2})/);\n" +
  "    if (!match) {\n" +
  "      return \"\";\n" +
  "    }\n" +
  "    var minute = Math.floor(Number(match[5]) / 5) * 5;\n" +
  "    function pad(value) {\n" +
  "      value = String(value);\n" +
  "      return value.length < 2 ? \"0\" + value : value;\n" +
  "    }\n" +
  "    return match[1] + \"/\" + pad(match[2]) + \"/\" + pad(match[3]) + \" \" + pad(match[4]) + \":\" + pad(minute);\n" +
  "  }\n" +
  "  function liveSlotOf(rows) {\n" +
  "    var latest = \"\";\n" +
  "    (rows || []).forEach(function (row) {\n" +
  "      if (row && row.online === true && row.capturedAt > latest) {\n" +
  "        latest = row.capturedAt;\n" +
  "      }\n" +
  "    });\n" +
  "    if (!latest) {\n" +
  "      (rows || []).forEach(function (row) {\n" +
  "        if (row && row.capturedAt > latest) {\n" +
  "          latest = row.capturedAt;\n" +
  "        }\n" +
  "      });\n" +
  "    }\n" +
  "    return fiveMinuteStamp(latest);\n" +
  "  }\n" +
  "  function liveLinkOf(row) {\n" +
  "    if (row && row.online === true) {\n" +
  "      if (row.adsFailed === true) {\n" +
  "        return { label: \"在线·广告异常\", kind: \"ads\" };\n" +
  "      }\n" +
  "      return { label: \"在线\", kind: \"on\" };\n" +
  "    }\n" +
  "    if (row && row.loginExpired === true) {\n" +
  "      return { label: \"掉线\", kind: \"off\" };\n" +
  "    }\n" +
  "    if (row && row.adsFailed === true) {\n" +
  "      return { label: \"广告异常\", kind: \"ads\" };\n" +
  "    }\n" +
  "    if (row && row.offline === true) {\n" +
  "      return { label: \"采集异常\", kind: \"warn\" };\n" +
  "    }\n" +
  "    return { label: \"\", kind: \"\" };\n" +
  "  }";
const OLD_ONLINE_COPY =
  "      online: row && row.online,\n" +
  "      capturedAt: row && (row.capturedAt || row.ingestedAt),";
const KEPT_ONLINE_COPY =
  "      online: row && row.online === true,\n" +
  "      offline: row && row.offline === true,\n" +
  "      offlineReason: row && row.offlineReason ? String(row.offlineReason) : \"\",\n" +
  "      adsFailed: row && row.adsFailed === true,\n" +
  "      adsReason: row && row.adsReason ? String(row.adsReason) : \"\",\n" +
  "      loginExpired: row && row.loginExpired === true,\n" +
  "      capturedAt: row && (row.capturedAt || row.ingestedAt),";
const OLD_LIVE_AT =
  "    if (key === \"liveAt\") {\n" +
  "      return '<td class=\"xm-hm-num\">' + escapeHtml(fmtShopAt(row && (row.capturedAt || row.ingestedAt || row.liveAt)) || \"—\") + \"</td>\";\n" +
  "    }";
const KEPT_LIVE_AT =
  "    if (key === \"liveAt\") {\n" +
  "      var ownAt = row && (row.capturedAt || row.ingestedAt || row.liveAt);\n" +
  "      return '<td class=\"xm-hm-num\">' + escapeHtml(ownAt && liveBoardSlot ? liveBoardSlot : \"—\") + \"</td>\";\n" +
  "    }";
const OLD_LIVE_ROWS =
  "      shops.map(function (row, i) {\n" +
  "        return liveShopRowHtml(row, i, state.liveAt);\n" +
  "      }).join(\"\")";
const KEPT_LIVE_ROWS =
  "      (liveBoardSlot = liveSlotOf(shops), shops).map(function (row, i) {\n" +
  "        return liveShopRowHtml(row, i, liveBoardSlot || state.liveAt);\n" +
  "      }).join(\"\")";
const OLD_LIVE_CLOCK =
  "        if (stampClock || !state.liveAt) {\n" +
  "          state.liveAt = shanghaiClock();\n" +
  "        }";
const KEPT_LIVE_CLOCK =
  "        state.liveAt = liveSlotOf(state.shops) || shanghaiClock();";
const OLD_LIVE_SUM = "    var sum = rows.length ? sumLocalPaid(rows) : {};";
const KEPT_LIVE_SUM =
  "    var liveRows = rows.filter(function (row) { return !row || row.online !== false; });\n" +
  "    var sum = liveRows.length ? sumLocalPaid(liveRows) : {};";
const OLD_CONNECT_BTN = "'<button type=\"button\" class=\"xm-hm-live-refresh\" data-refresh-live'";
const KEPT_CONNECT_BTN =
  "'<button type=\"button\" class=\"xm-hm-live-refresh\" data-connect-jingmai>连接京麦</button>' +\n" +
  "      '<button type=\"button\" class=\"xm-hm-live-refresh\" data-refresh-live'";
const OLD_REFRESH_CLICK =
  "        if (event.target.closest(\"[data-refresh-live]\")) {\n" +
  "          refreshLive();\n" +
  "          return;\n" +
  "        }";
const KEPT_REFRESH_CLICK =
  "        if (event.target.closest(\"[data-refresh-live]\")) {\n" +
  "          refreshLive();\n" +
  "          return;\n" +
  "        }\n" +
  "        if (event.target.closest(\"[data-connect-jingmai]\")) {\n" +
  "          var seqAll = ++deskSeq;\n" +
  "          window.clearInterval(deskTimer);\n" +
  "          deskTimer = 0;\n" +
  "          state.desk = { open: true, status: \"opening\", store: \"全部店铺\", message: \"正在打开还没有登录的店铺\" };\n" +
  "          if (!dead) paint(root, state);\n" +
  "          api(\"/api/home/live-login\", {}).then(function (st) {\n" +
  "            if (dead || seqAll !== deskSeq) return;\n" +
  "            var nextAll = st || { status: \"login\", message: \"登录没有打开\" };\n" +
  "            nextAll.open = true;\n" +
  "            if (nextAll.status === \"done\" || nextAll.status === \"ok\") {\n" +
  "              state.desk = null;\n" +
  "              if (!dead) { paint(root, state); pullLive(); }\n" +
  "              return;\n" +
  "            }\n" +
  "            nextAll.store = nextAll.store || \"全部店铺\";\n" +
  "            showDesk(nextAll);\n" +
  "          });\n" +
  "          return;\n" +
  "        }";

export function patchHomeClientSource(text) {
  const source = String(text || "");
  const patched = source.includes("function applyDesk(st)") || !source.includes(OLD_SHOW_DESK)
    ? source
    : source
    .replace(OLD_SHOW_DESK, KEPT_SHOW_DESK)
    .replace(OLD_DESK_PAINT, KEPT_DESK_PAINT)
    .replace(OLD_DESK_SRC, KEPT_DESK_SRC)
    .replace(OLD_CLICK_POINT, KEPT_CLICK_POINT)
    .replace(OLD_OPENING, KEPT_OPENING)
    .replace(OLD_LIVE_LINK, KEPT_LIVE_LINK)
    .replace(OLD_ONLINE_COPY, KEPT_ONLINE_COPY)
    .replace(OLD_LIVE_AT, KEPT_LIVE_AT)
    .replace(OLD_LIVE_ROWS, KEPT_LIVE_ROWS)
    .replace(OLD_LIVE_CLOCK, KEPT_LIVE_CLOCK)
    .replace(OLD_LIVE_SUM, KEPT_LIVE_SUM)
    .replace(OLD_CONNECT_BTN, KEPT_CONNECT_BTN)
    .replace(OLD_REFRESH_CLICK, KEPT_REFRESH_CLICK)
    .replace('{ key: "liveOn", label: "状态"', '{ key: "liveOn", label: "登录状态"')
    .replace("var LIVE_REFRESH_MS = 10 * 60 * 1000;", "var LIVE_REFRESH_MS = 60 * 1000;")
    .replaceAll("0.1.1039-loginpop", "0.1.1090-paidon")
    .replaceAll("0.1.1043-deskkeep", "0.1.1090-paidon")
    .replaceAll("0.1.1070-liveon", "0.1.1090-paidon");
  return patchCollectionHealth(patchDeskCodeLogin(patchExpiredShopLogin(patchConnectPicker(patched))));
}

export function patchCollectionHealth(source) {
  if (source.includes("/* home channel health */")) return source;
  return source.replace("  function liveLinkOf(row) {", `  function liveLinkOf(row) {
    /* home channel health */
    if (row && row.dataUnavailable && !row.loginExpired && !row.offline) return { label: "平台缺数", kind: "warn" };
    if (row && row.partialData && !row.loginExpired && !row.offline) {
      if (row.dealFailed) return { label: "成交异常", kind: "warn" };
      if (row.adsFailed) return { label: "广告异常", kind: "ads" };
    }`);
}

const EXPIRED_STALE_OLD =
  "      if (link.kind === \"stale\") {\n" +
  "        return '<td class=\"xm-hm-num is-fee-warm\" title=\"这一轮到截止时间还没采完，沿用今天最近一次成功的数据\">' + escapeHtml(link.label) + \"</td>\";\n" +
  "      }";
const EXPIRED_STALE_NEW =
  "      if (link.kind === \"stale\") {\n" +
  "        if (typeof liveScope !== \"undefined\" && liveScope === \"live2\") {\n" +
  "          return (\n" +
  "            '<td class=\"xm-hm-num is-fee-warm\"><button type=\"button\" class=\"xm-hm-login-link\" data-live-login=\"' +\n" +
  "            escapeHtml(shop) +\n" +
  "            '\" title=\"登录已失效，或这一轮没采完。点开后账号和密码会填好，登录由你来点\">待更新</button></td>'\n" +
  "          );\n" +
  "        }\n" +
  "        return '<td class=\"xm-hm-num is-fee-warm\" title=\"这一轮到截止时间还没采完，沿用今天最近一次成功的数据\">' + escapeHtml(link.label) + \"</td>\";\n" +
  "      }";
const EXPIRED_PICK_OLD =
  "          var name = String((row && (row.shop || row.shopName)) || \"\").trim();\n" +
  "          if (!name || row.online === true) {\n" +
  "            return;\n" +
  "          }\n" +
  "          if (row.offline === true || row.loginExpired === true || !row.capturedAt) {\n" +
  "            allowed[name] = true;\n" +
  "          }";
const EXPIRED_PICK_NEW =
  "          var name = String((row && (row.shop || row.shopName)) || \"\").trim();\n" +
  "          if (!name) {\n" +
  "            return;\n" +
  "          }\n" +
  "          if (row.online === true && row.pendingUpdate !== true && row.loginExpired !== true) {\n" +
  "            return;\n" +
  "          }\n" +
  "          if (row.pendingUpdate === true || row.offline === true || row.loginExpired === true || !row.capturedAt) {\n" +
  "            allowed[name] = true;\n" +
  "          }";

export function patchExpiredShopLogin(text) {
  let source = String(text || "");
  if (source.includes(EXPIRED_STALE_OLD)) {
    source = source.replace(EXPIRED_STALE_OLD, EXPIRED_STALE_NEW);
  }
  if (source.includes(EXPIRED_PICK_OLD)) {
    source = source.replace(EXPIRED_PICK_OLD, EXPIRED_PICK_NEW);
  }
  return patchLive2OfflineRelogin(source);
}

const LIVE2_LINK_OLD =
  "  function liveLinkOf(row) {\n" +
  "    if (row && row.pendingUpdate) {\n" +
  "      return { label: \"待更新\", kind: \"stale\" };\n" +
  "    }\n" +
  "    if (row && row.pendingCollect) {\n" +
  "      return { label: \"待接入\", kind: \"wait\" };\n" +
  "    }\n" +
  "    if (row && row.online === true) {\n" +
  "      if (row.adsFailed === true) {\n" +
  "        return { label: \"在线·广告异常\", kind: \"ads\" };\n" +
  "      }\n" +
  "      return { label: \"在线\", kind: \"on\" };\n" +
  "    }\n" +
  "    if (row && row.loginExpired === true) {\n" +
  "      return { label: \"掉线\", kind: \"off\" };\n" +
  "    }\n" +
  "    if (row && row.adsFailed === true) {\n" +
  "      return { label: \"广告异常\", kind: \"ads\" };\n" +
  "    }\n" +
  "    if (row && row.offline === true) {\n" +
  "      return { label: \"采集异常\", kind: \"warn\" };\n" +
  "    }\n" +
  "    return { label: \"\", kind: \"\" };\n" +
  "  }";
const LIVE2_LINK_NEW =
  "  function liveLinkOf(row) {\n" +
  "    if (typeof liveScope !== \"undefined\" && liveScope === \"live2\") {\n" +
  "      if (row && row.pendingCollect) {\n" +
  "        return { label: \"待接入\", kind: \"wait\" };\n" +
  "      }\n" +
  "      if (row && row.loginExpired === true) {\n" +
  "        return { label: \"掉线\", kind: \"off\" };\n" +
  "      }\n" +
  "      if (row && row.offline === true) {\n" +
  "        return { label: \"掉线\", kind: \"off\" };\n" +
  "      }\n" +
  "      if (row && row.online === true) {\n" +
  "        if (row.adsFailed === true) {\n" +
  "          return { label: \"在线·广告异常\", kind: \"ads\" };\n" +
  "        }\n" +
  "        return { label: \"在线\", kind: \"on\" };\n" +
  "      }\n" +
  "      if (row && row.pendingUpdate) {\n" +
  "        return { label: \"待更新\", kind: \"stale\" };\n" +
  "      }\n" +
  "      return { label: \"\", kind: \"\" };\n" +
  "    }\n" +
  "    if (row && row.pendingUpdate) {\n" +
  "      return { label: \"待更新\", kind: \"stale\" };\n" +
  "    }\n" +
  "    if (row && row.pendingCollect) {\n" +
  "      return { label: \"待接入\", kind: \"wait\" };\n" +
  "    }\n" +
  "    if (row && row.online === true) {\n" +
  "      if (row.adsFailed === true) {\n" +
  "        return { label: \"在线·广告异常\", kind: \"ads\" };\n" +
  "      }\n" +
  "      return { label: \"在线\", kind: \"on\" };\n" +
  "    }\n" +
  "    if (row && row.loginExpired === true) {\n" +
  "      return { label: \"掉线\", kind: \"off\" };\n" +
  "    }\n" +
  "    if (row && row.adsFailed === true) {\n" +
  "      return { label: \"广告异常\", kind: \"ads\" };\n" +
  "    }\n" +
  "    if (row && row.offline === true) {\n" +
  "      return { label: \"采集异常\", kind: \"warn\" };\n" +
  "    }\n" +
  "    return { label: \"\", kind: \"\" };\n" +
  "  }";
const LIVE2_OFF_CELL_OLD =
  "      if (link.kind === \"off\") {\n" +
  "        return (\n" +
  "          '<td class=\"xm-hm-num is-fee-hot\"><button type=\"button\" class=\"xm-hm-login-link\" data-live-login=\"' +\n" +
  "          escapeHtml(shop) +\n" +
  "          '\"' +\n" +
  "          (row && row.offlineReason ? ' title=\"' + escapeHtml(row.offlineReason) + '\"' : \"\") +\n" +
  "          \">掉线</button></td>\"\n" +
  "        );\n" +
  "      }";
const LIVE2_OFF_CELL_NEW =
  "      if (link.kind === \"off\") {\n" +
  "        var reason = row && row.offlineReason ? String(row.offlineReason) : \"\";\n" +
  "        if (typeof liveScope !== \"undefined\" && liveScope === \"live2\" && row && row.loginExpired === true) {\n" +
  "          return (\n" +
  "            '<td class=\"xm-hm-num is-fee-hot\"><span class=\"xm-hm-login-cell\"><button type=\"button\" class=\"xm-hm-login-link\" title=\"' +\n" +
  "            escapeHtml(reason || \"登录已失效，请重新登录\") +\n" +
  "            '\">掉线</button><button type=\"button\" class=\"xm-hm-login-link is-relogin\" data-live-login=\"' +\n" +
  "            escapeHtml(shop) +\n" +
  "            '\" title=\"账号和密码会填好，登录由你来点\">重新登录</button></span></td>'\n" +
  "          );\n" +
  "        }\n" +
  "        return (\n" +
  "          '<td class=\"xm-hm-num is-fee-hot\"><button type=\"button\" class=\"xm-hm-login-link\" data-live-login=\"' +\n" +
  "          escapeHtml(shop) +\n" +
  "          '\"' +\n" +
  "          (reason ? ' title=\"' + escapeHtml(reason) + '\"' : \"\") +\n" +
  "          \">掉线</button></td>\"\n" +
  "        );\n" +
  "      }";
const LIVE2_NEED_FN =
  "  function live2NeedHtml(allShops, state) {\n" +
  "    var count = 0;\n" +
  "    if (state && state.live2Pack && state.live2Pack.loginExpiredShops != null) {\n" +
  "      count = Number(state.live2Pack.loginExpiredShops) || 0;\n" +
  "    } else {\n" +
  "      (allShops || []).forEach(function (row) {\n" +
  "        if (row && row.loginExpired) {\n" +
  "          count += 1;\n" +
  "        }\n" +
  "      });\n" +
  "    }\n" +
  "    if (!count) {\n" +
  "      return \"\";\n" +
  "    }\n" +
  "    return '<span class=\"xm-hm-live-need\">' + count + \" 家需要重新登录</span>\";\n" +
  "  }\n";
const LIVE2_FILTER_AT_OLD =
  "'<span class=\"xm-hm-live-at\">更新时间 ' + escapeHtml(updatedAt || \"—\") + \"</span>\" +\n" +
  "      '<button type=\"button\" class=\"xm-hm-live-heads\" data-live-heads>表头设置</button>' +";
const LIVE2_FILTER_AT_NEW =
  "'<span class=\"xm-hm-live-at\">更新时间 ' + escapeHtml(updatedAt || \"—\") + \"</span>\" +\n" +
  "      live2NeedHtml(allShops, state) +\n" +
  "      '<button type=\"button\" class=\"xm-hm-live-heads\" data-live-heads>表头设置</button>' +";
const LIVE2_LOGIN_CSS_OLD =
  "\".xm-hm-login-link{border:0;background:transparent;padding:0;color:#e23b3b;font:inherit;font-weight:700;cursor:pointer;text-decoration:underline}\" +\n" +
  "      \".xm-hm-login-link.is-wait{color:#2f6fed}\" +";
const LIVE2_LOGIN_CSS_NEW =
  "\".xm-hm-login-link{border:0;background:transparent;padding:0;color:#e23b3b;font:inherit;font-weight:700;cursor:pointer;text-decoration:underline}\" +\n" +
  "      \".xm-hm-login-cell{display:inline-flex;align-items:center;gap:8px;justify-content:flex-end}\" +\n" +
  "      \".xm-hm-login-link.is-wait,.xm-hm-login-link.is-relogin{color:#2f6fed}\" +\n" +
  "      \".xm-hm-live-need{color:#e23b3b;font-size:13px;font-weight:600;white-space:nowrap}\" +";

export function patchLive2OfflineRelogin(text) {
  let source = String(text || "");
  if (source.includes(LIVE2_LINK_OLD)) {
    source = source.replace(LIVE2_LINK_OLD, LIVE2_LINK_NEW);
  }
  if (source.includes(LIVE2_OFF_CELL_OLD)) {
    source = source.replace(LIVE2_OFF_CELL_OLD, LIVE2_OFF_CELL_NEW);
  }
  if (!source.includes("function live2NeedHtml") && source.includes("function live2FilterHtml")) {
    source = source.replace("  function live2FilterHtml(allShops, state) {", LIVE2_NEED_FN + "  function live2FilterHtml(allShops, state) {");
  }
  if (source.includes(LIVE2_FILTER_AT_OLD)) {
    source = source.replace(LIVE2_FILTER_AT_OLD, LIVE2_FILTER_AT_NEW);
  }
  if (source.includes(LIVE2_LOGIN_CSS_OLD)) {
    source = source.replace(LIVE2_LOGIN_CSS_OLD, LIVE2_LOGIN_CSS_NEW);
  }
  return source;
}

const DESK_CODE_MARK = "请输入短信验证码，回车后自动登录";
const DESK_CODE_PAIRS = [
  [
    "\".xm-hm-desk-row button{height:32px;padding:0 12px;border:0;border-radius:8px;background:#2f6fed;color:#fff;cursor:pointer}\" +",
    "\".xm-hm-desk-row button{height:32px;padding:0 12px;border:0;border-radius:8px;background:#2f6fed;color:#fff;cursor:pointer}\" +\n      \".xm-hm-desk-row.is-code input{height:40px;border-color:#2f6fed;font-size:18px;letter-spacing:6px}\" +"
  ],
  [
    "    } else if (status === \"screen\" || status === \"verify\") {\n      shot =\n        '<img id=\"xm-hm-desk-shot\" alt=\"服务器登录画面\" draggable=\"false\" src=\"/api/home/live-login/screen?store=' +\n        encodeURIComponent(desk.store || \"\") +\n        \"&t=\" +\n        Date.now() +\n        '\" />';\n      tools =\n        '<div class=\"xm-hm-desk-row\"><input id=\"xm-hm-desk-text\" placeholder=\"验证码\" /><button type=\"button\" data-desk-type>输入</button><button type=\"button\" data-desk-cancel>取消</button></div>';\n    }",
    "    } else if (status === \"screen\" || status === \"verify\" || status === \"code\") {\n      shot =\n        '<img id=\"xm-hm-desk-shot\" alt=\"服务器登录画面\" draggable=\"false\" src=\"/api/home/live-login/screen?store=' +\n        encodeURIComponent(desk.store || \"\") +\n        \"&t=\" +\n        Date.now() +\n        '\" />';\n      var waitingCode = status === \"code\" || desk.needCode;\n      tools =\n        '<div class=\"xm-hm-desk-row' +\n        (waitingCode ? \" is-code\" : \"\") +\n        '\"><input id=\"xm-hm-desk-text\" placeholder=\"' +\n        (waitingCode ? \"请输入短信验证码，回车后自动登录\" : \"验证码\") +\n        '\" autocomplete=\"one-time-code\" inputmode=\"numeric\" /><button type=\"button\" data-desk-type>' +\n        (waitingCode ? \"登录\" : \"输入\") +\n        '</button><button type=\"button\" data-desk-cancel>取消</button></div>';\n    }"
  ],
  [
    "        if (state.desk.status === \"verify\" || state.desk.status === \"login\") {\n          state.desk.status = \"screen\";\n        }\n        if (!dead) {\n          paint(root, state);\n        }\n        if (state.desk && state.desk.open && state.desk.status === \"screen\") {\n          pollDesk();\n        }",
    "        if (state.desk.status === \"code\" || state.desk.needCode) {\n          state.desk.status = \"code\";\n          state.desk.needCode = true;\n        } else if (state.desk.status === \"verify\" || state.desk.status === \"login\") {\n          state.desk.status = \"screen\";\n        }\n        if (!dead) {\n          paint(root, state);\n        }\n        if (state.desk && state.desk.open && (state.desk.status === \"screen\" || state.desk.status === \"code\")) {\n          pollDesk();\n          focusDeskCode();\n        }"
  ],
  [
    "        if (next.status === \"verify\" || next.status === \"login\" || next.status === \"missing\" || !next.status) {\n          next.status = \"screen\";\n        }",
    "        if (next.status === \"code\" || next.needCode) {\n          next.status = \"code\";\n          next.needCode = true;\n        } else if (next.status === \"verify\" || next.status === \"login\" || next.status === \"missing\" || !next.status) {\n          next.status = \"screen\";\n        }"
  ],
  [
    "            next.status = \"screen\";\n            state.desk = next;\n            if (!touchDeskShot(next.store, next.message)) {\n              paint(root, state);\n            }",
    "            if (next.status === \"code\" || next.needCode) {\n              next.status = \"code\";\n              next.needCode = true;\n            } else {\n              next.status = \"screen\";\n            }\n            state.desk = next;\n            if (!touchDeskShot(next.store, next.message)) {\n              paint(root, state);\n            }\n            if (next.status === \"code\") {\n              focusDeskCode();\n            }"
  ],
  [
    "        if (event.target.closest(\"[data-desk-type]\")) {\n          var box = root.querySelector(\"#xm-hm-desk-text\");\n          api(\"/api/home/live-login/input\", {\n            store: state.desk && state.desk.store,\n            text: box ? box.value : \"\"\n          }).then(function (st) {\n            if (box) {\n              box.value = \"\";\n            }\n            applyDesk(st || { status: \"screen\" });\n          });\n          return;\n        }",
    "        if (event.target.closest(\"[data-desk-type]\")) {\n          sendDeskCode();\n          return;\n        }"
  ],
  [
    "      function onFeeKey(event) {\n        var el = event.target;\n        if (!el || !el.getAttribute || (el.getAttribute(\"data-fee-lo\") == null && el.getAttribute(\"data-fee-hi\") == null)) {\n          return;\n        }",
    "      function onFeeKey(event) {\n        if (event.target && event.target.id === \"xm-hm-desk-text\" && event.key === \"Enter\") {\n          event.preventDefault();\n          sendDeskCode();\n          return;\n        }\n        var el = event.target;\n        if (!el || !el.getAttribute || (el.getAttribute(\"data-fee-lo\") == null && el.getAttribute(\"data-fee-hi\") == null)) {\n          return;\n        }"
  ]
];

export function patchDeskCodeLogin(text) {
  let source = String(text || "");
  if (source.includes(DESK_CODE_MARK)) {
    return source;
  }
  if (!source.includes("function applyDesk(st)")) {
    return source;
  }
  if (!source.includes("function focusDeskCode()")) {
    source = source.replace(
      "      function applyDesk(st) {",
      "      function focusDeskCode() {\n        if (!state.desk || (state.desk.status !== \"code\" && !state.desk.needCode)) {\n          return;\n        }\n        var box = root.querySelector(\"#xm-hm-desk-text\");\n        if (!box) {\n          return;\n        }\n        box.placeholder = \"请输入短信验证码，回车后自动登录\";\n        if (box.parentElement) {\n          box.parentElement.classList.add(\"is-code\");\n        }\n        window.setTimeout(function () {\n          if (box.isConnected) {\n            box.focus();\n          }\n        }, 0);\n      }\n      function sendDeskCode() {\n        var box = root.querySelector(\"#xm-hm-desk-text\");\n        var text = box ? String(box.value || \"\").trim() : \"\";\n        if (!text || !state.desk) {\n          return;\n        }\n        api(\"/api/home/live-login/input\", {\n          store: state.desk.store,\n          text: text\n        }).then(function (st) {\n          if (box) {\n            box.value = \"\";\n          }\n          applyDesk(st || { status: \"code\", needCode: true });\n        });\n      }\n      function applyDesk(st) {"
    );
  }
  DESK_CODE_PAIRS.forEach(function (pair) {
    if (source.includes(pair[0])) {
      source = source.replace(pair[0], pair[1]);
    }
  });
  source = source.replaceAll(
    "state.desk.status === \"screen\" || state.desk.status === \"verify\"",
    "state.desk.status === \"screen\" || state.desk.status === \"verify\" || state.desk.status === \"code\""
  );
  source = source.replaceAll(
    "row.status === \"screen\" || row.status === \"verify\"",
    "row.status === \"screen\" || row.status === \"verify\" || row.status === \"code\""
  );
  source = source.replaceAll(
    "st.status === \"screen\" || st.status === \"verify\"",
    "st.status === \"screen\" || st.status === \"verify\" || st.status === \"code\""
  );
  return source;
}

function homeClientSource() {
  return paintWeekInk(patchHomeClientSource(fs.readFileSync(homeJsPath, "utf8")));
}

export function homeRouter(deps = {}) {
  const router = Router();
  const liveBoard = deps.getLive2Board || getLive2Board;
  const liveStart = deps.startLive2Round || startLive2Round;
  const erpKpis = deps.getHomeErpKpis || getHomeArchivedKpis;
  if (!deps.getHomeErpKpis) startHomeKpiArchive();

  router.get("/client.js", (_req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.type("application/javascript");
    res.send(homeClientSource());
  });

  router.get("/erp-kpis", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const data = await erpKpis(req.query || {}, { user: req.user });
      if (!data.ok) {
        return res.status(503).json(data);
      }
      return res.json(data);
    } catch (err) {
      const status = Number(err.statusCode) || 502;
      return res.status(status).json({
        ok: false,
        error: status === 401 ? "请先登录" : status === 400 ? err.message : "星脉 ERP 归档或店铺责权暂时无法读取，请重试"
      });
    }
  });

  router.get("/live2", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      return res.json(await liveBoard(req.headers.cookie || ""));
    } catch (err) {
      return res.status(Number(err.statusCode) || 502).json({
        ok: false,
        source: "live2",
        records: [],
        error: err.message || "实时（新版）还没有读到数据"
      });
    }
  });

  router.post("/live2", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const store = req.body && req.body.store;
      return res.json(await liveStart(req.headers.cookie || "", store));
    } catch (err) {
      return res.status(Number(err.statusCode) || 502).json({
        ok: false,
        source: "live2",
        records: [],
        error: err.message || "实时（新版）采集没有开始"
      });
    }
  });

  router.get("/fee-goals", (_req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      res.json({ ok: true, goals: readFeeGoals() });
    } catch (err) {
      res.status(503).json({ ok: false, error: err.message });
    }
  });

  router.post("/fee-goals", (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const body = req.body || {};
      const goals = saveFeeGoal(body.shop, body.lo, body.hi, { onlyIfMissing: body.onlyIfMissing === true });
      res.json({ ok: true, goals });
    } catch (err) {
      res.status(Number(err.statusCode) || 400).json({ ok: false, error: err.message || "费比设置没有保存" });
    }
  });

  router.get("/local-paid", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      return res.json(await getHomeLocalPaid(req));
    } catch (err) {
      res.status(502).json({
        ok: false,
        source: "jingmai-local",
        records: [],
        error: err.message || "京麦实时采集失败"
      });
    }
  });

  /** Ops evidence: session counts / owner / needsQr — never returns cookie jars. */
  router.get("/jingmai/status", async (_req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      return res.json(await jingmaiCollectStatus());
    } catch (err) {
      res.status(502).json({ ok: false, error: err.message || "无法读取京麦采集状态" });
    }
  });

  router.post("/live-login", async (req, res) => {
    try {
      res.json(await beginReloginAll(req.headers.cookie || ""));
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message || "无法登录京麦" });
    }
  });

  router.post("/live-login/one", async (req, res) => {
    try {
      res.json(await beginRelogin(req.body && req.body.store, req.headers.cookie || "", {
        manual: Boolean(req.body && req.body.manual)
      }));
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message || "无法登录京麦" });
    }
  });

  router.get("/live-login/state", async (req, res) => {
    try {
      res.json(await reloginState(req.query.store));
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message || "无法登录京麦" });
    }
  });

  router.get("/live-login/screen", async (req, res) => {
    try {
      const image = await reloginScreen(req.query.store);
      if (!image || !image.length) {
        res.status(404).json({ error: "登录画面没有打开" });
        return;
      }
      res.set("cache-control", "no-store");
      res.type("jpeg").send(image);
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message || "无法登录京麦" });
    }
  });

  router.post("/live-login/input", async (req, res) => {
    try {
      res.json(await reloginInput(req.body || {}));
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message || "无法登录京麦" });
    }
  });

  router.post("/live-login/cancel", async (_req, res) => {
    try {
      res.json(await cancelRelogin());
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message || "无法登录京麦" });
    }
  });

  router.post("/local-paid", (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      return res.json(postHomeLocalPaid(req.body || {}));
    } catch (err) {
      return res.status(500).json({
        ok: false,
        source: "jingmai-local",
        records: [],
        error: err.message || "实时留底失败"
      });
    }
  });

  router.get("/erp-paid", async (_req, res) => {
    try {
      const data = await getHomeErpPaid();
      if (!data.ok) {
        return res.status(503).json(data);
      }
      return res.json(data);
    } catch (err) {
      return res.status(Number(err.statusCode) || 502).json({
        ok: false,
        error: err.message || "星脉 ERP 实时付费调用失败"
      });
    }
  });

  router.get("/summary", (_req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.json({ ok: true, module: "home", stamp: HOME_JS_STAMP });
  });

  async function currentWeekPack(req) {
    const today = shanghaiYmd();
    let shops;
    try {
      const host = String(req.get("x-forwarded-host") || req.get("host") || "")
        .split(",")[0]
        .trim();
      const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "http")
        .split(",")[0]
        .trim();
      const origin = host ? `${proto}://${host}` : "";
      shops = await loadWeekOrgShops(req.headers.cookie || "", fetch, origin);
    } catch (err) {
      if (Number(err && err.statusCode) === 401) {
        throw err;
      }
      return attachWeekTotals(buildWeekPack([], today, {
        cells: new Map(), error: "组织中心店铺暂时无法读取，当前显示已保存的表格"
      }));
    }
    const archive = await readWeekArchive(shops, buildWeekColumns(today), {
      readSheets: deps.listWeekSheets, readHeads: deps.listWeekSheetHeads
    }).catch(() => ({
      cells: new Map(), error: "BI 店铺日报暂时无法读取，当前显示已保存的表格"
    }));
    return attachWeekTotals(buildWeekPack(shops, today, archive));
  }
  router.get("/week-report", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const pack = await currentWeekPack(req);
      return res.json({ ...pack, revision: reportRevision(pack) });
    } catch (err) {
      if (Number(err && err.statusCode) === 401) {
        return res.status(401).json({ ok: false, error: err.message || "请先登录" });
      }
      return res.status(502).json({ ok: false, error: err.message || "近七天业绩汇总读取失败" });
    }
  });
  registerWeekManagement(router, { getPack: currentWeekPack });

  router.post("/week-report", (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (Object.prototype.hasOwnProperty.call(req.body || {}, "webhook")) return res.status(403).json({ ok: false, error: "请由管理员通过钉钉配置入口保存机器人" });
    try {
      const saved = saveWeekCells(req.body || {});
      return res.json({ ok: true, updatedAt: saved.updatedAt, dingReady: Boolean(saved.webhook || dingWebhook()) });
    } catch {
      return res.status(500).json({ ok: false, error: "业绩表保存失败，请检查存储后重试" });
    }
  });

  router.get("/week-shot/:id.png", (req, res) => {
    const buf = getWeekShot(req.params.id) || publicHistoryImage(req.params.id);
    if (!buf) {
      return res.status(404).type("text").send("gone");
    }
    res.setHeader("Cache-Control", "public, max-age=600");
    res.type("png").send(buf);
  });

  router.get("/week-ding", (_req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    const saved = readWeekStore();
    res.json({ ok: true, dingReady: Boolean(saved.webhook || dingWebhook()) });
  });

  return router;
}

// Gate smoke imports set MENKAI_SMOKE_LIVE and must not start the real collector.
if (!process.env.MENGKAI_SMOKE_LIVE) {
  startLive2Collector();
}
