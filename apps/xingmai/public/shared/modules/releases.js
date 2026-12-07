/* xm-module-releases 0.1.107-xm-ui */
/* xm-china-time 0.1.27 */
/* xm-upgrade-mask 0.1.45 */
(function () {
  const STYLE_ID = "xm-mod-releases-style";
  const CSS = `
      #upgrade-mask {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 2147483000;
        background: rgba(20, 18, 11, 0.45);
        align-items: center;
        justify-content: center;
        padding: 1.25rem;
      }
      html[data-theme="dark"] #upgrade-mask { background: rgba(0, 0, 0, 0.55); }
      #upgrade-mask.show,
      html > #upgrade-mask.show,
      body > #upgrade-mask.show {
        display: flex !important;
        visibility: visible !important;
        opacity: 1 !important;
      }
      html:has(.oc-wrap) .xm-shell.is-pending .xm-content {
        pointer-events: auto !important;
        opacity: 1 !important;
      }
      .upgrade-card {
        position: relative;
        width: min(36rem, 100%);
        background: var(--xm-card, #fff);
        color: var(--xm-ink, #14120b);
        border: 1px solid var(--xm-line, #e4e2da);
        border-radius: 10px;
        padding: 1.4rem 3.4rem 1.3rem 1.5rem;
        box-shadow: var(--xm-shadow, 0 20px 50px rgba(0, 0, 0, 0.25));
      }
      .upgrade-card h2 { margin: 0 0 0.85rem; font-size: 1.2rem; padding-right: 0.5rem; }
      .upgrade-card ol { margin: 0 0 1rem; padding-left: 1.2rem; }
      .upgrade-card li { margin: 0.35rem 0; color: var(--xm-muted, #6f6e69); }
      .upgrade-card li.on { color: var(--xm-ink, #14120b); font-weight: 650; }
      .upgrade-card li.ok { color: var(--xm-ok, #15803d); }
      .upgrade-card li.bad { color: var(--xm-danger, #be123c); }
      .upgrade-bar {
        height: 0.45rem;
        background: var(--xm-primary-soft, #eceae3);
        border-radius: 999px;
        overflow: hidden;
      }
      .upgrade-bar i {
        display: block;
        height: 100%;
        width: 8%;
        background: var(--xm-ink, #14120b);
        border-radius: 999px;
        transition: width 0.25s ease;
      }
      .upgrade-log {
        margin: 0.85rem 0 0;
        color: var(--xm-danger, #9f1239);
        font-size: 0.88rem;
        white-space: pre-wrap;
        max-height: 10rem;
        overflow: auto;
      }
      #upgrade-dismiss {
        display: none;
        position: absolute;
        top: 12px;
        right: 12px;
        margin: 0;
        z-index: 1;
      }
      #upgrade-mask.can-close #upgrade-dismiss { display: inline-block; }
      .pane, .xm-content .pane { display: none !important; }
      .pane.on, .xm-content .pane.on { display: block !important; }
      html, html body, html body.xm-app, html body.xm-app-shell {
        height: 100% !important; max-height: 100dvh !important; overflow: hidden !important;
      }
      .xm-shell {
        display: flex !important; height: 100dvh !important; max-height: 100dvh !important; min-height: 0 !important; overflow: hidden !important;
      }
      .xm-shell .xm-main {
        display: flex !important; flex-direction: column !important; flex: 1 1 0% !important; min-height: 0 !important; overflow: hidden !important;
      }
      .xm-content, .xm-shell .xm-content {
        flex: 1 1 auto !important; height: auto !important; min-height: 0 !important; overflow-y: auto !important; touch-action: pan-y;
      }
      html:has(.oc-wrap), html:has(.oc-wrap) body, html:has(.oc-wrap) body.xm-app, html:has(.oc-wrap) body.xm-app-shell {
        height: 100% !important; max-height: 100dvh !important; overflow: hidden !important;
      }
      .xm-shell:has(.oc-wrap) {
        display: flex !important; height: 100dvh !important; max-height: 100dvh !important; min-height: 0 !important; overflow: hidden !important;
      }
      .xm-shell:has(.oc-wrap) .xm-main {
        display: flex !important; flex-direction: column !important; flex: 1 1 0% !important; min-height: 0 !important; overflow: hidden !important;
      }
      .xm-content:has(.oc-wrap), .xm-shell:has(.oc-wrap) .xm-content {
        flex: 1 1 auto !important; height: auto !important; min-height: 0 !important; overflow-y: auto !important; touch-action: pan-y;
      }
      #history-view, #logs-view, #failed-view, #rollback-view, #compare-view {
        max-height: calc(100dvh - 15rem); overflow-y: scroll !important; touch-action: pan-y;
      }
      .rg-subnav[hidden], .rg-filters[hidden], .xm-ui-filter-toolbar[hidden] { display: none !important; }
      #history-stats, #current-versions { display: none !important; }
      .oc-wrap.page, .oc-wrap.xm-page, .xm-ui-scope.oc-wrap { max-width: none !important; width: 100%; margin: 0 !important; border: 0 !important; border-radius: 0; padding: 24px 28px 32px; }
      html:has(.oc-wrap) .xm-content, .xm-content:has(.oc-wrap), .xm-content:has(.xm-ui-scope) { padding: 0 !important; background: var(--xm-ui-bg, #f2f6fd) !important; }
      button.rg-stat { display: block; width: 100%; margin: 0; padding: 0; border: 0; background: transparent; text-align: left; cursor: pointer; font: inherit; color: inherit; }
      button.rg-stat.is-active .xm-ui-stat-card { border-color: var(--xm-ui-primary, #1677ff); box-shadow: var(--xm-ui-shadow-hover, 0 12px 28px rgba(31, 91, 168, 0.13)); }
      .sc-ver { font-weight: 650; color: var(--xm-ui-primary, #1677ff); }
      .sc-change { white-space: normal; }
      .sc-meta { color: var(--xm-ui-text-muted, #8b98ad); font-size: 12px; margin-top: 4px; }
      .rg-modal { position: fixed; inset: 0; z-index: 40; display: none; align-items: center; justify-content: center; padding: 24px; background: rgba(23, 35, 61, 0.45); }
      .rg-modal.show { display: flex; }
      .rg-cmp { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
      .rg-cmp-pick { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 12px; }
    `;
  function xmUi() {
    return window.XmUI;
  }
  function xmBtn(cfg, extra) {
    const ui = xmUi();
    const html = ui
      ? ui.button(cfg)
      : '<button class="xm-ui-button" type="' + (cfg.type || "button") + '"' + (cfg.disabled ? " disabled" : "") + ">" + (cfg.label || "") + "</button>";
    if (!extra) {
      return html;
    }
    return html.replace("<button ", "<button " + extra + " ");
  }
  function stampId(html, className, id) {
    return html.replace('class="' + className + '"', 'class="' + className + '" id="' + id + '"');
  }
  function buildBoardHtml() {
    const ui = xmUi();
    const header = ui
      ? ui.PageContentHeader({
          eyebrow: "RELEASE GATE",
          title: "版本发布中心",
          description: "管理系统版本的发布、审核、上线与回滚，保障版本安全稳定运行",
          actions: [{ label: "刷新", variant: "secondary", id: "refresh-btn" }]
        })
      : "";
    const stats = [
      { tab: "queue", label: "待上线", value: "—", note: "待审批", icon: "file", tone: "orange", countId: "tab-queue-count", subId: "tab-queue-sub", active: true },
      { tab: "history", label: "版本记录", value: "—", note: "个正式版", icon: "chart", tone: "blue", countId: "tab-history-count", subId: "tab-history-sub" },
      { tab: "logs", label: "运行日志", value: "流水", note: "发版流水", icon: "file", tone: "purple", subId: "tab-logs-sub" },
      { tab: "failed", label: "失败版本", value: "—", note: "个失败版", icon: "award", tone: "orange", countId: "tab-failed-count", subId: "tab-failed-sub" }
    ].map(function (item) {
      let card = ui
        ? ui.StatCard({ label: item.label, value: item.value, note: item.note, icon: item.icon, tone: item.tone })
        : "";
      if (item.countId) {
        card = stampId(card, "xm-ui-stat-card__value", item.countId);
      }
      if (item.subId) {
        card = stampId(card, "xm-ui-stat-card__note", item.subId);
      }
      return '<button type="button" class="rg-stat' + (item.active ? " is-active" : "") + '" data-tab="' + item.tab + '">' + card + "</button>";
    }).join("");
    let toolbar = ui
      ? ui.FilterToolbar({
          tabs: [
            { label: "发布记录", value: "history" },
            { label: "运行日志", value: "logs" },
            { label: "失败版本", value: "failed" },
            { label: "版本对比", value: "compare" },
            { label: "回滚管理", value: "rollback" }
          ],
          filters: [
            {
              label: "发布状态",
              name: "flt-status",
              options: [
                { value: "", label: "全部" },
                { value: "success", label: "已上线" },
                { value: "failed", label: "发布失败" },
                { value: "rolled", label: "已回滚" }
              ]
            },
            { label: "发布人", name: "flt-who", options: [{ value: "", label: "全部" }] }
          ],
          searchPlaceholder: "请输入版本号",
          action: "查询"
        })
      : "";
    toolbar = toolbar.replace(/class="xm-ui-tab is-active"/g, 'class="xm-ui-tab"');
    toolbar = toolbar.replace(/data-xm-ui-tab="/g, 'data-tab="');
    toolbar = toolbar.replace("<div class=\"xm-ui-tabs\"", "<nav class=\"xm-ui-tabs rg-subnav\" aria-label=\"记录页签\"");
    toolbar = toolbar.replace("</div><div class=\"xm-ui-filter-toolbar__controls\">", "</nav><div class=\"xm-ui-filter-toolbar__controls\" id=\"rg-filters\">");
    toolbar = toolbar.replace("<input type=\"search\"", "<input id=\"flt-ver\" type=\"search\" autocomplete=\"off\"");
    toolbar = toolbar.replace('name="flt-status"', 'id="flt-status" name="flt-status"');
    toolbar = toolbar.replace('name="flt-who"', 'id="flt-who" name="flt-who"');
    toolbar = toolbar.replace(
      ">查询</button>",
      ' id="flt-go">查询</button>'
    );
    const dateField =
      '<label class="xm-ui-field">发布时间<span class="rg-dates" id="flt-dates">' +
      '<span class="rg-dates-ph">请选择日期范围</span>' +
      '<input id="flt-from" type="date" />' +
      '<input id="flt-to" type="date" />' +
      "</span></label>";
    toolbar = toolbar.replace('<div class="xm-ui-filter-toolbar__controls" id="rg-filters">', '<div class="xm-ui-filter-toolbar__controls" id="rg-filters">' + dateField);
    const board = ui
      ? ui.ContentCard({
          className: "rg-board",
          content:
            toolbar +
            '<div class="pane on" id="pane-queue"><div id="queue-view"></div></div>' +
            '<div class="pane" id="pane-history"><div id="history-stats" class="history-stats" hidden>已上线发布 <b>0</b> 个版本</div><div id="current-versions" class="caps" hidden></div><div id="history-view"></div></div>' +
            '<div class="pane" id="pane-logs"><div id="logs-view"></div></div>' +
            '<div class="pane" id="pane-failed"><div id="failed-view"></div></div>' +
            '<div class="pane" id="pane-compare"><div class="rg-cmp-pick">' +
            '<label class="xm-ui-field">版本 A <select class="xm-ui-select" id="cmp-a"></select></label>' +
            '<label class="xm-ui-field">版本 B <select class="xm-ui-select" id="cmp-b"></select></label>' +
            xmBtn({ label: "对比", size: "small" }, 'id="cmp-go"') +
            '</div><div id="compare-view" class="rg-cmp"></div></div>' +
            '<div class="pane" id="pane-rollback"><div id="rollback-view"></div></div>'
        })
      : "";
    const closeBtn = xmBtn({ label: "关闭", variant: "secondary", size: "small", id: "rg-detail-close" }, 'id="rg-detail-close" class="xm-ui-button xm-ui-button--secondary xm-ui-button--small rg-modal-close"');
    return (
      '<div class="xm-ui-scope oc-wrap page xm-page">' +
      header +
      '<div class="xm-ui-stat-grid rg-cards" aria-label="版本发布中心页签">' + stats + "</div>" +
      '<p class="xm-ui-status xm-ui-status--success" id="app-version">读取版本中</p>' +
      '<div id="flash" class="flash" role="status"></div>' +
      '<div id="lock-view" class="lock-box idle" hidden></div>' +
      board +
      '<div id="rg-detail" class="rg-modal" hidden><div class="xm-ui-card rg-modal-card">' +
      closeBtn +
      '<div class="xm-ui-card__body"><h2 class="xm-ui-page-title" id="rg-detail-title">版本详情</h2><dl id="rg-detail-body"></dl></div></div></div>' +
      "</div>" +
      '<div id="upgrade-mask" aria-live="assertive" aria-modal="true" role="dialog">' +
      '<div class="upgrade-card"><h2 id="upgrade-title">正在升级，请勿关闭</h2>' +
      xmBtn({ label: "关闭", variant: "secondary", size: "small", id: "upgrade-dismiss" }, 'id="upgrade-dismiss"') +
      '<ol id="upgrade-steps"></ol><div class="upgrade-bar"><i id="upgrade-bar"></i></div>' +
      '<p class="upgrade-log" id="upgrade-log" hidden></p></div></div>'
    );
  }

  function ensureCss() {
    if (!document.getElementById(STYLE_ID)) {
      const styleEl = document.createElement("style");
      styleEl.id = STYLE_ID;
      styleEl.textContent = CSS;
      document.head.appendChild(styleEl);
    }
    if (!document.querySelector('link[rel="stylesheet"][href*="/releases.css"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "/releases.css?v=sc-ui-26";
      document.head.appendChild(link);
    }
  }

  window.XmModules = window.XmModules || {};
  window.XmModules["/releases"] = {
    mount: function (root) {
      ensureCss();
      if (!document.querySelector('link[rel="stylesheet"][href*="xm-ui.css"]')) {
        const uiCss = document.createElement("link");
        uiCss.rel = "stylesheet";
        uiCss.href = "/shared/xm-ui.css";
        document.head.appendChild(uiCss);
      }
      root.innerHTML = buildBoardHtml();
      const mask = root.querySelector("#upgrade-mask");
      if (mask && mask.parentNode !== document.documentElement) {
        document.documentElement.appendChild(mask);
      }
      const timers = [];
      const listeners = [];
      const realSetInterval = window.setInterval;
      const realSetTimeout = window.setTimeout;
      function hookEvents(target) {
        const orig = target.addEventListener;
        target.addEventListener = function (type, fn, opts) {
          orig.call(target, type, fn, opts);
          listeners.push({ target: target, type: type, fn: fn, opts: opts });
        };
        return function () {
          target.addEventListener = orig;
        };
      }
      const restoreBodyEvents = hookEvents(document.body);
      const restoreDocEvents = hookEvents(document);
      window.setInterval = function (fn, ms) {
        const id = realSetInterval(fn, ms);
        timers.push({ kind: "interval", id: id });
        return id;
      };
      window.setTimeout = function (fn, ms) {
        const id = realSetTimeout(fn, ms);
        timers.push({ kind: "timeout", id: id });
        return id;
      };
      try {

      const flashEl = document.getElementById("flash");
      const crumb = document.querySelector(".oc-crumb");
      const tabTitles = {
        queue: "版本发布中心 / 待上线",
        history: "版本发布中心 / 发布记录",
        logs: "版本发布中心 / 运行日志",
        failed: "版本发布中心 / 失败版本",
        compare: "版本发布中心 / 版本对比",
        rollback: "版本发布中心 / 回滚管理"
      };
      const WATCH_MS = 15000;
      const PAGE_SIZE = 20;
      const UPGRADE_PENDING_KEY = "oc-after-upgrade";
      let knownQueueIds = null;
      let backgroundReleaseId = "";
      let lastLock = { locked: false };
      const listPages = { queue: 1, history: 1, logs: 1, failed: 1, rollback: 1 };
      let ticketIndex = {};
      let allTickets = [];
      let compareLeft = "";

      function setText(idOrEl, text) {
        const el = typeof idOrEl === "string" ? document.getElementById(idOrEl) : idOrEl;
        if (!el) {
          return;
        }
        el.textContent = text;
      }
      function flash(message, isError) {
        if (!flashEl) {
          return;
        }
        flashEl.textContent = message;
        flashEl.className = "flash show" + (isError ? " err" : "");
      }
      function goLogin() {
        window.location.replace("/login");
      }
      async function api(path, options) {
        const opts = options || {};
        const skipLoginRedirect = Boolean(opts.skipLoginRedirect);
        const fetchOpts = Object.assign({}, opts);
        delete fetchOpts.skipLoginRedirect;
        let res;
        try {
          res = await fetch(path, {
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            ...fetchOpts
          });
        } catch (err) {
          if (err && err.name === "AbortError") {
            const timeoutErr = new Error("请求超时");
            timeoutErr.status = 408;
            throw timeoutErr;
          }
          throw err;
        }
        if (res.status === 401) {
          if (!skipLoginRedirect) {
            goLogin();
          }
          const err = new Error("未登录");
          err.status = 401;
          throw err;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const err = new Error(data.error || "请求失败");
          err.status = res.status;
          err.body = data;
          throw err;
        }
        return data;
      }
      function formatChinaTime(value) {
        if (value == null || value === "") {
          return "—";
        }
        const date = value instanceof Date ? value : new Date(value);
        if (Number.isNaN(date.getTime())) {
          return "—";
        }
        const parts = new Intl.DateTimeFormat("zh-CN", {
          timeZone: "Asia/Shanghai",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        }).formatToParts(date);
        const pick = function (type) {
          return (parts.find(function (part) { return part.type === type; }) || {}).value || "00";
        };
        return pick("year") + "-" + pick("month") + "-" + pick("day") + " " + pick("hour") + ":" + pick("minute") + ":" + pick("second");
      }
      function fmt(ts) {
        return ts ? formatChinaTime(ts) : "—";
      }
      function esc(value) {
        return String(value == null ? "" : value)
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;")
          .replaceAll('"', "&quot;");
      }
      function demoBadge(item) {
        return item.demo ? '<span class="badge">演示</span>' : "";
      }
      function fileList(item) {
        const files = item.files || [];
        if (!files.length) {
          return '<span class="oc-crumb">（无文件列表）</span>';
        }
        return "<ul class=\"files\">" + files.map(function (file) {
          return "<li>" + esc(file) + "</li>";
        }).join("") + "</ul>";
      }
      function countBy(items, status) {
        return items.filter(function (item) { return item.status === status; }).length;
      }
      let upgradeEscapeTimer = 0;
      function maskEl() {
        return document.getElementById("upgrade-mask");
      }
      function maskPart(id) {
        const root = maskEl();
        return root ? root.querySelector("#" + id) : document.getElementById(id);
      }
      const STEP_LABELS = {
        agree: "已同意",
        sync: "正在同步代码",
        restart: "正在重启服务",
        health: "等待健康检查",
        reload: "正在刷新界面",
        done: "完成"
      };

      function stepKeys(needRestart) {
        return needRestart
          ? ["agree", "sync", "restart", "health", "reload", "done"]
          : ["agree", "sync", "health", "reload", "done"];
      }

      function renderUpgradeSteps(keys, active, terminal) {
        const upgradeSteps = maskPart("upgrade-steps");
        const upgradeBar = maskPart("upgrade-bar");
        if (!upgradeSteps || !upgradeBar) {
          return;
        }
        upgradeSteps.innerHTML = keys.map(function (key) {
          let cls = "";
          const idx = keys.indexOf(key);
          const cur = keys.indexOf(active);
          if (key === "done" && terminal === "bad") cls = "bad";
          else if (idx < cur || (key === active && terminal === "ok")) cls = "ok";
          else if (key === active) cls = "on";
          const label = key === "done" && terminal === "bad" ? "失败" : STEP_LABELS[key];
          return "<li class=\"" + cls + "\" data-step=\"" + key + "\">" + label + "</li>";
        }).join("");
        const cur = Math.max(0, keys.indexOf(active));
        const width = terminal === "ok" ? 100 : Math.round(((cur + (terminal === "bad" ? 1 : 0.35)) / keys.length) * 100);
        upgradeBar.style.width = width + "%";
      }

      function pinUpgradeMask() {
        const el = maskEl();
        if (!el) {
          return null;
        }
        if (el.parentNode !== document.documentElement) {
          document.documentElement.appendChild(el);
        }
        return el;
      }

      function clearShellPending() {
        const shell = document.querySelector(".xm-shell");
        if (shell) {
          shell.classList.remove("is-pending");
        }
      }

      function setUpgradeTitle(text) {
        const upgradeTitle = maskPart("upgrade-title");
        if (upgradeTitle) {
          upgradeTitle.textContent = text;
        }
      }

      function paintMask(el, canClose) {
        if (!el) {
          return;
        }
        el.classList.add("show");
        if (canClose) {
          el.classList.add("can-close");
        } else {
          el.classList.remove("can-close");
        }
        el.style.display = "flex";
        el.style.visibility = "visible";
        el.style.opacity = "1";
        el.style.zIndex = "2147483000";
      }

      function showUpgrade(keys, active) {
        const el = pinUpgradeMask();
        clearShellPending();
        paintMask(el, false);
        setUpgradeTitle("正在升级，请勿关闭");
        const upgradeLog = maskPart("upgrade-log");
        if (upgradeLog) {
          upgradeLog.hidden = true;
          upgradeLog.textContent = "";
        }
        renderUpgradeSteps(keys, active, "");
        if (upgradeEscapeTimer) {
          clearTimeout(upgradeEscapeTimer);
        }
        upgradeEscapeTimer = setTimeout(function () {
          const live = pinUpgradeMask();
          if (live && live.classList.contains("show") && !live.classList.contains("can-close")) {
            setUpgradeTitle("仍在处理，可关闭此层");
            paintMask(live, true);
          }
        }, 8000);
      }

      function hideUpgrade() {
        if (upgradeEscapeTimer) {
          clearTimeout(upgradeEscapeTimer);
          upgradeEscapeTimer = 0;
        }
        const el = maskEl();
        if (el) {
          el.classList.remove("show");
          el.classList.remove("can-close");
          el.style.display = "none";
        }
        setUpgradeTitle("正在升级，请勿关闭");
      }

      function failUpgrade(keys, message) {
        const el = pinUpgradeMask();
        clearShellPending();
        if (upgradeEscapeTimer) {
          clearTimeout(upgradeEscapeTimer);
          upgradeEscapeTimer = 0;
        }
        setUpgradeTitle("升级未完成");
        renderUpgradeSteps(keys, "done", "bad");
        const upgradeLog = maskPart("upgrade-log");
        if (upgradeLog) {
          upgradeLog.hidden = false;
          upgradeLog.textContent = message;
        }
        paintMask(el, true);
      }

      function finishUpgrade(keys, message) {
        const el = pinUpgradeMask();
        clearShellPending();
        if (upgradeEscapeTimer) {
          clearTimeout(upgradeEscapeTimer);
          upgradeEscapeTimer = 0;
        }
        setUpgradeTitle("升级完成");
        renderUpgradeSteps(keys, "done", "ok");
        const upgradeLog = maskPart("upgrade-log");
        if (upgradeLog && message) {
          upgradeLog.hidden = false;
          upgradeLog.textContent = message;
        }
        paintMask(el, true);
      }

      function readPendingUpgrade() {
        try {
          const raw = sessionStorage.getItem(UPGRADE_PENDING_KEY);
          if (!raw) return null;
          const data = JSON.parse(raw);
          return data && data.version ? data : null;
        } catch {
          return null;
        }
      }

      function consumePendingUpgrade() {
        const data = readPendingUpgrade();
        sessionStorage.removeItem(UPGRADE_PENDING_KEY);
        return data;
      }

      async function sleep(ms) {
        return new Promise(function (resolve) { setTimeout(resolve, ms); });
      }

      async function probeHealth() {
        const ac = new AbortController();
        const timer = setTimeout(function () { ac.abort(); }, 8000);
        try {
          const res = await fetch("/api/health", { credentials: "same-origin", cache: "no-store", signal: ac.signal });
          return res.status === 200;
        } catch {
          return false;
        } finally {
          clearTimeout(timer);
        }
      }

      async function probePage() {
        const ac = new AbortController();
        const timer = setTimeout(function () { ac.abort(); }, 8000);
        try {
          const res = await fetch("/releases?probe=" + Date.now(), {
            credentials: "same-origin",
            cache: "no-store",
            headers: { Accept: "text/html" },
            signal: ac.signal
          });
          if (res.status !== 200) {
            return false;
          }
          const text = await res.text();
          return text.indexOf("releases.js") !== -1 || text.indexOf("xm-releases-boot") !== -1 || text.indexOf("upgrade-mask") !== -1;
        } catch {
          return false;
        } finally {
          clearTimeout(timer);
        }
      }

      async function waitUntilSiteReady(needRestart) {
        if (!needRestart) {
          return probeHealth();
        }
        let okStreak = 0;
        for (let i = 0; i < 40; i += 1) {
          const healthy = await probeHealth();
          const pageOk = healthy ? await probePage() : false;
          if (healthy && pageOk) {
            okStreak += 1;
            if (okStreak >= 2) {
              return true;
            }
          } else {
            okStreak = 0;
          }
          await sleep(700);
        }
        return false;
      }

      async function finishUpgradeInPlace(version) {
        clearShellPending();
        renderUpgradeSteps(["reload", "done"], "done", "ok");
        setUpgradeTitle("升级完成");
        try {
          await refresh({ skipLoginRedirect: true });
        } catch (err) {
          flash((err && err.message) || "刷新失败", true);
        }
        flash("发布成功 · " + (version || ""));
        hideUpgrade();
        consumePendingUpgrade();
      }

      function isTransientPassError(err) {
        const status = err && err.status;
        return !status || status === 408 || status === 502 || status === 503 || status >= 500;
      }

      function isIgnorableConfirmConflict(err, ticket, sawPublishing) {
        if (!err || err.status === 401) {
          return false;
        }
        if (ticket && (ticket.status === "publishing" || ticket.status === "success")) {
          return true;
        }
        if (!ticket) {
          return Boolean(sawPublishing || err.status === 409);
        }
        return false;
      }

      async function loadTicket(id) {
        const one = await api("/api/releases/item/" + encodeURIComponent(id), { skipLoginRedirect: true });
        return (one && one.item) || null;
      }

      async function runPass(id, needRestart, version) {
        if (window.__xmUpgradePass) {
          flash("有发布正在进行，请等当前这一单完成。", true);
          return "busy";
        }
        const keys = stepKeys(needRestart);
        window.__xmUpgradePass = { id: id, started: Date.now() };
        showUpgrade(keys, "agree");
        let confirmErr = null;
        let confirmBody = null;
        let sawPublishing = false;
        api("/api/releases/" + id + "/confirm", {
          method: "POST",
          body: "{}"
        }).then(function (body) {
          confirmBody = body;
        }).catch(function (err) {
          confirmErr = err;
        });
        renderUpgradeSteps(keys, "sync");
        const deadline = Date.now() + 120000;
        let lastHealth = "尚未返回 200";
        let ticket = null;
        try {
        while (Date.now() < deadline) {
          pinUpgradeMask();
          if (confirmErr && confirmErr.status === 401) {
            failUpgrade(keys, "401 未登录");
            flash("未登录", true);
            return "need-login";
          }
          try {
            ticket = await loadTicket(id);
          } catch (err) {
            lastHealth = err.message || "读取单据中断（可能正在重启）";
          }
          if (ticket && ticket.status === "failed") {
            failUpgrade(keys, ticket.log || "发版失败");
            flash(ticket.log || "发版失败", true);
            await refreshAfterFailedPass(id);
            return "failed";
          }
          if (ticket && ticket.status === "publishing") {
            sawPublishing = true;
            renderUpgradeSteps(keys, needRestart ? "restart" : "sync");
          }
          if (confirmErr && !isTransientPassError(confirmErr) && !isIgnorableConfirmConflict(confirmErr, ticket, sawPublishing)) {
            const msg = (confirmErr.status || "") + " " + (confirmErr.message || "通过失败");
            failUpgrade(keys, msg);
            flash(msg, true);
            await refreshAfterFailedPass(ticket && ticket.status === "failed" ? id : "");
            return "failed";
          }
          if (ticket && ticket.status === "success") {
            renderUpgradeSteps(keys, "health");
            try {
              if (await probeHealth()) {
                renderUpgradeSteps(keys, "reload");
                sessionStorage.setItem(UPGRADE_PENDING_KEY, JSON.stringify({
                  version: version || ticket.version,
                  id: id
                }));
                await waitUntilSiteReady(needRestart);
                await finishUpgradeInPlace(version || ticket.version);
                return "landed";
              }
              lastHealth = "健康检查尚未 200";
            } catch (err) {
              lastHealth = err.message || "健康检查请求中断（可能正在重启）";
            }
          }
          await sleep(1500);
        }
        hideUpgrade();
        if (ticket?.status === "publishing" || (!ticket && (sawPublishing || confirmBody?.item?.status === "publishing"))) {
          backgroundReleaseId = id;
          await refresh({ skipLoginRedirect: true });
          flash("发布仍在后台进行，完成后会在这里显示结果。");
          return "pending";
        }
        await refresh({ skipLoginRedirect: true });
        flash(ticket?.status === "success"
          ? "发布已落地，站点健康检查超时：" + lastHealth
          : "暂时无法确认发布结果：" + lastHealth + "。请查看运行日志。", true);
        return "failed";
        } finally {
          window.__xmUpgradePass = null;
        }
      }

      function tickClock() {
        const stamp = formatChinaTime(new Date());
        document.querySelectorAll("#clock, .oc-clock").forEach(function (el) {
          el.textContent = stamp;
          el.title = "北京时间";
        });
      }

      function activeTabName() {
        const sub = document.querySelector(".rg-subnav");
        const inner = sub ? sub.querySelector(".xm-ui-tab.is-active, .oc-tab.active") : null;
        if (inner) {
          return inner.getAttribute("data-tab") || "queue";
        }
        const card = document.querySelector(".rg-stat.is-active, .rg-cards .oc-tab.active");
        return (card && card.getAttribute("data-tab")) || "queue";
      }

      function countsFromBoard(payload) {
        if (payload && typeof payload.queued === "number") {
          return payload;
        }
        const items = (payload && payload.items) || [];
        const summary = { queued: 0, approved: 0, publishing: 0, failed: 0, success: 0, logs: 0, rolledBack: 0 };
        items.forEach(function (item) {
          if (item.status === "queued") summary.queued += 1;
          else if (item.status === "approved") summary.approved += 1;
          else if (item.status === "publishing") summary.publishing += 1;
          else if (item.status === "failed") summary.failed += 1;
          else if (item.status === "success") {
            summary.success += 1;
            if (item.rolledBack) summary.rolledBack += 1;
          }
          if (item.log) summary.logs += 1;
        });
        return summary;
      }

      function renderStats(summary, ready) {
        const caps = document.getElementById("stat-caps");
        const counts = countsFromBoard(summary);
        const queued = Number(counts && counts.queued) || 0;
        const approved = Number(counts && counts.approved) || 0;
        const publishing = Number(counts && counts.publishing) || 0;
        const failed = Number(counts && counts.failed) || 0;
        const success = Number(counts && counts.success) || 0;
        const runVer = ready && ready.version ? String(ready.version) : "";
        if (caps) {
          caps.innerHTML =
            '<span class="cap wait"><b>' + queued + "</b>待主脑</span>" +
            '<span class="cap ok"><b>' + approved + "</b>已同意</span>" +
            '<span class="cap busy"><b>' + publishing + "</b>发布中</span>" +
            '<span class="cap fail"><b>' + failed + "</b>失败</span>" +
            '<span class="cap done"><b>' + success + "</b>近已上线</span>" +
            (runVer ? '<span class="cap done"><b>' + esc(runVer) + "</b>运行版本</span>" : "");
        }
        setText("tab-queue-count", String(queued));
        setText("tab-queue-sub", queued + " 待审批");
        setText("tab-history-count", String(success));
        setText("tab-history-sub", success + " 个正式版");
        setText("tab-logs-sub", "发版流水");
        setText("tab-failed-count", String(failed));
        setText("tab-failed-sub", failed + " 个失败版");
      }

      function successReleases(items) {
        return (items || []).filter(function (item) { return item.status === "success"; });
      }

      function renderHistoryStats(summary) {
        const el = document.getElementById("history-stats");
        if (!el) {
          return;
        }
        const counts = countsFromBoard(summary);
        const success = Number(counts && counts.success) || 0;
        const rolled = Number(counts && counts.rolledBack) || 0;
        el.innerHTML = "已上线发布 <b>" + success + "</b> 个版本" +
          (rolled ? "（其中 " + rolled + " 个已回滚）" : "");
      }

      function renderLock(lock, ready) {
        const el = document.getElementById("lock-view");
        if (!el) {
          return;
        }
        if (!lock.locked) {
          el.className = "lock-box idle";
          el.textContent = "";
          el.setAttribute("hidden", "");
        } else {
          const cur = lock.current || {};
          el.className = "lock-box";
          el.removeAttribute("hidden");
          el.innerHTML =
            "<div>正在发布 " + esc(cur.version || "—") + "</div>" +
            "<div>开始时间：" + esc(fmt(cur.startedAt)) + "</div>";
        }
        if (ready && ready.version) {
          setText("app-version", "mengkai " + ready.version + (ready.release_mode ? " · " + ready.release_mode : ""));
        } else {
          setText("app-version", "环境未返回版本号");
        }
      }

      function renderCurrentVersions(versions) {
        const el = document.getElementById("current-versions");
        if (!el) {
          return;
        }
        const current = (versions && versions.current) || [];
        const next = versions && versions.next ? versions.next : null;
        const nextCap = next
          ? '<span class="cap wait"><b>' + esc(next.version) + "</b>闸门下一号</span>"
          : "";
        el.innerHTML = nextCap + current.map(function (row) {
          return '<span class="cap done"><b>' + esc(row.version) + "</b>" + esc(row.module) +
            (row.rolledBack ? " · 已回滚" : "") + "</span>";
        }).join("");
      }

      function paginate(list, key) {
        const total = list.length;
        const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE) || 1);
        if (listPages[key] > pageCount) {
          listPages[key] = pageCount;
        }
        if (listPages[key] < 1) {
          listPages[key] = 1;
        }
        const page = listPages[key];
        const start = (page - 1) * PAGE_SIZE;
        return {
          slice: list.slice(start, start + PAGE_SIZE),
          page,
          pageCount,
          total,
          from: total ? start + 1 : 0,
          to: Math.min(start + PAGE_SIZE, total)
        };
      }

      function renderPager(key, info) {
        if (!info.total) {
          return "";
        }
        if (info.total <= PAGE_SIZE) {
          return '<div class="oc-pager"><span>共 ' + info.total + " 条</span></div>";
        }
        function pageBtn(label, page, off) {
          return xmBtn({ label: label, variant: "secondary", size: "small", disabled: off }, 'data-page="' + page + '"');
        }
        return (
          '<div class="oc-pager" data-pager="' + key + '">' +
          pageBtn("首页", 1, info.page <= 1) +
          pageBtn("上一页", info.page - 1, info.page <= 1) +
          "<span>第 " + info.page + " / " + info.pageCount + " 页 · 第 " + info.from + "–" + info.to + " 条 · 共 " + info.total + " 条</span>" +
          pageBtn("下一页", info.page + 1, info.page >= info.pageCount) +
          pageBtn("末页", info.pageCount, info.page >= info.pageCount) +
          "</div>"
        );
      }

      function renderQueue(items, locked, versions) {
        const el = document.getElementById("queue-view");
        if (!el) {
          return;
        }
        if (!items.length) {
          const ui = xmUi();
          el.innerHTML = ui ? ui.EmptyState({ title: "没有等待通过的单据" }) : '<div class="empty">没有等待通过的单据</div>';
          return;
        }
        const paged = paginate(items, "queue");
        const ui = xmUi();
        const rows = paged.slice.map(function (item, index) {
          const seq = item.queueIndex || (paged.from + index);
          const isHead = Number(seq) === 1;
          let confirmBtn;
          if (locked) {
            confirmBtn = xmBtn({ label: "有发布正在进行，请等待", disabled: true, size: "small" });
          } else if (!isHead) {
            confirmBtn = xmBtn({ label: "须先通过第 1 位", disabled: true, size: "small" });
          } else {
            confirmBtn = xmBtn({ label: "通过", size: "small" }, 'data-act="pass"');
          }
          const change =
            "<div class=\"sc-sum\">" + esc(item.summary) + demoBadge(item) + "</div>" +
            "<div class=\"sc-meta\">来自对话 · " + esc(item.source || item.applicant || "—") + "</div>" +
            fileList(item) +
            (item.gitRef ? "<div class=\"sc-meta\">git ref · " + esc(item.gitRef) + "</div>" : "") +
            "<div class=\"sc-meta\">验收 · " + esc(item.acceptance || "—") + "</div>" +
            "<div class=\"sc-meta\">排队序号 · " + seq + "</div>";
          return {
            seq: "第 " + seq + " 位",
            module: item.module,
            change: change,
            ver: '<div class="sc-ver">' + esc(item.version) + "</div><div class=\"sc-meta\">" + (item.restart ? "含后端" : "仅页面") + "</div>",
            status: { label: isHead ? "待上线·发布包已就绪" : "待上线·排队中", tone: isHead ? "warning" : "neutral" },
            acts: confirmBtn + xmBtn({ label: "驳回", variant: "secondary", size: "small" }, 'data-act="reject"'),
            id: item.id,
            restart: item.restart ? "1" : "0",
            version: item.version
          };
        });
        el.innerHTML = (ui
          ? ui.DataTable({
              columns: [
                { label: "位次", key: "seq" },
                { label: "模块", key: "module" },
                { label: "改动", key: "change", render: function (value) { return value; } },
                { label: "版本", key: "ver", render: function (value) { return value; } },
                { label: "状态", key: "status", type: "status" },
                { label: "操作", key: "acts", render: function (value) { return value; } }
              ],
              rows: rows
            })
          : "") + renderPager("queue", paged);
        el.querySelectorAll("tbody tr").forEach(function (tr, i) {
          const row = rows[i];
          if (!row) {
            return;
          }
          tr.setAttribute("data-id", row.id);
          tr.setAttribute("data-module", row.module || "");
          tr.setAttribute("data-restart", row.restart);
          tr.setAttribute("data-version", row.version || "");
          tr.classList.add("ticket");
        });
      }

      function newestFirst(a, b) {
        return String(b.publishFinishedAt || b.reviewedAt || b.submittedAt || "").localeCompare(
          String(a.publishFinishedAt || a.reviewedAt || a.submittedAt || "")
        );
      }

      function pageInfoFromBoard(result, key) {
        if (result && result.total != null) {
          const total = Number(result.total) || 0;
          const pageCount = Math.max(1, Number(result.pageCount) || 1);
          const page = Math.min(Math.max(1, Number(result.page) || listPages[key] || 1), pageCount);
          listPages[key] = page;
          const start = (page - 1) * PAGE_SIZE;
          const slice = result.items || [];
          return {
            slice: slice,
            page,
            pageCount,
            total,
            from: total ? start + 1 : 0,
            to: Math.min(start + slice.length, total)
          };
        }
        const raw = (result && result.items) || [];
        const list = key === "history"
          ? raw.filter(function (item) { return item.status === "success"; }).sort(newestFirst)
          : key === "failed"
            ? raw.filter(function (item) { return item.status === "failed"; }).sort(newestFirst)
            : raw.filter(function (item) { return item.log; }).sort(newestFirst);
        return paginate(list, key);
      }

      function ticketDialogName(item) {
        return String((item && (item.module || item.source || item.applicant)) || "").trim() || "来源对话";
      }
      function rememberTickets(items) {
        (items || []).forEach(function (item) {
          if (item && item.id) {
            ticketIndex[item.id] = item;
          }
        });
      }
      function readFilters() {
        return {
          ver: String((document.getElementById("flt-ver") || {}).value || "").trim(),
          status: String((document.getElementById("flt-status") || {}).value || ""),
          who: String((document.getElementById("flt-who") || {}).value || ""),
          from: String((document.getElementById("flt-from") || {}).value || ""),
          to: String((document.getElementById("flt-to") || {}).value || "")
        };
      }
      function paintDatePh() {
        const box = document.getElementById("flt-dates");
        if (!box) {
          return;
        }
        const flt = readFilters();
        box.classList.toggle("has-value", Boolean(flt.from || flt.to));
      }
      function matchFilters(item, flt) {
        if (flt.ver && String(item.version || "").indexOf(flt.ver) < 0) {
          return false;
        }
        if (flt.status === "success" && (item.status !== "success" || item.rolledBack)) {
          return false;
        }
        if (flt.status === "failed" && item.status !== "failed") {
          return false;
        }
        if (flt.status === "rolled" && !item.rolledBack) {
          return false;
        }
        if (flt.who) {
          const who = ticketDialogName(item);
          if (who !== flt.who && item.applicant !== flt.who && item.source !== flt.who) {
            return false;
          }
        }
        const t = String(item.publishFinishedAt || item.reviewedAt || item.submittedAt || "");
        const day = t.slice(0, 10);
        if (flt.from && day && day < flt.from) {
          return false;
        }
        if (flt.to && day && day > flt.to) {
          return false;
        }
        return true;
      }
      function fillWhoFilter(items) {
        const sel = document.getElementById("flt-who");
        if (!sel) {
          return;
        }
        const cur = sel.value;
        const names = [];
        (items || []).forEach(function (item) {
          const name = item.applicant || item.source || ticketDialogName(item);
          if (name && names.indexOf(name) < 0) {
            names.push(name);
          }
        });
        names.sort();
        sel.innerHTML = '<option value="">全部</option>' + names.map(function (name) {
          return '<option value="' + esc(name) + '">' + esc(name) + "</option>";
        }).join("");
        if (cur && names.indexOf(cur) >= 0) {
          sel.value = cur;
        }
      }
      function fmtDay(ts) {
        const full = fmt(ts);
        return full.length >= 16 ? full.slice(0, 16) : full;
      }
      function durationText(item) {
        const start = Date.parse(item.publishStartedAt || item.reviewedAt || item.submittedAt || "");
        const end = Date.parse(item.publishFinishedAt || "");
        if (!start || !end || end < start) {
          return "—";
        }
        const sec = Math.round((end - start) / 1000);
        if (sec < 60) {
          return sec + "秒";
        }
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return s ? m + "分" + s + "秒" : m + "分";
      }
      function kindBadge(item) {
        if (item.status === "failed") {
          return '<span class="badge fail">失败</span>';
        }
        if (item.rolledBack) {
          return '<span class="badge">已回滚</span>';
        }
        return '<span class="badge ok">正式版</span>';
      }
      function statusCell(item) {
        const ui = xmUi();
        const st = statusTone(item);
        return ui ? ui.StatusBadge(st) : esc(st.label);
      }
      function statusTone(item) {
        if (item.rolledBack) {
          return { label: "已回滚", tone: "purple" };
        }
        if (item.status === "failed") {
          return { label: "发布失败", tone: "danger" };
        }
        if (item.status === "success") {
          return { label: "已上线", tone: "success" };
        }
        return { label: item.status || "—", tone: "neutral" };
      }
      function rowActions(item, locked, mode) {
        const bits = ['<button type="button" class="xm-ui-text-action" data-act="detail">详情</button>'];
        if (mode === "failed" || item.status === "failed") {
          bits.push('<button type="button" class="xm-ui-text-action" data-act="showlog">日志</button>');
          const returned = item.returned || /已发回给「/.test(item.log || "");
          if (returned) {
            const ui = xmUi();
            bits.push(ui ? ui.StatusBadge({ label: "已发回", tone: "neutral", dot: false }) : '<span class="badge">已发回</span>');
          } else {
            bits.push('<button type="button" class="xm-ui-text-action" data-act="return">发回</button>');
          }
        } else {
          bits.push('<button type="button" class="xm-ui-text-action" data-act="compare">对比</button>');
          if (item.snapshotDir) {
            bits.push(locked
              ? '<button type="button" class="xm-ui-text-action" disabled>回滚</button>'
              : '<button type="button" class="xm-ui-text-action" data-act="rollback">回滚</button>');
          }
        }
        return bits.join("");
      }
      function recordTable(items, locked, key, mode) {
        const flt = readFilters();
        const filtered = (items || []).filter(function (item) { return matchFilters(item, flt); });
        rememberTickets(filtered);
        fillWhoFilter(allTickets.length ? allTickets : filtered);
        const ui = xmUi();
        if (!filtered.length) {
          return ui
            ? ui.EmptyState({ title: items && items.length ? "没有符合筛选的记录" : "暂无记录" })
            : '<div class="empty">' + (items && items.length ? "没有符合筛选的记录" : "暂无记录") + "</div>";
        }
        const paged = paginate(filtered, key);
        const rows = paged.slice.map(function (item, index) {
          const note = item.module ? (item.module + "：" + (item.summary || "—")) : (item.summary || "—");
          return {
            seq: paged.from + index,
            ver: '<span class="sc-ver">' + esc(item.version) + "</span>" + demoBadge(item) + kindBadge(item),
            note: note,
            who: item.applicant || item.source || ticketDialogName(item),
            at: fmtDay(item.publishFinishedAt || item.reviewedAt || item.submittedAt),
            status: statusTone(item),
            dur: durationText(item),
            acts: rowActions(item, locked, mode),
            id: item.id
          };
        });
        const table = ui
          ? ui.DataTable({
              columns: [
                { label: "序号", key: "seq" },
                { label: "版本号", key: "ver", render: function (value) { return value; } },
                { label: "版本说明", key: "note" },
                { label: "提交人", key: "who" },
                { label: "发布时间", key: "at" },
                { label: "发布状态", key: "status", type: "status" },
                { label: "耗时", key: "dur" },
                { label: "操作", key: "acts", render: function (value) { return value; } }
              ],
              rows: rows
            })
          : "";
        const wrap = document.createElement("div");
        wrap.innerHTML = table;
        wrap.querySelectorAll("tbody tr").forEach(function (tr, i) {
          if (rows[i]) {
            tr.setAttribute("data-id", rows[i].id);
          }
        });
        return wrap.innerHTML + renderPager(key, paged);
      }
      function showDetail(item, focusLog) {
        const box = document.getElementById("rg-detail");
        const body = document.getElementById("rg-detail-body");
        const title = document.getElementById("rg-detail-title");
        if (!box || !body || !item) {
          return;
        }
        if (title) {
          title.textContent = item.version || "版本详情";
        }
        const rows = [
          ["版本", item.version || "—"],
          ["模块", item.module || "—"],
          ["提交人", item.applicant || item.source || ticketDialogName(item)],
          ["状态", item.status || "—"],
          ["说明", item.summary || "—"],
          ["验收", item.acceptance || "—"],
          ["文件", (item.files || []).join("\n") || "—"],
          ["提交时间", fmt(item.submittedAt)],
          ["发布时间", fmt(item.publishFinishedAt || item.reviewedAt)],
          ["流水", item.log || "—"]
        ];
        body.innerHTML = rows.map(function (row) {
          return "<dt>" + esc(row[0]) + "</dt><dd" + (row[0] === "流水" ? ' id="rg-detail-log"' : "") + ">" + esc(row[1]) + "</dd>";
        }).join("");
        box.hidden = false;
        box.classList.add("show");
        if (focusLog) {
          const log = document.getElementById("rg-detail-log");
          if (log && log.scrollIntoView) {
            log.scrollIntoView({ block: "start" });
          }
        }
      }
      function hideDetail() {
        const box = document.getElementById("rg-detail");
        if (box) {
          box.hidden = true;
          box.classList.remove("show");
        }
      }
      function syncFilters(tab) {
        const name = tab || activeTabName();
        const filters = document.getElementById("rg-filters");
        if (filters) {
          filters.hidden = name === "logs" || name === "compare";
        }
        const bar = document.querySelector(".xm-ui-filter-toolbar");
        if (bar) {
          bar.hidden = false;
        }
        const sub = document.querySelector(".rg-subnav");
        if (sub) {
          sub.hidden = false;
        }
      }
      function cmpOption(item) {
        return '<option value="' + esc(item.id) + '">' + esc(item.version) + " · " + esc(item.module || "") + "</option>";
      }
      function fillCompareSelects(items, preferId) {
        const a = document.getElementById("cmp-a");
        const b = document.getElementById("cmp-b");
        if (!a || !b) {
          return;
        }
        const success = (items || []).filter(function (item) { return item.status === "success"; }).sort(newestFirst);
        const html = '<option value="">请选择版本</option>' + success.map(cmpOption).join("");
        const keepA = preferId || a.value;
        const keepB = b.value;
        a.innerHTML = html;
        b.innerHTML = html;
        if (keepA) {
          a.value = keepA;
        } else if (success.length) {
          a.value = success[0].id;
        }
        if (keepB && keepB !== a.value) {
          b.value = keepB;
        } else if (success.length > 1 && (!keepB || keepB === a.value)) {
          const other = success.find(function (item) { return item.id !== a.value; });
          if (other) {
            b.value = other.id;
          }
        }
      }
      function renderCompare(items) {
        const el = document.getElementById("compare-view");
        if (!el) {
          return;
        }
        fillCompareSelects(items, compareLeft);
        const a = ticketIndex[(document.getElementById("cmp-a") || {}).value];
        const b = ticketIndex[(document.getElementById("cmp-b") || {}).value];
        function card(item, label) {
          const ui = xmUi();
          if (!item) {
            return ui
              ? ui.ContentCard({ title: label, content: ui.EmptyState({ title: "请选择版本" }) })
              : "<article><h3>" + label + "</h3><div class=\"empty\">请选择版本</div></article>";
          }
          const body =
            "<dl>" +
            "<dt>模块</dt><dd>" + esc(item.module || "—") + "</dd>" +
            "<dt>提交人</dt><dd>" + esc(item.applicant || item.source || ticketDialogName(item)) + "</dd>" +
            "<dt>说明</dt><dd>" + esc(item.summary || "—") + "</dd>" +
            "<dt>文件</dt><dd>" + esc((item.files || []).join("、") || "—") + "</dd>" +
            "<dt>时间</dt><dd>" + esc(fmtDay(item.publishFinishedAt || item.reviewedAt)) + "</dd>" +
            "<dt>状态</dt><dd>" + statusCell(item) + "</dd>" +
            "</dl>";
          return ui
            ? ui.ContentCard({ title: label + " · " + item.version, content: body })
            : "<article><h3>" + label + " · " + esc(item.version) + "</h3>" + body + "</article>";
        }
        el.innerHTML = card(a, "版本 A") + card(b, "版本 B");
      }
      function renderRollbackList(items, locked) {
        const el = document.getElementById("rollback-view");
        if (!el) {
          return;
        }
        const rows = (items || []).filter(function (item) {
          return item.status === "success" && item.snapshotDir;
        }).sort(newestFirst);
        if (!rows.length) {
          const ui = xmUi();
          el.innerHTML = ui
            ? ui.EmptyState({ title: "没有可回滚的版本（需要升级前快照）" })
            : '<div class="empty">没有可回滚的版本（需要升级前快照）</div>';
          return;
        }
        el.innerHTML = recordTable(rows, locked, "rollback", "history");
      }

      function renderHistory(result, locked) {
        const el = document.getElementById("history-view");
        if (!el) {
          return;
        }
        const raw = (result && result.items) || [];
        const rows = raw.filter(function (item) {
          return item.status === "success" || item.status === "failed";
        }).sort(newestFirst);
        rememberTickets(rows);
        if (!rows.length) {
          const ui = xmUi();
          el.innerHTML = ui ? ui.EmptyState({ title: "还没有发布记录" }) : '<div class="empty">还没有发布记录</div>';
          return;
        }
        el.innerHTML = recordTable(rows, locked, "history", "history");
      }

      function renderFailed(result) {
        const el = document.getElementById("failed-view");
        if (!el) {
          return;
        }
        const raw = (result && result.items) || [];
        const rows = raw.filter(function (item) {
          return item.status === "failed";
        }).sort(newestFirst);
        rememberTickets(rows);
        if (!rows.length) {
          const ui = xmUi();
          el.innerHTML = ui ? ui.EmptyState({ title: "还没有失败的版本" }) : '<div class="empty">还没有失败的版本</div>';
          return;
        }
        el.innerHTML = recordTable(rows, lastLock.locked, "failed", "failed");
      }

      function renderLogs(result) {
        const el = document.getElementById("logs-view");
        if (!el) {
          return;
        }
        const paged = pageInfoFromBoard(result, "logs");
        if (!paged.total) {
          const ui = xmUi();
          el.innerHTML = ui ? ui.EmptyState({ title: "暂无发版流水" }) : '<div class="empty">暂无发版流水</div>';
          return;
        }
        const ui = xmUi();
        el.innerHTML = (ui
          ? ui.DataTable({
              columns: [
                { label: "时间", key: "at" },
                { label: "版本", key: "ver" },
                { label: "状态", key: "status", type: "status" },
                { label: "模块", key: "module" },
                { label: "流水", key: "log" }
              ],
              rows: paged.slice.map(function (item) {
                return {
                  at: fmt(item.publishFinishedAt || item.reviewedAt || item.submittedAt),
                  ver: item.version,
                  status: statusTone(item),
                  module: item.module,
                  log: item.log || "—"
                };
              })
            })
          : "") + renderPager("logs", paged);
      }

      async function loadAllTickets(apiOpts) {
        const listed = await api("/api/releases", apiOpts);
        allTickets = listed.items || [];
        rememberTickets(allTickets);
        fillWhoFilter(allTickets);
        return listed;
      }

      async function fetchBoardList(path, apiOpts) {
        try {
          const result = await api(path, apiOpts);
          if (result && Array.isArray(result.items)) {
            rememberTickets(result.items);
            return result;
          }
        } catch (err) {
          if (!err || err.status !== 404) {
            throw err;
          }
        }
        return loadAllTickets(apiOpts);
      }

      async function refreshHistory(apiOpts, locked) {
        const el = document.getElementById("history-view");
        if (el) {
          el.innerHTML = '<div class="empty">正在读取本页版本记录…</div>';
        }
        const listed = await loadAllTickets(apiOpts);
        renderHistory(listed, locked);
      }

      async function refreshLogs(apiOpts) {
        const el = document.getElementById("logs-view");
        if (el) {
          el.innerHTML = '<div class="empty">正在读取本页运行日志…</div>';
        }
        const result = await fetchBoardList("/api/releases/logs?page=" + listPages.logs + "&limit=" + PAGE_SIZE, apiOpts);
        renderLogs(result);
      }

      async function refreshFailed(apiOpts) {
        const el = document.getElementById("failed-view");
        if (el) {
          el.innerHTML = '<div class="empty">正在读取本页失败版本…</div>';
        }
        const listed = await loadAllTickets(apiOpts);
        renderFailed(listed);
      }

      async function refresh(opts) {
        const apiOpts = opts && opts.skipLoginRedirect ? { skipLoginRedirect: true } : {};
        const tab = (opts && opts.tab) || activeTabName();
        clearShellPending();
        function settledValue(result, fallback) {
          return result && result.status === "fulfilled" ? result.value : fallback;
        }
        const settled = await Promise.allSettled([
          api("/api/releases/queue", apiOpts),
          api("/api/releases/lock", apiOpts),
          api("/api/releases/readyz", apiOpts),
          api("/api/auth/me", apiOpts),
          api("/api/releases/summary", apiOpts),
          api("/api/releases/versions", apiOpts)
        ]);
        const failed = settled.filter(function (result) { return result.status === "rejected"; });
        if (settled[0].status === "rejected") {
          throw settled[0].reason;
        }
        const queue = settledValue(settled[0], { items: [] });
        const lock = settledValue(settled[1], { locked: false });
        const ready = settledValue(settled[2], {});
        const me = settledValue(settled[3], {});
        let summary = settledValue(settled[4], {});
        const versions = settledValue(settled[5], { current: [] });
        if (settled[4].status === "rejected" || typeof summary.queued !== "number") {
          try {
            summary = { items: (await loadAllTickets(apiOpts)).items || [] };
          } catch (_err) {
            summary = summary || {};
          }
        }
        lastLock = lock;
        setText("who", me.displayName || me.username || "罗成");
        renderLock(lock, ready);
        renderStats(summary, ready);
        renderHistoryStats(summary);
        renderCurrentVersions(versions);
        const dropIds = (opts && opts.dropIds) || [];
        const queued = (queue.items || []).filter(function (item) {
          return dropIds.indexOf(item.id) < 0;
        });
        knownQueueIds = queued.map(function (item) { return item.id; });
        rememberTickets(queued);
        renderQueue(queued, lock.locked, versions);
        syncFilters(tab);
        if (failed.length) {
          flash((failed[0].reason && failed[0].reason.message) || "部分刷新失败", true);
        }
        try {
          if (tab === "history") {
            await refreshHistory(apiOpts, lock.locked);
          } else if (tab === "logs") {
            await refreshLogs(apiOpts);
          } else if (tab === "failed") {
            await refreshFailed(apiOpts);
          } else if (tab === "compare" || tab === "rollback") {
            const listed = await loadAllTickets(apiOpts);
            if (tab === "compare") {
              renderCompare(listed.items || []);
            } else {
              renderRollbackList(listed.items || [], lock.locked);
            }
          }
        } catch (err) {
          flash(err.message, true);
        }
        return lock;
      }

      async function refreshAfterFailedPass(failedId) {
        try {
          for (let i = 0; i < 10; i += 1) {
            await refresh({
              skipLoginRedirect: true,
              dropIds: failedId ? [failedId] : []
            });
            if (!failedId || knownQueueIds.indexOf(failedId) < 0) {
              break;
            }
            await sleep(250);
          }
          hideUpgrade();
          const head = document.querySelector("#queue-view [data-id]");
          const headLabel = head
            ? ((head.getAttribute("data-module") || "") + " " + (head.getAttribute("data-version") || "")).trim()
            : "";
          flash(
            headLabel
              ? "发版失败，该单已离开待上线。现在第 1 位是 " + headLabel + "。请点通过或驳回，后面的单不会自动发。"
              : "发版失败，该单已离开待上线。待上线已空。",
            true
          );
        } catch (err) {
          hideUpgrade();
          flash((err && err.message) || "刷新队列失败", true);
        }
      }

      async function watchIncoming() {
        const live = maskEl();
        if (live && live.classList.contains("show") && !live.classList.contains("can-close")) {
          return;
        }
        try {
          if (backgroundReleaseId) {
            const release = await loadTicket(backgroundReleaseId);
            if (release?.id === backgroundReleaseId && (release.status === "success" || release.status === "failed")) {
              backgroundReleaseId = "";
              await refresh({ skipLoginRedirect: true });
              if (release.status === "success") flash("发布成功 · " + release.version);
              else flash(release.log || "发版失败 · " + release.version, true);
              return;
            }
          }
          const queue = await api("/api/releases/queue");
          const items = queue.items || [];
          const ids = items.map(function (item) { return item.id; });
          if (!knownQueueIds) {
            knownQueueIds = ids;
            return;
          }
          const fresh = items.filter(function (item) {
            return knownQueueIds.indexOf(item.id) < 0;
          });
          if (!fresh.length) {
            return;
          }
          await refresh();
          flash("有新的待上线：" + fresh.map(function (item) {
            return item.module + " " + item.version;
          }).join("、") + "。不会自动通过。");
        } catch (err) {
          if (err.status === 401) {
            goLogin();
          }
        }
      }

      function showBoardTab(name) {
        const cardName = (name === "compare" || name === "rollback") ? "history" : name;
        document.querySelectorAll(".rg-stat").forEach(function (node) {
          node.classList.toggle("is-active", node.getAttribute("data-tab") === cardName);
        });
        document.querySelectorAll(".rg-cards .oc-tab").forEach(function (node) {
          node.classList.toggle("active", node.getAttribute("data-tab") === cardName);
        });
        document.querySelectorAll(".xm-ui-tab, .rg-subnav .oc-tab").forEach(function (node) {
          node.classList.toggle("is-active", node.getAttribute("data-tab") === name);
          node.classList.toggle("active", node.getAttribute("data-tab") === name);
        });
        document.querySelectorAll(".pane").forEach(function (pane) {
          pane.classList.toggle("on", pane.id === "pane-" + name);
        });
        syncFilters(name);
        if (tabTitles[name]) {
          document.title = tabTitles[name];
        }
        const scroller = document.querySelector(".xm-content");
        if (scroller) {
          scroller.scrollTop = 0;
        }
        if (name === "history" || name === "logs" || name === "failed" || name === "compare" || name === "rollback") {
          refresh({ tab: name }).catch(function (err) {
            flash(err.message, true);
          });
        }
      }
      document.querySelectorAll(".rg-stat, .xm-ui-tab, .oc-tab").forEach(function (tab) {
        tab.addEventListener("click", function () {
          const name = tab.getAttribute("data-tab");
          if (!name) {
            return;
          }
          showBoardTab(name);
          if (typeof tab.blur === "function") {
            tab.blur();
          }
        });
      });

      tickClock();
      window.__xmPageTimers = window.__xmPageTimers || [];
      window.__xmPageTimers.push(setInterval(tickClock, 1000));

      if (!window.__xmReleasesClicks) {
      window.__xmReleasesClicks = true;
      document.body.addEventListener("click", async function (event) {
        const pagerBtn = event.target.closest(".oc-pager [data-page]");
        if (pagerBtn && !pagerBtn.disabled) {
          const box = pagerBtn.closest(".oc-pager");
          const key = box && box.getAttribute("data-pager");
          const page = Number(pagerBtn.getAttribute("data-page"));
          if (key && page >= 1) {
            listPages[key] = page;
            try {
              await refresh();
            } catch (err) {
              flash(err.message, true);
            }
            const scroller = document.querySelector(".xm-content") || window;
            if (scroller === window) {
              window.scrollTo(0, 0);
            } else {
              scroller.scrollTop = 0;
            }
          }
          return;
        }
        const btn = event.target.closest("button[data-act]");
        if (!btn) return;
        const card = btn.closest("[data-id]");
        const id = card && card.getAttribute("data-id");
        if (!id) return;
        const act = btn.getAttribute("data-act");
        if (act === "detail" || act === "showlog" || act === "compare") {
          const item = ticketIndex[id];
          if (act === "compare") {
            compareLeft = id;
            showBoardTab("compare");
            return;
          }
          if (!item) {
            flash("找不到该版本", true);
            return;
          }
          showDetail(item, act === "showlog");
          return;
        }
        if (act === "pass") {
          if (window.__xmUpgradePass) {
            flash("有发布正在进行，请等当前这一单完成。", true);
            return;
          }
          btn.disabled = true;
          showUpgrade(stepKeys(card.getAttribute("data-restart") === "1"), "agree");
        } else {
          btn.disabled = true;
        }
        try {
          if (act === "reject") {
            const reason = window.prompt("请填写驳回原因（必填）");
            if (!reason || !reason.trim()) {
              flash("驳回已取消：必须填写原因。", true);
              btn.disabled = false;
              return;
            }
            await api("/api/releases/" + id + "/reject", {
              method: "POST",
              body: JSON.stringify({ reason: reason.trim() })
            });
            flash("已驳回，该单不可发布。");
          } else if (act === "pass") {
            const needRestart = card.getAttribute("data-restart") === "1";
            const version = card.getAttribute("data-version") || "";
            const passResult = await runPass(id, needRestart, version);
            if (["reloading", "landed", "busy", "pending"].includes(passResult)) return;
            if (passResult === "failed" || passResult === "need-login") {
              btn.disabled = false;
              return;
            }
          } else if (act === "return") {
            const data = await api("/api/releases/" + id + "/return", {
              method: "POST",
              body: "{}"
            });
            const dialog = (data && data.dialog) || "来源对话";
            flash(data && data.already
              ? "已经发回给「" + dialog + "」对话框，请等对方改完后重新交单。"
              : "已发回给「" + dialog + "」对话框，请改完后重新交单，不要在本页再点通过。");
          } else if (act === "rollback") {
            if (!window.confirm("确认按升级前快照回滚该版本的文件？不会自动发下一单。")) {
              btn.disabled = false;
              return;
            }
            await api("/api/releases/" + id + "/rollback", {
              method: "POST",
              body: "{}"
            });
            flash("已回滚到升级前快照。下一条不会自动发布。");
          }
          await refresh();
        } catch (err) {
          if (act !== "pass") {
            failUpgrade(stepKeys(true), (err.status || "") + " " + (err.message || "操作失败"));
          }
          flash((err.status || "") + " " + err.message, true);
          btn.disabled = false;
        }
      });
      }

      const refreshBtn = document.getElementById("refresh-btn");
      if (refreshBtn) refreshBtn.addEventListener("click", async function () {
        try {
          await refresh();
          flash("已刷新队列。");
        } catch (err) {
          flash(err.message, true);
        }
      });
      function runFilters() {
        listPages.history = 1;
        listPages.failed = 1;
        listPages.logs = 1;
        listPages.rollback = 1;
        refresh().catch(function (err) { flash(err.message, true); });
      }
      const fltGo = document.getElementById("flt-go");
      if (fltGo) {
        fltGo.addEventListener("click", runFilters);
      }
      ["flt-ver", "flt-status", "flt-who", "flt-from", "flt-to"].forEach(function (id) {
        const el = document.getElementById(id);
        if (!el) {
          return;
        }
        el.addEventListener("keydown", function (event) {
          if (event.key === "Enter") {
            runFilters();
          }
        });
      });
      ["flt-from", "flt-to"].forEach(function (id) {
        const el = document.getElementById(id);
        if (!el) {
          return;
        }
        el.addEventListener("change", paintDatePh);
        el.addEventListener("input", paintDatePh);
      });
      paintDatePh();
      const cmpGo = document.getElementById("cmp-go");
      if (cmpGo) {
        cmpGo.addEventListener("click", function () {
          compareLeft = (document.getElementById("cmp-a") || {}).value || compareLeft;
          renderCompare(allTickets);
        });
      }
      const detailClose = document.getElementById("rg-detail-close");
      if (detailClose) {
        detailClose.addEventListener("click", hideDetail);
      }
      const detailBox = document.getElementById("rg-detail");
      if (detailBox) {
        detailBox.addEventListener("click", function (event) {
          if (event.target === detailBox) {
            hideDetail();
          }
        });
      }

      (async function bootReleases() {
        pinUpgradeMask();
        clearShellPending();
        const pending = consumePendingUpgrade();
        try {
          await refresh();
          if (pending) {
            finishUpgrade(["reload", "done"], "发布成功 · " + pending.version);
            flash("发布成功 · " + pending.version);
          } else if (maskEl() && maskEl().classList.contains("show")) {
            hideUpgrade();
          }
        } catch (err) {
          if (pending) {
            finishUpgrade(["reload", "done"], "发布已提交 · " + pending.version + "。页面刷新失败：" + (err.message || ""));
          } else {
            hideUpgrade();
          }
          flash(err.message, true);
        }
      })();
      window.__xmPageTimers = window.__xmPageTimers || [];
      window.__xmPageTimers.push(setInterval(function () { watchIncoming(); }, WATCH_MS));
      window.__xmPageTimers.push(setInterval(function () {
        const live = maskEl();
        if (live && live.classList.contains("show")) {
          pinUpgradeMask();
        }
      }, 400));
      document.addEventListener("click", function (event) {
        const live = maskEl();
        if (!live || !live.classList.contains("show")) {
          return;
        }
        if (event.target.closest && event.target.closest("#upgrade-dismiss")) {
          event.preventDefault();
          event.stopPropagation();
          hideUpgrade();
          refresh({ skipLoginRedirect: true }).catch(function (err) {
            flash((err && err.message) || "刷新队列失败", true);
          });
          return;
        }
        if (event.target === live && live.classList.contains("can-close")) {
          hideUpgrade();
          refresh({ skipLoginRedirect: true }).catch(function (err) {
            flash((err && err.message) || "刷新队列失败", true);
          });
        }
      });
    
      } finally {
        window.setInterval = realSetInterval;
        window.setTimeout = realSetTimeout;
        restoreBodyEvents();
        restoreDocEvents();
      }
      return function unmount() {
        window.__xmReleasesClicks = false;
        window.__xmUpgradePass = null;
        timers.forEach(function (item) {
          if (item.kind === "interval") {
            clearInterval(item.id);
          } else {
            clearTimeout(item.id);
          }
        });
        listeners.forEach(function (item) {
          item.target.removeEventListener(item.type, item.fn, item.opts);
        });
        if (mask && mask.parentNode) {
          mask.remove();
        }
        root.innerHTML = "";
      };
    }
  };

  function autoMountReleases() {
    const root = document.getElementById("xm-content") || document.querySelector(".xm-content");
    const mod = window.XmModules && window.XmModules["/releases"];
    if (!root || !mod || typeof mod.mount !== "function") {
      return false;
    }
    if (root.getAttribute("data-xm-rel-mounted") === "1") {
      return true;
    }
    root.setAttribute("data-xm-rel-mounted", "1");
    mod.mount(root);
    return true;
  }
  (function bootMount() {
    let tries = 0;
    function tick() {
      if (autoMountReleases()) {
        return;
      }
      tries += 1;
      if (tries < 40) {
        setTimeout(tick, 50);
      }
    }
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", tick);
    }
    tick();
  })();
})();
