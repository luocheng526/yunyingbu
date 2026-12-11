/* xm-module-home 0.1.1315-smslogin */
(function () {
  var HOME_JS_STAMP = "home-erp-archive";
  var VIEWS = [
    { key: "company", label: "数据总揽" },
    { key: "overview", label: "团队概括" },
    { key: "week", label: "近七天业绩汇总" },
    { key: "live2", label: "实时" }
  ];
  var OVERVIEW_PANES = [
    { key: "team", label: "经理团队", tone: "teal", hint: "经营团队" },
    { key: "chief", label: "主管/储备", tone: "green", hint: "主管储备" },
    { key: "board", label: "排行榜", tone: "blue", hint: "业绩利润" }
  ];
  var RANGES = [
    { key: "yesterday", label: "昨天" },
    { key: "month", label: "本月" },
    { key: "lastMonth", label: "上月" },
    { key: "year", label: "今年" }
  ];
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }
  function ymdFmt(tz, date) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  }
  function shanghaiYmd(daysAgo) {
    var today = ymdFmt("Asia/Shanghai", new Date());
    var shift = Number(daysAgo) || 0;
    if (!shift) {
      return today;
    }
    var parts = today.split("-").map(Number);
    return ymdFmt("UTC", new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] - shift)));
  }
  function rangeDates(range) {
    if (range === "month") {
      var today = shanghaiYmd(0);
      return { from: today.slice(0, 8) + "01", to: today };
    }
    if (range === "lastMonth") {
      var first = shanghaiYmd(0).slice(0, 8) + "01";
      var parts = first.split("-").map(Number);
      var prev = new Date(Date.UTC(parts[0], parts[1] - 2, 1));
      var last = new Date(Date.UTC(parts[0], parts[1] - 1, 0));
      return { from: ymdFmt("UTC", prev), to: ymdFmt("UTC", last) };
    }
    if (range === "year") {
      return { from: shanghaiYmd(0).slice(0, 4) + "-01-01", to: shanghaiYmd(0) };
    }
    var y = shanghaiYmd(1);
    return { from: y, to: y };
  }
  function parseYmd(ymd) {
    var p = String(ymd || "").split("-");
    return new Date(Date.UTC(Number(p[0]) || 1970, (Number(p[1]) || 1) - 1, Number(p[2]) || 1));
  }
  function ymdFromUtc(date) {
    return ymdFmt("UTC", date);
  }
  function diffYmd(from, to) {
    return Math.round((parseYmd(to) - parseYmd(from)) / 86400000);
  }
  function withinDays(from, to, maxInclusive) {
    return Math.abs(diffYmd(from, to)) + 1 <= (maxInclusive || 30);
  }
  function formatDashDate(ymd) {
    var p = String(ymd || "").split("-");
    if (p.length < 3 || !p[0]) {
      return "—";
    }
    return ("0000" + Number(p[0])).slice(-4) + "-" + ("0" + Number(p[1])).slice(-2) + "-" + ("0" + Number(p[2])).slice(-2);
  }
  function shiftMonth(ym, delta) {
    var p = String(ym || "").split("-");
    var d = new Date(Date.UTC(Number(p[0]) || 1970, (Number(p[1]) || 1) - 1 + (Number(delta) || 0), 1));
    return ymdFromUtc(d).slice(0, 7);
  }
  function monthTitle(ym) {
    var p = String(ym || "").split("-");
    return Number(p[0]) + "年 " + Number(p[1]) + "月";
  }
  function monthLastDay(ym) {
    var first = parseYmd(ym + "-01");
    return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  }
  function calDayClass(ymd, opts, other) {
    var start = opts.start;
    var end = opts.end || opts.hover;
    if (start && end && start > end) {
      var swap = start;
      start = end;
      end = swap;
    }
    var cls = [];
    if (other) {
      cls.push("is-other");
    }
    if (ymd > opts.today || (opts.pick && !withinDays(opts.pick, ymd, 30))) {
      cls.push("is-off");
    }
    if (ymd === opts.today) {
      cls.push("is-today");
    }
    if (start && end && ymd >= start && ymd <= end) {
      cls.push("is-in");
    }
    if (ymd === start) {
      cls.push("is-start");
    }
    if (ymd === end) {
      cls.push("is-end");
    }
    return cls;
  }
  function tipAttr(text) {
    return escapeHtml(text || "指标").replaceAll("\n", "&#10;");
  }
  var cardTipEl = null;
  var lineTipEl = null;
  var cardTipAnchor = null;
  function cardTipText(el) {
    return String((el && el.getAttribute("data-tip")) || "").replace(/&#10;/g, "\n");
  }
  function cardTipNode() {
    if (cardTipEl && document.body.contains(cardTipEl)) {
      return cardTipEl;
    }
    cardTipEl = document.createElement("div");
    cardTipEl.id = "xm-hm-tip";
    cardTipEl.className = "xm-hm-tip";
    document.body.appendChild(cardTipEl);
    return cardTipEl;
  }
  function hideCardTip() {
    cardTipAnchor = null;
    if (cardTipEl) {
      cardTipEl.classList.remove("is-on");
      cardTipEl.textContent = "";
    }
  }
  function placeCardTip(anchor) {
    var tip = cardTipNode();
    var box = anchor.getBoundingClientRect();
    tip.classList.add("is-on");
    var tw = tip.offsetWidth || 280;
    var th = tip.offsetHeight || 80;
    var left = Math.max(8, Math.min(box.right - tw, window.innerWidth - tw - 8));
    var top = box.bottom + 8;
    if (top + th > window.innerHeight - 8 && box.top - th - 8 >= 8) top = box.top - th - 8;
    if (top < 8) top = 8;
    tip.style.left = Math.round(left) + "px";
    tip.style.top = Math.round(top) + "px";
  }
  function showCardTip(anchor) {
    var text = cardTipText(anchor);
    if (!text) {
      return;
    }
    cardTipAnchor = anchor;
    cardTipNode().textContent = text;
    placeCardTip(anchor);
  }
  function helpFromEvent(event) {
    return event.target && event.target.closest ? event.target.closest(".xm-hm-help") : null;
  }
  function lineTipNode() {
    if (lineTipEl && document.body.contains(lineTipEl)) {
      return lineTipEl;
    }
    lineTipEl = document.createElement("div");
    lineTipEl.id = "xm-hm-line-tip";
    lineTipEl.className = "xm-hm-line-tip";
    document.body.appendChild(lineTipEl);
    return lineTipEl;
  }
  function hideLineTip(root) {
    if (lineTipEl) {
      lineTipEl.classList.remove("is-on", "is-dashboard");
      lineTipEl.innerHTML = "";
    }
    var guides = root && root.querySelectorAll ? root.querySelectorAll(".xm-hm-line-guide, .xm-hm-bar-guide") : [];
    Array.prototype.forEach.call(guides, function (guide) {
      guide.setAttribute("visibility", "hidden");
    });
  }
  function tipNum(value, unit) {
    return unit === "rate" ? fmtRate(value) : fmtMoney(value);
  }
  function lineTipHtml(hour, yestHour, yestCum, todayHour, todayOk, todayCum, label, part, unit) {
    return (
      "<b>" +
      escapeHtml(label != null && label !== "" ? label : String(hour + 1)) +
      "</b>" +
      '<div class="xm-hm-line-row"><span><i class="is-yest"></i>昨天</span><em>' +
      escapeHtml(tipNum(yestCum, unit)) +
      "</em></div>" +
      '<div class="xm-hm-line-sub"><span>' +
      escapeHtml(part || "本小时") +
      "</span><span>" +
      escapeHtml(tipNum(yestHour, unit)) +
      "</span></div>" +
      '<div class="xm-hm-line-row"><span><i class="is-today"></i>实时</span><em>' +
      (todayOk ? escapeHtml(tipNum(todayCum, unit)) : "—") +
      "</em></div>" +
      '<div class="xm-hm-line-sub"><span>' +
      escapeHtml(part || "本小时") +
      "</span><span>" +
      (todayOk ? escapeHtml(tipNum(todayHour, unit)) : "—") +
      "</span></div>"
    );
  }
  function hourlyRange(hour) {
    var h = String(hour).padStart(2, "0");
    return h + ":00–" + h + ":59";
  }
  function hourlyCompareTipHtml(hour, yesterday, today, options) {
    options = options || {};
    var coverageNote = options.coverage ? "今天已采集 " + (options.coverage.today[hour] || 0) + "/" + options.coverage.total +
      " 家；昨天已采集 " + (options.coverage.yesterday[hour] || 0) + "/" + options.coverage.total + " 家。缺失店铺不计入，不代表零成交。" : "";
    function value(n, estimated) {
      n = asNum(n);
      if (n == null) return "—";
      return (estimated ? "≈ " : "") + (options.unit === "rate" ? (n * 100).toFixed(2) + "%" : salesTrendMoney(n));
    }
    return '<b>' + hourlyRange(hour) + '</b><div class="xm-hm-line-caption">' + escapeHtml(options.label || "累计成交金额") + '</div>' +
      '<div class="xm-hm-line-row"><span><i class="is-yest"></i>昨天</span><em>' + value(yesterday, options.estimated) + '</em></div>' +
      '<div class="xm-hm-line-row"><span><i class="is-today"></i>今天</span><em>' + value(today, false) + '</em></div>' +
      (coverageNote || options.note ? '<div class="xm-hm-line-caption xm-hm-hour-note">' + escapeHtml(coverageNote || options.note) + '</div>' : '');
  }
  function calMonthHtml(ym, opts, side) {
    var first = parseYmd(ym + "-01");
    var pad = (first.getUTCDay() + 6) % 7;
    var last = monthLastDay(ym);
    var prevYm = shiftMonth(ym, -1);
    var nextYm = shiftMonth(ym, 1);
    var prevLast = monthLastDay(prevYm);
    var cells = [];
    var i;
    for (i = 0; i < pad; i++) {
      cells.push({ ymd: prevYm + "-" + ("0" + (prevLast - pad + 1 + i)).slice(-2), num: prevLast - pad + 1 + i, other: true });
    }
    for (i = 1; i <= last; i++) {
      cells.push({ ymd: ym + "-" + ("0" + i).slice(-2), num: i, other: false });
    }
    i = 1;
    while (cells.length < 42) {
      cells.push({ ymd: nextYm + "-" + ("0" + i).slice(-2), num: i, other: true });
      i += 1;
    }
    var navLeft =
      side === "left"
        ? '<button type="button" data-cal-nav="-12">《</button><button type="button" data-cal-nav="-1">&lt;</button>'
        : "";
    var navRight =
      side === "right"
        ? '<button type="button" data-cal-nav="1">&gt;</button><button type="button" data-cal-nav="12">》</button>'
        : "";
    var html =
      '<div class="xm-hm-cal-month"><div class="xm-hm-cal-caption"><div class="xm-hm-cal-nav">' +
      navLeft +
      "</div><strong>" +
      monthTitle(ym) +
      '</strong><div class="xm-hm-cal-nav is-end">' +
      navRight +
      '</div></div><div class="xm-hm-cal-week"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div><div class="xm-hm-cal-grid">';
    cells.forEach(function (cell) {
      var cls = calDayClass(cell.ymd, opts, cell.other);
      var disabled = cls.indexOf("is-off") !== -1;
      html +=
        '<button type="button" data-ymd="' +
        cell.ymd +
        '"' +
        (disabled ? " disabled" : "") +
        (cls.length ? ' class="' + cls.join(" ") + '"' : "") +
        ">" +
        cell.num +
        "</button>";
    });
    return html + "</div></div>";
  }
  function calPanelHtml(cursor, opts) {
    return (
      '<div class="xm-hm-cal-months">' +
      calMonthHtml(cursor, opts, "left") +
      calMonthHtml(shiftMonth(cursor, 1), opts, "right") +
      '</div><p class="xm-hm-cal-hint">先点开始日期，再点结束日期，最多连续30天</p>'
    );
  }
  function readUser() {
    if (window.__xmBootUser && (window.__xmBootUser.displayName || window.__xmBootUser.username)) {
      return window.__xmBootUser;
    }
    try {
      var cached = sessionStorage.getItem("xm-me");
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (_err) {}
    return null;
  }
  var viewKey = "company";
  var cardSetOpen = false;
  var headSetOpen = false;
  var teamsRefreshing = false;
  var liveRefreshing = false;
  var live2Poll = 0;
  var shopSalesTipEl = null;
  var shopSalesTipAnchor = null;
  var shopSalesTipTimer = 0;
  var shopSalesTipTrend = null;
  var deskTimer = 0;
  function viewStore(kind) {
    return viewKey === "team" || viewKey === "chief"
      ? "xm-home-" + viewKey + "-" + kind
      : kind === "hide"
        ? "xm-home-hidden-cards"
        : "xm-home-card-order";
  }
  function hiddenCards() {
    try {
      var raw = localStorage.getItem(viewStore("hide"));
      return raw ? JSON.parse(raw) : [];
    } catch (_err) {
      return [];
    }
  }
  function teamHidden(hide) {
    var out = (hide || []).slice();
    try {
      if (localStorage.getItem(viewStore("hide")) == null && out.indexOf("netQty") === -1) {
        out.push("netQty");
      }
    } catch (_err) {}
    return out;
  }
  function saveHidden(list) {
    try {
      localStorage.setItem(viewStore("hide"), JSON.stringify(list));
    } catch (_err) {}
  }
  function goneTeams() {
    try {
      return viewKey === "team" || viewKey === "chief" ? JSON.parse(localStorage.getItem(viewStore("gone")) || "[]") || [] : [];
    } catch (_err) {
      return [];
    }
  }
  function saveGone(list) {
    try {
      if (viewKey === "team" || viewKey === "chief") localStorage.setItem(viewStore("gone"), JSON.stringify(list || []));
    } catch (_err) {}
  }
  function defaultCardKeys() {
    return COMPANY_CARD_DEFS.map(function (def) {
      return def.key;
    });
  }
  function cardOrder() {
    var defs = defaultCardKeys();
    var saved = [];
    try {
      saved = JSON.parse(localStorage.getItem(viewStore("order")) || "[]");
    } catch (_err) {
      saved = [];
    }
    if (Object.prototype.toString.call(saved) !== "[object Array]") {
      saved = [];
    }
    var seen = {};
    var out = [];
    saved.forEach(function (key) {
      if (defs.indexOf(key) !== -1 && !seen[key]) {
        seen[key] = true;
        out.push(key);
      }
    });
    defs.forEach(function (key) {
      if (!seen[key]) {
        out.push(key);
      }
    });
    return out;
  }
  function saveCardOrder(keys) {
    try {
      localStorage.setItem(viewStore("order"), JSON.stringify(cardOrderFrom(keys)));
    } catch (_err) {}
  }
  function cardOrderFrom(keys) {
    var defs = defaultCardKeys();
    var seen = {};
    var out = [];
    (keys || []).forEach(function (key) {
      if (defs.indexOf(key) !== -1 && !seen[key]) {
        seen[key] = true;
        out.push(key);
      }
    });
    defs.forEach(function (key) {
      if (!seen[key]) {
        out.push(key);
      }
    });
    return out;
  }
  function applyCardMove(fromKey, toKey, visibleOnly) {
    var full = cardOrder();
    var hide = hiddenCards();
    var seq = visibleOnly
      ? full.filter(function (key) {
          return hide.indexOf(key) === -1;
        })
      : full.slice();
    var from = seq.indexOf(fromKey);
    var to = seq.indexOf(toKey);
    if (from < 0 || to < 0 || from === to) {
      return full;
    }
    seq.splice(from, 1);
    seq.splice(to, 0, fromKey);
    if (!visibleOnly) {
      return seq;
    }
    var i = 0;
    return full.map(function (key) {
      if (hide.indexOf(key) !== -1) {
        return key;
      }
      return seq[i++];
    });
  }
  function arrangeCards(cards) {
    var map = {};
    (cards || []).forEach(function (card) {
      if (card) {
        map[card.key] = card;
      }
    });
    return cardOrder()
      .map(function (key) {
        return map[key];
      })
      .filter(Boolean);
  }
  function companySetCards(cards) {
    return arrangeCards(cards || blankCompanyCards());
  }
  function companyHideKeys(cards) {
    return arrangeCards(cards || blankCompanyCards()).map(function (card) {
      return card.key;
    });
  }
  function colOrderKey(simple) {
    return simple ? "xm-home-chief-cols" : "xm-home-mgr-cols";
  }
  function orderTeams(teams, simple) {
    var list = teams || [];
    var saved = [];
    try {
      saved = JSON.parse(localStorage.getItem(colOrderKey(simple)) || "[]");
    } catch (_err) {
      saved = [];
    }
    var by = {};
    list.forEach(function (team) {
      if (team && team.name) {
        by[team.name] = team;
      }
    });
    var out = [];
    saved.forEach(function (name) {
      if (by[name]) {
        out.push(by[name]);
        delete by[name];
      }
    });
    list.forEach(function (team) {
      if (team && by[team.name]) {
        out.push(team);
      }
    });
    return out;
  }
  function saveTeamCols(fromName, toName, simple) {
    var names = Array.prototype.map.call(document.querySelectorAll(".xm-hm-team[data-name]"), function (el) {
      return el.getAttribute("data-name");
    });
    var from = names.indexOf(fromName);
    var to = names.indexOf(toName);
    if (from < 0 || to < 0 || from === to) {
      return;
    }
    names.splice(from, 1);
    names.splice(to, 0, fromName);
    try {
      localStorage.setItem(colOrderKey(simple), JSON.stringify(names));
    } catch (_err) {}
  }
  function trendHtml(trend) {
    if (trend == null || trend === "") {
      return '<div class="xm-hm-trend"></div>';
    }
    var n = Number(trend);
    var up = n >= 0;
    return (
      '<div class="xm-hm-trend ' +
      (up ? "is-up" : "is-down") +
      '">环比 ' +
      (up ? "↗" : "↘") +
      " " +
      Math.round(Math.abs(n)) +
      "%</div>"
    );
  }
  function rankMark(index) {
    return index < 3
      ? '<b class="xm-hm-cup ' + ["gold", "silver", "bronze"][index] + '">' + (index + 1) + "</b>"
      : "<span>" + (index + 1) + "</span>";
  }
  function cardHtml(card, teamKey) {
    return (
      '<article class="xm-hm-card" data-card="' +
      escapeHtml(card.key) +
      '"' +
      (teamKey ? ' data-team="' + escapeHtml(teamKey) + '"' : "") +
      '><div class="xm-hm-card-head"><span>' +
      escapeHtml(card.label) +
      '</span><button type="button" class="xm-hm-help" data-tip="' +
      tipAttr(card.tip) +
      '" aria-label="指标说明">!</button></div><div class="xm-hm-value' +
      (card.accent ? " is-accent" : "") +
      '">' +
      escapeHtml(card.value) +
      "</div>" +
      trendHtml(card.trend) +
      "</article>"
    );
  }
  function shopColLabel(def) {
    return String(def.label || "").replace(/\s*\([^)]*\)\s*/g, "").replace(/\s+/g, "");
  }
  var SHOP_CARD_KEYS = ["adRatio", "profit", "grossMargin", "refundRate", "netGoodsCost"];
  function shopCols() {
    var map = {};
    COMPANY_CARD_DEFS.forEach(function (def) {
      map[def.key] = def;
    });
    return SHOP_CARD_KEYS.map(function (key) {
      return map[key];
    }).filter(Boolean);
  }
  var shopSort = { key: "", dir: "desc" };
  var shopColW = {};
  var liveScope = "live";
  function useLiveScope(view) {
    liveScope = view === "live2" ? "live2" : "live";
    return liveScope;
  }
  function liveColBucket() {
    return liveScope === "live2" ? "live2" : "live";
  }
  function colKey(table) {
    if (table && table.closest && table.closest(".xm-hm-live")) {
      return liveColBucket();
    }
    var box = table && table.closest && table.closest("[data-team]");
    return box ? box.getAttribute("data-team") || "t" : "t";
  }
  function applyColW(table, idx, w, snap) {
    if (!table || !table.rows || !table.rows[0]) return;
    var key = colKey(table);
    var heads = table.rows[0].cells;
    var list = shopColW[key];
    var i, r, cell, cw, sum = 0;
    if (snap || !list) {
      list = [];
      for (i = 0; i < heads.length; i += 1) list[i] = heads[i].offsetWidth;
    }
    if (idx != null && w != null) list[idx] = Math.max(48, Math.round(w));
    shopColW[key] = list;
    var cols = table.querySelectorAll ? table.querySelectorAll("col") : [];
    for (i = 0; i < list.length; i += 1) {
      cw = list[i];
      if (!cw) continue;
      sum += cw;
      if (cols[i]) {
        cols[i].style.width = cols[i].style.minWidth = cols[i].style.maxWidth = cw + "px";
      }
      for (r = 0; r < table.rows.length; r += 1) {
        cell = table.rows[r].cells[i];
        if (cell) cell.style.width = cell.style.minWidth = cell.style.maxWidth = cw + "px";
      }
    }
    if (sum) table.style.width = table.style.minWidth = table.style.maxWidth = sum + "px";
  }
  function restoreShopColW(root) {
    loadLiveColW();
    Array.prototype.forEach.call(root.querySelectorAll(".xm-hm-teams .xm-hm-table, .xm-hm-live .xm-hm-table"), function (table) {
      if (shopColW[colKey(table)]) applyColW(table);
    });
  }
  function loadLiveColW() {
    var need = liveCols().length;
    var bucket = liveColBucket();
    if (shopColW[bucket] && shopColW[bucket].length && shopColW[bucket].length !== need) {
      delete shopColW[bucket];
    }
    if (shopColW[bucket] && shopColW[bucket].length) {
      return;
    }
    try {
      var list = JSON.parse(localStorage.getItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-cols" : "xm-home-live-cols") || "[]");
      if (Object.prototype.toString.call(list) === "[object Array]" && list.length === need) {
        shopColW[bucket] = list.map(function (n) {
          return Math.max(48, Math.round(Number(n) || 48));
        });
      }
    } catch (_err) {}
  }
  function saveLiveColW() {
    try {
      var bucket = liveColBucket();
      if (shopColW[bucket] && shopColW[bucket].length) {
        localStorage.setItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-cols" : "xm-home-live-cols", JSON.stringify(shopColW[bucket]));
      }
    } catch (_err) {}
  }
  function metricSortNum(text) {
    return text && text !== "—" ? asNum(String(text).replace(/%/g, "")) : null;
  }
  function sortedShops(shops, sort) {
    var list = (shops || []).slice();
    var key = sort && sort.key;
    var dir = sort && sort.dir === "asc" ? 1 : -1;
    list.sort(function (a, b) {
      var pay = (Number(b._pay) || 0) - (Number(a._pay) || 0);
      if (!key) {
        return pay;
      }
      var av = metricSortNum(a.metrics && a.metrics[key]);
      var bv = metricSortNum(b.metrics && b.metrics[key]);
      if (av == null && bv == null || av === bv) {
        return pay;
      }
      if (av == null) {
        return 1;
      }
      if (bv == null) {
        return -1;
      }
      return av > bv ? dir : -dir;
    });
    return list;
  }
  function shopColHead(def, sort) {
    var k = def.key;
    var on = sort && sort.key === k ? sort.dir : "";
    return (
      '<th class="xm-hm-num xm-hm-sort" data-shop-card="' +
      escapeHtml(k) +
      '"><span class="xm-hm-sort-h"><span>' +
      escapeHtml(shopColLabel(def)) +
      '</span><span class="xm-hm-sort-btns"><button type="button" class="xm-hm-sort-up' +
      (on === "asc" ? " is-on" : "") +
      '" data-shop-sort="' +
      escapeHtml(k) +
      '" data-dir="asc" aria-label="升序">▲</button><button type="button" class="xm-hm-sort-dn' +
      (on === "desc" ? " is-on" : "") +
      '" data-shop-sort="' +
      escapeHtml(k) +
      '" data-dir="desc" aria-label="降序">▼</button></span></span></th>'
    );
  }
  function shopMetricsFrom(row) {
    var out = {};
    companyCardsFrom(row ? withRates(row) : {}, {}).forEach(function (card) {
      out[card.key] = card.value;
    });
    return out;
  }
  function shopRowHtml(row, index, cols) {
    var metrics = row.metrics || {};
    return (
      "<tr><td>" +
      rankMark(index) +
      "</td><td>" +
      escapeHtml(row.shop) +
      "</td>" +
      (cols || [])
        .map(function (def) {
          return '<td class="xm-hm-num">' + escapeHtml(metrics[def.key] == null ? "—" : metrics[def.key]) + "</td>";
        })
        .join("") +
      "<td>" +
      escapeHtml(row.owner || "—") +
      "</td></tr>"
    );
  }
  function teamHeadHtml(team, simple) {
    return (
      '<header class="xm-hm-team-head" data-team="' +
      escapeHtml(team.key) +
      '"><div><h2>' +
      escapeHtml(team.name) +
      "团队</h2></div>" +
      (simple
        ? '<button type="button" class="xm-hm-drop" data-drop-team="' +
          escapeHtml(team.name) +
          '" title="删除此团队">×</button>'
        : "") +
      "</header>"
    );
  }
  function teamShopsHtml(team, simple) {
    if (simple) {
      return "";
    }
    var shops = sortedShops(team.shops || [], shopSort);
    var cols = shopCols();
    var sort = shopSort;
    return (
      '<div class="xm-hm-panel" data-team="' +
      escapeHtml(team.key) +
      '"><h2>责权店铺 <span>' +
      shops.length +
      " 店</span></h2>" +
      '<table class="xm-hm-table"><thead><tr><th><span>排名</span></th><th><span>店铺名称</span></th>' +
      cols
        .map(function (def) {
          return shopColHead(def, sort);
        })
        .join("") +
      "<th><span>运营</span></th></tr></thead><tbody>" +
      shops
        .map(function (row, i) {
          return shopRowHtml(row, i, cols);
        })
        .join("") +
      "</tbody></table></div>"
    );
  }
  function teamBlockHtml(team, hide, simple) {
    var cards = (team.cards || []).filter(function (card) {
      return hide.indexOf(card.key) === -1;
    });
    return (
      '<section class="xm-hm-team" data-team="' +
      escapeHtml(team.key) +
      '" data-name="' +
      escapeHtml(team.name) +
      '">' +
      teamHeadHtml(team, simple) +
      '<div class="xm-hm-team-kpis">' +
      cards
        .map(function (card) {
          return cardHtml(card, team.key);
        })
        .join("") +
      "</div>" +
      teamShopsHtml(team, simple) +
      "</section>"
    );
  }
  function teamsCompareHtml(teams, hide, simple, title) {
    var gone = goneTeams();
    var list = orderTeams(teams && teams.length ? teams : simple ? [] : blankTeams(), simple).filter(function (team) {
      return gone.indexOf(team.name) === -1;
    });
    return (
      '<div class="xm-hm-teams-bar"><b>' +
      escapeHtml(title || "星脉甄选") +
      '</b><span><button type="button" data-refresh-teams' +
      (teamsRefreshing ? " disabled" : "") +
      ">" +
      (teamsRefreshing ? "更新中…" : "更新团队") +
      '</button><button type="button" data-show-teams>恢复所有团队的卡片</button><button type="button" class="xm-hm-set">卡片设置</button></span></div><div class="xm-hm-teams-grid">' +
      list
        .map(function (team) {
          return teamBlockHtml({ key: team.key, name: team.name, cards: arrangeCards(team.cards), shops: team.shops }, hide, simple);
        })
        .join("") +
      "</div>"
    );
  }
  function homeUserName(user) {
    return String((user && (user.displayName || user.username)) || "").trim();
  }
  function isHomeBoss(user) {
    var n = homeUserName(user);
    return n === "罗成" || n === "韩梦凯" || n === "沈子晗";
  }
  function seesAllLiveShops(user) {
    return isHomeBoss(user);
  }
  function liveDutyKeys(state) {
    if (!homeUserName(state && state.user)) {
      return {};
    }
    if (seesAllLiveShops(state.user)) {
      return null;
    }
    return state && state.dutyReady ? state.dutyKeys || {} : {};
  }
  function findRosterPerson(people, user) {
    var n = homeUserName(user);
    if (!n) {
      return null;
    }
    var list = people || [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      var person = list[i];
      if (!person) {
        continue;
      }
      if (String(person.name || "").trim() === n || String(person.username || "").trim() === n) {
        return person;
      }
    }
    return null;
  }
  function shopOnUserDuty(shop, user) {
    var n = homeUserName(user);
    if (!shop || !n) {
      return false;
    }
    return (
      String(shop.manager || "").trim() === n ||
      shopSupervisorName(shop) === n ||
      shopReserveName(shop) === n ||
      String(shop.operator || "").trim() === n ||
      String(shop.assistant || "").trim() === n
    );
  }
  function userIsChief(user, people, shops) {
    if (isHomeBoss(user)) {
      return true;
    }
    var role = String((user && user.role) || "").trim();
    if (role === "主管" || role === "储备") {
      return true;
    }
    if (personIsChief(findRosterPerson(people, user))) {
      return true;
    }
    var n = homeUserName(user);
    if (!n) {
      return false;
    }
    return (shops || []).some(function (shop) {
      return shopSupervisorName(shop) === n || shopReserveName(shop) === n;
    });
  }
  function canSeeTeamView(user) {
    return isHomeBoss(user);
  }
  function canSeeChiefView(user, people, shops) {
    return userIsChief(user, people, shops);
  }
  function allowedHomeViews(user, people, shops) {
    return {
      company: true,
      overview: true,
      live: true,
      week: true,
      live2: true,
      team: canSeeTeamView(user),
      chief: canSeeChiefView(user, people, shops),
      board: true
    };
  }
  function canOpenOverviewPane(key, user, people, shops) {
    if (key === "team") {
      return canSeeTeamView(user);
    }
    if (key === "chief") {
      return canSeeChiefView(user, people, shops);
    }
    return key === "board";
  }
  function overviewIcon(key) {
    if (key === "board") {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4h10v2H7zm1 4h8l-1.2 12H9.2zM6 8h12v2H6z"/></svg>';
    }
    if (key === "chief") {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 11a3.5 3.5 0 1 0-3.5-3.5A3.5 3.5 0 0 0 8 11zm8 0a3.5 3.5 0 1 0-3.5-3.5A3.5 3.5 0 0 0 16 11zM8 13c-3.2 0-6 1.7-6 4.2V19h8.1A6.5 6.5 0 0 1 16 12.1 6.6 6.6 0 0 1 8 13zm8 0a5 5 0 1 0 5 5 5 5 0 0 0-5-5z"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm0 2c-4.4 0-8 2.1-8 4.7V21h16v-2.3C20 16.1 16.4 14 12 14z"/></svg>';
  }
  function overviewCardsHtml(state) {
    var shownTeams = state && state.teams && state.teams.length ? state.teams : blankTeams();
    var shownChiefs = filterOwnChiefs(
      state && state.chiefs && state.chiefs.length ? state.chiefs : blankRoleTeams("主管"),
      state && state.user,
      state && state.people,
      state && state.dutyShops
    );
    var teamsN = shownTeams.length;
    var chiefN = shownChiefs.length;
    var boardN = 0;
    ((state && state.ladders) || blankLadders()).forEach(function (lad) {
      (lad.columns || []).forEach(function (col) {
        boardN += (col.rows || []).length;
      });
    });
    return (
      '<div class="xm-hm-over-cards">' +
      OVERVIEW_PANES.filter(function (pane) {
        return canOpenOverviewPane(pane.key, state && state.user, state && state.people, state && state.dutyShops);
      })
        .map(function (pane) {
          var n = pane.key === "team" ? teamsN : pane.key === "chief" ? chiefN : boardN;
          return (
            '<button type="button" class="xm-hm-over-card is-' +
            pane.tone +
            '" data-over-open="' +
            pane.key +
            '"><span class="xm-hm-over-ico">' +
            overviewIcon(pane.key) +
            "</span><strong>" +
            escapeHtml(fmtInt(n)) +
            "</strong><em>" +
            escapeHtml(pane.label) +
            "</em><small>" +
            escapeHtml(pane.hint) +
            "</small></button>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  function overviewNavHtml(pane) {
    var hit = OVERVIEW_PANES.filter(function (item) {
      return item.key === pane;
    })[0];
    return (
      '<div class="xm-hm-over-nav"><button type="button" data-over-back>‹ 团队概括</button><b>' +
      escapeHtml((hit && hit.label) || "团队概括") +
      "</b></div>"
    );
  }
  function hiddenForView(key) {
    var prev = viewKey;
    viewKey = key;
    var list = key === "team" || key === "chief" ? teamHidden(hiddenCards()) : hiddenCards();
    viewKey = prev;
    return list;
  }
  function overviewBodyHtml(state) {
    var pane = (state && state.teamPane) || "";
    var parts = [];
    if (!pane) {
      parts.push(overviewCardsHtml(state));
    } else {
      parts.push(overviewNavHtml(pane));
    }
    if ((!pane || pane === "team") && canSeeTeamView(state && state.user)) {
      parts.push(
        '<div class="xm-hm-over-block" data-over="team">' +
          teamsCompareHtml(state && state.teams && state.teams.length ? state.teams : blankTeams(), hiddenForView("team"), false, "经理团队") +
          "</div>"
      );
    }
    if ((!pane || pane === "chief") && canSeeChiefView(state && state.user, state && state.people, state && state.dutyShops)) {
      parts.push(
        '<div class="xm-hm-over-block is-chief" data-over="chief">' +
          teamsCompareHtml(
            filterOwnChiefs(state && state.chiefs && state.chiefs.length ? state.chiefs : blankRoleTeams("主管"), state && state.user, state && state.people, state && state.dutyShops),
            hiddenForView("chief"),
            true,
            "主管/储备"
          ) +
          "</div>"
      );
    }
    if (!pane || pane === "board") {
      parts.push(
        '<div class="xm-hm-over-block is-board" data-over="board"><div class="xm-hm-teams-bar"><b>排行榜</b></div>' +
          ((state && state.ladders) || blankLadders()).map(ladderHtml).join("") +
          "</div>"
      );
    }
    return parts.join("");
  }
  function weekMdLabel(ymd) {
    var p = String(ymd || "").split("-");
    return p.length < 3 ? String(ymd || "") : Number(p[1]) + "." + Number(p[2]) + "号";
  }
  function weekShiftYmd(ymd, delta) {
    var p = String(ymd || shanghaiYmd(0)).split("-").map(Number);
    var d = new Date(Date.UTC(p[0] || 2026, (p[1] || 1) - 1, p[2] || 1));
    d.setUTCDate(d.getUTCDate() + (Number(delta) || 0));
    return d.getUTCFullYear() + "-" + ("0" + (d.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + d.getUTCDate()).slice(-2);
  }
  function weekLastDays(count, ymd) {
    var n = Math.max(1, Number(count) || 7);
    var out = [];
    var i;
    for (i = n - 1; i >= 0; i -= 1) {
      var day = weekShiftYmd(ymd, -i);
      out.push({ ymd: day, label: weekMdLabel(day) });
    }
    return out;
  }
  function weekMonthLast(year, month) {
    var days = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month === 2) {
      return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
    }
    return days[month] || 30;
  }
  function blankWeekPack() {
    var today = shanghaiYmd(0);
    var parts = today.split("-").map(Number);
    var year = parts[0] || 2026;
    var month = parts[1] || 1;
    var days = weekLastDays(7, today);
    var feeDays = days.slice(-3);
    var cols = [
      { key: "takeDate", label: "拿店日期", group: "id", w: 72 },
      { key: "rank", label: "当月职级", group: "id", w: 56 },
      { key: "owner", label: "所属人", group: "id", w: 110 },
      { key: "stage", label: "店铺阶段", group: "id", w: 120 },
      { key: "shop", label: "店铺名称", group: "id", w: 150 },
      { key: "cat", label: "店铺所在类目", group: "cat", w: 88 }
    ];
    days.forEach(function (day) {
      cols.push({ key: "gmv_" + day.ymd, label: day.label, group: "gmv", w: 58, ymd: day.ymd });
    });
    feeDays.forEach(function (day) {
      cols.push({ key: "fee_" + day.ymd, label: day.label + "推广费用", group: "fee", w: 64, ymd: day.ymd });
    });
    feeDays.forEach(function (day) {
      cols.push({ key: "feeRate_" + day.ymd, label: day.label + "推广费用占比", group: "feeRate", w: 72, ymd: day.ymd });
    });
    cols.push({ key: "monthFee", label: "当月费比", group: "feeRate", w: 64 });
    var m;
    for (m = 1; m < month; m += 1) {
      cols.push({
        key: "profit_" + ("0" + m).slice(-2),
        label: m + ".1-" + (m === 6 || m === 8 || m === 10 ? weekMonthLast(year, m) + "号" : m + "." + weekMonthLast(year, m) + "号") + "利润",
        group: "profit",
        w: 70
      });
    }
    weekLastDays(6, weekShiftYmd(today, -1)).slice(-5).forEach(function (day) {
      cols.push({
        key: "mtd_" + day.ymd,
        label: Number(parts[1]) + ".1-" + Number(day.ymd.split("-")[2]) + "号利润",
        group: "mtd",
        w: 70,
        ymd: day.ymd
      });
    });
    for (m = 5; m < month; m += 1) {
      cols.push({
        key: "margin_" + ("0" + m).slice(-2),
        label: m + ".1-" + (m === 6 || m === 8 || m === 10 ? weekMonthLast(year, m) + "号" : m + "." + weekMonthLast(year, m) + "号") + "大毛利率",
        group: "margin",
        w: 72
      });
    }
    [
      { key: "visitors", label: "访客数" },
      { key: "orders", label: "订单数" },
      { key: "newSku", label: "店铺上新数" },
      { key: "onSale", label: "在售" },
      { key: "jingcang", label: "京仓SPU个数" },
      { key: "ret15", label: "近15天退货率" },
      { key: "ret30", label: "近30天退货率" },
      { key: "cat2", label: "店铺所在类目" },
      { key: "monthSpend", label: "本月推广总费用" },
      { key: "panel", label: "面板总业绩" },
      { key: "register", label: "登记日期" }
    ].forEach(function (item) {
      cols.push({ key: item.key, label: item.label, group: "ops", w: 68 });
    });
    function emptyTeam(key, label) {
      return { key: key, label: label, totalLabel: label + "业绩", kpis: [], rows: [], foot: [] };
    }
    return {
      title: "甄选五倍业绩统计",
      ymd: today,
      columns: cols,
      dingReady: false,
      teams: [emptyTeam("han", "韩梦凯五倍店铺"), emptyTeam("shen", "沈子晗五倍店铺")]
    };
  }
  function weekCellText(value, column) {
    if (value == null || value === "") {
      return "";
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      var group = column && column.group;
      if (group === "feeRate" || group === "margin") {
        return (value * 100).toFixed(2).replace(/\.00$/, "") + "%";
      }
      if (group === "gmv" || group === "fee" || group === "profit" || group === "mtd" || column && column.key === "monthSpend") {
        return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
      }
      if (Math.abs(value) < 1 && value !== 0) {
        return (value * 100).toFixed(2).replace(/\.00$/, "") + "%";
      }
      return fmtInt(value);
    }
    return String(value);
  }
  function weekGmvClass(row, col, columns) {
    if (!col || col.group !== "gmv") {
      return "";
    }
    var raw = row && row.cells ? row.cells[col.key] : "";
    if (raw == null || raw === "") {
      return "";
    }
    var cur = Number(String(raw).replace(/,/g, ""));
    if (!Number.isFinite(cur)) {
      return "";
    }
    var idx = -1;
    var i;
    for (i = 0; i < columns.length; i += 1) {
      if (columns[i].key === col.key) {
        idx = i;
        break;
      }
    }
    var prev = idx > 0 ? columns[idx - 1] : null;
    if (!prev || prev.group !== "gmv") {
      return "is-up";
    }
    var before = Number(String((row.cells && row.cells[prev.key]) || "").replace(/,/g, ""));
    if (!Number.isFinite(before)) {
      return "is-up";
    }
    return cur >= before ? "is-up" : "is-down";
  }
  var WEEK_HIDDEN_COLUMNS_KEY = "xm-home-week-hidden-columns";
  function readWeekHiddenColumns() {
    try {
      var saved = JSON.parse(localStorage.getItem(WEEK_HIDDEN_COLUMNS_KEY) || "[]");
      return new Set(Array.isArray(saved) ? saved : []);
    } catch (_err) {
      return new Set();
    }
  }
  function weekVisibleColumns(columns, hiddenColumns) {
    if (!hiddenColumns || hiddenColumns.size === 0) return columns;
    var visible = columns.filter(function (col) { return !hiddenColumns.has(col.key); });
    return visible.length ? visible : columns;
  }
  function weekTableHtml(pack, hiddenColumns) {
    var allColumns = (pack && pack.columns) || [];
    var columns = weekVisibleColumns(allColumns, hiddenColumns);
    var tableWidth = columns.reduce(function (total, col) { return total + (col.w || 70); }, 0);
    var colGroup = '<colgroup>' + columns.map(function (col) {
      return '<col style="width:' + (col.w || 70) + 'px" />';
    }).join('') + '</colgroup>';
    var left = 0;
    var sticky = {};
    var visibleColumns = new Set(columns);
    allColumns.slice(0, 6).forEach(function (col) {
      if (visibleColumns.has(col)) {
        sticky[col.key] = left;
        left += col.w || 70;
      }
    });
    function headCell(col) {
      var stick = sticky[col.key];
      return (
        '<th class="is-' +
        escapeHtml(col.group || "ops") +
        '"' +
        (stick != null ? ' style="position:sticky;left:' + stick + "px;z-index:2;min-width:" + (col.w || 70) + "px;width:" + (col.w || 70) + 'px"' : ' style="min-width:' + (col.w || 70) + "px;width:" + (col.w || 70) + 'px"') +
        '><div class="xm-hm-week-label" title="' + escapeHtml(col.label) + '">' +
        escapeHtml(col.label) +
        "</div></th>"
      );
    }
    function bodyCell(teamKey, row, col) {
      var stick = sticky[col.key];
      var gmv = weekGmvClass(row, col, allColumns);
      var cls = "is-" + (col.group || "ops") + (gmv ? " " + gmv : "") + (col.key === "shop" ? " is-shop" : "");
      var val = row.cells && row.cells[col.key] != null ? row.cells[col.key] : "";
      var show = col.key === "shop" ? escapeHtml(row.shop || val || "") : escapeHtml(weekCellText(val, col));
      var inner =
        pack.historical || col.key === "shop" || row.source === "wps"
          ? '<span class="xm-hm-week-value" title="' + show + '">' + show + '</span>'
          : '<input data-week-cell="' +
            escapeHtml(teamKey) +
            "|" +
            escapeHtml(row.shop || "") +
            "|" +
            escapeHtml(col.key) +
            '" value="' +
            show +
            '" />';
      return (
        '<td class="' +
        cls +
        '"' +
        (stick != null ? ' style="position:sticky;left:' + stick + 'px;z-index:1"' : "") +
        ">" +
        inner +
        "</td>"
      );
    }
    function footCell(kind, col, label, cells) {
      var text = escapeHtml(col.key === "shop" ? label : weekCellText(cells && cells[col.key], col));
      var stick = sticky[col.key];
      return '<td class="is-' + kind + '"' +
        (stick != null ? ' style="position:sticky;left:' + stick + 'px;z-index:1"' : '') +
        '><span class="xm-hm-week-value" title="' + text + '">' + text + '</span></td>';
    }
    var displayTeams = ((pack && pack.teams) || []).concat(pack && pack.grandSummary ? [pack.grandSummary] : []);
    var teams = displayTeams.map(function (team) {
      var kpis = (team.kpis || [])
        .map(function (item) {
          return "<span>" + escapeHtml(item.label) + "<b>" + escapeHtml(weekCellText(item.value)) + "</b></span>";
        })
        .join("");
      var rows = (team.rows || [])
        .map(function (row) {
          return (
            "<tr>" +
            columns
              .map(function (col) {
                return bodyCell(team.key, row, col);
              })
              .join("") +
            "</tr>"
          );
        })
        .join("");
      var foot = (team.foot || [])
        .map(function (item) {
          return (
            '<tr class="xm-hm-week-foot">' +
            columns
              .map(function (col) {
                return footCell(item.kind || "fine", col, item.label, item.cells);
              })
              .join("") +
            "</tr>"
          );
        })
        .join("");
      var syncInfo = "";
      if (team.sync) {
        var counts = team.sync.counts;
        syncInfo = '<div class="xm-hm-week-sync">' + escapeHtml(team.sync.status) +
          (counts ? ' · 已同步 ' + counts.synced + '/' + counts.expected + ' 家 · 待登记 ' + counts.pending + ' 家' : '') +
          (team.sync.fetchedAt ? ' · 读取时间 ' + escapeHtml(new Date(team.sync.fetchedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })) : '') +
          ((team.sync.pending || []).length ? '<div>待登记：' + escapeHtml(team.sync.pending.map(function (r) { return r.shop; }).join('、')) + '</div>' : '') +
          ((team.sync.issues || []).length ? '<details><summary>原表异常或尚未接入的图片：' + team.sync.issues.length + ' 项</summary>' +
            team.sync.issues.map(function (i) { return '<div>' + escapeHtml(i.shop + ' / ' + i.column + '：' + i.value) + '</div>'; }).join('') + '</details>' : '') + '</div>';
      }
      if (team.note) syncInfo += '<div class="xm-hm-week-sync">' + escapeHtml(team.note) + '</div>';
      var sourceSummary = (team.sourceSummary || []).length ? '<div class="xm-hm-week-summary"><b>原表汇总</b>' + team.sourceSummary.map(function (item) {
        return '<span>' + escapeHtml(item.label) + '<strong>' + escapeHtml(weekCellText(item.value)) + '</strong></span>';
      }).join('') + '</div>' : '';
      return (
        '<section class="xm-hm-week-team" data-week-team-key="' + escapeHtml(team.key) + '"><div class="xm-hm-week-head"><span>' +
        escapeHtml(team.totalLabel || team.label) +
        '</span><div class="xm-hm-week-kpis">' +
        kpis +
        '</div><button type="button" class="is-ghost" ' + (team.readonly || pack.historical ? 'hidden ' : '') + 'data-week-add="' +
        escapeHtml(team.key) +
        '">加一行</button></div>' + syncInfo + sourceSummary + '<table class="xm-hm-week-table"' + (team.isSummary ? ' data-week-grand-summary' : '') + ' style="width:' + tableWidth + 'px;min-width:' + tableWidth + 'px;max-width:' + tableWidth + 'px">' + colGroup +
        (team.isSummary ? '' : '<thead><tr>' + columns.map(headCell).join('') + '</tr></thead>') + '<tbody>' +
        rows +
        foot +
        "</tbody></table></section>"
      );
    });
    return (
      '<div class="xm-hm-week-bar"><div><h2>' +
      escapeHtml((pack && pack.title) || "甄选五倍业绩统计") +
      "</h2><p>" + escapeHtml(pack.note || "表头按原五倍表。店铺和当天成交/花费先接韩梦凯实时付费、沈子晗付费中心；其余格子可手填，保存到服务器。发送时保存表格和图片。") + "</p></div><span style=\"" + (pack.historical ? "display:none" : "") + "\"><button type=\"button\" data-week-wps>WPS 配置</button><button type=\"button\" data-week-ding-config>钉钉配置</button><button type=\"button\" data-week-history>历史数据</button><button type=\"button\" data-week-preview>预览图片</button><button type=\"button\" data-week-send " + (pack.source === "wps" && (pack.sync.testOnly || !pack.readyToSend) ? 'disabled title="本地测试或数据尚未完整"' : '') + ">" +
      (weekSending ? "发送中…" : "发送图片") +
      "</button>" +
      (hiddenColumns && columns.length ? '<button type="button" data-week-columns aria-haspopup="dialog">显示列</button>' : "") +
      "</span></div>" +
      teams.join("")
    );
  }
  var weekSending = false;
  function drawWeekPng(pack) {
    return new Promise(function (resolve, reject) {
      var columns = (pack && pack.columns) || [];
      var teams = ((pack && pack.teams) || []).concat(pack && pack.grandSummary ? [pack.grandSummary] : []);
      if (!columns.length) {
        reject(new Error("没有表头"));
        return;
      }
      var scale = 2;
      var rowH = 28;
      var headH = 52;
      var titleH = 36;
      var teamGap = 16;
      var width = 0;
      columns.forEach(function (col) {
        width += col.w || 70;
      });
      var height = 8;
      teams.forEach(function (team) {
        height += titleH + ((team.sourceSummary || []).length ? rowH : 0) + (team.isSummary ? 0 : headH) + ((team.rows || []).length + (team.foot || []).length) * rowH + teamGap;
      });
      var canvas = document.createElement("canvas");
      canvas.width = Math.max(width, 800) * scale;
      canvas.height = Math.max(height, 200) * scale;
      var ctx = canvas.getContext("2d");
      ctx.scale(scale, scale);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = '12px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      function fillHead(group) {
        if (group === "fee" || group === "feeRate") {
          return "#5b9bd5";
        }
        if (group === "profit" || group === "margin") {
          return "#bdd7ee";
        }
        if (group === "mtd" || group === "cat") {
          return "#f8cbad";
        }
        return "#ffff00";
      }
      function wrap(text, maxW) {
        var s = String(text || "");
        var lines = [];
        var cur = "";
        var i;
        for (i = 0; i < s.length; i += 1) {
          if (ctx.measureText(cur + s[i]).width > maxW && cur) {
            lines.push(cur);
            cur = s[i];
          } else {
            cur += s[i];
          }
        }
        if (cur) {
          lines.push(cur);
        }
        return lines.slice(0, 3);
      }
      var y = 4;
      teams.forEach(function (team) {
        ctx.fillStyle = "#ffc000";
        ctx.fillRect(0, y, width, titleH);
        ctx.fillStyle = "#111";
        ctx.font = 'bold 16px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = "left";
        ctx.fillText((team.totalLabel || team.label || "") + "  " + (pack.title || "") +
          (team.isSummary ? " · 已同步 " + (team.kpis[0] && team.kpis[0].value || 0) + " 家" + (team.complete ? "" : " · " + (team.statusText || "分类汇总尚未完整")) : "") +
          (team.sync ? " · 登记 " + (pack.registrationDate || pack.ymd) + " · " + team.sync.status +
            (team.sync.counts ? " " + team.sync.counts.synced + "/" + team.sync.counts.expected + " 家 · 异常/图片 " + team.sync.counts.issues + " 项" : "") : ""), 10, y + titleH / 2);
        y += titleH;
        if ((team.sourceSummary || []).length) {
          ctx.fillStyle = "#fff6c2";
          ctx.fillRect(0, y, width, rowH);
          ctx.fillStyle = "#111";
          ctx.font = '12px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
          ctx.textAlign = "left";
          ctx.fillText("原表汇总  " + team.sourceSummary.map(function (item) { return item.label + " " + weekCellText(item.value); }).join("    "), 10, y + rowH / 2);
          y += rowH;
        }
        var x = 0;
        ctx.font = 'bold 11px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = "center";
        if (!team.isSummary) columns.forEach(function (col) {
          var w = col.w || 70;
          ctx.fillStyle = fillHead(col.group);
          ctx.fillRect(x, y, w, headH);
          ctx.strokeStyle = "#333";
          ctx.strokeRect(x, y, w, headH);
          ctx.fillStyle = col.group === "fee" || col.group === "feeRate" ? "#fff" : "#111";
          var lines = wrap(col.label, w - 6);
          lines.forEach(function (line, i) {
            ctx.fillText(line, x + w / 2, y + headH / 2 + (i - (lines.length - 1) / 2) * 12);
          });
          x += w;
        });
        if (!team.isSummary) y += headH;
        function drawWeekRow(cells, shop, kind) {
          var x0 = 0;
          columns.forEach(function (col) {
            var w = col.w || 70;
            var gmv = kind ? "" : weekGmvClass({ cells: cells, shop: shop }, col, columns);
            var bg = "#fff";
            if (kind === "fine") {
              bg = "#ffff00";
            } else if (kind === "noclean") {
              bg = "#00b0f0";
            } else if (kind === "clean") {
              bg = "#00b050";
            } else if (gmv === "is-up") {
              bg = "#00b050";
            } else if (gmv === "is-down") {
              bg = "#ff0000";
            } else if (col.group === "id") {
              bg = "#ffff00";
            } else if (col.group === "cat" || col.group === "mtd") {
              bg = "#f8cbad";
            }
            ctx.fillStyle = bg;
            ctx.fillRect(x0, y, w, rowH);
            ctx.strokeStyle = "#333";
            ctx.strokeRect(x0, y, w, rowH);
            ctx.fillStyle = bg === "#00b050" || bg === "#ff0000" ? "#fff" : "#111";
            ctx.font = '11px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif';
            var text = col.key === "shop" ? shop || cells.shop || (kind ? cells.label : "") : weekCellText(cells[col.key], col);
            if (kind && col.key === "shop") {
              text = cells.label || "";
            }
            var fitted = String(text == null ? "" : text);
            if (ctx.measureText(fitted).width > w - 8) {
              while (fitted && ctx.measureText(fitted + "…").width > w - 8) fitted = fitted.slice(0, -1);
              fitted += "…";
            }
            ctx.save();
            ctx.beginPath();
            ctx.rect(x0 + 2, y + 1, w - 4, rowH - 2);
            ctx.clip();
            ctx.fillText(fitted, x0 + w / 2, y + rowH / 2);
            ctx.restore();
            x0 += w;
          });
          y += rowH;
        }
        (team.rows || []).forEach(function (row) {
          drawWeekRow(row.cells || {}, row.shop, "");
        });
        (team.foot || []).forEach(function (item) {
          drawWeekRow(Object.assign({}, item.cells || {}, { label: item.label }), "", item.kind);
        });
        y += teamGap;
      });
      canvas.toBlob(function (blob) {
        if (!blob) {
          reject(new Error("出图失败"));
          return;
        }
        resolve(blob);
      }, "image/png");
    });
  }
  async function weekRequest(url, body) {
    var response = await fetch(url, { credentials: "same-origin", method: body === undefined ? "GET" : "POST",
      headers: { "Accept": "application/json", "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    var data = await response.json();
    if (!response.ok || data.ok === false) throw new Error(data.error || "操作失败，请重试");
    return data;
  }
  function weekDialog(title) {
    var dialog = document.createElement("dialog");
    dialog.className = "xm-hm-week-dialog";
    dialog.innerHTML = '<header><div><small>甄选未来 · 业绩报表</small><h2>' + escapeHtml(title) + '</h2></div><button type="button" data-dialog-close aria-label="关闭">×</button></header><div data-dialog-content></div>';
    document.body.appendChild(dialog);
    dialog.querySelector("[data-dialog-close]").onclick = function () { dialog.close(); };
    dialog.addEventListener("close", function () { dialog.remove(); }, { once: true });
    dialog.showModal();
    return dialog;
  }
  function openWeekColumns(columns, hiddenColumns, apply) {
    var groupNames = {
      id: "店铺信息", cat: "店铺信息", gmv: "近七天业绩", fee: "推广费用", feeRate: "推广费用占比",
      profit: "每日利润", monthlyProfit: "历史月利润", mtd: "当月累计利润", margin: "大毛利率", ops: "运营指标"
    };
    var visible = new Set(weekVisibleColumns(columns, hiddenColumns));
    var groups = new Map();
    columns.forEach(function (col) {
      var name = groupNames[col.key.startsWith("profit_") ? "monthlyProfit" : col.group] || "其他";
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(col);
    });
    var dialog = weekDialog("显示列");
    dialog.classList.add("is-columns");
    dialog.setAttribute("aria-label", "显示列");
    var content = dialog.querySelector("[data-dialog-content]");
    var groupHtml = Array.from(groups, function (entry) {
      var title = escapeHtml(entry[0]);
      var items = entry[1].map(function (col) {
        return '<label class="xm-hm-week-check"><input type="checkbox" data-column-key value="' + escapeHtml(col.key) + '"' +
          (visible.has(col) ? ' checked' : '') + ' /><span>' + escapeHtml(col.label) + '</span></label>';
      }).join("");
      return '<fieldset><legend><label class="xm-hm-week-check"><input type="checkbox" data-column-group aria-label="显示整组 ' +
        title + '" />' + title + '</label></legend>' + items + '</fieldset>';
    }).join("");
    content.innerHTML = '<form><p data-column-count role="status"></p><div class="xm-hm-week-column-list">' + groupHtml +
      '</div><footer><button type="button" class="is-secondary" data-column-reset>恢复全部</button>' +
      '<button type="button" class="is-secondary" data-column-cancel>取消</button><button type="submit">应用</button></footer></form>';
    var form = content.querySelector("form");
    var items = Array.from(form.querySelectorAll("[data-column-key]"));
    var groupToggles = form.querySelectorAll("[data-column-group]");
    var status = form.querySelector("[data-column-count]");
    var submit = form.querySelector('button[type="submit"]');
    function updateSummary() {
      groupToggles.forEach(function (toggle) {
        var groupItems = Array.from(toggle.closest("fieldset").querySelectorAll("[data-column-key]"));
        var checked = groupItems.filter(function (item) { return item.checked; }).length;
        toggle.checked = checked === groupItems.length;
        toggle.indeterminate = checked > 0 && checked < groupItems.length;
      });
      var count = items.filter(function (item) { return item.checked; }).length;
      status.textContent = count ? "显示 " + count + " / " + items.length + " 列" : "请至少选择一列";
      submit.disabled = count === 0;
    }
    form.addEventListener("change", function (event) {
      var toggle = event.target;
      if (toggle.hasAttribute("data-column-group")) {
        toggle.closest("fieldset").querySelectorAll("[data-column-key]").forEach(function (item) {
          item.checked = toggle.checked;
        });
      }
      updateSummary();
    });
    form.querySelector("[data-column-reset]").onclick = function () {
      items.forEach(function (item) { item.checked = true; });
      updateSummary();
    };
    form.querySelector("[data-column-cancel]").onclick = function () { dialog.close(); };
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (submit.disabled) return;
      var hidden = items.filter(function (item) { return !item.checked; }).map(function (item) { return item.value; });
      dialog.close();
      apply(hidden);
    });
    updateSummary();
    dialog.querySelector("[data-dialog-close]").focus();
  }
  function weekNotice(box, message, error) {
    box.textContent = message;
    box.className = "xm-hm-week-notice" + (error ? " is-error" : "");
  }
  var weekDingLabels = { group: "群机器人 Webhook", notice: "应用工作通知", bot: "应用机器人单聊" };
  async function openWeekDing() {
    var dialog = weekDialog("钉钉配置"), content = dialog.querySelector("[data-dialog-content]");
    content.innerHTML = '<p role="status">正在读取配置…</p>';
    try {
      var data = await weekRequest("/api/home/week-ding/config"), config = data.config;
      if (!dialog.isConnected) return;
      function field(key, title, value, placeholder, password) {
        return '<label>' + title + '<input data-ding-field="' + key + '" type="' + (password ? 'password' : 'text') + '" autocomplete="off" value="' + escapeHtml(value || '') + '" placeholder="' + escapeHtml(placeholder || '') + '" /></label>';
      }
      function form(channel) {
        var c = config[channel];
        var heading = channel === 'group' ? '发送到指定钉钉群' : channel === 'notice' ? '发送到指定员工的工作通知' : '发送到员工与机器人的单聊窗口';
        var help = channel === 'group' ? '在钉钉群设置中添加自定义机器人，复制 Webhook；如果启用了加签或关键词，请一并填写。' :
          channel === 'notice' ? '可使用你现有的「甄选智能人事」应用。在钉钉开发者后台打开该应用，获取 Client ID / AppKey、Client Secret / AppSecret 和 AgentId，开通工作通知权限并确认接收人在应用可见范围内。' :
          '在钉钉开发者后台为应用开启机器人能力和单聊消息权限。接收人填写该企业内的 userId；RobotCode 可在机器人配置中查看。';
        var fields = field('name', channel === 'group' ? '群名称（便于识别）' : '应用名称（便于识别）', c.name);
        if (channel === 'group') {
          fields += field('webhook', 'Webhook', '', c.hasWebhook ? '已保存；留空保留，输入可更换' : 'https://oapi.dingtalk.com/robot/send?access_token=…', true) +
            field('secret', '加签密钥（可选）', '', c.hasSignSecret ? '已保存；留空保留' : 'SEC 开头的加签密钥', true) + field('keyword', '安全关键词（可选）', c.keyword, '填写群机器人的安全关键词') +
            '<label class="xm-hm-week-check"><input type="checkbox" data-ding-field="clearSignSecret" />清除已保存的加签密钥</label>';
        } else {
          fields += '<label>应用凭据来源<select data-ding-field="source">' +
            (channel === 'bot' ? '<option value="notice">复用「应用工作通知」的应用凭据</option>' : '') +
            '<option value="existing">复用服务器已有应用' + (config.existing.available ? '（已检测到）' : '（尚未检测到）') + '</option><option value="manual">填写应用凭据</option></select></label>' +
            '<div data-ding-manual class="xm-hm-week-config-grid">' + field('clientId', 'Client ID / AppKey', c.clientId, '钉钉应用的 Client ID') +
            field('clientSecret', 'Client Secret / AppSecret', '', c.hasClientSecret ? '已保存；留空保留' : '填写对应应用密钥', true) + '</div>' +
            '<p data-ding-reuse class="xm-hm-week-help"></p>' +
            (channel === 'notice' ? field('agentId', 'AgentId', c.agentId, c.resolvedAgentId ? '默认使用 ' + c.resolvedAgentId : '填写应用的数字 AgentId') : field('robotCode', 'RobotCode', c.robotCode, c.resolvedRobotCode ? '默认使用 ' + c.resolvedRobotCode : '留空时使用所选应用的 Client ID')) +
            '<label>接收人 userId<textarea data-ding-field="userIds" rows="3" placeholder="每行一位，或用逗号分隔，最多 20 位">' + escapeHtml(c.userIds.join('\n')) + '</textarea><small>填写钉钉企业通讯录中的 userId，不是姓名或手机号。工作通知与单聊分别保存接收人。</small></label>';
        }
        return '<section data-ding-panel="' + channel + '" hidden><h3>' + heading + '</h3><p class="xm-hm-week-help">' + help + '</p><div class="xm-hm-week-config-grid">' + fields + '</div>' +
          '<label class="xm-hm-week-check"><input type="checkbox" data-ding-field="makeDefault"' + (config.defaultChannel === channel ? ' checked' : '') + ' />设为默认发送方式</label>' +
          '<div class="xm-hm-week-form-actions"><button type="button" data-ding-save>保存此方式</button><button type="button" class="is-secondary" data-ding-check>检查已保存配置（不发送）</button></div><p data-ding-status role="status"></p></section>';
      }
      content.innerHTML = '<p class="xm-hm-week-help">三种方式独立配置。每次发送只使用选中的方式；保存配置和检查凭据都不会发送消息。密钥仅保存在服务端。</p>' +
        '<div class="xm-hm-week-ding-tabs" role="tablist" aria-label="钉钉发送方式">' + Object.keys(weekDingLabels).map(function (key) { return '<button type="button" role="tab" aria-selected="false" data-ding-tab="' + key + '">' + weekDingLabels[key] + '</button>'; }).join('') + '</div>' +
        Object.keys(weekDingLabels).map(form).join('') + '<p><a href="https://open-dev.dingtalk.com/" target="_blank" rel="noopener noreferrer">打开钉钉开发者后台 ↗</a></p>';
      function sourceChange(panel) {
        var source = panel.querySelector('[data-ding-field="source"]');
        if (!source) return;
        panel.querySelector('[data-ding-manual]').hidden = source.value !== 'manual';
        var hint = panel.querySelector('[data-ding-reuse]');
        hint.hidden = source.value === 'manual';
        hint.textContent = source.value === 'existing' ? (config.existing.available ? '已检测到现有应用：' + config.existing.clientId : '当前服务器未检测到应用凭据，可以切换为「填写应用凭据」。') : '使用「应用工作通知」已保存的应用，单聊接收人单独填写。';
      }
      content.querySelectorAll('[data-ding-panel]').forEach(function (panel) {
        var channel = panel.dataset.dingPanel, c = config[channel], source = panel.querySelector('[data-ding-field="source"]');
        if (source) { source.value = c.source; source.onchange = function () { sourceChange(panel); }; sourceChange(panel); }
        weekNotice(panel.querySelector('[data-ding-status]'), c.ready ? '已配置，可以在发送时选择此方式。' : '待配置：' + c.error);
      });
      function select(channel) {
        content.querySelectorAll('[data-ding-panel]').forEach(function (panel) { panel.hidden = panel.dataset.dingPanel !== channel; });
        content.querySelectorAll('[data-ding-tab]').forEach(function (button) { button.setAttribute('aria-selected', String(button.dataset.dingTab === channel)); });
      }
      select(config.defaultChannel);
      content.addEventListener('click', async function (event) {
        var button = event.target.closest('button'); if (!button) return;
        if (button.dataset.dingTab) { select(button.dataset.dingTab); return; }
        if (!button.hasAttribute('data-ding-save') && !button.hasAttribute('data-ding-check')) return;
        var panel = button.closest('[data-ding-panel]'), channel = panel.dataset.dingPanel, status = panel.querySelector('[data-ding-status]');
        button.disabled = true;
        try {
          if (button.hasAttribute('data-ding-save')) {
            var input = {};
            panel.querySelectorAll('[data-ding-field]').forEach(function (node) { input[node.dataset.dingField] = node.type === 'checkbox' ? node.checked : node.value.trim(); });
            var saved = await weekRequest('/api/home/week-ding/config/' + channel, input); config = saved.config;
            panel.querySelectorAll('input[type="password"]').forEach(function (node) { node.value = ''; node.placeholder = '已保存；留空保留'; });
            var clear = panel.querySelector('[data-ding-field="clearSignSecret"]'); if (clear) clear.checked = false;
            content.querySelectorAll('[data-ding-field="makeDefault"]').forEach(function (node) { node.checked = node.closest('[data-ding-panel]').dataset.dingPanel === config.defaultChannel; });
            weekNotice(status, '已保存「' + weekDingLabels[channel] + '」，未发送消息。');
          } else {
            weekNotice(status, '正在检查已保存的配置…');
            var checked = await weekRequest('/api/home/week-ding/check/' + channel, {}); weekNotice(status, checked.message);
          }
        } catch (error) { weekNotice(status, error.message, true); }
        finally { button.disabled = false; }
      });
    } catch (error) { weekNotice(content, error.message, true); }
  }
  async function openWeekSend(pack) {
    if (weekSending) return;
    var snapshot = JSON.parse(JSON.stringify(pack));
    var dialog = weekDialog('发送业绩图片'), content = dialog.querySelector('[data-dialog-content]');
    content.innerHTML = '<p>正在读取发送方式…</p>';
    try {
      var data = await weekRequest('/api/home/week-ding/config'), config = data.config;
      if (!dialog.isConnected) return;
      content.innerHTML = '<p>选择本次接收渠道，发送时同时保存表格、Excel 和图片到历史数据。</p><div class="xm-hm-week-ding-choices">' + Object.keys(weekDingLabels).map(function (channel) {
        var c = config[channel];
        return '<label><input type="radio" name="week-ding-channel" value="' + channel + '"' + (channel === config.defaultChannel && c.ready ? ' checked' : '') + (!c.ready ? ' disabled' : '') + ' /><span><b>' + weekDingLabels[channel] + '</b><small>' + escapeHtml(c.ready ? (c.name + (channel === 'group' ? ' · 指定群' : ' · ' + c.userIds.length + ' 位接收人：' + c.userIds.join('、'))) : '未配置：' + c.error) + '</small></span></label>';
      }).join('') + '</div><div class="xm-hm-week-form-actions"><button type="button" data-send-confirm>发送图片并归档</button><button type="button" class="is-secondary" data-send-config>修改配置</button></div><p data-send-status role="status"></p>';
      content.querySelector('[data-send-config]').onclick = function () { dialog.close(); openWeekDing(); };
      content.querySelector('[data-send-confirm]').onclick = async function () {
        var selected = content.querySelector('input[name="week-ding-channel"]:checked'), status = content.querySelector('[data-send-status]');
        if (!selected) { weekNotice(status, '请先选择已配置的发送方式。', true); return; }
        if (weekSending) return;
        weekSending = true;
        content.querySelectorAll('button,input').forEach(function (node) { node.disabled = true; });
        weekNotice(status, '正在生成图片并发送，请勿重复操作…');
        try {
          var blob = await drawWeekPng(snapshot);
          var response = await fetch('/api/home/week-send', { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/octet-stream',
            'X-Week-Revision': snapshot.revision || '', 'X-Week-Ding-Channel': selected.value, 'X-Week-Ding-Revision': config.revision }, body: blob });
          var result = await response.json();
          weekNotice(status, result.error || result.message || '请查看历史数据确认发送结果。', !response.ok || !result.ok || result.status === 'partial');
          if (result.historyId) {
            var history = document.createElement('button'); history.type = 'button'; history.textContent = '查看历史数据';
            history.onclick = function () { dialog.close(); openWeekHistory(); }; status.after(history);
          }
        } catch { weekNotice(status, '本次操作未得到确认，请先查看历史记录与钉钉消息，再决定是否重试。', true); }
        finally { weekSending = false; }
      };
    } catch (error) { weekNotice(content, error.message, true); }
  }
  async function openWeekWps(refresh) {
    var dialog = weekDialog("WPS 账号与表格配置"), content = dialog.querySelector("[data-dialog-content]");
    content.innerHTML = '<p role="status">正在读取配置…</p>';
    try {
      var data = await weekRequest("/api/home/week-wps/config"), config = data.config;
      if (!dialog.isConnected) return;
      function field(label, key, value, placeholder) {
        return '<label>' + label + '<input data-wps-field="' + key + '" value="' + escapeHtml(value == null ? "" : value) + '" placeholder="' + escapeHtml(placeholder || "") + '" /></label>';
      }
      content.innerHTML = '<div class="xm-hm-week-account"><div><b>WPS 官方授权</b><p data-auth-status>' + escapeHtml(data.auth.message) + '</p><p>使用有两张表读取权限的 WPS 个人账号。账号备注便于识别，实际账号以授权页为准。</p></div><button type="button" data-wps-connect>连接 / 更换账号</button><a data-auth-link target="_blank" rel="noopener noreferrer" hidden>打开 WPS 授权页 ↗</a></div>' +
        '<label class="xm-hm-week-account-label">账号备注<input data-wps-account value="' + escapeHtml(config.accountLabel) + '" placeholder="例如：运营报表专用账号" /></label><div class="xm-hm-week-config-grid">' + config.sources.map(function (s) {
          return '<section data-wps-team="' + s.team + '"><h3>' + (s.team === "han" ? "韩梦凯组" : "沈子晗组") + '</h3>' +
            field("WPS 共享链接", "url", s.url, "https://www.kdocs.cn/l/…") + field("工作表名称", "sheetName", s.sheetName) +
            '<button type="button" class="is-secondary" data-wps-check>检查读取权限</button><p data-check-status></p><details><summary>读取范围与分类汇总</summary><p>仅同步登记日期为当天的店铺，读到“登记日期”列为止。请指定可见行列；原表隐藏范围变化后需在这里更新。</p>' +
            '<div class="xm-hm-week-range-grid">' + field("表头行", "headerRow", s.headerRow, "2") + field("店铺行", "rows", s.rows, "3-19") +
            field("可见列", "columns", s.columns, "A:H,MG:NT") + field("分类汇总行", "footerRows", s.footerRows, "28-29") +
            field("左侧汇总行", "summaryRows", s.summaryRows, "3-8") + field("汇总名称列", "summaryLabelColumn", s.summaryLabelColumn, "A") + field("汇总数值列", "summaryValueColumn", s.summaryValueColumn, "B") + '</div>' +
            '<label class="xm-hm-week-check"><input type="checkbox" data-wps-verified ' + (s.verified ? "checked" : "") + ' />我已核对以上范围，仅包含需要同步的可见数据</label></details></section>';
        }).join("") + '</div><p class="xm-hm-week-notice" data-config-status role="status">配置保存在当前服务端，换电脑登录后仍可使用。留空共享链接表示暂不接入该组。</p><footer><button type="button" class="is-secondary" data-wps-save>保存配置</button><button type="button" data-wps-sync>保存并立即同步</button></footer>';
      var notice = content.querySelector("[data-config-status]");
      function form() {
        return { accountLabel: content.querySelector("[data-wps-account]").value, sources: Array.from(content.querySelectorAll("[data-wps-team]")).map(function (section) {
          var item = { team: section.dataset.wpsTeam, verified: section.querySelector("[data-wps-verified]").checked };
          section.querySelectorAll("[data-wps-field]").forEach(function (el) { item[el.dataset.wpsField] = el.value; });
          return item;
        }) };
      }
      var timer;
      dialog.addEventListener("close", function () { clearTimeout(timer); });
      function showAuth(state) {
        var label = content.querySelector("[data-auth-status]"), link = content.querySelector("[data-auth-link]");
        label.textContent = state.message || "正在生成授权链接…";
        link.hidden = !state.url;
        if (state.url && /^https:\/\/mcp-center\.wps\.cn\/kdocs-auth\/auth-guide\?auth_code=[\w-]+$/.test(state.url)) link.href = state.url;
        content.querySelector("[data-wps-connect]").disabled = ["starting", "waiting"].includes(state.status);
        if (["starting", "waiting"].includes(state.status)) timer = setTimeout(async function () {
          if (!dialog.isConnected) return;
          try { var result = await weekRequest("/api/home/week-wps/auth"); if (dialog.isConnected) showAuth(result.authorization); }
          catch (err) { if (dialog.isConnected) { label.textContent = err.message; content.querySelector("[data-wps-connect]").disabled = false; } }
        }, 2000);
      }
      if (["starting", "waiting"].includes(data.authorization.status)) showAuth(data.authorization);
      content.addEventListener("click", async function (event) {
        var button = event.target.closest("button");
        if (!button || button.disabled) return;
        button.disabled = true;
        try {
          if (button.hasAttribute("data-wps-connect")) { var result = await weekRequest("/api/home/week-wps/auth", {}); showAuth(result.authorization); return; }
          if (button.hasAttribute("data-wps-check")) {
            var section = button.closest("[data-wps-team]"), status = section.querySelector("[data-check-status]");
            weekNotice(status, "正在检查…");
            try { var check = await weekRequest("/api/home/week-wps/check", form().sources.find(function (s) { return s.team === section.dataset.wpsTeam; })); weekNotice(status, check.message); }
            catch (err) { weekNotice(status, err.message, true); }
          }
          if (button.hasAttribute("data-wps-save") || button.hasAttribute("data-wps-sync")) {
            weekNotice(notice, "正在保存…");
            await weekRequest("/api/home/week-wps/config", form());
            if (button.hasAttribute("data-wps-sync")) {
              weekNotice(notice, "配置已保存，正在读取 WPS 数据，请稍候…");
              await weekRequest("/api/home/week-wps/sync", {});
              weekNotice(notice, "同步完成，页面已刷新。只有两组当天数据完整时才能发送。");
              if (refresh) refresh();
            } else weekNotice(notice, "配置已保存");
          }
        } catch (err) { weekNotice(notice, err.message, true); if (button.hasAttribute("data-wps-connect")) button.disabled = false; }
        finally { if (!button.hasAttribute("data-wps-connect")) button.disabled = false; }
      });
    } catch (err) { content.innerHTML = '<p class="xm-hm-week-notice is-error">' + escapeHtml(err.message) + '</p>'; }
  }
  async function openWeekHistory() {
    var dialog = weekDialog("历史数据"), content = dialog.querySelector("[data-dialog-content]");
    content.innerHTML = '<div class="xm-hm-week-history-filter"><label>开始日期<input type="date" data-history-from /></label><label>结束日期<input type="date" data-history-to /></label><button type="button" data-history-search>查询</button><p>保留每次发送时的表格与原图，同一天更正发送会另存一版。</p></div><div data-history-list role="status">正在读取历史记录…</div><div data-history-detail></div>';
    var list = content.querySelector("[data-history-list]"), detail = content.querySelector("[data-history-detail]");
    async function load() {
      try {
        var params = new URLSearchParams({ from: content.querySelector("[data-history-from]").value, to: content.querySelector("[data-history-to]").value });
        var data = await weekRequest("/api/home/week-history?" + params);
        list.innerHTML = data.items.length ? '<div class="xm-hm-week-history-list">' + data.items.map(function (item) {
          var label = { sent: "发送成功", accepted: "钉钉已受理 / 待确认送达", partial: "部分接收人未通过", sending: "发送中 / 待确认", failed: "发送失败", uncertain: "结果待确认" }[item.status] || item.status;
          var base = "/api/home/week-history/" + encodeURIComponent(item.id);
          return '<article><div><b>' + escapeHtml(item.date) + ' <small>第 ' + item.version + ' 版</small></b><p>' + item.shops + ' 家店铺 · ' + escapeHtml(new Date(item.sentAt || item.createdAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })) + '</p><span class="xm-hm-week-status ' + (item.status === "sent" ? "is-sent" : "") + '">' + escapeHtml(label) + '</span></div><div class="xm-hm-week-history-actions"><button type="button" class="is-secondary" data-history-view="' + item.id + '">查看表格</button><button type="button" class="is-secondary" data-history-image="' + item.id + '">查看图片</button><a href="' + base + '/export/xlsx">导出 Excel</a><a href="' + base + '/export/png">下载 PNG</a></div></article>';
        }).join("") + '</div>' : '<div class="xm-hm-week-empty"><b>暂无历史记录</b><p>钉钉发送成功后，当次表格与图片会自动保存在这里。预览和下载图片不会生成发送记录。</p></div>';
      } catch (err) { weekNotice(list, err.message, true); }
    }
    content.addEventListener("click", async function (event) {
      var button = event.target.closest("button");
      if (!button) return;
      if (button.hasAttribute("data-history-search")) { detail.innerHTML = ""; await load(); return; }
      var id = button.dataset.historyView || button.dataset.historyImage;
      if (!id) return;
      detail.innerHTML = '<p>正在打开历史版本…</p>';
      try {
        var item = await weekRequest("/api/home/week-history/" + encodeURIComponent(id));
        detail.innerHTML = '<h3>' + escapeHtml(item.meta.date) + ' · 第 ' + item.meta.version + ' 版</h3><p>' + escapeHtml(item.meta.message) + '</p>' +
          (item.meta.destination ? '<p>' + escapeHtml(item.meta.destination.label + ' · ' + item.meta.destination.name + (item.meta.destination.recipients.length ? ' · ' + item.meta.destination.recipients.join('、') : '')) + '</p>' : '') +
          (item.meta.receipt ? '<p>发送凭证：' + escapeHtml(item.meta.receipt) + '</p>' : '') +
          (item.meta.rejected && item.meta.rejected.length ? '<p>未通过的接收人：' + escapeHtml(item.meta.rejected.join('、')) + '</p>' : '') + '<div class="xm-hm-week-history-preview">' +
          (button.dataset.historyImage ? '<img alt="发送时保存的报表原图" src="/api/home/week-history/' + id + '/export/png?view=1" />' : weekTableHtml(item.pack)) + '</div>';
      } catch (err) { weekNotice(detail, err.message, true); }
    });
    await load();
  }
  function weekManagementClick(event, refresh) {
    if (event.target.closest("[data-week-ding-config]")) { openWeekDing(); return true; }
    if (event.target.closest("[data-week-wps]")) { openWeekWps(refresh); return true; }
    if (event.target.closest("[data-week-history]")) { openWeekHistory(); return true; }
    return false;
  }

  function seesAllChiefs(user) {
    return canSeeChiefView(user);
  }
  function filterOwnChiefs(teams, user, people, shops) {
    return canSeeChiefView(user, people, shops) ? teams || [] : [];
  }
  function dutyShopKeys(shops, user) {
    if (!homeUserName(user)) {
      return {};
    }
    if (isHomeBoss(user)) {
      return null;
    }
    var keys = {};
    (shops || []).forEach(function (shop) {
      if (!shopOnUserDuty(shop, user)) {
        return;
      }
      var id = shopErpId(shop) || normShopId(shop.shopId);
      var name = normShopName(shopDisplayName(shop));
      if (id) {
        keys["id:" + id] = true;
      }
      if (name && name !== "—") {
        keys["name:" + name] = true;
      }
    });
    return keys;
  }
  function standItemHtml(row, place, unit) {
    var rank = place === 1 ? "01" : place === 2 ? "02" : "03";
    return (
      '<div class="xm-hm-stand-item is-' +
      place +
      '"><b class="xm-hm-avatar">' +
      escapeHtml((row.name || "—").slice(0, 1)) +
      '</b><span class="xm-hm-stand-rank">TOP ' +
      rank +
      "</span><strong>" +
      escapeHtml(row.name) +
      '</strong><em>' +
      escapeHtml(row.amount) +
      "</em><small>" +
      escapeHtml(unit) +
      "</small></div>"
    );
  }
  function restRows(rows) {
    var rest = (rows || []).slice(3, 10);
    var out = rest.slice();
    while (out.length < 7) {
      out.push({ name: "—", amount: "—" });
    }
    return out;
  }
  function podiumBodyHtml(rows, unit, label) {
    var list = rows || [];
    var first = list[0] || { name: "—", amount: "—" };
    var second = list[1] || { name: "—", amount: "—" };
    var third = list[2] || { name: "—", amount: "—" };
    return (
      (label ? '<h4 class="xm-hm-podium-sub">' + escapeHtml(label) + "</h4>" : "") +
      '<div class="xm-hm-stand">' +
      standItemHtml(second, 2, unit) +
      standItemHtml(first, 1, unit) +
      standItemHtml(third, 3, unit) +
      '</div><ol class="xm-hm-rest">' +
      restRows(list)
        .map(function (row, i) {
          var n = i + 4;
          return (
            "<li><span>" +
            (n < 10 ? "0" + n : String(n)) +
            "</span><b>" +
            escapeHtml(row.name) +
            "</b><em>" +
            escapeHtml(row.amount) +
            "</em></li>"
          );
        })
        .join("") +
      "</ol>"
    );
  }
  function podiumColumnHtml(column, unit) {
    var blocks =
      column.blocks && column.blocks.length
        ? column.blocks
        : [{ rows: column.rows || [], unit: unit }];
    return (
      '<article class="xm-hm-podium"><h3>' +
      escapeHtml(column.title) +
      "</h3>" +
      blocks
        .map(function (block) {
          return podiumBodyHtml(block.rows, block.unit || unit, block.label);
        })
        .join("") +
      "</article>"
    );
  }
  function ladderHtml(ladder) {
    var unit = ladder.unit || "指数";
    return (
      '<section class="xm-hm-ladder" data-ladder="' +
      escapeHtml(ladder.key) +
      '"><h2 class="xm-hm-ladder-title">' +
      escapeHtml(ladder.title) +
      '</h2><div class="xm-hm-podiums">' +
      (ladder.columns || [])
        .map(function (column) {
          return podiumColumnHtml(column, unit);
        })
        .join("") +
      "</div></section>"
    );
  }
  var LIVE_CARD_KEYS = ["livePay", "roi", "livePaid", "feeHot", "feeCold", "liveAt"];
  function liveCardOrderFrom(keys) {
    var defs = LIVE_CARD_KEYS.slice();
    var seen = {};
    var out = [];
    (keys || []).forEach(function (key) {
      if (defs.indexOf(key) !== -1 && !seen[key]) {
        seen[key] = true;
        out.push(key);
      }
    });
    defs.forEach(function (key) {
      if (!seen[key]) {
        out.push(key);
      }
    });
    return out;
  }
  function liveCardOrder() {
    var saved = [];
    try {
      saved = JSON.parse(localStorage.getItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-card-order" : "xm-home-live-card-order") || "[]");
    } catch (_err) {
      saved = [];
    }
    if (Object.prototype.toString.call(saved) !== "[object Array]") {
      saved = [];
    }
    return liveCardOrderFrom(saved);
  }
  function saveLiveCardOrder(keys) {
    try {
      localStorage.setItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-card-order" : "xm-home-live-card-order", JSON.stringify(liveCardOrderFrom(keys)));
    } catch (_err) {}
  }
  function applyLiveCardMove(fromKey, toKey) {
    var seq = liveCardOrder();
    var from = seq.indexOf(fromKey);
    var to = seq.indexOf(toKey);
    if (from < 0 || to < 0 || from === to) {
      return seq;
    }
    seq.splice(from, 1);
    seq.splice(to, 0, fromKey);
    return seq;
  }
  function liveRowPadClamp(n) {
    var v = Number(n);
    if (!isFinite(v)) {
      return 10;
    }
    return Math.max(4, Math.min(20, Math.round(v)));
  }
  function liveRowPad() {
    try {
      var raw = localStorage.getItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-row" : "xm-home-live-row");
      if (raw == null || raw === "" || Number(raw) <= 4) {
        return 10;
      }
      return liveRowPadClamp(raw);
    } catch (_err) {
      return 10;
    }
  }
  function saveLiveRowPad(n) {
    try {
      localStorage.setItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-row" : "xm-home-live-row", String(liveRowPadClamp(n)));
    } catch (_err) {}
  }
  function applyLiveRowPad(root) {
    var box = root && root.querySelector("#xm-hm-live");
    if (box) {
      box.style.setProperty("--xm-hm-live-row", liveRowPad() + "px");
    }
  }
  function feePct(value) {
    var text = String(value == null ? "" : value);
    var n = asNum(text.replace(/%/g, ""));
    if (n == null) {
      return null;
    }
    if (!text.includes("%") && Math.abs(n) <= 1) {
      n = n * 100;
    }
    return n;
  }
  function parseFeeBound(raw) {
    if (raw == null || raw === "") {
      return null;
    }
    var n = Number(String(raw).replace(/%/g, ""));
    if (!isFinite(n)) {
      return null;
    }
    if (n > 0 && n <= 1) {
      n = n * 100;
    }
    return Math.max(0, Math.min(100, n));
  }
  function parseFeeRangeText(raw) {
    if (raw == null || raw === "") {
      return { lo: null, hi: null };
    }
    if (typeof raw === "object") {
      return {
        lo: parseFeeBound(raw.lo != null ? raw.lo : raw.min != null ? raw.min : raw.feeLo),
        hi: parseFeeBound(raw.hi != null ? raw.hi : raw.max != null ? raw.max : raw.feeHi)
      };
    }
    var s = String(raw).trim();
    var m = s.match(/(\d+(?:\.\d+)?)\s*%?\s*[-–~至到]\s*(\d+(?:\.\d+)?)/);
    if (m) {
      return { lo: parseFeeBound(m[1]), hi: parseFeeBound(m[2]) };
    }
    var n = parseFeeBound(s);
    return { lo: n, hi: n };
  }
  function scrapedFeeBook() {
    var keys = ["han-fee-targets", "shen-fee-targets", "shen-home-fee-targets"];
    var out = {};
    var i;
    var raw;
    var book;
    for (i = 0; i < keys.length; i += 1) {
      try {
        raw = JSON.parse(localStorage.getItem(keys[i]) || "{}");
      } catch (_err) {
        raw = {};
      }
      book = raw && raw.targets && typeof raw.targets === "object" ? raw.targets : raw;
      if (!book || typeof book !== "object") {
        continue;
      }
      Object.keys(book).forEach(function (name) {
        var range;
        if (!name || out[name]) {
          return;
        }
        range = parseFeeRangeText(book[name]);
        if (range.lo != null || range.hi != null) {
          out[name] = range;
        }
      });
    }
    return out;
  }
  function scrapedFeeRange(shop) {
    var book = scrapedFeeBook();
    var want;
    var names;
    var i;
    var n;
    if (shop && book[shop]) {
      return book[shop];
    }
    want = String(shop || "").replace(/\s+/g, "").toLowerCase();
    if (!want) {
      return { lo: null, hi: null };
    }
    names = Object.keys(book);
    for (i = 0; i < names.length; i += 1) {
      n = String(names[i] || "").replace(/\s+/g, "").toLowerCase();
      if (n === want) {
        return book[names[i]];
      }
    }
    return { lo: null, hi: null };
  }
  var feeGoalBook = {};
  // Serialize writes and retain unacknowledged edits until the server confirms them.
  function createFeeGoalSync(options) {
    var confirmed = {};
    var pending = Object.create(null);
    var ready = false;
    var busy = false;
    var stopped = false;
    var timer = 0;
    var message = "正在读取服务器费比设置…";
    var failed = false;
    var storageKey = "xm-home-fee-pending-v1";
    function stored() {
      try { return JSON.parse(options.storage.getItem(storageKey) || "{}"); } catch (_err) { return {}; }
    }
    function persist(shop, entry, revision) {
      try {
        var data = stored();
        if (entry) data[shop] = entry;
        else if (data[shop] && data[shop].revision === revision) delete data[shop];
        options.storage.setItem(storageKey, JSON.stringify(data));
      } catch (_err) {}
    }
    Object.keys(stored() || {}).forEach(function (shop) {
      var entry = stored()[shop];
      if (entry && entry.revision && shop !== "__proto__" && shop !== "constructor" && shop !== "prototype") pending[shop] = entry;
    });
    function emit() {
      var book = Object.assign({}, confirmed);
      Object.keys(pending).forEach(function (shop) {
        var entry = pending[shop];
        if (!entry.onlyIfMissing || !book[shop]) book[shop] = { set: true, lo: entry.lo, hi: entry.hi };
      });
      options.changed(book, message, failed);
    }
    function later(delay) {
      options.clearTimeout(timer);
      if (!stopped) timer = options.setTimeout(flush, delay);
    }
    function valid(data) { return data && data.ok && data.goals && typeof data.goals === "object"; }
    function queue(shop, lo, hi, onlyIfMissing) {
      if (!shop || shop === "__proto__" || shop === "constructor" || shop === "prototype") return;
      var current = pending[shop] || confirmed[shop];
      if (current && current.lo === lo && current.hi === hi && (!pending[shop] || !pending[shop].onlyIfMissing)) { emit(); return; }
      var entry = { lo: lo, hi: hi, onlyIfMissing: !!onlyIfMissing, revision: Date.now() + ":" + Math.random() };
      pending[shop] = entry;
      persist(shop, entry);
      message = "费比设置：等待自动保存…";
      failed = false;
      emit();
      later(450);
    }
    async function refresh() {
      if (busy || stopped) return;
      if (ready && Object.keys(pending).length) return flush();
      busy = true;
      try {
        var data = await options.request();
        if (!valid(data)) throw new Error("读取失败");
        confirmed = data.goals;
        ready = true;
        var legacy = options.legacy();
        Object.keys(legacy).forEach(function (shop) {
          if (!Object.prototype.hasOwnProperty.call(confirmed, shop) && !pending[shop]) {
            queue(shop, legacy[shop].lo, legacy[shop].hi, true);
          }
        });
        message = Object.keys(pending).length ? "费比设置：正在自动同步…" : "";
        failed = false;
      } catch (_err) {
        message = "费比设置读取失败，正在重试；未保存的修改会保留";
        failed = true;
      } finally {
        busy = false;
        emit();
        if (ready && Object.keys(pending).length && stopped) flush();
        else if (ready && Object.keys(pending).length) later(0);
        else later(failed ? 3000 : 30000);
      }
    }
    async function flush() {
      options.clearTimeout(timer);
      if (busy) return;
      if (!ready) return refresh();
      var shop = Object.keys(pending)[0];
      if (!shop) return refresh();
      var entry = pending[shop];
      busy = true;
      message = "费比设置：正在保存到服务器…";
      failed = false;
      emit();
      try {
        var data = await options.request({ shop: shop, lo: entry.lo, hi: entry.hi, onlyIfMissing: entry.onlyIfMissing });
        if (!valid(data) || !data.goals[shop]) throw new Error("保存失败");
        confirmed = data.goals;
        if (pending[shop] === entry) {
          delete pending[shop];
          persist(shop, null, entry.revision);
        }
        message = Object.keys(pending).length ? "费比设置：正在保存到服务器…" : "费比设置已保存到服务器";
      } catch (_err) {
        message = "费比设置尚未保存到服务器，正在重试；修改已暂存本机";
        failed = true;
      } finally {
        busy = false;
        emit();
        if (stopped && !failed && Object.keys(pending).length) flush();
        else later(failed ? 3000 : Object.keys(pending).length ? 0 : 30000);
      }
    }
    emit();
    return {
      start: refresh,
      edit: queue,
      flush: flush,
      refresh: refresh,
      stop: function () { stopped = true; options.clearTimeout(timer); if (Object.keys(pending).length) flush(); }
    };
  }
  function rememberFeeGoals(goals) {
    feeGoalBook = goals && typeof goals === "object" ? goals : {};
  }
  function savedFeeRange(row) {
    var shop = String((row && row.shop) || "").trim();
    var hit = shop ? feeGoalBook[shop] : null;
    if (!hit || !hit.set) {
      return null;
    }
    var lo = hit.lo == null ? null : hit.lo;
    var hi = hit.hi == null ? null : hit.hi;
    if (lo != null && hi != null && lo > hi) {
      return { lo: hi, hi: lo };
    }
    return { lo: lo, hi: hi };
  }
  function feeRangeOf(row) {
    var saved = savedFeeRange(row);
    if (saved) {
      return saved;
    }
    if (!row || typeof row !== "object") {
      return { lo: null, hi: null };
    }
    var lo = parseFeeBound(row.feeLo != null ? row.feeLo : row.feeMin != null ? row.feeMin : row.minFee);
    var hi = parseFeeBound(row.feeHi != null ? row.feeHi : row.feeMax != null ? row.feeMax : row.maxFee);
    var parsed;
    if (lo == null && hi == null) {
      parsed = parseFeeRangeText(row.feeGoal || row.feeRange || row.feeTarget || row["费比设置"]);
      lo = parsed.lo;
      hi = parsed.hi;
    }
    if (lo == null && hi == null) {
      parsed = scrapedFeeRange(row.shop);
      lo = parsed.lo;
      hi = parsed.hi;
    }
    if (lo != null && hi != null && lo > hi) {
      return { lo: hi, hi: lo };
    }
    return { lo: lo, hi: hi };
  }
  function feeMonitorOf(row) {
    if (row && row.pendingCollect) {
      return { label: "—", kind: "" };
    }
    var range = feeRangeOf(row);
    var cur = feePct(row && row.feeRate);
    if (range.lo == null && range.hi == null) {
      return { label: "未设目标", kind: "" };
    }
    if (cur == null) {
      return { label: "—", kind: "" };
    }
    if (range.hi != null && cur > range.hi) {
      return { label: "费比超标", kind: "hot" };
    }
    if (range.lo != null && cur < range.lo) {
      return { label: "加大付费", kind: "cold" };
    }
    return { label: "正常", kind: "ok" };
  }
  function feeShopCounts(shops) {
    var hot = 0;
    var cold = 0;
    (shops || []).forEach(function (row) {
      var kind = feeMonitorOf(row).kind;
      if (kind === "hot") {
        hot += 1;
      } else if (kind === "cold") {
        cold += 1;
      }
    });
    return { hot: hot, cold: cold };
  }
  function feePickShops(shops, pick) {
    if (pick !== "hot" && pick !== "cold") {
      return shops || [];
    }
    return (shops || []).filter(function (row) {
      return feeMonitorOf(row).kind === pick;
    });
  }
  function feeWarnText(row) {
    var range = feeRangeOf(row);
    if (feeMonitorOf(row).kind !== "hot") {
      return "";
    }
    return "费比监控：当前 " + Math.round(feePct(row && row.feeRate)) + "% 超过最高 " + Math.round(range.hi) + "%";
  }
  function feeWarnLabel(row) {
    return feeMonitorOf(row).label;
  }
  function feeMonitorClass(kind) {
    if (kind === "hot") {
      return " is-fee-warn is-fee-hot";
    }
    if (kind === "cold") {
      return " is-fee-cold";
    }
    return "";
  }
  function isHomeFormField(el) {
    return !!(el && el.closest && el.closest("input,select,textarea,button,a"));
  }
  function isFeeTyping(el) {
    return !!(el && el.closest && el.closest("input,textarea,select"));
  }
  function liveSearchDraft(root) {
    var el = root && root.querySelector ? root.querySelector("[data-live-filter=\"q\"]") : null;
    if (!el || document.activeElement !== el) {
      return null;
    }
    return { value: el.value, start: el.selectionStart, end: el.selectionEnd };
  }
  function restoreLiveSearchDraft(root, draft) {
    if (!root || !draft) {
      return;
    }
    var el = root.querySelector("[data-live-filter=\"q\"]");
    if (!el) {
      return;
    }
    el.value = draft.value;
    el.focus();
    try {
      if (typeof el.setSelectionRange === "function") {
        el.setSelectionRange(draft.start == null ? el.value.length : draft.start, draft.end == null ? el.value.length : draft.end);
      }
    } catch (_err) {}
  }
  function liveAtText(liveAt) {
    var raw = String(liveAt || "").trim();
    return raw || "—";
  }
  function parseLiveAt(raw) {
    var s = String(raw || "").trim();
    if (!s) {
      return NaN;
    }
    if (s.indexOf("T") !== -1 || /Z$|[+-]\d\d:\d\d$/.test(s)) {
      return Date.parse(s);
    }
    var m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2}):(\d{2})/);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - 288e5 : Date.parse(s);
  }
  function fmtShopAt(raw) {
    var t = parseLiveAt(raw);
    if (!Number.isFinite(t)) {
      return "";
    }
    var d = new Date(t + 288e5);
    function p(n) {
      n = String(n);
      return n.length < 2 ? "0" + n : n;
    }
    return d.getUTCFullYear() + "/" + (d.getUTCMonth() + 1) + "/" + d.getUTCDate() + " " + p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) + ":" + p(d.getUTCSeconds());
  }
  function feeBoundField(kind, shop, n) {
    var attr = kind === "lo" ? "data-fee-lo" : "data-fee-hi";
    return (
      '<input type="text" inputmode="decimal" maxlength="3" ' +
      attr +
      '="' +
      escapeHtml(shop || "") +
      '" value="' +
      (n == null ? "" : String(Math.round(n))) +
      '" aria-label="' +
      (kind === "lo" ? "费比下限" : "费比上限") +
      '" />'
    );
  }
  function feeGoalCellHtml(row) {
    var range = feeRangeOf(row);
    var shop = row && row.shop ? row.shop : "";
    return (
      '<span class="xm-hm-fee-edit">' +
      feeBoundField("lo", shop, range.lo) +
      "<i>–</i>" +
      feeBoundField("hi", shop, range.hi) +
      "</span>"
    );
  }
  function feeInputFocused() {
    var el = typeof document !== "undefined" ? document.activeElement : null;
    return !!(el && el.getAttribute && (el.getAttribute("data-fee-lo") != null || el.getAttribute("data-fee-hi") != null));
  }
  function liveFilter() {
    try {
      var raw = JSON.parse(localStorage.getItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-filter" : "xm-home-live-filter") || "{}");
      return {
        team: String((raw && raw.team) || "").trim(),
        shop: String((raw && raw.shop) || "").trim(),
        q: String((raw && raw.q) || "").trim(),
        link: String((raw && raw.link) || "").trim(),
        jzOk: String((raw && raw.jzOk) || "").trim(),
        paid: String((raw && raw.paid) || "").trim()
      };
    } catch (_err) {
      return { team: "", shop: "", q: "", link: "", jzOk: "", paid: "" };
    }
  }
  function saveLiveFilter(next) {
    try {
      localStorage.setItem(
        typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-filter" : "xm-home-live-filter",
        JSON.stringify({
          team: String((next && next.team) || "").trim(),
          shop: String((next && next.shop) || "").trim(),
          q: String((next && next.q) || "").trim(),
          link: String((next && next.link) || "").trim(),
          jzOk: String((next && next.jzOk) || "").trim(),
          paid: String((next && next.paid) || "").trim()
        })
      );
    } catch (_err) {}
  }
  function dutyTeamLabel(name) {
    var n = String(name || "").trim();
    return /团队$/.test(n) ? n : n + "团队";
  }
  function dutyTeamList(state) {
    var seen = {};
    var out = [];
    function add(team) {
      var name = String((team && team.name) || "").trim();
      if (!name || seen[name]) {
        return;
      }
      seen[name] = true;
      out.push({ name: name, shops: (team && team.shops) || [] });
    }
    ((state && state.teams) || []).forEach(add);
    ((state && state.chiefs) || []).forEach(add);
    return out;
  }
  function visibleDutyTeams(state, allShops) {
    var list = dutyTeamList(state);
    if (seesAllLiveShops(state && state.user)) {
      return list;
    }
    var allow = {};
    liveFilterShopNames(allShops).forEach(function (name) {
      allow[normShopName(name)] = true;
    });
    return list.filter(function (team) {
      return (team.shops || []).some(function (row) {
        return allow[normShopName(row && row.shop)];
      });
    });
  }
  function shopsInDutyTeam(state, teamName) {
    var map = {};
    dutyTeamList(state).forEach(function (team) {
      if (teamName && team.name !== teamName) {
        return;
      }
      (team.shops || []).forEach(function (row) {
        var n = normShopName(row && row.shop);
        if (n) {
          map[n] = true;
        }
      });
    });
    return map;
  }
  function livePickKeys(state, dutyKeys, pick) {
    var duty = dutyKeys === undefined ? liveDutyKeys(state) : dutyKeys;
    pick = pick || liveFilter();
    var names = null;
    if (pick.shop) {
      names = {};
      names[normShopName(pick.shop)] = true;
    } else if (pick.team) {
      names = shopsInDutyTeam(state, pick.team);
    }
    if (!names) {
      return duty;
    }
    var keys = {};
    var any = false;
    Object.keys(names).forEach(function (raw) {
      var name = normShopName(raw);
      if (!name) {
        return;
      }
      if (duty && !duty["name:" + name]) {
        return;
      }
      keys["name:" + name] = true;
      any = true;
    });
    return any ? keys : {};
  }
  function filterLiveShops(shops, state) {
    var pick = liveFilter();
    var teamMap = pick.team ? shopsInDutyTeam(state, pick.team) : null;
    var idle = (state && state.orgIdle) || {};
    var q = String(pick.q || "").toLowerCase();
    return (shops || []).filter(function (row) {
      var name = String((row && row.shop) || "").trim();
      if (idle[normShopName(name)]) {
        return false;
      }
      if (pick.shop && name !== pick.shop) {
        return false;
      }
      if (teamMap && !teamMap[normShopName(name)]) {
        return false;
      }
      if (q && name.toLowerCase().indexOf(q) < 0) {
        return false;
      }
      if (typeof liveScope !== "undefined" && liveScope === "live2") {
        var liveKind = liveLinkOf(row).kind;
        if (pick.link === "on" && liveKind !== "on" && !(liveKind === "ads" && row.online === true)) {
          return false;
        }
        if (pick.link === "off" && liveKind !== "off") {
          return false;
        }
        if (pick.paid === "no" && !(row && row.pendingCollect)) {
          return false;
        }
      } else {
        if (pick.link === "on" && liveLinkOf(row).kind !== "on") {
          return false;
        }
        if (pick.link === "off" && liveLinkOf(row).kind !== "off") {
          return false;
        }
        if (pick.paid === "no" ? row && row.paidIn : !(row && row.paidIn)) {
          return false;
        }
      }
      return true;
    });
  }
  function liveFilterShopNames(allShops) {
    var names = [];
    var seen = {};
    (allShops || []).forEach(function (row) {
      var name = String((row && row.shop) || "").trim();
      if (!name || seen[name]) {
        return;
      }
      seen[name] = true;
      names.push(name);
    });
    return names;
  }
  function liveFilterValue(pick) {
    if (pick && pick.shop) {
      return "shop:" + pick.shop;
    }
    if (pick && pick.team) {
      return "team:" + pick.team;
    }
    return "";
  }
  function parseLiveFilterValue(raw) {
    var v = String(raw || "");
    if (v.indexOf("shop:") === 0) {
      return { team: "", shop: v.slice(5) };
    }
    if (v.indexOf("team:") === 0) {
      return { team: v.slice(5), shop: "" };
    }
    return { team: "", shop: "" };
  }
  function liveFilterOption(value, label, selected) {
    return (
      '<option value="' +
      escapeHtml(value) +
      '"' +
      (selected ? " selected" : "") +
      ">" +
      escapeHtml(label) +
      "</option>"
    );
  }
  function liveFilterHtml(allShops, state) {
    var pick = liveFilter();
    var cur = liveFilterValue(pick);
    var teams = visibleDutyTeams(state, allShops);
    var shops = liveFilterShopNames(allShops);
    return (
      '<div class="xm-hm-live-filter">' +
      '<div class="xm-hm-live-filter-left">' +
      '<strong class="xm-hm-live-filter-lab">店铺列表</strong>' +
      '<span class="xm-hm-live-filter-box"><select data-live-filter="pick">' +
      liveFilterOption("", "责权归属", !cur) +
      (teams.length
        ? '<optgroup label="责权团队">' +
          teams
            .map(function (team) {
              return liveFilterOption("team:" + team.name, dutyTeamLabel(team.name), cur === "team:" + team.name);
            })
            .join("") +
          "</optgroup>"
        : "") +
      (shops.length
        ? '<optgroup label="店铺">' +
          shops
            .map(function (name) {
              return liveFilterOption("shop:" + name, name, cur === "shop:" + name);
            })
            .join("") +
          "</optgroup>"
        : "") +
      "</select></span></div>" +
      '<div class="xm-hm-live-filter-right">' +
      '<span class="xm-hm-live-at">更新时间 ' +
      escapeHtml(liveAtText(state && state.liveAt)) +
      "</span>" +
      '<button type="button" class="xm-hm-live-heads" data-live-heads>表头设置</button>' +
      '<button type="button" class="xm-hm-live-refresh" data-connect-jingmai>连接京麦</button>' +
      '<button type="button" class="xm-hm-live-refresh" data-refresh-live' +
      (liveRefreshing ? " disabled" : "") +
      ">" +
      (liveRefreshing ? "刷新中…" : "刷新") +
      "</button></div></div>"
    );
  }
  function live2NeedsManualLogin(row) {
    return row && row.loginExpired === true && (row.loginNeedsHuman === true || !(row.loginRetryAt > 0));
  }
  function live2NeedHtml(allShops, state) {
    var records = state && state.live2Pack && state.live2Pack.records;
    var count = (records || allShops || []).filter(live2NeedsManualLogin).length;
    if (!count) {
      return "";
    }
    return '<span class="xm-hm-live-need">' + count + " 家需要重新登录</span>";
  }
  function live2FilterHtml(allShops, state) {
    var pick = liveFilter();
    var cur = liveFilterValue(pick);
    var teams = visibleDutyTeams(state, allShops);
    var updatedAt = allShops.length && state && state.live2Pack && state.live2Pack.updatedAt;
    var shops = liveFilterShopNames(allShops);
    return (
      '<div class="xm-hm-live-filter">' +
      '<div class="xm-hm-live-filter-left">' +
      '<strong class="xm-hm-live-filter-lab">店铺列表</strong>' +
      '<span class="xm-hm-live-filter-box"><select data-live-filter="pick">' +
      liveFilterOption("", "责权归属", !cur) +
      (teams.length
        ? '<optgroup label="责权团队">' +
          teams
            .map(function (team) {
              return liveFilterOption("team:" + team.name, dutyTeamLabel(team.name), cur === "team:" + team.name);
            })
            .join("") +
          "</optgroup>"
        : "") +
      (shops.length
        ? '<optgroup label="店铺">' +
          shops
            .map(function (name) {
              return liveFilterOption("shop:" + name, name, cur === "shop:" + name);
            })
            .join("") +
          "</optgroup>"
        : "") +
      "</select></span></div>" +
      '<div class="xm-hm-live-filter-right">' +
      '<span class="xm-hm-live-at">更新时间 ' + escapeHtml(updatedAt || "—") + "</span>" +
      live2NeedHtml(allShops, state) +
      '<button type="button" class="xm-hm-live-heads" data-live-heads>表头设置</button>' +
      '<button type="button" class="xm-hm-live-refresh" data-connect-live2 title="选择需要重新登录京麦的店铺">连接京麦</button>' +
      '<button type="button" class="xm-hm-live-refresh" data-refresh-live2>刷新</button></div></div>'
    );
  }
  function liveChipHtml(key, value, label, on) {
    return (
      '<button class="xm-hm-live-chip' +
      (on ? " is-on" : "") +
      '" data-live-chip="' +
      escapeHtml(key) +
      '" data-live-chip-val="' +
      escapeHtml(value) +
      '">' +
      escapeHtml(label) +
      "</button>"
    );
  }
  function liveSearchHtml() {
    var pick = liveFilter();
    return (
      '<div class="xm-hm-live-search">' +
      '<div class="xm-hm-live-chips">' +
      liveChipHtml("link", "on", "在线", pick.link === "on") +
      liveChipHtml("link", "off", "掉线", pick.link === "off") +
      liveChipHtml("paid", "no", "未接入店铺", pick.paid === "no") +
      "</div>" +
      '<input type="search" data-live-filter="q" placeholder="搜索店铺" value="' +
      escapeHtml(pick.q || "") +
      '" /></div>'
    );
  }
  function pickLiveCards(cards) {
    var map = {};
    (cards || []).forEach(function (card) {
      if (card && card.key) map[card.key] = card;
    });
    var blank = blankLive().cards;
    return liveCardOrder().map(function (key) {
      return map[key] || blank.filter(function (card) { return card.key === key; })[0];
    }).filter(Boolean);
  }
  function readChart(chart, fallback) {
    var src = chart || {};
    var base = fallback || {};
    return {
      label: src.label || base.label,
      value: src.value != null ? src.value : base.value,
      delta: src.delta != null ? src.delta : base.delta,
      yesterday: src.yesterday && src.yesterday.length ? src.yesterday : base.yesterday,
      today: src.today && src.today.length ? src.today : src.spark && src.spark.length ? src.spark : base.today,
      yesterdayHour: src.yesterdayHour && src.yesterdayHour.length ? src.yesterdayHour : base.yesterdayHour || [],
      todayHour: src.todayHour && src.todayHour.length ? src.todayHour : base.todayHour || [],
      hours: src.hours || base.hours || 0,
      unit: src.unit || base.unit || "",
      lineMode: src.lineMode || base.lineMode || "",
      key: src.key || base.key || "",
      yestText: src.yestText != null && src.yestText !== "" ? src.yestText : base.yestText || "—"
    };
  }
  function hourX(i, slots) {
    return 10 + (i / Math.max((Number(slots) || 24) - 1, 1)) * 620;
  }
  function toHalfIncrements(hourly) {
    var out = [];
    (hourly || []).forEach(function (n) {
      var v = Number(n) || 0;
      out.push(v / 2);
      out.push(v / 2);
    });
    return out;
  }
  function halfTipLabel(i) {
    var minutes = (Number(i) + 1) * 30;
    var h = Math.floor(minutes / 60);
    var m = minutes % 60;
    if (!h) {
      return "0:30";
    }
    return m ? h + ":30" : String(h);
  }
  function hourFromEvent(svg, event, slots) {
    if (!svg || !event) {
      return 0;
    }
    var box = svg.getBoundingClientRect();
    var x = ((event.clientX - box.left) / (box.width || 1)) * 640;
    var i = Math.round(((x - 10) / 620) * Math.max((slots || 24) - 1, 1));
    if (i < 0) {
      return 0;
    }
    if (i > (slots || 24) - 1) {
      return (slots || 24) - 1;
    }
    return i;
  }
  function homeLiveAxis(minimum, maximum, yAt, height, slots, rate, hasData) {
    var values = "";
    var grid = "";
    if (hasData) {
      var format = new Intl.NumberFormat("zh-CN", rate
        ? { style: "percent", maximumFractionDigits: 1 }
        : { notation: "compact", maximumFractionDigits: 1 });
      var targetStep = (maximum - minimum) / 4;
      var magnitude = Math.pow(10, Math.floor(Math.log10(targetStep)));
      var step = [1, 2, 2.5, 5, 10].find(function (candidate) { return candidate * magnitude >= targetStep; }) * magnitude;
      for (var tick = Math.floor(maximum / step + 1e-9); tick >= Math.ceil(minimum / step - 1e-9); tick--) {
        var y = yAt(tick * step);
        values += '<span style="top:' + (y / height * 100).toFixed(4) + '%">' + escapeHtml(format.format(tick * step)) + '</span>';
        grid += '<line class="xm-hm-dashboard-grid' + (tick === 0 ? ' is-zero' : '') +
          '" x1="10" x2="630" y1="' + y + '" y2="' + y + '"></line>';
      }
    }
    var hours = [0, 6, 12, 18, 23].map(function (hour) {
      var x = hourX(slots === 48 ? hour * 2 + 1 : hour, slots);
      return '<span style="left:' + (x / 640 * 100).toFixed(4) + '%">' + hour + '</span>';
    }).join("");
    return {
      values: '<div class="xm-hm-dashboard-axis-values" aria-hidden="true">' + values + '</div>',
      hours: '<div class="xm-hm-dashboard-axis-hours" aria-hidden="true">' + hours + '</div>',
      grid: grid
    };
  }
  function compareLineHtml(chart, dashboard) {
    var width = 640;
    var height = Number(chart && chart.height) > 160 ? Number(chart.height) : 184;
    var padTop = 12;
    var padBot = 22;
    var yest = (chart && chart.yesterday) || [];
    var today = (chart && chart.today) || [];
    var slots = Number(chart && chart.hours) > 2 ? Number(chart.hours) : Math.max(yest.length, today.length, 2);
    var max = 1;
    yest.concat(today).forEach(function (n) {
      var v = Number(n) || 0;
      if (v > max) {
        max = v;
      }
    });
    var lo = chart && chart.band ? 0.25 : 0;
    var hi = chart && chart.band ? 0.65 : max;
    function yAt(n) {
      return height - padBot - (((Number(n) || 0) - lo) / (hi - lo || 1)) * (height - padTop - padBot);
    }
    function pts(list) {
      return list
        .map(function (n, i) {
          return hourX(i, slots).toFixed(1) + "," + yAt(n).toFixed(1);
        })
        .join(" ");
    }
    function lines(list, color, areaId) {
      if (!chart || !chart.preserveGaps) return list.length ? '<polyline fill="none" stroke="' + color + '" stroke-width="2.2" points="' + pts(list) + '"></polyline>' : "";
      var output = [], run = [];
      function flush() {
        if (run.length === 1) output.push('<circle cx="' + run[0][0] + '" cy="' + run[0][1] + '" r="2" fill="' + color + '"></circle>');
        if (run.length > 1) {
          var points = run.map(function (p) { return p.join(","); }).join(" ");
          if (areaId) {
            var baseline = height - padBot;
            output.push('<polygon class="xm-hm-dashboard-area" fill="url(#' + areaId + ')" points="' + points + " " +
              run[run.length - 1][0] + "," + baseline + " " + run[0][0] + "," + baseline + '"></polygon>');
          }
          output.push('<polyline fill="none" stroke="' + color + '" stroke-width="2.2" points="' + points + '"></polyline>');
        }
        run = [];
      }
      list.forEach(function (n, i) {
        if (n == null || n === "" || !Number.isFinite(Number(n))) { flush(); return; }
        run.push([hourX(i, slots).toFixed(1), yAt(n).toFixed(1)]);
      });
      flush();
      return output.join("");
    }
    function axis() {
      if (slots !== 24 && slots !== 48) {
        return "";
      }
      var out = [];
      for (var h = 1; h <= 24; h += 1) {
        out.push(
          '<text x="' +
            hourX(slots === 48 ? h * 2 - 1 : h - 1, slots).toFixed(1) +
            '" y="' +
            (height - 5) +
            '" text-anchor="middle" fill="#8c8c8c" font-size="8">' +
            (chart && chart.hourStart === 0 ? h - 1 : h) +
            "</text>"
        );
      }
      return out.join("");
    }
    var scale = dashboard ? homeLiveAxis(lo, hi, yAt, height, slots, dashboard.unit === "rate",
      yest.concat(today).some(function (value) { return value != null && value !== "" && Number.isFinite(Number(value)); })) : null;
    var areaId = dashboard ? "xm-hm-dashboard-area-" + escapeHtml(dashboard.key) : "";
    var svg = (
      '<svg class="xm-hm-line" viewBox="0 0 ' +
      width +
      " " +
      height +
      '" preserveAspectRatio="none">' +
      (scale ? '<defs><linearGradient id="' + areaId + '" x1="0%" x2="0%" y1="0%" y2="100%">' +
        '<stop offset="0%" stop-opacity=".28"></stop><stop offset="100%" stop-opacity=".02"></stop>' +
        '</linearGradient></defs><g aria-hidden="true">' + scale.grid + '</g>' : '') +
      lines(yest, "#91caff") +
      lines(today, "#ffa39e", areaId) +
      (slots === 24 || slots === 48
        ? '<line class="xm-hm-line-guide" x1="0" y1="' +
          padTop +
          '" x2="0" y2="' +
          (height - padBot) +
          '" stroke="#c0c4cc" stroke-dasharray="3 3" visibility="hidden"></line>'
        : "") +
      (scale ? "" : axis()) +
      "</svg>"
    );
    return scale ? '<div class="xm-hm-dashboard-plot">' + scale.values + svg + scale.hours + '</div>' : svg;
  }
  function lineChartOf(chart) {
    if (chart && chart.serverHistory) return { yesterday: chart.yesterday, today: chart.today,
      hours: 24, height: 128, hourStart: 0, preserveGaps: true };
    var yestHour = (chart && chart.yesterdayHour) || [];
    var todayHour = (chart && chart.todayHour) || [];
    var hasHour = yestHour.length > 2 || todayHour.length > 2;
    var flat = (chart && chart.lineMode) === "flat" || (chart && chart.unit) === "rate";
    if (!hasHour) {
      return halfSalesChart(chart);
    }
    return {
      yesterday: flat ? yestHour : cumHours(yestHour),
      today: flat ? todayHour : cumHours(todayHour),
      hours: 24,
      noDots: true,
      height: 128,
      band: flat ? 1 : 0
    };
  }
  function halfSalesChart(chart) {
    var yestHour = (chart && chart.yesterdayHour) || [];
    var todayHour = (chart && chart.todayHour) || [];
    var hasHalf = yestHour.length > 2 || todayHour.length > 2;
    return {
      yesterday: hasHalf ? cumHours(toHalfIncrements(yestHour)) : (chart && chart.yesterday) || [],
      today: hasHalf ? cumHours(toHalfIncrements(todayHour)) : (chart && chart.today) || [],
      hours: hasHalf ? 48 : Number(chart && chart.hours) || 0,
      noDots: true,
      height: 128
    };
  }
  function hoursAttr(hours) {
    return Number(hours) === 48 || Number(hours) === 24 ? ' data-hours="' + hours + '"' : "";
  }
  function liveChartHtml(chart, hourlyHover, dashboard) {
    var delta = chart && chart.delta;
    var hasDelta = delta != null && delta !== "";
    var n = hasDelta ? Number(delta) || 0 : 0;
    var unit = (chart && chart.unit) || "";
    var kind = (chart && chart.key) || (unit === "rate" ? "fee" : "sales");
    var line = lineChartOf(chart);
    if (Number(line.hours) !== 48) {
      line.hours = 24;
    }
    if (hourlyHover) line.hourStart = 0;
    var trendCls = !hasDelta ? "" : n > 0 ? " is-up" : n < 0 ? " is-down" : "";
    var trendText = !hasDelta
      ? "环比 —"
      : n > 0
        ? "环比 ↗ 上升 " + Math.round(Math.abs(n)) + "%"
        : n < 0
          ? "环比 ↘ 下降 " + Math.round(Math.abs(n)) + "%"
          : "环比 0%";
    if (chart && chart.comparisonStatus) trendText = chart.comparisonStatus;
    else if (chart && chart.comparisonEmpty) trendText = "环比 待采集";
    else if (chart && chart.zeroBaseline) trendText = "环比 昨日为0";
    else if (chart && chart.referenceComparison) trendText = trendText.replace("环比", "参考环比");
    var value = chart && chart.value != null && chart.value !== "" ? chart.value : "—";
    var note = chart.serverHistory ? chart.comparisonNote || "服务器历史 · 按已采集店铺汇总 · 悬停查看覆盖数" : "";
    if (dashboard && note) {
      var parts = note.split(" · ");
      var sameShops = parts[0].match(/^环比按相同(\d+)家店铺计算，今日\s+(.+)$/);
      if (sameShops && sameShops[2] === String(value)) parts.shift();
      else if (sameShops) parts[0] = "同口径 " + sameShops[1] + " 家 · 今日 " + sameShops[2];
      note = parts.join(" · ");
    }
    return (
      '<article class="xm-hm-chart" data-chart="' +
      kind +
      '"' +
      (unit ? ' data-unit="' + unit + '"' : "") +
      hoursAttr(line.hours) +
      (hourlyHover ? ' data-hourly-values="' + escapeHtml(JSON.stringify({ yesterday: line.yesterday, today: line.today, unit: unit,
        coverage: chart.coverage, label: unit === "rate" ? "已采集店铺费比" : kind === "spend" ? "已采集店铺累计推广花费" : "已采集店铺累计成交金额" })) + '"' : '') +
      '><div class="xm-hm-card-head"><span>' +
      escapeHtml((chart && chart.label) || "实时指标") +
      '</span><span class="xm-hm-legs"><i class="is-yest"></i>昨天<i class="is-today"></i>今天</span></div><div class="xm-hm-index-num"' +
      (dashboard && value === "—" ? ' data-empty' : '') + '>' +
      escapeHtml(value) +
      '</div>' + (dashboard ? '<div class="xm-hm-dashboard-comparison">' : '') +
      '<div class="xm-hm-yest-now">' + escapeHtml(chart.yestLabel || (chart.serverHistory ? "昨日同段" : "昨天")) + " " +
      escapeHtml((chart && chart.yestText) || "—") +
      (chart.comparisonCoverage ? ' <span>（' + chart.comparisonCoverage.count + '/' + chart.comparisonCoverage.total + '家）</span>' : "") +
      "</div>" +
      '<div class="xm-hm-trend' +
      trendCls +
      '">' +
      trendText +
      "</div>" +
      (dashboard ? "</div>" : "") +
      compareLineHtml(line, dashboard ? { key: kind, unit: unit } : null) +
      (note ? '<div class="xm-hm-line-caption">' + escapeHtml(note) + '</div>' : "") +
      "</article>"
    );
  }
  var LIVE_CORE_HEADS = [
    { key: "rank", label: "排名", w: "56px" },
    { key: "shop", label: "店铺名称", w: "16%" },
    { key: "liveAmount", label: "实时成交金额" },
    { key: "paidAmount", label: "实时付费金额" },
    { key: "roi", label: "实时付费ROI" },
    { key: "paidDeal", label: "实时付费成交额" },
    { key: "feeRate", label: "实时费比" },
    { key: "feeWarn", label: "费比监控", w: "120px" },
    { key: "feeGoal", label: "费比设置", w: "148px" },
    { key: "liveAt", label: "更新时间", w: "150px" },
    { key: "liveOn", label: "登录状态", w: "88px" }
  ];
  var LIVE_EXTRA_HEADS = [
    { key: "jzAccount", label: "京准通主账户ID", extra: true, w: "140px" },
    { key: "jzSpend", label: "京准通花费", extra: true },
    { key: "jzPaidOrders", label: "京准通付费订单数", extra: true },
    { key: "jzPaidRoi", label: "京准通付费投产比", extra: true },
    { key: "jzPaidCvr", label: "京准通付费转化率", extra: true },
    { key: "jzCpc", label: "京准通平均点击成本", extra: true },
    { key: "jzDeal", label: "京麦成交金额", extra: true },
    { key: "jzClicks", label: "京准通点击数", extra: true },
    { key: "jzCtr", label: "京准通点击率", extra: true },
    { key: "jzOrderAmt", label: "京准通总订单金额", extra: true },
    { key: "jzRealFee", label: "真实费比", extra: true }
  ];
  var LIVE_SHOP_HEADS = LIVE_CORE_HEADS.concat(LIVE_EXTRA_HEADS);
  var LIVE_LOCK_HEADS = { rank: true, shop: true };
  function extraHeadKeys() {
    return LIVE_EXTRA_HEADS.map(function (col) {
      return col.key;
    });
  }
  function liveHiddenHeads() {
    try {
      var stored = localStorage.getItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-head-hide" : "xm-home-live-head-hide");
      if (stored == null) {
        return extraHeadKeys();
      }
      var raw = JSON.parse(stored || "[]");
      if (Object.prototype.toString.call(raw) === "[object Array]") {
        return raw.filter(function (key) {
          return key && !LIVE_LOCK_HEADS[key];
        });
      }
    } catch (_err) {}
    return extraHeadKeys();
  }
  function saveLiveHiddenHeads(keys) {
    try {
      localStorage.setItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-head-hide" : "xm-home-live-head-hide", JSON.stringify(keys || []));
    } catch (_err) {}
  }
  function liveHeadToggleList() {
    return LIVE_SHOP_HEADS.filter(function (col) {
      return col && !LIVE_LOCK_HEADS[col.key];
    });
  }
  function liveTableMinW() {
    return Math.max(1280, liveCols().length * 118);
  }
  var livePicked = {};
  var liveFeePick = "";
  function liveColMap() {
    var map = {};
    LIVE_SHOP_HEADS.forEach(function (col) {
      map[col.key] = col;
    });
    return map;
  }
  function liveHeadKeys() {
    var map = liveColMap();
    var keys = LIVE_SHOP_HEADS.map(function (col) {
      return col.key;
    });
    try {
      var saved = JSON.parse(localStorage.getItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-head-order" : "xm-home-live-head-order") || "[]");
      if (Object.prototype.toString.call(saved) === "[object Array]" && saved.length) {
        var next = [];
        saved.forEach(function (key) {
          if (map[key] && next.indexOf(key) < 0) {
            next.push(key);
          }
        });
        keys.forEach(function (key) {
          if (next.indexOf(key) < 0) {
            next.push(key);
          }
        });
        var rankAt = next.indexOf("rank");
        if (rankAt > 0) {
          next.splice(rankAt, 1);
          next.unshift("rank");
        }
        return next;
      }
    } catch (_err) {}
    return keys;
  }
  function saveLiveHeadOrder(keys) {
    try {
      localStorage.setItem(typeof liveScope !== "undefined" && liveScope === "live2" ? "xm-home-live2-head-order" : "xm-home-live-head-order", JSON.stringify(keys || liveHeadKeys()));
    } catch (_err) {}
  }
  function applyLiveHeadMove(fromKey, toKey) {
    var seq = liveHeadKeys();
    if (fromKey === "rank" || toKey === "rank") {
      return seq;
    }
    var from = seq.indexOf(fromKey);
    var to = seq.indexOf(toKey);
    if (from < 0 || to < 0 || from === to) {
      return seq;
    }
    seq.splice(from, 1);
    seq.splice(to, 0, fromKey);
    return seq;
  }
  function liveCols() {
    var map = liveColMap();
    var hide = liveHiddenHeads();
    return liveHeadKeys()
      .map(function (key) {
        return map[key];
      })
      .filter(function (col) {
        return col && hide.indexOf(col.key) === -1;
      });
  }
  function liveRowPicked(shop) {
    return !!livePicked[String(shop || "")];
  }
  function markLiveRowPicked(shop) {
    var key = String(shop || "");
    if (key) {
      livePicked[key] = true;
    }
  }
  function toggleLiveRowPicked(shop) {
    var key = String(shop || "");
    if (!key) {
      return false;
    }
    if (livePicked[key]) {
      delete livePicked[key];
      return false;
    }
    livePicked[key] = true;
    return true;
  }
  function clearLiveRowPicked() {
    livePicked = {};
  }
  function liveColgroupHtml() {
    return (
      "<colgroup>" +
      liveCols().map(function (col) {
        return col.w ? '<col style="width:' + col.w + '" />' : "<col />";
      }).join("") +
      "</colgroup>"
    );
  }
  function liveTheadHtml() {
    return (
      "<thead><tr>" +
      liveCols().map(function (col) {
        return (
          '<th data-live-col="' +
          escapeHtml(col.key) +
          '"><span>' +
          escapeHtml(col.label) +
          "</span></th>"
        );
      }).join("") +
      "</tr></thead>"
    );
  }
  var liveBoardSlot = "";
  function fiveMinuteStamp(stamp) {
    var match = String(stamp || "").match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})[ T](\d{1,2}):(\d{2})/);
    if (!match) {
      return "";
    }
    var minute = Math.floor(Number(match[5]) / 5) * 5;
    function pad(value) {
      value = String(value);
      return value.length < 2 ? "0" + value : value;
    }
    return match[1] + "/" + pad(match[2]) + "/" + pad(match[3]) + " " + pad(match[4]) + ":" + pad(minute);
  }
  function liveSlotOf(rows) {
    var latest = "";
    (rows || []).forEach(function (row) {
      if (row && row.online === true && row.capturedAt > latest) {
        latest = row.capturedAt;
      }
    });
    if (!latest) {
      (rows || []).forEach(function (row) {
        if (row && row.capturedAt > latest) {
          latest = row.capturedAt;
        }
      });
    }
    return fiveMinuteStamp(latest);
  }
  function liveLinkOf(row) {
    /* home channel health */
    if (row && row.dataUnavailable && !row.loginExpired && !row.offline) return { label: "平台缺数", kind: "warn" };
    if (row && row.partialData && !row.loginExpired && !row.offline) {
      if (row.dealFailed) return { label: "成交异常", kind: "warn" };
      if (row.adsFailed) return { label: "广告异常", kind: "ads" };
    }
    if (typeof liveScope !== "undefined" && liveScope === "live2") {
      if (row && row.platformLimited === true && !row.loginExpired) {
        return { label: row.platformLimitSource === "browser_identity" || row.platformLimitSource === "legacy_identity"
          ? "身份核验受限" : "采集受限", kind: "limit" };
      }
      if (row && row.pendingCollect) {
        return { label: "待接入", kind: "wait" };
      }
      if (row && row.loginExpired === true) {
        return { label: "掉线", kind: "off" };
      }
      if (row && row.offline === true) {
        return { label: "掉线", kind: "off" };
      }
      if (row && row.online === true) {
        if (row.adsFailed === true) {
          return { label: "在线·广告异常", kind: "ads" };
        }
        return { label: "在线", kind: "on" };
      }
      if (row && row.pendingUpdate) {
        return { label: "待更新", kind: "stale" };
      }
      return { label: "", kind: "" };
    }
    if (row && row.pendingUpdate) {
      return { label: "待更新", kind: "stale" };
    }
    if (row && row.pendingCollect) {
      return { label: "待接入", kind: "wait" };
    }
    if (row && row.online === true) {
      if (row.adsFailed === true) {
        return { label: "在线·广告异常", kind: "ads" };
      }
      return { label: "在线", kind: "on" };
    }
    if (row && row.loginExpired === true) {
      return { label: "掉线", kind: "off" };
    }
    if (row && row.adsFailed === true) {
      return { label: "广告异常", kind: "ads" };
    }
    if (row && row.offline === true) {
      return { label: "采集异常", kind: "warn" };
    }
    return { label: "", kind: "" };
  }
  function liveShopCellHtml(col, row, index, liveAt) {
    var shop = row && row.shop;
    var mon = feeMonitorOf(row);
    var key = col && col.key;
    if (key === "rank") {
      return '<td class="xm-hm-num">' + rankMark(index) + "</td>";
    }
    if (key === "shop") {
      return "<td>" + escapeHtml(shop) + "</td>";
    }
    if (key === "liveAmount") {
      if (liveScope === "live2") return live2SalesCellHtml(row);
      return '<td class="xm-hm-num">' + escapeHtml(row.liveAmount == null ? "—" : row.liveAmount) + "</td>";
    }
    if (key === "paidAmount") {
      var spend = typeof row.paidAmount === "number" ? fmtSpend(row.paidAmount) : row.paidAmount;
      return '<td class="xm-hm-num">' + escapeHtml(spend == null ? "—" : spend) + "</td>";
    }
    if (key === "roi") {
      return '<td class="xm-hm-num">' + escapeHtml(row.roi == null ? "—" : row.roi) + "</td>";
    }
    if (key === "paidDeal") {
      return '<td class="xm-hm-num">' + escapeHtml(row.paidDeal == null ? "—" : row.paidDeal) + "</td>";
    }
    if (key === "feeRate") {
      return (
        '<td class="xm-hm-num' +
        feeMonitorClass(mon.kind) +
        '">' +
        escapeHtml(row.feeRate == null ? "—" : row.feeRate) +
        "</td>"
      );
    }
    if (key === "feeWarn") {
      return (
        '<td class="xm-hm-num' +
        feeMonitorClass(mon.kind) +
        '">' +
        escapeHtml(mon.label) +
        "</td>"
      );
    }
    if (key === "feeGoal") {
      return '<td class="xm-hm-num">' + feeGoalCellHtml(row) + "</td>";
    }
    if (key === "liveAt") {
      if (typeof liveScope !== "undefined" && liveScope === "live2") {
        var times = "成交更新：" + (row.dealCapturedAt || "未成功") + "；广告更新：" + (row.adsCapturedAt || "未成功");
        if (row.checkedAt) times += "；最近检查：" + row.checkedAt;
        return '<td class="xm-hm-num" title="' + escapeHtml(times) + '">' + escapeHtml(row && row.capturedAt ? row.capturedAt : "—") + "</td>";
      }
      var ownAt = row && (row.capturedAt || row.ingestedAt || row.liveAt);
      return '<td class="xm-hm-num">' + escapeHtml(ownAt && liveBoardSlot ? liveBoardSlot : "—") + "</td>";
    }
    if (key === "liveOn") {
      var link = liveLinkOf(row);
      if (link.kind === "limit") {
        var retryAt = Number(row.platformRetryAt);
        var next = Number.isFinite(retryAt) && retryAt > Date.now()
          ? "最早 " + new Intl.DateTimeFormat("zh-CN", {
            timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
          }).format(retryAt) + " 重试"
          : "等待下一轮重试";
        var detail = (row.offlineReason || "京东限制了服务器采集请求") + "；" + next;
        if (row.checkedAt) detail += "；最近检查 " + row.checkedAt;
        if (row.capturedAt) detail += "；保留 " + row.capturedAt + " 的采集数据";
        var verify = link.label === "身份核验受限"
          ? '<button type="button" class="xm-hm-login-link is-relogin" data-live-login="' +
            escapeHtml(shop) + '" title="打开服务器京麦窗口，核对店铺ID">核对店铺</button>'
          : "";
        return '<td class="xm-hm-num is-fee-warm" title="' + escapeHtml(detail) + '">' +
          '<span class="xm-hm-login-cell"><span>' + escapeHtml(link.label) + '</span>' + verify + '</span>' +
          '<br><small>' + escapeHtml(next) + '</small></td>';
      }
      if (link.kind === "off") {
        var reason = row && row.offlineReason ? String(row.offlineReason) : "";
        if (typeof liveScope !== "undefined" && liveScope === "live2" && row && row.loginExpired === true) {
          if (!live2NeedsManualLogin(row)) {
            return '<td class="xm-hm-num is-fee-warm"><span class="xm-hm-login-cell"><span title="' +
              escapeHtml(reason || "后台会自动重试登录") + '">自动重登</span><button type="button" class="xm-hm-login-link is-relogin" data-live-login="' +
              escapeHtml(shop) + '">重新登录</button></span></td>';
          }
          var verification = row.loginNeedsHuman === true && reason.indexOf("京东要求完成登录验证") === 0;
          return (
            '<td class="xm-hm-num is-fee-hot"><span class="xm-hm-login-cell"><button type="button" class="xm-hm-login-link" title="' +
            escapeHtml(reason || "登录已失效，请重新登录") +
            '">掉线</button><button type="button" class="xm-hm-login-link is-relogin" data-live-login="' +
            escapeHtml(shop) +
            '" title="账号和密码会填好，登录由你来点">' +
            (verification ? "完成验证" : "重新登录") + '</button></span></td>'
          );
        }
        return (
          '<td class="xm-hm-num is-fee-hot"><button type="button" class="xm-hm-login-link" data-live-login="' +
          escapeHtml(shop) +
          '"' +
          (reason ? ' title="' + escapeHtml(reason) + '"' : "") +
          ">掉线</button></td>"
        );
      }
      if (link.kind === "stale") {
        if (typeof liveScope !== "undefined" && liveScope === "live2") {
          return (
            '<td class="xm-hm-num is-fee-warm"><button type="button" class="xm-hm-login-link" data-live-login="' +
            escapeHtml(shop) +
            '" title="登录已失效，或这一轮没采完。点开后账号和密码会填好，登录由你来点">待更新</button></td>'
          );
        }
        return '<td class="xm-hm-num is-fee-warm" title="这一轮到截止时间还没采完，沿用今天最近一次成功的数据">' + escapeHtml(link.label) + "</td>";
      }
      if (link.kind === "wait") {
        if (typeof liveScope !== "undefined" && liveScope === "live2") {
          return (
            '<td class="xm-hm-num"><button type="button" class="xm-hm-login-link is-wait" data-live-login="' +
            escapeHtml(shop) +
            '" title="打开京麦登录页，账号和密码会填好，登录由你来点">待接入</button></td>'
          );
        }
        return '<td class="xm-hm-num" title="采集功能待接入">待接入</td>';
      }
      if (link.kind === "ads" || link.kind === "warn") {
        var tip = (row && (row.dataUnavailable || row.platformLimited ? row.offlineReason : row.dealReason || row.adsReason || row.offlineReason)) || link.label;
        return (
          '<td class="xm-hm-num is-fee-warm" title="' +
          escapeHtml(tip) +
          '">' +
          escapeHtml(link.label) +
          "</td>"
        );
      }
      if (!link.label) {
        if (typeof liveScope !== "undefined" && liveScope === "live2") {
          return '<td class="xm-hm-num">—</td>';
        }
        return "<td></td>";
      }
      return '<td class="xm-hm-num is-fee-cold">' + escapeHtml(link.label) + "</td>";
    }
    if (key && String(key).indexOf("jz") === 0) {
      return '<td class="xm-hm-num">' + escapeHtml(row[key] == null || row[key] === "" ? "—" : row[key]) + "</td>";
    }
    return "<td>—</td>";
  }
  function liveShopRowHtml(row, index, liveAt) {
    var shop = row && row.shop;
    return (
      '<tr class="xm-hm-live-row' +
      (liveRowPicked(shop) ? " is-picked" : "") +
      '" data-live-shop="' +
      escapeHtml(shop) +
      '">' +
      liveCols()
        .map(function (col) {
          return liveShopCellHtml(col, row, index, liveAt);
        })
        .join("") +
      "</tr>"
    );
  }
  function liveCardHtml(card, pick, dashboard) {
    var on = (card.key === "feeHot" && pick === "hot") || (card.key === "feeCold" && pick === "cold");
    var filter = dashboard && (card.key === "feeHot" || card.key === "feeCold");
    return (
      '<article class="xm-hm-card' +
      (on ? " is-on" : "") +
      '" data-card="' +
      escapeHtml(card.key) +
      '"' + (dashboard && card.key === "feeHot" && Number(card.value) > 0 ? ' data-has-warnings' : '') +
      '><div class="xm-hm-card-head"><span>' +
      escapeHtml(card.label) +
      '</span></div>' +
      (filter ? '<button type="button" class="xm-hm-dashboard-filter" aria-pressed="' + on + '" aria-label="' +
        escapeHtml((on ? "清除筛选 · " : "筛选店铺 · ") + card.label) + '">' + (on ? "清除筛选" : "筛选店铺") + '</button>' : '') +
      '<div class="xm-hm-value"' + (dashboard && card.value === "—" ? ' data-empty' : '') + '>' +
      escapeHtml(card.value) +
      "</div>" +
      (card.extra ? '<div class="xm-hm-trend">' + escapeHtml(card.extra) + "</div>" : "") +
      "</article>"
    );
  }
  function liveDashboardCss() {
    return `
#xm-hm.is-live2:has(.xm-hm-live-dashboard) { background: #f2f5fb; }
html[data-theme="dark"] #xm-hm.is-live2:has(.xm-hm-live-dashboard) { background: #152238; }
#xm-hm-live:has(.xm-hm-live-dashboard) { gap: 10px; }
#xm-hm-live:has(.xm-hm-live-dashboard) .xm-hm-live-filter {
  margin: 0;
  flex-wrap: wrap;
  gap: 6px 12px;
}
#xm-hm-live:has(.xm-hm-live-dashboard) .xm-hm-live-filter-right { gap: 8px; flex-wrap: wrap; }
#xm-hm-live:has(.xm-hm-live-dashboard) [data-refresh-live2] {
  min-height: 32px;
  padding: 4px 11px;
  border: 1px solid var(--xm-primary);
  border-radius: 7px;
  background: var(--xm-primary);
  color: var(--xm-card);
  font-size: 13px;
  font-weight: 650;
  line-height: 20px;
}
#xm-hm-live:has(.xm-hm-live-dashboard) [data-refresh-live2]:enabled:hover { background: var(--xm-primary-deep); }
html[data-theme="dark"] #xm-hm-live .xm-hm-dashboard-status strong[data-ready] { color: #91dfb7; }
#xm-hm-live .xm-hm-live-dashboard {
  --live-ink: #12233d;
  --live-muted: #4e607b;
  --live-paper: #fff;
  --live-soft: #e7eef9;
  --live-line: #dce5f0;
  --live-accent: #174eb7;
  --live-warning: #a1414f;
  --live-today: #de6658;
  --live-yesterday: #538dcc;
  --live-paid: #264e8a;
  --live-roi: #1e5b7d;
  --live-shops: #365d85;
  --live-figures: "Segoe UI Variable Display", "Segoe UI", "Microsoft YaHei UI", sans-serif;
  --live-dashboard-columns: minmax(0,1.4fr) repeat(2,minmax(0,1fr));
  --live-dashboard-column-gap: 10px;
  display: grid;
  gap: 12px;
  min-width: 0;
  margin-top: 5px;
  color: var(--live-ink);
}
html[data-theme="dark"] #xm-hm-live .xm-hm-live-dashboard {
  --live-ink: #edf4ff;
  --live-muted: #bbcee8;
  --live-paper: #1b2c43;
  --live-soft: #20334d;
  --live-line: #365073;
  --live-accent: #a2c6ff;
  --live-warning: #ffb3b0;
  --live-paid: #a2b5cd;
  --live-roi: #9ec2c7;
  --live-shops: #a8b9cb;
}
#xm-hm-live .xm-hm-live-dashboard {
  .xm-hm-dashboard-heading, .xm-hm-dashboard-meta, .xm-hm-dashboard-legend, .xm-hm-dashboard-status {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
  }
  .xm-hm-dashboard-heading { justify-content: space-between; gap: 6px 12px; }
  .xm-hm-dashboard-heading h2 { margin: 0; font-size: 17px; line-height: 1.35; }
  .xm-hm-dashboard-meta {
    gap: 6px 12px;
    color: var(--live-muted);
    font-size: 12px;
  }
  .xm-hm-dashboard-legend { gap: 12px; padding-right: 11px; border-right: 1px solid var(--live-line); }
  .xm-hm-dashboard-legend span { display: inline-flex; align-items: center; gap: 5px; }
  .xm-hm-dashboard-legend span::before { content: ""; width: 16px; border-top: 2px solid var(--live-today); }
  .xm-hm-dashboard-legend span + span::before { border-top: 2px dashed var(--live-yesterday); }
  .xm-hm-dashboard-status { gap: 6px; }
  .xm-hm-dashboard-status strong {
    padding: 2px 6px;
    border-radius: 4px;
    background: var(--live-soft);
    color: var(--live-accent);
    font-size: 11px;
  }
  .xm-hm-dashboard-status strong[data-ready] { background: #14885b1c; color: #166d4c; }
  .xm-hm-live-charts, .xm-hm-live-cards {
    grid-template-columns: var(--live-dashboard-columns);
    column-gap: var(--live-dashboard-column-gap);
  }
  .xm-hm-live-charts {
    display: grid;
    row-gap: 3px;
    margin: 0;
  }
  .xm-hm-chart {
    --live-axis: var(--live-muted);
    display: grid;
    grid-row: span 5;
    grid-template-rows: subgrid;
    grid-template-areas: "head" "figure" "comparison" "plot" "note";
    min-width: 0;
    padding: 10px 13px 7px;
    border: 1px solid var(--live-line);
    border-radius: 14px;
    background: var(--live-paper);
    box-shadow: none;
    color: var(--live-ink);
  }
  .xm-hm-chart[data-chart="jingmai"] {
    border-color: transparent;
    box-shadow: 0 4px 12px #14294921;
  }
  html[data-theme="dark"] & .xm-hm-chart[data-chart="fee"] {
    background: color-mix(in srgb,var(--live-soft) 38%,var(--live-paper));
  }
  html[data-theme="dark"] & .xm-hm-chart[data-chart="jingmai"] {
    --live-ink: #f8fbff;
    --live-muted: #c0d6f5;
    --live-line: #b9d3ff44;
    --live-axis: #d4e2fa;
    background: radial-gradient(ellipse at 92% 0,#285187 0,transparent 61%),#112956;
  }
  .xm-hm-card-head { grid-area: head; min-width: 0; min-height: 20px; }
  .xm-hm-chart .xm-hm-card-head > span:first-child { color: var(--live-ink); font-size: 15px; font-weight: 700; }
  .xm-hm-legs { display: none; }
  .xm-hm-index-num {
    grid-area: figure;
    align-self: baseline;
    justify-self: start;
    min-width: 0;
    margin: 0;
    color: #1677ff;
    font: 700 38px/1 var(--live-figures);
    font-variant-numeric: tabular-nums;
    letter-spacing: -.045em;
    overflow-wrap: anywhere;
  }
  .xm-hm-chart[data-chart="jingmai"] .xm-hm-index-num { font-size: 46px; }
  html[data-theme="dark"] & .xm-hm-chart[data-chart="jingmai"] .xm-hm-index-num { color: #d8efff; }
  html[data-theme="dark"] & .xm-hm-chart[data-chart="spend"] .xm-hm-index-num { color: #a1b6d7; }
  html[data-theme="dark"] & .xm-hm-chart[data-chart="fee"] .xm-hm-index-num { color: #9fc1c9; }
  .xm-hm-chart:not([data-unit="rate"]) .xm-hm-index-num:not([data-empty])::after,
  .xm-hm-dashboard-delivery [data-card="livePay"] .xm-hm-value:not([data-empty])::after {
    content: "元";
    margin-inline-start: 5px;
    color: var(--live-muted);
    -webkit-text-fill-color: var(--live-muted);
    font: 600 13px/1.2 var(--live-figures);
    letter-spacing: normal;
  }
  .xm-hm-dashboard-comparison {
    grid-area: comparison;
    display: flex;
    align-items: baseline;
    gap: 3px 9px;
    flex-wrap: wrap;
    min-width: 0;
  }
  .xm-hm-dashboard-comparison :is(.xm-hm-yest-now,.xm-hm-trend) {
    margin: 0;
    color: var(--live-axis);
    font-size: 13px;
    line-height: 1.45;
  }
  .xm-hm-dashboard-comparison .xm-hm-trend {
    padding-inline: 4px;
    border-radius: 4px;
    background: color-mix(in srgb,currentColor 9%,transparent);
    font-weight: 620;
  }
  .xm-hm-line-caption {
    grid-area: note;
    margin: 0;
    color: var(--live-axis);
    font-size: 13px;
    line-height: 1.4;
  }
  .xm-hm-dashboard-plot {
    grid-area: plot;
    display: grid;
    grid-template: "values plot" 82px ". hours" 16px / 38px minmax(0,1fr);
    column-gap: 5px;
    align-self: center;
    min-width: 0;
    margin-top: 2px;
  }
  .xm-hm-dashboard-plot .xm-hm-line {
    grid-area: plot;
    display: block;
    width: 100%;
    min-width: 0;
    height: 82px;
    margin: 0;
  }
  .xm-hm-dashboard-axis-hours, .xm-hm-dashboard-axis-values {
    position: relative;
    color: var(--live-axis);
    font: 560 12px/1.2 var(--live-figures);
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .xm-hm-dashboard-axis-hours { grid-area: hours; }
  .xm-hm-dashboard-axis-values { grid-area: values; }
  .xm-hm-dashboard-axis-hours span { position: absolute; transform: translateX(-50%); }
  .xm-hm-dashboard-axis-values span { position: absolute; right: 0; transform: translateY(-50%); white-space: nowrap; }
  .xm-hm-dashboard-grid {
    stroke: var(--live-line);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
    pointer-events: none;
  }
  .xm-hm-dashboard-grid.is-zero { stroke: color-mix(in srgb,var(--live-axis) 48%,transparent); }
  .xm-hm-dashboard-area { pointer-events: none; }
  .xm-hm-dashboard-plot stop { stop-color: var(--live-today); }
  .xm-hm-line [stroke="#ffa39e"] { stroke: var(--live-today); stroke-width: 2.35; vector-effect: non-scaling-stroke; }
  .xm-hm-line [fill="#ffa39e"] { fill: var(--live-today); }
  .xm-hm-line [stroke="#91caff"] {
    stroke: var(--live-yesterday);
    stroke-width: 1.5;
    stroke-dasharray: 5 5;
    vector-effect: non-scaling-stroke;
  }
  .xm-hm-line [fill="#91caff"] { fill: var(--live-yesterday); }

  .xm-hm-live-cards { row-gap: 4px; }
  .xm-hm-live-cards > section {
    display: grid;
    grid-row: span 3;
    grid-template-rows: subgrid;
    min-width: 0;
    padding: 8px 11px 9px;
    border: 1px solid var(--live-line);
    border-radius: 13px;
    background: var(--live-paper);
  }
  .xm-hm-live-cards .xm-hm-dashboard-delivery { background: linear-gradient(110deg,var(--live-soft),var(--live-paper)); }
  .xm-hm-live-cards .xm-hm-dashboard-shops { grid-column: 2 / -1; }
  .xm-hm-live-cards section > header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 3px 8px;
  }
  .xm-hm-live-cards h3 { margin: 0; font-size: 15px; line-height: 1.4; }
  .xm-hm-dashboard-time { color: var(--live-muted); font-size: 13px; }
  .xm-hm-dashboard-values {
    display: grid;
    grid-row: 2 / span 2;
    grid-template-rows: subgrid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0,1fr);
    gap: 4px 7px;
  }
  .xm-hm-dashboard-values > .xm-hm-card {
    display: grid;
    grid-row: 1 / span 2;
    grid-template-rows: subgrid;
    grid-template-areas: "label action" "value value";
    grid-template-columns: minmax(0,1fr) auto;
    align-items: baseline;
    min-width: 0;
    min-height: 0;
    gap: 2px 7px;
    padding: 5px 8px;
    background: var(--live-soft);
    border: 1px solid transparent;
    border-radius: 9px;
    box-shadow: none;
    text-align: start;
  }
  .xm-hm-dashboard-values .xm-hm-card-head {
    grid-area: label;
    justify-content: start;
  }
  .xm-hm-dashboard-values .xm-hm-card-head span { color: var(--live-muted); font-size: 13px; text-align: start; }
  .xm-hm-dashboard-values .xm-hm-value {
    grid-area: value;
    justify-self: start;
    margin: 0;
    color: var(--live-shops);
    font: 690 26px/1.05 var(--live-figures);
    letter-spacing: -.025em;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .xm-hm-dashboard-delivery .xm-hm-dashboard-values { column-gap: 0; border-top: 1px solid var(--live-line); }
  .xm-hm-dashboard-delivery .xm-hm-card { padding-inline-start: 0; border-radius: 0; background: transparent; }
  .xm-hm-dashboard-delivery .xm-hm-card + .xm-hm-card { padding-inline-start: 14px; border-inline-start-color: var(--live-line); }
  .xm-hm-dashboard-delivery [data-card="livePay"] .xm-hm-value { color: var(--live-paid); }
  .xm-hm-dashboard-delivery [data-card="roi"] .xm-hm-value { color: var(--live-roi); }
  .xm-hm-dashboard-shops [data-has-warnings] {
    border-color: color-mix(in srgb,var(--live-warning) 30%,transparent);
    background: color-mix(in srgb,var(--live-warning) 9%,var(--live-paper));
  }
  .xm-hm-dashboard-shops [data-has-warnings] :is(.xm-hm-value,.xm-hm-dashboard-filter) { color: var(--live-warning); }
  .xm-hm-dashboard-shops .xm-hm-card.is-on { border-color: var(--live-accent); }
  .xm-hm-dashboard-filter {
    grid-area: action;
    padding: 0 1px 2px;
    border: 0;
    border-bottom: 1px solid transparent;
    color: var(--live-accent);
    background: transparent;
    font: 640 12px/1.3 var(--live-figures);
    cursor: pointer;
  }
  .xm-hm-dashboard-filter::after { content: "›" / ""; margin-inline-start: 3px; }
  .xm-hm-dashboard-filter:hover { border-bottom-color: currentColor; }
  .xm-hm-dashboard-filter:focus-visible { outline: 2px solid var(--live-accent); outline-offset: 2px; }
}
@supports (background-clip: text) {
  @media (forced-colors: none) {
    html[data-theme="dark"] #xm-hm-live .xm-hm-live-dashboard .xm-hm-chart[data-chart="jingmai"] .xm-hm-index-num:not([data-empty]) {
      background-image: linear-gradient(180deg,#f5fdff 7%,#baefff 44%,#69caff 95%);
      background-clip: text;
      color: transparent;
      -webkit-text-fill-color: transparent;
    }
  }
}
.xm-hm-line-tip.is-dashboard i.is-yest { background: #538dcc; }
.xm-hm-line-tip.is-dashboard i.is-today { background: #de6658; }
@media (max-width: 875px) {
  #xm-hm-live .xm-hm-live-dashboard .xm-hm-live-charts { grid-template-columns: repeat(2,minmax(0,1fr)); }
  #xm-hm-live .xm-hm-live-dashboard .xm-hm-chart[data-chart="jingmai"] { grid-column: 1 / -1; }
  #xm-hm-live .xm-hm-live-dashboard .xm-hm-live-cards { grid-template-columns: minmax(0,1fr); }
  #xm-hm-live .xm-hm-live-dashboard .xm-hm-live-cards .xm-hm-dashboard-shops { grid-column: auto; }
}

`;
  }
  function cssText() {
    return (
      "html:has(#xm-hm),html:has(#xm-hm) body{height:100%!important;max-height:100%!important;overflow:hidden!important}" +
      ".xm-shell{height:100vh!important;max-height:100vh!important;min-height:0!important;overflow:hidden!important}" +
      ".xm-main{min-height:0!important;overflow:hidden!important;flex:1 1 auto!important}" +
      ".xm-content,#xm-content{min-height:0!important;flex:1 1 auto!important;overflow:auto!important}" +
      ".xm-hm{position:relative;display:block;box-sizing:border-box;min-height:min-content;height:auto;max-height:none;padding:10px 12px 24px;color:var(--xm-ink);overflow:visible}" +
      ".xm-hm-bar{position:relative;display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:10px;padding:0 2px;margin-bottom:12px;background:transparent;border:0;border-bottom:1px solid #e4e7ed}" +
      ".xm-hm-views{display:flex;align-items:stretch;gap:0;flex-wrap:wrap;background:transparent}" +
      ".xm-hm-views button{border:0;border-bottom:2px solid transparent;background:transparent;color:#303133;padding:12px 20px;min-height:40px;border-radius:0;margin-bottom:-1px;cursor:pointer;font-size:14px;line-height:22px;-webkit-user-select:none;user-select:none}" +
      ".xm-hm-views button:hover{color:var(--xm-primary)}" +
      ".xm-hm-views button.is-on{background:transparent;border-bottom-color:var(--xm-primary);color:var(--xm-primary);font-weight:500}" +
      ".xm-hm-views button[hidden]{display:none}" +
      ".xm-hm-set{border:0;background:transparent;color:var(--xm-primary);padding:6px 10px;border-radius:6px;cursor:pointer;font-size:13px;-webkit-user-select:none;user-select:none}" +
      ".xm-hm-ranges{display:flex;flex-wrap:wrap;align-items:center;gap:6px}" +
      ".xm-hm-ranges button{border:1px solid var(--xm-line);background:var(--xm-card);color:var(--xm-ink);padding:5px 10px;border-radius:4px;cursor:pointer;font-size:12px;-webkit-user-select:none;user-select:none}" +
      ".xm-hm-ranges button.is-on{background:var(--xm-primary);border-color:var(--xm-primary);color:#fff}" +
      ".xm-hm-datewrap{position:relative}" +
      ".xm-hm-dates{display:inline-flex;align-items:center;gap:8px;min-width:248px;height:32px;padding:0 10px 0 12px;border:1px solid #dcdfe6;background:#fff;color:#303133;border-radius:20px;cursor:pointer;font-size:13px;line-height:1}" +
      ".xm-hm-dates-ico,.xm-hm-dates-clear{color:#c0c4cc}" +
      ".xm-hm-dates-text{flex:1 1 auto;text-align:left;white-space:nowrap}" +
      ".xm-hm-dates-clear{border:0;background:transparent;padding:0;width:16px;height:16px;border-radius:50%;cursor:pointer;align-items:center;justify-content:center}" +
      ".xm-hm-cal{position:absolute;top:calc(100% + 10px);right:0;z-index:8;width:646px;max-width:min(646px,calc(100vw - 24px));background:#fff;border-radius:4px;box-shadow:0 2px 12px rgba(0,0,0,.12);padding:8px 8px 12px}" +
      ".xm-hm-cal[hidden]{display:none}" +
      ".xm-hm-cal-months{display:flex}" +
      ".xm-hm-cal-month{flex:1 1 50%;min-width:0;padding:4px 12px 0}" +
      ".xm-hm-cal-month + .xm-hm-cal-month{border-left:1px solid #ebeef5}" +
      ".xm-hm-cal-caption{display:grid;grid-template-columns:56px 1fr 56px;align-items:center;min-height:32px;margin:0 0 4px;color:#303133}" +
      ".xm-hm-cal-caption strong{text-align:center;font-size:16px;font-weight:500}" +
      ".xm-hm-cal-nav{display:flex;align-items:center;gap:2px}" +
      ".xm-hm-cal-nav.is-end{justify-content:flex-end}" +
      ".xm-hm-cal-nav button{border:0;background:transparent;color:#303133;width:22px;height:22px;padding:0;cursor:pointer;font-size:13px;line-height:1}" +
      ".xm-hm-cal-week,.xm-hm-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));text-align:center}" +
      ".xm-hm-cal-week{color:#606266;font-size:12px;padding:6px 0}" +
      ".xm-hm-cal-grid button{border:0;background:transparent;width:32px;height:32px;margin:2px auto;border-radius:50%;font-size:12px;color:#606266;cursor:pointer}" +
      ".xm-hm-cal-grid button.is-other{color:#c0c4cc}" +
      ".xm-hm-cal-grid button.is-in{background:#fde2e2;border-radius:0;width:100%}" +
      ".xm-hm-cal-grid button.is-today{color:#f56c6c}" +
      ".xm-hm-cal-grid button.is-start,.xm-hm-cal-grid button.is-end{background:#f56c6c;color:#fff;border-radius:50%;width:32px}" +
      ".xm-hm-cal-grid button:disabled,.xm-hm-cal-grid button.is-off{color:#c0c4cc;opacity:.7;cursor:not-allowed}" +
      ".xm-hm-cal-hint{margin:8px 12px 0;color:#909399;font-size:12px;line-height:1.4}" +
      ".xm-hm-card-head .xm-hm-help{cursor:help;position:relative;z-index:2;width:18px;height:18px;border:1px solid var(--xm-line);border-radius:50%;background:transparent;padding:0;margin:0;font:inherit;font-size:11px;line-height:1;color:var(--xm-muted);display:inline-flex;align-items:center;justify-content:center}" +
      ".xm-hm-tip{position:fixed;z-index:9;display:none;box-sizing:border-box;width:max-content;max-width:360px;padding:10px 12px;background:var(--xm-card);border:1px solid var(--xm-line);border-radius:8px;color:var(--xm-ink);font-size:12px;line-height:1.6;white-space:pre-wrap;pointer-events:none}" +
      ".xm-hm-tip.is-on{display:block}" +
      ".xm-hm-body{position:relative;display:flex;flex-direction:column;gap:12px;overflow:visible}" +
      ".xm-hm.is-live .xm-hm-kpis-shell,.xm-hm.is-live2 .xm-hm-kpis-shell,.xm-hm.is-board .xm-hm-kpis-shell,.xm-hm.is-team .xm-hm-kpis-shell,.xm-hm.is-overview .xm-hm-kpis-shell,.xm-hm.is-week .xm-hm-kpis-shell,.xm-hm.is-live .xm-hm-set,.xm-hm.is-live2 .xm-hm-set,.xm-hm.is-board .xm-hm-set,.xm-hm.is-live .xm-hm-ranges,.xm-hm.is-live2 .xm-hm-ranges,.xm-hm.is-week .xm-hm-ranges{display:none}" +
      ".xm-hm-live[hidden],.xm-hm-board[hidden],.xm-hm-teams[hidden],.xm-hm-week[hidden]{display:none}" +
      ".xm-hm-week-dialog{box-sizing:border-box;width:min(1180px,94vw);max-height:90vh;padding:0;border:1px solid #dbe3ef;border-radius:16px;background:var(--xm-card,#fff);color:var(--xm-text,#16253d);box-shadow:0 20px 80px #12233c40;font:14px 'Microsoft YaHei',sans-serif}.xm-hm-week-dialog[open]{display:flex;flex-direction:column;overflow:hidden}.xm-hm-week-dialog [hidden]{display:none!important}.xm-hm-week-dialog::backdrop{background:#132c4b66}.xm-hm-week-dialog *{box-sizing:border-box}.xm-hm-week-dialog>header{flex-shrink:0;position:sticky;top:0;z-index:10;display:flex;align-items:center;justify-content:space-between;padding:20px 26px;border-bottom:1px solid #e3e9f2;background:var(--xm-card,#fff)}.xm-hm-week-dialog h2{margin:5px 0 0;font-size:21px}.xm-hm-week-dialog small{color:#64748b;font-size:12px}.xm-hm-week-dialog [data-dialog-content]{padding:24px;overflow:auto;min-height:0}.xm-hm-week-dialog button,.xm-hm-week-dialog a{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid #2673df;background:#2673df;color:white;border-radius:7px;padding:9px 14px;cursor:pointer;text-decoration:none;font-size:13px}.xm-hm-week-dialog button:disabled{opacity:.55;cursor:wait}.xm-hm-week-dialog button.is-secondary,.xm-hm-week-dialog a{background:var(--xm-card,#fff);color:#2673df;border-color:#c7d8ed}.xm-hm-week-dialog [data-dialog-close]{font-size:25px;border:0;background:transparent;color:#64748b;padding:0 6px}.xm-hm-week-dialog label{display:flex;flex-direction:column;gap:7px;font-size:13px;font-weight:500}.xm-hm-week-dialog input{font:inherit;width:100%;min-width:0;padding:10px;border:1px solid #ced9e6;border-radius:7px;color:inherit;background:var(--xm-card,#fff)}.xm-hm-week-dialog p{line-height:1.6;color:#63738b;font-size:13px}.xm-hm-week-account{background:#edf5ff;border:1px solid #d3e6ff;border-radius:10px;padding:18px;display:flex;align-items:center;gap:14px;flex-wrap:wrap;color:#16253d}.xm-hm-week-account>div{flex:1;min-width:240px}.xm-hm-week-account p{margin:6px 0}.xm-hm-week-account [hidden]{display:none}.xm-hm-week-account-label{max-width:500px;margin:20px 0}.xm-hm-week-config-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}.xm-hm-week-config-grid>section{padding:20px;border:1px solid #dbe3ef;border-radius:10px;min-width:0}.xm-hm-week-config-grid h3{margin:0 0 18px}.xm-hm-week-config-grid label{margin-bottom:16px}.xm-hm-week-config-grid details{border-top:1px solid #e3e9f2;padding-top:14px}.xm-hm-week-config-grid summary{cursor:pointer;color:#2673df}.xm-hm-week-range-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}.xm-hm-week-dialog .xm-hm-week-check{display:flex;flex-direction:row;align-items:flex-start;font-size:12px;line-height:1.6;font-weight:400}.xm-hm-week-check input{width:16px;height:16px;flex:none}.xm-hm-week-notice{padding:12px 15px;background:#eef7f2;border-radius:7px;color:#236341!important}.xm-hm-week-notice.is-error{background:#fff1ef;color:#b63222!important}.xm-hm-week-dialog footer{display:flex;gap:12px;justify-content:flex-end;margin-top:18px}.xm-hm-week-history-filter{display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap;margin-bottom:20px}.xm-hm-week-history-filter p{flex:1;min-width:200px;margin:0 0 5px}.xm-hm-week-history-list{display:flex;flex-direction:column;gap:12px}.xm-hm-week-history-list article{display:flex;justify-content:space-between;align-items:center;gap:16px;border:1px solid #dbe3ef;padding:18px;border-radius:10px;flex-wrap:wrap}.xm-hm-week-history-list p{margin:8px 0}.xm-hm-week-history-actions{display:flex;gap:8px;flex-wrap:wrap}.xm-hm-week-status{font-size:12px;background:#fff4dc;color:#925d0a;padding:4px 8px;border-radius:5px}.xm-hm-week-status.is-sent{background:#e6f5ec;color:#237647}.xm-hm-week-empty{text-align:center;padding:65px 20px;border:1px dashed #ccd8e7;border-radius:12px;background:#f8fafc;color:#16253d}.xm-hm-week-empty b{font-size:18px}.xm-hm-week-history-preview{overflow:auto;max-height:55vh;border:1px solid #dbe3ef;border-radius:8px;padding:12px}.xm-hm-week-history-preview img{max-width:none;width:1900px;height:auto}.xm-hm-week-history-preview .xm-hm-week-bar{display:none}.xm-hm-week-history-preview .xm-hm-week-head{position:static}.xm-hm-week-history-preview .xm-hm-week-team{margin-bottom:20px}@media(max-width:720px){.xm-hm-week-config-grid{grid-template-columns:1fr}.xm-hm-week-dialog [data-dialog-content]{padding:16px}.xm-hm-week-dialog>header{padding:16px}}" +
      ".xm-hm-week-ding-tabs{display:flex;gap:10px;margin:20px 0;flex-wrap:wrap}.xm-hm-week-ding-tabs button[aria-selected=false]{background:var(--xm-card,#fff);color:#426080;border-color:#d3deeb}.xm-hm-week-dialog select,.xm-hm-week-dialog textarea{font:inherit;width:100%;min-width:0;padding:10px;border:1px solid #ced9e6;border-radius:7px;color:inherit;background:var(--xm-card,#fff)}.xm-hm-week-dialog textarea{resize:vertical}.xm-hm-week-dialog [data-ding-panel]>.xm-hm-week-config-grid{max-width:960px}.xm-hm-week-dialog [data-ding-manual],.xm-hm-week-dialog [data-ding-reuse]{grid-column:1/-1}.xm-hm-week-dialog [data-ding-panel] label{min-width:0}.xm-hm-week-form-actions{display:flex;gap:12px;flex-wrap:wrap;margin:20px 0 12px}.xm-hm-week-ding-choices{display:flex;flex-direction:column;gap:12px;margin:24px 0}.xm-hm-week-ding-choices label{flex-direction:row;align-items:flex-start;padding:16px;border:1px solid #d3deeb;border-radius:10px}.xm-hm-week-ding-choices input{width:18px;flex:none;margin-top:3px}.xm-hm-week-ding-choices small{display:block;line-height:1.7;margin-top:6px;overflow-wrap:anywhere}.xm-hm-week-ding-choices label:has(input:checked){background:#edf5ff;border-color:#2673df}@media(max-width:720px){.xm-hm-week-ding-tabs{gap:6px}.xm-hm-week-ding-tabs button{flex:1;min-width:85px;padding:9px 7px}}" +
      ".xm-hm-week{display:flex;flex-direction:column;gap:12px}" +
      ".xm-hm-week-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;justify-content:space-between}" +
      ".xm-hm-week-bar h2{margin:0;font-size:18px}" +
      ".xm-hm-week-bar p{margin:0;color:var(--xm-muted);font-size:12px;flex:1 1 240px}" +
      ".xm-hm-week-bar span{display:flex;flex-wrap:wrap;gap:8px;align-items:center}" +
      ".xm-hm-week-bar input{height:32px;min-width:220px;border:1px solid var(--xm-line);border-radius:6px;padding:0 8px;font-size:12px}" +
      ".xm-hm-week-bar button{border:0;background:var(--xm-primary);color:#fff;border-radius:6px;height:32px;padding:0 12px;cursor:pointer;font-size:13px}" +
      ".xm-hm-week-bar button.is-ghost{background:transparent;color:var(--xm-primary)}" +
      ".xm-hm-week-bar button:disabled{opacity:.55;cursor:wait}" +
      ".xm-hm-week-dialog.is-columns{width:min(720px,94vw)}" +
      ".xm-hm-week-dialog.is-columns [data-column-count]{margin:0 0 12px}" +
      ".xm-hm-week-column-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:12px;max-height:52vh;overflow:auto;padding:4px 8px 4px 0}" +
      ".xm-hm-week-column-list fieldset{min-width:0;margin:0;padding:6px 12px 8px;border:1px solid var(--xm-line,#dbe3ef);border-radius:8px}" +
      ".xm-hm-week-column-list legend{padding:0 4px}" +
      ".xm-hm-week-column-list .xm-hm-week-check{align-items:center;gap:8px;padding:4px 0;cursor:pointer}" +
      ".xm-hm-week-column-list legend .xm-hm-week-check{font-weight:700}" +
      ".xm-hm-week-column-list input[type=checkbox]{margin:0;accent-color:var(--xm-primary,#2673df)}" +
      ".xm-hm-week-dialog.is-columns [data-column-reset]{margin-right:auto}" +
      "@media(max-width:550px){.xm-hm-week-column-list{grid-template-columns:1fr}}" +
      ".xm-hm-week-team{border:1px solid #e4e7ed;border-radius:10px;overflow:auto;background:#fff;isolation:isolate}" +
      ".xm-hm-week-sync{padding:8px 10px;font-size:12px;color:var(--xm-muted);background:#f1f6ff;position:sticky;left:0;z-index:3}" +
      ".xm-hm-week-summary{display:flex;gap:20px;align-items:center;flex-wrap:wrap;min-height:36px;padding:6px 10px;background:#fff6c2;font-size:12px;position:sticky;left:0;z-index:3}" +
      ".xm-hm-week-summary span{white-space:nowrap}.xm-hm-week-summary strong{margin-left:6px}" +
      ".xm-hm-week-head{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:8px 10px;background:#ffc000;font-weight:700;position:sticky;left:0;z-index:3}" +
      ".xm-hm-week-kpis{display:flex;flex-wrap:wrap;gap:10px;font-size:12px;font-weight:600}" +
      ".xm-hm-week-kpis b{font-size:16px;margin-left:4px}" +
      ".xm-hm-week-table{border-collapse:separate;border-spacing:0;font-size:11px;table-layout:fixed}" +
      ".xm-hm-week-table th,.xm-hm-week-table td{box-sizing:border-box;border:1px solid #333;padding:3px 4px;text-align:center;vertical-align:middle;background:#fff;overflow:hidden}" +
      ".xm-hm-week-table th{height:52px;font-weight:700;line-height:14px}" +
      ".xm-hm-week-label{display:flex;align-items:center;justify-content:center;height:44px;max-height:44px;overflow:hidden;word-break:break-all}" +
      ".xm-hm-week-table td{height:28px;max-height:28px;white-space:nowrap}" +
      ".xm-hm-week-value{display:block;height:20px;line-height:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".xm-hm-week-table th.is-id,.xm-hm-week-table td.is-id{background:#ffff00}" +
      ".xm-hm-week-table th.is-cat,.xm-hm-week-table td.is-cat{background:#f8cbad}" +
      ".xm-hm-week-table th.is-gmv{background:#ffff00}" +
      ".xm-hm-week-table th.is-fee,.xm-hm-week-table th.is-feeRate{background:#5b9bd5;color:#fff}" +
      ".xm-hm-week-table th.is-profit,.xm-hm-week-table th.is-margin{background:#bdd7ee}" +
      ".xm-hm-week-table th.is-mtd{background:#f8cbad}" +
      ".xm-hm-week-table th.is-ops{background:#ffff00}" +
      ".xm-hm-week-table td.is-up{background:#00b050;color:#fff}" +
      ".xm-hm-week-table td.is-down{background:#ff0000;color:#fff}" +
      ".xm-hm-week-table td.is-fine{background:#ffff00}" +
      ".xm-hm-week-table td.is-noclean{background:#00b0f0;color:#111}" +
      ".xm-hm-week-table td.is-clean{background:#00b050;color:#fff}" +
      ".xm-hm-week-table input{display:block;box-sizing:border-box;width:100%;height:20px;line-height:20px;border:0;background:transparent;text-align:center;font:inherit;color:inherit;padding:0}" +
      ".xm-hm-week-table .is-shop{text-align:left;font-weight:600}" +
      ".xm-hm-week-foot td{font-weight:700}" +
      ".xm-hm-over-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin:0 0 16px}" +
      ".xm-hm-over-card{display:flex;flex-direction:column;align-items:flex-start;gap:6px;border:0;border-radius:16px;padding:18px 20px 16px;color:#fff;cursor:pointer;text-align:left;min-height:118px;box-shadow:none}" +
      ".xm-hm-over-card.is-teal{background:linear-gradient(135deg,#2ec8d4,#22b4c0)}" +
      ".xm-hm-over-card.is-green{background:linear-gradient(135deg,#3ddc84,#2ec56e)}" +
      ".xm-hm-over-card.is-blue{background:linear-gradient(135deg,#5b8cff,#4a74f5)}" +
      ".xm-hm-over-card:hover{filter:brightness(1.04)}" +
      ".xm-hm-over-ico{width:36px;height:36px;border-radius:12px;background:rgba(255,255,255,.22);display:inline-flex;align-items:center;justify-content:center}" +
      ".xm-hm-over-ico svg{width:20px;height:20px;display:block}" +
      ".xm-hm-over-card strong{margin-top:8px;font-size:32px;line-height:1;font-weight:700}" +
      ".xm-hm-over-card em{font-style:normal;font-size:14px;font-weight:600}" +
      ".xm-hm-over-card small{font-size:12px;opacity:.86}" +
      ".xm-hm-over-nav{display:flex;align-items:center;gap:12px;margin:0 0 12px}" +
      ".xm-hm-over-nav button{border:0;background:0;color:var(--xm-primary);cursor:pointer;padding:0;font-size:14px}" +
      ".xm-hm-over-nav b{font-size:16px}" +
      ".xm-hm-over-block{display:flex;flex-direction:column;gap:10px;margin:0 0 18px}" +
      ".xm-hm-over-block.is-chief .xm-hm-team-kpis{grid-template-columns:1fr;gap:6px}" +
      ".xm-hm-over-block.is-chief .xm-hm-card{min-height:0;min-width:0;padding:6px}" +
      ".xm-hm-over-block.is-chief .xm-hm-card-head{font-size:10px;line-height:1.2;gap:4px}" +
      ".xm-hm-over-block.is-chief .xm-hm-value{margin-top:4px;font-size:13px}" +
      ".xm-hm-over-block.is-chief .xm-hm-trend{margin-top:2px;font-size:10px}" +
      ".xm-hm-over-block.is-chief .xm-hm-team-head h2{font-size:13px}" +
      ".xm-hm-over-block.is-chief .xm-hm-table{min-width:0}" +
      ".xm-hm-over-block.is-chief .xm-hm-card-head span{min-width:0;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}" +
      ".xm-hm-over-block.is-chief .xm-hm-card-head .xm-hm-help{width:12px;height:12px;font-size:8px;flex:0 0 auto}" +
      ".xm-hm-over-block.is-chief .xm-hm-panel{overflow:hidden}" +
      ".xm-hm-over-block.is-chief .xm-hm-teams-grid{grid-template-columns:repeat(var(--xm-hm-team-cols,2),minmax(200px,1fr));gap:16px}" +
      ".xm-hm-over-block.is-chief .xm-hm-team .xm-hm-panel{margin-top:0}" +
      ".xm-hm-over-block.is-board{gap:16px}" +
      ".xm-hm-over-block:not(.is-chief) .xm-hm-teams-grid{grid-template-columns:repeat(var(--xm-hm-team-cols,2),minmax(0,1fr));gap:20px}" +
      "@media (max-width:1100px){.xm-hm-over-cards{grid-template-columns:1fr}}" +
      ".xm-hm-live{display:flex;flex-direction:column;gap:20px}" +
      ".xm-hm-kpis-shell,.xm-hm-teams,.xm-hm-team{background:linear-gradient(#dceaff,#f7fbff);border:0;outline:0;box-shadow:none;border-radius:12px}" +
      ".xm-hm-teams{background:0}" +
      ".xm-hm-team{cursor:grab;background:#dceaff;border:1px solid #7ea6dc}" +
      ".xm-hm-team.is-hold{cursor:grabbing;opacity:.84}" +
      ".xm-hm-kpis-shell,.xm-hm-teams{padding:10px}" +
      ".xm-hm-sales{margin-bottom:12px}" +
      ".xm-hm-live-charts .xm-hm-line{display:block;width:100%;height:148px}" +
      ".xm-hm-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;align-content:start;width:100%}" +
      ".xm-hm-teams{display:flex;flex-direction:column;gap:10px;overflow-x:auto}" +
      ".xm-hm-teams-bar{display:flex;justify-content:space-between;align-items:center;padding:0 0 8px}" +
      ".xm-hm-teams-grid{display:grid;grid-template-columns:repeat(var(--xm-hm-team-cols,2),minmax(200px,1fr));gap:16px}" +
      ".xm-hm.is-team:not(.is-chief) .xm-hm-teams-grid{grid-template-columns:repeat(var(--xm-hm-team-cols,2),minmax(0,1fr));gap:20px}" +
      ".xm-hm-team{display:flex;flex-direction:column;gap:8px;min-width:0;padding:12px}" +
      ".xm-hm.is-team:not(.is-chief) .xm-hm-team{min-width:0;width:100%}" +
      ".xm-hm.is-team:not(.is-chief) .xm-hm-team .xm-hm-panel{margin-top:48px}" +
      ".xm-hm-team-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;align-content:start;width:100%}" +
      ".xm-hm.is-chief .xm-hm-team-kpis{grid-template-columns:1fr;gap:6px}" +
      ".xm-hm-teams .xm-hm-panel{overflow-x:auto;min-width:0;background:#fff;border:0;box-shadow:none}" +
      ".xm-hm-teams .xm-hm-table{min-width:760px;font-variant-numeric:tabular-nums;border-collapse:separate;border-spacing:0;table-layout:fixed}" +
      ".xm-hm-teams .xm-hm-table .xm-hm-num{text-align:center;white-space:nowrap}" +
      ".xm-hm-teams .xm-hm-table th,.xm-hm-teams .xm-hm-table td{border:0;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box;text-align:center}" +
      ".xm-hm-teams .xm-hm-table th{border-right:1px dashed #c8ced8;text-align:center}" +
      ".xm-hm-teams .xm-hm-table th span{display:block;width:100%;text-align:center}" +
      ".xm-hm.is-chief .xm-hm-teams .xm-hm-panel{overflow:hidden}" +
      ".xm-hm.is-chief .xm-hm-teams .xm-hm-table{min-width:0}" +
      ".xm-hm-teams .xm-hm-table th:last-child,.xm-hm-teams .xm-hm-table td:last-child{text-align:center;white-space:nowrap;border-right:0}" +
      ".xm-hm-sort-h{display:inline-flex;align-items:center;justify-content:center;gap:3px;width:100%}" +
      ".xm-hm-sort-btns{display:inline-flex;flex-direction:column;line-height:1}" +
      ".xm-hm-sort-btns button{border:0;background:0;padding:0;font-size:9px;line-height:1;color:#c0c4cc;cursor:pointer}" +
      ".xm-hm-sort-btns button.is-on{color:#2f54eb}" +
      ".xm-hm.is-team .xm-hm-card{min-height:104px;padding:12px 12px 10px;border-radius:8px;cursor:grab}" +
      ".xm-hm.is-team .xm-hm-card.is-hold{cursor:grabbing}" +
      ".xm-hm.is-team .xm-hm-card-head{font-size:12px}" +
      ".xm-hm.is-team .xm-hm-card-head .xm-hm-help{width:16px;height:16px;font-size:10px}" +
      ".xm-hm.is-team .xm-hm-value{margin-top:8px;font-size:20px}" +
      ".xm-hm.is-team .xm-hm-trend{margin-top:6px;font-size:12px}" +
      ".xm-hm.is-chief .xm-hm-card{min-height:0;min-width:0;padding:6px}" +
      ".xm-hm.is-chief .xm-hm-card-head{font-size:10px;line-height:1.2;gap:4px}" +
      ".xm-hm.is-chief .xm-hm-card-head span{min-width:0;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}" +
      ".xm-hm.is-chief .xm-hm-card-head .xm-hm-help{width:12px;height:12px;font-size:8px;flex:0 0 auto}" +
      ".xm-hm.is-chief .xm-hm-value{margin-top:4px;font-size:13px}" +
      ".xm-hm.is-chief .xm-hm-trend{margin-top:2px;font-size:10px}" +
      ".xm-hm-team-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;min-height:0;padding:0 2px 2px}" +
      ".xm-hm-team-head>div{min-width:0;flex:1}" +
      ".xm-hm-team-head h2{margin:0;font-size:16px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".xm-hm.is-chief .xm-hm-team-head h2{font-size:13px}" +
      ".xm-hm-teams-bar .xm-hm-set{padding:0;font-size:13px;white-space:nowrap}" +
      ".xm-hm-teams-bar span{display:flex;gap:12px;align-items:center}" +
      "[data-refresh-teams],[data-show-teams]{border:0;background:0;color:var(--xm-primary);cursor:pointer;padding:0;font-size:13px}" +
      "[data-refresh-teams]:disabled{opacity:.55;cursor:wait}" +
      ".xm-hm-drop{width:20px;height:20px;border:1px solid #d96c6c;border-radius:50%;background:#fff;color:#c45656;font-size:16px;line-height:18px;cursor:pointer;padding:0}" +
      "#xm-hm-ladders{display:flex;flex-direction:column;gap:16px}" +
      ".xm-hm-ladder{background:var(--xm-card);border:1px solid var(--xm-line);border-radius:12px;box-shadow:var(--xm-shadow);padding:16px 16px 12px}" +
      ".xm-hm-ladder-title{margin:0 0 16px;text-align:center;font-size:22px;font-weight:700;color:var(--xm-ink)}" +
      ".xm-hm-podiums{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}" +
      ".xm-hm-podium{background:var(--xm-card);border:1px solid var(--xm-line);border-radius:8px;box-shadow:var(--xm-shadow);padding:12px 12px 8px}" +
      ".xm-hm-podium h3{margin:0 0 10px;text-align:center;font-size:13px;color:var(--xm-muted);font-weight:600}" +
      ".xm-hm-podium-sub{margin:14px 0 8px;text-align:center;font-size:15px;font-weight:700;color:var(--xm-ink)}" +
      ".xm-hm-podium-sub:first-of-type{margin-top:0}" +
      ".xm-hm-stand{display:grid;grid-template-columns:1fr 1.15fr 1fr;align-items:end;gap:6px;min-height:168px}" +
      ".xm-hm-stand-item{display:flex;flex-direction:column;align-items:center;text-align:center;background:#f6f1e8;border-radius:8px 8px 0 0;padding:10px 6px 8px}" +
      ".xm-hm-stand-item.is-1{background:#fff4d6;padding-top:16px;min-height:150px}" +
      ".xm-hm-stand-item.is-2,.xm-hm-stand-item.is-3{min-height:124px}" +
      ".xm-hm-avatar{width:36px;height:36px;border-radius:50%;background:var(--xm-primary);color:#fff;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700}" +
      ".xm-hm-stand-item.is-1 .xm-hm-avatar{background:#f5a623}" +
      ".xm-hm-stand-rank{margin-top:6px;font-size:10px;color:var(--xm-muted)}" +
      ".xm-hm-stand-item strong{margin-top:2px;font-size:13px;color:var(--xm-ink)}" +
      ".xm-hm-stand-item em{margin-top:4px;font-style:normal;font-size:13px;font-weight:700;color:var(--xm-ink)}" +
      ".xm-hm-stand-item small{color:var(--xm-muted);font-size:11px}" +
      ".xm-hm-rest{list-style:none;margin:8px 0 0;padding:0}" +
      ".xm-hm-rest li{display:flex;align-items:center;gap:8px;padding:7px 2px;border-top:1px solid var(--xm-line);font-size:12px}" +
      ".xm-hm-rest span{color:var(--xm-muted);width:22px}" +
      ".xm-hm-rest b{flex:1;font-weight:500}" +
      ".xm-hm-rest em{font-style:normal;font-variant-numeric:tabular-nums}" +
      ".xm-hm-live-filter{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 12px;padding:0;border:0}" +
      ".xm-hm-live-search{display:flex;gap:8px;margin:8px 0}" +
      ".xm-hm-live-search input,.xm-hm-live-chip{height:36px;border:1px solid #e4e7ed;border-radius:8px;background:#fff;padding:0 10px}" +
      ".xm-hm-live-search input{width:200px}" +
      ".xm-hm-fee-edit{display:inline-flex;align-items:center;gap:4px}" +
      ".xm-hm-fee-edit input{box-sizing:border-box;width:46px;height:28px;padding:0 4px;border:1px solid #d0d7e2;border-radius:6px;text-align:center;font:inherit;background:#fff}" +
      ".xm-hm-fee-edit i{font-style:normal;color:#8a94a6}" +
      ".xm-hm-live-chips{display:flex;gap:8px}" +
      ".xm-hm-live-chip{cursor:pointer}" +
      ".xm-hm-live-chip.is-on{border-color:var(--xm-primary);color:var(--xm-primary);background:var(--xm-primary-soft)}" +
      ".xm-hm-live-filter-left{display:flex;align-items:center;gap:12px;min-width:0}" +
      ".xm-hm-live-filter-lab{font-size:16px;font-weight:600;color:var(--xm-ink);line-height:40px;white-space:nowrap}" +
      ".xm-hm-live-filter-box{position:relative;flex:0 1 320px;min-width:220px;max-width:100%}" +
      ".xm-hm-live-filter-right{display:flex;align-items:center;gap:16px;flex:0 0 auto}" +
      ".xm-hm-live-at{display:inline-flex;align-items:center;height:32px;padding:0 12px;border:1px solid var(--xm-primary);border-radius:6px;background:var(--xm-primary-soft);color:var(--xm-primary);font-size:13px;line-height:32px;white-space:nowrap}" +
      ".xm-hm-live-heads,.xm-hm-live-refresh{border:0;background:transparent;color:var(--xm-primary);cursor:pointer;padding:0 2px;font:inherit;font-size:14px;line-height:40px;white-space:nowrap}" +
      ".xm-hm-live-refresh:disabled{opacity:.55;cursor:wait}" +
      ".xm-hm-head-pop{position:absolute;top:0;left:0;z-index:9;width:540px;max-width:calc(100vw - 24px);max-height:min(72vh,640px);overflow:auto;background:var(--xm-card);border:1px solid var(--xm-line);border-radius:8px;box-shadow:var(--xm-shadow);padding:10px}" +
      ".xm-hm-head-pop[hidden]{display:none}" +
      ".xm-hm-head-pop h3{margin:0 0 8px;font-size:13px}" +
      ".xm-hm-head-pop .xm-hm-head-hint{margin:0 0 8px;color:var(--xm-muted);font-size:12px;line-height:1.5}" +
      "#xm-hm-head-opts{display:grid;grid-template-columns:1fr 1fr;column-gap:16px;align-items:start}" +
      "#xm-hm-head-opts .xm-hm-pop-all,#xm-hm-head-opts .xm-hm-head-sec{grid-column:1/-1}" +
      ".xm-hm-head-pop .xm-hm-head-sec{margin:8px 0 4px;color:var(--xm-muted);font-size:12px;font-weight:600}" +
      ".xm-hm-head-pop label{display:flex;gap:8px;align-items:center;padding:4px 0;font-size:12px;color:var(--xm-ink);cursor:pointer;-webkit-user-select:none;user-select:none}" +
      ".xm-hm-live-filter select{width:100%;height:40px;box-sizing:border-box;border:1px solid #e4e7ed;border-radius:8px;padding:0 36px 0 14px;font:inherit;font-size:14px;color:var(--xm-ink);background:#fff;-webkit-appearance:none;appearance:none}" +
      ".xm-hm-live-filter-box:after{content:\"\";position:absolute;right:14px;top:50%;width:8px;height:8px;margin-top:-6px;border-right:2px solid #8c8c8c;border-bottom:2px solid #8c8c8c;transform:rotate(45deg);pointer-events:none}" +
      ".xm-hm-fee-warn{color:#cf1322;font-size:13px;font-weight:600}" +
      ".xm-hm-chart.is-warn{border-color:#ff7875}" +
      ".xm-hm-live .xm-hm-table td.is-fee-warn,.xm-hm-live .xm-hm-table td.is-fee-hot{color:#cf1322;font-weight:600}" +
      ".xm-hm-live .xm-hm-table td.is-fee-cold{color:#389e0d;font-weight:600}" +
      ".xm-hm-live-charts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}" +
      ".xm-hm-chart{background:var(--xm-card);border:1px solid var(--xm-line);border-radius:8px;box-shadow:var(--xm-shadow);padding:14px 16px 10px;min-width:0}" +
      ".xm-hm-legs{display:inline-flex;align-items:center;gap:10px;color:var(--xm-muted);font-size:12px}" +
      ".xm-hm-legs i{width:10px;height:10px;border-radius:50%;display:inline-block}" +
      ".xm-hm-legs i.is-yest{background:#91caff}" +
      ".xm-hm-legs i.is-today{background:#ffa39e}" +
      ".xm-hm-line{display:block;width:100%;height:180px;margin-top:8px}" +
      ".xm-hm-chart[data-hours] .xm-hm-line{cursor:crosshair}" +
      ".xm-hm-line-tip{position:fixed;z-index:1001;display:none;box-sizing:border-box;min-width:168px;max-width:calc(100vw - 16px);padding:8px 10px;background:#1f1f1f;color:#fff;border-radius:6px;font-size:12px;line-height:1.5;pointer-events:none}" +
      ".xm-hm-line-tip.is-on{display:block}" +
      ".xm-hm-line-caption{color:#c0c4cc;font-size:11px}.xm-hm-hour-note{margin-top:6px;max-width:210px}" +
      ".xm-hm-shop-sales{display:inline-flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:4px 6px;max-width:100%;border:0;background:transparent;color:inherit;font:inherit;padding:4px 0;cursor:pointer;font-variant-numeric:tabular-nums}" +
      ".xm-hm-shop-sales:focus-visible{outline:2px solid #1677ff;outline-offset:3px;border-radius:3px}" +
      ".xm-hm-sales-delta{font-size:11px;color:var(--xm-muted,#738096);white-space:nowrap}.xm-hm-sales-delta.is-up{color:#f5222d}.xm-hm-sales-delta.is-down{color:#389e0d}" +
      ".xm-hm-sales-tip{position:fixed;z-index:1000;box-sizing:border-box;width:400px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);overflow:auto;padding:16px;background:var(--xm-card,#fff);color:var(--xm-ink,#253047);border:1px solid var(--xm-line,#e3e9f2);border-radius:10px;box-shadow:0 8px 32px #14294326;font:12px/1.5 sans-serif}.xm-hm-sales-tip[hidden]{display:none}" +
      ".xm-hm-sales-tip-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}.xm-hm-sales-tip-head strong{font-size:13px;overflow-wrap:anywhere}.xm-hm-sales-legend{display:flex;gap:10px;color:var(--xm-muted,#738096);flex-shrink:0}.xm-hm-sales-legend i{display:inline-block;width:8px;height:8px;margin-right:5px;border-radius:50%;background:#91caff}.xm-hm-sales-legend span+span i{background:#ffa39e}" +
      ".xm-hm-sales-caption{margin-top:12px;color:var(--xm-muted,#738096)}.xm-hm-sales-total{font-size:25px;line-height:1.4;font-weight:700;color:#1677ff;font-variant-numeric:tabular-nums}.xm-hm-sales-baseline{color:var(--xm-muted,#738096)}.xm-hm-sales-note{display:flex;gap:8px;flex-wrap:wrap;margin-top:3px;color:var(--xm-muted,#738096);font-size:11px}" +
      ".xm-hm-sales-svg{display:block;width:100%;height:auto;margin-top:10px;color:var(--xm-muted,#738096);cursor:crosshair}.xm-hm-sales-empty{padding:42px 0;text-align:center;color:var(--xm-muted,#738096)}.xm-hm-sales-foot{font-size:10px;color:var(--xm-muted,#738096);margin-top:4px}" +
      "html[data-theme=dark] .xm-hm-sales-delta.is-up{color:#ff7875}html[data-theme=dark] .xm-hm-sales-delta.is-down{color:#95de64}" +
      ".xm-hm-line-tip b{display:block;margin:0 0 6px;font-size:13px}" +
      ".xm-hm-line-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:4px}" +
      ".xm-hm-line-row i{width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:6px}" +
      ".xm-hm-line-tip i.is-yest{background:#91caff}" +
      ".xm-hm-line-tip i.is-today{background:#ffa39e}" +
      ".xm-hm-line-row em{font-style:normal;font-variant-numeric:tabular-nums}" +
      ".xm-hm-line-sub{padding:0 0 0 14px;color:#c0c4cc;font-size:11px;display:flex;justify-content:space-between;gap:12px}" +
      ".xm-hm-live-cards{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;width:100%}" +
      ".xm-hm-live-cards .xm-hm-card{text-align:center;cursor:grab}" +
      ".xm-hm-live-cards .xm-hm-card.is-hold{cursor:grabbing}" +
      ".xm-hm-live-cards .xm-hm-card[data-card=\"feeHot\"],.xm-hm-live-cards .xm-hm-card[data-card=\"feeCold\"]{cursor:pointer}" +
      ".xm-hm-live-cards .xm-hm-card.is-on{border-color:var(--xm-primary);box-shadow:0 0 0 1px var(--xm-primary)}" +
      ".xm-hm-live-cards .xm-hm-card-head{justify-content:center}" +
      ".xm-hm-live-cards .xm-hm-card-head span{white-space:normal;line-height:1.3;text-align:center}" +
      ".xm-hm-live-cards .xm-hm-card[data-card=\"feeHot\"] .xm-hm-value{color:#cf1322}" +
      ".xm-hm-live-cards .xm-hm-card[data-card=\"feeCold\"] .xm-hm-value{color:#389e0d}" +
      ".xm-hm-live .xm-hm-table{min-width:1280px;table-layout:fixed;border-collapse:separate;border-spacing:0;font-variant-numeric:tabular-nums}" +
      ".xm-hm-live .xm-hm-table .xm-hm-num{text-align:center;white-space:nowrap}" +
      ".xm-hm-live .xm-hm-table th,.xm-hm-live .xm-hm-table td{border:0;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box;text-align:center;padding:var(--xm-hm-live-row,10px) 8px;line-height:1.45}" +
      ".xm-hm-live .xm-hm-table tbody tr{cursor:pointer}" +
      ".xm-hm-live .xm-hm-table tbody tr.is-picked td{background:#ffe4ec}" +
      ".xm-hm-live .xm-hm-table th[data-live-col]{cursor:grab}" +
      ".xm-hm-live .xm-hm-table th[data-live-col=\"rank\"]{cursor:default}" +
      ".xm-hm-live .xm-hm-table th[data-live-col].is-hold{cursor:grabbing;opacity:.72}" +
      ".xm-hm-live .xm-hm-table th[data-live-col].is-over{outline:1px dashed var(--xm-primary)}" +
      ".xm-hm-live .xm-hm-table th{border-right:1px dashed #c8ced8;text-align:center}" +
      ".xm-hm-live .xm-hm-table th span{display:block;width:100%;text-align:center}" +
      ".xm-hm-live .xm-hm-table th:last-child,.xm-hm-live .xm-hm-table td:last-child{text-align:center;border-right:0}" +
      ".xm-hm-live .xm-hm-panel{overflow-x:auto}" +
      ".xm-hm-card,.xm-hm-pop label{-webkit-user-select:none;user-select:none}" +
      ".xm-hm-card{position:relative;background:var(--xm-card);border:1px solid var(--xm-line);border-radius:8px;padding:12px 14px 10px;box-shadow:var(--xm-shadow);min-height:104px;overflow:visible}" +
      ".xm-hm-card.is-hold,.xm-hm-pop label.is-hold{opacity:.72;cursor:grabbing;pointer-events:none}" +
      ".xm-hm-card.is-over,.xm-hm-pop label.is-over{outline:1px dashed var(--xm-primary)}" +
      ".xm-hm-pop label{cursor:grab}" +
      ".xm-hm-card-head{display:flex;align-items:center;justify-content:space-between;color:var(--xm-muted);font-size:12px}" +
      ".xm-hm-value{margin-top:8px;min-height:1.2em;font-size:22px;font-weight:700;color:var(--xm-ink)}" +
      ".xm-hm-value.is-accent{color:var(--xm-primary)}" +
      ".xm-hm-trend{margin-top:6px;min-height:1.2em;font-size:12px;color:var(--xm-muted)}" +
      ".xm-hm-trend.is-up{color:#cf1322}" +
      ".xm-hm-trend.is-down{color:#389e0d}" +
      ".xm-hm-panel{width:100%;background:var(--xm-card);border:1px solid var(--xm-line);border-radius:8px;box-shadow:var(--xm-shadow);padding:12px 12px 8px;min-height:0}" +
      ".xm-hm-panel h2{margin:0;font-size:14px;display:flex;align-items:center;justify-content:space-between;gap:8px}" +
      ".xm-hm-index-num{margin:8px 0 2px;font-size:28px;font-weight:700;color:var(--xm-primary)}" +
      ".xm-hm-yest-now{margin:0;font-size:13px;color:var(--xm-muted);font-variant-numeric:tabular-nums}" +
      ".xm-hm-table{width:100%;border-collapse:collapse;font-size:12px}" +
      ".xm-hm-table th{text-align:center;color:var(--xm-muted);font-weight:500;padding:6px 4px;border-bottom:1px solid var(--xm-line)}" +
      ".xm-hm-table thead th{text-align:center}" +
      ".xm-hm-table thead th span{display:block;width:100%;text-align:center}" +
      ".xm-hm-table td{padding:7px 4px;border-bottom:1px solid var(--xm-line);color:var(--xm-ink);text-align:center}" +
      ".xm-hm-table td:last-child,.xm-hm-table th:last-child{text-align:center}" +
      ".xm-hm-cup{display:inline-flex;width:18px;height:18px;border-radius:50%;align-items:center;justify-content:center;color:#fff;font-size:11px}" +
      ".xm-hm-cup.gold{background:#f5a623}" +
      ".xm-hm-cup.silver{background:#8c8c8c}" +
      ".xm-hm-cup.bronze{background:#d46b08}" +
      ".xm-hm-pop{position:absolute;top:0;left:0;z-index:8;width:280px;background:var(--xm-card);border:1px solid var(--xm-line);border-radius:8px;box-shadow:var(--xm-shadow);padding:10px}" +
      ".xm-hm-pop[hidden]{display:none}" +
      ".xm-hm-pop h3{margin:0 0 8px;font-size:13px}" +
      ".xm-hm-pop-all{font-weight:600;border-bottom:1px solid var(--xm-line);margin:0 0 4px;padding:2px 0 8px}" +
      ".xm-hm-pop label{display:flex;gap:8px;align-items:center;padding:4px 0;font-size:12px;color:var(--xm-ink)}" +
      ".xm-hm-note{color:var(--xm-muted);font-size:12px}" +
      "#xm-hm-fee-save:empty{position:absolute}" +
      ".xm-hm-login-link{border:0;background:transparent;padding:0;color:#e23b3b;font:inherit;font-weight:700;cursor:pointer;text-decoration:underline}" +
      ".xm-hm-login-cell{display:inline-flex;align-items:center;gap:8px;justify-content:flex-end}" +
      ".xm-hm-login-link.is-wait,.xm-hm-login-link.is-relogin{color:#2f6fed}" +
      ".xm-hm-live-need{color:#e23b3b;font-size:13px;font-weight:600;white-space:nowrap}" +
      ".xm-hm-desk-mask{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(15,23,42,.45)}" +
      ".xm-hm-desk{position:relative;width:min(780px,100%);max-height:calc(100vh - 48px);overflow:auto;margin:0;padding:16px 16px 14px;border:0;border-radius:12px;background:#fff;box-shadow:0 18px 50px rgba(0,0,0,.22)}" +
      ".xm-hm-desk h3{margin:0 28px 8px 0;font-size:16px}" +
      ".xm-hm-desk p{margin:0 0 8px;font-size:13px;color:#355}" +
      ".xm-hm-desk img{display:block;width:100%;height:auto;cursor:crosshair;border-radius:8px;background:#fff;user-select:none;-webkit-user-drag:none}" +
      ".xm-hm-desk-x{position:absolute;top:8px;right:8px;width:28px;height:28px;border:0;border-radius:6px;background:transparent;cursor:pointer;font-size:18px;line-height:1}" +
      ".xm-hm-desk-row{display:flex;gap:8px;margin-top:8px;align-items:center}" +
      ".xm-hm-desk-row input{flex:1;min-width:0;height:32px;padding:0 8px;border:1px solid #d7e3f5;border-radius:8px}" +
      ".xm-hm-desk-row button{height:32px;padding:0 12px;border:0;border-radius:8px;background:#2f6fed;color:#fff;cursor:pointer}" +
      ".xm-hm-desk-row.is-code input{height:40px;border-color:#2f6fed;font-size:18px;letter-spacing:6px}" +
      ".xm-hm-desk-shops{list-style:none;margin:8px 0 0;padding:0;max-height:320px;overflow:auto}" +
      ".xm-hm-desk-shops button{display:block;width:100%;margin:0 0 6px;padding:8px 10px;text-align:left;border:1px solid #d7e3f5;border-radius:8px;background:#fff;color:#123;cursor:pointer}" +
      "@media (max-width:1100px){.xm-hm-teams-grid{grid-template-columns:1fr}.xm-hm.is-chief .xm-hm-team{min-width:0}.xm-hm-team-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}.xm-hm.is-chief .xm-hm-team-kpis{grid-template-columns:1fr}}" +
      "@media (max-width:720px){.xm-hm-sales.xm-hm-live-charts,.xm-hm-live .xm-hm-live-charts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;overflow:visible;margin:0 0 12px;padding:0}.xm-hm-sales.xm-hm-live-charts>.xm-hm-chart,.xm-hm-live .xm-hm-live-charts>.xm-hm-chart{min-width:0;max-width:none;width:auto;padding:10px 10px 8px;box-sizing:border-box}.xm-hm-live-charts .xm-hm-card-head{align-items:flex-start;gap:4px}.xm-hm-live-charts .xm-hm-card-head>span:first-child{min-width:0;flex:1;white-space:normal;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;font-size:12px;line-height:1.3}.xm-hm-live-charts .xm-hm-legs{display:none}.xm-hm-live-charts .xm-hm-index-num{margin:8px 0 2px;font-size:20px}.xm-hm-live-charts .xm-hm-yest-now,.xm-hm-live-charts .xm-hm-trend{font-size:12px;margin-top:4px}.xm-hm-sales.xm-hm-live-charts .xm-hm-line,.xm-hm-live .xm-hm-live-charts .xm-hm-line{display:none;height:0;margin:0}.xm-hm-kpis{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}}"
    );
  }
  function frameHtml() {
    var viewBtns = VIEWS.map(function (item) {
      return '<button type="button" data-view="' + item.key + '">' + item.label + "</button>";
    }).join("");
    var rangeBtns = RANGES.map(function (item) {
      return '<button type="button" data-range="' + item.key + '">' + item.label + "</button>";
    }).join("");
    return (
      '<style id="xm-home-css">' +
      cssText() + liveDashboardCss() +
      "</style>" +
      '<div class="xm-hm" id="xm-hm">' +
      '<div class="xm-hm-bar">' +
      '<div class="xm-hm-views">' +
      viewBtns +
      "</div>" +
      '<div class="xm-hm-ranges">' +
      rangeBtns +
      '<div class="xm-hm-datewrap"><div class="xm-hm-dates" id="xm-hm-dates" title="最多选择30天"><span class="xm-hm-dates-ico">日</span><span class="xm-hm-dates-text" id="xm-hm-date-text"></span><button type="button" class="xm-hm-dates-clear" id="xm-hm-date-clear">×</button></div><div class="xm-hm-cal" id="xm-hm-cal" hidden></div></div>' +
      "</div></div>" +
      '<div class="xm-hm-pop" id="xm-hm-pop" hidden><h3>卡片设置</h3><div id="xm-hm-card-opts"></div></div>' +
      '<div class="xm-hm-head-pop" id="xm-hm-head-pop" hidden><h3>表头设置</h3><p class="xm-hm-head-hint">勾选店铺表要显示的列。</p><div id="xm-hm-head-opts"></div></div>' +
      '<div class="xm-hm-body">' +
      '<section class="xm-hm-kpis-shell"><div class="xm-hm-teams-bar"><b>星脉甄选</b><button type="button" class="xm-hm-set" id="xm-hm-set">卡片设置</button></div><div class="xm-hm-sales xm-hm-live-charts" id="xm-hm-sales"></div>' +
      '<p class="xm-hm-note" id="xm-hm-archive-note" role="status" hidden></p><div class="xm-hm-kpis" id="xm-hm-kpis"></div></section>' +
      '<section class="xm-hm-teams" id="xm-hm-teams" hidden></section>' +
      '<p class="xm-hm-note" id="xm-hm-fee-save" role="status" aria-live="polite" hidden></p>' +
      '<section class="xm-hm-live" id="xm-hm-live" hidden></section>' +
      '<section class="xm-hm-week" id="xm-hm-week" hidden></section>' +
      '<section class="xm-hm-board" id="xm-hm-board" hidden>' +
      '<div id="xm-hm-ladders"></div></section>' +
      '</div><p class="xm-hm-note" id="xm-hm-note">数字来自星脉 ERP。</p></div>'
    );
  }
  function visibleSetBtn(root) {
    var list = root.querySelectorAll(".xm-hm-set");
    for (var i = 0; i < list.length; i++) {
      if (list[i].offsetParent) {
        return list[i];
      }
    }
    return null;
  }
  function syncCardPop(root, btn) {
    var pop = root.querySelector("#xm-hm-pop");
    if (!pop) {
      return;
    }
    pop.hidden = !cardSetOpen;
    if (cardSetOpen) {
      placeCardPop(root, btn);
    }
  }
  function placeCardPop(root, btn) {
    var pop = root.querySelector("#xm-hm-pop");
    var box = root.querySelector("#xm-hm");
    btn = btn || visibleSetBtn(root);
    if (!pop || pop.hidden || !btn || !box) {
      return;
    }
    var b = btn.getBoundingClientRect();
    var p = box.getBoundingClientRect();
    var top = b.bottom - p.top + 8;
    var left = b.right - p.left - pop.offsetWidth;
    if (left < 8) {
      left = 8;
    }
    if (left + pop.offsetWidth > p.width - 8) {
      left = Math.max(8, p.width - pop.offsetWidth - 8);
    }
    pop.style.top = Math.round(top) + "px";
    pop.style.left = Math.round(left) + "px";
  }
  function liveHeadOptsHtml() {
    var hide = liveHiddenHeads();
    var list = liveHeadToggleList();
    var extras = list.filter(function (col) {
      return col.extra;
    });
    var cores = list.filter(function (col) {
      return !col.extra;
    });
    var allOn = list.length > 0 && list.every(function (col) {
      return hide.indexOf(col.key) === -1;
    });
    function row(col) {
      return (
        '<label><input type="checkbox" data-live-head="' +
        escapeHtml(col.key) +
        '"' +
        (hide.indexOf(col.key) === -1 ? " checked" : "") +
        " /> " +
        escapeHtml(col.label) +
        "</label>"
      );
    }
    return (
      '<label class="xm-hm-pop-all"><input type="checkbox" data-live-head-all' +
      (allOn ? " checked" : "") +
      " /> 全选</label>" +
      '<div class="xm-hm-head-sec">实时</div>' +
      cores.map(row).join("") +
      '<div class="xm-hm-head-sec">付费中心（韩梦凯实时付费 / 沈子晗付费中心）</div>' +
      extras.map(row).join("")
    );
  }
  function syncHeadPop(root, btn) {
    var pop = root.querySelector("#xm-hm-head-pop");
    if (!pop) {
      return;
    }
    pop.hidden = !headSetOpen;
    if (!headSetOpen) {
      return;
    }
    var opts = root.querySelector("#xm-hm-head-opts");
    if (opts) {
      opts.innerHTML = liveHeadOptsHtml();
    }
    var allBox = root.querySelector("[data-live-head-all]");
    var hide = liveHiddenHeads();
    var list = liveHeadToggleList();
    if (allBox) {
      var someOn = list.some(function (col) {
        return hide.indexOf(col.key) === -1;
      });
      allBox.indeterminate = someOn && hide.length > 0;
    }
    btn = btn || root.querySelector("[data-live-heads]");
    var box = root.querySelector("#xm-hm");
    if (!btn || !box || !btn.offsetParent) {
      return;
    }
    var b = btn.getBoundingClientRect();
    var p = box.getBoundingClientRect();
    var top = b.bottom - p.top + 8;
    var left = b.right - p.left - pop.offsetWidth;
    if (left < 8) {
      left = 8;
    }
    if (left + pop.offsetWidth > p.width - 8) {
      left = Math.max(8, p.width - pop.offsetWidth - 8);
    }
    var popH = pop.offsetHeight;
    var spaceBelow = p.height - (b.bottom - p.top) - 8;
    var spaceAbove = b.top - p.top - 8;
    if (top + popH > p.height - 8 && spaceAbove > spaceBelow) {
      top = Math.max(8, b.top - p.top - popH - 8);
    }
    if (top + popH > p.height - 8) {
      top = Math.max(8, p.height - popH - 8);
    }
    pop.style.top = Math.round(top) + "px";
    pop.style.left = Math.round(left) + "px";
  }
  function liveDeskHtml(state) {
    var desk = state && state.desk;
    if (!desk || !desk.open) {
      return "";
    }
    var status = desk.status;
    var title = desk.store || "连接京麦";
    var message = desk.message || "";
    if (status === "failed" && desk.step) {
      message = desk.step + "：" + (desk.message || "没有完成");
    }
    if (status === "done") {
      message = message || "全部店铺已连接";
    }
    var shot = "";
    var extra = "";
    var tools =
      '<div class="xm-hm-desk-row"><button type="button" data-desk-cancel>关闭</button></div>';
    if (status === "pick") {
      extra = (desk.shops || [])
        .map(function (shop) {
          var name = String((shop && shop.store) || shop || "").trim();
          if (!name) {
            return "";
          }
          return '<li><button type="button" data-desk-shop="' + escapeHtml(name) + '">' + escapeHtml(name) + "</button></li>";
        })
        .join("");
      extra = extra ? '<ul class="xm-hm-desk-shops">' + extra + "</ul>" : "";
    } else if (status === "failed") {
      tools =
        '<div class="xm-hm-desk-row"><button type="button" data-desk-retry>重试本店</button><button type="button" data-desk-switch>换一家店</button><button type="button" data-desk-cancel>关闭</button></div>';
    } else if (status === "screen" || status === "verify" || status === "code") {
      shot =
        '<img id="xm-hm-desk-shot" alt="服务器登录画面" draggable="false" src="/api/home/live-login/screen?store=' +
        encodeURIComponent(desk.store || "") +
        "&t=" +
        Date.now() +
        '" />';
      var waitingCode = status === "code" || desk.needCode;
      tools =
        '<div class="xm-hm-desk-row' +
        (waitingCode ? " is-code" : "") +
        '"><input id="xm-hm-desk-text" placeholder="' +
        (waitingCode ? "请输入短信验证码，回车后自动登录" : "验证码") +
        '" autocomplete="one-time-code" inputmode="numeric" /><button type="button" data-desk-type>' +
        (waitingCode ? "登录" : "输入") +
        '</button><button type="button" data-desk-cancel>取消</button></div>';
    }
    return (
      '<div class="xm-hm-desk-mask" data-desk-mask><div class="xm-hm-desk" role="dialog" aria-modal="true"><button type="button" class="xm-hm-desk-x" data-desk-cancel aria-label="关闭">×</button><h3>' +
      escapeHtml(title) +
      '</h3><p id="xm-hm-desk-msg">' +
      escapeHtml(message || "点一下只会点到服务器上的登录页，这个窗口不会关掉。") +
      "</p>" +
      extra +
      shot +
      tools +
      "</div></div>"
    );
  }
  /**
   * 实时（新版）展示适配。组织中心给出店铺、分组、负责人。
   * 采集结果由 /api/home/live2 填入：成交金额、花费、投产比、总订单金额。
   * 费比 = 花费 / 成交金额。没有读到的格子保持空，不写成 0 或在线。
   * 字段：shop, team, manager, liveAmount, paidAmount, roi, paidDeal, feeRate, capturedAt, pendingCollect
   */
  function adaptLive2Shops(orgRows) {
    return (orgRows || [])
      .filter(function (row) {
        return row && !shopNotOperating(row) && row.kind !== "店群";
      })
      .map(function (row) {
        var shop = String(row.storeName || row.shopName || row.shop || row.name || "").trim();
        return {
          shop: shop,
          team: String(row.team || "").trim(),
          manager: String(row.manager || row.owner || "").trim(),
          liveAmount: null,
          paidAmount: null,
          roi: null,
          paidDeal: null,
          feeRate: null,
          capturedAt: "",
          online: false,
          offline: false,
          loginExpired: false,
          paidIn: false,
          pendingCollect: true
        };
      })
      .filter(function (row) {
        return row.shop;
      });
  }
  function applyLive2Pack(rows, pack) {
    var byName = {};
    ((pack && pack.records) || []).forEach(function (row) {
      var name = String((row && (row.shop || row.store)) || "").trim();
      if (name) {
        byName[name] = row;
      }
    });
    return (rows || []).map(function (row) {
      var hit = byName[row.shop];
      if (!hit || hit.pendingCollect) {
        return row;
      }
      var fee = hit.feeRate == null ? null : fmtRate(hit.feeRate, "ratio");
      return {
        shop: row.shop,
        team: row.team || hit.team || "",
        manager: row.manager || hit.manager || "",
        liveAmount: hit.liveAmount == null ? null : fmtMoney(hit.liveAmount),
        salesTrend: hit.salesTrend || null,
        overviewHistory: hit.overviewHistory || null,
        paidAmount: asNum(hit.paidAmount),
        roiSpend: asNum(hit.roiSpend),
        roi: hit.roi == null ? null : asNum(hit.roi).toFixed(2),
        paidDeal: hit.paidDeal == null ? null : fmtMoney(hit.paidDeal),
        feeRate: fee,
        capturedAt: hit.capturedAt || "",
        online: hit.online === true,
        partialData: hit.partialData === true,
        dataUnavailable: hit.dataUnavailable === true,
        platformLimited: hit.platformLimited === true,
        platformLimitSource: hit.platformLimitSource || "",
        platformRetryAt: Number(hit.platformRetryAt) || 0,
        checkedAt: hit.checkedAt || "",
        dealFailed: hit.dealFailed === true,
        dealReason: hit.dealReason || "",
        dealCapturedAt: hit.dealCapturedAt || "",
        adsCapturedAt: hit.adsCapturedAt || "",
        offline: hit.offline === true,
        loginExpired: hit.loginExpired === true,
        loginNeedsHuman: hit.loginNeedsHuman === true,
        loginRetryAt: Number(hit.loginRetryAt) || 0,
        adsFailed: hit.adsFailed === true,
        adsReason: hit.adsReason || "",
        offlineReason: hit.offlineReason || "",
        pendingUpdate: hit.pendingUpdate === true,
        paidIn: true,
        pendingCollect: false
      };
    });
  }
  function salesTrendDelta(trend) {
    if (!trend || trend.status === "unavailable") return { text: "对比暂不可用", cls: "" };
    if (trend.status === "no-current") return { text: "暂无今日数据", cls: "" };
    if (trend.status === "no-platform-compare") return { text: "京麦未返回对比", cls: "" };
    if (trend.status === "invalid-platform-compare") return { text: "京麦对比异常", cls: "" };
    if (trend.status === "zero-baseline") return { text: "昨日同期为0", cls: "" };
    var n = asNum(trend.change);
    if (n == null) return { text: "京麦未返回对比", cls: "" };
    return { text: (n > 0 ? "↑" : n < 0 ? "↓" : "") + Math.abs(n).toFixed(2) + "%", cls: n > 0 ? " is-up" : n < 0 ? " is-down" : "" };
  }
  function live2SalesCellHtml(row) {
    var delta = salesTrendDelta(row.salesTrend);
    return '<td class="xm-hm-num"><button type="button" class="xm-hm-shop-sales" data-shop-sales="' + escapeHtml(row.shop) +
      '" aria-label="' + escapeHtml(row.shop + "，实时成交金额 " + (row.liveAmount == null ? "—" : row.liveAmount) + "，京麦较昨日 " + delta.text + "，查看趋势") +
      '"><span>' + escapeHtml(row.liveAmount == null ? "—" : row.liveAmount) + '</span><span class="xm-hm-sales-delta' + delta.cls + '">' + delta.text + '</span></button></td>';
  }
  function salesTrendMoney(value) {
    var n = asNum(value);
    return n == null ? "—" : "¥" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function salesTrendTime(second) {
    if (second == null) return "—";
    return String(Math.floor(second / 3600)).padStart(2, "0") + ":" + String(Math.floor(second % 3600 / 60)).padStart(2, "0");
  }
  function salesTrendPointAtHour(points, hour) {
    var latest = null;
    (points || []).forEach(function (point) {
      if (Math.floor(point.second / 3600) === hour && asNum(point.amount) != null && (!latest || point.second > latest.second)) latest = point;
    });
    return latest;
  }
  function salesTrendSvg(trend) {
    var today = trend.today || [], yesterday = trend.yesterday || [];
    if (!today.length && !yesterday.length) return '<div class="xm-hm-sales-empty">暂无成交趋势数据</div>';
    var max = Math.max.apply(null, [1].concat(today, yesterday).map(function (point) { return point.amount || 1; }));
    function x(point) { return (12 + point.second / 86400 * 356).toFixed(1); }
    function y(point) { return (130 - point.amount / max * 112).toFixed(1); }
    function line(list, color) {
      var segments = [], segment = [];
      list.forEach(function (point, i) {
        if (i && point.second - list[i - 1].second > 5400) { segments.push(segment); segment = []; }
        segment.push(point);
      });
      if (segment.length) segments.push(segment);
      return segments.map(function (part) {
        return '<polyline fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" points="' + part.map(function (p) { return x(p) + "," + y(p); }).join(" ") + '"></polyline>' +
          part.map(function (p) { return '<circle cx="' + x(p) + '" cy="' + y(p) + '" r="2" fill="' + color + '"></circle>'; }).join("");
      }).join("");
    }
    var axis = "";
    for (var h = 0; h <= 24; h += 2) axis += '<text x="' + (12 + h / 24 * 356).toFixed(1) + '" y="151" text-anchor="middle" fill="currentColor" font-size="9">' + h + '</text>';
    return '<svg class="xm-hm-sales-svg" viewBox="0 0 380 158" role="img" aria-label="店铺今日与昨日累计成交金额，横轴为0至24时，移动鼠标查看每小时数据">' + line(yesterday, "#91caff") + line(today, "#ffa39e") +
      '<line class="xm-hm-line-guide" x1="0" x2="0" y1="12" y2="133" stroke="#a6b0c1" stroke-dasharray="3 3" visibility="hidden"></line>' + axis + '</svg>';
  }
  function shopSalesTipHtml(row) {
    var trend = row.salesTrend || {}, delta = salesTrendDelta(row.salesTrend);
    var note = trend.status === "unavailable" || !row.salesTrend ? "对比数据暂不可用，请稍后刷新" : trend.status === "no-current" ? "暂无今日有效成交数据" : trend.status === "no-platform-compare" ? "京麦本次未提供涨跌幅" : trend.status === "invalid-platform-compare" ? "京麦本次对比数据异常" : trend.status === "rate-only" ? "京麦较昨日；下降100%无法反算昨日金额" : "京麦较昨日";
    var basis = trend.historyUnavailable ? "历史走势暂不可用，当前对比仍取京麦" : "蓝线按各次京麦涨跌幅反算，未采集时段不补零";
    return '<div class="xm-hm-sales-tip-head"><strong>' + escapeHtml(row.shop) + '</strong><div class="xm-hm-sales-legend"><span><i></i>昨天</span><span><i></i>今天</span></div></div>' +
      '<div class="xm-hm-sales-caption">实时成交金额 · 今日 ' + salesTrendTime(trend.comparedSecond) + '</div><div class="xm-hm-sales-total">' + salesTrendMoney(trend.todayAmount) + '</div>' +
      '<div class="xm-hm-sales-baseline">昨日同期' + (trend.yesterdayEstimated ? '（反算）≈ ' : ' ') + salesTrendMoney(trend.yesterdayAmount) + '</div><div class="xm-hm-sales-note"><span class="xm-hm-sales-delta' + delta.cls + '">' + delta.text + '</span><span>' + note + '</span></div>' +
      salesTrendSvg(trend) + '<div class="xm-hm-sales-foot">' + escapeHtml(trend.todayDate || "") + ' / ' + escapeHtml(trend.yesterdayDate || "") + ' · 移动鼠标查看每小时数据<br>' + basis + '</div>';
  }
  function hideShopSalesTip() {
    window.clearTimeout(shopSalesTipTimer);
    if (shopSalesTipEl) { shopSalesTipEl.hidden = true; hideLineTip(shopSalesTipEl); }
    if (shopSalesTipAnchor) shopSalesTipAnchor.removeAttribute("aria-describedby");
    shopSalesTipAnchor = null;
    shopSalesTipTrend = null;
  }
  function live2Cards(shops, countShops, updatedAt) {
    var sums = live2Sums(shops);
    var hot = 0;
    var cold = 0;
    (countShops || shops || []).forEach(function (row) {
      if (!row || row.pendingCollect) {
        return;
      }
      var mon = feeMonitorOf(row);
      if (mon.kind === "hot") {
        hot += 1;
      }
      if (mon.kind === "cold") {
        cold += 1;
      }
    });
    var any = sums.paidDeal != null || sums.spend != null || sums.shops;
    return [
      { key: "livePay", label: "实时付费成交额", value: sums.paidDeal != null ? fmtMoney(sums.paidDeal) : "—" },
      { key: "roi", label: "付费成交ROI", value: sums.roiSpend > 0 ? fmtRoi(sums.roiDeal, sums.roiSpend) : "—" },
      { key: "livePaid", label: "实时付费接入店铺数量", value: any ? fmtInt(sums.shops) : "—" },
      { key: "feeHot", label: "实时付费超标店铺", value: any ? String(hot) : "—" },
      { key: "feeCold", label: "实时费比低店铺", value: any ? String(cold) : "—" },
      { key: "liveAt", label: "更新时间", value: updatedAt || "—" }
    ];
  }
  function orderedLive2Cards() {
    var map = {};
    live2Cards(null, null, "").forEach(function (card) {
      map[card.key] = card;
    });
    return liveCardOrder()
      .map(function (key) {
        return map[key];
      })
      .filter(Boolean);
  }
  function live2Sums(records) {
    var deal = 0;
    var spend = 0;
    var paidDeal = 0;
    var roiDeal = 0;
    var roiSpend = 0;
    var feeDeal = 0;
    var feeSpend = 0;
    var hasDeal = false;
    var hasSpend = false;
    var hasPay = false;
    var shops = 0;
    (records || []).forEach(function (row) {
      if (!row || row.pendingCollect) {
        return;
      }
      var gmv = asNum(row.liveAmount);
      var ad = asNum(row.paidAmount);
      var pay = asNum(row.paidDeal);
      var roiCost = asNum(row.roiSpend);
      if (gmv != null) {
        deal += gmv;
        hasDeal = true;
      }
      if (ad != null) {
        spend += ad;
        hasSpend = true;
      }
      if (pay != null) {
        paidDeal += pay;
        hasPay = true;
      }
      if (pay != null && roiCost != null) {
        roiDeal += pay;
        roiSpend += roiCost;
      }
      if (gmv != null && ad != null) {
        feeDeal += gmv;
        feeSpend += ad;
      }
      if (gmv != null || ad != null) {
        shops += 1;
      }
    });
    return {
      deal: hasDeal ? deal : null,
      spend: hasSpend ? spend : null,
      paidDeal: hasPay ? paidDeal : null,
      roiDeal: roiDeal,
      roiSpend: roiSpend,
      shops: shops,
      fee: feeDeal > 0 ? feeSpend / feeDeal : null
    };
  }
  function live2ScopeShops(shops, state) {
    var pick = liveFilter();
    var teamMap = pick.shop ? null : pick.team ? shopsInDutyTeam(state, pick.team) : null;
    var idle = (state && state.orgIdle) || {};
    return (shops || []).filter(function (row) {
      var name = String((row && row.shop) || "").trim();
      if (!name || idle[normShopName(name)]) {
        return false;
      }
      if (pick.shop && name !== pick.shop) {
        return false;
      }
      if (teamMap && !teamMap[normShopName(name)]) {
        return false;
      }
      return true;
    });
  }
  function live2Charts(allRecords, scopedRecords) {
    var pick = liveFilter();
    var rows = pick.shop || pick.team ? scopedRecords || [] : allRecords || [];
    var sums = live2Sums(rows), today = live2HistoryTotals(rows, "today"), yesterday = live2HistoryTotals(rows, "yesterday");
    function card(key, label, metric, value) {
      var pair = live2Comparison(rows, metric), prior = pair.yesterday;
      function format(number) {
        return metric === "fee" ? fmtRate(number, "ratio") : metric === "spend" ? fmtSpend(number) : fmtMoney(number);
      }
      var notes = [pair.count ? "环比按相同" + pair.count + "家店铺计算，今日 " + format(pair.today) : "等待昨日可比数据"];
      if (pair.maxAge > 900) notes.push("昨日采样最多提前" + Math.ceil(pair.maxAge / 60) + "分钟");
      if (pair.cached) notes.push("历史刷新失败，沿用已读取记录");
      else if (pair.unavailable) notes.push("部分历史暂时读取失败");
      return { key: key, label: label, value: format(value),
        yestText: prior == null ? metric === "fee" && pair.count ? "无成交" : "待采集" : format(prior),
        yestLabel: pair.maxAge > 900 ? "昨日参考" : "昨日同段",
        delta: pair.today != null && prior != null && prior > 0 ? trendOf(pair.today, prior) : pair.today === 0 && prior === 0 ? 0 : "",
        comparisonEmpty: prior == null, zeroBaseline: prior === 0 && pair.today > 0,
        comparisonStatus: metric === "fee" && pair.count && (pair.today == null || prior == null)
          ? "环比 " + (pair.today == null ? "今日" : "昨日") + "无成交，暂无法计算" : "",
        referenceComparison: pair.maxAge > 900,
        comparisonCoverage: { count: pair.count, total: pair.total }, comparisonNote: notes.join(" · "),
        today: today[metric], yesterday: yesterday[metric], serverHistory: true, hours: 24,
        historyUnavailable: rows.some(function (row) { return !row.overviewHistory || row.overviewHistory.historyUnavailable; }),
        unit: metric === "fee" ? "rate" : "", coverage: { today: today.coverage[metric], yesterday: yesterday.coverage[metric], total: rows.length } };
    }
    return { hero: card("jingmai", "实时总成交金额", "deal", sums.deal),
      paid: card("spend", "推广总花费", "spend", sums.spend),
      fee: card("fee", "实时费比", "fee", sums.fee) };
  }
  function live2HistoryTotals(rows, day) {
    var result = { deal: [], spend: [], fee: [], coverage: { deal: [], spend: [], fee: [] } };
    for (var hour = 0; hour < 24; hour++) {
      var deal = 0, spend = 0, feeDeal = 0, feeSpend = 0, dc = 0, sc = 0, fc = 0;
      rows.forEach(function (row) {
        var history = row.overviewHistory && row.overviewHistory[day];
        var d = asNum(history && history.deal && history.deal[hour]);
        var s = asNum(history && history.spend && history.spend[hour]);
        if (d != null) { deal += d; dc++; }
        if (s != null) { spend += s; sc++; }
        if (d != null && s != null) { feeDeal += d; feeSpend += s; fc++; }
      });
      result.deal.push(dc ? deal : null); result.spend.push(sc ? spend : null);
      result.fee.push(fc && feeDeal > 0 ? feeSpend / feeDeal : null);
      result.coverage.deal.push(dc); result.coverage.spend.push(sc); result.coverage.fee.push(fc);
    }
    return result;
  }
  function live2Comparison(rows, metric) {
    var today = 0, yesterday = 0, todayDeal = 0, yesterdayDeal = 0;
    var result = { today: null, yesterday: null, count: 0, total: 0, maxAge: 0, cached: false, unavailable: false };
    rows.forEach(function (row) {
      if (!row || row.pendingCollect) return;
      var deal = asNum(row.liveAmount), spend = asNum(row.paidAmount);
      var current = metric === "deal" ? deal : spend;
      if (current == null || (metric === "fee" && deal == null)) return;
      result.total++;
      var history = row.overviewHistory || {}, comparison = history.comparison || {}, ages = history.comparisonAgeSeconds || {};
      result.cached = result.cached || !!history.historyCached;
      result.unavailable = result.unavailable || !!history.historyUnavailable;
      var prior = asNum(comparison[metric === "deal" ? "deal" : "spend"]), priorDeal = asNum(comparison.deal);
      if (prior == null || (metric === "fee" && priorDeal == null)) return;
      // Both sides of every comparison use exactly the same shops. Fee rate
      // also requires both metrics on each shop, not separate coverage sets.
      result.count++; today += current; yesterday += prior;
      if (metric === "fee") { todayDeal += deal; yesterdayDeal += priorDeal; }
      result.maxAge = Math.max(result.maxAge, Number(ages[metric === "deal" ? "deal" : "spend"]) || 0,
        metric === "fee" ? Number(ages.deal) || 0 : 0);
    });
    if (result.count) {
      result.today = metric === "fee" ? todayDeal > 0 ? today / todayDeal : null : today;
      result.yesterday = metric === "fee" ? yesterdayDeal > 0 ? yesterday / yesterdayDeal : null : yesterday;
    }
    return result;
  }
  function live2HistorySignature(pack) {
    return JSON.stringify(((pack && pack.records) || []).map(function (row) { return [row.shop, row.overviewHistory]; }));
  }
  function wantsHomeLiveDashboard() {
    return window.matchMedia("(min-width: 721px)").matches;
  }
  function liveDashboardHtml(trio, cards, state) {
    var paid = "";
    var shops = "";
    var updatedAt = "";
    cards.forEach(function (card) {
      if (card.key === "liveAt") {
        updatedAt = '<span class="xm-hm-dashboard-time">' + escapeHtml(card.label + " " + card.value) + '</span>';
      } else if (card.key === "livePay" || card.key === "roi") {
        paid += liveCardHtml(card, liveFeePick, true);
      } else {
        shops += liveCardHtml(card, liveFeePick, true);
      }
    });
    var pack = state.live2Pack;
    var hint = state.live2Hint || "";
    var running = (pack && pack.running) || /正在读取/.test(hint);
    var ready = !running && !hint && pack && pack.updatedAt;
    var status = running ? "读取中" : hint ? "需留意" : ready ? "数据已就绪" : "等待采集";
    return '<section class="xm-hm-live-dashboard" aria-labelledby="xm-hm-live-title">' +
      '<header class="xm-hm-dashboard-heading"><h2 id="xm-hm-live-title">实时经营指标</h2>' +
      '<div class="xm-hm-dashboard-meta"><div class="xm-hm-dashboard-legend" aria-label="趋势图图例">' +
      '<span>今天</span><span>昨天</span></div><div class="xm-hm-dashboard-status" role="status">' +
      '<span>实时采集</span><strong' + (ready ? ' data-ready' : '') + '>' + status + '</strong></div></div></header>' +
      '<div class="xm-hm-live-charts">' + trio + '</div><div class="xm-hm-live-cards">' +
      '<section class="xm-hm-dashboard-delivery"><header><h3>投放成效</h3></header>' +
      '<div class="xm-hm-dashboard-values">' + paid + '</div></section>' +
      '<section class="xm-hm-dashboard-shops"><header><h3>店铺监控</h3>' + updatedAt + '</header>' +
      '<div class="xm-hm-dashboard-values">' + shops + '</div></section></div></section>';
  }
  function live2PanelHtml(state) {
    var pack = state && state.live2Pack;
    var roster = adaptLive2Shops(pack && pack.records);
    var packed = applyLive2Pack(roster, pack);
    var scoped = live2ScopeShops(packed, state);
    var shops = filterLiveShops(packed, state);
    var charts = live2Charts(packed, scoped);
    var dashboard = wantsHomeLiveDashboard();
    var trio = liveChartHtml(charts.hero, true, dashboard) + liveChartHtml(charts.paid, true, dashboard) +
      liveChartHtml(charts.fee, true, dashboard);
    var cards = live2Cards(scoped, shops, roster.length ? pack.updatedAt : "");
    shops = sortLiveShops(feePickShops(shops, liveFeePick));
    var cardMap = {};
    cards.forEach(function (card) {
      cardMap[card.key] = card;
    });
    var ordered = orderedLive2Cards().map(function (card) { return cardMap[card.key] || card; });
    var indicators = dashboard ? liveDashboardHtml(trio, ordered, state) :
      '<div class="xm-hm-live-charts">' + trio + '</div><div class="xm-hm-live-cards">' +
      ordered.map(function (card) { return liveCardHtml(card, liveFeePick); }).join("") + '</div>';
    liveBoardSlot = "";
    return (
      liveDeskHtml(state) +
      live2FilterHtml(roster, state) +
      indicators +
      liveSearchHtml() +
      '<div class="xm-hm-panel">' +
      '<table class="xm-hm-table" style="min-width:' +
      liveTableMinW() +
      'px">' +
      liveColgroupHtml() +
      liveTheadHtml() +
      "<tbody>" +
      shops
        .map(function (row, i) {
          return liveShopRowHtml(row, i, "");
        })
        .join("") +
      "</tbody></table></div>"
    );
  }
  function paint(root, state) {
    hideShopSalesTip();
    var board = root.querySelector("#xm-hm");
    var allow = allowedHomeViews(state.user, state.people, state.dutyShops);
    if (state.view === "team" || state.view === "chief" || state.view === "board") {
      state.teamPane = state.view;
      state.view = "overview";
    }
    if (!allow[state.view]) {
      state.view = "company";
    }
    if (state.view === "overview" && state.teamPane && !canOpenOverviewPane(state.teamPane, state.user, state.people, state.dutyShops)) {
      state.teamPane = "";
    }
    useLiveScope(state.view);
    if (!cardSetOpen) {
      viewKey = state.view === "overview" ? state.teamPane || "team" : state.view || "company";
    }
    var teamView = state.view === "overview";
    var hide = viewKey === "team" || viewKey === "chief" ? teamHidden(hiddenCards()) : hiddenCards();
    var companySrc = !homeUserName(state.user)
      ? blankCompanyCards()
      : isHomeBoss(state.user)
        ? state.cards || blankCompanyCards()
        : state.ownCards || blankCompanyCards();
    var cards = arrangeCards(companySrc).filter(function (card) {
      return hide.indexOf(card.key) === -1;
    });
    var liveBoard = liveBoardOf(state);
    var live = liveBoard.live || blankLive();
    state.shownLive = live;
    var allShops = state.shops && state.shops.length ? state.shops : [];
    var shops = filterLiveShops(liveBoard.shops && liveBoard.shops.length ? liveBoard.shops : allShops, state);
    var teams = state.teams && state.teams.length ? state.teams : blankTeams();
    var hero = readChart(live.hero, blankLive().hero);
    var paid = readChart(live.paid, blankLive().paid);
    var fee = readChart(live.fee, blankLive().fee);
    var feeN = feeShopCounts(shops);
    var liveCards = pickLiveCards(live.cards).map(function (card) {
      if (card && card.key === "liveAt") {
        return Object.assign({}, card, { value: liveAtText(state && state.liveAt) });
      }
      if (card && card.key === "feeHot") {
        return Object.assign({}, card, { value: fmtInt(feeN.hot) });
      }
      if (card && card.key === "feeCold") {
        return Object.assign({}, card, { value: fmtInt(feeN.cold) });
      }
      return card;
    });
    shops = sortLiveShops(feePickShops(shops, liveFeePick));
    hideCardTip();
    hideLineTip(root);
    var searchDraft = liveSearchDraft(root);
    board.setAttribute("data-hm-js", HOME_JS_STAMP);
    board.classList.toggle("is-overview", state.view === "overview");
    board.classList.toggle("is-board", state.view === "overview" && state.teamPane === "board");
    board.classList.toggle("is-live", state.view === "live" || state.view === "live2");
    board.classList.toggle("is-live2", state.view === "live2");
    board.classList.toggle("is-week", state.view === "week");
    board.classList.toggle("is-team", state.view === "overview" && state.teamPane !== "board");
    board.classList.toggle("is-chief", state.view === "overview" && state.teamPane === "chief");
    Array.prototype.forEach.call(root.querySelectorAll("[data-view]"), function (btn) {
      var key = btn.getAttribute("data-view");
      btn.hidden = !allow[key];
      btn.classList.toggle("is-on", key === state.view);
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-range]"), function (btn) {
      btn.classList.toggle("is-on", btn.getAttribute("data-range") === state.range);
    });
    root.querySelector("#xm-hm-date-text").textContent = formatDashDate(state.from) + " 至 " + formatDashDate(state.to);
    var liveTrio = liveChartHtml(hero) + liveChartHtml(paid) + liveChartHtml(fee);
    root.querySelector("#xm-hm-sales").innerHTML = state.view === "company" ? liveTrio : "";
    var archiveNote = root.querySelector("#xm-hm-archive-note");
    var archiveMessage = state.rangeLoading ? "" : homeArchiveMessage(state.rangePack, state.prevPack);
    archiveNote.hidden = !archiveMessage;
    archiveNote.textContent = archiveMessage;
    root.querySelector("#xm-hm-kpis").innerHTML = cards.map(cardHtml).join("");
    var teamBox = root.querySelector("#xm-hm-teams");
    teamBox.hidden = !teamView;
    teamBox.innerHTML = teamView ? overviewBodyHtml(state) : "";
    Array.prototype.forEach.call(teamBox.querySelectorAll(".xm-hm-over-block"), function (block) {
      block.style.setProperty("--xm-hm-team-cols", String(Math.max(block.querySelectorAll(".xm-hm-team").length, 1)));
    });
    root.querySelector("#xm-hm-live").hidden = state.view !== "live" && state.view !== "live2";
    var feeStatus = root.querySelector("#xm-hm-fee-save");
    if (feeStatus) feeStatus.hidden = state.view !== "live" && state.view !== "live2";
    var weekBox = root.querySelector("#xm-hm-week");
    if (weekBox) {
      weekBox.hidden = state.view !== "week";
      if (state.view === "week") {
        var weekHtml = weekTableHtml(state.weekPack || blankWeekPack(), state.hiddenWeekColumns);
        // Other homepage requests can finish while someone is scrolling the report.
        if (weekHtml !== state.renderedWeekHtml) {
          var weekScroll = new Map();
          weekBox.querySelectorAll("[data-week-team-key]").forEach(function (team) {
            weekScroll.set(team.dataset.weekTeamKey, team.scrollLeft);
          });
          weekBox.innerHTML = weekHtml;
          state.renderedWeekHtml = weekHtml;
          weekBox.querySelectorAll("[data-week-team-key]").forEach(function (team) {
            var left = weekScroll.get(team.dataset.weekTeamKey);
            if (left) team.scrollLeft = left;
          });
        }
      }
    }
    root.querySelector("#xm-hm-board").hidden = true;
    if (!feeInputFocused()) {
    root.querySelector("#xm-hm-live").innerHTML =
      state.view === "live2"
        ? live2PanelHtml(state)
        : liveDeskHtml(state) +
          liveFilterHtml(allShops, state) +
          '<div class="xm-hm-live-charts">' +
          liveTrio +
          '</div><div class="xm-hm-live-cards">' +
          liveCards.map(function (card) {
            return liveCardHtml(card, liveFeePick);
          }).join("") +
          "</div>" +
          liveSearchHtml() +
          '<div class="xm-hm-panel">' +
          '<table class="xm-hm-table" style="min-width:' +
          liveTableMinW() +
          'px">' +
          liveColgroupHtml() +
          liveTheadHtml() +
          "<tbody>" +
          (liveBoardSlot = liveSlotOf(shops), shops).map(function (row, i) {
            return liveShopRowHtml(row, i, liveBoardSlot || state.liveAt);
          }).join("") +
          "</tbody></table></div>";
    }
    applyLiveRowPad(root);
    restoreShopColW(root);
    root.querySelector("#xm-hm-ladders").innerHTML = "";
    var gapSrc =
      state.view !== "overview"
        ? []
        : state.teamPane === "chief"
          ? state.chiefGaps || []
          : state.teamPane === "team"
            ? state.teamGaps || []
            : [].concat(state.teamGaps || [], state.chiefGaps || [], state.gaps || []);
    var gapText = gapSrc.filter(function (item) {
      return item.indexOf("人管有店") !== -1 || item.indexOf("韩梦凯 ·") !== -1;
    }).join("；");
    root.querySelector("#xm-hm-note").textContent = gapText
      ? "人管对不上：" + gapText
      : state.view === "live"
        ? "实时按付费中心的方式，用组织中心账号在服务器登录京麦，抓京麦成交和京准通付费。点掉线的店，在页面中间弹出这一家的登录画面。连接京麦登录还没有会话的店。在线只算 15 分钟内还在采集的店。"
        : state.view === "live2"
          ? state.live2Hint || "实时成交金额取京麦。实时付费金额取京准通当天的「总花费」，推广总花费按店铺汇总。实时付费ROI和付费成交额取京准通「非全站营销」。实时费比 =（实时付费金额 / 实时成交金额）× 100%。"
        : state.view === "week"
          ? "近七天业绩汇总：爬虫填店铺和当天数字，其余可手填；一键发送图片发到钉钉。"
          : homeErpNote(state.rangePack);
    root.querySelector("#xm-hm-pop h3").textContent =
      "卡片设置 · " + (viewKey === "team" ? "经理团队" : viewKey === "chief" ? "主管/储备" : "数据总揽");
    var setCards = state.view === "company" ? companySetCards(state.cards) : arrangeCards(state.cards || blankCompanyCards());
    var allOn = setCards.length > 0 && setCards.every(function (card) {
      return hide.indexOf(card.key) === -1;
    });
    var someOn = setCards.some(function (card) {
      return hide.indexOf(card.key) === -1;
    });
    root.querySelector("#xm-hm-card-opts").innerHTML =
      '<label class="xm-hm-pop-all"><input type="checkbox" data-hide-all' +
      (allOn ? " checked" : "") +
      " /> 全选</label>" +
      setCards
        .map(function (card) {
          return (
            '<label data-sort="' +
            escapeHtml(card.key) +
            '"><input type="checkbox" data-hide="' +
            escapeHtml(card.key) +
            '"' +
            (hide.indexOf(card.key) === -1 ? " checked" : "") +
            " /> " +
            escapeHtml(card.label) +
            "</label>"
          );
        })
        .join("");
    var allBox = root.querySelector("[data-hide-all]");
    if (allBox) {
      allBox.indeterminate = someOn && !allOn;
    }
    syncCardPop(root);
    syncHeadPop(root);
    restoreLiveSearchDraft(root, searchDraft);
  }
  function api(path, body, keepStatus) {
    return fetch(path, {
      method: body ? "POST" : "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      if (res.status === 401) {
        window.location.href = "/login";
        return null;
      }
      if (!res.ok) {
        return keepStatus ? { ok: false, status: res.status } : null;
      }
      return res.json().catch(function () {
        return null;
      });
    }).catch(function () {
      return null;
    });
  }
  function ensureFreshHome() {
    fetch("/api/home/summary", { credentials: "same-origin", cache: "no-store" })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (data) {
        var live = String((data && data.stamp) || "");
        if (live && live !== HOME_JS_STAMP) {
          window.location.replace("/home");
        }
      })
      .catch(function () {});
  }
  var COMPANY_CARD_DEFS = [
    { key: "payAmount", label: "支付金额 (支付)", accent: true, field: "payAmount", kind: "money", tip: "按支付时间统计的订单金额(包含无效单、代发单)" },
    { key: "adCost", label: "推广花费 (支付预估)", field: "totalPromotionCost", kind: "money", tip: "SPU推广费用" },
    { key: "refundAmount", label: "退款金额", field: "refundAmount", kind: "money", tip: "按退款成功时间统计的金额(包含未发货退款、已发货仅退款和已发货退货退款)" },
    {
      key: "adRatio",
      label: "推广花费 (支付预估) 占比",
      field: "promotionRate",
      kind: "rate",
      tip: "推广花费占支付金额的比例（按支付时间统计）\n计算公式：推广花费（支付预估）/支付金额（支付）100%（推广花费≤0时，按0计算：支付金额≤0时，按1计算）"
    },
    {
      key: "refundRate",
      label: "退款率 (按金额)",
      field: "refundRate",
      kind: "rate",
      tip: "按订单金额计算的退款率\n计算公式:退款金额/支付金额(支付)*100%"
    },
    {
      key: "profit",
      label: "利润 (支付预估)",
      field: "profit",
      kind: "money",
      tip: "统计时间内产生的利润（按支付时间统计）\n计算公式：净销售额（支付）-净货品成本（支付）-销售费用（支付）-发货费用（支付）-其他费用-自定义费用"
    },
    {
      key: "payQty",
      label: "销售单数 (支付)",
      field: "orderCount",
      kind: "int",
      tip: "剔除无效单和退款订单后的订单数(按支付时间统计)\n计算公式:销售单数(支付)-无效单订单数-普通单退款单数-代发单退款单数"
    },
    { key: "grossMargin", label: "大毛利率", field: "profitRate", kind: "rate", tip: "利润/支付金额" },
    { key: "platformFee", label: "平台花费 (支付预估)", field: "platformFee", kind: "money", tip: "支付金额（支付）对应的预估平台花费" },
    {
      key: "saleFee",
      label: "销售费用 (支付预估)",
      field: "saleFee",
      kind: "money",
      tip: "支付金额（支付）对应的预估销售费用\n计算公式：推广花费（支付预估）+平台花费（支付预估）+无效单佣金"
    },
    { key: "goodsCost", label: "总货款成本", field: "goodsCost", kind: "money", tip: "京小洁采购单成本+导入的货品成本" },
    { key: "invalid", label: "无效单金额", field: "invalidAmount", kind: "money", tip: "标记为无效单的订单支付金额" },
    { key: "netSales", label: "净销售额 (支付)", field: "netSales", kind: "money", tip: "净销售数对应的订单金额合计" },
    { key: "jdOrders", label: "京仓订单数量", field: "jdOrders", kind: "int", tip: "京仓订单数量（按支付时间统计）" },
    {
      key: "jdRatio",
      label: "京仓订单占比",
      field: "jdRatio",
      kind: "rate",
      tip: "京仓订单数量占销售订单数量的比例(按支付时间统计)\n计算公式:京仓订单数量（支付）/销售单数（支付）*100%"
    },
    {
      key: "netQty",
      label: "净销售件数 (支付)",
      field: "netSkuNum",
      kind: "int",
      tip: "剔除无效单和退款订单后的商品销售件数(按支付时间统计)\n计算公式:销售件数(支付)-无效单销售件数-普通单退款销售件数-代发单退款件数"
    },
    { key: "netGoodsCost", label: "净货款成本 (支付)", field: "netGoodsCost", kind: "money", tip: "剔除无效单和退款订单后的货品成本（按支付时间统计）" },
    {
      key: "netGoodsRatio",
      label: "净货品成本占比 (支付)",
      field: "netGoodsRate",
      kind: "rate",
      tip: "净货品成本占支付金额的比例（按支付时间统计）\n计算公式：净货款成本（支付）/支付金额（支付）*100%"
    }
  ];
  function asNum(value) {
    if (value == null || value === "" || value === "—") {
      return null;
    }
    var n = Number(String(value).replace(/,/g, ""));
    return isFinite(n) ? n : null;
  }
  function fmtMoney(value) {
    return fmtInt(value);
  }
  function fmtSpend(value) {
    var n = asNum(value);
    return n == null ? "—" : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtInt(value) {
    var n = asNum(value);
    return n == null ? "—" : Math.round(n).toLocaleString("en-US");
  }
  function fmtRate(value, unit) {
    var n = asNum(value);
    if (n == null) {
      return "—";
    }
    if (unit === "ratio" || Math.abs(n) <= 1) {
      n = n * 100;
    }
    return Math.round(n) + "%";
  }
  function fmtRoi(pay, ad) {
    var p = asNum(pay);
    var a = asNum(ad);
    if (p == null || a == null || a === 0) {
      return "—";
    }
    return (p / a).toFixed(2);
  }
  function trendOf(cur, prev) {
    var c = asNum(cur);
    var p = asNum(prev);
    if (c == null || p == null || p === 0) {
      return 0;
    }
    return ((c - p) / Math.abs(p)) * 100;
  }
  function sumField(rows, key) {
    var total = 0;
    var ok = false;
    (rows || []).forEach(function (row) {
      var n = asNum(row[key]);
      if (n != null) {
        total += n;
        ok = true;
      }
    });
    return ok ? total : null;
  }
  function withRates(sum) {
    var next = {
      payAmount: sum.payAmount,
      totalPromotionCost: sum.totalPromotionCost,
      refundAmount: sum.refundAmount,
      profit: sum.profit,
      orderCount: sum.orderCount,
      netOrderCount: sum.netOrderCount,
      todayPayAmount: sum.todayPayAmount,
      yesterdayPayAmount: sum.yesterdayPayAmount,
      profitRate: sum.profitRate,
      promotionRate: sum.promotionRate,
      refundRate: sum.refundRate,
      platformFee: sum.platformFee,
      saleFee: sum.saleFee,
      goodsCost: sum.goodsCost,
      invalidAmount: sum.invalidAmount,
      jdOrders: sum.jdOrders,
      jdRatio: sum.jdRatio,
      netSkuNum: sum.netSkuNum,
      netGoodsCost: sum.netGoodsCost,
      netGoodsRate: sum.netGoodsRate,
      netSales: sum.netSales != null ? sum.netSales : null
    };
    if (next.jdRatio == null && next.jdOrders != null && next.orderCount) {
      next.jdRatio = next.jdOrders / next.orderCount;
    }
    if (next.payAmount != null) {
      if (next.profit != null && next.profitRate == null) {
        next.profitRate = next.profit / next.payAmount;
      }
      if (next.totalPromotionCost != null && next.promotionRate == null) {
        next.promotionRate = next.totalPromotionCost / next.payAmount;
      }
      if (next.refundAmount != null) {
        next.netSales = next.payAmount - next.refundAmount;
        if (next.refundRate == null) {
          next.refundRate = next.refundAmount / next.payAmount;
        }
      }
      if (next.netGoodsRate == null && next.netGoodsCost != null && next.payAmount) {
        next.netGoodsRate = next.netGoodsCost / next.payAmount;
      }
    }
    return next;
  }
  var SUM_ADD = ["payAmount", "totalPromotionCost", "refundAmount", "profit", "orderCount", "netOrderCount", "todayPayAmount", "yesterdayPayAmount", "platformFee", "saleFee", "goodsCost", "invalidAmount", "jdOrders", "netSkuNum", "netGoodsCost"];
  function sumPack(rows) {
    var out = {};
    SUM_ADD.forEach(function (key) {
      out[key] = sumField(rows, key);
    });
    return withRates(out);
  }
  function summaryFrom(pack) {
    if (pack && pack.summary && pack.summary.payAmount != null) {
      return withRates(pack.summary);
    }
    return sumPack(pack && pack.records);
  }
  function homeErpNote(pack) {
    var info = pack && pack.dutyInfo;
    if (!info) return "正在按店铺责权读取星脉 ERP 归档。";
    if (info.unavailable) return "星脉 ERP 归档或店铺责权暂时无法读取。";
    if (!info.count) return "当前账号没有匹配的在营店铺。";
    if (info.salesSource === "missing") return "星脉 ERP 暂未返回所选日期的成交数据。";
    var source = info.salesSource === "archive" ? "星脉 ERP 店铺订单日报归档" : "星脉 ERP";
    return "按店铺责权统计 " + info.count + " 家在营店铺 · " + source +
      (info.ordersAvailable ? "。" : " · 当前来源未返回去重订单数。");
  }
  function homeArchiveIncomplete(pack) {
    var info = pack && pack.dutyInfo;
    return !!(info && (info.unavailable || (info.count && info.availableDays < info.expectedDays)));
  }
  function homeArchiveMessage(current, previous) {
    var info = current && current.dutyInfo;
    if (!info) return "";
    if (info.unavailable) return "星脉 ERP 归档暂时无法读取，请稍后重试。";
    if (homeArchiveIncomplete(current)) {
      return "所选时段已归档 " + info.availableDays + " / " + info.expectedDays + " 天，卡片仅汇总已归档日期。";
    }
    if (homeArchiveIncomplete(previous)) return "对比时段的星脉 ERP 归档尚未齐全，暂不显示环比。";
    if (info.legacyDays) return "部分日期的店铺日报正在补齐，缺少的指标暂显示为 —。";
    return "";
  }
  function blankCompanyCards() {
    return COMPANY_CARD_DEFS.map(function (def) {
      return { key: def.key, label: def.label, value: "", accent: !!def.accent, trend: "", tip: def.tip || "" };
    });
  }
  function companyCardsFrom(sum, prev) {
    sum = sum || {};
    prev = prev || {};
    return COMPANY_CARD_DEFS.map(function (def) {
      var cur = def.kind === "none" ? null : sum[def.field];
      var old = def.kind === "none" ? null : prev[def.field];
      var value = "—";
      if (def.kind === "money") {
        value = fmtMoney(cur);
      } else if (def.kind === "int") {
        value = fmtInt(cur);
      } else if (def.kind === "rate") {
        value = fmtRate(cur);
      }
      return { key: def.key, label: def.label, value: value, accent: !!def.accent, trend: cur == null || old == null || old === 0 ? "" : trendOf(cur, old), tip: def.tip || "" };
    });
  }
  function blankLive() {
    return {
      title: "实时看板",
      summary: { channels: 1, shops: 0 },
      hero: { key: "jingmai", label: "实时总成交金额", value: "—", yestText: "—", delta: "", yesterday: [], today: [], yesterdayHour: [], todayHour: [], hours: 24 },
      paid: spendChartOf(null),
      fee: feeChartOf(null),
      cards: liveCardsOf(),
      shops: []
    };
  }
  function blankTeams() {
    return blankRoleTeams("经理");
  }
  function blankRoleTeams(role) {
    if (role === "主管") {
      return [{ key: "chief", name: "主管", cards: blankCompanyCards(), shops: [] }];
    }
    return [
      { key: "shen", name: "沈子晗", cards: blankCompanyCards(), shops: [] },
      { key: "han", name: "韩梦凯", cards: blankCompanyCards(), shops: [] }
    ];
  }
  function blankLadders() {
    var cols = [
      { title: "主管储备排行榜", rows: [] },
      { title: "运营排行榜", rows: [] }
    ];
    return [
      { key: "perf", title: "业绩排行榜", unit: "支付金额", columns: cols },
      { key: "profit", title: "利润排行榜", unit: "利润", columns: cols.map(function (col) {
        return { title: col.title, rows: [] };
      }) }
    ];
  }
  function blankShownCards(cards) {
    return (cards || []).map(function (card) {
      return Object.assign({}, card, { value: "", trend: "" });
    });
  }
  function blankShownShops(shops) {
    return (shops || []).map(function (shop) {
      var metrics = {};
      SHOP_CARD_KEYS.forEach(function (key) {
        metrics[key] = "";
      });
      return Object.assign({}, shop, { metrics: metrics });
    });
  }
  function blankShownRows(rows) {
    return (rows || []).map(function (row) {
      return Object.assign({}, row, { amount: "" });
    });
  }
  function blankShownLadders(ladders) {
    return (ladders || []).map(function (ladder) {
      return Object.assign({}, ladder, {
        columns: (ladder.columns || []).map(function (col) {
          return Object.assign({}, col, {
            rows: blankShownRows(col.rows),
            blocks: (col.blocks || []).map(function (block) {
              return Object.assign({}, block, { rows: blankShownRows(block.rows) });
            })
          });
        })
      });
    });
  }
  function blankShownTeam(team) {
    return Object.assign({}, team, {
      cards: blankShownCards(team && team.cards),
      shops: blankShownShops(team && team.shops)
    });
  }
  function clearRangeData(state) {
    if (!state) {
      return state;
    }
    state.cards = blankShownCards(state.cards && state.cards.length ? state.cards : blankCompanyCards());
    state.ownCards = state.cards;
    state.teams = (state.teams || []).map(blankShownTeam);
    state.chiefs = (state.chiefs || []).map(blankShownTeam);
    state.ladders = blankShownLadders(state.ladders && state.ladders.length ? state.ladders : blankLadders());
    return state;
  }
  function clearLiveShown(state) {
    if (!state) {
      return state;
    }
    var blank = blankLive();
    var live = state.live || blank;
    state.live = Object.assign({}, live, {
      hero: Object.assign({}, live.hero || {}, { value: "" }),
      paid: Object.assign({}, live.paid || {}, { value: "" }),
      fee: Object.assign({}, live.fee || {}, { value: "" }),
      cards: (live.cards && live.cards.length ? live.cards : blank.cards).map(function (card) {
        return Object.assign({}, card, { value: "", extra: "" });
      })
    });
    state.shops = (state.shops || []).map(function (row) {
      return Object.assign({}, row, {
        liveAmount: "",
        paidAmount: "",
        profit: "",
        roi: "",
        paidDeal: "",
        feeRate: ""
      });
    });
    return state;
  }
  function erpQuery(from, to) {
    return (
      "payTimeStart=" +
      encodeURIComponent(from + " 00:00:00") +
      "&payTimeEnd=" +
      encodeURIComponent(to + " 23:59:59")
    );
  }
  function shiftYmd(ymd, days) {
    var parts = String(ymd || "").split("-").map(Number);
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days)));
  }
  function previousDates(from, to) {
    var start = new Date(from + "T00:00:00+08:00").getTime();
    var end = new Date(to + "T00:00:00+08:00").getTime();
    var days = Math.round((end - start) / 86400000) + 1;
    var prevTo = shiftYmd(from, -1);
    return { from: shiftYmd(prevTo, -(days - 1)), to: prevTo };
  }
  function normShopId(value) {
    var id = String(value == null ? "" : value).trim();
    return id;
  }
  function erpRecordId(row) {
    return normShopId(row && (row.shopId || row.id));
  }
  function withShopIds(records) {
    return (records || []).map(function (row) {
      var id = erpRecordId(row);
      if (!id || (row && row.shopId === id)) {
        return row;
      }
      return Object.assign({}, row, { shopId: id });
    });
  }
  var packMemo = {};
  function fetchRangePack(from, to, user) {
    var key = homeUserName(user) + "|" + String(from) + "|" + String(to);
    var now = Date.now();
    var hit = packMemo[key];
    if (hit && now - hit.at < 15000) {
      return hit.promise;
    }
    var promise = api("/api/home/erp-kpis?" + erpQuery(from, to), undefined, true).then(function (pack) {
      if (!pack || !pack.ok || !pack.dutyTotals) {
        if (packMemo[key] && packMemo[key].promise === promise) delete packMemo[key];
        return { records: [], summary: {}, dutyInfo: { unavailable: true } };
      }
      return { records: withShopIds(pack.records || []), summary: pack.dutyTotals, dutyInfo: pack.dutyInfo };
    });
    packMemo[key] = { at: now, promise: promise };
    promise.then(function () {}, function () {
      if (packMemo[key] && packMemo[key].promise === promise) {
        delete packMemo[key];
      }
    });
    return promise;
  }
  function mapByShopId(records) {
    var map = {};
    (records || []).forEach(function (row) {
      var id = erpRecordId(row);
      if (id) {
        map[id] = row;
      }
    });
    return map;
  }
  function shopDisplayName(shop) {
    return (shop && (shop.storeName || shop.name || shop.shopName)) || "—";
  }
  function shopErpId(shop) {
    if (!shop) {
      return "";
    }
    var keys = ["storeId", "erpShopId", "erpId", "platformShopId", "jdShopId", "shopCode"];
    var i;
    for (i = 0; i < keys.length; i++) {
      var id = normShopId(shop[keys[i]]);
      if (id) {
        return id;
      }
    }
    var shopId = normShopId(shop.shopId);
    return shopId && shopId !== String(shop.id == null ? "" : shop.id) ? shopId : "";
  }
  function normShopName(value) {
    return String(value == null ? "" : value).replace(/\s+/g, "").toLowerCase();
  }
  function mapByShopName(records) {
    var map = {};
    (records || []).forEach(function (row) {
      var name = String((row && (row.shopName || row.storeName || row.name)) || "").trim();
      if (!name) {
        return;
      }
      map[name] = row;
      map[normShopName(name)] = row;
    });
    return map;
  }
  function resolveErpId(shop, catalogByName) {
    var id = shopErpId(shop);
    if (id) {
      return id;
    }
    var name = shopDisplayName(shop);
    var hit = (catalogByName && (catalogByName[name] || catalogByName[normShopName(name)])) || null;
    if (!hit) {
      return "";
    }
    return normShopId(hit.shopId || hit.id);
  }
  function shopNotOperating(row) {
    var key = String((row && (row.statusKey || row.status)) || "").trim();
    return (
      key === "closed" ||
      key === "idle" ||
      key === "不运营" ||
      key === "闲置" ||
      key === "闲置中"
    );
  }
  function orgIdleNames(orgPack) {
    var map = {};
    ((orgPack && orgPack.stores) || []).forEach(function (row) {
      if (!shopNotOperating(row)) {
        return;
      }
      var name = String((row && (row.storeName || row.shopName || row.shop)) || "").trim();
      if (name) {
        map[normShopName(name)] = true;
      }
    });
    return map;
  }
  function dutyShopsFrom(orgPack, peopleShops) {
    if (orgPack && Object.prototype.toString.call(orgPack.stores) === "[object Array]") {
      return orgPack.stores.filter(function (row) {
        return row && !shopNotOperating(row) && row.kind !== "店群";
      });
    }
    return ((peopleShops && peopleShops.shops) || []).filter(function (shop) {
      return shop && shop.kind !== "店群";
    });
  }
  function personOwnsShop(person, shop) {
    if (!person || !shop) {
      return false;
    }
    var name = String(person.name || "").trim();
    if (!name) {
      return false;
    }
    if (String(shop.owner || "").trim() === name || String(shop.lead || "").trim() === name || String(shop.supervisor || "").trim() === name || String(shop.assistant || "").trim() === name) {
      return true;
    }
    if (person.role === "经理") {
      var line = String(shop.team || "") + String(shop.chief || "") + String(shop.pack || "");
      if (line.indexOf(name) !== -1) {
        return true;
      }
    }
    return (person.visibleShops || []).indexOf(shopDisplayName(shop)) !== -1;
  }
  function shanghaiHour() {
    return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", hour: "2-digit", hour12: false }).format(new Date()).slice(0, 2)) || 0;
  }
  function repeatHours(value, slots) {
    var out = [];
    var i;
    for (i = 0; i < (slots || 24); i += 1) {
      out.push(Number(value) || 0);
    }
    return out;
  }
  function padHours(hourly, slots) {
    slots = slots || 24;
    var src = [];
    var i;
    var raw = hourly && hourly.length ? hourly : [];
    for (i = 0; i < slots; i += 1) {
      src.push(Number(raw[i]) || 0);
    }
    return src;
  }
  function hoursHaveNow(hourly) {
    if (!hourly || hourly.length < 3) {
      return false;
    }
    var src = padHours(hourly, 24);
    var h = shanghaiHour();
    var i;
    for (i = 0; i <= h && i < src.length; i += 1) {
      if (Number(src[i]) > 0) {
        return true;
      }
    }
    return false;
  }
  function todayHours(hourly) {
    return padHours(hourly, 24).slice(0, Math.min(24, shanghaiHour() + 1));
  }
  function cumHours(list) {
    var sum = 0;
    return (list || []).map(function (n) {
      sum += Number(n) || 0;
      return sum;
    });
  }
  function payFit(pay, total) {
    var src = pay || [];
    var s = 0;
    var i = 0;
    for (; i < src.length; i += 1) {
      s += Number(src[i]) || 0;
    }
    if (total == null || !s) {
      return [];
    }
    return src.map(function (v) {
      return ((Number(v) || 0) / s) * total;
    });
  }
  function seriesOf(hourly, fallback) {
    if (hourly && hourly.length) {
      return hourly;
    }
    return fallback == null ? [] : [fallback, fallback];
  }
  function payOfRow(row) {
    if (!row) {
      return null;
    }
    if (row.todayPayAmount != null && row.todayPayAmount !== "") {
      return asNum(row.todayPayAmount);
    }
    return asNum(row.payAmount);
  }
  function payOfPack(pack) {
    var rows = (pack && pack.records) || [];
    if (rows.length) {
      var total = 0;
      var hit = false;
      rows.forEach(function (row) {
        var n = payOfRow(row);
        if (n != null) {
          total += n;
          hit = true;
        }
      });
      if (hit) {
        return total;
      }
    }
    var sum = summaryFrom(pack);
    return sum.todayPayAmount != null ? sum.todayPayAmount : sum.payAmount;
  }
  function sumLocalPaid(records) {
    var spend = 0;
    var deal = 0;
    var gmv = 0;
    var gmvHit = false;
    var n = 0;
    (records || []).forEach(function (row) {
      var s = asNum(row && (row.paidAmount != null ? row.paidAmount : row.totalPromotionCost));
      var p = asNum(row && (row.paidDeal != null ? row.paidDeal : row.payAmount));
      var g = asNum(row && (row.liveAmount != null ? row.liveAmount : row.jingmaiGmv));
      if (s != null) {
        spend += s;
      }
      if (p != null) {
        deal += p;
      }
      if (g != null) {
        gmv += g;
        gmvHit = true;
      }
      n += 1;
    });
    return n
      ? {
          spend: spend,
          paidDeal: deal,
          liveAmount: gmvHit ? gmv : null,
          feeRate: gmvHit && gmv ? spend / gmv : deal ? spend / deal : null,
          roi: spend ? (deal || gmv) / spend : null,
          shops: n
        }
      : {};
  }
  var LIVE_DAY_KEY = "xm-home-live-yday";
  function emptyLiveDayNums() {
    return { jingmai: null, spend: null, fee: null, jingmaiAt: [], spendAt: [], feeAt: [] };
  }
  function liveDayYmd() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
  function readLiveDay(key) {
    var blank = { ymd: liveDayYmd(), today: emptyLiveDayNums(), yest: emptyLiveDayNums() };
    try {
      if (typeof localStorage === "undefined") {
        return blank;
      }
      var raw = JSON.parse(localStorage.getItem(key || LIVE_DAY_KEY) || "null");
      if (!raw || typeof raw !== "object") {
        return blank;
      }
      raw.today = raw.today || emptyLiveDayNums();
      raw.yest = raw.yest || emptyLiveDayNums();
      return raw;
    } catch (err) {
      return blank;
    }
  }
  function writeLiveDay(store, key) {
    try {
      if (typeof localStorage === "undefined") {
        return;
      }
      localStorage.setItem(key || LIVE_DAY_KEY, JSON.stringify(store));
    } catch (err) {}
  }
  function rollLiveDay(store) {
    var ymd = liveDayYmd();
    store = store || { ymd: "", today: emptyLiveDayNums(), yest: emptyLiveDayNums() };
    if (store.ymd && store.ymd !== ymd) {
      store.yest = store.today || emptyLiveDayNums();
      store.today = emptyLiveDayNums();
    }
    store.ymd = ymd;
    store.today = store.today || emptyLiveDayNums();
    store.yest = store.yest || emptyLiveDayNums();
    return store;
  }
  function stampAt(list, value) {
    var h = shanghaiHour();
    var out = padHours(list, 24);
    if (value == null) {
      return out;
    }
    out[h] = value;
    return out;
  }
  function stampPick(list, fallback) {
    var h = shanghaiHour();
    var src = list || [];
    var i;
    var n;
    for (i = Math.min(h, Math.max(src.length - 1, 0)); i >= 0; i -= 1) {
      n = asNum(src[i]);
      if (n != null) {
        return n;
      }
    }
    return fallback == null ? null : asNum(fallback);
  }
  function hourCum(hourly, fallback) {
    var h = shanghaiHour();
    if (hourly && hourly.length > 2) {
      var sum = 0;
      padHours(hourly, 24).slice(0, h + 1).forEach(function (n) {
        sum += Number(n) || 0;
      });
      return sum;
    }
    return fallback == null ? null : asNum(fallback);
  }
  function hourFlat(hourly, fallback) {
    var h = shanghaiHour();
    if (hourly && hourly.length > 2) {
      var n = asNum(padHours(hourly, 24)[h]);
      if (n != null) {
        return n;
      }
    }
    return fallback == null ? null : asNum(fallback);
  }
  function keepLiveDay(input, key) {
    input = input || {};
    var store = rollLiveDay(readLiveDay(key));
    if (input.jingmai != null) {
      store.today.jingmai = input.jingmai;
      store.today.jingmaiAt = stampAt(store.today.jingmaiAt, input.jingmai);
    }
    if (input.spend != null) {
      store.today.spend = input.spend;
      store.today.spendAt = stampAt(store.today.spendAt, input.spend);
    }
    if (input.fee != null) {
      store.today.fee = input.fee;
      store.today.feeAt = stampAt(store.today.feeAt, input.fee);
    }
    if (input.yestJingmai != null) {
      store.yest.jingmai = input.yestJingmai;
    }
    if (input.yestSpend != null) {
      store.yest.spend = input.yestSpend;
    }
    if (input.yestFee != null) {
      store.yest.fee = input.yestFee;
    }
    writeLiveDay(store, key);
    var hourly = input.hourly || {};
    var yestJingmai = hourCum(hourly.yesterdayPay, null);
    if (yestJingmai == null) {
      yestJingmai = stampPick(store.yest.jingmaiAt, store.yest.jingmai);
    }
    var yestSpend = hourCum(hourly.yesterdaySpend, null);
    if (yestSpend == null) {
      yestSpend = stampPick(store.yest.spendAt, store.yest.spend);
    }
    var yestFee = hourFlat(hourly.yesterdayFee, null);
    if (yestFee == null) {
      yestFee = stampPick(store.yest.feeAt, store.yest.fee);
    }
    return {
      jingmai: input.jingmai != null ? input.jingmai : store.today.jingmai,
      spend: input.spend != null ? input.spend : store.today.spend,
      fee: input.fee != null ? input.fee : store.today.fee,
      yestJingmai: yestJingmai,
      yestSpend: yestSpend,
      yestFee: yestFee,
      hourly: hourly,
      todayStamps: store.today,
      yestStamps: store.yest
    };
  }
  function localHourlyOf(local) {
    var hourly = Object.assign({}, (local && local.hourly) || {});
    var yestH = (local && local.yesterday && local.yesterday.hourly) || {};
    if (!hoursHaveNow(hourly.yesterdaySpend)) {
      hourly.yesterdaySpend = hoursHaveNow(yestH.todaySpend)
        ? yestH.todaySpend
        : hoursHaveNow(yestH.yesterdaySpend)
          ? yestH.yesterdaySpend
          : hourly.yesterdaySpend;
    }
    if (!hoursHaveNow(hourly.yesterdayFee)) {
      hourly.yesterdayFee = hoursHaveNow(yestH.todayFee)
        ? yestH.todayFee
        : hoursHaveNow(yestH.yesterdayFee)
          ? yestH.yesterdayFee
          : hourly.yesterdayFee;
    }
    if (!hoursHaveNow(hourly.yesterdayPay)) {
      hourly.yesterdayPay = hoursHaveNow(yestH.todayPay)
        ? yestH.todayPay
        : hoursHaveNow(yestH.yesterdayPay)
          ? yestH.yesterdayPay
          : hourly.yesterdayPay;
    }
    return hourly;
  }
  function spendChartOf(spend, yestSpend, hourly) {
    hourly = hourly || {};
    var hasHourly = hoursHaveNow(hourly.todaySpend);
    var hasYestHour = hoursHaveNow(hourly.yesterdaySpend);
    var stampYest = !hasYestHour && hourly.yesterdaySpendNow && hourly.yesterdaySpendNow.length > 2;
    var yestHour = hasYestHour
      ? padHours(hourly.yesterdaySpend, 24)
      : stampYest
        ? padHours(hourly.yesterdaySpendNow, 24)
        : seriesOf(hourly.yesterdaySpend, yestSpend);
    var todayHour = hasHourly ? todayHours(hourly.todaySpend) : seriesOf(null, spend);
    var hasSpend = spend != null;
    var yestNow = hourCum(hourly.yesterdaySpend, null);
    if (yestNow == null) {
      yestNow = stampPick(hourly.yesterdaySpendNow, yestSpend);
    }
    return {
      key: "spend",
      label: "推广总花费",
      value: hasSpend ? fmtMoney(spend) : "—",
      yestText: yestNow != null ? fmtMoney(yestNow) : "—",
      delta: hasSpend && yestNow != null ? trendOf(spend, yestNow) : "",
      yesterday: hasYestHour ? cumHours(yestHour) : stampYest ? yestHour : yestNow != null ? yestHour : [],
      today: hasHourly ? cumHours(todayHour) : hasSpend ? todayHour : [],
      yesterdayHour: hasYestHour || stampYest ? yestHour : [],
      todayHour: hasHourly ? todayHour : [],
      hours: 24
    };
  }
  function feeChartOf(rate, yestRate, hourly) {
    hourly = hourly || {};
    var hasHourly = hoursHaveNow(hourly.todayFee);
    var hasYestHour = hoursHaveNow(hourly.yesterdayFee);
    var stampYest = !hasYestHour && hourly.yesterdayFeeNow && hourly.yesterdayFeeNow.length > 2;
    var yestHour = hasYestHour
      ? padHours(hourly.yesterdayFee, 24)
      : stampYest
        ? padHours(hourly.yesterdayFeeNow, 24)
        : seriesOf(hourly.yesterdayFee, yestRate);
    var todayHour = hasHourly ? todayHours(hourly.todayFee) : seriesOf(null, rate);
    var hasRate = rate != null;
    var yestNow = hourFlat(hourly.yesterdayFee, null);
    if (yestNow == null) {
      yestNow = stampPick(hourly.yesterdayFeeNow, yestRate);
    }
    return {
      key: "fee",
      label: "实时费比",
      value: hasRate ? fmtRate(rate) : "—",
      yestText: yestNow != null ? fmtRate(yestNow) : "—",
      delta: hasRate && yestNow != null ? trendOf(rate, yestNow) : "",
      yesterday: hasYestHour || stampYest ? yestHour : yestNow != null ? yestHour : [],
      today: hasHourly ? todayHour : hasRate ? todayHour : [],
      yesterdayHour: hasYestHour || stampYest ? yestHour : [],
      todayHour: hasHourly ? todayHour : [],
      hours: 24,
      unit: "rate",
      lineMode: "flat"
    };
  }
  function liveCardsOf(sum, liveAt) {
    sum = sum || {};
    return [
      { key: "livePay", label: "实时付费成交额", value: sum.paidDeal != null ? fmtMoney(sum.paidDeal) : "—" },
      { key: "roi", label: "付费成交ROI", value: sum.roi != null ? fmtRoi(sum.paidDeal, sum.spend) : "—" },
      { key: "livePaid", label: "实时付费接入店铺数量", value: sum.shops != null ? fmtInt(sum.shops) : "0" },
      { key: "feeHot", label: "实时付费超标店铺", value: "0" },
      { key: "feeCold", label: "实时费比低店铺", value: "0" },
      { key: "liveAt", label: "更新时间", value: liveAtText(liveAt) }
    ];
  }
  function liveBoardOf(state, dutyKeys, pick) {
    var keys = livePickKeys(state, dutyKeys === undefined ? liveDutyKeys(state) : dutyKeys, pick);
    var local = scopeLocalPaid((state && state.localPaid) || emptyLocalPaid(), keys);
    var live = fillLocalPaid(blankLive(), local, { stores: (state && state.dutyShops) || [] });
    return { live: live, shops: live.shops || [] };
  }
  function mixFeeHours(shops, hourKey) {
    var out = [], i, hit = 0, last = 0;
    for (i = 0; i < 24; i += 1) {
      var num = 0, den = 0, k = (i < 10 ? "0" : "") + i + ":00";
      (shops || []).forEach(function (s) {
        var h = s && s[hourKey || "payHours"];
        var g = asNum(h && (Array.isArray(h) ? h[i] : h[k] != null ? h[k] : h[i]));
        var f = asNum(String((s && s.feeRate) || "").replace("%", ""));
        if (g && f != null) {
          num += (f > 1 ? f / 100 : f) * g;
          den += g;
        }
      });
      if (den) {
        last = num / den;
        hit = 1;
      }
      out[i] = last;
    }
    return hit ? out : [];
  }
  function emptyLocalPaid() {
    return {
      ok: true,
      source: "jingmai-local",
      updatedAt: "",
      summary: {},
      records: [],
      yesterday: { records: [], summary: {}, hourly: {} },
      feeTargets: {}
    };
  }
  function liveDayOf(row) {
    var raw = String((row && (row.date || row.day || row.bizDate || row.capturedAt || row.ingestedAt)) || "");
    var m = raw.match(/(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : "";
  }
  function liveShopName(row) {
    return String((row && (row.shopName || row.shop || row.store || row["店铺名称"])) || "").trim();
  }
  function liveList(pack, keys) {
    var i;
    var nest;
    if (!pack || typeof pack !== "object") {
      return [];
    }
    for (i = 0; i < keys.length; i += 1) {
      if (Array.isArray(pack[keys[i]])) {
        return pack[keys[i]];
      }
    }
    nest = pack.data || pack.result || pack.payload;
    if (nest && typeof nest === "object") {
      for (i = 0; i < keys.length; i += 1) {
        if (Array.isArray(nest[keys[i]])) {
          return nest[keys[i]];
        }
      }
    }
    return [];
  }
  function livePaidRow(row, source) {
    var shop = liveShopName(row);
    var spend;
    var jingmai;
    var deal;
    var fee;
    if (!shop) {
      return null;
    }
    spend = asNum(row.paidAmount != null ? row.paidAmount : row.spend != null ? row.spend : row.totalPromotionCost);
    jingmai = asNum(row.jingmaiGmv != null ? row.jingmaiGmv : row.liveAmount != null ? row.liveAmount : row.dealAmount != null ? row.dealAmount : row.gmv);
    deal = asNum(row.paidDeal != null ? row.paidDeal : row.totalOrderAmount != null ? row.totalOrderAmount : row.payAmount);
    fee = asNum(row.feeRate != null ? row.feeRate : row.realFeeRatio != null ? row.realFeeRatio : row.promotionRate);
    if (fee === 0) {
      fee = null;
    }
    if (fee == null && spend != null && jingmai) {
      fee = spend / jingmai;
    }
    return {
      shopName: shop,
      shop: shop,
      source: source,
      date: liveDayOf(row),
      paidAmount: spend,
      paidDeal: deal != null ? deal : jingmai,
      liveAmount: jingmai,
      jingmaiGmv: jingmai,
      feeRate: fee,
      roi: asNum(row.roi),
      accountId: String((row && (row.accountId || row.jzAccount)) || "").trim(),
      capturedAt: String((row && (row.capturedAt || row.ingestedAt)) || ""),
      success: String((row && (row.success || row.jzOk)) || ""),
      feeLo: asNum(row.feeLo != null ? row.feeLo : row.feeMin),
      feeHi: asNum(row.feeHi != null ? row.feeHi : row.feeMax)
    };
  }
  function mergeLivePaid(han, shen, jingmai, ymd) {
    var map = {};
    function pickAmt(a, b) {
      if (a == null) {
        return b;
      }
      if (b == null) {
        return a;
      }
      return a >= b ? a : b;
    }
    function add(list, source) {
      (list || []).forEach(function (row) {
        var day = liveDayOf(row);
        var rec;
        var cur;
        if (day && ymd && day !== ymd) {
          return;
        }
        rec = livePaidRow(row, source);
        if (!rec) {
          return;
        }
        cur = map[rec.shopName];
        map[rec.shopName] = cur
          ? Object.assign({}, cur, rec, {
              paidAmount: rec.paidAmount != null ? rec.paidAmount : cur.paidAmount,
              paidDeal: rec.paidDeal != null ? rec.paidDeal : cur.paidDeal,
              liveAmount: pickAmt(rec.liveAmount, cur.liveAmount),
              jingmaiGmv: pickAmt(rec.jingmaiGmv, cur.jingmaiGmv),
              capturedAt: rec.capturedAt || cur.capturedAt,
              source: cur.source && rec.source && cur.source !== rec.source ? "han+shen" : rec.source || cur.source
            })
          : rec;
      });
    }
    add(liveList(han, ["shops", "rows", "items", "records"]), "han");
    add(liveList(shen, ["rows", "shops", "items", "records"]), "shen");
    add(liveList(jingmai, ["shops", "rows"]), "shen");
    return {
      ok: true,
      source: "jingmai-local",
      records: Object.keys(map).map(function (name) {
        return map[name];
      }),
      yesterday: { records: [] },
      hourly: {},
      summary: {}
    };
  }
  function scopeLocalPaid(pack, keys) {
    var src = pack || emptyLocalPaid();
    function onDuty(row) {
      var name = normShopName((row && (row.shopName || row.shop)) || "");
      var id = normShopId(row && (row.shopId || row.id));
      return (name && keys["name:" + name]) || (id && keys["id:" + id]);
    }
    if (!keys) {
      return src;
    }
    var yest = src.yesterday || { records: [] };
    return Object.assign({}, src, {
      records: (src.records || []).filter(onDuty),
      yesterday: Object.assign({}, yest, { records: (yest.records || []).filter(onDuty) })
    });
  }
  function sortLiveShops(shops) {
    return (shops || []).slice().sort(function (a, b) {
      return (asNum(b && b.liveAmount) || 0) - (asNum(a && a.liveAmount) || 0);
    });
  }
  function splitShopNames(raw) {
    var out = [];
    String(raw == null ? "" : raw).split(/[、,，;；]/).forEach(function (part) {
      part = String(part || "").trim();
      if (part && out.indexOf(part) === -1) {
        out.push(part);
      }
    });
    return out;
  }
  function orgStoreNames(row) {
    if (!row) {
      return [];
    }
    return splitShopNames(row.storeName || row.shopName || row.shop || row.name).concat(splitShopNames(row.formerNames));
  }
  function indexOrgStores(orgPack) {
    var stores = Array.isArray(orgPack) ? orgPack : (orgPack && orgPack.stores) || [];
    var byName = {};
    var byId = {};
    stores.forEach(function (row) {
      if (!row) {
        return;
      }
      orgStoreNames(row).forEach(function (name) {
        byName[name] = row;
        byName[normShopName(name)] = row;
      });
      var id = normShopId(row.shopId || row.storeId);
      if (id) {
        byId[id] = row;
      }
    });
    return { byName: byName, byId: byId };
  }
  function orgStoreForShop(shop, index) {
    if (!shop || !index) {
      return null;
    }
    var id = normShopId(shop.shopId || shop.storeId || shop.id);
    if (id && index.byId[id]) {
      return index.byId[id];
    }
    var name = String(shop.shop || shop.shopName || "").trim();
    return index.byName[name] || index.byName[normShopName(name)] || null;
  }
  function markShopSeen(seen, name, orgRow) {
    function mark(n) {
      if (!n) {
        return;
      }
      seen[n] = true;
      seen[normShopName(n)] = true;
    }
    mark(name);
    orgStoreNames(orgRow).forEach(mark);
  }
  function localShopPaid(row) {
    var pay = row && (row.paidDeal != null ? row.paidDeal : row.payAmount);
    var spend = row && (row.paidAmount != null ? row.paidAmount : row.totalPromotionCost);
    var gmv = row && (row.liveAmount != null ? row.liveAmount : row.jingmaiGmv);
    var fee = row && (row.feeRate != null ? row.feeRate : row && row.realFeeRatio != null ? row.realFeeRatio : row && row.promotionRate);
    if ((fee == null || fee === 0) && spend != null) {
      var base = asNum(gmv != null ? gmv : pay);
      if (base) {
        fee = spend / base;
      }
    }
    var roi = fmtRoi(pay, spend);
    if (roi === "—" && row && asNum(row.roi) != null) {
      roi = asNum(row.roi).toFixed(2);
    }
    return {
      paidAmount: fmtMoney(spend),
      roi: roi,
      paidDeal: fmtMoney(pay),
      feeRate: fmtRate(fee),
      jzAccount: String((row && (row.accountId || row.jzAccount)) || "").trim() || "—",
      jzOk: String((row && (row.success || row.jzOk)) || "").trim() || "—",
      online: row && row.online === true,
      offline: row && row.offline === true,
      offlineReason: row && row.offlineReason ? String(row.offlineReason) : "",
      adsFailed: row && row.adsFailed === true,
      adsReason: row && row.adsReason ? String(row.adsReason) : "",
      loginExpired: row && row.loginExpired === true,
      capturedAt: row && (row.capturedAt || row.ingestedAt),
      feeLo: row && (row.feeLo != null ? row.feeLo : row.feeMin),
      feeHi: row && (row.feeHi != null ? row.feeHi : row.feeMax),
      paidIn: true
    };
  }
  function fillLocalPaid(live, local, orgPack) {
    live = live || blankLive();
    var rows = (local && local.records) || [];
    var yestRows = (local && local.yesterday && local.yesterday.records) || [];
    var offlineNames = {};
    rows.forEach(function (row) {
      if (row && row.online === false) {
        var offName = String((row.shopName || row.shop) || "");
        if (offName) {
          offlineNames[offName] = true;
        }
      }
    });
    var liveRows = rows.filter(function (row) {
      return !row || row.online !== false;
    });
    var yestOnline = yestRows.filter(function (row) {
      return !offlineNames[String((row && (row.shopName || row.shop)) || "")];
    });
    var sum = liveRows.length ? sumLocalPaid(liveRows) : {};
    var yestSum = yestOnline.length ? sumLocalPaid(yestOnline) : {};
    var orgIndex = indexOrgStores(orgPack);
    var hourly = localHourlyOf(local);
    var yestSpendH = hoursHaveNow(hourly.yesterdaySpend) ? hourly.yesterdaySpend : [];
    var yestPayH = hoursHaveNow(hourly.yesterdayPay) ? hourly.yesterdayPay : [];
    var todayPayH = hoursHaveNow(hourly.todayPay) ? hourly.todayPay : [];
    var sT = 0, sY = 0, i;
    for (i = 0; i < todayPayH.length; i += 1) sT += Number(todayPayH[i]) || 0;
    for (i = 0; i < yestPayH.length; i += 1) sY += Number(yestPayH[i]) || 0;
    if (yestSum.spend == null && sum.spend != null && sT && sY) yestSum.spend = sum.spend * (sY / sT);
    if (yestSum.feeRate == null && yestSum.spend != null && sY) yestSum.feeRate = yestSum.spend / sY;
    if (hoursHaveNow(hourly.todaySpend) && sum.spend != null) {
      hourly.todaySpend = payFit(hourly.todaySpend, sum.spend);
    } else if (!hoursHaveNow(hourly.todaySpend)) {
      hourly.todaySpend = payFit(yestSpendH.length ? yestSpendH : yestPayH.length ? yestPayH : todayPayH, sum.spend);
    }
    if (hoursHaveNow(hourly.yesterdaySpend) && yestSum.spend != null) {
      hourly.yesterdaySpend = payFit(hourly.yesterdaySpend, yestSum.spend);
    } else if (!hoursHaveNow(hourly.yesterdaySpend)) {
      hourly.yesterdaySpend = payFit(yestPayH, yestSum.spend);
    }
    if (rows.length) {
      var map = {};
      function putPaid(key, row) {
        if (!key || map[key]) {
          return;
        }
        map[key] = row;
        var n = normShopName(key);
        if (n && !map[n]) {
          map[n] = row;
        }
      }
      rows.forEach(function (row) {
        var name = String((row && (row.shopName || row.shop)) || "").trim();
        if (!name) {
          return;
        }
        putPaid(name, row);
        orgStoreNames(orgStoreForShop({ shop: name, shopId: row && (row.shopId || row.storeId) }, orgIndex)).forEach(function (alias) {
          putPaid(alias, row);
        });
      });
      var seen = {};
      live.shops = (live.shops || []).map(function (shop) {
        var orgRow = orgStoreForShop(shop, orgIndex);
        var display = String((orgRow && (orgRow.storeName || orgRow.shopName)) || shop.shop || "").trim() || shop.shop;
        markShopSeen(seen, shop.shop, orgRow);
        markShopSeen(seen, display, orgRow);
        var hit = map[shop.shop] || map[normShopName(shop.shop)] || map[display] || map[normShopName(display)];
        if (!hit && orgRow) {
          hit = map[orgRow.storeName] || map[normShopName(orgRow.storeName)];
        }
        if (!hit) {
          return display !== shop.shop ? Object.assign({}, shop, { shop: display }) : shop;
        }
        var gmv = asNum(hit.liveAmount != null ? hit.liveAmount : hit.jingmaiGmv);
        return Object.assign({}, shop, { shop: display }, localShopPaid(hit), gmv != null ? { liveAmount: fmtMoney(gmv) } : {});
      });
      rows.forEach(function (row) {
        var name = String((row && (row.shopName || row.shop)) || "").trim();
        if (!name || seen[name] || seen[normShopName(name)]) {
          return;
        }
        var orgRow = orgStoreForShop({ shop: name, shopId: row && (row.shopId || row.storeId) }, orgIndex);
        if (orgRow && (seen[orgRow.storeName] || seen[normShopName(orgRow.storeName)])) {
          return;
        }
        markShopSeen(seen, name, orgRow);
        var gmv = asNum(row.liveAmount != null ? row.liveAmount : row.jingmaiGmv);
        live.shops.push(Object.assign({ shop: (orgRow && orgRow.storeName) || name, liveAmount: gmv != null ? fmtMoney(gmv) : "—" }, localShopPaid(row)));
      });
      live.cards = liveCardsOf(sum);
    }
    if (!hoursHaveNow(hourly.todayFee) && hoursHaveNow(hourly.yesterdayFee)) {
      hourly.todayFee = padHours(hourly.yesterdayFee, 24);
    }
    if (live.hero && hoursHaveNow(hourly.yesterdayPay) && !hoursHaveNow(live.hero.yesterdayHour)) {
      var yH = padHours(hourly.yesterdayPay, 24);
      var yN = hourCum(yH, null);
      live.hero.yesterdayHour = yH;
      live.hero.yesterday = cumHours(yH);
      if (yN) {
        live.hero.yestText = fmtMoney(yN);
        live.hero.delta = asNum(live.hero.value) != null ? trendOf(asNum(live.hero.value), yN) : live.hero.delta;
      }
    } else if (live.hero && (!live.hero.yestText || live.hero.yestText === "—") && yestSum.liveAmount) {
      live.hero.yestText = fmtMoney(yestSum.liveAmount);
      live.hero.delta = asNum(live.hero.value) != null ? trendOf(asNum(live.hero.value), yestSum.liveAmount) : live.hero.delta;
    }
    if (live.hero && sum.liveAmount != null) {
      live.hero.value = fmtMoney(sum.liveAmount);
      if (hoursHaveNow(live.hero.todayHour)) {
        live.hero.todayHour = payFit(live.hero.todayHour, sum.liveAmount);
        live.hero.today = cumHours(live.hero.todayHour);
      } else if (hoursHaveNow(hourly.todayPay)) {
        live.hero.todayHour = todayHours(payFit(hourly.todayPay, sum.liveAmount));
        live.hero.today = cumHours(live.hero.todayHour);
      }
      if (yestSum.liveAmount != null) {
        live.hero.yestText = fmtMoney(yestSum.liveAmount);
        live.hero.delta = trendOf(sum.liveAmount, yestSum.liveAmount);
        if (hoursHaveNow(live.hero.yesterdayHour)) {
          live.hero.yesterdayHour = payFit(live.hero.yesterdayHour, yestSum.liveAmount);
          live.hero.yesterday = cumHours(live.hero.yesterdayHour);
        } else if (hoursHaveNow(hourly.yesterdayPay)) {
          live.hero.yesterdayHour = payFit(hourly.yesterdayPay, yestSum.liveAmount);
          live.hero.yesterday = cumHours(live.hero.yesterdayHour);
        }
      }
    }
    var kept = keepLiveDay({
      jingmai: sum.liveAmount,
      yestJingmai: yestSum.liveAmount,
      spend: sum.spend,
      fee: sum.feeRate,
      yestSpend: yestSum.spend,
      yestFee: yestSum.feeRate,
      hourly: hourly
    });
    if (kept.yestStamps) {
      if (!hoursHaveNow(hourly.yesterdaySpend)) {
        hourly.yesterdaySpendNow = kept.yestStamps.spendAt;
      }
      if (!hoursHaveNow(hourly.yesterdayFee)) {
        hourly.yesterdayFeeNow = kept.yestStamps.feeAt;
      }
    }
    live.paid = spendChartOf(kept.spend, kept.yestSpend, hourly);
    live.fee = feeChartOf(kept.fee, kept.yestFee, hourly);
    live.shops = sortLiveShops(applyFeeBook(live.shops, local && local.feeTargets));
    return live;
  }
  function applyFeeBook(shops, book) {
    book = book && typeof book === "object" ? book : {};
    return (shops || []).map(function (shop) {
      var hit;
      if (!shop || shop.feeLo != null || shop.feeHi != null) {
        return shop;
      }
      hit = book[shop.shop] || (shop.shop ? book[normShopName(shop.shop)] : null);
      if (!hit || (hit.lo == null && hit.hi == null)) {
        return shop;
      }
      return Object.assign({}, shop, { feeLo: hit.lo, feeHi: hit.hi });
    });
  }
  function ownerOfShop(shopMeta, grants) {
    if (!shopMeta) {
      return "—";
    }
    var hit = (grants || []).filter(function (grant) {
      return grant.active && grant.shopId === shopMeta.id;
    });
    var op = hit.filter(function (grant) {
      return grant.role === "运营";
    })[0];
    return (op || hit[0] || {}).personName || "—";
  }
  function teamPredicate(name) {
    return function (shop) {
      if (String(shop.manager || "").trim() === name) {
        return true;
      }
      var text =
        String(shop.team || "") +
        String(shop.chief || "") +
        String(shop.pack || "") +
        String(shop.lead || "") +
        String(shop.name || "") +
        String(shop.storeName || "");
      return text.indexOf(name) !== -1;
    };
  }
  function dutyShopOwner(shop, grants) {
    if (!shop) {
      return "—";
    }
    var op = shopDutyName(shop, "operator");
    if (op) {
      return op;
    }
    var owner = String(shop.owner || "").trim();
    if (owner && owner !== "管理员") {
      return owner;
    }
    return ownerOfShop(shop, grants);
  }
  function personIsChief(person) {
    if (!person || person.status !== "在职") {
      return false;
    }
    if (person.role === "主管" || person.role === "储备") {
      return true;
    }
    var n = String(person.name || "").trim();
    return !!(n && String(person.reserve || "").trim() === n);
  }
  function dutyPersonName(shop, keys) {
    var list = keys || [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      var n = String((shop && shop[list[i]]) || "").trim();
      if (n && n !== "管理员" && n !== "无") {
        return n;
      }
    }
    return "";
  }
  function shopSupervisorName(shop) {
    return dutyPersonName(shop, ["supervisor", "supervisorName"]);
  }
  function shopReserveName(shop) {
    return dutyPersonName(shop, ["reserve", "reserveName", "chuBei", "backup"]);
  }
  function teamLeadNames(people, dutyShops, role) {
    var seen = {};
    var names = [];
    function add(name) {
      var n = String(name || "").trim();
      if (!n || n === "管理员" || seen[n]) {
        return;
      }
      seen[n] = true;
      names.push(n);
    }
    (people || []).forEach(function (person) {
      if (role === "主管" ? personIsChief(person) : person && person.status === "在职" && person.role === role) {
        add(person.name);
      }
    });
    (dutyShops || []).forEach(function (shop) {
      if (role === "经理") {
        add(shop && shop.manager);
      }
      if (role === "主管" && shop) {
        add(shopSupervisorName(shop));
        add(shopReserveName(shop));
      }
    });
    if (!names.length && role === "经理") {
      add("沈子晗");
      add("韩梦凯");
    }
    return names;
  }
  function shopOnRoleTeam(shop, name, role) {
    if (!shop || !name) {
      return false;
    }
    if (role === "主管") {
      var asst = String(shop.assistant || "").trim();
      var op = String(shop.operator || "").trim();
      return shopSupervisorName(shop) === name || shopReserveName(shop) === name || (asst === name && asst !== op);
    }
    var manager = String(shop.manager || "").trim();
    if (manager) {
      return manager === name;
    }
    return teamPredicate(name)(shop);
  }
  function buildTeams(dutyShops, grants, rangePack, prevPack, catalogPack, people, role) {
    var erp = mapByShopId(rangePack && rangePack.records);
    var prevErp = mapByShopId(prevPack && prevPack.records);
    var catalog = mapByShopId((catalogPack && catalogPack.records) || (rangePack && rangePack.records));
    var catalogByName = mapByShopName((catalogPack && catalogPack.records) || (rangePack && rangePack.records) || []);
    var shops = dutyShops || [];
    var mismatches = [];
    function oneTeam(key, name) {
      var pred = function (shop) {
        return shopOnRoleTeam(shop, name, role || "经理");
      };
      var rows = [];
      var matched = [];
      var prevMatched = [];
      var seen = {};
      function pushShop(label, owner, erpRow, pay) {
        rows.push({
          shop: label,
          owner: owner,
          metrics: shopMetricsFrom(erpRow),
          _pay: pay
        });
      }
      shops.forEach(function (shop) {
        if (!pred(shop)) {
          return;
        }
        var label = shopDisplayName(shop);
        var id = resolveErpId(shop, catalogByName);
        var owner = dutyShopOwner(shop, grants);
        if (!id) {
          mismatches.push(name + " · " + label + "（人管有店，无店铺id）");
          pushShop(label, owner, null, -1);
          return;
        }
        var erpRow = erp[id];
        if (!erpRow) {
          if (!catalog[id]) {
            mismatches.push(name + " · " + label + "（人管有店，ERP 无此店铺id）");
          }
          pushShop(label, owner, catalog[id] ? { payAmount: 0 } : null, catalog[id] ? 0 : -1);
          return;
        }
        if (!seen[id]) {
          seen[id] = true;
          matched.push(erpRow);
          if (prevErp[id]) {
            prevMatched.push(prevErp[id]);
          }
        }
        pushShop(label, owner, erpRow, asNum(erpRow.payAmount));
      });
      rows.sort(function (a, b) {
        return (Number(b._pay) || 0) - (Number(a._pay) || 0);
      });
      if (!rows.length && name === "韩梦凯") {
        mismatches.push("韩梦凯 · 整包");
      }
      return {
        key: key,
        name: name,
        cards: companyCardsFrom(sumPack(matched), sumPack(prevMatched)),
        shops: rows
      };
    }
    return {
      teams: teamLeadNames(people, shops, role || "经理").map(function (name, index) {
        return oneTeam("t" + index, name);
      }),
      mismatches: mismatches
    };
  }
  function shopDutyName(shop, field) {
    if (field === "supervisor") {
      return shopSupervisorName(shop);
    }
    if (field === "reserve") {
      return shopReserveName(shop);
    }
    var n = String((shop && shop[field]) || "").trim();
    if (!n || n === "管理员" || n === "无") {
      return "";
    }
    if (field === "operator" && (n === shopSupervisorName(shop) || n === shopReserveName(shop))) {
      return "";
    }
    return n;
  }
  function reserveNameSet(shops, people) {
    var blocked = {};
    (shops || []).forEach(function (shop) {
      var n = shopReserveName(shop);
      if (n) {
        blocked[n] = true;
      }
    });
    (people || []).forEach(function (person) {
      if (!person || person.status !== "在职") {
        return;
      }
      var n = String(person.name || "").trim();
      if (!n) {
        return;
      }
      if (person.role === "储备" || String(person.reserve || "").trim() === n) {
        blocked[n] = true;
      }
    });
    return blocked;
  }
  function namesFromShopDuty(shops, field, people) {
    var blocked = {};
    if (field === "operator") {
      (shops || []).forEach(function (shop) {
        var sup = shopSupervisorName(shop);
        if (sup) {
          blocked[sup] = true;
        }
      });
      Object.assign(blocked, reserveNameSet(shops, people));
    }
    var seen = {};
    var names = [];
    function add(name) {
      var n = String(name || "").trim();
      if (!n || n === "管理员" || seen[n] || blocked[n]) {
        return;
      }
      seen[n] = true;
      names.push(n);
    }
    if (field === "chief") {
      (shops || []).forEach(function (shop) {
        add(shopSupervisorName(shop));
        add(shopReserveName(shop));
      });
      return names;
    }
    (shops || []).forEach(function (shop) {
      add(shopDutyName(shop, field));
    });
    return names;
  }
  function shopMatchesDuty(shop, name, field) {
    if (!shop || !name) {
      return false;
    }
    if (field === "chief") {
      return shopSupervisorName(shop) === name || shopReserveName(shop) === name;
    }
    return shopDutyName(shop, field) === name;
  }
  function sumDutyMetric(shops, name, field, erp, catalogByName, metric) {
    var total = 0;
    var ok = false;
    (shops || []).forEach(function (shop) {
      if (!shopMatchesDuty(shop, name, field)) {
        return;
      }
      var id = resolveErpId(shop, catalogByName);
      var row = id ? erp[id] : null;
      var n = row ? asNum(row[metric]) : null;
      if (n != null) {
        total += n;
        ok = true;
      }
    });
    return ok ? total : 0;
  }
  function buildLadders(people, dutyShops, rangePack, catalogPack) {
    var erp = mapByShopId(rangePack && rangePack.records);
    var catalogByName = mapByShopName((catalogPack && catalogPack.records) || []);
    function column(title, dutyField, field) {
      var rows = namesFromShopDuty(dutyShops, dutyField, people)
        .map(function (name) {
          var n = sumDutyMetric(dutyShops, name, dutyField, erp, catalogByName, field);
          return { name: name, amount: fmtMoney(n), _n: n };
        })
        .sort(function (a, b) {
          return b._n - a._n;
        })
        .map(function (row) {
          return { name: row.name, amount: row.amount };
        });
      return { title: title, rows: rows };
    }
    return [
      {
        key: "perf",
        title: "业绩排行榜",
        unit: "支付金额",
        columns: [column("主管储备排行榜", "chief", "payAmount"), column("运营排行榜", "operator", "payAmount")]
      },
      {
        key: "profit",
        title: "利润排行榜",
        unit: "利润",
        columns: [column("主管储备排行榜", "chief", "profit"), column("运营排行榜", "operator", "profit")]
      }
    ];
  }
  window.XmModules = window.XmModules || {};
  window.XmModules["/home"] = {
    mount: function (root) {
      clearLiveRowPicked();
      ensureFreshHome();
      root.innerHTML = frameHtml();
      var dead = false;
      var dates = rangeDates("yesterday");
      var state = {
        view: (function () {
          try {
            var saved = sessionStorage.getItem("xm-home-view");
            return saved === "live2" || saved === "live" ? "live2" : "company";
          } catch (_err) {
            return "company";
          }
        })(),
        teamPane: "",
        range: "yesterday",
        mode: "shop",
        from: dates.from,
        to: dates.to,
        user: readUser(),
        cards: blankCompanyCards(),
        live: blankLive(),
        shops: [],
        teams: blankTeams(),
        chiefs: blankRoleTeams("主管"),
        people: [],
        dutyShops: [],
        live2Hint: "",
        live2Pack: null,
        dutyKeys: null,
        dutyReady: false,
        ownCards: blankCompanyCards(),
        livePacks: null,
        desk: null,
        rangePack: null,
        prevPack: null,
        rangeLoading: false,
        teamGaps: [],
        chiefGaps: [],
        ladders: blankLadders(),
        liveAt: "",
        gaps: [],
        source: "",
        weekPack: blankWeekPack(),
        hiddenWeekColumns: readWeekHiddenColumns()
      };
      var poll = 0;
      var LIVE_REFRESH_MS = 60 * 1000;
      cardSetOpen = false;
      paint(root, state);
      function shanghaiClock(date) {
        var d = date instanceof Date ? date : new Date();
        var parts = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Shanghai",
          hourCycle: "h23",
          year: "numeric",
          month: "numeric",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        }).formatToParts(d);
        function part(type) {
          var hit = "";
          for (var i = 0; i < parts.length; i += 1) {
            if (parts[i].type === type) {
              hit = parts[i].value;
              break;
            }
          }
          return hit;
        }
        function pad2(n) {
          return String(n).length < 2 ? "0" + n : String(n);
        }
        return part("year") + "/" + Number(part("month")) + "/" + Number(part("day")) + " " + pad2(Number(part("hour"))) + ":" + part("minute") + ":" + part("second");
      }
      function applyDutyCards() {
        if (!state.rangePack) {
          return;
        }
        var compare = !homeArchiveIncomplete(state.rangePack) && !homeArchiveIncomplete(state.prevPack) && state.prevPack;
        state.cards = companyCardsFrom(state.rangePack.summary, compare && compare.summary);
        state.ownCards = state.cards;
      }
      function applyLive(todayPack, yestPack, snapPack, localPack, stampClock) {
        state.livePacks = { today: todayPack, yest: yestPack, snap: snapPack };
        if (localPack) {
          state.localPaid = localPack;
        }
        var keys = liveDutyKeys(state);
        var local = scopeLocalPaid(localPack || state.localPaid || emptyLocalPaid(), keys);
        state.live = fillLocalPaid(blankLive(), local, { stores: state.dutyShops || [] });
        state.shops = state.live.shops;
        state.liveAt = liveSlotOf(state.shops) || shanghaiClock();
        state.source = "jingmai-local";
        paint(root, state);
        var L = state.live;
        var payH = padHours(L.hero && L.hero.todayHour, 24);
        var spendH = padHours(L.paid && L.paid.todayHour, 24);
        var feeH = padHours(L.fee && L.fee.todayHour, 24);
        api("/api/home/local-paid", {
          hourly: {
            todayPay: hoursHaveNow(payH) ? payH : undefined,
            todaySpend: hoursHaveNow(spendH) ? spendH : undefined,
            todayFee: hoursHaveNow(feeH) ? feeH : undefined
          }
        });
      }
      function pullLocalPaid() {
        return api("/api/home/local-paid").then(function (data) {
          return data && data.ok ? data : emptyLocalPaid();
        }).catch(function () {
          return emptyLocalPaid();
        });
      }
      function deskShotUrl(store) {
        return "/api/home/live-login/screen?store=" + encodeURIComponent(store || "") + "&t=" + Date.now();
      }
      var deskShotBusy = false;
      function touchDeskShot(store, message) {
        var img = root.querySelector("#xm-hm-desk-shot");
        if (img && !deskShotBusy) {
          deskShotBusy = true;
          var next = deskShotUrl(store);
          var preload = new Image();
          preload.onload = function () {
            deskShotBusy = false;
            if (img.isConnected) {
              img.src = next;
            }
          };
          preload.onerror = function () {
            deskShotBusy = false;
          };
          preload.src = next;
        }
        var msg = root.querySelector("#xm-hm-desk-msg");
        if (msg) {
          msg.textContent = (store ? store + " " : "") + (message || "点一下只会点到服务器上的登录页，这个窗口不会关掉。");
        }
        return Boolean(img);
      }
      function showDesk(st) {
        state.desk = st || {};
        if (state.desk.status === "failed") {
          window.clearInterval(deskTimer);
          deskTimer = 0;
        }
        if (state.desk.status === "failed" || state.desk.status === "finishing") {
          state.desk.needCode = false;
        }
        if (state.desk.status === "code" || state.desk.needCode) {
          state.desk.status = "code";
          state.desk.needCode = true;
        } else if (state.desk.status === "verify" || state.desk.status === "login") {
          state.desk.status = "screen";
        }
        if (!dead) {
          paint(root, state);
        }
        if (state.desk && state.desk.open && (state.desk.status === "screen" || state.desk.status === "code" || state.desk.status === "finishing")) {
          pollDesk();
          if (state.desk.status === "code") focusDeskCode();
        }
      }
      function finishDeskLogin(storeName) {
        if (state.view === "live2") {
          startLive2(storeName);
          return;
        }
        pullLive();
      }
      function focusDeskCode() {
        if (!state.desk || (state.desk.status !== "code" && !state.desk.needCode)) {
          return;
        }
        var box = root.querySelector("#xm-hm-desk-text");
        if (!box) {
          return;
        }
        box.placeholder = "请输入短信验证码，回车后自动登录";
        if (box.parentElement) {
          box.parentElement.classList.add("is-code");
        }
        window.setTimeout(function () {
          if (box.isConnected) {
            box.focus();
          }
        }, 0);
      }
      function sendDeskCode() {
        var box = root.querySelector("#xm-hm-desk-text");
        var text = box ? String(box.value || "").trim() : "";
        if (!text || !state.desk) {
          return;
        }
        api("/api/home/live-login/input", {
          store: state.desk.store,
          text: text
        }).then(function (st) {
          if (box) {
            box.value = "";
          }
          applyDesk(st || { status: "code", needCode: true });
        });
      }
      function applyDesk(st) {
        var prev = state.desk || {};
        var next = st || {};
        if (next.status === "finishing" || next.status === "failed") {
          next.open = true;
          next.preview = false;
          next.store = next.store || prev.store;
          showDesk(next);
          return;
        }
        if (next.status === "done" || next.status === "ok") {
          window.clearInterval(deskTimer);
          deskTimer = 0;
          state.desk = null;
          if (!dead) {
            paint(root, state);
          }
          finishDeskLogin(next.store || prev.store || "");
          return;
        }
        next.open = true;
        next.store = next.store || prev.store;
        if (!next.message) {
          next.message = prev.message;
        }
        if (next.status === "code" || next.needCode) {
          next.status = "code";
          next.needCode = true;
        } else if (next.status === "verify" || next.status === "login" || next.status === "missing" || !next.status) {
          next.status = "screen";
        }
        if ((next.status === "opening" || /启动浏览器/.test(String(next.message || ""))) && prev.open && root.querySelector("#xm-hm-desk-shot")) {
          if (/启动浏览器/.test(String(next.message || "")) && prev.message && !/启动浏览器/.test(prev.message)) {
            next.message = prev.message;
          }
          next.status = prev.status === "code" || prev.needCode ? "code" : "screen";
        }
        var keepShot = prev.open && root.querySelector("#xm-hm-desk-shot");
        state.desk = next;
        if (keepShot && next.status === "code" && prev.status !== "code") {
          showDesk(next);
          return;
        }
        if (keepShot && (next.status === "screen" || next.status === "code")) {
          touchDeskShot(next.store, next.message);
          if (next.status === "code") {
            focusDeskCode();
          }
          pollDesk();
          return;
        }
        showDesk(next);
      }
      function pollDesk() {
        if (deskTimer) {
          return;
        }
        var seq = deskSeq;
        deskTimer = window.setInterval(function () {
          api("/api/home/live-login/state").then(function (st) {
            if (dead || seq !== deskSeq || !state.desk || !state.desk.open) {
              return;
            }
            var keptStore = state.desk.store;
            var keptMessage = state.desk.message;
            var next = st || {};
            if (next.status === "done" || next.status === "ok") {
              window.clearInterval(deskTimer);
              deskTimer = 0;
              state.desk = null;
              paint(root, state);
              finishDeskLogin(next.store || keptStore || "");
              return;
            }
            next.open = true;
            next.preview = false;
            next.store = next.store || keptStore;
            if (!next.message) {
              next.message = keptMessage;
            }
            if (next.status === "finishing" || next.status === "failed") {
              showDesk(next);
              return;
            }
            if (/启动浏览器/.test(String(next.message || "")) && keptMessage && !/启动浏览器/.test(keptMessage)) {
              next.message = keptMessage;
            }
            if (next.status === "code" || next.needCode) {
              next.status = "code";
              next.needCode = true;
            } else {
              next.status = "screen";
            }
            state.desk = next;
            if (!touchDeskShot(next.store, next.message)) {
              paint(root, state);
            }
            if (next.status === "code") {
              focusDeskCode();
            }
          });
        }, 4000);
      }
      var deskSeq = 0;
      function closeDesk() {
        deskSeq += 1;
        window.clearInterval(deskTimer);
        deskTimer = 0;
        state.desk = null;
        api("/api/home/live-login/cancel", {});
        if (!dead) {
          paint(root, state);
        }
      }
      function watchOpeningShot(seq, name) {
        var timer = window.setInterval(function () {
          if (dead || seq !== deskSeq || !state.desk || !state.desk.preview) {
            window.clearInterval(timer);
            return;
          }
          var probe = new Image();
          probe.onload = function () {
            if (dead || seq !== deskSeq || !state.desk || !state.desk.preview) {
              return;
            }
            var note = state.desk.message || "";
            var keepNote = note.indexOf("点登录") >= 0 || note.indexOf("账号和密码") >= 0;
            if (!keepNote && (!note || note.indexOf("启动") >= 0 || note.indexOf("登录页已打开") >= 0)) {
              note = state.view === "live2"
                ? "账号和密码已经填好，请在画面里点登录"
                : "请在下面的服务器画面里完成验证。点画面就是在服务器上操作。";
            }
            showDesk({
              open: true,
              status: "screen",
              store: name,
              message: note
            });
          };
          probe.src = "/api/home/live-login/screen?store=" + encodeURIComponent(name) + "&t=" + Date.now();
        }, 1500);
      }
      function connectCandidates(serverShops) {
        var allowed = {};
        var limited = state.shops && state.shops.length;
        (state.shops || []).forEach(function (row) {
          var name = String((row && (row.shop || row.shopName)) || "").trim();
          if (!name) {
            return;
          }
          if (row.online === true && row.pendingUpdate !== true && row.loginExpired !== true) {
            return;
          }
          if (row.pendingUpdate === true || row.offline === true || row.loginExpired === true || !row.capturedAt) {
            allowed[name] = true;
          }
        });
        return (serverShops || []).filter(function (shop) {
          var name = String((shop && shop.store) || shop || "").trim();
          if (!name) {
            return false;
          }
          return !limited || allowed[name] === true;
        });
      }
      function failDesk(seq, name, step, message) {
        if (dead || seq !== deskSeq) {
          return;
        }
        window.clearInterval(deskTimer);
        deskTimer = 0;
        state.desk = {
          open: true,
          status: "failed",
          store: name || "连接京麦",
          step: step || "打开京麦登录页",
          message: message || "没有完成"
        };
        paint(root, state);
      }
      function openConnectJingmai() {
        var seq = ++deskSeq;
        window.clearInterval(deskTimer);
        deskTimer = 0;
        state.desk = { open: true, status: "pick", store: "连接京麦", message: "正在列出还没有登录的店铺", shops: [] };
        if (!dead) {
          paint(root, state);
        }
        var timed = window.setTimeout(function () {
          if (dead || seq !== deskSeq || !state.desk || state.desk.status !== "pick" || (state.desk.shops && state.desk.shops.length)) {
            return;
          }
          failDesk(seq, "连接京麦", "列出待连接店铺", "列出店铺超时");
        }, 12000);
        api("/api/home/live-login", {}).then(function (st) {
          window.clearTimeout(timed);
          if (dead || seq !== deskSeq) {
            return;
          }
          if (!st) {
            failDesk(seq, "连接京麦", "列出待连接店铺", "没有取到待连接店铺");
            return;
          }
          if (st.status === "done" || st.status === "ok") {
            state.desk = { open: true, status: "done", store: "连接京麦", message: "全部店铺已连接" };
            paint(root, state);
            return;
          }
          var shops = connectCandidates(st.shops || []);
          if (!shops.length) {
            state.desk = { open: true, status: "done", store: "连接京麦", message: "全部店铺已连接" };
            paint(root, state);
            return;
          }
          if (shops.length === 1) {
            openShopLogin((shops[0] && shops[0].store) || shops[0]);
            return;
          }
          state.desk = { open: true, status: "pick", store: "连接京麦", message: "选择要登录的店铺", shops: shops };
          paint(root, state);
        });
      }
      function openShopLogin(shop) {
        var name = String(shop || "").trim();
        if (!name) {
          return;
        }
        var seq = ++deskSeq;
        window.clearInterval(deskTimer);
        deskTimer = 0;
        state.desk = {
          open: true,
          status: "opening",
          store: name,
          preview: true,
          step: "打开京麦登录页",
          message: state.view === "live2" ? "正在打开京麦登录页，账号和密码会自动填上" : "正在启动浏览器"
        };
        if (!dead) {
          paint(root, state);
        }
        watchOpeningShot(seq, name);
        var wait = window.setInterval(function () {
          if (dead || seq !== deskSeq || !state.desk || state.desk.status === "screen" || state.desk.status === "verify" || state.desk.status === "code" || state.desk.status === "finishing" || state.desk.status === "failed") {
            window.clearInterval(wait);
            return;
          }
          api("/api/home/live-login/state?store=" + encodeURIComponent(name)).then(function (row) {
            if (dead || seq !== deskSeq || !row || !state.desk) {
              return;
            }
            if (row.status === "failed") {
              window.clearTimeout(timed);
              window.clearInterval(wait);
              failDesk(seq, row.store || name, row.step || "打开京麦登录页", row.message || "登录没有打开");
              return;
            }
            if (row.status === "screen" || row.status === "verify" || row.status === "code" || row.status === "finishing") {
              window.clearTimeout(timed);
              window.clearInterval(wait);
              row.open = true;
              row.store = row.store || name;
              showDesk(row);
              return;
            }
            if (row.status === "ok" || row.status === "done") {
              window.clearTimeout(timed);
              window.clearInterval(wait);
              state.desk = null;
              paint(root, state);
              finishDeskLogin(name);
              return;
            }
            if (row.message && state.desk.status === "opening") {
              state.desk.message = row.message;
              state.desk.step = row.step || state.desk.step;
              var line = root.querySelector("#xm-hm-desk-msg");
              if (line) {
                line.textContent = row.message;
              }
            }
          });
        }, 700);
        var timed = window.setTimeout(function () {
          if (dead || seq !== deskSeq || !state.desk) {
            return;
          }
          if (state.desk.status === "screen" || state.desk.status === "verify" || state.desk.status === "code" || state.desk.status === "finishing") {
            return;
          }
          failDesk(seq, name, state.desk.step || "打开京麦登录页", "登录页还没有出来，可以重试本店");
        }, 90000);
        api("/api/home/live-login/one", { store: name, manual: state.view === "live2" }).then(function (st) {
          if (dead || seq !== deskSeq) {
            return;
          }
          if (!st) {
            window.clearTimeout(timed);
            failDesk(seq, name, "打开京麦登录页", "服务器没有返回登录结果");
            return;
          }
          if (st.status === "done" || st.status === "ok") {
            window.clearTimeout(timed);
            state.desk = null;
            paint(root, state);
            finishDeskLogin(name);
            return;
          }
          if (st.status === "failed" || st.status === "missing") {
            window.clearTimeout(timed);
            failDesk(seq, st.store || name, st.step || "打开京麦登录页", st.message || "登录没有打开");
            return;
          }
          if (st.status === "screen" || st.status === "verify" || st.status === "code" || st.status === "finishing") {
            window.clearTimeout(timed);
            st.open = true;
            st.store = st.store || name;
            showDesk(st);
            return;
          }
          state.desk.step = st.step || state.desk.step;
          state.desk.message = st.message || state.desk.message;
          var msg = root.querySelector("#xm-hm-desk-msg");
          if (msg) {
            msg.textContent = state.desk.message;
          }
        });
      }
      var boardSeq = 0;
      var boardOrganization = null;
      var boardOrganizationUntil = 0;
      function dashboardVisible() {
        return !dead && !document.hidden && !root.closest('[hidden]');
      }
      function readBoardOrganization() {
        if (boardOrganization && Date.now() < boardOrganizationUntil) return boardOrganization;
        boardOrganizationUntil = Infinity;
        boardOrganization = Promise.all([
          api('/api/people'), api('/api/people/shops'), api('/api/people/grants'),
          api('/api/people/org/stores?_=' + Date.now())
        ]).then(function (organization) {
          boardOrganizationUntil = organization.every(Boolean) ? Date.now() + 30000 : 0;
          return organization;
        });
        return boardOrganization;
      }
      function refreshRange() {
        clearRangeData(state);
        state.rangeLoading = true;
        if (state.view === "live") {
          clearLiveShown(state);
        }
        paint(root, state);
        return pullBoard();
      }
      function refreshTeams() {
        if (teamsRefreshing) {
          return;
        }
        viewKey = state.view || "company";
        saveGone([]);
        closeCal();
        cardSetOpen = false;
        headSetOpen = false;
        teamsRefreshing = true;
        clearRangeData(state);
        paint(root, state);
        return pullBoard().then(function () {
          teamsRefreshing = false;
          if (!dead) {
            paint(root, state);
          }
        }).catch(function () {
          teamsRefreshing = false;
          if (!dead) {
            paint(root, state);
          }
        });
      }
      function refreshLive() {
        if (liveRefreshing) {
          return;
        }
        liveRefreshing = true;
        paint(root, state);
        return Promise.resolve(pullLive()).then(function () {
          liveRefreshing = false;
          if (!dead) {
            paint(root, state);
          }
        }).catch(function () {
          liveRefreshing = false;
          if (!dead) {
            paint(root, state);
          }
        });
      }
      function rememberHomeView(view) {
        try {
          if (view === "live2") {
            sessionStorage.setItem("xm-home-view", "live2");
          } else {
            sessionStorage.removeItem("xm-home-view");
          }
        } catch (_err) {}
      }
      function paintLive2(pack) {
        if (pack) {
          state.live2Pack = pack;
        }
        if (state.view === "live2") {
          paint(root, state);
        }
      }
      function takeLive2(pack) {
        if (dead || state.view !== "live2") {
          return;
        }
        if (!pack || !pack.ok || !Array.isArray(pack.records)) {
          if (pack && pack.status === 403) {
            state.live2Pack = null;
            state.live2Hint = "当前账号没有实时数据查看权限，请联系管理员核对首页实时权限。";
          } else {
            state.live2Hint = "暂时无法读取实时数据，请刷新重试。";
          }
          paintLive2();
          return;
        }
        var prev = state.live2Pack;
        var same = prev && prev.publishedAt === pack.publishedAt && prev.running === pack.running &&
          live2HistorySignature(prev) === live2HistorySignature(pack);
        var hint = !pack.records.length
          ? "当前账号暂无可查看的运营店铺，请联系管理员核对店铺数据权限。"
          : pack.running ? "正在读取新一轮。页面仍显示上一轮的金额、排名和登录状态。" : "";
        if (!same || state.live2Hint !== hint) {
          state.live2Hint = hint;
          paintLive2(pack);
        }
        if (pack.running) {
          pollLive2();
        }
      }
      function pollLive2() {
        window.clearTimeout(live2Poll);
        live2Poll = window.setTimeout(function () {
          if (!dashboardVisible() || state.view !== "live2") {
            return;
          }
          watchLive2();
        }, 4000);
      }
      function watchLive2() {
        return api("/api/home/live2?_=" + Date.now(), undefined, true).then(takeLive2);
      }
      function startLive2(storeName) {
        useLiveScope("live2");
        state.live2Hint = storeName
          ? storeName + " 登录成功，正在读取成交金额和花费。"
          : "正在读取新一轮。页面仍显示上一轮的金额、排名和登录状态。";
        paint(root, state);
        var body = storeName ? { store: storeName } : {};
        return api("/api/home/live2", body, true).then(function (pack) {
          if (dead || state.view !== "live2") {
            return;
          }
          if (!pack || !pack.ok) {
            state.live2Hint = pack && pack.status === 403
              ? "当前账号没有发起实时采集的权限。"
              : "暂时无法发起实时采集，请稍后重试。";
            paintLive2();
            return;
          }
          takeLive2(pack);
        });
      }
      function pullLive(blankFirst) {
        if (blankFirst) {
          clearLiveShown(state);
          paint(root, state);
        }
        return pullLocalPaid().then(function (local) {
          if (!dead) {
            applyLive(null, null, null, local || emptyLocalPaid(), true);
          }
        }).catch(function () {
          if (!dead) {
            paint(root, state);
          }
        });
      }
      function pullBoard() {
        var seq = ++boardSeq;
        var prev = previousDates(state.from, state.to);
        return Promise.all([
          fetchRangePack(state.from, state.to, state.user),
          fetchRangePack(prev.from, prev.to, state.user),
          readBoardOrganization()
        ]).then(function (pack) {
          if (dead || seq !== boardSeq) {
            return;
          }
          var rangePack = pack[0] || { records: [], summary: null };
          var prevPack = pack[1] || { records: [], summary: null };
          var catalogPack = { records: rangePack.records.concat(prevPack.records) };
          var organization = pack[2];
          var people = organization[0]?.people || [];
          var peopleShops = organization[1] || { shops: [] };
          var grants = organization[2]?.grants || [];
          var dutyShops = dutyShopsFrom(organization[3], peopleShops);
          state.people = people;
          state.dutyShops = dutyShops;
          state.orgIdle = orgIdleNames(organization[3]);
          state.rangePack = rangePack;
          state.prevPack = prevPack;
          state.rangeLoading = false;
          state.dutyReady = true;
          state.dutyKeys = dutyShopKeys(dutyShops, state.user);
          applyDutyCards();
          var compare = homeArchiveIncomplete(rangePack) || homeArchiveIncomplete(prevPack) ? null : prevPack;
          var built = buildTeams(dutyShops, grants, rangePack, compare, catalogPack, people, "经理");
          var chiefs = buildTeams(dutyShops, grants, rangePack, compare, catalogPack, people, "主管");
          state.teams = built.teams;
          state.chiefs = chiefs.teams;
          state.ladders = buildLadders(people, dutyShops, rangePack, catalogPack);
          state.teamGaps = built.mismatches;
          state.chiefGaps = chiefs.mismatches;
          state.gaps = built.mismatches;
          state.source = (rangePack.summary && rangePack.summary.payAmount != null) || (rangePack.records && rangePack.records.length) ? "mysql-xingmai-erp" : "";
          if (state.livePacks) {
            applyLive(state.livePacks.today, state.livePacks.yest, state.livePacks.snap);
            return;
          }
          paint(root, state);
        }).catch(function () {
          if (!dead && seq === boardSeq) {
            state.rangeLoading = false;
            state.rangePack = { summary: {}, dutyInfo: { unavailable: true } };
            state.prevPack = null;
            applyDutyCards();
            paint(root, state);
          }
        });
      }
      function pullWeek() {
        api("/api/home/week-report").then(function (data) {
          if (dead || !data) {
            return;
          }
          state.weekPack = data;
          if (state.view === "week") {
            paint(root, state);
          }
        });
      }
      function onClick(event) {
        useLiveScope(state.view);
        if (event.target.closest && event.target.closest("[data-shop-sales]")) {
          onShopSalesOver(event);
          return;
        }
        var help = event.target.closest && event.target.closest(".xm-hm-help");
        if (help) {
          return;
        }
        var deskShot = event.target.closest("#xm-hm-desk-shot");
        if (deskShot) {
          event.preventDefault();
          var rect = deskShot.getBoundingClientRect();
          var nw = deskShot.naturalWidth;
          var nh = deskShot.naturalHeight;
          if (!nw || !nh || !rect.width || !rect.height) {
            return;
          }
          api("/api/home/live-login/input", {
            store: state.desk && state.desk.store,
            x: Math.round((event.clientX - rect.left) * (nw / rect.width)),
            y: Math.round((event.clientY - rect.top) * (nh / rect.height)),
            imageWidth: nw,
            imageHeight: nh
          }).then(function (st) {
            applyDesk(st || { status: "screen" });
          });
          return;
        }
        if (event.target.closest("[data-desk-type]")) {
          sendDeskCode();
          return;
        }
        if (event.target.closest("[data-desk-cancel]")) {
          closeDesk();
          return;
        }
        var pickedShop = event.target.closest("[data-desk-shop]");
        if (pickedShop) {
          openShopLogin(pickedShop.getAttribute("data-desk-shop"));
          return;
        }
        if (event.target.closest("[data-desk-retry]")) {
          var retryName = state.desk && state.desk.store;
          if (!retryName || retryName === "连接京麦" || retryName === "全部店铺") {
            openConnectJingmai();
          } else {
            openShopLogin(retryName);
          }
          return;
        }
        if (event.target.closest("[data-desk-switch]")) {
          openConnectJingmai();
          return;
        }
        if (event.target.closest("[data-desk-mask]") && !event.target.closest(".xm-hm-desk")) {
          closeDesk();
          return;
        }
        var loginBtn = event.target.closest("[data-live-login]");
        if (loginBtn) {
          openShopLogin(loginBtn.getAttribute("data-live-login"));
          return;
        }
        var chip = event.target.closest("[data-live-chip]");
        if (chip) {
          var chipKey = chip.getAttribute("data-live-chip");
          var chipVal = chip.getAttribute("data-live-chip-val") || "";
          var chipNext = liveFilter();
          chipNext[chipKey] = chipNext[chipKey] === chipVal ? "" : chipVal;
          saveLiveFilter(chipNext);
          paint(root, state);
          return;
        }
        var view = event.target.closest("[data-view]");
        if (view) {
          var nextView = view.getAttribute("data-view");
          if (nextView === "live") nextView = "live2";
          if (!allowedHomeViews(state.user, state.people, state.dutyShops)[nextView]) {
            return;
          }
          if (nextView !== state.view) {
            clearLiveRowPicked();
            liveFeePick = "";
          }
          state.view = nextView;
          rememberHomeView(nextView);
          if (nextView === "overview") {
            state.teamPane = "";
          }
          viewKey = state.view === "overview" ? "team" : state.view || "company";
          state.mode = state.view === "overview" ? "company" : "shop";
          closeCal();
          clearTextSelection();
          cardSetOpen = false;
          headSetOpen = false;
          paint(root, state);
          if (state.view === "live" || state.view === "company") {
            pullLive(true);
          }
          if (state.view === "live2") {
            watchLive2();
          }
          if (state.view === "week") {
            pullWeek();
          }
          return;
        }
        var overOpen = event.target.closest("[data-over-open]");
        if (overOpen) {
          var pane = overOpen.getAttribute("data-over-open");
          if (!canOpenOverviewPane(pane, state.user, state.people, state.dutyShops)) {
            return;
          }
          state.view = "overview";
          state.teamPane = pane;
          viewKey = pane === "board" ? "team" : pane;
          cardSetOpen = false;
          headSetOpen = false;
          paint(root, state);
          return;
        }
        if (event.target.closest("[data-over-back]")) {
          state.view = "overview";
          state.teamPane = "";
          viewKey = "team";
          cardSetOpen = false;
          headSetOpen = false;
          paint(root, state);
          return;
        }
        if (event.target.closest("[data-week-columns]")) {
          openWeekColumns(state.weekPack.columns, state.hiddenWeekColumns, function (hidden) {
            if (dead) return;
            state.hiddenWeekColumns = new Set(hidden);
            try {
              localStorage.setItem(WEEK_HIDDEN_COLUMNS_KEY, JSON.stringify(hidden));
            } catch (_err) {}
            paint(root, state);
            var columnsButton = root.querySelector("[data-week-columns]");
            if (columnsButton) columnsButton.focus({ preventScroll: true });
          });
          return;
        }
        if (weekManagementClick(event, pullWeek)) return;
        var addTeam = event.target.closest("[data-week-add]");
        if (addTeam) {
          var teamKey = addTeam.getAttribute("data-week-add");
          var name = window.prompt("店铺名称");
          if (!name) {
            return;
          }
          var shop = String(name).trim();
          var addCells = {};
          addCells[teamKey + "|" + shop + "|shop"] = shop;
          api("/api/home/week-report", { cells: addCells }).then(function () {
            pullWeek();
          });
          return;
        }
        if (event.target.closest("[data-week-preview]")) {
          drawWeekPng(state.weekPack || blankWeekPack()).then(function (blob) {
            var url = URL.createObjectURL(blob);
            var link = document.createElement("a");
            link.href = url;
            link.download = "近七天业绩汇总.png";
            link.click();
            setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
          }).catch(function (err) { window.alert(err.message || "图片生成失败"); });
          return;
        }
        if (event.target.closest("[data-week-send]")) {
          openWeekSend(state.weekPack || blankWeekPack());
          return;
        }
        var range = event.target.closest("[data-range]");
        if (range) {
          state.range = range.getAttribute("data-range");
          var next = rangeDates(state.range);
          state.from = next.from;
          state.to = next.to;
          closeCal();
          refreshRange();
          return;
        }
        if (event.target.closest("#xm-hm-date-clear")) {
          var yest = rangeDates("yesterday");
          state.range = "yesterday";
          state.from = yest.from;
          state.to = yest.to;
          closeCal();
          refreshRange();
          return;
        }
        if (event.target.closest("#xm-hm-dates")) {
          if (calOpen) {
            closeCal();
          } else {
            openCal();
          }
          return;
        }
        var calNav = event.target.closest("[data-cal-nav]");
        if (calNav) {
          calCursor = shiftMonth(calCursor, Number(calNav.getAttribute("data-cal-nav")) || 0);
          renderCal();
          return;
        }
        if (event.target.closest("#xm-hm-cal [data-ymd]")) {
          return;
        }
        var drop = event.target.closest("[data-drop-team]");
        if (drop) {
          viewKey = state.view || "company";
          var n = drop.getAttribute("data-drop-team") || "";
          var g = goneTeams();
          if (n && g.indexOf(n) < 0) {
            g.push(n);
            saveGone(g);
          }
          paint(root, state);
          return;
        }
        if (event.target.closest("[data-refresh-teams]")) {
          refreshTeams();
          return;
        }
        if (event.target.closest("[data-refresh-live2]")) {
          watchLive2();
          return;
        }
        if (event.target.closest("[data-connect-live2]") || event.target.closest("[data-connect-jingmai]")) {
          openConnectJingmai();
          return;
        }
        if (event.target.closest("[data-refresh-live]")) {
          if (state.view === "live2") {
            return;
          }
          refreshLive();
          return;
        }
        if (event.target.closest("[data-show-teams]")) {
          viewKey = state.view || "company";
          saveGone([]);
          paint(root, state);
          return;
        }
        if (event.target.closest("[data-live-heads]")) {
          headSetOpen = !headSetOpen;
          cardSetOpen = false;
          syncCardPop(root);
          syncHeadPop(root, event.target.closest("[data-live-heads]"));
          closeCal();
          return;
        }
        if (event.target.closest(".xm-hm-set")) {
          var overBlock = event.target.closest("[data-over]");
          viewKey = (overBlock && overBlock.getAttribute("data-over")) || (state.view === "overview" ? state.teamPane || "team" : state.view || "company");
          if (viewKey === "board" || viewKey === "overview") {
            viewKey = "team";
          }
          cardSetOpen = !cardSetOpen;
          headSetOpen = false;
          syncHeadPop(root);
          syncCardPop(root, event.target.closest(".xm-hm-set"));
          closeCal();
          return;
        }
        var sortBtn = event.target.closest("[data-shop-sort]");
        if (sortBtn) {
          shopSort = { key: sortBtn.getAttribute("data-shop-sort") || "", dir: sortBtn.getAttribute("data-dir") || "desc" };
          paint(root, state);
          return;
        }
        var liveFeeCard = event.target.closest(".xm-hm-live-cards .xm-hm-card");
        if (liveFeeCard) {
          var feeKey = liveFeeCard.getAttribute("data-card");
          if (feeKey === "feeHot" || feeKey === "feeCold") {
            var focusFilter = document.activeElement && document.activeElement.matches(".xm-hm-dashboard-filter");
            var nextPick = feeKey === "feeHot" ? "hot" : "cold";
            liveFeePick = liveFeePick === nextPick ? "" : nextPick;
            paint(root, state);
            if (focusFilter) {
              var filterButton = root.querySelector('.xm-hm-live-cards [data-card="' + feeKey + '"] .xm-hm-dashboard-filter');
              if (filterButton) filterButton.focus({ preventScroll: true });
            }
            return;
          }
        }
        var liveRow = event.target.closest(".xm-hm-live .xm-hm-table tbody tr");
        if (liveRow && !isHomeFormField(event.target)) {
          var picked = toggleLiveRowPicked(liveRow.getAttribute("data-live-shop"));
          liveRow.classList.toggle("is-picked", picked);
        }
      }
      function onOutsideCardSet(event) {
        var t = event.target && event.target.closest ? event.target : null;
        var onPop = t && (t.closest("#xm-hm-pop") || t.closest(".xm-hm-set"));
        if (cardSetOpen && !onPop) {
          cardSetOpen = false;
          syncCardPop(root);
        }
        var onHead = t && (t.closest("#xm-hm-head-pop") || t.closest("[data-live-heads]"));
        if (headSetOpen && !onHead) {
          headSetOpen = false;
          syncHeadPop(root);
        }
        if (calOpen && Date.now() - calLockAt > 400 && t && !t.closest("#xm-hm-cal") && !t.closest("#xm-hm-dates")) {
          closeCal();
        }
      }
      function onShopSalesOver(event) {
        var anchor = event.target.closest && event.target.closest("[data-shop-sales]");
        if (!anchor || state.view !== "live2") return;
        window.clearTimeout(shopSalesTipTimer);
        if (shopSalesTipAnchor === anchor && shopSalesTipEl && !shopSalesTipEl.hidden) return;
        var shop = anchor.getAttribute("data-shop-sales");
        var row = ((state.live2Pack && state.live2Pack.records) || []).filter(function (item) { return item.shop === shop; })[0] || { shop: shop };
        hideShopSalesTip();
        if (!shopSalesTipEl) {
          shopSalesTipEl = document.createElement("div");
          shopSalesTipEl.id = "xm-hm-shop-sales-tip";
          shopSalesTipEl.className = "xm-hm-sales-tip";
          shopSalesTipEl.setAttribute("role", "tooltip");
          shopSalesTipEl.addEventListener("mouseenter", function () { window.clearTimeout(shopSalesTipTimer); });
          shopSalesTipEl.addEventListener("mouseleave", function () { hideShopSalesTip(); });
          shopSalesTipEl.addEventListener("mousemove", onShopSalesMove);
          document.body.appendChild(shopSalesTipEl);
        }
        shopSalesTipAnchor = anchor;
        shopSalesTipTrend = row.salesTrend || {};
        anchor.setAttribute("aria-describedby", shopSalesTipEl.id);
        shopSalesTipEl.innerHTML = shopSalesTipHtml(row);
        shopSalesTipEl.hidden = false;
        var box = anchor.getBoundingClientRect();
        var width = shopSalesTipEl.offsetWidth, height = shopSalesTipEl.offsetHeight;
        var left = Math.min(Math.max(8, box.left + box.width / 2 - width / 2), window.innerWidth - width - 8);
        var top = box.bottom + 8;
        if (top + height > window.innerHeight - 8) top = Math.max(8, box.top - height - 8);
        shopSalesTipEl.style.left = left + "px";
        shopSalesTipEl.style.top = top + "px";
      }
      function onShopSalesMove(event) {
        var svg = event.target.closest && event.target.closest(".xm-hm-sales-svg");
        if (!svg || !shopSalesTipTrend) { hideLineTip(shopSalesTipEl); return; }
        var box = svg.getBoundingClientRect();
        var second = Math.max(0, Math.min(86399, ((event.clientX - box.left) / (box.width || 1) * 380 - 12) / 356 * 86400));
        var hour = Math.floor(second / 3600);
        var today = salesTrendPointAtHour(shopSalesTipTrend.today, hour);
        var yesterday = salesTrendPointAtHour(shopSalesTipTrend.yesterday, hour);
        var note = today ? "今日采集于 " + salesTrendTime(today.second) : hour > Math.floor(shopSalesTipTrend.comparedSecond / 3600) ? "今日尚未到该时段" : "今日该时段未采集";
        if (yesterday) note += shopSalesTipTrend.yesterdayEstimated ? " · 昨日同期按京麦涨跌幅反算" : " · 昨日采集于 " + salesTrendTime(yesterday.second);
        var tip = lineTipNode();
        tip.innerHTML = hourlyCompareTipHtml(hour, yesterday && yesterday.amount, today && today.amount, { estimated: shopSalesTipTrend.yesterdayEstimated, note: note });
        tip.classList.add("is-on");
        placeLineTip(tip, event);
        var guide = svg.querySelector(".xm-hm-line-guide");
        var x = (12 + (today ? today.second : yesterday ? yesterday.second : hour * 3600) / 86400 * 356).toFixed(1);
        guide.setAttribute("x1", x); guide.setAttribute("x2", x); guide.setAttribute("visibility", "visible");
      }
      function onShopSalesOut(event) {
        var anchor = event.target.closest && event.target.closest("[data-shop-sales]");
        if (!anchor || (event.relatedTarget && (anchor.contains(event.relatedTarget) || (shopSalesTipEl && shopSalesTipEl.contains(event.relatedTarget))))) return;
        window.clearTimeout(shopSalesTipTimer);
        shopSalesTipTimer = window.setTimeout(hideShopSalesTip, 150);
      }
      function onShopSalesDismiss(event) {
        if (event.key === "Escape" || (event.type === "pointerdown" && !event.target.closest("[data-shop-sales],.xm-hm-sales-tip"))) hideShopSalesTip();
      }
      function onHelpOver(event) {
        var help = helpFromEvent(event);
        if (!help) {
          return;
        }
        showCardTip(help);
      }
      function onHelpOut(event) {
        var help = helpFromEvent(event);
        if (!help) {
          return;
        }
        var to = event.relatedTarget;
        if (to && help.contains(to)) {
          return;
        }
        hideCardTip();
      }
      function placeLineTip(tip, event) {
        var tw = tip.offsetWidth || 180;
        var th = tip.offsetHeight || 96;
        var left = event.clientX + 12;
        var top = event.clientY + 14;
        if (left + tw > window.innerWidth - 8) {
          left = event.clientX - tw - 12;
        }
        if (top + th > window.innerHeight - 8) {
          top = event.clientY - th - 12;
        }
        if (left < 8) {
          left = 8;
        }
        if (top < 8) {
          top = 8;
        }
        tip.style.left = Math.round(left) + "px";
        tip.style.top = Math.round(top) + "px";
      }
      function onLineTipMove(event) {
        var chartEl = event.target && event.target.closest ? event.target.closest(".xm-hm-chart[data-hours]") : null;
        var svg = event.target && event.target.closest ? event.target.closest(".xm-hm-line") : null;
        if (!chartEl || !svg || !chartEl.contains(svg)) {
          hideLineTip(root);
          return;
        }
        var slots = Number(chartEl.getAttribute("data-hours")) || 24;
        var hourlyValues = chartEl.getAttribute("data-hourly-values");
        if (hourlyValues) {
          // Read the very series used to draw this card, including after filtering or refresh.
          hideLineTip(root);
          var values = JSON.parse(hourlyValues);
          var hour = hourFromEvent(svg, event, slots);
          var hourlyTip = lineTipNode();
          hourlyTip.classList.toggle("is-dashboard", !!chartEl.closest(".xm-hm-live-dashboard"));
          hourlyTip.innerHTML = hourlyCompareTipHtml(hour, (values.yesterday || [])[hour], (values.today || [])[hour], values);
          hourlyTip.classList.add("is-on");
          placeLineTip(hourlyTip, event);
          var hourlyGuide = svg.querySelector(".xm-hm-line-guide");
          if (hourlyGuide) {
            var hourlyX = hourX(hour, slots).toFixed(1);
            hourlyGuide.setAttribute("x1", hourlyX); hourlyGuide.setAttribute("x2", hourlyX); hourlyGuide.setAttribute("visibility", "visible");
          }
          return;
        }
        var pack = (state.shownLive || state.live) || {};
        var kind = chartEl.getAttribute("data-chart");
        var src = kind === "spend" ? pack.paid || {} : kind === "fee" ? pack.fee || {} : pack.hero || {};
        var yestHour = src.yesterdayHour || [];
        var todayHour = src.todayHour || [];
        var yestCum = src.yesterday || [];
        var todayCum = src.today || [];
        if (!yestHour.length && !todayHour.length && !yestCum.length && !todayCum.length) {
          hideLineTip(root);
          return;
        }
        var i = hourFromEvent(svg, event, slots);
        var label = "";
        var part = "本小时";
        if (slots === 48) {
          yestHour = toHalfIncrements(yestHour);
          todayHour = toHalfIncrements(todayHour);
          yestCum = cumHours(yestHour);
          todayCum = cumHours(todayHour);
          label = halfTipLabel(i);
          part = "半小时";
        }
        var todayOk = i < todayHour.length || i < todayCum.length;
        var tip = lineTipNode();
        tip.innerHTML = lineTipHtml(
          i,
          yestHour[i],
          yestCum[i] != null ? yestCum[i] : yestHour[i],
          todayHour[i],
          todayOk,
          todayCum[i] != null ? todayCum[i] : todayHour[i],
          label,
          part,
          chartEl.getAttribute("data-unit") || src.unit || ""
        );
        tip.classList.add("is-on");
        placeLineTip(tip, event);
        var guide = svg.querySelector(".xm-hm-line-guide");
        if (guide) {
          var x = hourX(i, slots).toFixed(1);
          guide.setAttribute("x1", x);
          guide.setAttribute("x2", x);
          guide.setAttribute("visibility", "visible");
        }
      }
      function onTipScroll(event) {
        if (event && event.type === "resize" && state.view === "live2" &&
            wantsHomeLiveDashboard() !== !!root.querySelector(".xm-hm-live-dashboard")) paint(root, state);
        hideShopSalesTip();
        hideLineTip(root);
        placeCardPop(root);
        if (!cardTipAnchor || !cardTipEl || !cardTipEl.classList.contains("is-on")) {
          return;
        }
        if (!document.body.contains(cardTipAnchor)) {
          hideCardTip();
          return;
        }
        placeCardTip(cardTipAnchor);
      }
      function onCalHover(event) {
        if (!calOpen || !calPick) {
          return;
        }
        var day = event.target.closest && event.target.closest("#xm-hm-cal [data-ymd]");
        var ymd = day && !day.disabled ? day.getAttribute("data-ymd") || "" : "";
        if (ymd === calHover) {
          return;
        }
        calHover = ymd;
        paintCalHover();
      }
      function onCalPointerDown(event) {
        var day = event.target.closest && event.target.closest("#xm-hm-cal [data-ymd]");
        if (!calOpen || !day || day.disabled) {
          return;
        }
        var ymd = day.getAttribute("data-ymd") || "";
        if (!ymd) {
          return;
        }
        if (event.cancelable) {
          event.preventDefault();
        }
        applyCalDay(ymd);
      }
      var calOpen = false;
      var calCursor = (state.from || shanghaiYmd(1)).slice(0, 7);
      var calPick = "";
      var calHover = "";
      var calLockAt = 0;
      function calOpts() {
        var applied = !calPick && withinDays(state.from, state.to, 30);
        return {
          today: shanghaiYmd(0),
          pick: calPick,
          start: calPick || (applied ? state.from : ""),
          end: calPick ? calHover : applied ? state.to : "",
          hover: calPick ? calHover : ""
        };
      }
      function paintCalHover() {
        var el = root.querySelector("#xm-hm-cal");
        if (!el) {
          return;
        }
        var opts = calOpts();
        Array.prototype.forEach.call(el.querySelectorAll("[data-ymd]"), function (btn) {
          var ymd = btn.getAttribute("data-ymd") || "";
          var other = btn.classList.contains("is-other");
          var cls = calDayClass(ymd, opts, other);
          btn.className = cls.join(" ");
          btn.disabled = cls.indexOf("is-off") !== -1;
        });
      }
      function applyCalDay(ymd) {
        calLockAt = Date.now();
        if (!calPick) {
          calPick = ymd;
          calHover = "";
          renderCal();
          return;
        }
        var from = calPick < ymd ? calPick : ymd;
        var to = calPick < ymd ? ymd : calPick;
        if (!withinDays(from, to, 30)) {
          return;
        }
        state.from = from;
        state.to = to;
        state.range = "custom";
        closeCal();
        refreshRange();
      }
      function renderCal() {
        var el = root.querySelector("#xm-hm-cal");
        var btn = root.querySelector("#xm-hm-dates");
        if (!el) {
          return;
        }
        el.hidden = !calOpen;
        if (btn) {
          btn.classList.toggle("is-on", calOpen);
          btn.setAttribute("aria-expanded", calOpen ? "true" : "false");
        }
        if (!calOpen) {
          return;
        }
        el.innerHTML = calPanelHtml(calCursor, calOpts());
      }
      function closeCal() {
        calOpen = false;
        calPick = "";
        calHover = "";
        renderCal();
      }
      function openCal() {
        calOpen = true;
        calPick = "";
        calHover = "";
        calCursor = (state.from || shanghaiYmd(1)).slice(0, 7);
        renderCal();
      }
      var sortFrom = "";
      var sortDragging = false;
      var sortSettings = false;
      var sortTeam = false;
      var sortLive = false;
      var sortHead = false;
      var sortStartX = 0;
      var sortStartY = 0;
      var sortSwallow = false;
      var colDrag = null;
      var rowDrag = null;
      function shopColHit(event) {
        var cell = event.target.closest && event.target.closest(".xm-hm-teams .xm-hm-table th, .xm-hm-live .xm-hm-table th");
        if (!cell) return null;
        var rect = cell.getBoundingClientRect();
        var x = event.clientX || 0;
        if (rect.right - x <= 8) {
          return { table: cell.closest("table"), idx: cell.cellIndex, start: cell.offsetWidth, x: x };
        }
        if (cell.cellIndex > 0 && x - rect.left <= 8) {
          var prev = cell.parentNode.cells[cell.cellIndex - 1];
          return { table: cell.closest("table"), idx: cell.cellIndex - 1, start: prev.offsetWidth, x: x };
        }
        return null;
      }
      function liveFeeHead(cell) {
        var key = cell && cell.getAttribute ? cell.getAttribute("data-live-col") : "";
        return key === "feeWarn" || key === "feeGoal" || key === "liveAt";
      }
      function liveRowHit(event) {
        if (shopColHit(event)) {
          return null;
        }
        var cell = event.target.closest && event.target.closest(".xm-hm-live .xm-hm-table th");
        if (!cell || !cell.parentNode || !cell.parentNode.cells) {
          return null;
        }
        if (liveFeeHead(cell) || cell.cellIndex >= cell.parentNode.cells.length - 3) {
          return null;
        }
        var rect = cell.getBoundingClientRect();
        if (rect.bottom - (event.clientY || 0) <= 8) {
          return { start: liveRowPad(), y: event.clientY || 0 };
        }
        return null;
      }
      function clearTextSelection() {
        var ae = document.activeElement;
        if (isFeeTyping(ae)) {
          return;
        }
        var sel = window.getSelection && window.getSelection();
        if (sel && sel.removeAllRanges) sel.removeAllRanges();
      }
      function sortFinish() {
        sortFrom = "";
        sortDragging = false;
        sortSettings = false;
        sortTeam = false;
        sortLive = false;
        sortHead = false;
        clearTextSelection();
        Array.prototype.forEach.call(root.querySelectorAll(".is-hold, .is-over"), function (el) {
          el.classList.remove("is-hold", "is-over");
        });
      }
      function sortMarkOver(el) {
        Array.prototype.forEach.call(root.querySelectorAll(".is-over"), function (item) {
          item.classList.remove("is-over");
        });
        if (el) {
          el.classList.add("is-over");
        }
      }
      function hitLiveHead(event) {
        var x = event.clientX || 0;
        var y = event.clientY || 0;
        var el = document.elementFromPoint(x, y);
        var th = el && el.closest ? el.closest(".xm-hm-live .xm-hm-table th[data-live-col]") : null;
        if (th && root.contains(th)) {
          return th;
        }
        var heads = root.querySelectorAll(".xm-hm-live .xm-hm-table th[data-live-col]");
        var i, rect;
        for (i = 0; i < heads.length; i += 1) {
          rect = heads[i].getBoundingClientRect();
          if (x >= rect.left && x <= rect.right && y >= rect.top - 12 && y <= rect.bottom + 12) {
            return heads[i];
          }
        }
        return null;
      }
      function hitSortEl(event) {
        if (sortHead) {
          return hitLiveHead(event);
        }
        var el = document.elementFromPoint(event.clientX || 0, event.clientY || 0);
        if (!el || !el.closest || !root.contains(el)) {
          return null;
        }
        return sortTeam
          ? el.closest(".xm-hm-team")
          : sortSettings
            ? el.closest("#xm-hm-card-opts label")
            : el.closest(".xm-hm-card");
      }
      function onSortDown(event) {
        useLiveScope(state.view);
        if (event.button && event.button !== 0) {
          return;
        }
        if (isHomeFormField(event.target)) {
          return;
        }
        if (!event.target.closest || !event.target.closest("#xm-hm")) {
          return;
        }
        var hit = shopColHit(event);
        if (hit) {
          if (event.cancelable) {
            event.preventDefault();
          }
          applyColW(hit.table, hit.idx, hit.start, 1);
          colDrag = hit;
          clearTextSelection();
          return;
        }
        var rowHit = liveRowHit(event);
        if (rowHit) {
          if (event.cancelable) {
            event.preventDefault();
          }
          rowDrag = rowHit;
          clearTextSelection();
          return;
        }
        var liveHead = event.target.closest && event.target.closest(".xm-hm-live .xm-hm-table th[data-live-col]");
        if (liveHead && liveHead.getAttribute("data-live-col") !== "rank") {
          if (event.cancelable) {
            event.preventDefault();
          }
          sortFrom = liveHead.getAttribute("data-live-col") || "";
          sortHead = true;
          sortLive = false;
          sortTeam = false;
          sortSettings = false;
          sortStartX = event.clientX || 0;
          sortStartY = event.clientY || 0;
          clearTextSelection();
          return;
        }
        if (event.target.closest("i") || event.target.closest("input") || event.target.closest("button") || event.target.closest("a")) {
          return;
        }
        var teamCol = event.target.closest(".xm-hm-team");
        var card = event.target.closest(".xm-hm-card");
        var row = event.target.closest("#xm-hm-card-opts label");
        sortStartX = event.clientX || 0;
        sortStartY = event.clientY || 0;
        if (teamCol && !event.target.closest(".xm-hm-card,.xm-hm-table")) {
          if (event.cancelable) event.preventDefault();
          sortFrom = teamCol.getAttribute("data-name") || "";
          sortTeam = true;
          sortLive = false;
          sortSettings = false;
          clearTextSelection();
          return;
        }
        if (card && (card.closest("#xm-hm-kpis") || card.closest("#xm-hm-teams") || card.closest(".xm-hm-live-cards"))) {
          if (event.cancelable) event.preventDefault();
          sortFrom = card.getAttribute("data-card") || "";
          sortSettings = false;
          sortLive = !!card.closest(".xm-hm-live-cards");
          sortTeam = false;
          clearTextSelection();
          return;
        }
        if (row) {
          if (event.cancelable) event.preventDefault();
          sortFrom = row.getAttribute("data-sort") || "";
          sortSettings = true;
          clearTextSelection();
        }
      }
      function onSortSelectStart(event) {
        if (isFeeTyping(event.target)) {
          return;
        }
        var tab = event.target.closest && event.target.closest(".xm-hm-views button,.xm-hm-ranges button,.xm-hm-set,.xm-hm-dates,[data-refresh-teams],[data-show-teams],[data-refresh-live],[data-live-heads]");
        if (sortFrom || sortDragging || tab) event.preventDefault();
      }
      function onSortMove(event) {
        if (isFeeTyping(event.target) || isFeeTyping(document.activeElement)) {
          return;
        }
        var x = event.clientX || 0;
        var y = event.clientY || 0;
        if (colDrag) {
          if (event.cancelable) {
            event.preventDefault();
          }
          applyColW(colDrag.table, colDrag.idx, colDrag.start + (x - colDrag.x));
          document.body.style.cursor = "col-resize";
          return;
        }
        if (rowDrag) {
          if (event.cancelable) {
            event.preventDefault();
          }
          saveLiveRowPad(rowDrag.start + (y - rowDrag.y));
          applyLiveRowPad(root);
          document.body.style.cursor = "row-resize";
          return;
        }
        if (!sortFrom && !sortDragging) {
          document.body.style.cursor = liveRowHit(event) ? "row-resize" : shopColHit(event) ? "col-resize" : "";
        }
        if (sortFrom || sortDragging) {
          clearTextSelection();
        }
        if (sortFrom && !sortDragging && (Math.abs(x - sortStartX) > 8 || Math.abs(y - sortStartY) > 8)) {
          sortDragging = true;
          if (sortHead) {
            var movingHead = root.querySelector('.xm-hm-live .xm-hm-table th[data-live-col="' + sortFrom + '"]');
            if (movingHead) {
              movingHead.classList.add("is-hold");
            }
          } else {
            var moving = sortTeam
              ? root.querySelectorAll('.xm-hm-team[data-name="' + sortFrom + '"]')
              : root.querySelectorAll('.xm-hm-card[data-card="' + sortFrom + '"]');
            Array.prototype.forEach.call(moving, function (el) {
              el.classList.add("is-hold");
            });
          }
        }
        if (sortSettings && sortFrom && !sortDragging && (Math.abs(x - sortStartX) > 6 || Math.abs(y - sortStartY) > 6)) {
          sortDragging = true;
          var startRow = root.querySelector('#xm-hm-card-opts label[data-sort="' + sortFrom + '"]');
          if (startRow) {
            startRow.classList.add("is-hold");
          }
        }
        if (!sortDragging || !sortFrom) {
          return;
        }
        if (event.cancelable) {
          event.preventDefault();
        }
        var over = hitSortEl(event);
        var overKey = over
          ? over.getAttribute(sortHead ? "data-live-col" : sortTeam ? "data-name" : sortSettings ? "data-sort" : "data-card")
          : "";
        if (over && overKey && overKey !== sortFrom) {
          sortMarkOver(over);
        } else {
          sortMarkOver(null);
        }
      }
      function onSortUp(event) {
        if (colDrag) {
          if (colKey(colDrag.table) === "live" || colKey(colDrag.table) === "live2") {
            saveLiveColW();
          }
          colDrag = null;
          document.body.style.cursor = "";
          sortFinish();
          return;
        }
        if (rowDrag) {
          rowDrag = null;
          document.body.style.cursor = "";
          sortFinish();
          return;
        }
        var moved = sortDragging && sortFrom;
        var toEl = hitSortEl(event);
        var toKey = toEl
          ? toEl.getAttribute(sortHead ? "data-live-col" : sortTeam ? "data-name" : sortSettings ? "data-sort" : "data-card")
          : "";
        if (moved && toKey && toKey !== sortFrom) {
          if (sortHead) {
            saveLiveHeadOrder(applyLiveHeadMove(sortFrom, toKey));
          } else if (sortTeam) {
            saveTeamCols(sortFrom, toKey, state.teamPane === "chief" || !!(toEl && toEl.closest && toEl.closest(".xm-hm-over-block.is-chief")));
          } else if (sortLive) {
            saveLiveCardOrder(applyLiveCardMove(sortFrom, toKey));
          } else {
            saveCardOrder(applyCardMove(sortFrom, toKey, !sortSettings));
          }
          paint(root, state);
          sortSwallow = true;
          window.setTimeout(function () {
            sortSwallow = false;
          }, 400);
        }
        sortFinish();
      }
      function onSortClickCapture(event) {
        if (!sortSwallow) {
          return;
        }
        sortSwallow = false;
        event.preventDefault();
        event.stopPropagation();
      }
      function onLiveSearchInput(event) {
        useLiveScope(state.view);
        if (event.target.getAttribute("data-live-filter") !== "q") {
          return;
        }
        var nextFilter = liveFilter();
        nextFilter.q = event.target.value;
        saveLiveFilter(nextFilter);
        paint(root, state);
      }
      function onChange(event) {
        useLiveScope(state.view);
        if (event.target.getAttribute("data-live-head-all") != null) {
          saveLiveHiddenHeads(
            event.target.checked
              ? []
              : liveHeadToggleList().map(function (col) {
                  return col.key;
                })
          );
          paint(root, state);
          return;
        }
        var liveHead = event.target.getAttribute("data-live-head");
        if (liveHead && !LIVE_LOCK_HEADS[liveHead]) {
          var heads = liveHiddenHeads();
          if (event.target.checked) {
            heads = heads.filter(function (item) {
              return item !== liveHead;
            });
          } else if (heads.indexOf(liveHead) === -1) {
            heads.push(liveHead);
          }
          saveLiveHiddenHeads(heads);
          paint(root, state);
          return;
        }
        var liveFilterKey = event.target.getAttribute("data-live-filter");
        if (liveFilterKey === "pick") {
          saveLiveFilter(Object.assign(liveFilter(), parseLiveFilterValue(event.target.value)));
          paint(root, state);
          return;
        }
        if (event.target.getAttribute("data-hide-all") != null) {
          viewKey = state.view || "company";
          saveHidden(
            event.target.checked
              ? []
              : state.view === "company"
                ? companyHideKeys(state.cards)
                : arrangeCards(state.cards || blankCompanyCards()).map(function (card) {
                    return card.key;
                  })
          );
          paint(root, state);
          return;
        }
        var weekCell = event.target.getAttribute("data-week-cell");
        if (weekCell) {
          var patch = {};
          patch[weekCell] = event.target.value;
          api("/api/home/week-report", { cells: patch });
          var bits = weekCell.split("|");
          if (bits.length >= 3 && state.weekPack && state.weekPack.teams) {
            state.weekPack.teams.forEach(function (team) {
              if (team.key !== bits[0]) {
                return;
              }
              (team.rows || []).forEach(function (row) {
                if (row.shop === bits[1]) {
                  row.cells = row.cells || {};
                  row.cells[bits.slice(2).join("|")] = event.target.value;
                }
              });
            });
          }
          return;
        }
        var hideKey = event.target.getAttribute("data-hide");
        if (hideKey) {
          viewKey = state.view || "company";
          var list = hiddenCards();
          if (event.target.checked) {
            list = list.filter(function (item) {
              return item !== hideKey;
            });
          } else if (list.indexOf(hideKey) === -1) {
            list.push(hideKey);
          }
          saveHidden(list);
          paint(root, state);
          return;
        }
      }
      var feeInputError = "";
      var feePaintTimer = 0;
      var feeSync = createFeeGoalSync({
        storage: { getItem: function (key) { return localStorage.getItem(key); }, setItem: function (key, value) { localStorage.setItem(key, value); } },
        setTimeout: function (fn, delay) { return window.setTimeout(fn, delay); },
        clearTimeout: function (id) { window.clearTimeout(id); },
        legacy: scrapedFeeBook,
        request: function (body) {
          var controller = new AbortController();
          var timeout = window.setTimeout(function () { controller.abort(); }, 10000);
          return fetch("/api/home/fee-goals", {
            method: body ? "POST" : "GET",
            credentials: "same-origin",
            cache: "no-store",
            keepalive: !!body,
            signal: controller.signal,
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: body ? JSON.stringify(body) : undefined
          }).then(function (res) {
            if (!res.ok) throw new Error("HTTP " + res.status);
            return res.json();
          }).finally(function () { window.clearTimeout(timeout); });
        },
        changed: function (goals, message, failed) {
          if (dead) return;
          rememberFeeGoals(goals);
          var status = root.querySelector("#xm-hm-fee-save");
          if (status) {
            status.textContent = feeInputError || message;
            status.style.color = failed || feeInputError ? "#c53030" : "";
          }
          // Focus briefly leaves both inputs during a change event. Wait until
          // the browser finishes moving focus before replacing table controls.
          window.clearTimeout(feePaintTimer);
          feePaintTimer = window.setTimeout(function () {
            if (!dead && !feeInputFocused() && !feeInputError) paint(root, state);
          }, 0);
        }
      });
      function commitFeeCell(cell) {
        if (!cell || !cell.querySelector || !root.contains(cell)) {
          return;
        }
        var loEl = cell.querySelector("[data-fee-lo]");
        var hiEl = cell.querySelector("[data-fee-hi]");
        var shop = String((loEl && loEl.getAttribute("data-fee-lo")) || (hiEl && hiEl.getAttribute("data-fee-hi")) || "").trim();
        if (!shop) {
          return;
        }
        function inputBound(el) {
          var value = String(el && el.value || "").trim();
          if (!value) return null;
          return /^\d{1,3}$/.test(value) && Number(value) <= 100 ? Number(value) : undefined;
        }
        var next = { lo: inputBound(loEl), hi: inputBound(hiEl) };
        feeInputError = next.lo === undefined || next.hi === undefined
          ? "费比请输入 0 到 100 之间的整数，修改后自动保存"
          : next.lo != null && next.hi != null && next.lo > next.hi
            ? "费比下限不能高于上限，调整后自动保存" : "";
        if (feeInputError) {
          var status = root.querySelector("#xm-hm-fee-save");
          status.textContent = feeInputError;
          status.style.color = "#c53030";
          return;
        }
        feeSync.edit(shop, next.lo, next.hi);
      }
      function onFeeInput(event) {
        var el = event.target;
        if (!el || !el.matches || !el.matches("[data-fee-lo],[data-fee-hi]")) return;
        commitFeeCell(el.closest("td"));
        if (event.type === "change") feeSync.flush();
      }
      function onFeeResume() { feeSync.refresh(); }
      function onFeePageHide() { feeSync.flush(); }
      function onFeeVisibility() {
        if (document.hidden) feeSync.flush();
        else feeSync.refresh();
      }
      function onFeeFocusOut(event) {
        var el = event.target;
        if (!el || !el.getAttribute || (el.getAttribute("data-fee-lo") == null && el.getAttribute("data-fee-hi") == null)) {
          return;
        }
        var cell = el.closest && el.closest("td");
        window.setTimeout(function () {
          if (dead || (cell && cell.contains(document.activeElement))) {
            return;
          }
          commitFeeCell(cell);
          feeSync.flush();
        }, 0);
      }
      function onFeeKey(event) {
        if (event.target && event.target.id === "xm-hm-desk-text" && event.key === "Enter") {
          event.preventDefault();
          sendDeskCode();
          return;
        }
        var el = event.target;
        if (!el || !el.getAttribute || (el.getAttribute("data-fee-lo") == null && el.getAttribute("data-fee-hi") == null)) {
          return;
        }
        if (event.key === "Enter") {
          el.blur();
        }
      }
      var scroller = document.getElementById("xm-content") || root;
      root.addEventListener("click", onClick);
      root.addEventListener("focusout", onFeeFocusOut);
      root.addEventListener("keydown", onFeeKey);
      root.addEventListener("input", onLiveSearchInput);
      root.addEventListener("input", onFeeInput);
      root.addEventListener("change", onFeeInput);
      window.addEventListener("online", onFeeResume);
      window.addEventListener("focus", onFeeResume);
      window.addEventListener("pagehide", onFeePageHide);
      document.addEventListener("visibilitychange", onFeeVisibility);
      root.addEventListener("change", onChange);
      root.addEventListener("pointerdown", onCalPointerDown);
      root.addEventListener("pointerover", onCalHover);
      function onLineTipLeave() {
        hideLineTip(root);
      }
      root.addEventListener("mousemove", onLineTipMove);
      root.addEventListener("mouseleave", onLineTipLeave);
      root.addEventListener("mouseover", onHelpOver);
      root.addEventListener("mouseover", onShopSalesOver);
      root.addEventListener("mouseout", onShopSalesOut);
      root.addEventListener("focusin", onShopSalesOver);
      root.addEventListener("focusout", onShopSalesOut);
      document.addEventListener("keydown", onShopSalesDismiss);
      document.addEventListener("pointerdown", onShopSalesDismiss);
      root.addEventListener("mouseout", onHelpOut);
      scroller.addEventListener("scroll", onTipScroll, true);
      window.addEventListener("resize", onTipScroll);
      document.addEventListener("mousedown", onOutsideCardSet);
      document.addEventListener("click", onOutsideCardSet);
      document.addEventListener("pointerdown", onSortDown);
      document.addEventListener("pointermove", onSortMove, { passive: false });
      document.addEventListener("pointerup", onSortUp);
      document.addEventListener("pointercancel", onSortUp);
      document.addEventListener("click", onSortClickCapture, true);
      document.addEventListener("contextmenu", onSortSelectStart);
      document.addEventListener("selectstart", onSortSelectStart);
      document.addEventListener("dragstart", onSortSelectStart);
      pullBoard();
      feeSync.start();
      if (state.view === "live2") {
        watchLive2();
      } else {
        pullLive();
      }
      function refreshVisibleDashboard() {
        if (!dashboardVisible()) return;
        if ((state.view === "company" || state.view === "overview") && !state.rangeLoading &&
            homeArchiveMessage(state.rangePack, state.prevPack)) {
          pullBoard();
        }
        if (state.view === "live" || state.view === "company") {
          pullLive();
        }
        if (state.view === "live2") {
          watchLive2();
        }
      }
      poll = window.setInterval(refreshVisibleDashboard, LIVE_REFRESH_MS);
      document.addEventListener('visibilitychange', refreshVisibleDashboard);
      var paneVisibility = new MutationObserver(refreshVisibleDashboard);
      paneVisibility.observe(root, { attributes: true, attributeFilter: ['hidden'] });
      if (!state.user || !state.user.username) {
        api("/api/auth/me").then(function (user) {
          if (dead || !user) {
            return;
          }
          state.user = user;
          state.dutyKeys = dutyShopKeys(state.dutyShops, state.user);
          applyDutyCards();
          if (state.livePacks) {
            applyLive(state.livePacks.today, state.livePacks.yest, state.livePacks.snap);
            return;
          }
          paint(root, state);
        });
      }
      return function unmount() {
        dead = true;
        window.clearTimeout(feePaintTimer);
        feeSync.stop();
        root.removeEventListener("input", onFeeInput);
        root.removeEventListener("change", onFeeInput);
        window.removeEventListener("online", onFeeResume);
        window.removeEventListener("focus", onFeeResume);
        window.removeEventListener("pagehide", onFeePageHide);
        document.removeEventListener("visibilitychange", onFeeVisibility);
        document.removeEventListener('visibilitychange', refreshVisibleDashboard);
        paneVisibility.disconnect();
        clearLiveRowPicked();
        if (deskTimer) {
          window.clearInterval(deskTimer);
          deskTimer = 0;
        }
        window.clearInterval(poll);
        root.removeEventListener("click", onClick);
        root.removeEventListener("focusout", onFeeFocusOut);
        root.removeEventListener("keydown", onFeeKey);
        root.removeEventListener("input", onLiveSearchInput);
        root.removeEventListener("change", onChange);
        root.removeEventListener("pointerdown", onCalPointerDown);
        root.removeEventListener("pointerover", onCalHover);
        root.removeEventListener("mousemove", onLineTipMove);
        root.removeEventListener("mouseleave", onLineTipLeave);
        root.removeEventListener("mouseover", onHelpOver);
        root.removeEventListener("mouseover", onShopSalesOver);
        root.removeEventListener("mouseout", onShopSalesOut);
        root.removeEventListener("focusin", onShopSalesOver);
        root.removeEventListener("focusout", onShopSalesOut);
        document.removeEventListener("keydown", onShopSalesDismiss);
        document.removeEventListener("pointerdown", onShopSalesDismiss);
        hideShopSalesTip();
        if (shopSalesTipEl) shopSalesTipEl.remove();
        shopSalesTipEl = null;
        root.removeEventListener("mouseout", onHelpOut);
        scroller.removeEventListener("scroll", onTipScroll, true);
        window.removeEventListener("resize", onTipScroll);
        hideCardTip();
        hideLineTip(root);
        if (cardTipEl && cardTipEl.parentNode) {
          cardTipEl.parentNode.removeChild(cardTipEl);
        }
        cardTipEl = null;
        if (lineTipEl && lineTipEl.parentNode) {
          lineTipEl.parentNode.removeChild(lineTipEl);
        }
        lineTipEl = null;
        document.removeEventListener("mousedown", onOutsideCardSet);
        document.removeEventListener("click", onOutsideCardSet);
        document.removeEventListener("pointerdown", onSortDown);
        document.removeEventListener("pointermove", onSortMove);
        document.removeEventListener("pointerup", onSortUp);
        document.removeEventListener("pointercancel", onSortUp);
        document.removeEventListener("click", onSortClickCapture, true);
        document.removeEventListener("contextmenu", onSortSelectStart);
        document.removeEventListener("selectstart", onSortSelectStart);
        document.removeEventListener("dragstart", onSortSelectStart);
        sortFinish();
        root.innerHTML = "";
      };
    }
  };
})();
