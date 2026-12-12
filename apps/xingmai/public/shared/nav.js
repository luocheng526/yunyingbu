/* xm-fast-shell 0.1.113 0.1.772-bound 0.1.772-meeting 0.1.772-scroll 0.1.772-navhot 0.1.772-tabs 0.1.772-menulite 0.1.772-tab2 0.1.772-orgscroll 0.1.772-notice 0.1.773-tabkeep 0.1.774-tabcap 0.1.775-dutylive 0.1.776-homehit 0.1.777-parentgo 0.1.778-nochild 0.1.779-watermark 0.1.780-marklite 0.1.781-markwho 0.1.782-lightskin 0.1.783-navbold 0.1.784-homeloop 0.1.785-mever 0.1.787-acadleaf v0.4.18 — 个人中心脚本不进浏览器缓存 */
(function () {
  const ASSET_VER = "20261124-permission-catalog-2";
  const installedApp = Boolean(window.XmDesktop || navigator.standalone ||
    window.matchMedia("(display-mode: standalone)").matches);
  if (installedApp) {
    document.documentElement.classList.add("xm-installed-app");
    const style = document.createElement("style");
    style.textContent = ".xm-installed-app :is(#xm-refresh,#me-hard-reload){display:none!important}";
    document.head.appendChild(style);
  }
  const chartMotion = document.createElement("script");
  chartMotion.src = "/shared/chart-motion.js?v=20261207-workspace-performance";
  chartMotion.async = true;
  chartMotion.fetchPriority = "low";
  document.head.appendChild(chartMotion);
  // Called by confirmed save handlers only; reads, pending jobs and errors do
  // not trigger this feedback. Keep it outside module DOM that may be repainted.
  (function installSaveFeedback() {
    let node = null, timer = 0;
    window.XmSaveFeedback = { saved: function () {
      if (!document.body) return;
      if (!node || !node.isConnected) {
        node = document.createElement("div");
        node.id = "xm-save-feedback";
        node.setAttribute("role", "status");
        node.setAttribute("aria-live", "polite");
        node.style.cssText = "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483647;pointer-events:none;padding:18px 30px;border-radius:12px;background:var(--xm-card,#fff);color:var(--xm-ink,#1f2937);border:1px solid var(--xm-line,#dce5ef);box-shadow:0 12px 40px rgba(15,23,42,.18);font-size:16px;font-weight:600;max-width:calc(100vw - 40px);box-sizing:border-box;text-align:center";
        document.body.appendChild(node);
      }
      clearTimeout(timer);
      node.textContent = "✓ 数据已保存";
      node.hidden = false;
      timer = setTimeout(function () { node.hidden = true; }, 2500);
    } };
  })();
  function featureAllowed(feature, right) {
    const acl = (window.__xmBootUser || {}).siteAcl;
    if (!acl || !acl.configured) return true;
    const mod = acl.modules && acl.modules[feature.split(".")[0]];
    return Boolean(mod && mod[right || "enter"] && mod.features && mod.features[feature] && mod.features[feature][right || "enter"]);
  }
  window.XmAccess = { can: featureAllowed };
  function bindFeatureAccess(root, route) {
    if (root.__xmAccessObserver) root.__xmAccessObserver.disconnect();
    const prefix = route.split("/")[1];
    const maps = {
      people: [".org-tab[data-pane]", "data-pane", {stores:"people.stores",members:"people.members",rights:"people.rights",acl:"people.acl",logs:"people.logs",notices:"people.notices"}],
      home: ["button[data-view]", "data-view", {company:"home.company",overview:"home.workbench",week:"home.week",live2:"home.realtime"}],
      hr: ['.hr-tab[data-tab]', 'data-tab', Object.fromEntries(((window.__xmBootUser || {}).siteAcl?.catalog?.find(m => m.id === "hr")?.features || []).filter(f => f.tab).map(f => [f.tab, f.id]))],
      work: ['[data-action="tab"]', "data-id", Object.fromEntries(((window.__xmBootUser || {}).siteAcl?.catalog?.find(m => m.id === "work")?.features || []).filter(f => f.tab).map(f => [f.tab, f.id]))],
      feedback: ["[data-xm-ui-tab]", "data-xm-ui-tab", {all:"feedback.open",review:"feedback.open",doing:"feedback.doing",accept:"feedback.doing",closed:"feedback.closed",mine:"feedback.open",rejected:"feedback.reject"}],
      notices: ["[data-tab]", "data-tab", {all:"notices.all",hr:"notices.hr",promotion:"notices.promotion",board:"notices.board",values:"notices.values",daily:"notices.daily"}],
      stores: ["[data-page]", "data-page", {reviews:"shopkeep.reviews",violations:"shopkeep.violations",shipping:"shopkeep.shipping",inventory:"shopkeep.stock"}]
    };
    const entry = maps[prefix];
    function constrain(node, feature, tab) {
      if (!feature) return;
      node.dataset.xmFeature = feature;
      const visible = featureAllowed(feature, "see");
      node.style.setProperty("display", visible ? "" : "none", visible ? "" : "important");
      node.setAttribute("aria-hidden", visible ? "false" : "true");
      if (tab) {
        node.disabled = !featureAllowed(feature, "enter");
        node.setAttribute("aria-disabled", node.disabled ? "true" : "false");
        if (node.disabled) node.title = "组织中心未授予进入权限";
      }
    }
    function apply() {
      if (!(window.__xmBootUser || {}).siteAcl?.configured) return;
      if (entry) {
        const tabs = Array.from(root.querySelectorAll(entry[0]));
        tabs.forEach(node => constrain(node, entry[2][node.getAttribute(entry[1])], true));
        const active = tabs.find(node => node.classList.contains("is-active") || node.classList.contains("active") || node.getAttribute("aria-selected") === "true");
        if (active && active.disabled) {
          const first = tabs.find(node => !node.disabled && entry[2][node.getAttribute(entry[1])]);
          if (first) first.click();
        }
      }
      if (prefix === "people") {
        root.querySelectorAll(".org-pane[data-pane]").forEach(node => {
          const feature = "people." + node.dataset.pane;
          if (!featureAllowed(feature, "enter")) node.style.setProperty("display", "none", "important");
          node.dataset.xmFeature = feature;
          if (!featureAllowed(feature, "edit")) node.querySelectorAll('button,input[type="file"]').forEach(button => {
            if (/保存|新增|导入|删除|设置密码|清空|取消指定/.test(button.textContent || button.title || "") || button.type === "file") {
              button.disabled = true; button.title = "组织中心未授予修改权限"; button.style.opacity = "0.45";
            }
          });
        });
      }
      if (prefix === 'meeting') {
        const sections={ranks:'rank',intros:'people',levels:'levels',goals:'goals',stars:'stars'}, kpis={hours:'hours',rank:'rank',profit:'profit',new:'people',star:'stars'};
        root.querySelectorAll('[data-list],[data-kpi],[data-delta],[data-paste],button[id^="meet-"]').forEach(node=>{
          const section=node.dataset.list||node.dataset.paste||node.id?.match(/^meet-(?:add|del|pick|batch|apply)-([a-z]+)/)?.[1];
          const feature=sections[section]||kpis[node.dataset.kpi||node.dataset.delta];
          if(feature&&!featureAllowed('meeting.'+feature,'edit')){node.disabled=true;node.title='组织中心未授予修改权限';}
        });
      }
      if (prefix === 'hr') {
        const edits={'[data-org-move]':'hr.org','[data-staff-field],[data-staff-status],[data-staff-pick],[data-staff-open],[data-staff-file]':'hr.staff','[data-recruit],[data-onboard]':'hr.recruit'};
        Object.entries(edits).forEach(([selector,feature])=>root.querySelectorAll(selector).forEach(node=>{if(!featureAllowed(feature,'edit')){node.disabled=true;node.title='组织中心未授予修改权限';}}));
      }
      const controls = {
        home: {'[data-over-open="team"]':"home.workbench",'[data-over-open="chief"]':"home.lead",'[data-over-open="board"]':"home.board",'[data-refresh-teams]':"home.team"},
        agents: {'#agents-connect':"agent.connect",'#agents-sessions':"agent.history",'#agents-ask-card':"agent.chat",'#agents-form':"agent.chat"},
        bound: {'[data-page="link"]':"bound.link",'[data-panel="cards"]':"bound.cards",'[data-act="export-selected"],[data-act="archive-export"]':"bound.export"}
      };
      Object.entries(controls[prefix] || {}).forEach(([selector,feature]) => root.querySelectorAll(selector).forEach(node => constrain(node,feature,node.tagName === "BUTTON")));
    }
    if (!root.__xmAccessEvents) {
      root.__xmAccessEvents = true;
      ["click", "dblclick", "submit"].forEach(type => root.addEventListener(type, event => {
        if (type === "submit" && /search|filter/.test(event.target.id || "")) return;
        const node = event.target.closest("[data-xm-feature]");
        if (node && !featureAllowed(node.dataset.xmFeature, type === "click" ? "enter" : "edit")) { event.preventDefault(); event.stopImmediatePropagation(); }
      }, true));
    }
    apply();
    root.__xmAccessObserver = new MutationObserver(apply);
    root.__xmAccessObserver.observe(root, {childList:true,subtree:true});
  }
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  if (origFetch) {
    window.fetch = function (input, init) {
      const pending = origFetch(input, init);
      const url = typeof input === "string" ? input : input && input.url ? String(input.url) : "";
      if (url.indexOf("/api/home/summary") === -1) {
        return pending;
      }
      return pending.then(function (res) {
        return res.clone().json().then(function (data) {
          const node = document.querySelector("[data-hm-js]");
          const have = node ? String(node.getAttribute("data-hm-js") || "") : "";
          if (!data || !data.stamp || !have || String(data.stamp) === have) {
            return res;
          }
          data.stamp = have;
          return new Response(JSON.stringify(data), {
            status: 200,
            headers: { "Content-Type": "application/json" }
          });
        }).catch(function () {
          return res;
        });
      });
    };
  }
  const TAB_TITLE = "星脉甄选运营中心";
  const MODULES = {
    "/home": "home",
    "/bound": "bound",
    "/bound/overview": "bound",
    "/bound/market": "bound",
    "/data": "data",
    "/data/overview": "data",
    "/data/shops": "data",
    "/data/goods": "data",
    "/data/paid": "data",
    "/shen": "shen",
    "/shen/new-products": "operations-center",
    "/shen/new-stores": "operations-center",
    "/shen/top100-products": "operations-center",
    "/shen/product": "shen",
    "/shen/selection": "shen",
    "/shen/growth": "shen",
    "/shen/paid": "shen",
    "/shen/recharge-rules": "shen",
    "/shen/recharge-rules/index.html": "shen",
    "/shen/training": "shen",
    "/shen/tasks": "shen",
    "/shen/jingcang": "shen",
    "/han": "han",
    "/han/new-products": "operations-center",
    "/han/new-stores": "operations-center",
    "/han/top100-products": "operations-center",
    "/han/selection": "han",
    "/han/goods": "han",
    "/han/paid": "han",
    "/han/recharge-rules": "han",
    "/han/paid-center": "han",
    "/han/training": "han",
    "/people": "people",
    "/hr": "hr",
    "/stores": "stores",
    "/academy": "academy",
    "/academy/courses": "academy",
    "/academy/exams": "academy",
    "/academy/handbook": "academy",
    "/agents": "agents",
    "/work": "work",
    "/meeting": "meeting",
    "/feedback": "feedback",
    "/releases": "releases",
    "/me": "me",
    "/notices": "notices"
  };
  const BOUND_CHILDREN = [
    { href: "/bound/overview", label: "经营数据" },
    { href: "/bound/market", label: "边界市场分析" }
  ];
  const DATA_CHILDREN = [
    { href: "/data/overview", label: "渠道总览" },
    { href: "/data/shops", label: "渠道详情" },
    { href: "/data/goods", label: "商品总览" }
  ];
  const SHEN_CHILDREN = [
    { href: "/shen/new-products", label: "新品管理" },
    { href: "/shen/new-stores", label: "新店管理" },
    { href: "/shen/top100-products", label: "TOP150商品" }
  ];
  const HAN_CHILDREN = [
    { href: "/han/new-products", label: "新品管理" },
    { href: "/han/new-stores", label: "新店管理" },
    { href: "/han/top100-products", label: "TOP150商品" }
  ];
  const STAFF_NAV = { "/releases": 1, "/people": 1, "/hr": 1 };
  const STAFF_NAV_NAMES = { "罗成": 1, "韩梦凯": 1, "沈子晗": 1, luocheng: 1 };
  const ACADEMY_PAGES = [
    { href: "/academy/courses", label: "培训课程" },
    { href: "/academy/exams", label: "培训考试" },
    { href: "/academy/handbook", label: "运营手册" }
  ];
  const items = [
    { href: "/home", label: "首页" },
    { href: "/bound", label: "边界数据中心", children: BOUND_CHILDREN },
    { href: "/data", label: "星脉数据中心", children: DATA_CHILDREN },
    { href: "/shen", label: "沈子晗运营中心", children: SHEN_CHILDREN },
    { href: "/han", label: "韩梦凯运营中心", children: HAN_CHILDREN },
    { href: "/stores", label: "店铺维护中心" },
    { href: "/academy", label: "甄选商学院" },
    { href: "/agents", label: "甄选智能体" },
    { href: "/work", label: "工作中心" },
    { href: "/meeting", label: "月度大会" },
    { href: "/feedback", label: "需求与反馈" },
    { href: "/releases", label: "版本发布中心" },
    { href: "/people", label: "组织中心" },
    { href: "/hr", label: "智能人事" },
    { href: "/me", label: "个人中心" }
  ];
  const labels = items.concat(BOUND_CHILDREN, DATA_CHILDREN, SHEN_CHILDREN, HAN_CHILDREN, ACADEMY_PAGES, [
    { href: "/notices", label: "公告中心" }
  ]);

  const path = (window.location.pathname.replace(/\/+$/, "") || "/").toLowerCase();
  if (path === "/login" || path === "/login.html") {
    return;
  }
  if (document.body && document.body.classList.contains("login-page")) {
    return;
  }

  try {
    const bust = new URL(window.location.href);
    if (bust.searchParams.has("_xm")) {
      bust.searchParams.delete("_xm");
      const query = bust.searchParams.toString();
      window.history.replaceState(
        window.history.state,
        "",
        bust.pathname + (query ? "?" + query : "") + bust.hash
      );
    }
  } catch (_err) {
    /* ignore */
  }

  let current = window.location.pathname.replace(/\/+$/, "") || "/";
  const ICO_PATH = {
    "/home": '<path d="M4 11.5 12 4l8 7.5"/><path d="M6 10.8V20h4.2v-5.2h3.6V20H18v-9.2"/>',
    "/bound": '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/><path d="M12 5v2"/><path d="M19 12h-2"/>',
    "/data": '<path d="M5 19V10"/><path d="M10 19V6"/><path d="M15 19v-7"/><path d="M20 19V8"/>',
    "/shen": '<rect x="6" y="4" width="12" height="16" rx="2"/><path d="M9 9h6"/><path d="M9 13h6"/><path d="M9 17h4"/>',
    "/han": '<path d="M8 11.5 12 5l4 6.5"/><path d="M6.5 13h11l-1.2 6H7.7z"/>',
    "/people": '<circle cx="9" cy="8" r="2.2"/><path d="M4.8 18c.4-2.4 2.2-3.8 4.2-3.8s3.8 1.4 4.2 3.8"/><circle cx="16.2" cy="8.4" r="1.8"/><path d="M15 14.4c1.7.2 3 1.3 3.4 3.1"/>',
    "/hr": '<rect x="6" y="4" width="12" height="16" rx="2"/><circle cx="12" cy="10" r="2"/><path d="M8.5 16.2c.7-1.8 2-2.7 3.5-2.7s2.8.9 3.5 2.7"/>',
    "/stores": '<path d="M4 9 6 4h12l2 5"/><path d="M4 9h16v11H4z"/><path d="M9 20v-6h6v6"/>',
    "/academy": '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M8 7h8"/><path d="M8 11h6"/>',
    "/agents": '<rect x="6" y="8" width="12" height="10" rx="2"/><path d="M12 8V5"/><circle cx="9.5" cy="13" r="1"/><circle cx="14.5" cy="13" r="1"/><path d="M9 19v1h6v-1"/>',
    "/work": '<rect x="7" y="3.5" width="10" height="17" rx="2"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/>',
    "/meeting": '<rect x="5" y="7" width="14" height="13" rx="2"/><path d="M5 11h14"/><path d="M9 5v4"/><path d="M15 5v4"/>',
    "/feedback": '<path d="M5 6h14v9H8l-3 3V6z"/><path d="M8 10h8"/><path d="M8 13h5"/>',
    "/releases": '<path d="M12 4v10"/><path d="M8.5 7.5 12 4l3.5 3.5"/><rect x="6" y="14" width="12" height="6" rx="1"/>',
    "/me": '<circle cx="12" cy="8" r="2.6"/><path d="M6.2 18.5c.6-2.8 2.8-4.3 5.8-4.3s5.2 1.5 5.8 4.3"/>',
    "/notices": '<path d="M5 9v6"/><path d="M8 7v10"/><path d="M8 7l11-3v16L8 17"/>',
    logout: '<path d="M10 7V5.8A1.8 1.8 0 0 1 11.8 4h6.4A1.8 1.8 0 0 1 20 5.8v12.4a1.8 1.8 0 0 1-1.8 1.8h-6.4A1.8 1.8 0 0 1 10 18.2V17"/><path d="M4 12h10"/><path d="M11.2 8.8 14.4 12l-3.2 3.2"/>'
  };

  const ROUTE_ALIAS = {
    "/shen/selection": "/shen/product",
    "/shen/growth": "/shen/product"
  };

  function normalize(href) {
    const raw = String(href || "/");
    const q = raw.indexOf("?");
    const pathOnly = (q >= 0 ? raw.slice(0, q) : raw).replace(/\/index\.html$/i, "").replace(/\/+$/, "") || "/";
    return ROUTE_ALIAS[pathOnly] || pathOnly;
  }

  function canSeeStaffNav(user) {
    if (!user) {
      return false;
    }
    if (typeof user === "string") {
      const name = user.trim();
      return !!(STAFF_NAV_NAMES[name] || STAFF_NAV_NAMES[name.toLowerCase()]);
    }
    const names = [user.username, user.displayName, user.name];
    for (let i = 0; i < names.length; i += 1) {
      const name = String(names[i] || "").trim();
      if (name && (STAFF_NAV_NAMES[name] || STAFF_NAV_NAMES[name.toLowerCase()])) {
        return true;
      }
    }
    return false;
  }

  function currentStaffUser() {
    return window.__xmBootUser || null;
  }

  function textLooksHr(value) {
    const text = String(value || "").trim();
    if (!text || text.indexOf("人员管理") >= 0) {
      return false;
    }
    const lower = text.toLowerCase();
    if (lower === "hrtech" || lower === "hr") {
      return true;
    }
    if (text === "人事" || text.indexOf("人事部") >= 0 || text.indexOf("人事部门") >= 0 || text.indexOf("人事和技术") >= 0) {
      return true;
    }
    return /人事(专员|主管|经理|总监)$/.test(text);
  }

  function textLooksTech(value) {
    const text = String(value || "").trim();
    if (!text) {
      return false;
    }
    const lower = text.toLowerCase();
    return lower === "backend" || text === "技术" || text.indexOf("技术部") >= 0;
  }

  function personLooksHr(person) {
    if (!person) {
      return false;
    }
    const board = String(person.board || "").trim().toLowerCase();
    if (board === "hrtech") {
      return !(textLooksTech(person.department) || textLooksTech(person.center) || textLooksTech(person.role));
    }
    return (
      textLooksHr(person.department) ||
      textLooksHr(person.center) ||
      textLooksHr(person.role) ||
      textLooksHr(person.board)
    );
  }

  function isHrDesk(user) {
    const who = user || currentStaffUser();
    if (who && who.siteAcl && who.siteAcl.configured) return false;
    if (!who || canSeeStaffNav(who)) {
      return false;
    }
    if (String(who.desk || "") === "hr") {
      return true;
    }
    return personLooksHr(who);
  }

  function deskHome(user) {
    const who = user || currentStaffUser();
    if (who && who.siteAcl && who.siteAcl.configured) {
      const paths = who.siteAcl.paths || {};
      const preferred = who.desk === "hr" ? "/hr" : "/home";
      return paths[preferred] && paths[preferred].enter ? preferred : Object.keys(paths).find(function (key) { return key !== "/me" && paths[key].enter; }) || "/me";
    }
    return isHrDesk(user) ? "/hr" : "/home";
  }

  function allowSiteRoute(href, capability, user) {
    const who = user || currentStaffUser();
    const acl = who && who.siteAcl;
    if (!acl || !acl.configured) return true;
    const key = normalize(href);
    if (key === "/me") return true;
    const hit = Object.keys(acl.paths || {}).filter(function (path) { return key === path || key.indexOf(path + "/") === 0; })
      .sort(function (a, b) { return b.length - a.length; })[0];
    return Boolean(hit && acl.paths[hit][capability || "enter"]);
  }

  function allowDeskRoute(href) {
    if (!allowSiteRoute(href, "enter")) return false;
    if (!isHrDesk()) {
      return true;
    }
    const key = normalize(href);
    return key === "/hr" || key === "/me";
  }

  function footVisible(user) {
    if (user && user.siteAcl && user.siteAcl.configured) return FOOT.filter(function (item) { return allowSiteRoute(item.href, "see", user); });
    if (isHrDesk(user)) {
      return FOOT.filter(function (item) {
        return item.href === "/me";
      });
    }
    const show = canSeeStaffNav(user);
    return FOOT.filter(function (item) {
      return show || !STAFF_NAV[item.href];
    });
  }

  function itemAttrs(item) {
    const attrs = item.attrs || {};
    const keys = Object.keys(attrs);
    let out = "";
    for (let i = 0; i < keys.length; i += 1) {
      out += " " + keys[i] + '="' + String(attrs[keys[i]]).replace(/"/g, "") + '"';
    }
    return out;
  }

  function isActive(href) {
    const key = normalize(href);
    if (key === "/people") {
      return current === "/people" || current === "/notices";
    }
    if (key === "/academy") {
      return current === "/academy" || current.indexOf("/academy/") === 0;
    }
    return current === key;
  }

  function labelOf(href) {
    const key = normalize(href);
    const hit = labels.find(function (item) {
      return normalize(item.href) === key;
    });
    return (hit || items[0]).label;
  }

  function groupOpen(prefix, href) {
    const key = normalize(href);
    const p = normalize(prefix);
    const item = items.find(function (row) {
      return normalize(row.href) === p;
    });
    if (item && item.children) {
      const hit = item.children.some(function (child) {
        const dest = normalize(child.href);
        return dest === key || key.indexOf(dest + "/") === 0;
      });
      if (hit) {
        return true;
      }
    }
    return key === p || key.indexOf(p + "/") === 0;
  }

  const footStart = items.findIndex(function (item) {
    return item.href === "/releases";
  });
  const MAIN = items.slice(0, footStart >= 0 ? footStart : 8);
  const FOOT = items.slice(footStart >= 0 ? footStart : 8);

  function ico(name) {
    const path = ICO_PATH[name] || ICO_PATH["/data"];
    return (
      '<i class="xm-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      path +
      "</svg></i>"
    );
  }

  function itemHtml(item, extraClass) {
    if (!allowSiteRoute(item.href, "see")) return "";
    const cls =
      "xm-menu-item" +
      (extraClass ? " " + extraClass : "") +
      (isActive(item.href) ? " is-active" : "");
    const cur = isActive(item.href) ? ' aria-current="page"' : "";
    const badge =
      item.href === "/releases" ? '<b class="xm-queue-badge" data-xm-queue-badge hidden>0</b>' : "";
    return (
      '<a class="' +
      cls +
      '" href="' +
      item.href +
      '"' +
      cur +
      itemAttrs(item) +
      ">" +
      ico(item.href) +
      "<span>" +
      item.label +
      "</span>" +
      badge +
      "</a>"
    );
  }

  function groupHtml(item) {
    const open = groupOpen(item.href, current);
    const kids = (item.children || [])
      .map(function (child) {
        return itemHtml(child, "xm-menu-child");
      })
      .join("");
    return (
      '<div class="xm-menu-group' +
      (open ? " is-open is-current" : "") +
      '" data-xm-group="' +
      item.href +
      '">' +
      '<button type="button" class="xm-menu-item xm-menu-parent' +
      (open ? " is-active" : "") +
      '" aria-expanded="' +
      (open ? "true" : "false") +
      '">' +
      ico(item.href) +
      "<span>" +
      item.label +
      "</span>" +
      '<i class="xm-caret" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 10 4 4 4-4"/></svg></i>' +
      "</button>" +
      '<div class="xm-submenu">' +
      kids +
      "</div></div>"
    );
  }

  function orgFlagsFromUser(user) {
    if (canSeeStaffNav(user)) {
      return { shen: true, han: true, known: true };
    }
    if (!user) {
      return { shen: false, han: false, known: false };
    }
    const bag = [user.center, user.department, user.lineManager, user.director, user.managerName]
      .map(function (value) {
        return String(value || "");
      })
      .join(" ");
    const shen = bag.indexOf("沈子晗") >= 0;
    const han = bag.indexOf("韩梦凯") >= 0;
    return { shen: shen, han: han, known: shen || han };
  }

  function actorName(user) {
    if (!user) {
      return "";
    }
    if (typeof user === "string") {
      return user.trim();
    }
    return String(user.displayName || user.name || user.username || "").trim();
  }

  const WATERMARK_CELLS = 80;
  let loginMark = "";

  function accountLabel(user) {
    if (!user || typeof user !== "object") {
      return "";
    }
    return String(user.displayName || user.username || "").trim();
  }

  function lockLoginMark(user) {
    if (loginMark) {
      return loginMark;
    }
    const boot = accountLabel(currentStaffUser()) || accountLabel(bootUser()) || accountLabel(user);
    if (boot) {
      loginMark = boot;
      return loginMark;
    }
    const shown = document.getElementById("xm-username");
    const text = shown ? String(shown.textContent || "").trim() : "";
    if (text && text !== "用户") {
      loginMark = text;
    }
    return loginMark;
  }

  function watermarkText(user) {
    const name = lockLoginMark(user);
    return name ? "甄选：" + name : "";
  }

  function clearWatermark() {
    const layers = document.querySelectorAll(".xm-watermark");
    Array.prototype.forEach.call(layers, function (layer) {
      layer.remove();
    });
  }

  function paintWatermark(user) {
    const label = watermarkText(user);
    if (!label || !document.body) {
      return;
    }
    const nameEl = document.getElementById("xm-username");
    if (nameEl && loginMark && nameEl.textContent !== loginMark) {
      nameEl.textContent = loginMark;
    }
    const layers = document.querySelectorAll(".xm-watermark");
    let layer = layers.length ? layers[0] : null;
    for (let i = 1; i < layers.length; i += 1) {
      layers[i].remove();
    }
    if (
      layer &&
      layer.getAttribute("data-xm-watermark") === label &&
      layer.querySelectorAll(".xm-watermark-sheet span").length >= WATERMARK_CELLS
    ) {
      if (layer.parentNode !== document.body || layer !== document.body.lastElementChild) {
        document.body.appendChild(layer);
      }
      return;
    }
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "xm-watermark";
      layer.setAttribute("aria-hidden", "true");
    }
    layer.setAttribute("data-xm-watermark", label);
    const sheet = document.createElement("div");
    sheet.className = "xm-watermark-sheet";
    for (let i = 0; i < WATERMARK_CELLS; i += 1) {
      const cell = document.createElement("span");
      cell.textContent = label;
      sheet.appendChild(cell);
    }
    layer.replaceChildren(sheet);
    document.body.appendChild(layer);
  }

  function shopKey(name) {
    return String(name || "")
      .replace(/\s+/g, "")
      .replace(/旗舰店$/g, "旗舰")
      .replace(/店$/g, "")
      .toLowerCase();
  }

  function shopNameOf(row) {
    if (typeof row === "string") {
      return row;
    }
    if (!row || typeof row !== "object") {
      return "";
    }
    return String(row.store || row.storeName || row.shopName || row.shop || row["店铺名称"] || row["店铺"] || row.name || "").trim();
  }

  function queryValue(url, key) {
    const raw = String(url || "");
    const qIdx = raw.indexOf("?");
    const q = qIdx >= 0 ? raw.slice(qIdx + 1) : "";
    const match = q.match(new RegExp("(?:^|&)" + String(key || "") + "=([^&]*)", "i"));
    if (!match) {
      return "";
    }
    try {
      return decodeURIComponent(match[1].replace(/\+/g, " "));
    } catch (err) {
      return match[1];
    }
  }

  function isCenterUiWorkerView(url) {
    const raw = String(url || "");
    const path = raw.split("?")[0];
    if (!/\/api\/(?:han|shen)\/worker\/?$/i.test(path)) {
      return false;
    }
    return /^(overview|shop|rules|history)$/i.test(queryValue(raw, "view"));
  }

  function centerOfApiPath(url) {
    const path = String(url || "").split("?")[0];
    if (path.indexOf("/api/shen") === 0) {
      return "shen";
    }
    if (path.indexOf("/api/han") === 0) {
      return "han";
    }
    return "";
  }

  function skipCenterFilter(url, method) {
    const verb = String(method || "GET").toUpperCase();
    if (verb !== "GET") {
      return true;
    }
    const raw = String(url || "");
    const path = raw.split("?")[0];
    if (!centerOfApiPath(path)) {
      return true;
    }
    if (/\.csv$/i.test(path)) {
      return true;
    }
    if (/worker/i.test(path) && !isCenterUiWorkerView(raw)) {
      return true;
    }
    return false;
  }

  function storeMatchesCenter(store, which) {
    const manager = which === "shen" ? "沈子晗" : which === "han" ? "韩梦凯" : "";
    if (!manager || !store) {
      return false;
    }
    const bag = [store.manager, store.team, store.chief, store.lead, store.director, store.groupId]
      .map(function (value) {
        return String(value || "");
      })
      .join(" ");
    return bag.indexOf(manager) >= 0;
  }

  function centerNameSet(stores, which) {
    const names = {};
    (stores || []).forEach(function (store) {
      if (!storeMatchesCenter(store, which)) {
        return;
      }
      const key = shopKey(store.storeName || store.shopName || store.name);
      if (key) {
        names[key] = true;
      }
    });
    return names;
  }

  function dutyNameSet(user, stores, people) {
    const names = {};
    const me = actorName(user);
    if (!me) {
      return names;
    }
    function add(value) {
      const key = shopKey(value);
      if (key) {
        names[key] = true;
      }
    }
    let person = null;
    (people || []).some(function (row) {
      const name = String((row && row.name) || "").trim();
      const username = String((row && row.username) || "").trim();
      if (name === me || username === me) {
        person = row;
        return true;
      }
      return false;
    });
    if (person) {
      (person.visibleShops || []).forEach(add);
    }
    (stores || []).forEach(function (store) {
      const roles = [store.manager, store.supervisor, store.reserve, store.operator, store.assistant, store.lead, store.chief];
      if (
        roles.some(function (role) {
          return String(role || "").trim() === me;
        })
      ) {
        add(store.storeName || store.shopName || store.name);
      }
    });
    return names;
  }

  function allowCenterShop(name, which, centerSet, dutySet, full) {
    const key = shopKey(name);
    if (!key) {
      return false;
    }
    if (centerSet && Object.keys(centerSet).length && !centerSet[key]) {
      return false;
    }
    if (full) {
      return true;
    }
    if (!dutySet || !Object.keys(dutySet).length) {
      return false;
    }
    return !!dutySet[key];
  }

  function keepCenterRow(row, allow) {
    if (typeof row === "string") {
      return allow(row);
    }
    if (row && typeof row === "object" && (row.sku || row.skuId || Array.isArray(row.warehouses))) {
      return true;
    }
    const name = shopNameOf(row);
    if (!name) {
      return true;
    }
    return allow(name);
  }

  const SHOP_LIST_KEYS = [
    "enabledStores",
    "shops",
    "stores",
    "rows",
    "items",
    "shopRuns",
    "records",
    "runs",
    "runShops",
    "subaccounts",
    "recharges"
  ];

  function blankDeniedShop(data) {
    const next = Object.assign({}, data, { store: "", shop: {}, forbidden: true });
    SHOP_LIST_KEYS.forEach(function (key) {
      if (Array.isArray(next[key])) {
        next[key] = [];
      }
    });
    if (next.metrics && typeof next.metrics === "object") {
      next.metrics = Object.assign({}, next.metrics, { stores: 0, shops: 0 });
    }
    if (next.totals && typeof next.totals === "object") {
      next.totals = Object.assign({}, next.totals, { stores: 0, shops: 0 });
    }
    return next;
  }

  function recountCenterMetrics(next) {
    const list = Array.isArray(next.enabledStores)
      ? next.enabledStores
      : Array.isArray(next.shops)
        ? next.shops
        : Array.isArray(next.stores)
          ? next.stores
          : Array.isArray(next.rows)
            ? next.rows
            : null;
    if (!list) {
      return;
    }
    const patch = { stores: list.length, shops: list.length };
    if (list.length && typeof list[0] === "object") {
      const add = function (key) {
        return list.reduce(function (sum, row) {
          return sum + (Number(row && row[key]) || 0);
        }, 0);
      };
      if (next.metrics && typeof next.metrics === "object") {
        if ("spend" in next.metrics) {
          patch.spend = add("spend");
        }
        if ("paidOrders" in next.metrics) {
          patch.paidOrders = add("paidOrders");
        }
        if ("orders" in next.metrics) {
          patch.orders = add("orders");
        }
        if ("jingmaiGmv" in next.metrics) {
          patch.jingmaiGmv = add("jingmaiGmv");
        }
        if ("gmv" in next.metrics) {
          patch.gmv = add("gmv");
        }
        if ("totalOrderAmount" in next.metrics) {
          patch.totalOrderAmount = add("totalOrderAmount");
        }
        if ("balance" in next.metrics) {
          patch.balance = add("balance");
        }
      }
    }
    if (next.metrics && typeof next.metrics === "object") {
      next.metrics = Object.assign({}, next.metrics, patch);
    }
    if (next.totals && typeof next.totals === "object") {
      next.totals = Object.assign({}, next.totals, patch);
    }
  }

  function filterCenterPayload(data, allow, storeQuery) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return data;
    }
    const asked = String(storeQuery || data.store || "").trim();
    if (asked && !allow(asked)) {
      return blankDeniedShop(data);
    }
    const next = Object.assign({}, data);
    SHOP_LIST_KEYS.forEach(function (key) {
      if (Array.isArray(next[key])) {
        next[key] = next[key].filter(function (row) {
          return keepCenterRow(row, allow);
        });
      }
    });
    if (next.shop && typeof next.shop === "object" && !Array.isArray(next.shop)) {
      const name = shopNameOf(next.shop);
      if (name && !allow(name)) {
        return blankDeniedShop(next);
      }
    }
    recountCenterMetrics(next);
    return next;
  }

  function nativeJsonSoft(url) {
    const send = window.__xmNativeFetch || window.fetch;
    return send(url, { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .catch(function () {
        return null;
      });
  }

  let centerScopePack = null;
  let centerScopePending = null;

  function invalidateCenterScope() {
    centerScopePack = null;
    centerScopePending = null;
  }

  function loadCenterScope() {
    if (centerScopePack) {
      return Promise.resolve(centerScopePack);
    }
    if (centerScopePending) {
      return centerScopePending;
    }
    centerScopePending = Promise.all([
      nativeJsonSoft("/api/auth/me"),
      nativeJsonSoft("/api/people"),
      nativeJsonSoft("/api/people/org/stores")
    ]).then(function (pack) {
      const raw = pack[0];
      const user = (raw && (raw.user || raw)) || currentStaffUser();
      const people = (pack[1] && pack[1].people) || [];
      const stores = (pack[2] && (pack[2].stores || pack[2].items || pack[2].rows)) || [];
      centerScopePack = {
        user: user,
        people: people,
        stores: stores,
        full: canSeeStaffNav(user),
        shen: centerNameSet(stores, "shen"),
        han: centerNameSet(stores, "han"),
        duty: dutyNameSet(user, stores, people)
      };
      return centerScopePack;
    });
    return centerScopePending;
  }

  function allowFromPack(name, which, pack) {
    if (!pack) {
      return canSeeStaffNav(currentStaffUser());
    }
    const centerSet = which === "shen" ? pack.shen : which === "han" ? pack.han : null;
    return allowCenterShop(name, which, centerSet, pack.duty, pack.full);
  }

  function rewriteJsonResponse(res, data) {
    return new Response(JSON.stringify(data), {
      status: res.status,
      statusText: res.statusText,
      headers: { "Content-Type": "application/json" }
    });
  }

  function installCenterFetchGuard() {
    if (window.__xmCenterFetchGuard) {
      return;
    }
    window.__xmCenterFetchGuard = 1;
    const nativeFetch = window.fetch;
    if (typeof nativeFetch !== "function") {
      return;
    }
    window.__xmNativeFetch = nativeFetch;
    window.fetch = function (input, init) {
      const url = typeof input === "string" ? input : input && input.url;
      const method = (init && init.method) || (input && input.method) || "GET";
      if (skipCenterFilter(url, method)) {
        return nativeFetch.apply(this, arguments);
      }
      const which = centerOfApiPath(url);
      return nativeFetch.apply(this, arguments).then(function (res) {
        const type = String((res && res.headers && res.headers.get("content-type")) || "");
        if (!res || !res.ok || type.indexOf("json") < 0) {
          return res;
        }
        return Promise.all([res.json(), loadCenterScope()]).then(function (pair) {
          const data = pair[0];
          const pack = pair[1];
          return rewriteJsonResponse(res, filterCenterPayload(data, function (name) {
            return allowFromPack(name, which, pack);
          }, queryValue(url, "store")));
        });
      });
    };
    window.XmOrgScope = {
      load: loadCenterScope,
      shopKey: shopKey,
      shopNameOf: shopNameOf,
      queryValue: queryValue,
      skipCenterFilter: skipCenterFilter,
      allowCenterShop: allowCenterShop,
      filterCenterPayload: filterCenterPayload,
      centerNameSet: centerNameSet,
      dutyNameSet: dutyNameSet
    };
  }

  installCenterFetchGuard();

  if (document.documentElement.dataset.runtime === "mobile") {
    window.XmMobileRuntime = {
      bindFeatureAccess,
      invalidateCenterScope
    };
    return;
  }

  let orgFlags = { shen: true, han: true, known: false, resolved: false };

  function mainVisible(user, flags) {
    if (user && user.siteAcl && user.siteAcl.configured) return MAIN.filter(function (item) { return allowSiteRoute(item.href, "see", user); });
    if (isHrDesk(user)) {
      return [{ href: "/hr", label: "智能人事" }];
    }
    const next = flags || orgFlagsFromUser(user);
    return MAIN.filter(function (item) {
      if (item.href === "/shen") {
        return next.shen || !next.known;
      }
      if (item.href === "/han") {
        return next.han || !next.known;
      }
      return true;
    });
  }

  function mainHtml() {
    return mainVisible(currentStaffUser(), orgFlags).map(function (item) {
      return item.children ? groupHtml(item) : itemHtml(item);
    }).join("");
  }

  function siderHtml() {
    const home = deskHome();
    const homeTitle = isHrDesk() ? "回到智能人事" : "回到首页";
    return (
      '<div class="xm-brand"><a class="xm-logo" href="' +
      home +
      '" title="' +
      homeTitle +
      '"><img src="/login-logo.png" alt="星脉甄选" onerror="this.onerror=null;this.src=\'/shared/xingmai-logo.png\'" /></a>' +
      '<button type="button" class="xm-collapse" id="xm-collapse" aria-label="折叠侧栏">‹</button></div>' +
      '<nav class="xm-menu xm-menu-main">' +
      mainHtml() +
      "</nav>" +
      '<nav class="xm-menu xm-menu-foot">' +
      footVisible(currentStaffUser()).map(function (item) {
        return item.children ? groupHtml(item) : itemHtml(item);
      }).join("") +
      '<button type="button" class="xm-menu-item xm-logout" id="xm-logout">' +
      ico("logout") +
      "<span>退出登录</span></button>" +
      '<p class="xm-version">v0.4.30</p></nav>'
    );
  }

  let scopeKey = "";
  let organizationRevision = "";

  function scopeSignature(user) {
    const who = user || {};
    // A roster revision invalidates data caches, not the current page. Effective
    // permissions and the signed-in person's scope still trigger a full reset.
    const acl = who.siteAcl ? Object.assign({}, who.siteAcl) : null;
    if (acl) delete acl.revision;
    const shops = Array.isArray(who.visibleShops) ? who.visibleShops.join(",") : "";
    return [who.desk || "", who.board || "", who.department || "", who.center || "", who.role || "", who.lineManager || "", who.supervisor || "", who.director || "", shops, JSON.stringify(acl)].join("|");
  }

  function paintSider() {
    const sider = document.querySelector(".xm-sider");
    if (!sider) {
      return;
    }
    sider.innerHTML = siderHtml();
  }

  function contentRoot() {
    return (
      document.querySelector(".xm-workspace > .xm-pane.is-active") ||
      document.getElementById("xm-content") ||
      document.querySelector(".xm-workspace > .xm-pane") ||
      document.querySelector(".xm-content")
    );
  }

  function collectReloadUrls(includeLoadedAssets = false) {
    const urls = {};
    function add(url) {
      if (!url) {
        return;
      }
      try {
        const parsed = new URL(url, window.location.origin);
        if (parsed.origin !== window.location.origin) {
          return;
        }
        urls[parsed.href] = 1;
        parsed.search = "";
        urls[parsed.origin + parsed.pathname] = 1;
      } catch (_err) {
        /* ignore */
      }
    }
    Array.prototype.forEach.call(document.querySelectorAll("link[href], script[src]"), function (el) {
      add(el.getAttribute("href") || el.getAttribute("src") || el.href || el.src);
    });
    if (includeLoadedAssets) {
      for (const resource of performance.getEntriesByType("resource")) {
        if (/\.(?:js|css)(?:[?#]|$)/i.test(resource.name)) add(resource.name);
      }
    }
    add("/shared/nav.js");
    add("/shared/layout.css");
    add(window.location.pathname);
    add("/login");
    add("/login.html");
    add("/login.css");
    const id = MODULES[normalize(window.location.pathname)];
    if (id) {
      add("/shared/modules/" + id + ".js");
      add("/shared/modules/" + id + ".js?v=" + ASSET_VER);
    }
    return Object.keys(urls);
  }

  async function hardReload(siteRelease = "") {
    const urls = collectReloadUrls(Boolean(siteRelease));
    const signal = siteRelease ? AbortSignal.timeout(15_000) : undefined;
    if (siteRelease) {
      const page = await fetch(location.href, { cache: "reload", signal });
      if (!page.ok) throw new Error("无法加载新版页面");
      void page.body?.cancel().catch(function () {});
    }
    const jobs = urls.map(function (url) {
      const loginAsset = /\/login(?:\.html|\.css)?(?:[?#]|$)/.test(url);
      return fetch(url, {
        cache: "reload",
        credentials: loginAsset ? "omit" : "same-origin",
        signal,
        headers: { "Cache-Control": "no-cache", Pragma: "no-cache" }
      }).then(function (response) {
        // Consume the response so the cache write completes before reloading.
        if (siteRelease && response.ok) return response.arrayBuffer();
      }).catch(function () {});
    });
    await Promise.all(jobs);
    if (siteRelease) {
      if (signal.aborted) throw new Error("加载新版资源超时");
      const next = new URL(location.href);
      next.searchParams.set("_xmRelease", siteRelease);
      location.replace(next);
      return;
    }
    window.location.replace(
      window.location.pathname + "?_xm=" + Date.now() + (window.location.hash || "")
    );
  }
  window.__xmHardReload = function () { return hardReload(); };

  function labelRefreshButton(btn) {
    if (!btn) {
      return;
    }
    btn.textContent = "强制刷新";
    btn.title = "绕过缓存重新加载本页";
    btn.setAttribute("aria-label", "强制刷新");
  }

  function ensureMeHardReload() {
    if (installedApp || normalize(current) !== "/me") {
      return;
    }
    const root = contentRoot();
    if (!root || root.querySelector("#me-hard-reload")) {
      return;
    }
    const logout = root.querySelector("#logout-form") || root.querySelector(".me-btn-logout");
    const host = logout && (logout.closest(".panel") || logout.parentElement);
    if (!host) {
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "me-hard-reload";
    btn.className = "me-btn me-btn-hard";
    btn.textContent = "强制刷新";
    btn.title = "绕过缓存重新加载本页";
    btn.addEventListener("click", function (event) {
      event.preventDefault();
      hardReload();
    });
    host.appendChild(btn);
  }

  const TAB_STORE = "xm-open-tabs";
  let prefsTimer = 0;

  function bootUser() {
    return window.__xmBootUser && typeof window.__xmBootUser === "object" ? window.__xmBootUser : {};
  }

  function bootPrefs() {
    const prefs = bootUser().prefs;
    return prefs && typeof prefs === "object" ? prefs : {};
  }

  function persistPrefsSoon() {
    const payload = {
      theme: readTheme(),
      siderCollapsed: document.documentElement.classList.contains("xm-collapsed"),
      tabs: { hrefs: openTabs.slice(), active: current }
    };
    const user = bootUser();
    if (!user.prefs || typeof user.prefs !== "object") {
      user.prefs = {};
    }
    user.prefs.theme = payload.theme;
    user.prefs.siderCollapsed = payload.siderCollapsed;
    user.prefs.tabs = payload.tabs;
    window.__xmBootUser = user;
    window.clearTimeout(prefsTimer);
    prefsTimer = window.setTimeout(function () {
      fetch("/api/auth/prefs", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload)
      }).catch(function () {
        /* keep in-memory boot prefs */
      });
    }, 240);
  }
  const PARENT_HOME = {
    "/bound": "/bound/overview",
    "/data": "/data/overview",
    "/data/paid": "/home",
    "/shen": "/shen/new-products",
    "/han": "/han/new-products"
  };
  const unmounts = {};
  let openTabs = [];
  let tabsBooted = false;

  function readTabState() {
    const parsed = bootPrefs().tabs;
    if (parsed && Array.isArray(parsed.hrefs)) {
      const hrefs = parsed.hrefs.map(normalize).filter(function (href) {
        return Boolean(MODULES[href]) && !PARENT_HOME[href];
      });
      const active = leafRoute(parsed.active || "");
      return {
        hrefs: hrefs,
        active: MODULES[active] && !PARENT_HOME[active] ? active : ""
      };
    }
    return { hrefs: [], active: "" };
  }

  function readOpenTabs() {
    const hrefs = readTabState().hrefs.slice();
    const here = leafRoute(current);
    if (hrefs.indexOf(here) < 0 && MODULES[here] && !PARENT_HOME[here]) {
      hrefs.push(here);
    }
    return hrefs;
  }

  function writeOpenTabs() {
    persistPrefsSoon();
  }

  function clearOpenTabs() {
    openTabs = [];
    try {
      localStorage.removeItem(TAB_STORE);
      localStorage.removeItem("xm-theme");
      localStorage.removeItem("xm-sider-collapsed");
    } catch (_err) {
      /* ignore */
    }
    try {
      sessionStorage.removeItem(TAB_STORE);
    } catch (_err2) {
      /* ignore */
    }
  }

  function tabButtonHtml(href, active) {
    const label = labelOf(href);
    const pinned = href === deskHome();
    const closer = pinned
      ? ""
      : '<button type="button" class="xm-tab-close" aria-label="关闭 ' + label + '">×</button>';
    return (
      '<div class="xm-tab' +
      (active ? " is-active" : "") +
      (pinned ? " is-pinned" : "") +
      '" role="tab" data-href="' +
      href +
      '" tabindex="0" aria-selected="' +
      (active ? "true" : "false") +
      (pinned ? "" : ' title="双击关闭"') +
      '"><span class="xm-tab-label">' +
      label +
      "</span>" +
      closer +
      "</div>"
    );
  }

  function leafRoute(href) {
    const key = normalize(href);
    return PARENT_HOME[key] || key;
  }

  const MAX_OPEN_TABS = 10;

  function capOpenTabs() {
    const pin = deskHome();
    const keep = leafRoute(current);
    while (openTabs.length > MAX_OPEN_TABS) {
      let dropAt = -1;
      let drop = "";
      for (let i = 0; i < openTabs.length; i += 1) {
        const href = openTabs[i];
        if (href === pin || href === keep) {
          continue;
        }
        dropAt = i;
        drop = href;
        break;
      }
      if (dropAt < 0) {
        break;
      }
      openTabs.splice(dropAt, 1);
      disposePane(drop);
    }
  }

  function ensureOpenTabs() {
    if (!Array.isArray(openTabs)) {
      openTabs = [];
    }
    const seen = {};
    openTabs = openTabs
      .map(function (href) {
        return leafRoute(href);
      })
      .filter(function (href) {
        if (!MODULES[href] || PARENT_HOME[href] || seen[href]) {
          return false;
        }
        seen[href] = true;
        return true;
      });
    const here = leafRoute(current);
    if (MODULES[here] && !PARENT_HOME[here] && openTabs.indexOf(here) < 0) {
      openTabs.push(here);
    }
    const pin = deskHome();
    if (isHrDesk()) {
      openTabs = openTabs.filter(function (href) {
        return allowDeskRoute(href);
      });
    }
    if (openTabs.indexOf(pin) < 0) {
      openTabs.unshift(pin);
    }
    if (!openTabs.length) {
      openTabs = [pin];
    }
    capOpenTabs();
    writeOpenTabs();
  }

  function ensureTabBar() {
    const topbar = document.querySelector(".xm-topbar");
    if (!topbar) {
      return document.querySelector(".xm-tabs");
    }
    let bar = topbar.querySelector(".xm-tabs");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "xm-tabs";
      topbar.insertBefore(bar, topbar.firstChild);
    }
    return bar;
  }

  function revealTabBar() {
    const bar = ensureTabBar();
    if (!bar) {
      return null;
    }
    bar.hidden = false;
    bar.removeAttribute("hidden");
    bar.style.setProperty("display", "flex", "important");
    bar.style.setProperty("visibility", "visible", "important");
    delete bar.dataset.peopleHid;
    return bar;
  }

  function pinHomeTab() {
    const home = document.querySelector('.xm-tabs .xm-tab[data-href="' + deskHome() + '"]');
    if (!home) {
      return;
    }
    home.classList.add("is-pinned");
    const closer = home.querySelector(".xm-tab-close");
    if (closer) {
      closer.remove();
    }
  }

  function isPeopleRoute(href) {
    const key = normalize(href || current || location.pathname);
    return key === "/people" || key === "/people/";
  }

  function ensureOrgScrollCss() {
    const css =
      "html body:has(.xm-shell):has(.people-page) .xm-main{overflow-x:hidden!important;overflow-y:hidden!important;}" +
      "html body:has(.xm-shell):has(.people-page) .xm-workspace{overflow-x:auto!important;overflow-y:auto!important;-webkit-overflow-scrolling:touch;}" +
      "html body:has(.xm-shell) .xm-topbar>.xm-tabs,html body:has(.xm-shell) .xm-topbar>.xm-tabs[hidden]{display:flex!important;visibility:visible!important;}";
    let el = document.getElementById("xm-org-scroll-css");
    if (!el) {
      el = document.createElement("style");
      el.id = "xm-org-scroll-css";
      el.setAttribute("data-xm-org-scroll", "1");
      el.textContent = css;
    }
    if (document.head) {
      document.head.appendChild(el);
    }
  }

  function onPeopleWheel(event) {
    if (!isPeopleRoute() || event.defaultPrevented || event.ctrlKey) {
      return;
    }
    const target = event.target;
    if (target && target.closest && target.closest(".org-filter-pop, input, select, textarea")) {
      return;
    }
    const wrap = document.querySelector(".xm-workspace");
    if (!wrap) {
      return;
    }
    const before = wrap.scrollTop;
    wrap.scrollTop += event.deltaY;
    if (wrap.scrollTop !== before) {
      event.preventDefault();
    }
  }

  document.addEventListener("wheel", onPeopleWheel, { passive: false, capture: true });

  function parkPeopleHosts() {
    const onPeople = isPeopleRoute();
    const css = document.getElementById("people-page-css");
    if (css) {
      css.disabled = !onPeople;
    }
    const pages = document.querySelectorAll(".people-page, [data-xm-parked='people-page']");
    Array.prototype.forEach.call(pages, function (el) {
      const pane = el.closest(".xm-pane");
      const mine = pane && pane.getAttribute("data-xm-href") === "/people";
      if (onPeople && mine) {
        el.classList.add("people-page");
        el.removeAttribute("data-xm-parked");
        return;
      }
      if (el.classList.contains("people-page")) {
        el.classList.remove("people-page");
        el.setAttribute("data-xm-parked", "people-page");
      }
    });
    relaxNoticeForPeople();
    ensureOrgScrollCss();
    revealTabBar();
    if (onPeople) {
      window.setTimeout(function () {
        ensureOrgScrollCss();
        revealTabBar();
        pinHomeTab();
        if (!document.querySelector(".xm-topbar .xm-tab")) {
          paintTabs();
        }
      }, 0);
      window.setTimeout(function () {
        ensureOrgScrollCss();
        revealTabBar();
        pinHomeTab();
        if (!document.querySelector(".xm-topbar .xm-tab")) {
          paintTabs();
        }
      }, 80);
    }
  }

  function hideForeignPages() {
    const pages = document.querySelectorAll(".agents-page, .academy-page, .people-page, [data-xm-parked='people-page']");
    Array.prototype.forEach.call(pages, function (el) {
      const pane = el.closest(".xm-pane");
      const on = pane && pane.classList.contains("is-active");
      if (on) {
        el.removeAttribute("hidden");
        el.style.removeProperty("display");
        return;
      }
      el.setAttribute("hidden", "");
      el.style.setProperty("display", "none", "important");
    });
  }

  function paintTabs() {
    ensureOpenTabs();
    const bar = revealTabBar();
    if (!bar) {
      return;
    }
    bar.setAttribute("role", "tablist");
    bar.setAttribute("aria-label", "页签");
    bar.setAttribute("data-count", String(openTabs.length));
    bar.innerHTML = openTabs
      .map(function (href) {
        return tabButtonHtml(href, href === current || (href === deskHome() && leafRoute(current) === deskHome()));
      })
      .join("");
    pinHomeTab();
    bindTabs();
  }

  function paneFor(href, create) {
    const key = normalize(href);
    const wrap = document.querySelector(".xm-workspace");
    if (!wrap) {
      return null;
    }
    let pane = wrap.querySelector('.xm-pane[data-xm-href="' + key + '"]');
    if (!pane && create) {
      pane = document.createElement("div");
      pane.className = "xm-content xm-pane";
      pane.setAttribute("data-xm-href", key);
      pane.hidden = true;
      wrap.appendChild(pane);
    }
    return pane;
  }

  function showPane(href) {
    const key = normalize(href);
    const wrap = document.querySelector(".xm-workspace");
    if (!wrap) {
      return contentRoot();
    }
    const panes = wrap.querySelectorAll(".xm-pane");
    let active = null;
    Array.prototype.forEach.call(panes, function (pane) {
      const on = pane.getAttribute("data-xm-href") === key;
      pane.classList.toggle("is-active", on);
      pane.hidden = !on;
      if (on) {
        pane.removeAttribute("hidden");
        pane.style.removeProperty("visibility");
        pane.style.setProperty(
          "display",
          pane.querySelector(".agents-page") ? "flex" : "block",
          "important"
        );
        pane.id = "xm-content";
        active = pane;
      } else {
        pane.setAttribute("hidden", "");
        pane.style.setProperty("display", "none", "important");
        pane.style.setProperty("visibility", "hidden", "important");
        if (pane.id === "xm-content") {
          pane.removeAttribute("id");
        }
      }
    });
    parkPeopleHosts();
    hideForeignPages();
    revealTabBar();
    pinHomeTab();
    ensureMeHardReload();
    window.XmChartMotion?.activate(active);
    return active;
  }

  function openTab(href) {
    const key = normalize(href);
    if (!MODULES[key] || PARENT_HOME[key]) {
      return;
    }
    if (openTabs.indexOf(key) < 0) {
      openTabs.push(key);
    }
    capOpenTabs();
    writeOpenTabs();
    paneFor(key, true);
    paintTabs();
  }

  function disposePane(href) {
    const key = normalize(href);
    const stop = unmounts[key];
    delete unmounts[key];
    if (typeof stop === "function") {
      try {
        stop();
      } catch (_err) {
        /* keep going */
      }
    }
    const pane = document.querySelector('.xm-pane[data-xm-href="' + key + '"]');
    if (pane) {
      pane.remove();
    }
  }

  function closeTab(href) {
    const key = leafRoute(href);
    if (key === deskHome()) {
      return;
    }
    const idx = openTabs.indexOf(key);
    if (idx < 0) {
      return;
    }
    if (openTabs.length === 1) {
      return;
    }
    openTabs.splice(idx, 1);
    disposePane(key);
    writeOpenTabs();
    if (current === key) {
      go(openTabs[idx] || openTabs[idx - 1] || openTabs[0] || deskHome(), true);
      return;
    }
    paintTabs();
  }

  function bindTabs() {
    const bar = ensureTabBar();
    if (!bar || bar.dataset.tabBound === "1") {
      return;
    }
    bar.dataset.tabBound = "1";
    bar.addEventListener("click", function (event) {
      const closer = event.target.closest(".xm-tab-close");
      if (closer) {
        event.preventDefault();
        event.stopPropagation();
        const tab = closer.closest(".xm-tab");
        if (tab) {
          closeTab(tab.getAttribute("data-href"));
        }
        return;
      }
      const tab = event.target.closest(".xm-tab");
      if (!tab) {
        return;
      }
      const href = tab.getAttribute("data-href");
      if (!href) {
        return;
      }
      const pane = paneFor(href, false);
      const shown = pane && pane.classList.contains("is-active") && !pane.hidden;
      if (href !== current || !shown) {
        go(href, href === current ? false : undefined);
      } else if (href === deskHome() && (href === "/home" ? homePaneEmpty() : true)) {
        goHomeRefresh();
      }
    });
    bar.addEventListener("dblclick", function (event) {
      const tab = event.target.closest(".xm-tab");
      if (!tab) {
        return;
      }
      event.preventDefault();
      closeTab(tab.getAttribute("data-href"));
    });
  }

  function restoreSavedPage(dest) {
    if (window.__xmTabsRestored) {
      return;
    }
    window.__xmTabsRestored = 1;
    const key = leafRoute(dest || "");
    if (leafRoute(current) === deskHome() && key !== deskHome()) {
      return;
    }
    if (!key || key === current || !MODULES[key] || PARENT_HOME[key]) {
      return;
    }
    if (openTabs.indexOf(key) < 0) {
      return;
    }
    try {
      history.replaceState({ xm: key }, "", key);
    } catch (_err) {
      /* ignore */
    }
    go(key, false);
  }

  function ensureWorkspace() {
    if (!MODULES[current]) {
      return;
    }
    let pendingActive = "";
    if (!tabsBooted) {
      tabsBooted = true;
      const state = readTabState();
      openTabs = state.hrefs.length ? state.hrefs : readOpenTabs();
      pendingActive = state.active;
    }
    if (!openTabs.length) {
      openTabs = readOpenTabs();
    }
    let content = document.getElementById("xm-content") || document.querySelector(".xm-content");
    if (!content) {
      return;
    }
    if (!content.parentElement || !content.parentElement.classList.contains("xm-workspace")) {
      const wrap = document.createElement("div");
      wrap.className = "xm-workspace";
      content.parentNode.insertBefore(wrap, content);
      wrap.appendChild(content);
    }
    content.classList.add("xm-pane", "xm-content");
    content.classList.add("is-active");
    if (!content.getAttribute("data-xm-href")) {
      content.setAttribute("data-xm-href", current);
    }
    if (paneHasModule(content) && !content.getAttribute("data-xm-mounted")) {
      content.setAttribute("data-xm-mounted", content.getAttribute("data-xm-href") || current);
    }
    if (!unmounts[current] && typeof window.__xmUnmount === "function") {
      unmounts[current] = window.__xmUnmount;
    }
    if (openTabs.indexOf(current) < 0 && MODULES[current] && !PARENT_HOME[current]) {
      openTabs.push(current);
    }
    paintTabs();
    bindTabs();
    showPane(current);
    restoreSavedPage(pendingActive);
  }

  function paneHasModule(root) {
    if (!root) {
      return false;
    }
    if (
      root.querySelector(
        "#xm-hm, .xm-hm, .home-page, #home-dashboard, .page, .oc-wrap, .people-page, .agents-page, .academy-page, .me-page"
      )
    ) {
      return true;
    }
    return String(root.textContent || "").replace(/\s+/g, "").length > 0;
  }

  function alreadyMounted(root, href) {
    if (!root || !paneHasModule(root)) {
      return false;
    }
    if (root.getAttribute("data-xm-mounted") === href) {
      return true;
    }
    if (href === "/releases" && (root.getAttribute("data-xm-rel-mounted") === "1" || root.querySelector(".oc-wrap"))) {
      return true;
    }
    return false;
  }

  function homePaneEmpty() {
    const root =
      document.querySelector('.xm-pane[data-xm-href="/home"]') || document.getElementById("xm-content");
    return !alreadyMounted(root, "/home");
  }

  function paintQueueBadge(count) {
    const n = Math.max(0, Number(count) || 0);
    const badges = document.querySelectorAll("[data-xm-queue-badge]");
    Array.prototype.forEach.call(badges, function (el) {
      if (n <= 0) {
        el.hidden = true;
        el.textContent = "0";
        el.removeAttribute("aria-label");
        return;
      }
      const text = n > 99 ? "99+" : String(n);
      el.hidden = false;
      el.textContent = text;
      el.setAttribute("aria-label", text + " 条待放行");
    });
  }

  let queueBadgePending = false;
  function refreshQueueBadge() {
    if (queueBadgePending || document.hidden) return;
    queueBadgePending = true;
    fetch("/api/releases/queue", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000)
    })
      .then(function (res) {
        if (!res.ok) {
          return null;
        }
        return res.json();
      })
      .then(function (data) {
        if (!data) {
          return;
        }
        const items = data.items || [];
        paintQueueBadge(Array.isArray(items) ? items.length : 0);
      })
      .catch(function () {
        /* keep last count */
      })
      .finally(function () {
        queueBadgePending = false;
      });
  }

  function startQueueWatch() {
    if (window.__xmQueueWatch) {
      refreshQueueBadge();
      return;
    }
    window.__xmQueueWatch = 1;
    refreshQueueBadge();
    setInterval(refreshQueueBadge, 20000);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        refreshQueueBadge();
      }
    });
  }

  let menuHighlight;
  let menuHighlightTarget;
  let menuHighlightGoal;
  let menuHighlightMotion;
  let menuHighlightObserver;
  const menuHighlightStyles = document.createElement("link");
  menuHighlightStyles.rel = "stylesheet";
  menuHighlightStyles.href = "/shared/menu-highlight.css";
  menuHighlightStyles.addEventListener("load", bindMenuHighlight, { once: true });
  document.head.appendChild(menuHighlightStyles);

  function bindMenuHighlight() {
    const sider = document.querySelector(".xm-sider");
    if (!menuHighlightStyles.sheet || !sider || menuHighlight?.parentElement === sider) return;

    if (!menuHighlight) {
      menuHighlight = document.createElement("span");
      menuHighlight.className = "xm-menu-highlight";
      menuHighlight.setAttribute("aria-hidden", "true");
      menuHighlightObserver = new ResizeObserver(paintMenuHighlight);
    }
    menuHighlightMotion?.cancel();
    menuHighlight.hidden = true;
    menuHighlightTarget = null;
    menuHighlightGoal = null;
    sider.prepend(menuHighlight);
    sider.classList.add("xm-menu-highlight-ready");
    sider.addEventListener("scroll", paintMenuHighlight, true);
    menuHighlightObserver.disconnect();
    menuHighlightObserver.observe(sider);
    sider.querySelectorAll(".xm-brand, .xm-menu, .xm-menu-group, .xm-menu-item").forEach(function (node) {
      menuHighlightObserver.observe(node);
    });
    paintMenuHighlight();
  }

  function menuHighlightRebound(distance) {
    return Math.max(-6, Math.min(6, distance * 0.05));
  }

  function paintMenuHighlight() {
    const sider = menuHighlight?.parentElement;
    if (!sider) return;
    const link = sider.querySelector('.xm-menu a[aria-current="page"]');
    const group = link?.closest(".xm-menu-group") || sider.querySelector(".xm-menu-group.is-current");
    const target = link?.getClientRects().length ? link : group?.querySelector(".xm-menu-parent");
    const rect = target?.getBoundingClientRect();
    const scrollport = target?.closest(".xm-menu-main")?.getBoundingClientRect();
    const clipTop = scrollport && rect ? Math.max(0, scrollport.top - rect.top) : 0;
    const clipBottom = scrollport && rect ? Math.max(0, rect.bottom - scrollport.bottom) : 0;
    if (!rect?.width || rect.height <= clipTop + clipBottom) {
      menuHighlightMotion?.cancel();
      menuHighlight.hidden = true;
      menuHighlightTarget = target;
      return;
    }

    const origin = sider.getBoundingClientRect();
    const x = rect.left - origin.left - sider.clientLeft;
    const y = rect.top - origin.top - sider.clientTop;
    const goal = {
      transform: `translate(${x}px, ${y}px)`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      clipPath: clipTop || clipBottom ? `inset(${clipTop}px 0px ${clipBottom}px)` : "none"
    };
    const moved = Object.keys(goal).some(function (property) {
      return menuHighlightGoal?.[property] !== goal[property];
    });
    const slide = moved && !menuHighlight.hidden && menuHighlightTarget !== target &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    menuHighlightTarget = target;
    menuHighlight.hidden = false;
    if (!moved) return;
    menuHighlightGoal = goal;

    let frames;
    if (slide) {
      // Read the painted position so a quick second switch continues from mid-slide.
      const live = menuHighlight.getBoundingClientRect();
      const style = getComputedStyle(menuHighlight);
      frames = [
        {
          transform: style.transform,
          width: style.width,
          height: style.height,
          clipPath: style.clipPath,
          easing: "cubic-bezier(.22, .75, .36, 1)"
        },
        {
          ...goal,
          transform: `translate(${x + menuHighlightRebound(rect.left - live.left)}px, ${y + menuHighlightRebound(rect.top - live.top)}px)`,
          offset: 0.68,
          easing: "ease-out"
        },
        goal
      ];
    }
    menuHighlightMotion?.cancel();
    Object.assign(menuHighlight.style, goal);
    if (frames) {
      menuHighlightMotion = menuHighlight.animate(frames, { duration: 340 });
    }
  }

  function paintActive(href) {
    current = normalize(href);
    const links = document.querySelectorAll(".xm-menu a[href]");
    Array.prototype.forEach.call(links, function (anchor) {
      const dest = normalize(anchor.getAttribute("href"));
      const on = dest === current;
      anchor.classList.toggle("is-active", on);
      if (on) {
        anchor.setAttribute("aria-current", "page");
      } else {
        anchor.removeAttribute("aria-current");
      }
    });
    paintTabs();
    document.title = TAB_TITLE;
    const groups = document.querySelectorAll(".xm-menu-group[data-xm-group]");
    Array.prototype.forEach.call(groups, function (group) {
      const prefix = group.getAttribute("data-xm-group");
      const on = groupOpen(prefix, current);
      group.classList.toggle("is-current", on);
      group.classList.toggle("is-open", on);
      const parent = group.querySelector(".xm-menu-parent");
      if (parent) {
        parent.classList.toggle("is-active", on);
        parent.setAttribute("aria-expanded", on ? "true" : "false");
      }
    });
    paintMenuHighlight();
  }

  function ensureReleasesCss() {
    if (document.querySelector('link[href*="releases.css"]')) {
      return;
    }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/releases.css?v=" + ASSET_VER;
    document.head.appendChild(link);
  }

  function moduleReady(href) {
    const mod = window.XmModules && window.XmModules[href];
    return !!(mod && typeof mod.mount === "function" && (!["/work","/people"].includes(href) || mod.permissionVersion === "catalog-2"));
  }

  function scriptHasFinished(el) {
    if (!el) {
      return false;
    }
    if (el.getAttribute("data-xm-loaded") === "1") {
      return true;
    }
    if (document.readyState === "complete") {
      return true;
    }
    if (!el.async && document.readyState !== "loading") {
      return true;
    }
    return false;
  }

  function injectModuleScript(id, href, resolve) {
    if (moduleReady(href)) {
      resolve();
      return;
    }
    const src = "/shared/modules/" + id + ".js";
    const script = document.createElement("script");
    script.src = document.querySelector('script[src^="' + src + '"]') ? src + "?r=" + Date.now() : src;
    script.setAttribute("data-xm-mod", href);
    script.onload = function () {
      script.setAttribute("data-xm-loaded", "1");
      resolve();
    };
    script.onerror = function () {
      resolve();
    };
    document.head.appendChild(script);
  }

  function loadModuleScript(href) {
    return new Promise(function (resolve) {
      if (moduleReady(href)) {
        resolve();
        return;
      }
      const id = MODULES[href];
      if (!id) {
        resolve();
        return;
      }
      const src = "/shared/modules/" + id + ".js";
      const existing = document.querySelector(
        'script[src^="' + src + '"], script[data-xm-mod="' + href + '"], script[src*="/api/' + id + '/client.js"]'
      );
      if (existing) {
        if (moduleReady(href)) {
          resolve();
          return;
        }
        if (scriptHasFinished(existing)) {
          injectModuleScript(id, href, resolve);
          return;
        }
        let settled = 0;
        const once = function () {
          if (settled) {
            return;
          }
          settled = 1;
          if (moduleReady(href)) {
            resolve();
            return;
          }
          injectModuleScript(id, href, resolve);
        };
        existing.addEventListener("load", once);
        existing.addEventListener("error", once);
        if (scriptHasFinished(existing) || document.readyState !== "loading") {
          setTimeout(once, 0);
        }
        return;
      }
      injectModuleScript(id, href, resolve);
    });
  }

  function mountRoute(href) {
    const key = normalize(href);
    if (key === "/" && document.getElementById("home-dashboard")) {
      return;
    }
    const root = paneFor(key, true) || contentRoot();
    if (!root) {
      return;
    }
    if (alreadyMounted(root, key)) {
      bindFeatureAccess(root, key);
      if (!unmounts[key] && typeof window.__xmUnmount === "function") {
        unmounts[key] = window.__xmUnmount;
      }
      return;
    }
    const mod = window.XmModules && window.XmModules[key];
    if (!mod || typeof mod.mount !== "function") {
      return;
    }
    try {
      const stop = mod.mount(root);
      bindFeatureAccess(root, key);
      root.setAttribute("data-xm-mounted", key);
      if (key === "/releases") {
        root.setAttribute("data-xm-rel-mounted", "1");
      }
      unmounts[key] = stop;
      if (key === current) {
        window.__xmUnmount = stop;
      }
    } catch (_err) {
      root.removeAttribute("data-xm-mounted");
      return;
    }
    if (key === "/home") {
      ensurePhonePanelCss();
      watchHomeAiDiag();
      const homeBoard = document.getElementById("xm-hm");
      if (homeBoard) {
        renderHomeAiDiag(homeBoard, {});
      }
    }
    showPane(current);
    revealTabBar();
    pinHomeTab();
    ensureMeHardReload();
  }

  function bootCurrentModule() {
    if (current === "/" && document.getElementById("home-dashboard")) {
      return;
    }
    if (!MODULES[current]) {
      return;
    }
    if (current === "/releases") {
      ensureReleasesCss();
    }
    loadModuleScript(current).then(function () {
      mountRoute(current);
    });
  }

  function goHomeRefresh() {
    const home = deskHome();
    if (openTabs.indexOf(home) < 0) {
      openTabs.unshift(home);
    }
    writeOpenTabs();
    if (normalize(window.location.pathname) !== home) {
      history.pushState({ xm: home }, "", home);
    }
    current = home;
    setPhoneNav(false);
    disposePane(home);
    const root = paneFor(home, true);
    if (root) {
      root.removeAttribute("data-xm-mounted");
    }
    paintActive(home);
    showPane(home);
    loadModuleScript(home).then(function () {
      mountRoute(home);
    });
  }

  function watchTabBar() {
    if (window.__xmTabWatch || typeof MutationObserver !== "function") {
      return;
    }
    const topbar = document.querySelector(".xm-topbar");
    if (!topbar) {
      return;
    }
    window.__xmTabWatch = 1;
    let timer = 0;
    const kick = function () {
      if (timer) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(function () {
        timer = 0;
        const bar = topbar.querySelector(".xm-tabs");
        if (!bar || !bar.querySelector(".xm-tab")) {
          paintTabs();
          return;
        }
        revealTabBar();
        pinHomeTab();
      }, 0);
    };
    const obs = new MutationObserver(kick);
    obs.observe(topbar, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "style", "class", "data-people-hid"]
    });
  }

  /* xm-home-ai-diag-begin */
  window.__xmHomeAiDiag = (function () {
    const STORAGE_KEY = "xm-home-ai-diag-v1";
    const COMPARE = {
      yesterday: "前天",
      d3: "再往前 3 天",
      d7: "再往前 7 天",
      d15: "再往前 15 天",
      d30: "再往前 30 天",
      month: "上月",
      lastMonth: "上上月",
      year: "去年",
      custom: "上一段同样天数"
    };

    function compareLabel(range) {
      return COMPARE[range] || "上一周期";
    }

    function defaultStorage() {
      try {
        return window.localStorage;
      } catch (_err) {
        return null;
      }
    }

    function parseTrend(el) {
      if (!el) {
        return { pct: null, dir: "", text: "" };
      }
      const text = String(el.textContent || "").replace(/\s+/g, " ").trim();
      const m = text.replace(/,/g, "").match(/([-+]?\d+(?:\.\d+)?)\s*%/);
      let pct = m ? Number(m[1]) : null;
      const cls = el.classList;
      const down = !!(cls && cls.contains && cls.contains("is-down")) || /↘|↓/.test(text);
      const up = !!(cls && cls.contains && cls.contains("is-up")) || /↗|↑/.test(text);
      if (pct != null && isFinite(pct)) {
        pct = down ? -Math.abs(pct) : up ? Math.abs(pct) : pct;
      } else {
        pct = null;
      }
      return { pct: pct, dir: down ? "down" : up ? "up" : "", text: text };
    }

    function parseCard(el) {
      if (!el || !el.querySelector) {
        return {
          key: "",
          label: "",
          value: "",
          team: "",
          teamName: "",
          trend: { pct: null, dir: "", text: "" }
        };
      }
      const head = el.querySelector(".xm-hm-card-head span");
      const value = el.querySelector(".xm-hm-value");
      const trend = el.querySelector(".xm-hm-trend");
      const section = el.closest ? el.closest("section.xm-hm-team") || el.closest(".xm-hm-team") : null;
      const headTitle = section && section.querySelector ? section.querySelector(".xm-hm-team-head h2") : null;
      const teamName = String((headTitle && headTitle.textContent) || "")
        .replace(/团队\s*$/, "")
        .trim();
      const sectionTeam = String((section && section.getAttribute && section.getAttribute("data-team")) || "").trim();
      const team = teamName || (/^\d+$/.test(sectionTeam) ? "" : sectionTeam);
      return {
        key: String((el.getAttribute && el.getAttribute("data-card")) || "").trim(),
        label: String((head && head.textContent) || "").trim(),
        value: String((value && value.textContent) || "").trim(),
        team: team,
        teamName: team,
        trend: parseTrend(trend)
      };
    }

    function parseCards(list) {
      const out = [];
      const len = list && list.length ? list.length : 0;
      for (let i = 0; i < len; i += 1) {
        out.push(parseCard(list[i]));
      }
      return out;
    }

    function readHomeCtx(root) {
      if (!root || !root.querySelector) {
        return { skip: true, view: "", range: "", fromTo: "", cards: [] };
      }
      const board = root.id === "xm-hm" ? root : root.querySelector("#xm-hm") || root;
      const cls = board.classList || { contains: function () { return false; } };
      const viewOn = board.querySelector(".xm-hm-views [data-view].is-on");
      const rangeOn = board.querySelector(".xm-hm-ranges [data-range].is-on");
      const view = cls.contains("is-live")
        ? "live"
        : cls.contains("is-board")
          ? "board"
          : viewOn && viewOn.getAttribute
            ? viewOn.getAttribute("data-view")
            : cls.contains("is-team")
              ? "team"
              : "company";
      const skip = view === "live" || view === "board";
      const range = rangeOn && rangeOn.getAttribute ? rangeOn.getAttribute("data-range") : "custom";
      const dateEl = board.querySelector("#xm-hm-date-text");
      const fromTo = dateEl ? String(dateEl.textContent || "").trim() : "";
      let cardNodes = [];
      if (!skip && board.querySelectorAll) {
        cardNodes = cls.contains("is-team")
          ? board.querySelectorAll(".xm-hm-team-kpis .xm-hm-card")
          : board.querySelectorAll("#xm-hm-kpis .xm-hm-card, .xm-hm-kpis .xm-hm-card");
      }
      return { skip: skip, view: view || "company", range: range || "custom", fromTo: fromTo, cards: parseCards(cardNodes) };
    }

    function pick(cards, keys, labels) {
      const list = cards || [];
      const keyList = keys || [];
      const labelList = labels || [];
      for (let i = 0; i < keyList.length; i += 1) {
        for (let j = 0; j < list.length; j += 1) {
          if (list[j].key === keyList[i]) {
            return list[j];
          }
        }
      }
      for (let i = 0; i < labelList.length; i += 1) {
        for (let j = 0; j < list.length; j += 1) {
          if (String(list[j].label || "").indexOf(labelList[i]) !== -1) {
            return list[j];
          }
        }
      }
      return null;
    }

    function shortLabel(label) {
      const next = String(label || "")
        .replace(/\s*[\(（][^)）]*[\)）]/g, "")
        .replace(/\s+/g, "")
        .trim();
      return next || String(label || "").trim();
    }

    function fmtDir(pct) {
      if (pct == null || !isFinite(pct)) {
        return "暂无环比";
      }
      if (pct === 0) {
        return "持平";
      }
      return (pct > 0 ? "升 " : "降 ") + Math.abs(pct) + "%";
    }

    function cardsReady(cards) {
      return (cards || []).some(function (card) {
        return card && card.value && card.value !== "—";
      });
    }

    function topMovers(cards, n) {
      return (cards || [])
        .filter(function (card) {
          return card && card.trend && card.trend.pct != null && isFinite(card.trend.pct);
        })
        .slice()
        .sort(function (a, b) {
          return Math.abs(b.trend.pct) - Math.abs(a.trend.pct);
        })
        .slice(0, n || 3);
    }

    function advice(pay, profit, ad, refundRate, margin) {
      const pPay = pay && pay.trend ? pay.trend.pct : null;
      const pProfit = profit && profit.trend ? profit.trend.pct : null;
      const pAd = ad && ad.trend ? ad.trend.pct : null;
      const pRefund = refundRate && refundRate.trend ? refundRate.trend.pct : null;
      const pMargin = margin && margin.trend ? margin.trend.pct : null;
      if (pRefund != null && pRefund >= 5) {
        return "退款率在抬头，先核退款原因再加投。";
      }
      if (pPay != null && pProfit != null && pPay > 0 && pProfit < 0) {
        return "规模在涨、利润在掉，重点看推广和退款。";
      }
      if (pAd != null && pPay != null && pAd - pPay >= 8) {
        return "投放增幅大于成交，费比可能变差。";
      }
      if (pMargin != null && pMargin <= -5) {
        return "大毛利率在下滑，核对货本和费用。";
      }
      if (pPay != null && pProfit != null && pPay > 0 && pProfit > 0) {
        return "量和利都在走，可按现在节奏看投放。";
      }
      if (pPay != null && pPay < 0 && pProfit != null && pProfit < 0) {
        return "量和利都在掉，先看流量和转化再加预算。";
      }
      return "先看变化最大的两三张卡，再决定加投还是控费。";
    }

    function diagnoseCompany(cards, range) {
      const cmp = compareLabel(range);
      const pay = pick(cards, ["payAmount"], ["支付金额"]);
      const profit = pick(cards, ["profit"], ["利润"]);
      const ad = pick(cards, ["adCost"], ["推广花费"]);
      const adRatio = pick(cards, ["adRatio"], ["推广花费 (支付预估) 占比"]);
      const refund = pick(cards, ["refundAmount"], ["退款金额"]);
      const refundRate = pick(cards, ["refundRate"], ["退款率"]);
      const margin = pick(cards, ["grossMargin"], ["大毛利率"]);
      const qty = pick(cards, ["payQty"], ["销售单数"]);
      const lines = ["对照" + cmp + "看变化，数字来自当前卡片环比。"];
      const overall = [];
      if (pay) {
        overall.push("支付金额 " + pay.value + "，" + fmtDir(pay.trend.pct));
      }
      if (profit) {
        overall.push("利润 " + profit.value + "，" + fmtDir(profit.trend.pct));
      }
      if (qty) {
        overall.push("销售单数 " + qty.value + "，" + fmtDir(qty.trend.pct));
      }
      if (overall.length) {
        lines.push("整体：" + overall.join("。") + "。");
      }
      const struct = [];
      if (ad) {
        struct.push("推广花费 " + ad.value + "，" + fmtDir(ad.trend.pct));
      }
      if (adRatio) {
        struct.push("推广占比 " + adRatio.value + "，" + fmtDir(adRatio.trend.pct));
      }
      if (margin) {
        struct.push("大毛利率 " + margin.value + "，" + fmtDir(margin.trend.pct));
      }
      if (struct.length) {
        lines.push("结构：" + struct.join("。") + "。");
      }
      const risk = [];
      if (refund) {
        risk.push("退款金额 " + refund.value + "，" + fmtDir(refund.trend.pct));
      }
      if (refundRate) {
        risk.push("退款率 " + refundRate.value + "，" + fmtDir(refundRate.trend.pct));
      }
      const tip = advice(pay, profit, ad, refundRate, margin);
      if (risk.length) {
        lines.push("判断：" + risk.join("。") + "。" + tip);
      } else {
        lines.push("判断：" + tip);
      }
      const movers = topMovers(cards, 3);
      if (movers.length) {
        lines.push(
          "变化最大：" +
            movers
              .map(function (card) {
                return shortLabel(card.label) + fmtDir(card.trend.pct);
              })
              .join("，") +
            "。"
        );
      }
      return lines.join("\n");
    }

    function diagnoseTeams(cards, range) {
      const cmp = compareLabel(range);
      const groups = {};
      const order = [];
      (cards || []).forEach(function (card) {
        const name = card.teamName || card.team || "团队";
        if (!groups[name]) {
          groups[name] = [];
          order.push(name);
        }
        groups[name].push(card);
      });
      const lines = ["对照" + cmp + "看各团队变化，数字来自当前卡片环比。"];
      order.forEach(function (name) {
        const group = groups[name];
        const pay = pick(group, ["payAmount"], ["支付金额"]);
        const profit = pick(group, ["profit"], ["利润"]);
        const bits = [];
        if (pay) {
          bits.push("支付 " + fmtDir(pay.trend.pct));
        }
        if (profit) {
          bits.push("利润 " + fmtDir(profit.trend.pct));
        }
        if (bits.length) {
          lines.push(name + "：" + bits.join("，") + "。");
        }
      });
      const movers = topMovers(cards, 3);
      if (movers.length) {
        lines.push(
          "变化最大：" +
            movers
              .map(function (card) {
                return (card.teamName ? card.teamName + "·" : "") + shortLabel(card.label) + fmtDir(card.trend.pct);
              })
              .join("，") +
            "。"
        );
      }
      return lines.join("\n");
    }

    function realTeamNames(cards) {
      const seen = {};
      const names = [];
      (cards || []).forEach(function (card) {
        const name = card.teamName || card.team;
        if (!name || /^\d+$/.test(name) || seen[name]) {
          return;
        }
        seen[name] = 1;
        names.push(name);
      });
      return names;
    }

    function diagnose(cards, range, view) {
      const list = cards || [];
      if (!list.length) {
        return "当前没有可对比的卡片。";
      }
      if (view === "team" || view === "chief" || (view !== "company" && realTeamNames(list).length >= 2)) {
        return diagnoseTeams(list, range);
      }
      return diagnoseCompany(list, range);
    }

    function cacheKey(view, range, fromTo) {
      return [view || "", range || "", fromTo || ""].join("|");
    }

    function snapshotHash(cards) {
      return (cards || [])
        .map(function (card) {
          return [card.team || "", card.key, card.value, card.trend && card.trend.pct != null ? card.trend.pct : ""].join(":");
        })
        .join(";");
    }

    function readStore(storage) {
      const bag = storage || defaultStorage();
      if (!bag || !bag.getItem) {
        return {};
      }
      try {
        const raw = JSON.parse(bag.getItem(STORAGE_KEY) || "{}");
        return raw && typeof raw === "object" ? raw : {};
      } catch (_err) {
        return {};
      }
    }

    function writeStore(store, storage) {
      const bag = storage || defaultStorage();
      if (!bag || !bag.setItem) {
        return;
      }
      const next = store || {};
      const keys = Object.keys(next);
      if (keys.length > 30) {
        keys.sort(function (a, b) {
          return (next[a].at || 0) - (next[b].at || 0);
        });
        keys.slice(0, keys.length - 30).forEach(function (key) {
          delete next[key];
        });
      }
      try {
        bag.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch (_err) {
        /* ignore quota */
      }
    }

    function paint(panel, root, opt, storage) {
      const options = opt || {};
      const ctx = readHomeCtx(root);
      if (!panel) {
        return { ctx: ctx };
      }
      if (ctx.skip) {
        panel.hidden = true;
        return { hidden: true, ctx: ctx };
      }
      panel.hidden = false;
      const sub = panel.querySelector ? panel.querySelector("#xm-hm-ai-sub") : null;
      const body = panel.querySelector ? panel.querySelector("#xm-hm-ai-body") : null;
      if (!ctx.cards.length || !cardsReady(ctx.cards)) {
        if (sub) {
          sub.textContent = "对照" + compareLabel(ctx.range) + " · 等数字";
        }
        if (body) {
          body.textContent = "卡片数字出来后自动诊断。";
        }
        return { waiting: true, ctx: ctx };
      }
      const key = cacheKey(ctx.view, ctx.range, ctx.fromTo);
      const hash = snapshotHash(ctx.cards);
      const store = readStore(storage);
      const hit = store[key];
      const useCache = !options.force && hit && hit.hash === hash && hit.text;
      let text;
      let status;
      if (useCache) {
        text = hit.text;
        status = "已诊断";
      } else {
        text = diagnose(ctx.cards, ctx.range, ctx.view);
        store[key] = { text: text, hash: hash, at: Date.now() };
        writeStore(store, storage);
        status = options.force ? "刚刚刷新" : "已诊断";
      }
      if (sub) {
        sub.textContent = "对照" + compareLabel(ctx.range) + " · " + status;
      }
      if (body) {
        body.textContent = text;
      }
      return { text: text, status: status, cached: !!useCache, ctx: ctx };
    }

    return {
      STORAGE_KEY: STORAGE_KEY,
      COMPARE: COMPARE,
      compareLabel: compareLabel,
      parseTrend: parseTrend,
      parseCard: parseCard,
      parseCards: parseCards,
      readHomeCtx: readHomeCtx,
      pick: pick,
      shortLabel: shortLabel,
      diagnose: diagnose,
      cacheKey: cacheKey,
      snapshotHash: snapshotHash,
      readStore: readStore,
      writeStore: writeStore,
      paint: paint,
      cardsReady: cardsReady
    };
  })();
  /* xm-home-ai-diag-end */

  const PHONE_MQ = "(max-width: 880px)";

  function setPhoneNav(open) {
    document.documentElement.classList.toggle("xm-phone-nav", !!open);
    const btn = document.getElementById("xm-phone-menu");
    if (btn) {
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.setAttribute("aria-label", open ? "关闭菜单" : "打开菜单");
    }
  }

  function phonePanelCssText() {
    return (
      "@media (max-width: 880px){" +
      "html:has(#xm-hm),html:has(#xm-hm) body{height:100dvh!important;max-height:100dvh!important;overflow:hidden!important}" +
      "html:has(#xm-hm) .xm-shell{height:100dvh!important;max-height:100dvh!important}" +
      "html:has(#xm-hm) .xm-workspace>.xm-pane.is-active{overflow:auto!important;-webkit-overflow-scrolling:touch}" +
      "#xm-hm .xm-hm-bar{display:flex!important;flex-direction:column!important;flex-wrap:nowrap!important;align-items:stretch!important;justify-content:flex-start!important;gap:8px!important}" +
      "#xm-hm .xm-hm-views{display:flex!important;flex-wrap:nowrap!important;width:100%!important;overflow-x:auto!important;-webkit-overflow-scrolling:touch;gap:4px!important}" +
      "#xm-hm .xm-hm-views button,#xm-hm .xm-hm-set{flex:1 0 auto!important;white-space:nowrap!important;padding:5px 8px!important;font-size:13px!important}" +
      "#xm-hm:not(.is-live):not(.is-board) .xm-hm-ranges{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1.35fr)!important;align-items:stretch!important;width:100%!important;overflow:visible!important;gap:6px!important}" +
      "#xm-hm.is-live .xm-hm-ranges,#xm-hm.is-board .xm-hm-ranges{display:none!important}" +
      "#xm-hm .xm-hm-ranges>button[data-range]:not([data-range=yesterday]):not([data-range=lastMonth]){display:none!important}" +
      "#xm-hm .xm-hm-ranges>button[data-range=yesterday],#xm-hm .xm-hm-ranges>button[data-range=lastMonth]{width:100%!important;min-width:0!important;padding:6px 4px!important;font-size:13px!important}" +
      "#xm-hm .xm-hm-datewrap{position:relative!important;min-width:0!important;width:100%!important}" +
      "#xm-hm .xm-hm-dates{display:flex!important;width:100%!important;min-width:0!important;height:32px!important;box-sizing:border-box!important;padding:0 8px!important;border-radius:4px!important;border:1px solid var(--xm-line)!important;background:var(--xm-card)!important;color:var(--xm-ink)!important;gap:4px!important}" +
      "#xm-hm .xm-hm-ranges:not(:has(>[data-range].is-on)) .xm-hm-dates{background:var(--xm-primary)!important;border-color:var(--xm-primary)!important;color:#fff!important}" +
      "#xm-hm .xm-hm-dates-text{overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important;font-size:12px!important;text-align:center!important}" +
      "#xm-hm .xm-hm-ranges:has(>[data-range].is-on) .xm-hm-dates-text{font-size:0!important;line-height:0!important;color:transparent!important}" +
      "#xm-hm .xm-hm-ranges:has(>[data-range].is-on) .xm-hm-dates-text::after{content:\"自定义\";font-size:13px!important;line-height:32px!important;color:var(--xm-ink)}" +
      "#xm-hm .xm-hm-ranges:has(>[data-range].is-on) .xm-hm-dates-ico,#xm-hm .xm-hm-ranges:has(>[data-range].is-on) .xm-hm-dates-clear{display:none!important}" +
      "html.xm-phone-cal,html.xm-phone-cal body{overflow:hidden!important}" +
      "#xm-hm .xm-hm-cal:not([hidden]){position:fixed!important;inset:0!important;z-index:90!important;width:100vw!important;max-width:none!important;height:100dvh!important;margin:0!important;border-radius:0!important;overflow:auto!important;background:var(--xm-card,#fff)!important}" +
      "#xm-hm .xm-hm-cal-arrow{display:none!important}" +
      "#xm-hm .xm-hm-cal-months{flex-direction:column!important}" +
      "#xm-hm .xm-hm-cal-caption strong{white-space:nowrap!important}" +
      "#xm-hm .xm-hm-cal-grid button{width:100%!important;height:44px!important;margin:0!important;border-radius:8px!important}" +
      "#xm-hm .xm-hm-cal-grid button.is-start,#xm-hm .xm-hm-cal-grid button.is-end{width:100%!important;border-radius:8px!important}" +
      "#xm-hm .xm-hm-kpis,#xm-hm .xm-hm-team-kpis,#xm-hm .xm-hm-live-cards{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px!important}" +
      "#xm-hm .xm-hm-card{min-height:0!important;padding:8px!important;background:var(--xm-card)!important;border:1px solid var(--xm-line)!important;border-radius:8px!important}" +
      "#xm-hm .xm-hm-card-head span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}" +
      "#xm-hm .xm-hm-value{margin-top:6px!important;font-size:16px!important}" +
      "#xm-hm-ai{margin:10px 0 6px!important;padding:10px!important}" +
      "#xm-hm-ai-title{font-size:14px!important}" +
      "#xm-hm-ai-body{font-size:12px!important;line-height:1.65!important}" +
      "}"
    );
  }

  function ensurePhonePanelCss() {
    let style = document.getElementById("xm-phone-panel-css");
    if (!style) {
      style = document.createElement("style");
      style.id = "xm-phone-panel-css";
    }
    style.textContent = phonePanelCssText();
    document.documentElement.appendChild(style);
  }

  function compactPhoneHomeDates() {
    const el = document.getElementById("xm-hm-date-text");
    if (!el || !window.matchMedia || !window.matchMedia(PHONE_MQ).matches) {
      return;
    }
    const raw = String(el.textContent || "");
    const m = raw.match(/(\d{4})-(\d{2})-(\d{2})\s*至\s*(\d{4})-(\d{2})-(\d{2})/);
    if (!m) {
      return;
    }
    const next = m[2] === m[5] && m[3] === m[6] ? m[2] + "-" + m[3] : m[2] + "-" + m[3] + "至" + m[5] + "-" + m[6];
    if (el.textContent !== next) {
      el.textContent = next;
    }
  }

  function watchPhoneHomeDates() {
    if (window.__xmPhoneDatesWatch) {
      return;
    }
    window.__xmPhoneDatesWatch = 1;
    const attach = function () {
      const root = document.getElementById("xm-hm");
      if (!root || root.dataset.xmPhoneDates === "1") {
        return;
      }
      root.dataset.xmPhoneDates = "1";
      new MutationObserver(compactPhoneHomeDates).observe(root, { childList: true, subtree: true, characterData: true });
      compactPhoneHomeDates();
    };
    attach();
    new MutationObserver(attach).observe(document.documentElement, { childList: true, subtree: true });
  }

  function isPhoneMq() {
    return !!(window.matchMedia && window.matchMedia(PHONE_MQ).matches);
  }

  function decoratePhoneCal() {
    const cal = document.getElementById("xm-hm-cal");
    const open = !!(cal && !cal.hidden && isPhoneMq());
    document.documentElement.classList.toggle("xm-phone-cal", open);
    if (!open || !cal) {
      return;
    }
    let bar = cal.querySelector(".xm-phone-cal-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "xm-phone-cal-bar";
      bar.innerHTML =
        '<button type="button" class="xm-phone-cal-cancel">取消</button>' +
        '<p class="xm-phone-cal-hint">点起始和结束，自动确定 · 连点同一天只看当天</p>';
      cal.insertBefore(bar, cal.firstChild);
      bar.querySelector(".xm-phone-cal-cancel").addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();
        const dates = document.getElementById("xm-hm-dates");
        if (dates) {
          dates.click();
        }
      });
    }
    const hint = bar.querySelector(".xm-phone-cal-hint");
    if (hint) {
      const picking = cal.querySelector(".is-start") && !cal.querySelector(".is-end");
      hint.textContent = picking
        ? "再点结束日自动确定 · 再点这一天只看当天"
        : "点起始和结束，自动确定 · 连点同一天只看当天";
    }
  }

  function armPhoneCalDouble(ymd) {
    window.setTimeout(function () {
      const cal = document.getElementById("xm-hm-cal");
      if (!cal || cal.hidden || !isPhoneMq()) {
        return;
      }
      const again = cal.querySelector('[data-ymd="' + ymd + '"]');
      if (again && !again.disabled) {
        again.click();
      }
    }, 0);
  }

  function watchPhoneHomeCal() {
    if (window.__xmPhoneCalWatch) {
      return;
    }
    window.__xmPhoneCalWatch = 1;
    let lastYmd = "";
    let lastAt = 0;
    document.addEventListener(
      "pointerup",
      function (event) {
        if (!isPhoneMq() || !document.documentElement.classList.contains("xm-phone-cal")) {
          return;
        }
        const day = event.target && event.target.closest && event.target.closest("[data-ymd]");
        if (!day || day.disabled) {
          return;
        }
        const ymd = day.getAttribute("data-ymd") || "";
        const now = Date.now();
        const twice = !!(ymd && ymd === lastYmd && now - lastAt < 400);
        lastYmd = ymd;
        lastAt = now;
        if (twice) {
          armPhoneCalDouble(ymd);
        }
      },
      true
    );
    const attach = function () {
      const cal = document.getElementById("xm-hm-cal");
      if (!cal) {
        decoratePhoneCal();
        return;
      }
      if (cal.dataset.xmPhoneCal === "1") {
        decoratePhoneCal();
        return;
      }
      cal.dataset.xmPhoneCal = "1";
      new MutationObserver(decoratePhoneCal).observe(cal, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden", "class"]
      });
      decoratePhoneCal();
    };
    attach();
    new MutationObserver(attach).observe(document.documentElement, { childList: true, subtree: true });
  }

  function homeAiCssText() {
    return (
      "#xm-hm-ai{margin:16px 0 8px;padding:14px 16px;border:1px solid var(--xm-line,#f0f0f0);border-radius:10px;background:var(--xm-card,#fff);box-shadow:var(--xm-shadow)}" +
      "#xm-hm-ai[hidden]{display:none!important}" +
      "#xm-hm-ai-head{display:flex;align-items:center;gap:10px;margin-bottom:8px}" +
      "#xm-hm-ai-title{font-size:15px;font-weight:700;color:var(--xm-ink,#1f1f1f)}" +
      "#xm-hm-ai-sub{flex:1;min-width:0;font-size:12px;color:var(--xm-muted,#8c8c8c)}" +
      "#xm-hm-ai-refresh{margin-left:auto;flex:0 0 auto;height:28px;padding:0 10px;border:1px solid var(--xm-line,#f0f0f0);border-radius:6px;background:var(--xm-card,#fff);color:var(--xm-ink,#1f1f1f);font-size:12px;cursor:pointer}" +
      "#xm-hm-ai-refresh:hover{border-color:var(--xm-primary,#1677ff);color:var(--xm-primary,#1677ff)}" +
      "#xm-hm-ai-body{font-size:13px;line-height:1.7;color:var(--xm-ink,#1f1f1f);white-space:pre-wrap}" +
      "@media (max-width:880px){#xm-hm-ai{margin:10px 0 6px;padding:10px}#xm-hm-ai-title{font-size:14px}#xm-hm-ai-body{font-size:12px;line-height:1.65}}"
    );
  }

  function ensureHomeAiCss() {
    let style = document.getElementById("xm-home-ai-css");
    if (!style) {
      style = document.createElement("style");
      style.id = "xm-home-ai-css";
    }
    style.textContent = homeAiCssText();
    document.documentElement.appendChild(style);
  }

  function ensureHomeAiPanel(root) {
    let panel = document.getElementById("xm-hm-ai");
    if (panel && root.contains(panel)) {
      return panel;
    }
    panel = document.createElement("section");
    panel.id = "xm-hm-ai";
    panel.hidden = true;
    panel.innerHTML =
      '<div class="xm-hm-ai-head" id="xm-hm-ai-head">' +
      '<strong id="xm-hm-ai-title">AI 诊断</strong>' +
      '<span id="xm-hm-ai-sub"></span>' +
      '<button type="button" id="xm-hm-ai-refresh">刷新</button>' +
      '</div><div id="xm-hm-ai-body" class="xm-hm-ai-body"></div>';
    const note = root.querySelector("#xm-hm-note");
    if (note && note.parentNode) {
      note.parentNode.insertBefore(panel, note.nextSibling);
    } else {
      root.appendChild(panel);
    }
    panel.querySelector("#xm-hm-ai-refresh").addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      renderHomeAiDiag(root, { force: true });
    });
    return panel;
  }

  function renderHomeAiDiag(root, opt) {
    const api = window.__xmHomeAiDiag;
    if (!api || !root) {
      return null;
    }
    return api.paint(ensureHomeAiPanel(root), root, opt || {});
  }

  function watchHomeAiDiag() {
    if (window.__xmHomeAiWatch) {
      return;
    }
    window.__xmHomeAiWatch = 1;
    ensureHomeAiCss();
    let timer = 0;
    const schedule = function () {
      const root = document.getElementById("xm-hm");
      if (!root) {
        return;
      }
      if (timer) {
        window.clearTimeout(timer);
      }
      timer = window.setTimeout(function () {
        timer = 0;
        renderHomeAiDiag(root, {});
      }, 400);
    };
    const attach = function () {
      const root = document.getElementById("xm-hm");
      if (!root) {
        return;
      }
      if (root.dataset.xmHomeAi === "1") {
        schedule();
        return;
      }
      root.dataset.xmHomeAi = "1";
      renderHomeAiDiag(root, {});
      new MutationObserver(function (records) {
        for (let i = 0; i < records.length; i += 1) {
          const target = records[i].target;
          if (target && target.closest && target.closest("#xm-hm-ai")) {
            continue;
          }
          schedule();
          return;
        }
      }).observe(root, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["class", "hidden"]
      });
      schedule();
    };
    attach();
    new MutationObserver(attach).observe(document.documentElement, { childList: true, subtree: true });
  }

  function ensurePhoneChrome() {
    ensurePhonePanelCss();
    watchPhoneHomeDates();
    watchPhoneHomeCal();
    watchHomeAiDiag();
    const topbar = document.querySelector(".xm-topbar");
    if (!topbar) {
      return;
    }
    let btn = document.getElementById("xm-phone-menu");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "xm-phone-menu";
      btn.className = "xm-phone-menu";
      btn.setAttribute("aria-label", "打开菜单");
      btn.setAttribute("aria-expanded", "false");
      btn.innerHTML = '<i class="xm-phone-menu-bars" aria-hidden="true"></i>';
      topbar.insertBefore(btn, topbar.firstChild);
      btn.addEventListener("click", function () {
        setPhoneNav(!document.documentElement.classList.contains("xm-phone-nav"));
      });
    }
    let mask = document.getElementById("xm-phone-mask");
    if (!mask) {
      mask = document.createElement("button");
      mask.type = "button";
      mask.id = "xm-phone-mask";
      mask.className = "xm-phone-mask";
      mask.setAttribute("aria-label", "关闭菜单");
      document.body.appendChild(mask);
      mask.addEventListener("click", function () {
        setPhoneNav(false);
      });
    }
    if (window.__xmPhoneWatch || !window.matchMedia) {
      return;
    }
    window.__xmPhoneWatch = 1;
    const mq = window.matchMedia(PHONE_MQ);
    const onChange = function () {
      if (!mq.matches) {
        setPhoneNav(false);
      }
    };
    if (mq.addEventListener) {
      mq.addEventListener("change", onChange);
    } else if (mq.addListener) {
      mq.addListener(onChange);
    }
  }

  function bindBrandHome() {
    const brand = document.querySelector(".xm-brand");
    const logo = document.querySelector("a.xm-logo");
    if (logo) {
      logo.setAttribute("href", deskHome());
      logo.setAttribute("title", isHrDesk() ? "回到智能人事" : "回到首页");
    }
    if (!brand || brand.dataset.homeBound === "1") {
      return;
    }
    brand.dataset.homeBound = "1";
    brand.setAttribute("title", isHrDesk() ? "回到智能人事" : "回到首页");
    brand.addEventListener("click", function (event) {
      if (event.target.closest(".xm-collapse")) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) {
        return;
      }
      event.preventDefault();
      goHomeRefresh();
    });
  }

  function go(href, push, workQuery = "") {
    if (!allowSiteRoute(href, "enter")) {
      if (normalize(href) !== "/me") go("/me", push);
      return;
    }
    if (normalize(href) === "/notices") {
      window.__xmOrgPane = "notices";
      href = "/people";
    }
    const key = normalize(href);
    if (!allowDeskRoute(key)) {
      go(deskHome(), push);
      return;
    }
    if (PARENT_HOME[key]) {
      const children = (items.find(function (item) { return item.href === key; }) || {}).children || [];
      const first = children.find(function (item) { return allowSiteRoute(item.href, "enter"); });
      go(first ? first.href : "/me", push);
      return;
    }
    if (key === "/") {
      window.location.replace(deskHome());
      return;
    }
    const which = centerOfPath(key);
    if (which && !allowCenter(which)) {
      const fallback = homeForOrg();
      if (normalize(fallback) !== key) {
        go(fallback, push);
      }
      return;
    }
    if (!MODULES[key]) {
      window.location.assign(key);
      return;
    }
    if (push !== false) {
      history.pushState(
        { xm: key },
        "",
        key === "/people" && window.__xmOrgPane === "notices" ? "/people?pane=notices" : key === "/work" ? key + workQuery : key
      );
    }
    setPhoneNav(false);
    current = key;
    openTab(key);
    paintActive(key);
    showPane(key);
    if (key === "/releases") {
      ensureReleasesCss();
    }
    function openOrgNoticesTab() {
      if (key !== "/people" || window.__xmOrgPane !== "notices") {
        return;
      }
      const tab = document.querySelector('.org-tab[data-pane="notices"]');
      if (tab) {
        tab.click();
      }
      window.__xmOrgPane = "";
    }
    const root = paneFor(key, true) || contentRoot();
    if (alreadyMounted(root, key)) {
      ensureMeHardReload();
      refreshQueueBadge();
      openOrgNoticesTab();
      return;
    }
    loadModuleScript(key).then(function () {
      mountRoute(key);
      window.setTimeout(openOrgNoticesTab, 0);
    });
    refreshQueueBadge();
    paintWatermark(currentStaffUser() || bootUser());
  }
  window.__xmGo = go;

  window.__xmOpenWorkFromDesktop = function (path) {
    if (!window.XmDesktop || !allowSiteRoute("/work", "enter") || !allowDeskRoute("/work")) return false;
    let target;
    try { target = new URL(path, window.location.origin); } catch { return false; }
    if (target.origin !== window.location.origin || target.pathname !== "/work" || target.username || target.password) return false;
    const pane = paneFor("/work", false);
    if (pane?.querySelector('dialog[open] form')) return "editing";
    if (target.search || (current === "/work" && window.location.search)) disposePane("/work");
    go("/work", true, target.search);
    return true;
  };

  function openNotice(id) {
    window.__xmOrgPane = "notices";
    go("/people");
    if (!id) {
      return;
    }
    window.setTimeout(function () {
      const row = document.querySelector('.notice-row[data-id="' + id + '"]');
      if (row) {
        row.click();
      }
    }, 400);
  }

  function escapeNotice(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function noticeDetail(item) {
    const title = String((item && item.title) || "").replace(/\s+/g, " ").trim();
    const detail = String((item && (item.body || item.summary)) || "")
      .replace(/\s+/g, " ")
      .trim();
    if (title && detail && detail !== title) {
      return title + "：" + detail;
    }
    return title || detail || "公告";
  }

  let noticeRotateTimer = 0;
  let noticeRotateIndex = 0;
  let noticeRotateItems = [];

  function ensureImportantNoticeCss() {
    if (document.getElementById("xm-notice-important-css")) {
      return;
    }
    const style = document.createElement("style");
    style.id = "xm-notice-important-css";
    style.textContent =
      ".xm-notice-link.is-important{color:#cf1322!important;font-weight:600;}" +
      ".xm-notice-link.is-important:hover{color:#a8071a!important;}" +
      ".xm-notice-dialog.is-important h2,.xm-notice-dialog.is-important .xm-notice-pop-lead{color:#cf1322;}";
    document.head.appendChild(style);
  }

  function markNoticeImportant(el, item) {
    if (!el) {
      return;
    }
    el.classList.toggle("is-important", !!(item && item.level === "important"));
  }

  function stopNoticeRotate() {
    if (noticeRotateTimer) {
      window.clearInterval(noticeRotateTimer);
      noticeRotateTimer = 0;
    }
  }

  function paintNoticeSlide(bar) {
    const item = noticeRotateItems[noticeRotateIndex];
    const link = bar && bar.querySelector(".xm-notice-link");
    if (!item || !link) {
      return;
    }
    link.setAttribute("data-notice-id", item.id);
    link.textContent = noticeDetail(item);
    markNoticeImportant(link, item);
  }

  function fillNoticeBar(items) {
    const bar = document.getElementById("xm-notice-bar");
    if (!bar) {
      return;
    }
    stopNoticeRotate();
    const list = (items || []).filter(function (item) {
      return item && item.id;
    });
    noticeRotateItems = list;
    noticeRotateIndex = 0;
    if (!list.length) {
      bar.hidden = true;
      bar.removeAttribute("data-xm-notice-count");
      return;
    }
    const first = list[0];
    bar.hidden = false;
    bar.setAttribute("data-xm-notice-count", String(list.length));
    ensureImportantNoticeCss();
    bar.innerHTML =
      '<span class="xm-notice-kicker">公告栏</span>' +
      '<div class="xm-notice-track-wrap">' +
      '<div class="xm-notice-track is-static">' +
      '<button type="button" class="xm-notice-link' +
      (first.level === "important" ? " is-important" : "") +
      '" data-notice-id="' +
      escapeNotice(first.id) +
      '">' +
      escapeNotice(noticeDetail(first)) +
      "</button></div></div>" +
      '<button type="button" class="xm-notice-more" data-notice-id="">全部公告</button>';
    if (list.length > 1) {
      noticeRotateTimer = window.setInterval(function () {
        if (bar.matches(":hover")) {
          return;
        }
        noticeRotateIndex = (noticeRotateIndex + 1) % noticeRotateItems.length;
        paintNoticeSlide(bar);
      }, 6000);
    }
  }

  function ensureNoticeBar() {
    const main = document.querySelector(".xm-main");
    const topbar = document.querySelector(".xm-topbar");
    if (!main || !topbar) {
      return;
    }
    let bar = document.getElementById("xm-notice-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "xm-notice-bar";
      bar.className = "xm-notice-bar";
      bar.hidden = true;
      if (topbar.nextSibling) {
        main.insertBefore(bar, topbar.nextSibling);
      } else {
        main.appendChild(bar);
      }
      bar.addEventListener("click", function (event) {
        const btn = event.target.closest("[data-notice-id]");
        if (!btn) {
          return;
        }
        openNotice(btn.getAttribute("data-notice-id"));
      });
    }
    fetch("/api/notices/banner", { credentials: "same-origin" })
      .then(function (res) {
        return res.ok ? res.json() : { items: [] };
      })
      .then(function (data) {
        fillNoticeBar(data.items || []);
      })
      .catch(function () {
        fillNoticeBar([]);
      });
  }

  function closeNoticePopup() {
    const mask = document.getElementById("xm-notice-mask");
    if (mask) {
      mask.remove();
    }
  }

  function relaxNoticeForPeople() {
    closeNoticePopup();
  }

  function watchNoticeMask() {
    document.documentElement.setAttribute("data-xm-notice-watch", "1");
  }

  function showNoticePopup(item) {
    if (!item || !item.id || document.getElementById("xm-notice-mask")) {
      return;
    }
    try {
      if (sessionStorage.getItem("xm-notice-popup") === item.id) {
        return;
      }
    } catch (_err) {
      /* ignore */
    }
    const mask = document.createElement("div");
    mask.id = "xm-notice-mask";
    mask.className = "xm-notice-mask";
    mask.innerHTML =
      '<div class="xm-notice-dialog' +
      (item.level === "important" ? " is-important" : "") +
      '" role="dialog" aria-labelledby="xm-notice-pop-title">' +
      '<p class="xm-notice-kicker">登录提醒</p>' +
      '<h2 id="xm-notice-pop-title"></h2>' +
      '<p class="xm-notice-pop-lead"></p>' +
      '<div class="xm-notice-pop-actions">' +
      '<button type="button" class="xm-notice-pop-close">稍后再看</button>' +
      '<button type="button" class="xm-notice-pop-open">查看公告</button></div></div>';
    mask.querySelector("#xm-notice-pop-title").textContent = item.title || "公告";
    mask.querySelector(".xm-notice-pop-lead").textContent = item.summary || item.body || "";
    mask.querySelector(".xm-notice-pop-close").addEventListener("click", function () {
      try {
        sessionStorage.setItem("xm-notice-popup", item.id);
      } catch (_err) {
        /* ignore */
      }
      closeNoticePopup();
    });
    mask.querySelector(".xm-notice-pop-open").addEventListener("click", function () {
      try {
        sessionStorage.setItem("xm-notice-popup", item.id);
      } catch (_err2) {
        /* ignore */
      }
      closeNoticePopup();
      openNotice(item.id);
    });
    mask.addEventListener("click", function (event) {
      if (event.target === mask) {
        closeNoticePopup();
      }
    });
    ensureImportantNoticeCss();
    document.body.appendChild(mask);
  }

  function bootNoticePopup() {
    fetch("/api/notices/popup", { credentials: "same-origin" })
      .then(function (res) {
        return res.ok ? res.json() : {};
      })
      .then(function (data) {
        if (data && data.item) {
          showNoticePopup(data.item);
        }
      })
      .catch(function () {});
  }

  function bindParents(scope) {
    const parents = scope.querySelectorAll(".xm-menu-parent");
    Array.prototype.forEach.call(parents, function (btn) {
      if (btn.dataset.navFast === "1") {
        return;
      }
      btn.dataset.navFast = "1";
      btn.addEventListener("click", function (event) {
        event.preventDefault();
        const group = btn.closest(".xm-menu-group");
        if (!group) {
          return;
        }
        if (document.documentElement.classList.contains("xm-collapsed")) {
          applyCollapsed(false);
          persistPrefsSoon();
          group.classList.add("is-open");
          btn.setAttribute("aria-expanded", "true");
          return;
        }
        const next = !group.classList.contains("is-open");
        group.classList.toggle("is-open", next);
        btn.setAttribute("aria-expanded", next ? "true" : "false");
      });
    });
  }

  function bindMenu(root) {
    const scope = root || document;
    bindMenuHighlight();
    bindParents(scope);
    const links = scope.querySelectorAll(".xm-menu a[href], a.xm-username[href]");
    Array.prototype.forEach.call(links, function (anchor) {
      if (anchor.dataset.navFast === "1") {
        return;
      }
      anchor.dataset.navFast = "1";
      const href = normalize(anchor.getAttribute("href"));
      anchor.addEventListener("click", function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) {
          return;
        }
        if (isActive(href)) {
          event.preventDefault();
          const pane = paneFor(href, false);
          const shown = pane && pane.classList.contains("is-active") && !pane.hidden;
          if (!shown) {
            go(href, false);
            return;
          }
          if (href === deskHome() && (href === "/home" ? homePaneEmpty() : true)) {
            goHomeRefresh();
          }
          return;
        }
        if (href === "/" || !MODULES[href]) {
          return;
        }
        event.preventDefault();
        go(href);
      });
    });
  }

  function chinaNow() {
    return new Date().toLocaleString("zh-CN", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
  }

  function styleSwitchHtml() {
    return (
      '<div class="xm-styles" role="group" aria-label="页面风格">' +
      '<button type="button" data-xm-style="light" title="正常蓝色">蓝</button>' +
      '<button type="button" data-xm-style="dark" title="晚上黑色">夜</button>' +
      '<button type="button" data-xm-style="pink" title="甄选粉">粉</button>' +
      "</div>"
    );
  }

  function readTheme() {
    const raw = bootPrefs().theme;
    if (raw === "dark" || raw === "pink" || raw === "light") {
      return raw;
    }
    return "light";
  }

  function applyTheme(theme, save) {
    const next = theme === "dark" || theme === "pink" ? theme : "light";
    document.documentElement.setAttribute("data-theme", next);
    document.documentElement.style.colorScheme = next === "dark" ? "dark" : "light";
    const user = bootUser();
    if (!user.prefs || typeof user.prefs !== "object") {
      user.prefs = {};
    }
    user.prefs.theme = next;
    window.__xmBootUser = user;
    Array.prototype.forEach.call(document.querySelectorAll("[data-xm-style]"), function (btn) {
      btn.classList.toggle("is-on", btn.getAttribute("data-xm-style") === next);
    });
    if (save) {
      persistPrefsSoon();
    }
  }

  function tickClock() {
    const dateEl = document.getElementById("xm-date");
    if (!dateEl) {
      return;
    }
    const now = new Date();
    dateEl.dateTime = now.toISOString();
    dateEl.textContent = chinaNow();
  }

  function startClock() {
    tickClock();
    if (window.__xmClock) {
      clearInterval(window.__xmClock);
    }
    window.__xmClock = setInterval(tickClock, 1000);
  }

  function ensureUserTools() {
    const topbar = document.querySelector(".xm-topbar");
    if (!topbar) {
      return;
    }
    let user = topbar.querySelector(".xm-user");
    if (!user) {
      user = document.createElement("div");
      user.className = "xm-user";
      topbar.appendChild(user);
    }
    if (!user.querySelector(".xm-styles")) {
      user.insertAdjacentHTML("afterbegin", styleSwitchHtml());
    }
    if (!document.getElementById("xm-date")) {
      const date = document.createElement("time");
      date.className = "xm-date";
      date.id = "xm-date";
      const styles = user.querySelector(".xm-styles");
      if (styles && styles.nextSibling) {
        user.insertBefore(date, styles.nextSibling);
      } else {
        user.appendChild(date);
      }
    }
    if (!installedApp && !document.getElementById("xm-refresh")) {
      const refresh = document.createElement("button");
      refresh.type = "button";
      refresh.className = "xm-refresh";
      refresh.id = "xm-refresh";
      labelRefreshButton(refresh);
      const dateEl = document.getElementById("xm-date");
      if (dateEl && dateEl.nextSibling) {
        user.insertBefore(refresh, dateEl.nextSibling);
      } else {
        user.insertBefore(refresh, user.firstChild ? user.firstChild.nextSibling : null);
      }
    }
    let name = document.getElementById("xm-username");
    if (!name) {
      name = document.createElement("a");
      name.id = "xm-username";
      name.className = "xm-username";
      name.href = "/me";
      name.textContent = "用户";
      user.appendChild(name);
    } else if (name.tagName !== "A") {
      const link = document.createElement("a");
      link.id = "xm-username";
      link.className = "xm-username";
      link.href = "/me";
      link.textContent = name.textContent || "用户";
      name.replaceWith(link);
    } else {
      name.href = "/me";
    }
    labelRefreshButton(document.getElementById("xm-refresh"));
  }

  function applyCollapsed(collapsed) {
    document.documentElement.classList.toggle("xm-collapsed", collapsed);
    const btn = document.getElementById("xm-collapse");
    if (btn) {
      btn.hidden = false;
      btn.textContent = collapsed ? "›" : "‹";
      btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      btn.setAttribute("aria-label", collapsed ? "展开侧栏" : "折叠侧栏");
    }
  }

  function rememberStaffUser(user, userLabel) {
    const prev = window.__xmBootUser && typeof window.__xmBootUser === "object" ? window.__xmBootUser : null;
    const locked = loginMark || (prev ? String(prev.displayName || prev.username || "").trim() : "");
    if (user && (user.username || user.displayName || user.name)) {
      const next = Object.assign({}, prev || {}, user);
      if (locked) {
        next.displayName = (prev && prev.displayName) || locked;
        next.username = (prev && prev.username) || locked;
      }
      window.__xmBootUser = next;
      return;
    }
    if (userLabel && !window.__xmBootUser) {
      window.__xmBootUser = { username: userLabel, displayName: userLabel };
    }
  }

  function relinkSider() {
    const collapseBtn = document.getElementById("xm-collapse");
    if (collapseBtn && !collapseBtn.dataset.bound) {
      collapseBtn.dataset.bound = "1";
      collapseBtn.addEventListener("click", function () {
        const next = !document.documentElement.classList.contains("xm-collapsed");
        applyCollapsed(next);
        persistPrefsSoon();
      });
    }
    const logoutBtn = document.getElementById("xm-logout");
    if (logoutBtn && !logoutBtn.dataset.bound) {
      logoutBtn.dataset.bound = "1";
      logoutBtn.addEventListener("click", function () {
        clearWatermark();
        clearOpenTabs();
        fetch("/api/auth/logout", {
          method: "POST",
          credentials: "same-origin",
          headers: { Accept: "application/json" }
        }).finally(function () {
          window.location.replace("/login?out=1");
        });
      });
    }
    applyCollapsed(bootPrefs().siderCollapsed === true);
    bindBrandHome();
    bindMenu(document);
    pinHomeTab();
  }

  function applyScopeUser(user, force) {
    if (!user || !(user.username || user.displayName || user.name)) {
      return;
    }
    const nextUser = Object.assign({}, user);
    if (personLooksHr(nextUser) && !canSeeStaffNav(nextUser)) {
      nextUser.desk = "hr";
    }
    rememberStaffUser(nextUser);
    paintWatermark(nextUser);
    const next = scopeSignature(nextUser);
    const changed = Boolean(scopeKey && next !== scopeKey);
    const revision = String(nextUser.siteAcl && nextUser.siteAcl.revision || "");
    if (next !== scopeKey || revision !== organizationRevision) {
      invalidateCenterScope();
    }
    organizationRevision = revision;
    if (!force && next === scopeKey) {
      return;
    }
    scopeKey = next;
    const flags = orgFlagsFromUser(nextUser);
    orgFlags = { shen: flags.shen, han: flags.han, known: flags.known, resolved: true };
    paintSider();
    relinkSider();
    ensureOpenTabs();
    paintTabs();
    if (changed && !force) {
      // Clear mounted module snapshots, including revoked pages and old teams.
      window.location.reload();
      return;
    }
    if (isHrDesk(nextUser) && !allowDeskRoute(current)) {
      go(deskHome(nextUser));
    }
  }

  let scopeRequestPending = false;
  function readScopeMe() {
    if (scopeRequestPending || document.hidden) return;
    scopeRequestPending = true;
    fetch("/api/auth/me", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000)
    })
      .then(function (res) {
        if (res.status === 401) {
          clearWatermark();
          window.location.replace("/login");
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then(function (payload) {
        if (!payload) {
          return;
        }
        const user = payload.user || payload;
        applyScopeUser(user);
      })
      .catch(function () {
        /* keep current sider */
      })
      .finally(function () {
        scopeRequestPending = false;
      });
  }

  function watchScope() {
    if (window.__xmScopeWatch) {
      return;
    }
    window.__xmScopeWatch = 1;
    setInterval(function () {
      if (document.visibilityState === "visible") {
        readScopeMe();
      }
    }, 10000);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") {
        readScopeMe();
      }
    });
    window.addEventListener("focus", readScopeMe);
  }

  function applyStaffNav(user) {
    applyScopeUser(user);
  }

  function ensureOrgNavCss() {
    if (document.getElementById("xm-org-nav-css")) {
      return;
    }
    const style = document.createElement("style");
    style.id = "xm-org-nav-css";
    style.textContent =
      'html[data-xm-org-pending] .xm-menu-group[data-xm-group="/shen"],' +
      'html[data-xm-org-pending] .xm-menu-group[data-xm-group="/han"]{display:none!important}';
    document.documentElement.appendChild(style);
  }

  function centerOfPath(href) {
    const key = normalize(href);
    if (key === "/shen" || key.indexOf("/shen/") === 0) {
      return "shen";
    }
    if (key === "/han" || key.indexOf("/han/") === 0) {
      return "han";
    }
    return "";
  }

  function homeForOrg() {
    if (isHrDesk()) {
      return "/hr";
    }
    if (orgFlags.shen && !orgFlags.han) {
      return "/shen/new-products";
    }
    if (orgFlags.han && !orgFlags.shen) {
      return "/han/new-products";
    }
    return "/home";
  }

  function allowCenter(which) {
    if (currentStaffUser()?.siteAcl?.configured) return allowSiteRoute("/" + which, "enter");
    if (!which) {
      return true;
    }
    if (!orgFlags.resolved && !orgFlags.known) {
      return true;
    }
    return !!orgFlags[which];
  }

  function applyOrgNav(flags) {
    ensureOrgNavCss();
    if (flags) {
      orgFlags = flags;
    }
    const user = currentStaffUser();
    if (canSeeStaffNav(user)) {
      document.documentElement.removeAttribute("data-xm-org-pending");
      orgFlags = { shen: true, han: true, known: true, resolved: true };
      return;
    }
    if (!orgFlags.resolved && !orgFlags.known) {
      document.documentElement.setAttribute("data-xm-org-pending", "1");
    } else {
      document.documentElement.removeAttribute("data-xm-org-pending");
    }
    paintSider();
    relinkSider();
    const here = centerOfPath(current);
    if (orgFlags.resolved && here && !orgFlags[here] && typeof window.__xmGo === "function") {
      window.__xmGo(homeForOrg());
    }
  }

  function loadOrgAndApply(user) {
    if (user && user.siteAcl && user.siteAcl.configured) {
      applyScopeUser(user);
      return;
    }
    if (canSeeStaffNav(user)) {
      applyOrgNav({ shen: true, han: true, known: true, resolved: true });
      return;
    }
    const quick = orgFlagsFromUser(user);
    applyOrgNav({
      shen: quick.shen,
      han: quick.han,
      known: quick.known,
      resolved: quick.known
    });
    if (window.__xmOrgLoaded) {
      return;
    }
    window.__xmOrgLoaded = 1;
    fetch("/api/people", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (data) {
        const list = (data && data.people) || [];
        const names = [user && user.username, user && user.displayName, user && user.name];
        let row = null;
        for (let i = 0; i < list.length; i += 1) {
          const person = list[i] || {};
          if (names.indexOf(person.username) >= 0 || names.indexOf(person.name) >= 0) {
            row = {
              center: person.center,
              department: person.department,
              lineManager: person.lineManager,
              director: person.director,
              managerName: person.managerName,
              board: person.board,
              role: person.role,
              visibleShops: person.visibleShops
            };
            break;
          }
        }
        const merged = Object.assign({}, user || {}, row || {});
        if (personLooksHr(merged) && !canSeeStaffNav(merged)) {
          merged.desk = "hr";
        }
        applyScopeUser(merged, true);
        if (canSeeStaffNav(merged)) {
          applyOrgNav({ shen: true, han: true, known: true, resolved: true });
          return;
        }
        const next = orgFlagsFromUser(merged);
        applyOrgNav({
          shen: next.shen,
          han: next.han,
          known: Boolean(next.known || row),
          resolved: true
        });
      })
      .catch(function () {
        applyOrgNav({ shen: false, han: false, known: true, resolved: true });
      });
  }

  function syncSiderChildren() {
    items.forEach(function (item) {
      if (!item.children || !item.children.length) {
        return;
      }
      const group = document.querySelector('.xm-menu-group[data-xm-group="' + item.href + '"]');
      if (!group) {
        return;
      }
      const sub = group.querySelector(".xm-submenu");
      if (!sub) {
        return;
      }
      let last = null;
      item.children.forEach(function (child) {
        let link =
          sub.querySelector('a[href="' + child.href + '"]') ||
          (child.href === "/shen/recharge-rules"
            ? sub.querySelector('a[href="/shen/recharge-rules/index.html"]')
            : null);
        if (!allowSiteRoute(child.href, "see")) {
          if (link) link.remove();
          return;
        }
        if (!link) {
          const wrap = document.createElement("div");
          wrap.innerHTML = itemHtml(child, "xm-menu-child");
          link = wrap.firstElementChild;
          if (last && last.nextSibling) {
            sub.insertBefore(link, last.nextSibling);
          } else if (last) {
            sub.appendChild(link);
          } else {
            sub.insertBefore(link, sub.firstChild);
          }
        }
        if (child.attrs) {
          Object.keys(child.attrs).forEach(function (key) {
            link.setAttribute(key, child.attrs[key]);
          });
        }
        last = link;
      });
    });
  }

  function bindChrome(userLabel, user) {
    rememberStaffUser(user, userLabel);
    applyStaffNav(currentStaffUser());
    loadOrgAndApply(currentStaffUser());
    syncSiderChildren();
    ensureUserTools();
    const nameEl = document.getElementById("xm-username");
    if (nameEl && userLabel) {
      nameEl.textContent = userLabel;
    }
    applyTheme(readTheme(), false);
    startClock();
    const styleBox = document.querySelector(".xm-styles");
    if (styleBox && !styleBox.dataset.bound) {
      styleBox.dataset.bound = "1";
      styleBox.addEventListener("click", function (ev) {
        const btn = ev.target.closest("[data-xm-style]");
        if (!btn) {
          return;
        }
        applyTheme(btn.getAttribute("data-xm-style"), true);
      });
    }
    const refreshBtn = document.getElementById("xm-refresh");
    if (!installedApp && refreshBtn && !refreshBtn.dataset.bound) {
      refreshBtn.dataset.bound = "1";
      refreshBtn.addEventListener("click", function () {
        hardReload();
      });
    }
    const collapseBtn = document.getElementById("xm-collapse");
    if (collapseBtn && !collapseBtn.dataset.bound) {
      collapseBtn.dataset.bound = "1";
      collapseBtn.addEventListener("click", function () {
        const next = !document.documentElement.classList.contains("xm-collapsed");
        applyCollapsed(next);
        persistPrefsSoon();
      });
    }
    const logoutBtn = document.getElementById("xm-logout");
    if (logoutBtn && !logoutBtn.dataset.bound) {
      logoutBtn.dataset.bound = "1";
      logoutBtn.addEventListener("click", function () {
        clearWatermark();
        clearOpenTabs();
        fetch("/api/auth/logout", {
          method: "POST",
          credentials: "same-origin",
          headers: { Accept: "application/json" }
        }).finally(function () {
          window.location.replace("/login?out=1");
        });
      });
    }
    applyCollapsed(bootPrefs().siderCollapsed === true);
    bindBrandHome();
    bindMenu(document);
    paintWatermark(user || currentStaffUser() || bootUser());
    ensurePhoneChrome();
    watchHomeAiDiag();
    ensureWorkspace();
    watchTabBar();
    startQueueWatch();
    ensureNoticeBar();
    watchNoticeMask();
    bootNoticePopup();
  }

  function mountShell(boot) {
    const label = boot?.displayName || boot?.username;
    if (document.querySelector(".xm-shell")) {
      document.body.classList.add("xm-app");
      bindChrome(label, boot);
      return;
    }

    const existingSider = document.querySelector(".xm-sider");
    const shell = document.createElement("div");
    shell.className = "xm-shell";
    shell.innerHTML =
      '<div class="xm-main">' +
      '<header class="xm-topbar">' +
      '<div class="xm-tabs" role="tablist" aria-label="页签">' +
      tabButtonHtml(current, true) +
      "</div>" +
      '<div class="xm-user">' +
      styleSwitchHtml() +
      '<time class="xm-date" id="xm-date"></time>' +
      (installedApp ? "" : '<button type="button" class="xm-refresh" id="xm-refresh" title="绕过缓存重新加载本页" aria-label="强制刷新">强制刷新</button>') +
      '<a class="xm-username" id="xm-username" href="/me">用户</a>' +
      "</div></header>" +
      '<div class="xm-workspace"><div class="xm-content xm-pane is-active" id="xm-content" data-xm-href="' +
      current +
      '"></div></div></div>';

    if (existingSider) {
      shell.insertBefore(existingSider, shell.firstChild);
    } else {
      const sider = document.createElement("aside");
      sider.className = "xm-sider";
      sider.setAttribute("aria-label", "侧栏导航");
      sider.innerHTML = siderHtml();
      shell.insertBefore(sider, shell.firstChild);
    }

    const content = shell.querySelector("#xm-content");
    const leftovers = [];
    Array.prototype.slice.call(document.body.childNodes).forEach(function (node) {
      if (node === shell) {
        return;
      }
      if (node.id === "site-nav") {
        return;
      }
      if (node.classList && node.classList.contains("xm-sider")) {
        return;
      }
      if (node.tagName === "SCRIPT") {
        return;
      }
      leftovers.push(node);
    });
    leftovers.forEach(function (node) {
      content.appendChild(node);
    });
    const mount = document.getElementById("site-nav");
    if (mount) {
      mount.remove();
    }
    document.body.insertBefore(shell, document.body.firstChild);
    document.body.classList.add("xm-app");
    bindChrome(label, boot);
  }

  function paintNow() {
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", paintNow);
      return;
    }
    const boot = window.__xmBootUser;
    mountShell(boot);
    paintWatermark(boot);
    watchScope();
    if (!boot?.username || !boot.siteAcl) readScopeMe();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", bootCurrentModule);
    } else {
      bootCurrentModule();
    }
  }

  window.addEventListener("popstate", function () {
    const href = normalize(window.location.pathname);
    if (href === "/") {
      window.location.replace(deskHome());
      return;
    }
    go(href, false);
  });

  paintNow();
  if (installedApp) {
    window.__xmApplySiteRelease = hardReload;
    const script = document.createElement("script");
    script.src = "/shared/app/app-release.js";
    script.defer = true;
    document.head.appendChild(script);
  }
})();

/* xm-glass-app-loader: appearance and installation only; business shell stays above. */
(function(){var s=document.createElement("script");s.src="/shared/app/app-experience.js?v=windows-install-20261205-1";s.async=true;document.head.appendChild(s);})();
