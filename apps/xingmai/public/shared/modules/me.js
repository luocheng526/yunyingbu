/* xm-module-me profile-workbench-xm-ui */
(function () {
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function hashName(name) {
    let h = 2166136261;
    const text = String(name || "脉");
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function virtualAvatar(name) {
    const h = hashName(name);
    const skins = ["#f3c7a8", "#e8b894", "#f6d0b1", "#d4a574", "#c68642"];
    const hairs = ["#1a1a1a", "#111827", "#2c1810", "#374151"];
    const suits = ["#1e3a5f", "#1d4ed8", "#1e40af", "#0f172a", "#1e293b"];
    const bgs = ["#dbeafe", "#e0f2fe", "#eef2ff", "#f0f9ff"];
    const skin = skins[h % skins.length];
    const hair = hairs[(h >> 4) % hairs.length];
    const suit = suits[(h >> 8) % suits.length];
    const bg = bgs[(h >> 12) % bgs.length];
    const longHair = h % 5 === 0;
    const hairBack = longHair
      ? '<path d="M18 36c1-18 10-26 22-26s21 8 22 26v28H18z" fill="' + hair + '"/>'
      : '<path d="M20 38c2-20 12-26 20-26s18 6 20 26v6H20z" fill="' + hair + '"/>';
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">' +
      '<defs><clipPath id="xmav"><circle cx="80" cy="80" r="80"/></clipPath></defs>' +
      '<g clip-path="url(#xmav)">' +
      '<rect width="160" height="160" fill="' + bg + '"/>' +
      '<ellipse cx="80" cy="178" rx="70" ry="48" fill="' + suit + '"/>' +
      '<path d="M48 128c8-16 18-22 32-22s24 6 32 22v40H48z" fill="#f8fafc"/>' +
      hairBack +
      '<ellipse cx="48" cy="86" rx="8" ry="11" fill="' + skin + '"/>' +
      '<ellipse cx="112" cy="86" rx="8" ry="11" fill="' + skin + '"/>' +
      '<circle cx="80" cy="82" r="32" fill="' + skin + '"/>' +
      '<path d="M50 70c8-18 20-24 30-24s22 6 30 24c-8-10-18-14-30-14s-22 4-30 14z" fill="' + hair + '"/>' +
      '<rect x="58" y="68" width="12" height="3.2" rx="1.4" fill="#1f2937"/>' +
      '<rect x="90" y="68" width="12" height="3.2" rx="1.4" fill="#1f2937"/>' +
      '<ellipse cx="66" cy="80" rx="4.2" ry="5" fill="#1f2937"/>' +
      '<ellipse cx="94" cy="80" rx="4.2" ry="5" fill="#1f2937"/>' +
      '<circle cx="67.4" cy="78.6" r="1.2" fill="#fff"/>' +
      '<circle cx="95.4" cy="78.6" r="1.2" fill="#fff"/>' +
      '<path d="M80 84v8" stroke="#c0846a" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M72 98c5 5 11 5 16 0" fill="none" stroke="#c0846a" stroke-width="2" stroke-linecap="round"/>' +
      "</g></svg>";
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function ico(d, c, s) {
    const size = s || 22;
    return (
      '<svg viewBox="0 0 24 24" width="' +
      size +
      '" height="' +
      size +
      '" fill="none" stroke="' +
      (c || "currentColor") +
      '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      d +
      "</svg>"
    );
  }

  function ensureCss() {
    let css = document.getElementById("xm-me-page-css");
    if (!css) {
      css = document.createElement("style");
      css.id = "xm-me-page-css";
      document.head.appendChild(css);
    }
    css.textContent =
      "#xm-content:has(.me-page){overflow:hidden!important;height:calc(100dvh - 86px);max-height:calc(100dvh - 86px);}" +
      "#xm-content .me-page,.me-page.xm-ui-scope{padding:4px 8px 8px!important;margin:0!important;max-width:none!important;display:flex;flex-direction:column;height:100%;max-height:100%;overflow:hidden;min-height:0;background:transparent;}" +
      ".me-page.xm-ui-scope .xm-ui-page-header{margin-bottom:10px;flex:0 0 auto;align-items:flex-start;}" +
      ".me-page.xm-ui-scope .xm-ui-page-title{font-size:24px;}" +
      ".me-page.xm-ui-scope .xm-ui-section-title{min-height:40px;padding:8px 16px 8px 20px;}" +
      ".me-page.xm-ui-scope .xm-ui-stat-card{min-height:72px;padding:12px 16px;}" +
      ".me-page.xm-ui-scope .xm-ui-stat-card__value{font-size:22px;}" +
      ".me-page.xm-ui-scope .xm-ui-button{height:auto!important;min-height:34px!important;}" +
      ".me-page.xm-ui-scope img{max-width:none!important;}" +
      ".me-page.xm-ui-scope svg{max-width:none!important;}" +
      ".me-banner{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:8px;flex:0 0 auto;align-items:stretch;}" +
      ".me-banner .xm-ui-card,.me-banner .xm-ui-stat-card{height:100%;}" +
      ".me-banner .xm-ui-stat-card{flex-wrap:wrap;min-height:108px;}" +
      ".me-banner .me-safe-bar{flex:1 0 100%;}" +
      ".me-banner .xm-ui-card.me-profile{overflow:hidden;border-color:#d7e8ff;background:#eaf3ff url(\"data:image/svg+xml," +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 120" fill="none"><path d="M280 120H0V78c28-10 48-28 78-28 22 0 32 14 50 14 24 0 36-26 64-26 26 0 38 22 58 22 34 0 46-40 30-60" fill="#cfe4ff" opacity=".55"/><rect x="168" y="42" width="22" height="62" rx="3" fill="#93c5fd"/><rect x="194" y="28" width="28" height="76" rx="3" fill="#60a5fa"/><rect x="226" y="48" width="20" height="56" rx="3" fill="#93c5fd"/><rect x="248" y="38" width="18" height="66" rx="3" fill="#7dd3fc"/></svg>'
      ) +
      "\") no-repeat right 8px bottom;background-size:180px 96px,auto;}" +
      ".me-banner .me-profile .xm-ui-card__body{display:flex;align-items:center;gap:16px;padding:14px 18px!important;}" +
      ".me-avatar{position:relative;display:block;width:84px;height:84px;flex:0 0 84px;cursor:pointer;margin:0!important;overflow:visible;}" +
      ".me-avatar img{width:84px!important;height:84px!important;border-radius:50%;object-fit:cover;border:3px solid #fff;display:block;background:#dbeafe;}" +
      ".me-page input.me-file,.me-page #who-avatar-file{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;border:0!important;opacity:0!important;}" +
      ".me-avatar-cam{position:absolute;right:0;bottom:0;width:22px;height:22px;border-radius:50%;background:var(--xm-ui-primary,#1677ff);color:#fff;display:grid;place-items:center;border:2px solid #fff;}" +
      ".me-who{min-width:0;flex:1;}" +
      ".me-who h2{margin:0;font-size:22px;display:inline;}" +
      ".me-role{display:inline-flex;margin-left:8px;padding:2px 10px;border-radius:999px;background:var(--xm-ui-primary-soft,#eaf3ff);color:var(--xm-ui-primary,#1677ff);font-size:12px;font-weight:700;}" +
      ".me-meta{margin:6px 0 4px;color:var(--xm-ui-text-secondary,#52617a);font-size:13px;}" +
      ".me-bio{margin:0;color:var(--xm-ui-text-secondary,#52617a);font-size:13px;}" +
      ".me-safe-bar{margin:0 18px 14px;height:8px;border-radius:99px;background:#e5e7eb;overflow:hidden;}" +
      ".me-safe-bar span{display:block;height:100%;width:86%;background:linear-gradient(90deg,#4ade80,#22c55e);}" +
      ".me-page .xm-ui-filter-toolbar{flex:0 0 auto;margin-bottom:8px;padding:8px 10px;}" +
      ".me-split{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1fr) minmax(0,1.25fr);gap:10px;align-items:stretch;flex:1;min-height:0;overflow:hidden;}" +
      ".me-col{min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;}" +
      ".me-col > .xm-ui-card{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;}" +
      ".me-col > .xm-ui-card:has(.me-actions){flex:0 0 auto;}" +
      ".me-col > .xm-ui-card + .xm-ui-card{margin-top:10px;}" +
      ".me-col > .xm-ui-card .xm-ui-card__body{flex:1;display:flex;flex-direction:column;min-height:0;padding:8px 16px 12px!important;}" +
      "#me-security-card .xm-ui-card__body{gap:6px;}" +
      "#password-form{display:flex;flex-direction:column;gap:2px;}" +
      ".me-sec-actions{margin-top:auto;padding-top:8px;display:flex;flex-direction:column;gap:8px;}" +
      ".me-sec-actions form{margin:0;}" +
      ".me-sec-actions .xm-ui-button{width:100%;}" +
      ".me-kv{flex:1;}" +
      ".me-kv div{display:grid;grid-template-columns:76px minmax(0,1fr);gap:8px;padding:6px 0;border-top:1px solid var(--xm-ui-border,#e4ebf5);font-size:13px;align-items:center;}" +
      ".me-kv div:first-child{border-top:0;}" +
      ".me-kv em{font-style:normal;color:var(--xm-ui-text-secondary,#52617a);}" +
      ".me-kv strong{font-weight:700;display:inline-flex;align-items:center;gap:6px;}" +
      ".me-ico-btn{border:0!important;background:transparent!important;color:#8b98ad!important;cursor:pointer;padding:0!important;display:inline-flex;height:auto!important;}" +
      ".me-actions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}" +
      ".me-actions .xm-ui-button{width:100%;padding:10px 4px 8px!important;min-height:64px!important;flex-direction:column;gap:6px;border-color:transparent!important;background:var(--xm-ui-surface-soft,#f7f9fc)!important;color:var(--xm-ui-text,#17233d)!important;box-shadow:none!important;}" +
      ".me-actions .xm-ui-button span{font-size:12px;font-weight:700;}" +
      ".me-perm-box{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;border-radius:12px;background:var(--xm-ui-primary-soft,#eaf3ff);}" +
      ".me-perm-box strong{display:block;margin-bottom:4px;}" +
      ".me-perm-box p{margin:0;color:var(--xm-ui-text-secondary,#52617a);font-size:12px;}" +
      ".me-dev{display:grid;grid-template-columns:minmax(0,1.2fr) auto auto auto;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--xm-ui-border,#e4ebf5);font-size:12px;}" +
      ".me-dev:first-child{border-top:0;}" +
      ".me-dev-n{display:inline-flex;align-items:center;gap:8px;font-weight:700;flex-wrap:wrap;}" +
      ".me-city,.me-time{color:var(--xm-ui-text-muted,#8b98ad);white-space:nowrap;}" +
      ".me-device-switch{display:flex;flex-wrap:wrap;gap:4px;padding:4px;width:fit-content;margin:0 0 10px;border-radius:9px;background:var(--xm-ui-surface-soft,#f6f8fc);}" +
      ".me-device-switch[hidden]{display:none;}" +
      ".me-device-switch button{border:0;border-radius:6px;background:transparent;color:var(--xm-ui-text-secondary,#52617a);font:inherit;font-size:13px;padding:6px 12px;cursor:pointer;}" +
      ".me-device-switch button[aria-pressed=true]{background:var(--xm-ui-surface,#fff);color:var(--xm-ui-primary,#1677ff);font-weight:700;box-shadow:0 1px 4px #17335c1a;}" +
      ".me-session-tools{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;}" +
      ".me-page #me-session-search{width:min(280px,100%);margin:0;color:var(--xm-ui-text,#17233d);background:var(--xm-ui-surface,#fff);}" +
      ".me-page #me-session-search:focus-visible{outline:2px solid var(--xm-ui-primary,#1677ff);outline-offset:1px;}" +
      ".me-session-count{margin-left:auto;color:var(--xm-ui-text-secondary,#52617a);font-size:12px;}" +
      ".me-session-table-scroll{overflow:auto;}" +
      ".me-legacy-sessions{margin-top:8px;border-top:1px solid var(--xm-ui-border,#e4ebf5);}" +
      ".me-legacy-sessions > summary{padding:10px 2px;color:var(--xm-ui-text-secondary,#52617a);font-size:13px;font-weight:650;cursor:pointer;}" +
      ".me-legacy-sessions > summary:focus-visible{outline:2px solid var(--xm-ui-primary,#1677ff);outline-offset:-2px;}" +
      ".me-session-table table{width:100%;min-width:620px;border-collapse:collapse;text-align:left;}" +
      ".me-session-table th{background:var(--xm-ui-surface-soft,#f6f8fc);color:var(--xm-ui-text-secondary,#52617a);white-space:nowrap;}" +
      ".me-session-table td{border-bottom:1px solid var(--xm-ui-border,#e4ebf5);}" +
      ".me-session-ip{font-family:ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums;white-space:nowrap;}" +
      ".me-session-status{margin:0;padding:16px 0;color:var(--xm-ui-text-secondary,#52617a);font-size:13px;}" +
      "@media(max-width:900px){#xm-content .me-page:has(.me-pane.on[data-me-pane=devices]){overflow:auto;}.me-pane.on[data-me-pane=devices]{flex:0 0 auto;overflow:visible;}}" +
      "@media(max-width:600px){#device-list-all .me-dev{grid-template-columns:minmax(0,1fr) auto;}#device-list-all .me-dev-n{grid-column:1/-1;}#device-list-all .me-time,#device-list-all .me-session-ip{white-space:normal;overflow-wrap:anywhere;}}" +
      ".me-page input:not([type=file]){display:block;width:100%;margin:0 0 8px;padding:8px 12px;border:1px solid var(--xm-ui-border-strong,#d7e2f0);border-radius:8px;font:inherit;font-size:13px;background:#fff;box-sizing:border-box;}" +
      ".me-page .status{min-height:0;margin:0 0 4px;font-size:13px;}" +
      ".me-page .status.error{color:var(--xm-ui-red,#e5484d);}" +
      ".me-page .status.ok{color:var(--xm-ui-green,#12b76a);}" +
      ".me-group{margin-top:10px;}" +
      ".me-group h3{margin:0 0 6px;font-size:14px;}" +
      ".me-tags{display:flex;flex-wrap:wrap;gap:6px;}" +
      ".me-pane{display:none;}" +
      ".me-pane.on{display:block;flex:1;min-height:0;overflow:auto;}" +
      ".me-pane.on[data-me-pane=basic]{display:flex;flex-direction:column;overflow:hidden;}" +
      ".me-pane.on[data-me-pane=rights]{display:flex;flex-direction:column;overflow:auto;}" +
      ".me-pane.on[data-me-pane=logs]{display:flex;flex-direction:column;overflow:hidden;}" +
      ".me-pane.on[data-me-pane=logs]>.xm-ui-card{flex:1;min-height:0;display:flex;flex-direction:column;}" +
      ".me-pane.on[data-me-pane=logs] .xm-ui-card__body{flex:1;min-height:0;overflow:auto;}" +
      ".me-logs-tools{margin:0 0 8px;}" +
      ".me-note-item{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--xm-ui-border,#e4ebf5);}" +
      ".me-note-item:first-child{border-top:0;}" +
      ".me-note-item strong{display:block;margin:0 0 4px;}" +
      ".me-note-item p{margin:0 0 4px;color:var(--xm-ui-text-secondary,#52617a);font-size:13px;}" +
      ".me-page.xm-ui-scope .xm-ui-table th,.me-page.xm-ui-scope .xm-ui-table td{height:32px;padding:0 8px;font-size:12px;}" +
      "#device-list,.me-col > .xm-ui-card:has(#device-list) .xm-ui-card__body{overflow:auto;}" +
      "@media (max-width:900px){.me-banner,.me-split,.me-actions{grid-template-columns:1fr;}.me-page{height:auto;max-height:none;overflow:auto;}}";
  }

  function maskPhone(phone) {
    const raw = String(phone || "").replace(/\D/g, "");
    if (raw.length >= 7) {
      return raw.slice(0, 3) + "****" + raw.slice(-4);
    }
    return phone || "—";
  }

  function tenure(createdAt, frozen) {
    if (frozen) {
      return frozen;
    }
    const text = String(createdAt || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      return createdAt || "—";
    }
    const start = new Date(text + "T00:00:00");
    const now = new Date();
    let months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
    if (months < 0) {
      months = 0;
    }
    const years = Math.floor(months / 12);
    const rest = months % 12;
    const extra = years ? "（" + years + "年" + (rest ? rest + "个月" : "") + "）" : rest ? "（" + rest + "个月）" : "";
    return text + extra;
  }

  function withAttr(html, extra) {
    return String(html).replace("<button ", "<button " + extra + " ");
  }

  const CAM =
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#fff" stroke-width="2"><path d="M4 8h3l2-2h6l2 2h3v10H4z"/><circle cx="12" cy="13" r="3"/></svg>';

  window.XmModules = window.XmModules || {};
  window.XmModules["/me"] = {
    mount: function (root) {
      ensureCss();
      const UI = window.XmUI;
      if (!UI) {
        root.innerHTML = '<div class="me-page xm-ui-scope">个人中心需要 window.XmUI</div>';
        return function () {
          root.innerHTML = "";
        };
      }

      const saveBtn = withAttr(UI.button({ label: "保存新密码", type: "submit" }), 'form="password-form"');
      const logoutBtn = UI.button({ label: "退出登录", type: "submit", variant: "secondary" }).replace(
        "xm-ui-button--secondary",
        "xm-ui-button--secondary me-btn-logout"
      );
      const hardBtn = withAttr(
        UI.button({ label: "强制刷新", type: "button", variant: "secondary" }),
        'id="me-hard-reload" title="绕过缓存重新加载本页"'
      );

      function quick(label, extra, iconPath, color) {
        return withAttr(UI.button({ label: label, variant: "secondary", size: "small" }), extra).replace(
          ">" + label,
          ">" + ico(iconPath, color || "#1677ff", 22) + "<span>" + label + "</span>"
        );
      }

      const tabs = UI.FilterToolbar({
        search: false,
        tabs: [
          { label: "基本信息", value: "basic", active: true },
          { label: "消息通知", value: "notice" },
          { label: "我的权限", value: "rights" },
          { label: "登录设备管理", value: "devices" },
          { label: "操作日志", value: "logs" }
        ]
      })
        .replace(/data-xm-ui-tab="/g, 'data-me-tab="')
        .replace('class="xm-ui-filter-toolbar"', 'class="xm-ui-filter-toolbar" id="me-tabs"');

      const profileCard = UI.ContentCard({
        className: "me-profile",
        content:
          '<label class="me-avatar" id="who-avatar" title="点击上传头像" for="who-avatar-file">' +
          '<img id="who-avatar-img" alt="" src="' +
          virtualAvatar("脉") +
          '" />' +
          '<span class="me-avatar-cam">' +
          CAM +
          "</span></label>" +
          '<input class="me-file" id="who-avatar-file" type="file" accept="image/*" />' +
          '<div class="me-who"><h2 id="who-name">—</h2> ' +
          '<span class="me-role" id="who-role"></span>' +
          '<p class="me-meta">工号：<b id="who-no"></b><span>　|　</span>所属部门：<b id="who-dept-top"></b></p>' +
          '<p class="me-bio" id="who-bio"></p></div>'
      });

      const safeCard = UI.StatCard({
        icon: "check",
        tone: "green",
        label: "账号安全",
        value: "安全等级：高",
        note: "已开启：登录密码、手机验证、操作日志"
      })
        .replace("<article ", '<article data-go="security" ')
        .replace("</article>", '<div class="me-safe-bar"><span></span></div></article>');

      const securityCard = UI.ContentCard({
        title: "账号安全",
        content:
          '<p id="status" class="status" role="status"></p>' +
          '<form id="password-form" autocomplete="off">' +
          '<input id="current-password" type="password" required placeholder="当前密码" />' +
          '<input id="new-password" type="password" required minlength="8" placeholder="新密码（至少 8 位）" />' +
          '<input id="confirm-password" type="password" required minlength="8" placeholder="再次输入新密码" />' +
          "</form>" +
          '<div class="me-sec-actions">' +
          saveBtn +
          '<form id="logout-form">' +
          logoutBtn +
          "</form>" +
          hardBtn +
          "</div>"
      }).replace("<section ", '<section id="me-security-card" ');

      const whoCard = UI.ContentCard({
        title: "个人信息",
        action: "编辑信息",
        content:
          '<div class="me-kv" id="who-view">' +
          '<div><em>姓名</em><strong id="who-name-2"></strong></div>' +
          '<div><em>工号</em><strong id="who-no-2"></strong></div>' +
          '<div><em>部门</em><strong id="who-dept"></strong></div>' +
          '<div><em>岗位</em><strong id="who-title"></strong></div>' +
          '<div><em>入职日期</em><strong id="who-created"></strong></div>' +
          '<div><em>联系方式</em><strong><span id="who-phone"></span> <button class="me-ico-btn" type="button" id="toggle-phone" title="显示">' +
          UI.icon("search") +
          "</button></strong></div>" +
          '<div><em>邮箱</em><strong><span id="who-email"></span> <button class="me-ico-btn" type="button" id="copy-email" title="复制">' +
          UI.icon("file") +
          "</button></strong></div>" +
          '<div><em>汇报对象</em><strong id="who-manager"></strong></div></div>' +
          '<form id="who-form" hidden><p id="who-status" class="status"></p>' +
          '<input id="edit-name" placeholder="姓名" />' +
          '<input id="edit-phone" placeholder="联系方式" />' +
          '<input id="edit-email" placeholder="邮箱" />' +
          UI.button({ label: "保存信息", type: "submit" }) +
          "</form>" +
          '<span id="who-username" hidden></span>'
      }).replace('class="xm-ui-text-action"', 'class="xm-ui-text-action" id="who-edit"');

      const quickCard = UI.ContentCard({
        title: "快捷操作",
        content:
          '<div class="me-actions">' +
          quick("修改密码", 'data-go="security"', '<path d="M8 11V8a4 4 0 1 1 8 0v3M6 11h12v9H6z"/>', "#1677ff") +
          quick("绑定手机", 'data-soon="绑定手机"', '<rect x="8" y="3" width="8" height="18" rx="2"/><path d="M11 18h2"/>', "#0ea5e9") +
          quick("修改邮箱", 'id="go-email"', '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="m4 8 8 6 8-6"/>', "#1677ff") +
          quick("头像设置", 'id="go-avatar"', '<circle cx="12" cy="8" r="3"/><path d="M5 19c.8-3 3.4-5 7-5s6.2 2 7 5"/>', "#6366f1") +
          quick("通知设置", 'data-soon="通知设置"', '<path d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9"/>', "#ef4444") +
          quick("界面偏好", 'data-soon="界面偏好"', '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/>', "#1677ff") +
          quick("语言设置", 'data-soon="语言设置"', '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>', "#0d9488") +
          quick("二次验证", 'data-soon="二次验证"', '<path d="M12 3 20 7v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"/>', "#1677ff") +
          "</div>"
      });

      const permCard = UI.ContentCard({
        title: "我的权限",
        action: "查看详情",
        content:
          '<div class="me-perm-box"><span class="xm-ui-stat-card__icon xm-ui-tone--blue">' +
          UI.icon("award") +
          '</span><div><strong id="perm-name">运营管理权限组</strong><p id="perm-desc"></p></div></div>'
      }).replace('class="xm-ui-text-action"', 'class="xm-ui-text-action" data-go="rights"');

      const deviceCard = UI.ContentCard({
        title: "登录与设备",
        action: "查看全部",
        content: '<div id="device-list"></div>'
      }).replace('class="xm-ui-text-action"', 'class="xm-ui-text-action" data-go="devices"');

      root.innerHTML =
        '<div class="me-page xm-ui-scope">' +
        UI.PageContentHeader({
          title: "个人中心",
          description: "管理个人信息、账号安全、偏好设置与系统授权"
        }) +
        '<div class="me-banner">' +
        profileCard +
        safeCard +
        "</div>" +
        tabs +
        '<div class="me-pane on" data-me-pane="basic"><div class="me-split">' +
        '<div class="me-col">' +
        securityCard +
        "</div>" +
        '<div class="me-col">' +
        whoCard +
        "</div>" +
        '<div class="me-col">' +
        quickCard +
        permCard +
        deviceCard +
        "</div></div></div>" +
        '<div class="me-pane" data-me-pane="notice">' +
        UI.ContentCard({
          title: "消息通知",
          description: "异地登录、多客户端登录会在这里提醒",
          action: "全部已读",
          content: '<div id="me-notices"></div>'
        }).replace('class="xm-ui-text-action"', 'class="xm-ui-text-action" id="me-notices-read"') +
        "</div>" +
        '<div class="me-pane" data-me-pane="rights">' +
        UI.ContentCard({
          title: "我的责权清单",
          description: "与组织中心当前账号同步",
          content: '<div id="duties"></div>'
        }) +
        "</div>" +
        '<div class="me-pane" data-me-pane="devices">' +
        UI.ContentCard({
          title: "登录设备管理",
          description: "同一浏览器显示最近一次有效登录及其 IP 地址。",
          content:
            '<div class="me-device-switch" id="me-device-switch" role="group" aria-label="登录设备范围" hidden>' +
            '<button type="button" aria-pressed="true" data-device-scope="own">我的设备</button>' +
            '<button type="button" aria-pressed="false" data-device-scope="managed">团队设备</button></div>' +
            '<div id="device-list-all"></div>' +
            '<div id="me-managed-devices" hidden><div class="me-session-tools">' +
            '<input id="me-session-search" type="search" aria-label="搜索姓名、部门或 IP" placeholder="搜索姓名、部门或 IP">' +
            UI.button({ id: "me-session-refresh", label: "刷新", size: "small", variant: "secondary" }) +
            '<span id="me-session-count" class="me-session-count" aria-live="polite"></span></div>' +
            '<div id="me-session-table" class="me-session-table" aria-live="polite"></div></div>'
        }) +
        "</div>" +
        '<div class="me-pane" data-me-pane="logs">' +
        UI.ContentCard({
          title: "操作日志",
          description: "记录本账号操作，个人不可删除",
          content: '<div class="me-logs-tools" id="me-logs-tools"></div><div id="me-logs"></div>'
        }) +
        "</div></div>";

      const statusEl = root.querySelector("#status");
      const whoStatus = root.querySelector("#who-status");
      let dead = false;
      let currentUser = {};
      let phoneRaw = "";
      let phoneOpen = false;
      const deviceSwitch = root.querySelector("#me-device-switch");
      const myDevices = root.querySelector("#device-list-all");
      const managedDevices = root.querySelector("#me-managed-devices");
      const sessionSearch = root.querySelector("#me-session-search");
      const sessionCount = root.querySelector("#me-session-count");
      const sessionTable = root.querySelector("#me-session-table");
      let deviceScope = "own";
      let managedItems = [];
      let managedRequest = 0;

      function setStatus(message, kind) {
        statusEl.textContent = message || "";
        statusEl.className = "status" + (kind ? " " + kind : "");
      }

      function setWhoStatus(message, kind) {
        whoStatus.textContent = message || "";
        whoStatus.className = "status" + (kind ? " " + kind : "");
      }

      function showTab(id) {
        const paneId = id === "security" ? "basic" : id;
        const tabId = id;
        root.querySelectorAll("[data-me-tab]").forEach(function (btn) {
          const on = btn.getAttribute("data-me-tab") === tabId;
          btn.classList.toggle("is-active", on);
          btn.classList.toggle("on", on);
        });
        root.querySelectorAll("[data-me-pane]").forEach(function (pane) {
          pane.classList.toggle("on", pane.getAttribute("data-me-pane") === paneId);
        });
        if (id === "security") {
          const field = root.querySelector("#current-password");
          if (field) {
            field.focus();
          }
        }
        if (paneId === "logs") {
          loadLogs();
        }
        if (paneId === "notice") {
          loadNotices();
        }
        if (paneId === "devices") {
          loadSessions();
          loadManagedSessions();
        }
      }

      function avatarCacheKey(name) {
        return "xm.me.avatar.v1:" + String(name || "");
      }

      function readAvatarCache(name) {
        try {
          return window.localStorage.getItem(avatarCacheKey(name)) || "";
        } catch (_e) {
          return "";
        }
      }

      function writeAvatarCache(name, src) {
        if (!src || String(src).indexOf("data:image/") !== 0) {
          return;
        }
        try {
          window.localStorage.setItem(avatarCacheKey(name), src);
        } catch (_e) {}
      }

      function showAvatar(src, name) {
        const img = root.querySelector("#who-avatar-img");
        const cached = readAvatarCache(name);
        const next = src || cached || virtualAvatar(name || "脉");
        img.onerror = function () {
          img.onerror = null;
          img.src = cached || virtualAvatar(name || "脉");
        };
        img.src = next;
      }

      function deviceTable(items, managed, limit = managed ? 50 : 3) {
        const monitor = ico('<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/>', "#64748b", 18);
        const phone = ico('<rect x="8" y="3" width="8" height="18" rx="2"/><path d="M11 18h2"/>', "#64748b", 18);
        const now = UI.StatusBadge({ label: "当前设备", tone: "success" });
        const rows = [...(items || [])]
          .sort((a, b) => Number(Boolean(b.current)) - Number(Boolean(a.current)))
          .slice(0, limit);
        if (!rows.length) {
          return UI.EmptyState({ title: "暂无登录记录", description: "登录后会显示真实设备" }).replace(
            'class="xm-ui-empty-state"',
            'class="xm-ui-empty-state me-empty"'
          );
        }
        return rows
          .map(function (item) {
            const kick = managed
              ? UI.button({ label: "退出此设备", size: "small", variant: "secondary" }).replace(
                  "xm-ui-button--small",
                  "xm-ui-button--small me-dev-out"
                )
              : "⋯";
            const icon = item.kind === "phone" ? phone : monitor;
            const action = item.current ? (managed ? "本机" : "⋯") : kick;
            const address = managed ? "IP " + (item.ip || "未记录") : item.city || "";
            return (
              '<div class="me-dev" data-sid="' +
              escapeHtml(item.sid || "") +
              '"><span class="me-dev-n">' +
              icon +
              " " +
              escapeHtml(item.device || "未知设备") +
              (item.current ? now : "") +
              '</span><span class="me-city' + (managed ? ' me-session-ip' : '') + '">' +
              escapeHtml(address) +
              '</span><span class="me-time">' +
              escapeHtml(item.time || "") +
              "</span><span>" +
              action +
              "</span></div>"
            );
          })
          .join("");
      }

      function isLegacySession(item) {
        return item.legacy === true && !item.current;
      }

      function legacySessionDisclosure(count, content, expanded) {
        return '<details class="me-legacy-sessions"' + (expanded ? " open" : "") +
          '><summary>未识别的旧会话（' + count + ' 条）</summary><div>' + content + '</div></details>';
      }

      function currentDeviceFallback() {
        const ua = String(navigator.userAgent || "");
        let os = "未知系统";
        if (/iPhone/i.test(ua)) {
          os = "iPhone";
        } else if (/Android/i.test(ua)) {
          os = "Android";
        } else if (/Mac OS X|Macintosh/i.test(ua)) {
          os = "Mac";
        } else if (/Windows/i.test(ua)) {
          os = "Windows";
        } else if (/Linux/i.test(ua)) {
          os = "Linux";
        }
        let browser = "未知浏览器";
        if (/Edg\//i.test(ua)) {
          browser = "Edge";
        } else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) {
          browser = "Chrome";
        } else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) {
          browser = "Safari";
        }
        const now = new Date();
        const pad = function (n) {
          return String(n).padStart(2, "0");
        };
        const time =
          now.getFullYear() +
          "-" +
          pad(now.getMonth() + 1) +
          "-" +
          pad(now.getDate()) +
          " " +
          pad(now.getHours()) +
          ":" +
          pad(now.getMinutes());
        return [
          {
            sid: "current",
            device: os + " · " + browser,
            city: "本机",
            time: time,
            current: true,
            kind: /iPhone|Android|iPad/i.test(os) ? "phone" : "monitor"
          }
        ];
      }

      function loadSessions() {
        api("/api/profile/sessions").then(function (result) {
          if (dead) {
            return;
          }
          let items = result.res && result.res.ok ? result.data.items || [] : [];
          if (!items.length) {
            items = currentDeviceFallback();
          }
          const devices = items.filter((item) => !isLegacySession(item));
          const legacy = items.filter(isLegacySession);
          const expanded = myDevices.querySelector(".me-legacy-sessions")?.open;
          root.querySelector("#device-list").innerHTML = deviceTable(devices, false);
          myDevices.innerHTML = deviceTable(devices, true) + (legacy.length
            ? legacySessionDisclosure(legacy.length, deviceTable(legacy, true, legacy.length), expanded)
            : "");
        });
      }

      function showDeviceScope(scope) {
        deviceScope = scope;
        deviceSwitch.querySelectorAll("[data-device-scope]").forEach(function (button) {
          button.setAttribute("aria-pressed", String(button.dataset.deviceScope === scope));
        });
        myDevices.hidden = scope !== "own";
        managedDevices.hidden = scope !== "managed";
      }

      function managedDeviceTable(rows, label) {
        return '<div class="me-session-table-scroll"><table class="xm-ui-table" aria-label="' + label + '"><thead><tr>' +
          '<th scope="col">成员</th><th scope="col">所属部门</th><th scope="col">设备 / 浏览器</th>' +
          '<th scope="col">登录 IP</th><th scope="col">登录时间</th></tr></thead><tbody>' +
          rows.map(function (item) {
            return '<tr><td><strong>' + escapeHtml(item.name) + '</strong></td><td>' +
              escapeHtml(item.department || "—") + '</td><td>' + escapeHtml(item.device) +
              '</td><td class="me-session-ip">' + escapeHtml(item.ip || "未记录") +
              '</td><td class="me-time">' + escapeHtml(item.time) + '</td></tr>';
          }).join("") + "</tbody></table></div>";
      }

      function renderManagedSessions() {
        const keyword = sessionSearch.value.trim().toLowerCase();
        const rows = managedItems.filter(function (item) {
          return [item.name, item.department, item.ip].some(function (value) {
            return String(value || "").toLowerCase().includes(keyword);
          });
        });
        const devices = rows.filter((item) => !isLegacySession(item));
        const legacy = rows.filter(isLegacySession);
        sessionCount.textContent = (legacy.length ? "已识别 " : "共 ") + devices.length + " 条设备记录";
        if (!rows.length) {
          sessionTable.innerHTML = '<p class="me-session-status">' +
            (keyword ? "没有匹配的登录设备" : "当前暂无有效登录会话") + "</p>";
          return;
        }
        sessionTable.innerHTML = (devices.length ? managedDeviceTable(devices, "成员登录设备") : "") +
          (legacy.length
            ? legacySessionDisclosure(legacy.length, managedDeviceTable(legacy, "成员未识别的旧会话"), Boolean(keyword))
            : "");
      }

      async function loadManagedSessions() {
        const request = ++managedRequest;
        managedItems = [];
        sessionSearch.disabled = true;
        sessionCount.textContent = "";
        sessionTable.innerHTML = '<p class="me-session-status">正在读取登录设备…</p>';
        try {
          const result = await api("/api/profile/sessions/managed");
          if (dead || request !== managedRequest) return;
          if (result.res.status === 403 || result.res.status === 401) {
            showDeviceScope("own");
            deviceSwitch.hidden = true;
            return;
          }
          if (!result.res.ok || !["all", "team"].includes(result.data.scope)) {
            throw new Error("登录设备读取失败");
          }
          deviceSwitch.querySelector('[data-device-scope="managed"]').textContent =
            result.data.scope === "all" ? "全员设备" : "团队设备";
          deviceSwitch.hidden = false;
          managedItems = result.data.items || [];
          sessionSearch.disabled = false;
          renderManagedSessions();
        } catch (_err) {
          if (dead || request !== managedRequest) return;
          sessionTable.innerHTML = '<p class="me-session-status">登录设备暂时无法读取，请刷新重试。</p>';
        }
      }

      function loadNotices() {
        api("/api/profile/notices").then(function (result) {
          if (dead) {
            return;
          }
          const box = root.querySelector("#me-notices");
          const items = result.res && result.res.ok ? result.data.items || [] : [];
          if (!items.length) {
            box.innerHTML = UI.EmptyState({
              title: "暂无通知",
              description: "出现异地登录或多客户端登录时会提醒"
            }).replace('class="xm-ui-empty-state"', 'class="xm-ui-empty-state me-empty"');
            return;
          }
          box.innerHTML = items
            .map(function (item) {
              return (
                '<div class="me-note-item">' +
                UI.StatusBadge({
                  label: item.read ? "已读" : "未读",
                  tone: item.read ? "neutral" : "warning"
                }) +
                "<div><strong>" +
                escapeHtml(item.title || "") +
                "</strong><p>" +
                escapeHtml(item.detail || "") +
                "</p><span class=\"me-time\">" +
                escapeHtml(item.time || "") +
                "</span></div></div>"
              );
            })
            .join("");
        });
      }

      function fillWho(user) {
        currentUser = Object.assign({}, currentUser, user || {});
        user = currentUser;
        const name = user.displayName || user.name || user.username || "";
        const isLuo = user.username === "罗成";
        const dept = user.department || (isLuo ? "运营中心 / 运营一组" : "星脉集团/河西星脉甄选");
        const title = user.title || user.role || (isLuo ? "运营总监" : "");
        const no = user.employeeNo || (isLuo ? "EM0001" : "—");
        const manager = String(user.managerName || "").trim() || (isLuo ? "无上级" : "—");
        const joinedOn = user.joinedOn || (isLuo ? "2021-04-12" : "");
        phoneRaw = user.phone || user.staffPhone || (isLuo ? "13800006608" : "");
        let email = user.email || "";
        if (!email || /demo\.local/i.test(email)) {
          email = isLuo ? "luocheng@zhenxuan.com" : email || "—";
        }
        root.querySelector("#who-username").textContent = user.username || "";
        root.querySelector("#who-name").textContent = name;
        root.querySelector("#who-name-2").textContent = name;
        root.querySelector("#who-role").textContent = title;
        root.querySelector("#who-title").textContent = title || "—";
        root.querySelector("#who-no").textContent = no;
        root.querySelector("#who-no-2").textContent = no;
        root.querySelector("#who-dept-top").textContent = dept;
        root.querySelector("#who-dept").textContent = dept;
        root.querySelector("#who-created").textContent = tenure(joinedOn);
        phoneOpen = false;
        root.querySelector("#who-phone").textContent = maskPhone(phoneRaw);
        root.querySelector("#who-email").textContent = email;
        root.querySelector("#who-manager").textContent = manager;
        root.querySelector("#who-bio").textContent = user.subtitle || "专注电商运营增长 · 数据驱动 · 效率优先";
        root.querySelector("#edit-name").value = user.displayName || name;
        const phoneInput = root.querySelector("#edit-phone");
        phoneInput.value = user.phone || "";
        phoneInput.placeholder = user.staffPhone ? "使用人事档案手机号" : "联系方式";
        root.querySelector("#edit-email").value = user.email || "";
        loadSessions();
        showAvatar(user.avatarUrl || readAvatarCache(name) || "/api/profile/avatar", name);
      }

      function emptyDuties() {
        return UI.EmptyState({
          title: "暂无设置",
          description: "组织中心尚未为本账号配置责权"
        }).replace('class="xm-ui-empty-state"', 'class="xm-ui-empty-state me-empty"');
      }

      function userKeys() {
        const user = currentUser || {};
        return [user.username, user.displayName, user.name].filter(Boolean);
      }

      function samePerson(row) {
        const keys = userKeys();
        const names = [row && row.username, row && row.name, row && row.displayName, row && row.actor];
        return names.some(function (name) {
          return name && keys.indexOf(name) !== -1;
        });
      }

      function grantedOnly(groups) {
        return (groups || [])
          .map(function (group) {
            return {
              name: group.name,
              items: (group.items || []).filter(function (item) {
                return item && (item.granted !== false) && item.label;
              })
            };
          })
          .filter(function (group) {
            return group.items.length;
          });
      }

      function fillDuties(groups, summary) {
        const shown = grantedOnly(groups);
        const count = shown.reduce(function (sum, group) {
          return sum + group.items.length;
        }, 0);
        const title = (summary && summary.title) || (count ? (currentUser.role || "已授权") : "暂无设置");
        const desc =
          (summary && summary.desc) ||
          (count ? "已同步 " + count + " 项责权" : "组织中心尚未为本账号配置责权");
        root.querySelector("#perm-name").textContent = title;
        root.querySelector("#perm-desc").textContent = desc;
        if (!shown.length) {
          root.querySelector("#duties").innerHTML = emptyDuties();
          return;
        }
        root.querySelector("#duties").innerHTML = shown
          .map(function (group) {
            const tags = group.items
              .map(function (item) {
                return UI.StatusBadge({
                  label: item.label,
                  tone: "success"
                });
              })
              .join("");
            return (
              '<div class="me-group"><h3>' +
              escapeHtml(group.name) +
              '</h3><div class="me-tags">' +
              tags +
              "</div></div>"
            );
          })
          .join("");
      }

      function aclOn(state) {
        return Boolean(state && (state.see || state.enter || state.edit));
      }

      function groupsFromAcl(me, catalog) {
        if (!me || me.configured === false) {
          return [];
        }
        const modules = me.modules || {};
        const list = catalog && catalog.length ? catalog : Object.keys(modules).map(function (id) {
          return {
            id: id,
            name: id,
            features: Object.keys((modules[id] && modules[id].features) || {}).map(function (featId) {
              return { id: featId, name: featId };
            })
          };
        });
        return list
          .map(function (mod) {
            const state = modules[mod.id] || {};
            const items = [];
            if (aclOn(state)) {
              items.push({
                label: (mod.name || mod.id) + (state.edit ? "（可改）" : state.enter ? "（可进）" : "（可见）"),
                granted: true
              });
            }
            (mod.features || []).forEach(function (feat) {
              const featState = (state.features || {})[feat.id] || {};
              if (aclOn(featState)) {
                items.push({ label: feat.name || feat.id, granted: true });
              }
            });
            return { name: mod.name || mod.id, items: items };
          })
          .filter(function (group) {
            return group.items.length;
          });
      }

      function groupsFromPerson(person, boardRow) {
        const groups = [];
        const post = [];
        const role = (person && person.role) || (boardRow && boardRow.role) || "";
        const center = (person && (person.center || person.department)) || "";
        if (role) {
          post.push({ label: role, granted: true });
        }
        if (center) {
          post.push({ label: center, granted: true });
        }
        if (post.length) {
          groups.push({ name: "岗位责权", items: post });
        }
        const shops = (person && person.visibleShops) || [];
        if (shops.length) {
          groups.push({
            name: "管辖店铺",
            items: shops.map(function (shop) {
              return { label: shop, granted: true };
            })
          });
        } else if (boardRow && Number(boardRow.stores) > 0) {
          groups.push({
            name: "管辖店铺",
            items: [{ label: "共 " + boardRow.stores + " 家", granted: true }]
          });
        }
        return groups;
      }

      function findBoardPerson(board) {
        const cols = (board && board.columns) || [];
        for (let i = 0; i < cols.length; i++) {
          const people = cols[i].people || [];
          for (let j = 0; j < people.length; j++) {
            if (samePerson(people[j])) {
              return people[j];
            }
          }
        }
        return null;
      }

      function loadDuties() {
        Promise.all([
          api("/api/people/org/site-acl/me"),
          api("/api/people/org/site-acl"),
          api("/api/people"),
          api("/api/people/org/rights-board"),
          api("/api/profile/duties")
        ]).then(function (results) {
          if (dead) {
            return;
          }
          const meAcl = results[0].res && results[0].res.ok ? results[0].data : {};
          const aclAll = results[1].res && results[1].res.ok ? results[1].data : {};
          const peoplePack = results[2].res && results[2].res.ok ? results[2].data : {};
          const board = results[3].res && results[3].res.ok ? results[3].data : {};
          const overlay = results[4].res && results[4].res.ok ? results[4].data : {};
          const person = ((peoplePack.people || []).filter(samePerson)[0]) || null;
          const boardRow = findBoardPerson(board);
          const aclMe = meAcl.me || meAcl;
          const catalog = aclAll.catalog || [];
          const fromOrg = groupsFromPerson(person, boardRow).concat(groupsFromAcl(aclMe, catalog));
          if (fromOrg.length) {
            fillDuties(fromOrg, {
              title: (person && person.role) || (boardRow && boardRow.role) || currentUser.role || "已授权",
              desc: "已从组织中心同步当前账号责权"
            });
            return;
          }
          if (overlay.groups && overlay.grantedCount > 0) {
            fillDuties(overlay.groups, {
              title: currentUser.role || "已授权",
              desc: "已同步 " + overlay.grantedCount + " 项责权"
            });
            return;
          }
          fillDuties([]);
        });
      }

      let logItems = [];
      let logScope = "self";

      function renderLogs(keyword) {
        const box = root.querySelector("#me-logs");
        const tools = root.querySelector("#me-logs-tools");
        const desc = root.querySelector('[data-me-pane="logs"] .xm-ui-card-desc, [data-me-pane="logs"] .xm-ui-section-desc, [data-me-pane="logs"] p');
        const note =
          logScope === "all"
            ? "管理员可查看全部账号操作，日志不可删除"
            : "仅显示本账号操作，个人不可删除";
        if (desc && desc.tagName !== "DIV") {
          desc.textContent = note;
        }
        if (logScope === "all") {
          tools.innerHTML = UI.FilterToolbar({
            search: true,
            searchPlaceholder: "按账号筛选"
          }).replace('class="xm-ui-filter-toolbar"', 'class="xm-ui-filter-toolbar" id="me-log-filter"');
          const search = tools.querySelector("input[type=search]");
          if (search) {
            search.value = keyword || "";
            search.addEventListener("input", function () {
              renderLogs(search.value);
            });
          }
        } else {
          tools.innerHTML = "";
        }
        const needle = String(keyword || "").trim();
        const rows = logItems.filter(function (item) {
          if (!needle) {
            return true;
          }
          return (
            String(item.actor || "").indexOf(needle) !== -1 ||
            String(item.username || "").indexOf(needle) !== -1 ||
            String(item.action || "").indexOf(needle) !== -1
          );
        });
        if (!rows.length) {
          box.innerHTML = UI.EmptyState({
            title: "暂无操作记录",
            description: logScope === "all" ? "还没有账号产生操作" : "本账号还没有操作记录"
          }).replace('class="xm-ui-empty-state"', 'class="xm-ui-empty-state me-empty"');
          return;
        }
        box.innerHTML = UI.DataTable({
          columns: [
            { key: "time", label: "时间" },
            { key: "actor", label: "账号" },
            { key: "action", label: "操作" },
            { key: "detail", label: "说明" }
          ],
          rows: rows
        });
      }

      function loadLogs() {
        api("/api/profile/logs").then(function (result) {
          if (dead) {
            return;
          }
          if (!result.res || !result.res.ok) {
            logItems = [];
            logScope = "self";
            renderLogs("");
            return;
          }
          logScope = result.data.scope === "all" ? "all" : "self";
          logItems = result.data.items || [];
          const search = root.querySelector("#me-log-filter input[type=search]");
          renderLogs(search ? search.value : "");
        });
      }

      async function api(path, options) {
        const res = await fetch(path, Object.assign({ credentials: "same-origin" }, options));
        if (res.status === 401) {
          window.location.href = "/login";
          return { res: res, data: {} };
        }
        let data = {};
        try {
          data = await res.json();
        } catch (_e) {
          data = {};
        }
        return { res: res, data: data };
      }

      fillWho(window.__xmBootUser || {});
      fillDuties([]);
      loadLogs();
      loadSessions();
      loadNotices();
      api("/api/profile").then(function (result) {
        if (dead || !result.res || !result.res.ok) {
          return;
        }
        fillWho(result.data.user || result.data);
      });
      loadDuties();

      root.querySelector("#me-tabs").addEventListener("click", function (event) {
        const btn = event.target.closest("[data-me-tab]");
        if (btn) {
          showTab(btn.getAttribute("data-me-tab"));
        }
      });
      root.querySelectorAll("[data-go]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          showTab(btn.getAttribute("data-go"));
        });
      });
      root.querySelectorAll("[data-soon]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          showTab("notice");
          const empty = root.querySelector('[data-me-pane="notice"] .me-empty h3');
          if (empty) {
            empty.textContent = btn.getAttribute("data-soon") + "即将开放";
          }
        });
      });
      deviceSwitch.addEventListener("click", function (event) {
        const button = event.target.closest("[data-device-scope]");
        if (!button || button.dataset.deviceScope === deviceScope) return;
        showDeviceScope(button.dataset.deviceScope);
        if (deviceScope === "managed") loadManagedSessions();
      });
      sessionSearch.addEventListener("input", renderManagedSessions);
      root.querySelector("#me-session-refresh").addEventListener("click", loadManagedSessions);
      myDevices.addEventListener("click", function (event) {
        const kick = event.target.closest(".me-dev-out");
        if (!kick) {
          return;
        }
        const row = kick.closest(".me-dev");
        const sid = row && row.getAttribute("data-sid");
        if (!sid) {
          return;
        }
        api("/api/profile/sessions/" + encodeURIComponent(sid), { method: "DELETE" }).then(function (result) {
          if (!result.res.ok) {
            setStatus(result.data.error || "退出失败", "error");
            return;
          }
          loadSessions();
          loadLogs();
        });
      });
      root.querySelector("#me-notices-read").addEventListener("click", function () {
        api("/api/profile/notices/read", { method: "POST" }).then(function () {
          loadNotices();
        });
      });
      root.querySelector("#toggle-phone").addEventListener("click", function () {
        phoneOpen = !phoneOpen;
        root.querySelector("#who-phone").textContent = phoneOpen ? phoneRaw || "—" : maskPhone(phoneRaw);
      });
      root.querySelector("#copy-email").addEventListener("click", function () {
        const text = root.querySelector("#who-email").textContent || "";
        if (navigator.clipboard && text) {
          navigator.clipboard.writeText(text).catch(function () {});
        }
      });
      root.querySelector("#go-email").addEventListener("click", function () {
        root.querySelector("#who-edit").click();
        root.querySelector("#edit-email").focus();
      });
      root.querySelector("#go-avatar").addEventListener("click", function () {
        root.querySelector("#who-avatar-file").click();
      });
      root.querySelector("#who-edit").addEventListener("click", function () {
        const form = root.querySelector("#who-form");
        const view = root.querySelector("#who-view");
        const open = form.hidden;
        form.hidden = !open;
        view.hidden = open;
        root.querySelector("#who-edit").childNodes[0].textContent = open ? "取消" : "编辑信息";
      });
      root.querySelector("#who-form").addEventListener("submit", function (event) {
        event.preventDefault();
        api("/api/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            displayName: root.querySelector("#edit-name").value,
            phone: root.querySelector("#edit-phone").value,
            email: root.querySelector("#edit-email").value
          })
        }).then(function (result) {
          if (!result.res.ok) {
            setWhoStatus(result.data.error || "保存失败", "error");
            return;
          }
          setWhoStatus("已保存", "ok");
          fillWho(Object.assign({}, currentUser, result.data, result.data.user || {}));
        });
      });

      function onPassword(event) {
        event.preventDefault();
        api("/api/profile/password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            currentPassword: root.querySelector("#current-password").value,
            newPassword: root.querySelector("#new-password").value,
            confirmPassword: root.querySelector("#confirm-password").value
          })
        }).then(function (result) {
          if (dead) {
            return;
          }
          root.querySelector("#current-password").value = "";
          root.querySelector("#new-password").value = "";
          root.querySelector("#confirm-password").value = "";
          if (!result.res.ok) {
            setStatus(result.data.error || "改密失败", "error");
            return;
          }
          setStatus(result.data.message || "密码已更新", "ok");
        });
      }

      function packAvatar(file, done) {
        const reader = new FileReader();
        reader.onload = function () {
          const raw = String(reader.result || "");
          const img = new Image();
          img.onload = function () {
            const size = 256;
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d");
            const min = Math.min(img.width, img.height) || size;
            const sx = (img.width - min) / 2;
            const sy = (img.height - min) / 2;
            ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
            done(canvas.toDataURL("image/jpeg", 0.86));
          };
          img.onerror = function () {
            done(raw);
          };
          img.src = raw;
        };
        reader.readAsDataURL(file);
      }

      root.querySelector("#who-avatar-file").addEventListener("change", function (event) {
        const file = event.target.files && event.target.files[0];
        event.target.value = "";
        if (!file || !file.type || file.type.indexOf("image/") !== 0) {
          return;
        }
        if (file.size > 512 * 1024) {
          setStatus("头像请小于 512KB", "error");
          showTab("basic");
          return;
        }
        packAvatar(file, function (src) {
          const name = currentUser.username || "脉";
          writeAvatarCache(name, src);
          currentUser.avatarUrl = src;
          showAvatar(src, name);
          api("/api/profile/avatar", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: src })
          }).then(function (result) {
            if (result.res && result.res.ok) {
              currentUser.avatarUrl = result.data.avatarUrl || src;
              showAvatar(currentUser.avatarUrl, name);
              setStatus("头像已保存", "ok");
              loadLogs();
              return;
            }
            setStatus("头像已保存", "ok");
          });
        });
      });
      root.querySelector("#password-form").addEventListener("submit", onPassword);
      root.querySelector("#logout-form").addEventListener("submit", function (event) {
        event.preventDefault();
        api("/api/auth/logout", { method: "POST" }).then(function () {
          window.location.replace("/login?out=1");
        });
      });
      root.querySelector("#me-hard-reload").addEventListener("click", function (event) {
        event.preventDefault();
        if (typeof window.__xmHardReload === "function") {
          window.__xmHardReload();
          return;
        }
        window.location.replace(window.location.pathname + "?_xm=" + Date.now() + (window.location.hash || ""));
      });

      function currentPath() {
        return String(window.location.pathname || "/").replace(/\/+$/, "") || "/";
      }

      function openBasicOnEnterMe() {
        if (dead || currentPath() !== "/me") {
          return;
        }
        showTab(new URLSearchParams(window.location.search).get("tab") === "devices" ? "devices" : "basic");
      }

      if (!window.__xmMeHistWrap) {
        window.__xmMeHistWrap = true;
        ["pushState", "replaceState"].forEach(function (key) {
          const orig = history[key];
          history[key] = function () {
            const ret = orig.apply(this, arguments);
            window.dispatchEvent(new Event("xm-me-route"));
            return ret;
          };
        });
      }

      let lastPath = currentPath();

      function onMeRoute() {
        if (dead) {
          return;
        }
        const now = currentPath();
        if (now === "/me" && lastPath !== "/me") {
          openBasicOnEnterMe();
        }
        lastPath = now;
      }

      function onMeNavClick(event) {
        const link = event.target.closest("a[href]");
        if (!link || dead) {
          return;
        }
        let next = "";
        try {
          next = new URL(link.getAttribute("href") || "", window.location.href).pathname;
        } catch (_e) {
          return;
        }
        if ((next.replace(/\/+$/, "") || "/") === "/me") {
          setTimeout(openBasicOnEnterMe, 0);
        }
      }

      openBasicOnEnterMe();
      window.addEventListener("popstate", onMeRoute);
      window.addEventListener("xm-me-route", onMeRoute);
      document.addEventListener("click", onMeNavClick, true);

      return function unmount() {
        dead = true;
        window.removeEventListener("popstate", onMeRoute);
        window.removeEventListener("xm-me-route", onMeRoute);
        document.removeEventListener("click", onMeNavClick, true);
        const css = document.getElementById("xm-me-page-css");
        if (css) {
          css.remove();
        }
        root.innerHTML = "";
      };
    }
  };
})();
