/* xm-module-academy · 原版首页和真实资料 */
(function () {
  const ASSET_VER = "dashboard-restored-20261210";
  const CSS_HREF = "/academy.css?v=" + ASSET_VER;

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function ensureCss() {
    const current = document.querySelector('link[href*="academy.css"]');
    if (current) {
      if (current.getAttribute("href") !== CSS_HREF) current.setAttribute("href", CSS_HREF);
      return;
    }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = CSS_HREF;
    document.head.appendChild(link);
  }

  function api(path) {
    return fetch(path, {
      credentials: "same-origin",
      headers: { Accept: "application/json" }
    }).then(function (res) {
      return res.json().catch(function () {
        return { ok: false, error: "接口 " + res.status };
      }).then(function (data) {
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || "接口 " + res.status);
        }
        return data;
      });
    });
  }

  function pageHead(title, lead) {
    return (
      '<header class="page-head academy-head"><h1>' +
      escapeHtml(title) +
      '</h1><p class="lead">' +
      escapeHtml(lead) +
      "</p></header>"
    );
  }

  function bootName() {
    const user = window.__xmBootUser || {};
    return user.displayName || user.username || "学员";
  }

  function watermarkText() {
    const now = new Date();
    const pad = function (n) {
      return String(n).padStart(2, "0");
    };
    const stamp =
      now.getFullYear() +
      "-" +
      pad(now.getMonth() + 1) +
      "-" +
      pad(now.getDate()) +
      " " +
      pad(now.getHours()) +
      ":" +
      pad(now.getMinutes());
    return bootName() + " · " + stamp;
  }

  function postJson(path, body) {
    return fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.json().catch(function () {
        return { ok: false, error: "接口 " + res.status };
      }).then(function (data) {
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || "接口 " + res.status);
        }
        return data;
      });
    });
  }

  function postForm(path, form) {
    return fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      body: form
    }).then(function (res) {
      return res.json().catch(function () {
        return { ok: false, error: "接口 " + res.status };
      }).then(function (data) {
        if (!res.ok || data.ok === false) {
          throw new Error(data.error || "接口 " + res.status);
        }
        return data;
      });
    });
  }

  function mountShell(root, html) {
    ensureCss();
    root.innerHTML = '<main class="page academy-page">' + html + "</main>";
    return function unmount() {
      root.innerHTML = "";
    };
  }


  function academyIcon(name) {
    const paths = {
      people: '<circle cx="12" cy="8" r="3"/><path d="M5 20c0-4 3-7 7-7s7 3 7 7M4 10a3 3 0 0 0 0 6m16-6a3 3 0 0 1 0 6"/>',
      play: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m10 9 5 3-5 3Z"/>',
      paper: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h6m-6 4h6"/>',
      cap: '<path d="m3 10 9-5 9 5-9 5z"/><path d="M7 13v4c3 2 7 2 10 0v-4m4-3v6"/>',
      medal: '<circle cx="12" cy="9" r="5"/><path d="m9 14-2 7 5-3 5 3-2-7"/>',
      chart: '<path d="M4 20V9m5 11V4m5 16v-7m5 7V7"/><path d="m3 8 5-4 6 5 6-5"/>',
      book: '<path d="M4 5c4-1 6 1 8 3v12c-2-2-4-4-8-3zm16 0c-4-1-6 1-8 3v12c2-2 4-4 8-3z"/>',
      trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM5 5H3c0 4 2 6 5 6m11-6h2c0 4-2 6-5 6M12 13v4m-4 3h8m-6-3h4"/>',
      video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3Z"/>',
      chat: '<path d="M4 5h16v12H9l-5 4z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/>',
      search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
      gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      file: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h6m-6 4h6"/>',
      folder: '<path d="M3 7h7l2 2h9v10H3z"/>',
      arrow: '<path d="m9 5 7 7-7 7"/>'
    };
    return (
      '<svg class="academy-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      (paths[name] || paths.paper) +
      "</svg>"
    );
  }


  function dashboardPage() {
    return {
      mount: function (root) {
        const metrics = [
          ["people", "在学人数", "students", "人", "blue"],
          ["play", "课程总数", "courses", "门", "green"],
          ["paper", "题库数量", "questions", "题", "blue"],
          ["cap", "本月考试", "exams", "场", "purple"],
          ["medal", "待晋级", "promotion", "人", "orange"],
          ["chart", "学习完成率", "completion", "", "blue"]
        ];
        const quick = [
          ["play", "课程学习", "/academy/courses", "blue"],
          ["paper", "参加考试", "/academy/exams", "blue"],
          ["trophy", "职级晋升", "#academy-promotion", "orange"],
          ["book", "运营手册", "/academy/handbook", "blue"],
          ["video", "培训视频", "培训视频暂未接入。", "purple"],
          ["chat", "知识问答", "知识问答暂未接入。", "blue"]
        ];
        const tabs = ["全部", "新人必修", "运营进阶", "付费推广", "数据分析", "店铺运营", "管理提升"];
        const knowledge = ["平台规则与政策", "运营方法论", "推广投放", "数据分析", "案例复盘"];
        const levels = ["运营助理", "运营专员", "运营主管", "运营经理", "运营总监"];
        const categories = { "数据与复盘": "数据分析", "付费投放": "付费推广", "管理进阶": "管理提升" };
        const covers = ["cart", "trend", "bars", "cube"];

        function link(text, target) {
          return '<button type="button" class="academy-link" data-go="' + target + '">' + text + academyIcon("arrow") + '</button>';
        }

        const unmount = mountShell(root,
          '<div class="academy-dashboard">' +
          '<header class="academy-home-head"><div class="academy-home-brand"><span class="academy-logo-mark">' +
          academyIcon("cap") + '</span><div><h1>甄选商学院</h1>' +
          '<p>聚焦电商运营专业能力提升：新人培养 · 能力进阶 · 职级晋升 · 知识沉淀 · 团队成长</p></div></div>' +
          '<div class="academy-home-actions"><div class="academy-search-box">' + academyIcon("search") +
          '<input id="academy-search" type="search" aria-label="搜索课程或手册" autocomplete="off" placeholder="搜索课程、手册…" />' +
          '<div id="academy-search-results" class="academy-search-results" hidden></div></div>' +
          '<button type="button" class="academy-primary-btn" data-go="/academy/courses?upload=1">' + academyIcon("plus") +
          ' 上传资料</button><button type="button" class="academy-plain-btn" data-go="/academy/handbook">' + academyIcon("gear") +
          ' 管理后台</button></div></header>' +
          '<section class="academy-metrics" aria-label="商学院概览">' + metrics.map(([icon, title, id, unit, color]) =>
            '<article class="academy-metric"><span class="academy-metric-icon is-' + color + '">' + academyIcon(icon) +
            '</span><div><p>' + title + '</p><strong data-metric="' + id + '">—</strong><small class="academy-no-metric" data-unit="' + unit + '">暂无数据</small></div></article>'
          ).join("") + '</section>' +
          '<section class="academy-hero-row"><div class="academy-hero-banner"><div><h2>甄选商学院</h2><p>让运营更专业 · 让成长更高效</p></div>' +
          '<div class="academy-hero-art"><span class="academy-screen">' + academyIcon("play") +
          '</span><i></i><i></i><i></i></div></div>' +
          '<div class="academy-quick-panel"><h2>快捷入口</h2><div class="academy-quick-grid">' +
          quick.map(([icon, title, target, color]) =>
            '<button type="button" data-go="' + target + '"><span class="is-' + color + '">' +
            academyIcon(icon) + '</span><b>' + title + '</b></button>'
          ).join("") + '</div><p id="academy-quick-status" class="academy-inline-status" role="status" hidden></p></div></section>' +
          '<div class="academy-home-grid"><div class="academy-home-main">' +
          '<section class="academy-home-card academy-recommend"><div class="academy-section-head"><h2>推荐课程</h2>' +
          '<div class="academy-course-tabs" aria-label="课程分类">' + tabs.map((tab, index) =>
            '<button type="button" data-course-tab="' + tab + '" aria-pressed="' + (index === 0) +
            '"' + (index === 0 ? ' class="is-on"' : '') + '>' + tab + '</button>'
          ).join("") + '</div>' + link("查看全部", "/academy/courses") +
          '</div><div class="academy-recommend-grid" id="academy-recommend-list"><p class="academy-home-empty">正在加载课件…</p></div></section>' +
          '<div class="academy-library-grid"><section class="academy-home-card"><div class="academy-section-head"><h2>运营手册（SOP）</h2>' +
          link("查看全部", "/academy/handbook") + '</div><div id="academy-handbook-list" class="academy-list">' +
          '<p class="academy-home-empty">正在加载手册…</p></div></section>' +
          '<section class="academy-home-card"><div class="academy-section-head"><h2>运营知识库</h2>' +
          link("查看全部", "运营知识库暂未接入。") + '</div><div class="academy-list" id="academy-knowledge-list">' + knowledge.map((title) =>
            '<button type="button" data-go="运营知识库暂未接入。"><span class="academy-list-icon is-orange">' +
            academyIcon("folder") + '</span><b>' + title + '</b><small>—</small></button>'
          ).join("") + '</div><p id="academy-knowledge-status" class="academy-inline-status" role="status" hidden></p></section></div></div>' +
          '<aside class="academy-home-side"><section class="academy-home-card academy-learning"><div class="academy-section-head"><h2>我的学习</h2>' +
          link("学习进度", "/academy/courses") + '</div><div class="academy-learning-body"><div class="academy-ring"><div><strong>—</strong><span>本月学习完成率</span></div></div>' +
          '<ul><li><span class="dot">✓</span>已完成课程 <b>—</b></li><li><span class="dot">◷</span>学习时长 <b>—</b></li>' +
          '<li><span class="dot">▷</span>在学课程 <b>—</b></li><li><span class="dot">▣</span>待考试 <b>—</b></li></ul></div></section>' +
          '<section class="academy-home-card academy-promotion" id="academy-promotion" tabindex="-1"><div class="academy-section-head"><h2>职级晋升</h2>' +
          link("查看体系", "#academy-promotion-rules") + '</div><div class="academy-levels">' + levels.map((level, index) =>
            '<div><i aria-hidden="true">●</i><b>' + level + '</b><small>Lv' + (index + 1) + '</small></div>'
          ).join("") + '</div><div class="academy-promotion-box" id="academy-promotion-rules" tabindex="-1"><h3>晋升条件 · 待配置</h3>' +
          '<div><p>○　职级考试</p><p>○　必修课程</p><p>○　业绩达成</p><p>○　团队管理考核</p></div>' +
          '<button type="button" disabled title="晋升申请暂未开通">申请晋升</button></div></section></aside></div></div>'
        );

        const page = root.querySelector(".academy-dashboard");
        const recommendations = page.querySelector("#academy-recommend-list");
        const handbook = page.querySelector("#academy-handbook-list");
        const search = page.querySelector("#academy-search");
        const results = page.querySelector("#academy-search-results");
        const data = { courses: null, sections: null, groups: [], failed: new Set() };
        let activeTab = tabs[0];

        function setMetric(id, value) {
          const number = page.querySelector('[data-metric="' + id + '"]');
          number.textContent = value.toLocaleString("zh-CN");
          const unit = number.nextElementSibling;
          unit.textContent = unit.dataset.unit;
          unit.classList.remove("academy-no-metric");
        }

        function courseHref(item) {
          return "/academy/courses?course=" + encodeURIComponent(item.id);
        }

        function sectionHref(item) {
          return "/academy/handbook?section=" + encodeURIComponent(item.id);
        }

        function renderCourses() {
          if (!data.courses) return;
          const items = data.courses.filter((item) => activeTab === tabs[0] ||
            (Object.hasOwn(categories, item.category) ? categories[item.category] : item.category) === activeTab);
          recommendations.innerHTML = items.slice(0, 4).map((item, index) =>
            '<button type="button" class="academy-recommend-item" data-go="' + courseHref(item) + '">' +
            '<span class="academy-course-cover cover-' + covers[index] + '"><em>' + escapeHtml(item.category || "课件") +
            '</em><i class="shape-one"></i><i class="shape-two"></i></span><b title="' + escapeHtml(item.title) + '">' +
            escapeHtml(item.title) + '</b><small>' + escapeHtml(item.pageCount) + ' 页</small>' +
            '<span class="academy-progress" aria-hidden="true"></span><small class="academy-progress-label">暂无进度</small></button>'
          ).join("") || '<p class="academy-home-empty">' +
            (activeTab === tabs[0] ? '暂无已发布课件。' : '该分类暂无课件。') + '</p>';
        }

        function listSections(nodes) {
          return nodes.flatMap((node) => (node.hasBody ? [node] : []).concat(listSections(node.children || [])));
        }

        function renderHandbook() {
          const items = data.sections.length ? data.sections : data.groups;
          handbook.innerHTML = items.slice(0, 5).map((item) =>
            '<button type="button" data-go="' + sectionHref(item) + '"><span class="academy-list-icon is-blue">' +
            academyIcon("file") + '</span><b>' + escapeHtml(item.title) + '</b>' +
            (item.hasBody ? '<span class="academy-download" aria-label="查看正文">' + academyIcon("arrow") + '</span>' : '<small>待补正文</small>') +
            '</button>'
          ).join("") || '<p class="academy-home-empty">暂无手册章节。</p>';
        }

        function renderSearch() {
          const query = search.value.trim().toLowerCase();
          results.hidden = !query;
          if (!query) return;
          const matches = [
            ...(data.courses || []).map((item) => ({ title: item.title, subtitle: item.category || "课件", href: courseHref(item) })),
            ...(data.sections || []).map((item) => ({ title: item.title, subtitle: "运营手册", href: sectionHref(item) }))
          ].filter((item) => (item.title + " " + item.subtitle).toLowerCase().includes(query));
          const loading = (!data.courses && !data.failed.has("courses")) || (!data.sections && !data.failed.has("handbook"));
          results.innerHTML = matches.slice(0, 8).map((item) =>
            '<button type="button" data-go="' + item.href + '"><b>' + escapeHtml(item.title) +
            '</b><small>' + escapeHtml(item.subtitle) + '</small></button>'
          ).join("") || '<p>' + (loading ? '正在加载资料…' : data.failed.size ? '部分资料加载失败。' : '没有找到相关内容。') + '</p>';
        }

        page.addEventListener("click", (event) => {
          const tab = event.target.closest("[data-course-tab]");
          if (tab) {
            activeTab = tab.dataset.courseTab;
            page.querySelectorAll("[data-course-tab]").forEach((button) => {
              const active = button === tab;
              button.classList.toggle("is-on", active);
              button.setAttribute("aria-pressed", String(active));
            });
            renderCourses();
            return;
          }
          const button = event.target.closest("[data-go]");
          if (!button) {
            if (!event.target.closest(".academy-search-box")) results.hidden = true;
            return;
          }
          const target = button.dataset.go;
          if (target.startsWith("#")) {
            page.querySelector(target).focus();
          } else if (target.startsWith("/")) {
            if (!target.includes("?") && typeof window.__xmGo === "function") window.__xmGo(target);
            else window.location.assign(target);
          } else {
            const status = page.querySelector(button.closest(".academy-quick-panel") ? "#academy-quick-status" : "#academy-knowledge-status");
            status.textContent = target;
            status.hidden = false;
          }
        });
        search.addEventListener("input", renderSearch);
        search.addEventListener("focus", renderSearch);
        search.addEventListener("keydown", (event) => {
          if (event.key === "Escape") results.hidden = true;
        });

        api("/api/academy/courses").then((response) => {
          data.courses = (response.items || []).filter((item) => item.published);
          setMetric("courses", data.courses.length);
          renderCourses();
        }).catch(() => {
          data.failed.add("courses");
          recommendations.innerHTML = '<p class="academy-home-empty">课件加载失败，请刷新重试。</p>';
        }).finally(() => {
          if (!results.hidden) renderSearch();
        });
        api("/api/academy/exams/tracks").then((response) => {
          const count = (response.tracks || []).reduce((total, track) => total + (track.paperReady ? Number(track.importedQuestions) || 0 : 0), 0);
          setMetric("questions", count);
          page.querySelector('[data-metric="questions"]').closest("article").title = "各档已导入试卷的题目数合计";
        }).catch(() => {});
        api("/api/academy/handbook/tree").then((response) => {
          data.groups = response.tree || [];
          data.sections = listSections(data.groups);
          renderHandbook();
        }).catch(() => {
          data.failed.add("handbook");
          handbook.innerHTML = '<p class="academy-home-empty">手册加载失败，请刷新重试。</p>';
        }).finally(() => {
          if (!results.hidden) renderSearch();
        });
        return unmount;
      }
    };
  }

  function coursesPage() {
    return {
      mount: function (root) {
        const unmount = mountShell(
          root,
          pageHead("培训课程", "选择课件在线阅读。") +
            '<details class="academy-import"><summary>上传 PPTX 课件</summary>' +
            '<form id="academy-upload" class="academy-toolbar">' +
            '<label>标题 <input name="title" required maxlength="160" placeholder="课件标题" /></label>' +
            '<label>分类 <select name="category">' +
            '<option value="选品与商品">选品与商品</option>' +
            '<option value="流量与投放">流量与投放</option>' +
            '<option value="转化与页面">转化与页面</option>' +
            '<option value="数据与复盘">数据与复盘</option>' +
            '<option value="大促节奏">大促节奏</option>' +
            "</select></label>" +
            '<label><input type="checkbox" name="published" checked /> 发布</label>' +
            '<label>课件 <input type="file" name="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" required /></label>' +
            '<button type="submit">上传</button>' +
            "</form>" +
            '<p class="academy-status" id="academy-upload-status" role="status"></p></details>' +
            '<div class="academy-work">' +
            '<aside class="panel academy-side"><h2>课件目录</h2><div class="academy-course-list" id="academy-course-list"><p class="academy-empty">正在加载课件…</p></div></aside>' +
            '<section class="panel academy-main" id="academy-viewer"><p class="academy-empty">点左侧课件在线翻页。</p></section>' +
            "</div>"
        );
        let dead = false;
        let currentId = "";
        let pageCount = 0;
        let pageNo = 1;
        let pageRequest = 0;
        let pagePending = false;
        const viewer = root.querySelector("#academy-viewer");

        function renderList(items) {
          const box = root.querySelector("#academy-course-list");
          if (!items || !items.length) {
            box.innerHTML = '<p class="academy-empty">还没有课件。上传 PPTX 后出现在这里。</p>';
            return;
          }
          box.innerHTML = items
            .map(function (item) {
              return (
                '<button type="button" class="academy-course' +
                (item.id === currentId ? " is-on" : "") +
                '" data-id="' +
                escapeHtml(item.id) +
                '"><h3>' +
                escapeHtml(item.title) +
                '</h3><p class="academy-meta">' +
                escapeHtml(item.category) +
                " · " +
                escapeHtml(item.pageCount) +
                " 页 · " +
                (item.published ? "已发布" : "草稿") +
                "</p></button>"
              );
            })
            .join("");
        }

        function loadList() {
          return api("/api/academy/courses").then(function (data) {
            if (!dead) {
              renderList(data.items || []);
            }
            return data;
          });
        }

        function paintPage(data) {
          const panel = viewer;
          const page = data.page || {};
          const texts = (page.texts || [])
            .map(function (line) {
              return "<p>" + escapeHtml(line) + "</p>";
            })
            .join("");
          const images = (page.images || [])
            .map(function (img) {
              return (
                '<img src="' +
                escapeHtml(img.url) +
                '" alt="" draggable="false" />'
              );
            })
            .join("");
          const slide = page.slide && page.slide.url;
          const mark = watermarkText();
          const tiles = new Array(24).fill(escapeHtml(mark)).join(" ");
          panel.innerHTML =
            "<h2>" +
            escapeHtml(data.title || "在线翻页") +
            "</h2>" +
            '<p class="academy-meta">第 ' +
            escapeHtml(page.index) +
            " / " +
            escapeHtml(data.pageCount) +
            " 页 · 不可下载原件</p>" +
            '<div class="academy-viewer" id="academy-slide">' +
            '<div class="academy-slide-body">' +
            (slide ? '<img class="academy-slide-image" src="' + escapeHtml(slide) +
              '" alt="第 ' + escapeHtml(page.index) + ' 页课件" draggable="false" />' :
              images + texts || '<p class="academy-empty">本页暂无可预览内容。</p>') +
            "</div>" +
            '<div class="academy-wm" aria-hidden="true">' +
            tiles +
            "</div></div>" +
            '<div class="academy-actions">' +
            '<button type="button" class="ghost" data-nav="-1"' + (pageNo <= 1 ? ' disabled' : '') + '>上一页</button>' +
            '<button type="button" data-nav="1"' + (pageNo >= pageCount ? ' disabled' : '') + '>下一页</button>' +
            "</div>";
        }

        function openPage(id, index) {
          const request = ++pageRequest;
          pagePending = true;
          if (id !== currentId) viewer.innerHTML = '<p class="academy-empty">正在打开课件…</p>';
          return api("/api/academy/courses/" + encodeURIComponent(id) + "/pages/" + encodeURIComponent(index))
            .then(function (data) {
              if (dead || request !== pageRequest) {
                return;
              }
              currentId = id;
              pageCount = Number(data.pageCount) || 1;
              pageNo = Number((data.page && data.page.index) || index);
              paintPage(data);
              root.querySelectorAll(".academy-course").forEach(function (el) {
                el.classList.toggle("is-on", el.getAttribute("data-id") === id);
              });
            })
            .catch(function (err) {
              if (dead || request !== pageRequest) return;
              viewer.innerHTML =
                '<h2>在线翻页</h2><p class="academy-status error">' + escapeHtml(err.message) + "</p>";
            }).finally(function () {
              if (request === pageRequest) pagePending = false;
            });
        }

        const params = new URLSearchParams(window.location.search);
        const linkedCourse = params.get("course");
        if (params.get("upload") === "1") {
          const upload = root.querySelector(".academy-import");
          upload.open = true;
          upload.querySelector("input[name=title]").focus();
        }
        loadList().then(function () {
          if (!dead && linkedCourse && !pageRequest) return openPage(linkedCourse, 1);
        }).catch(function (err) {
          const box = root.querySelector("#academy-course-list");
          if (box) {
            box.innerHTML = '<p class="academy-status error">' + escapeHtml(err.message) + "</p>";
          }
        });

        root.querySelector("#academy-upload").addEventListener("submit", function (ev) {
          ev.preventDefault();
          const formEl = ev.currentTarget;
          const submit = formEl.querySelector("button[type=submit]");
          if (submit.disabled) return;
          const status = root.querySelector("#academy-upload-status");
          const fileInput = formEl.querySelector('input[type="file"]');
          const file = fileInput && fileInput.files && fileInput.files[0];
          if (file && /\.ppt$/i.test(file.name) && !/\.pptx$/i.test(file.name)) {
            status.textContent = "请另存为 .pptx 再上传（不支持旧版 .ppt）";
            status.className = "academy-status error";
            return;
          }
          const fd = new FormData();
          fd.append("title", formEl.elements.title.value);
          fd.append("category", formEl.elements.category.value);
          fd.append("published", formEl.elements.published.checked ? "true" : "false");
          if (file) {
            fd.append("file", file, file.name);
          }
          submit.disabled = true;
          status.textContent = "正在解析…";
          status.className = "academy-status";
          postForm("/api/academy/courses", fd)
            .then(function (data) {
              if (dead) return;
              status.textContent = "课件已导入。";
              formEl.reset();
              formEl.elements.published.checked = true;
              return loadList().then(function () {
                if (!dead && data.course && data.course.id) {
                  openPage(data.course.id, 1);
                }
              });
            })
            .catch(function (err) {
              status.textContent = err.message;
              status.className = "academy-status error";
            }).finally(function () {
              submit.disabled = false;
            });
        });

        root.querySelector("#academy-course-list").addEventListener("click", function (ev) {
          const btn = ev.target.closest("[data-id]");
          if (!btn) {
            return;
          }
          openPage(btn.getAttribute("data-id"), 1);
        });

        root.querySelector("#academy-viewer").addEventListener("click", function (ev) {
          const btn = ev.target.closest("[data-nav]");
          if (!btn || !currentId || pagePending) {
            return;
          }
          const next = pageNo + Number(btn.getAttribute("data-nav"));
          if (next < 1 || next > pageCount) {
            return;
          }
          openPage(currentId, next);
        });

        viewer.addEventListener("contextmenu", function (ev) {
          if (ev.target.closest(".academy-viewer")) {
            ev.preventDefault();
          }
        });
        viewer.addEventListener("dragstart", function (ev) {
          if (ev.target.closest(".academy-viewer")) {
            ev.preventDefault();
          }
        });

        return function () {
          dead = true;
          unmount();
        };
      }
    };
  }


  function examsPage() {
    return {
      mount: function (root) {
        const unmount = mountShell(root,
          pageHead("培训考试", "按岗位阶段在线练习，交卷后即时判分。练习成绩暂不计入晋升。") +
          '<div class="academy-tracks" id="academy-tracks" aria-label="考试档位"></div>' +
          '<section class="panel academy-paper" id="academy-paper"><p class="academy-empty">请选择一个考试档位。</p></section>'
        );
        const tracks = root.querySelector("#academy-tracks");
        const panel = root.querySelector("#academy-paper");
        let dead = false;
        let selected = "";
        let request = 0;
        let timer = null;

        function stopTimer() {
          window.clearInterval(timer);
          timer = null;
        }

        function showError(element, error) {
          element.innerHTML = '<p class="academy-status error">' + escapeHtml(error.message) + '</p>';
        }

        function loadTracks() {
          return api("/api/academy/exams/tracks").then((data) => {
            if (dead) return;
            tracks.innerHTML = (data.tracks || []).map((track) =>
              '<button type="button" class="academy-track" data-id="' + escapeHtml(track.id) +
              '"><strong>' + escapeHtml(track.name) + '</strong><span class="academy-meta">' +
              escapeHtml(track.minutes) + ' 分钟 · ' + escapeHtml(track.passScore) + ' 分及格</span><small>' +
              (track.paperReady ? escapeHtml(track.importedQuestions) + ' 题 · 可练习' : '未导入试卷') +
              '</small></button>'
            ).join("") || '<p class="academy-empty">暂无考试档位。</p>';
            highlightTrack();
          }).catch((error) => showError(tracks, error));
        }

        function highlightTrack() {
          tracks.querySelectorAll("[data-id]").forEach((button) => {
            const active = button.dataset.id === selected;
            button.classList.toggle("is-on", active);
            button.setAttribute("aria-pressed", String(active));
          });
        }

        function showResult(result) {
          panel.innerHTML = '<h2>练习结果</h2><p>' + escapeHtml(result.score) + ' 分 · ' +
            (result.passed ? "及格" : "未及格") + ' · 答对 ' + escapeHtml(result.correct) + ' / ' +
            escapeHtml(result.total) + ' 题</p><ol class="academy-answer-details">' +
            (result.detail || []).map((item) =>
              '<li>' + escapeHtml(item.stem) + '<br /><small>你的答案 ' + escapeHtml(item.picked || "未答") +
              ' · 正确答案 ' + escapeHtml(item.answer) + '</small></li>'
            ).join("") + '</ol><div class="academy-actions"><button type="button" id="academy-practice-return">返回试卷</button></div>';
          panel.querySelector("#academy-practice-return").addEventListener("click", () => openTrack(selected));
        }

        function takePaper(track, paper, currentRequest) {
          const deadline = Date.now() + Number(track.minutes) * 60000;
          panel.innerHTML = '<h2>' + escapeHtml(track.name) + '</h2><div class="academy-timer" role="timer"></div>' +
            '<form id="academy-exam-form">' + paper.questions.map((question) => {
              const name = "q-" + escapeHtml(question.index);
              return '<fieldset class="academy-q"><legend>' + escapeHtml(question.index) + '. ' + escapeHtml(question.stem) +
                '</legend>' + question.options.map((option) =>
                  '<label><input type="radio" name="' + name + '" value="' + escapeHtml(option.key) + '" /> ' +
                  escapeHtml(option.key) + '. ' + escapeHtml(option.text) + '</label>'
                ).join("") + '</fieldset>';
            }).join("") + '<div class="academy-actions"><button type="submit">交卷</button></div>' +
            '<p class="academy-status" role="status"></p></form>';
          const form = panel.querySelector("form");
          const submit = form.querySelector("button[type=submit]");
          const status = form.querySelector('[role="status"]');
          const clock = panel.querySelector('[role="timer"]');
          let frozenAnswers;

          async function submitPaper() {
            if (submit.disabled || dead || request !== currentRequest) return;
            if (!frozenAnswers) {
              frozenAnswers = Object.fromEntries(Array.from(new FormData(form), ([name, value]) => [name.slice(2), value]));
              form.querySelectorAll("input").forEach((input) => { input.disabled = true; });
            }
            stopTimer();
            submit.disabled = true;
            status.className = "academy-status";
            status.textContent = "正在判分…";
            try {
              const response = await postJson("/api/academy/exams/tracks/" + encodeURIComponent(track.id) + "/submit", {
                answers: frozenAnswers
              });
              if (!dead && currentRequest === request) showResult(response.result);
            } catch (error) {
              status.textContent = error.message;
              status.className = "academy-status error";
              submit.disabled = false;
              submit.textContent = "重试交卷";
            }
          }

          function tick() {
            const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
            clock.textContent = "剩余 " + String(Math.floor(remaining / 60)).padStart(2, "0") + ":" +
              String(remaining % 60).padStart(2, "0");
            if (!remaining) submitPaper();
          }

          form.addEventListener("submit", (event) => {
            event.preventDefault();
            submitPaper();
          });
          timer = window.setInterval(tick, 1000);
          tick();
        }

        async function openTrack(id) {
          stopTimer();
          const currentRequest = ++request;
          selected = id;
          highlightTrack();
          panel.innerHTML = '<p class="academy-empty">正在打开试卷…</p>';
          try {
            const { track, paper } = await api("/api/academy/exams/tracks/" + encodeURIComponent(id));
            if (dead || currentRequest !== request) return;
            const ready = Boolean(paper?.ready && paper.questions?.length);
            panel.innerHTML = '<h2>' + escapeHtml(track.name) + '</h2>' +
              (ready ? '<p class="academy-meta">' + escapeHtml(paper.questionCount) + ' 题 · ' + escapeHtml(track.minutes) +
                ' 分钟 · 到时交卷</p><div class="academy-actions"><button type="button" id="academy-exam-start">开始练习</button></div>' :
                '<p class="academy-empty">这一档还没有试卷。</p>') +
              (ready ? '' : '<details class="academy-import"><summary>导入试卷</summary><form class="academy-upload">' +
              '<a href="/academy-exam-template.csv" download>下载导入模板</a>' +
              '<label>试卷 <input type="file" name="file" accept=".xlsx,.csv,.json,.docx,.txt" required /></label>' +
              '<button type="submit">导入这一档</button>' +
              '<p class="academy-status" role="status"></p></form></details>');

            panel.querySelector("#academy-exam-start")?.addEventListener("click", () => takePaper(track, paper, currentRequest));
            const form = panel.querySelector("form");
            form?.addEventListener("submit", async (event) => {
              event.preventDefault();
              const button = form.querySelector("button[type=submit]");
              const status = form.querySelector('[role="status"]');
              if (button.disabled) return;
              button.disabled = true;
              status.textContent = "正在导入试卷…";
              const data = new FormData(form);
              data.set("trackId", id);
              try {
                await postForm("/api/academy/exams/papers", data);
                if (dead) return;
                await loadTracks();
                if (!dead && currentRequest === request) await openTrack(id);
              } catch (error) {
                status.textContent = error.message;
                status.className = "academy-status error";
              } finally {
                button.disabled = false;
              }
            });
          } catch (error) {
            if (!dead && currentRequest === request) showError(panel, error);
          }
        }

        tracks.addEventListener("click", (event) => {
          const button = event.target.closest("[data-id]");
          if (!button) return;
          if (panel.querySelector("#academy-exam-form") && !window.confirm("离开后将丢弃当前作答。是否继续？")) return;
          openTrack(button.dataset.id);
        });
        loadTracks();
        return () => {
          dead = true;
          stopTimer();
          unmount();
        };
      }
    };
  }

  function handbookPage() {
    return {
      mount: function (root) {
        const unmount = mountShell(root,
          pageHead("运营手册", "选择章节，查阅运营流程和作业标准。") +
          '<div class="academy-work academy-work-book">' +
          '<aside class="panel academy-side"><h2>章节目录</h2><nav class="academy-tree" id="academy-tree" aria-label="手册章节"></nav></aside>' +
          '<section class="panel academy-main" id="academy-section"><p class="academy-empty">请选择一个章节。</p></section></div>'
        );
        const tree = root.querySelector("#academy-tree");
        const panel = root.querySelector("#academy-section");
        let dead = false;
        let canEdit = false;
        let activeSection;
        let sectionRequest = 0;
        let saving = false;

        function renderBody(text) {
          return text.split("\n").filter((line) => line.trim()).map((line) => {
            const image = line.match(/^!\[(.*?)\]\((\/api\/academy\/handbook\/media\/[A-Za-z0-9._-]+)\)$/);
            if (image) {
              return '<p><img src="' + escapeHtml(image[2]) + '" alt="' + escapeHtml(image[1]) + '" /></p>';
            }
            return "<p>" + escapeHtml(line) + "</p>";
          }).join("");
        }

        function treeHtml(nodes) {
          return nodes.map((node) =>
            '<div class="academy-tree-group"><button type="button" class="academy-tree-item" data-id="' +
            escapeHtml(node.id) + '">' + escapeHtml(node.title) + '</button>' +
            ((node.children || []).length ? '<div class="academy-tree-kids">' + treeHtml(node.children) + '</div>' : '') +
            '</div>'
          ).join("");
        }

        function highlightSection() {
          tree.querySelectorAll("[data-id]").forEach((button) => {
            const active = activeSection?.id === button.dataset.id;
            button.classList.toggle("is-on", active);
            button.setAttribute("aria-current", active ? "true" : "false");
          });
        }

        function loadTree() {
          return api("/api/academy/handbook/tree").then((data) => {
            if (dead) return;
            canEdit = Boolean(data.canEdit);
            const nodes = data.tree || [];
            tree.innerHTML = nodes.length ? treeHtml(nodes) : '<p class="academy-empty">暂无章节。</p>';
            highlightSection();
          }).catch((error) => {
            tree.innerHTML = '<p class="academy-status error">' + escapeHtml(error.message) + '</p>';
          });
        }

        function renderSection(section, message = "", editOpen = false) {
          activeSection = section;
          panel.innerHTML =
            '<article class="academy-handbook-reading"><h2>' + escapeHtml(section.title) + '</h2>' +
            (section.body ? renderBody(section.body) : '<p class="academy-empty">该章节暂无正文。</p>') + '</article>' +
            (canEdit ?
              '<details class="academy-import"' + (editOpen ? ' open' : '') + '><summary>编辑本节</summary>' +
              '<div class="academy-editor"><form data-action="save"><label for="academy-section-title">标题</label><input id="academy-section-title" class="academy-title-input" name="title" required maxlength="160" value="' +
              escapeHtml(section.title) + '" /><label for="academy-section-body">正文</label><textarea id="academy-section-body" name="body" rows="9">' + escapeHtml(section.body) +
              '</textarea><div class="academy-tools"><button type="submit">保存正文</button></div></form>' +
              '<form class="academy-tools" data-action="branch"><label>下级章节 <input name="title" required maxlength="160" /></label><button type="submit">添加</button></form>' +
              '<form class="academy-tools" data-action="image"><label>插图 <input type="file" name="file" required accept="image/png,image/jpeg,image/gif,image/webp" /></label><button type="submit">插入</button></form>' +
              '<p class="academy-status" role="status">' + escapeHtml(message) + '</p></div></details>' : '');
          highlightSection();
        }

        async function openSection(id) {
          const request = ++sectionRequest;
          panel.innerHTML = '<p class="academy-empty">正在加载章节…</p>';
          try {
            const data = await api("/api/academy/handbook/sections/" + encodeURIComponent(id));
            if (!dead && request === sectionRequest) renderSection(data.section);
          } catch (error) {
            if (!dead && request === sectionRequest) panel.innerHTML = '<p class="academy-status error">' + escapeHtml(error.message) + '</p>';
          }
        }

        function hasUnsavedText() {
          const form = panel.querySelector('[data-action="save"]');
          return form && (form.elements.title.value !== activeSection.title || form.elements.body.value !== activeSection.body);
        }

        tree.addEventListener("click", (event) => {
          const button = event.target.closest("[data-id]");
          if (!button || saving) return;
          if (hasUnsavedText() && !window.confirm("本节还有未保存的修改，离开后将丢失。是否继续？")) return;
          openSection(button.dataset.id);
        });

        panel.addEventListener("submit", async (event) => {
          const form = event.target;
          const action = form.dataset.action;
          if (!action) return;
          event.preventDefault();
          if (!canEdit || !activeSection || saving) return;
          const status = panel.querySelector('[role="status"]');
          if (action === "image" && hasUnsavedText()) {
            status.textContent = "请先保存正在编辑的正文。";
            return;
          }
          saving = true;
          const button = form.querySelector("button[type=submit]");
          button.disabled = true;
          status.className = "academy-status";
          status.textContent = "正在保存…";
          const id = activeSection.id;
          const path = "/api/academy/handbook/sections/" + encodeURIComponent(id);
          try {
            if (action === "branch") {
              await postJson("/api/academy/handbook/branches", { parentId: id, title: form.elements.title.value });
              form.reset();
              status.textContent = "下级章节已添加。";
            } else {
              const data = action === "image"
                ? await postForm(path + "/images", new FormData(form))
                : await postJson(path, { title: form.elements.title.value, body: form.elements.body.value });
              if (!dead) renderSection(data.section, action === "image" ? "插图已保存。" : "正文已保存。", true);
            }
            if (!dead) await loadTree();
          } catch (error) {
            status.textContent = error.message;
            status.className = "academy-status error";
          } finally {
            saving = false;
            button.disabled = false;
          }
        });

        const linkedSection = new URLSearchParams(window.location.search).get("section");
        loadTree().then(() => {
          if (!dead && linkedSection && !sectionRequest) openSection(linkedSection);
        });
        return () => {
          dead = true;
          unmount();
        };
      }
    };
  }

  window.XmModules = window.XmModules || {};
  const courses = coursesPage();
  window.XmModules["/academy"] = dashboardPage();
  window.XmModules["/academy/courses"] = courses;
  window.XmModules["/academy/exams"] = examsPage();
  window.XmModules["/academy/handbook"] = handbookPage();
})();
