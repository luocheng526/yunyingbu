/* han submenu pages — 韩梦凯运营中心 */
(function () {
  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function ensureHanLightboxStyle() {
    if (document.getElementById("han-lightbox-css")) return;
    const style = document.createElement("style");
    style.id = "han-lightbox-css";
    style.textContent =
      ".han-lightbox{display:none;position:fixed;inset:0;z-index:20000;background:rgba(0,0,0,.78);align-items:center;justify-content:center;padding:24px}" +
      ".han-lightbox.is-open{display:flex}" +
      ".han-lightbox img{max-width:92vw;max-height:88vh;object-fit:contain;background:#fff;box-shadow:0 12px 40px rgba(0,0,0,.4)}" +
      ".han-lightbox-close{position:fixed;top:16px;right:16px;border:0;border-radius:999px;padding:8px 14px;background:#fff;cursor:pointer;z-index:20001}" +
      ".han-thumb{cursor:zoom-in}";
    document.head.appendChild(style);
  }

  function openHanLightbox(src) {
    const url = String(src || "").trim();
    if (!url) return;
    ensureHanLightboxStyle();
    let box = document.querySelector(".han-lightbox");
    if (!box) {
      box = document.createElement("div");
      box.className = "han-lightbox";
      box.innerHTML =
        '<img alt="" referrerpolicy="no-referrer" /><button type="button" class="han-lightbox-close">关闭</button>';
      document.body.appendChild(box);
      box.addEventListener("click", function (event) {
        if (event.target === box || event.target.closest(".han-lightbox-close")) {
          closeHanLightbox();
        }
      });
      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") closeHanLightbox();
      });
    }
    const img = box.querySelector("img");
    if (img) {
      img.src = url;
      img.setAttribute("referrerpolicy", "no-referrer");
    }
    box.classList.add("is-open");
  }

  function closeHanLightbox() {
    const box = document.querySelector(".han-lightbox");
    if (!box) return;
    box.classList.remove("is-open");
    const img = box.querySelector("img");
    if (img) img.removeAttribute("src");
  }

  window.XmModules = window.XmModules || {};

  const HAN_GOODS_TEAMS = ["陈晓曼组", "高明阳组", "毛永超组", "段坤孝组", "薛双双组", "韩梦凯组"];

  function tabLink(href, label, on) {
    return (
      '<a class="han-tab' +
      (on ? " is-active" : "") +
      '" href="' +
      href +
      '" data-han-tab="' +
      href +
      '">' +
      escapeHtml(label) +
      "</a>"
    );
  }

  function teamTabsHtml(team) {
    const current = String(team || "").trim();
    return (
      '<nav class="han-tabs han-tabs-sub" aria-label="商品分层小组">' +
      tabLink("/han/goods", "全部汇总", !current) +
      HAN_GOODS_TEAMS.map(function (name) {
        return tabLink("/han/goods?team=" + encodeURIComponent(name), name, current === name);
      }).join("") +
      "</nav>"
    );
  }

  const HAN_PICK_BOARDS = [
    { key: "", label: "日常选品", title: "选品数据", lead: "记录观察中的选品。默认负责人韩梦凯。" },
    { key: "trend", label: "趋势选品", title: "趋势选品", lead: "跟趋势、关键词和爆款方向，单独记一板。" },
    { key: "peers", label: "同行竞对", title: "同行竞对", lead: "盯同行店铺和竞品，和日常选品分开。" },
    { key: "new", label: "初选商品", title: "初选商品", lead: "先记观察中的初选，还没定入选。" },
    { key: "chosen", label: "入选商品", title: "入选商品", lead: "初选通过后记到这里，和初选分开。" },
  ];

  function selectionTabsHtml(board) {
    const current = String(board || "").trim();
    return (
      '<nav class="han-tabs han-tabs-sub" aria-label="选品板块">' +
      HAN_PICK_BOARDS.map(function (item) {
        const href = item.key ? "/han/selection?board=" + encodeURIComponent(item.key) : "/han/selection";
        return tabLink(href, item.label, current === item.key);
      }).join("") +
      "</nav>"
    );
  }

  function shopTabsHtml(team, shop, shops) {
    if (!team) {
      return "";
    }
    return (
      '<nav class="han-tabs han-tabs-sub" aria-label="小组店铺">' +
      tabLink("/han/goods?team=" + encodeURIComponent(team), "本组汇总", !shop) +
      (shops || [])
        .map(function (item) {
          const href =
            "/han/goods?team=" + encodeURIComponent(team) + "&store=" + encodeURIComponent(item.store);
          return tabLink(href, item.store, shop === item.store);
        })
        .join("") +
      "</nav>"
    );
  }

  function page(title, lead, body, extraTabs, afterLead) {
    ensureHanChrome();
    return (
      '<main class="page han-goods-stage">' +
      (extraTabs || "") +
      '<header class="page-head"><p class="kicker">韩梦凯运营中心</p><h1>' +
      escapeHtml(title) +
      "</h1><p class=\"lead\">" +
      escapeHtml(lead) +
      "</p>" +
      (afterLead || "") +
      "</header>" +
      body +
      "</main>"
    );
  }

  function renderRows(tbody, rows, cols, emptyText) {
    tbody.innerHTML = "";
    if (!rows || !rows.length) {
      tbody.innerHTML = '<tr><td colspan="' + cols.length + '" class="empty">' + emptyText + "</td></tr>";
      return;
    }
    rows.forEach(function (row) {
      const tr = document.createElement("tr");
      tr.innerHTML = cols
        .map(function (key) {
          return "<td>" + escapeHtml(row[key]) + "</td>";
        })
        .join("");
      tbody.appendChild(tr);
    });
  }

  function jsonFetch(url, options) {
    return fetch(url, Object.assign({ credentials: "same-origin" }, options || {})).then(function (res) {
      return res.json();
    });
  }

  window.XmModules["/han"] = {
    mount: function (root) {
      root.innerHTML = page(
        "韩梦凯运营中心",
        "任务和今日简报写入数据库，与沈子晗中心隔离。默认负责人是韩梦凯。",
        '<div class="stack"><section class="panel"><h2>新增任务</h2>' +
          '<form id="task-form"><label for="title">标题（必填）</label>' +
          '<input id="title" name="title" required placeholder="任务标题" />' +
          '<label for="task-store">店</label><input id="task-store" placeholder="韩梦凯店" />' +
          '<div class="actions"><button type="submit">添加</button></div>' +
          '<p class="msg status" id="task-msg"></p></form></section>' +
          '<section class="panel"><h2>任务列表</h2><table><thead><tr><th>标题</th><th>状态</th><th>店</th><th>负责人</th></tr></thead>' +
          '<tbody id="task-body"></tbody></table></section>' +
          '<section class="panel"><h2>今日简报</h2><form id="brief-form"><label for="brief">简报</label>' +
          '<textarea id="brief" name="text" placeholder="今日进展…"></textarea>' +
          '<div class="actions"><button type="submit">保存简报</button></div>' +
          '<p class="msg status" id="brief-msg"></p></form></section></div>',
      );

      const taskBody = root.querySelector("#task-body");
      const taskMsg = root.querySelector("#task-msg");
      const briefMsg = root.querySelector("#brief-msg");
      const briefEl = root.querySelector("#brief");
      const taskForm = root.querySelector("#task-form");
      const briefForm = root.querySelector("#brief-form");
      let dead = false;

      function load() {
        return Promise.all([jsonFetch("/api/han/tasks"), jsonFetch("/api/han/brief")]).then(function (pair) {
          if (dead) return;
          renderRows(taskBody, pair[0].tasks, ["title", "status", "store", "owner"], "暂无任务");
          briefEl.value = pair[1].text || "";
        });
      }

      function onTask(e) {
        e.preventDefault();
        jsonFetch("/api/han/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: root.querySelector("#title").value,
            store: root.querySelector("#task-store").value,
          }),
        }).then(function (json) {
          if (dead) return;
          taskMsg.textContent = json.ok ? "已添加" : json.error || "失败";
          if (json.ok) {
            root.querySelector("#title").value = "";
            return load();
          }
        });
      }

      function onBrief(e) {
        e.preventDefault();
        jsonFetch("/api/han/brief", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: briefEl.value }),
        }).then(function (json) {
          if (dead) return;
          briefMsg.textContent = json.ok ? "已保存" : "保存失败";
        });
      }

      taskForm.addEventListener("submit", onTask);
      briefForm.addEventListener("submit", onBrief);
      load().catch(function (err) {
        if (!dead) taskMsg.textContent = String(err);
      });

      return function unmount() {
        dead = true;
        taskForm.removeEventListener("submit", onTask);
        briefForm.removeEventListener("submit", onBrief);
        root.innerHTML = "";
      };
    },
  };

  window.XmModules["/han/selection"] = {
    mount: function (root) {
      const params = new URLSearchParams(window.location.search);
      const board = String(params.get("board") || "").trim();
      const spec =
        HAN_PICK_BOARDS.filter(function (item) {
          return item.key === board;
        })[0] || HAN_PICK_BOARDS[0];
      const extras = {
        trend: { label: "趋势 / 关键词", placeholder: "开学季 / 直播热搜" },
        peers: { label: "竞对店铺", placeholder: "同行店名" },
        new: { label: "初选日期", placeholder: "2026-09-12" },
        chosen: { label: "入选日期", placeholder: "2026-09-12" },
      };
      const extra = extras[spec.key];
      const nameLabel = spec.key === "peers" ? "竞品名称（必填）" : spec.key === "new" || spec.key === "chosen" ? "商品名称（必填）" : "名称（必填）";
      const listCols = spec.key
        ? spec.key === "peers"
          ? ["name", "extra", "category", "store", "status"]
          : ["name", "extra", "category", "store", "status"]
        : ["name", "store", "category", "status", "owner"];
      const listHeads = spec.key
        ? spec.key === "peers"
          ? "<th>竞品</th><th>竞对店铺</th><th>类目</th><th>我方店</th><th>状态</th>"
          : spec.key === "new"
            ? "<th>名称</th><th>初选日期</th><th>类目</th><th>店</th><th>状态</th>"
            : spec.key === "chosen"
              ? "<th>名称</th><th>入选日期</th><th>类目</th><th>店</th><th>状态</th>"
            : "<th>名称</th><th>趋势/关键词</th><th>类目</th><th>店</th><th>状态</th>"
        : "<th>名称</th><th>店</th><th>类目</th><th>状态</th><th>负责人</th>";
      root.innerHTML = page(
        spec.title,
        spec.lead,
        '<div class="stack"><section class="panel"><h2>新增' +
          escapeHtml(spec.label) +
          "</h2>" +
          '<form id="sel-form"><label for="sel-name">' +
          escapeHtml(nameLabel) +
          "</label>" +
          '<input id="sel-name" required placeholder="' +
          escapeHtml(spec.label) +
          '" />' +
          (extra
            ? "<label for=\"sel-extra\">" +
              escapeHtml(extra.label) +
              "</label><input id=\"sel-extra\" placeholder=\"" +
              escapeHtml(extra.placeholder) +
              '"' +
              (spec.key === "new" || spec.key === "chosen" ? ' type="date"' : "") +
              " />"
            : "") +
          '<label for="sel-store">' +
          (spec.key === "peers" ? "我方店" : "店") +
          '</label><input id="sel-store" placeholder="韩梦凯店" />' +
          '<label for="sel-category">类目</label><input id="sel-category" placeholder="类目" />' +
          '<label for="sel-note">备注</label><input id="sel-note" placeholder="卖点 / 风险" />' +
          '<div class="actions"><button type="submit">添加</button></div>' +
          '<p class="msg status" id="sel-msg"></p></form></section>' +
          '<section class="panel"><h2>' +
          escapeHtml(spec.label) +
          "列表</h2><table><thead><tr>" +
          listHeads +
          '</tr></thead><tbody id="sel-body"></tbody></table></section></div>',
        selectionTabsHtml(spec.key),
      );
      const body = root.querySelector("#sel-body");
      const msg = root.querySelector("#sel-msg");
      const form = root.querySelector("#sel-form");
      let dead = false;
      function loadUrl() {
        return spec.key
          ? "/api/han/picks?board=" + encodeURIComponent(spec.key)
          : "/api/han/selection";
      }
      function load() {
        return jsonFetch(loadUrl()).then(function (json) {
          if (!dead) renderRows(body, json.items, listCols, "暂无" + spec.label);
        });
      }
      function onSubmit(e) {
        e.preventDefault();
        const extraEl = root.querySelector("#sel-extra");
        const payload = {
          name: root.querySelector("#sel-name").value,
          store: root.querySelector("#sel-store").value,
          category: root.querySelector("#sel-category").value,
          note: root.querySelector("#sel-note").value,
        };
        if (spec.key) {
          payload.board = spec.key;
          payload.extra = extraEl ? extraEl.value : "";
        }
        jsonFetch(spec.key ? "/api/han/picks" : "/api/han/selection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).then(function (json) {
          if (dead) return;
          msg.textContent = json.ok ? "已添加" : json.error || "失败";
          if (json.ok) {
            form.reset();
            return load();
          }
        });
      }
      form.addEventListener("submit", onSubmit);
      load().catch(function (err) {
        if (!dead) msg.textContent = String(err);
      });
      return function unmount() {
        dead = true;
        form.removeEventListener("submit", onSubmit);
        root.innerHTML = "";
      };
    },
  };

  window.XmModules["/han/goods"] = {
    mount: function (root) {
      const layers = [
        {
          name: "头部产品",
          color: "#f4b183",
          hint: "满足以下参考条件：1.退货率20%以下  2.推广花费占比42%以下  3.近7天日成交金额2000元以上  4.成交转化率7%以上  5.近30天转化率不合格的需要优化转化率",
          cols: [
            ["image", "主图"],
            ["spu", "SPU"],
            ["firstSku", "第一个sku"],
            ["hotSell", "全网热销"],
            ["reviewCount", "评价数"],
            ["shareCount", "晒单数"],
            ["qaVideo", "问答/视频logo"],
            ["returnM5", "BI 5月退货率"],
            ["returnM6", "BI 6月退货率"],
            ["returnM7", "BI 7月退货率"],
            ["returnM8", "BI 8月退货率"],
            ["orders30d", "近30天真实单量"],
            ["fulfillNote", "京仓/线下/拍单/无锡中转"],
            ["jdStock", "京仓库存"],
            ["remark", "备注"],
          ],
        },
        {
          name: "中部产品",
          color: "#ffe699",
          hint: "满足以下参考条件：1.成交3单以上  2.退货率25%以下  3.推广花费占比40%以下  4.近7天日成交金额1000元以上  5.成交转化率5%以上  6.近30天转化率不合格的需要优化转化率",
          cols: null,
        },
        {
          name: "尾部产品",
          color: "#c6e0b4",
          hint: "满足以下参考条件：1.成交3单以上  2.退货率25-30%之间  3.推广花费占比35%以下  4.近7天日成交金额1000元以上  5.成交转化率5%以上  6.近30天转化率不合格的需要优化",
          cols: null,
        },
        {
          name: "动销产品",
          color: "#bdd7ee",
          hint: "满足以下参考条件：1.超过3单的以上的看退货率  2.退货率在25-30%加到尾部  3.退货率在25%以下加到中部",
          cols: [
            ["image", "主图"],
            ["spu", "SPU"],
            ["firstSku", "第一个sku"],
            ["hotSell", "全网热销"],
            ["reviewCount", "评价数"],
            ["shareCount", "晒单数"],
            ["returnM5", "BI 5月退货率"],
            ["returnM6", "BI 6月退货率"],
            ["returnM7", "BI 7月退货率"],
            ["returnM8", "BI 8月退货率"],
            ["orders30d", "近30天真实单量"],
            ["fulfillNote", "京仓/线下/拍单/无锡中转"],
            ["jdStock", "京仓库存"],
            ["remark", "备注"],
          ],
        },
        {
          name: "测新产品",
          color: "#d9d2e9",
          hint: "满足以下参考条件：1.新上架未出单 基础优化完成 评价至少1条  2.花费本身产品价格的35%未出单产品暂停测新",
          cols: [
            ["image", "主图"],
            ["spu", "SPU"],
            ["firstSku", "第一个sku"],
            ["hotSell", "全网热销"],
            ["reviewCount", "评价数"],
            ["shareCount", "晒单数"],
            ["listedOn", "上架时间"],
            ["hasNewBadge", "是否有新品标"],
            ["remark", "备注"],
          ],
        },
        {
          name: "待做单产品",
          color: "#f8cbad",
          hint: "上架后做单 做单之后直接上车",
          cols: [
            ["image", "主图"],
            ["spu", "SPU"],
            ["firstSku", "第一个sku"],
            ["hotSell", "全网热销"],
            ["price", "价格"],
            ["listedOn", "上架时间"],
            ["needOrder", "需做单数量和时间"],
            ["remark", "备注"],
          ],
        },
      ];
      layers[1].cols = layers[0].cols;
      layers[2].cols = layers[0].cols;
      const teams = HAN_GOODS_TEAMS;
      const params = new URLSearchParams(window.location.search);
      const team = (params.get("team") || "").trim();
      const shop = (params.get("store") || "").trim();
      const summaryView = !shop;
      layers.forEach(function (layer) {
        const lead = summaryView
          ? [
              ["store", "店铺"],
              ["_layer", "调动"],
            ]
          : [["_layer", "调动"]];
        layer.cols = lead.concat(layer.cols);
      });
      const totalCols = layers.reduce(function (sum, layer) {
        return sum + layer.cols.length;
      }, 0);

      function inputType(key) {
        if (key === "listedOn") return "date";
        if (key === "price") return "number";
        return "text";
      }

      function layerSelect(row) {
        return (
          '<select class="han-layer-pick" data-id="' +
          escapeHtml(row.id) +
          '">' +
          layers
            .map(function (layer) {
              return (
                '<option value="' +
                escapeHtml(layer.name) +
                '"' +
                (row.layer === layer.name ? " selected" : "") +
                ">" +
                escapeHtml(layer.name) +
                "</option>"
              );
            })
            .join("") +
          "</select>"
        );
      }

      function isImageUrl(value) {
        const text = String(value || "").trim();
        return /^https?:\/\//i.test(text) || /^\/\//.test(text);
      }

      function imageInput(id, key, value, extra) {
        return (
          '<input class="han-cell" data-id="' +
          escapeHtml(id) +
          '" data-key="' +
          key +
          '" type="' +
          inputType(key) +
          '" value="' +
          escapeHtml(value) +
          '"' +
          (extra || "") +
          " />"
        );
      }

      function thumbBoxHtml(attrs, value) {
        const src = String(value || "").trim();
        const hidden =
          '<input class="han-cell" type="hidden" ' +
          attrs +
          ' data-key="image" value="' +
          escapeHtml(src) +
          '" />';
        if (isImageUrl(src)) {
          return (
            '<div class="han-thumb-box">' +
            hidden +
            '<img class="han-thumb" src="' +
            escapeHtml(src) +
            '" alt="" title="双击看大图" referrerpolicy="no-referrer" decoding="async" />' +
            "</div>"
          );
        }
        return (
          '<div class="han-thumb-box han-thumb-empty" title="双击粘贴主图链接">' +
          hidden +
          "<span>无图</span></div>"
        );
      }

      function cellHtml(row, key) {
        if (key === "_layer") {
          return '<td class="han-layer-cell">' + layerSelect(row) + "</td>";
        }
        if (key === "store") {
          return (
            '<td class="han-store-cell">' +
            '<span class="han-cell-view">' +
            escapeHtml(row.store || "") +
            "</span></td>"
          );
        }
        const value = row[key] || "";
        if (key === "image") {
          return (
            '<td class="han-img-cell">' +
            thumbBoxHtml('data-id="' + escapeHtml(row.id) + '"', value) +
            "</td>"
          );
        }
        return (
          '<td class="han-plain-cell">' +
          '<span class="han-cell-view">' +
          escapeHtml(value) +
          "</span>" +
          imageInput(row.id, key, value, "") +
          '<i class="han-row-resizer"></i></td>'
        );
      }

      function field(name, label) {
        return (
          "<label>" +
          escapeHtml(label) +
          '<input data-rule="' +
          escapeHtml(name) +
          '" type="number" step="any" /></label>'
        );
      }

      const periods = (function () {
        const now = new Date();
        const month = now.getFullYear() + "年" + (now.getMonth() + 1) + "月";
        const weekday = now.getDay() || 7;
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - weekday + 1);
        const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
        function md(d) {
          return d.getMonth() + 1 + "/" + d.getDate();
        }
        return { month: month, week: md(start) + "-" + md(end) };
      })();

      root.innerHTML = page(
        summaryView ? (team || "全部汇总") : shop,
        summaryView
          ? team
            ? "直接抓「" +
              escapeHtml(team) +
              "」各店已经分好的头部、中部、尾部，不重算。店铺从组织中心抓取。点下面店铺名再进单店表，可改本店规则和导入。"
            : "直接抓六个小组各店已经分好的头部、中部、尾部，不重算。每层最前一列是店铺名。点右侧小组看该组全部店。"
          : team + " · " + shop + "。本店可自定义分类规则；导入和分类只按本店规则。拖动表格移动，拖表头右边调列宽，双击格子编辑，双击主图看大图。",
        '<style>' +
          ".han-sheet-wrap{background:#fff;border:1px solid #c6c6c6}" +
          ".han-sheet-viewbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border-bottom:1px solid #e5e7eb;background:#f8fafc}" +
          ".han-sheet-viewbar .han-muted{font-size:12px;color:#6b7280}" +
          ".han-sheet-viewbar .han-sheet-size-reset{min-height:30px;padding:4px 12px;border:0;border-radius:999px;background:#111827;color:#fff;font-size:12px;cursor:pointer}" +
          ".han-sheet-viewport{overflow:auto;cursor:grab;background:#f4f6f9;height:min(72vh,860px);min-height:420px;position:relative}" +
          ".han-sheet-viewport.is-panning{cursor:grabbing}" +
          ".han-sheet-pan{width:max-content}" +
          ".han-sheet{border-collapse:collapse;font-size:12px;min-width:2200px;background:#fff;table-layout:fixed}" +
          ".han-sheet th,.han-sheet td{border:1px solid #b1b1b1;padding:4px 6px;white-space:nowrap;vertical-align:middle;position:relative}" +
          ".han-sheet .han-sheet-title{text-align:center;font-size:20px;font-weight:700;background:#fff2cc}" +
          ".han-sheet .han-sheet-group{text-align:center;font-weight:700}" +
          ".han-sheet .han-sheet-hint{white-space:normal;min-width:160px;max-width:220px;font-size:11px;line-height:1.45;color:#444;background:#fafafa}" +
          ".han-sheet .han-sheet-col{background:#f3f3f3;font-weight:600;min-width:72px}" +
          ".han-store-cell{font-weight:700;background:#fff7ed;min-width:96px}" +
          ".han-col-resizer{position:absolute;top:0;right:-3px;width:7px;height:100%;cursor:col-resize;z-index:2}" +
          ".han-row-resizer{position:absolute;left:0;right:0;bottom:-3px;height:7px;cursor:row-resize;z-index:2}" +
          ".han-cell-view{display:block;min-height:22px;min-width:56px;padding:2px 4px}" +
          ".han-plain-cell .han-cell{display:none;width:100%;min-width:56px;border:0;background:#fffde7;padding:2px 4px}" +
          ".han-plain-cell.is-editing .han-cell-view{display:none}" +
          ".han-plain-cell.is-editing .han-cell{display:block}" +
          ".han-sheet input{width:92px;border:0;background:#fffde7;padding:2px 4px}" +
          ".han-img-cell{width:64px;min-width:64px;text-align:center;padding:4px}" +
          ".han-thumb-box{width:56px;height:56px;margin:0 auto;display:flex;align-items:center;justify-content:center;background:#fff}" +
          ".han-thumb{display:block;width:56px;height:56px;object-fit:cover;border:1px solid #d1d5db;background:#fff}" +
          ".han-thumb-empty{border:1px dashed #d1d5db;color:#9ca3af;font-size:11px}" +
          ".han-lightbox{display:none;position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.72);align-items:center;justify-content:center}" +
          ".han-lightbox.is-open{display:flex}" +
          ".han-lightbox img{max-width:90vw;max-height:86vh;box-shadow:0 12px 40px rgba(0,0,0,.35);background:#fff}" +
          ".han-lightbox-close{position:absolute;top:16px;right:16px;border:0;border-radius:999px;padding:8px 14px;background:#fff;cursor:pointer}" +
          ".han-sheet button{font-size:12px;padding:2px 8px}" +
          ".han-sheet-msg{margin:0.5rem 0 0;min-height:1.2em}" +
          ".han-sheet-toolbar{display:flex;justify-content:flex-end;gap:8px;margin:0 0 10px;flex-wrap:wrap}" +
          ".han-sheet-toolbar button,.han-sheet-toolbar label{min-height:34px;padding:6px 14px;border:0;border-radius:999px;background:#111827;color:#fff;font-size:13px;font-weight:600;cursor:pointer}" +
          ".han-sheet-toolbar .han-export-btn{background:#2563eb}" +
          ".han-sheet-toolbar .han-tpl-btn{background:#6b7280}" +
          ".han-sheet-toolbar .han-class-btn{background:#0f766e}" +
          ".han-sheet-toolbar .han-rules-btn{background:#7c3aed}" +
          ".han-sheet select{max-width:88px;border:0;background:#ecfeff;font-size:12px}" +
          ".han-rules{display:none;margin:0 0 12px;padding:12px 14px;background:#fff;border:1px solid #ddd}" +
          ".han-rules.is-open{display:block}" +
          ".han-rules h3{margin:0 0 8px;font-size:14px}" +
          ".han-rules .han-rules-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px 14px}" +
          ".han-rules label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#374151}" +
          ".han-rules input{min-height:30px;padding:4px 8px;border:1px solid #d1d5db}" +
          ".han-rules .han-rules-actions{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}" +
          ".han-rules .han-rules-actions button{min-height:32px;padding:6px 12px;border:0;border-radius:999px;color:#fff;cursor:pointer}" +
          ".han-rules #han-rules-save{background:#0f766e}" +
          ".han-rules #han-rules-reset{background:#6b7280}" +
          ".han-plans{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0 0}" +
          ".han-plan{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px}" +
          ".han-plan h3{margin:0 0 8px;font-size:14px;display:flex;justify-content:space-between;gap:8px}" +
          ".han-plan h3 span{font-size:12px;font-weight:500;color:#6b7280}" +
          ".han-plan ul{list-style:none;margin:0;padding:0;max-height:140px;overflow:auto}" +
          ".han-plan li{display:flex;align-items:center;gap:8px;padding:3px 0;font-size:13px}" +
          ".han-plan li.is-done span{text-decoration:line-through;color:#9ca3af}" +
          ".han-plan .han-plan-empty{color:#9ca3af}" +
          ".han-plan .han-plan-del{border:0;background:transparent;color:#9ca3af;cursor:pointer}" +
          ".han-plan-add{display:flex;gap:6px;margin-top:8px}" +
          ".han-plan-add input{flex:1;min-height:30px;border:1px solid #d1d5db;border-radius:6px;padding:4px 8px}" +
          ".han-plan-add button{border:0;border-radius:6px;background:#111827;color:#fff;padding:4px 10px;cursor:pointer}" +
          "@media (max-width:900px){.han-plans{grid-template-columns:1fr}}" +
          "</style>" +
          '<div class="han-sheet-toolbar">' +
          (summaryView
            ? '<button type="button" class="han-export-btn" id="han-export">导出</button>'
            : '<button type="button" class="han-rules-btn" id="han-rules-toggle">本店分类规则</button>' +
              '<button type="button" class="han-class-btn" id="han-classify">按本店规则分类</button>' +
              '<button type="button" class="han-export-btn" id="han-export">导出</button>' +
              '<label class="han-import-btn">导入原始数据<input id="han-import" type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden /></label>' +
              '<button type="button" class="han-tpl-btn" id="han-tpl">下载模板</button>') +
          '</div><p class="msg status han-sheet-msg" id="prod-msg" role="status"></p>' +
          (summaryView
            ? ""
            : '<div class="han-rules" id="han-rules">' +
          "<h3>本店分类规则</h3>" +
          '<p class="lead" id="han-rules-status">未保存过则用初版默认值，只作用于当前店铺。</p>' +
          '<div class="han-rules-grid">' +
          field("head.returnMax", "头部 退货率上限 %") +
          field("head.spendMax", "头部 花费占比上限 %") +
          field("head.gmvMin", "头部 近7天日成交下限") +
          field("head.convMin", "头部 转化率下限 %") +
          field("mid.ordersMin", "中部 成交单量下限") +
          field("mid.returnMax", "中部 退货率上限 %") +
          field("mid.spendMax", "中部 花费占比上限 %") +
          field("mid.gmvMin", "中部 近7天日成交下限") +
          field("mid.convMin", "中部 转化率下限 %") +
          field("tail.ordersMin", "尾部 成交单量下限") +
          field("tail.returnMin", "尾部 退货率下限 %") +
          field("tail.returnMax", "尾部 退货率上限 %") +
          field("tail.spendMax", "尾部 花费占比上限 %") +
          field("tail.gmvMin", "尾部 近7天日成交下限") +
          field("tail.convMin", "尾部 转化率下限 %") +
          field("moving.ordersMin", "动销 超过单量看退货率") +
          field("testNew.reviewMin", "测新 评价数下限") +
          "</div>" +
          '<div class="han-rules-actions">' +
          '<button type="button" id="han-rules-save">保存本店规则</button>' +
          '<button type="button" id="han-rules-reset">恢复默认</button></div></div>') +
          '<div class="han-sheet-wrap">' +
          '<div class="han-sheet-viewbar">' +
          '<button type="button" class="han-sheet-size-reset" id="han-sheet-size-reset">复位格子</button>' +
          '<span class="han-muted">拖动移动 · 拖表头右边调列宽 · 拖行底调行高 · 点复位回到原始大小 · 双击格子编辑 · 双击主图看大图</span></div>' +
          '<div class="han-sheet-viewport" data-han-sheet>' +
          '<div class="han-sheet-pan"><table class="han-sheet" id="han-sheet">' +
          "<thead></thead><tbody></tbody></table></div></div></div>",
        teamTabsHtml(team) + '<div id="han-shop-tabs"></div>',
        summaryView
          ? ""
          : '<div class="han-plans">' +
            '<section class="han-plan" data-kind="month"><h3>本月任务规划<span>' +
            escapeHtml(periods.month) +
            "</span></h3><ul id=\"han-month-list\"></ul>" +
            '<div class="han-plan-add"><input id="han-month-input" placeholder="添加本月任务" /><button type="button" id="han-month-add">添加</button></div></section>' +
            '<section class="han-plan" data-kind="week"><h3>本周任务规划<span>' +
            escapeHtml(periods.week) +
            "</span></h3><ul id=\"han-week-list\"></ul>" +
            '<div class="han-plan-add"><input id="han-week-input" placeholder="添加本周任务" /><button type="button" id="han-week-add">添加</button></div></section>' +
            "</div>",
      );

      const table = root.querySelector("#han-sheet");
      const thead = table.querySelector("thead");
      const tbody = table.querySelector("tbody");
      const msg = root.querySelector("#prod-msg");
      const monthList = root.querySelector("#han-month-list");
      const weekList = root.querySelector("#han-week-list");
      const monthInput = root.querySelector("#han-month-input");
      const weekInput = root.querySelector("#han-week-input");
      const monthAdd = root.querySelector("#han-month-add");
      const weekAdd = root.querySelector("#han-week-add");
      let items = [];
      let monthItems = [];
      let weekItems = [];
      let dead = false;

      function paintPlanList(el, rows) {
        if (!rows.length) {
          el.innerHTML = '<li class="han-plan-empty">还没有任务</li>';
          return;
        }
        el.innerHTML = rows
          .map(function (row) {
            return (
              '<li class="' +
              (row.done ? "is-done" : "") +
              '" data-id="' +
              escapeHtml(row.id) +
              '"><input type="checkbox" class="han-plan-done"' +
              (row.done ? " checked" : "") +
              " /><span>" +
              escapeHtml(row.text) +
              '</span><button type="button" class="han-plan-del" aria-label="删除">×</button></li>'
            );
          })
          .join("");
      }

      function paintPlans() {
        paintPlanList(monthList, monthItems);
        paintPlanList(weekList, weekItems);
      }

      function savePlans() {
        return jsonFetch("/api/han/shop-plans", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            team: team,
            store: shop,
            monthItems: monthItems,
            weekItems: weekItems,
          }),
        }).then(function (json) {
          if (dead) return json;
          if (!json.ok) {
            msg.textContent = json.error || "任务规划保存失败";
            return json;
          }
          monthItems = json.monthItems || [];
          weekItems = json.weekItems || [];
          paintPlans();
          return json;
        });
      }

      function loadPlans() {
        return jsonFetch(
          "/api/han/shop-plans?team=" + encodeURIComponent(team) + "&store=" + encodeURIComponent(shop),
        ).then(function (json) {
          if (dead || !json.ok) return json;
          monthItems = json.monthItems || [];
          weekItems = json.weekItems || [];
          paintPlans();
          return json;
        });
      }

      function addPlan(kind) {
        const input = kind === "month" ? monthInput : weekInput;
        const text = String(input.value || "").trim();
        if (!text) return;
        const row = { id: String(Date.now()), text: text, done: false };
        if (kind === "month") monthItems = monthItems.concat([row]);
        else weekItems = weekItems.concat([row]);
        input.value = "";
        paintPlans();
        savePlans();
      }

      function onPlanClick(e) {
        const li = e.target.closest("li[data-id]");
        if (!li) return;
        const box = e.target.closest(".han-plan");
        const kind = box && box.getAttribute("data-kind");
        const id = li.getAttribute("data-id");
        const list = kind === "week" ? weekItems : monthItems;
        if (e.target.classList.contains("han-plan-del")) {
          const next = list.filter(function (row) {
            return row.id !== id;
          });
          if (kind === "week") weekItems = next;
          else monthItems = next;
          paintPlans();
          savePlans();
          return;
        }
        if (e.target.classList.contains("han-plan-done")) {
          const next = list.map(function (row) {
            if (row.id !== id) return row;
            return { id: row.id, text: row.text, done: e.target.checked };
          });
          if (kind === "week") weekItems = next;
          else monthItems = next;
          paintPlans();
          savePlans();
        }
      }

      function paintHead() {
        const title =
          '<tr><th class="han-sheet-title" colspan="' + totalCols + '">' +
          (summaryView
            ? team
              ? escapeHtml(team) + " · 本组产品分层汇总"
              : "全部小组 · 店铺产品分层汇总"
            : escapeHtml(shop) + " · " + escapeHtml(team) + " · 店铺产品分层表") +
          "</th></tr>";
        const groups = "<tr>" + layers.map(function (layer) {
          return (
            '<th class="han-sheet-group" colspan="' +
            layer.cols.length +
            '" style="background:' +
            layer.color +
            '">' +
            escapeHtml(layer.name) +
            "</th>"
          );
        }).join("") + "</tr>";
        const hints = "<tr>" + layers.map(function (layer) {
          return (
            '<th class="han-sheet-hint" colspan="' +
            layer.cols.length +
            '">' +
            escapeHtml(layer.hint) +
            "</th>"
          );
        }).join("") + "</tr>";
        const cols = "<tr>" + layers.map(function (layer) {
          return layer.cols.map(function (pair) {
            return '<th class="han-sheet-col">' + escapeHtml(pair[1]) + '<i class="han-col-resizer"></i></th>';
          }).join("");
        }).join("") + "</tr>";
        thead.innerHTML = title + groups + hints + cols;
      }

      function addRowHtml() {
        if (summaryView) return "";
        return (
          "<tr>" +
          layers
            .map(function (layer, i) {
              return layer.cols
                .map(function (pair) {
                  const key = pair[0];
                  if (key === "_layer") {
                    return "<td></td>";
                  }
                  if (key === "image") {
                    return (
                      '<td class="han-img-cell">' +
                      thumbBoxHtml('data-layer="' + i + '"', "") +
                      "</td>"
                    );
                  }
                  return (
                    "<td><input data-layer=\"" +
                    i +
                    '" data-key="' +
                    key +
                    '" type="' +
                    inputType(key) +
                    '"' +
                    (key === "spu" ? ' placeholder="SPU"' : "") +
                    " /></td>"
                  );
                })
                .join("");
            })
            .join("") +
          "</tr><tr>" +
          layers
            .map(function (layer, i) {
              return (
                '<td colspan="' +
                layer.cols.length +
                '"><button type="button" class="han-sheet-add" data-layer="' +
                i +
                '">添加到' +
                escapeHtml(layer.name) +
                "</button></td>"
              );
            })
            .join("") +
          "</tr>"
        );
      }

      function paintBody() {
        const grouped = layers.map(function (layer) {
          return items.filter(function (row) {
            return row.layer === layer.name;
          });
        });
        const max = Math.max.apply(
          null,
          grouped.map(function (rows) {
            return rows.length;
          }).concat([0]),
        );
        let html = "";
        for (let r = 0; r < max; r += 1) {
          html += "<tr>";
          layers.forEach(function (layer, i) {
            const row = grouped[i][r];
            if (!row) {
              html += layer.cols.map(function () {
                return "<td></td>";
              }).join("");
              return;
            }
            html += layer.cols.map(function (pair) {
              return cellHtml(row, pair[0]);
            }).join("");
          });
          html += "</tr>";
        }
        tbody.innerHTML = html + addRowHtml();
      }

      function load() {
        const productsUrl = shop
          ? "/api/han/products?team=" + encodeURIComponent(team) + "&store=" + encodeURIComponent(shop)
          : team
            ? "/api/han/products?team=" + encodeURIComponent(team)
            : "/api/han/products";
        const jobs = [jsonFetch(productsUrl)];
        if (team) jobs.push(jsonFetch("/api/han/shops?team=" + encodeURIComponent(team)));
        return Promise.all(jobs).then(function (pair) {
          if (dead) return;
          items = pair[0].items || [];
          if (summaryView) {
            items = items.slice().sort(function (a, b) {
              const storeCmp = String(a.store || "").localeCompare(String(b.store || ""), "zh");
              if (storeCmp) return storeCmp;
              return Number(a.id) - Number(b.id);
            });
          }
          const shopTabs = root.querySelector("#han-shop-tabs");
          if (shopTabs && pair[1]) shopTabs.innerHTML = shopTabsHtml(team, shop, pair[1].items || []);
          paintBody();
        });
      }

      function onAdd(e) {
        const btn = e.target.closest(".han-sheet-add");
        if (!btn) return;
        const index = Number(btn.getAttribute("data-layer"));
        const layer = layers[index];
        const body = { layer: layer.name, team: team, store: shop };
        root.querySelectorAll('input[data-layer="' + index + '"]').forEach(function (el) {
          body[el.getAttribute("data-key")] = el.value;
        });
        jsonFetch("/api/han/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }).then(function (json) {
          if (dead) return;
          msg.textContent = json.ok ? "已写入" + layer.name : json.error || "失败";
          if (json.ok) return load();
        });
      }

      const exportBtn = root.querySelector("#han-export");
      const importInput = root.querySelector("#han-import");
      const tplBtn = root.querySelector("#han-tpl");
      const classifyBtn = root.querySelector("#han-classify");
      const rulesBox = root.querySelector("#han-rules");
      const rulesToggle = root.querySelector("#han-rules-toggle");
      const rulesSave = root.querySelector("#han-rules-save");
      const rulesReset = root.querySelector("#han-rules-reset");
      const rulesStatus = root.querySelector("#han-rules-status");
      const csvHeader =
        "SPU,第一个sku,退货率,推广花费占比,近7天日成交金额,成交转化率,成交单量,评价数,上架时间,价格,主图,备注";

      function savePatch(id, patch) {
        return jsonFetch("/api/han/products/" + encodeURIComponent(id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }).then(function (json) {
          if (dead) return json;
          msg.textContent = json.ok ? "已保存" : json.error || "保存失败";
          if (json.ok && patch.layer) {
            return load();
          }
          if (json.ok && json.item) {
            items = items.map(function (row) {
              return String(row.id) === String(id) ? json.item : row;
            });
          }
          return json;
        });
      }

      function downloadText(name, text) {
        const blob = new Blob(["\uFEFF" + text], { type: "text/csv; charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        URL.revokeObjectURL(a.href);
      }

      function onExport() {
        const url = shop
          ? "/api/han/products.csv?team=" +
            encodeURIComponent(team) +
            "&store=" +
            encodeURIComponent(shop)
          : team
            ? "/api/han/products.csv?team=" + encodeURIComponent(team)
            : "/api/han/products.csv";
        fetch(url, { credentials: "same-origin" })
          .then(function (res) {
            return res.blob();
          })
          .then(function (blob) {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = (shop || team || "全部汇总") + "-分层表.csv";
            a.click();
            URL.revokeObjectURL(a.href);
          })
          .catch(function (err) {
            if (!dead) msg.textContent = String(err);
          });
      }

      function onTpl() {
        downloadText("商品分层导入模板.csv", csvHeader + "\n");
      }

      function applyHints(hints) {
        if (!hints) return;
        layers.forEach(function (layer) {
          if (hints[layer.name]) layer.hint = hints[layer.name];
        });
        paintHead();
      }

      function fillRules(rules) {
        if (!rules) return;
        Array.prototype.forEach.call(root.querySelectorAll("[data-rule]"), function (input) {
          const path = input.getAttribute("data-rule").split(".");
          const group = rules[path[0]] || {};
          input.value = group[path[1]] == null ? "" : group[path[1]];
        });
      }

      function readRules() {
        const rules = { head: {}, mid: {}, tail: {}, moving: {}, testNew: {} };
        Array.prototype.forEach.call(root.querySelectorAll("[data-rule]"), function (input) {
          const path = input.getAttribute("data-rule").split(".");
          rules[path[0]][path[1]] = Number(input.value);
        });
        return rules;
      }

      function loadRules() {
        return jsonFetch(
          "/api/han/shop-rules?team=" + encodeURIComponent(team) + "&store=" + encodeURIComponent(shop),
        ).then(function (json) {
          if (dead || !json.ok) return json;
          fillRules(json.rules);
          applyHints(json.hints);
          rulesStatus.textContent = json.custom
            ? "当前使用本店已保存规则。"
            : "当前使用初版默认规则，保存后只改本店。";
          return json;
        });
      }

      function onToggleRules() {
        rulesBox.classList.toggle("is-open");
      }

      function onSaveRules() {
        jsonFetch("/api/han/shop-rules", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ team: team, store: shop, rules: readRules() }),
        }).then(function (json) {
          if (dead) return;
          if (!json.ok) {
            msg.textContent = json.error || "保存规则失败";
            return;
          }
          fillRules(json.rules);
          applyHints(json.hints);
          rulesStatus.textContent = "已保存本店规则。";
          msg.textContent = "本店规则已保存，可点「按本店规则分类」重算。";
        });
      }

      function onResetRules() {
        jsonFetch(
          "/api/han/shop-rules?team=" + encodeURIComponent(team) + "&store=" + encodeURIComponent(shop),
          { method: "DELETE" },
        ).then(function (json) {
          if (dead) return;
          if (!json.ok) {
            msg.textContent = json.error || "恢复失败";
            return;
          }
          fillRules(json.rules);
          applyHints(json.hints);
          rulesStatus.textContent = "已恢复初版默认规则。";
          msg.textContent = "本店已恢复默认规则。";
        });
      }

      function onClassify() {
        if (summaryView) return;
        jsonFetch("/api/han/products/classify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ team: team, store: shop }),
        }).then(function (json) {
          if (dead) return;
          msg.textContent = json.ok ? "已按本店规则调动" + (json.count || 0) + "条" : json.error || "分类失败";
          if (json.ok) return load();
        });
      }

      function onSheetChange(e) {
        const pick = e.target.closest(".han-layer-pick");
        if (!pick) return;
        savePatch(pick.getAttribute("data-id"), { layer: pick.value });
      }

      function refreshThumb(input) {
        if (input.getAttribute("data-key") !== "image") return;
        const box = input.closest(".han-thumb-box") || input.parentNode;
        if (!box) return;
        const src = String(input.value || "").trim();
        let img = box.querySelector("img.han-thumb");
        const empty = box.querySelector("span");
        if (isImageUrl(src)) {
          box.classList.remove("han-thumb-empty");
          box.removeAttribute("title");
          if (empty && empty.parentNode) empty.parentNode.removeChild(empty);
          if (!img) {
            img = document.createElement("img");
            img.className = "han-thumb";
            img.alt = "";
            img.setAttribute("referrerpolicy", "no-referrer");
            img.setAttribute("decoding", "async");
            box.appendChild(img);
          }
          img.src = src;
        } else {
          box.classList.add("han-thumb-empty");
          box.setAttribute("title", "双击粘贴主图链接");
          if (img && img.parentNode) img.parentNode.removeChild(img);
          if (!box.querySelector("span")) {
            const mark = document.createElement("span");
            mark.textContent = "无图";
            box.appendChild(mark);
          }
        }
      }

      function setImageUrl(input, src) {
        input.value = String(src || "").trim();
        refreshThumb(input);
        const id = input.getAttribute("data-id");
        if (id) savePatch(id, { image: input.value });
      }

      function endCellEdit(td, save) {
        if (!td || !td.classList.contains("is-editing")) return;
        const input = td.querySelector("input.han-cell");
        const view = td.querySelector(".han-cell-view");
        td.classList.remove("is-editing");
        if (!input) return;
        if (save === false) {
          input.value = view ? view.textContent : input.value;
          return;
        }
        if (view) view.textContent = input.value;
        const id = input.getAttribute("data-id");
        const key = input.getAttribute("data-key");
        if (!id || !key) return;
        const patch = {};
        patch[key] = input.value;
        savePatch(id, patch);
      }
      function beginCellEdit(td) {
        if (!td || !td.classList.contains("han-plain-cell")) return;
        root.querySelectorAll(".han-plain-cell.is-editing").forEach(function (open) {
          if (open !== td) endCellEdit(open, true);
        });
        td.classList.add("is-editing");
        const input = td.querySelector("input.han-cell");
        if (!input) return;
        input.focus();
        if (input.select) input.select();
      }
      function onSheetBlur(e) {
        const input = e.target.closest("input.han-cell");
        if (!input) return;
        if (input.getAttribute("data-key") === "image") {
          refreshThumb(input);
          const id = input.getAttribute("data-id");
          if (id) savePatch(id, { image: input.value });
          return;
        }
        endCellEdit(input.closest(".han-plain-cell"), true);
      }
      function onSheetKeydown(e) {
        const input = e.target.closest(".han-plain-cell.is-editing input.han-cell");
        if (!input) return;
        if (e.key === "Enter") {
          e.preventDefault();
          input.blur();
        }
        if (e.key === "Escape") {
          e.preventDefault();
          endCellEdit(input.closest(".han-plain-cell"), false);
        }
      }

      async function onImport(e) {
        const file = e.target.files && e.target.files[0];
        e.target.value = "";
        if (!file || e.target.disabled) return;
        e.target.disabled = true;
        msg.textContent = "正在导入商品数据…";
        try {
          let url = "/api/han/products/import";
          let contentType = "application/json";
          let body;
          if (/\.xlsx$/i.test(file.name)) {
            url += "-file?" + new URLSearchParams({ team, store: shop, filename: file.name });
            contentType = "application/octet-stream";
            body = file;
          } else if (/\.csv$/i.test(file.name)) {
            const bytes = await file.arrayBuffer();
            let csv;
            try {
              csv = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
            } catch {
              csv = new TextDecoder("gb18030").decode(bytes);
            }
            body = JSON.stringify({ team, store: shop, csv });
          } else {
            throw new Error("请选择 .xlsx 或 .csv 数据文件");
          }
          const response = await fetch(url, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": contentType },
            body,
          });
          const result = await response.json().catch(() => null);
          if (!response.ok || !result?.ok) {
            throw new Error(result?.error || (response.status === 413 ? "文件内容过多，请分批导入" : "导入失败，请重试"));
          }
          if (dead) return;
          const count = result.created?.length || 0;
          const skipped = result.skipped || 0;
          if (!count && !skipped) {
            msg.textContent = "没有可导入的商品，请先填写模板";
            return;
          }
          const summary = "导入完成，新增 " + count + " 条，失败 " + skipped + " 条";
          const issues = (result.errors || []).slice(0, 3).map(({ spu, error }) =>
            (spu ? spu + "：" : "") + (error === "name or spu required" ? "缺少商品名称、SPU 或 SKU" : error));
          msg.textContent = [summary, ...issues].join("。");
          if (count) await load().catch(() => { if (!dead) msg.textContent += "。列表刷新失败，请刷新页面核对"; });
        } catch (error) {
          if (!dead) msg.textContent = error.message || "导入失败，请重试";
        } finally {
          e.target.disabled = false;
        }
      }

      const viewport = root.querySelector("[data-han-sheet]");
      let sheetDrag = null;
      let sizeDrag = null;
      function onSheetPointerDown(e) {
        if (e.button) return;
        const colHandle = e.target.closest(".han-col-resizer");
        const rowHandle = e.target.closest(".han-row-resizer");
        if (colHandle) {
          const th = colHandle.closest("th");
          sizeDrag = { kind: "col", el: th, start: e.clientX, size: th.offsetWidth, id: e.pointerId };
          e.preventDefault();
          e.stopPropagation();
          if (viewport.setPointerCapture) viewport.setPointerCapture(e.pointerId);
          return;
        }
        if (rowHandle) {
          const tr = rowHandle.closest("tr");
          sizeDrag = { kind: "row", el: tr, start: e.clientY, size: tr.offsetHeight, id: e.pointerId };
          e.preventDefault();
          e.stopPropagation();
          if (viewport.setPointerCapture) viewport.setPointerCapture(e.pointerId);
          return;
        }
        if (e.target.closest("input,select,textarea,button,a,.han-thumb-box,.han-plain-cell.is-editing")) return;
        if (e.button) return;
        sheetDrag = {
          x: e.clientX,
          y: e.clientY,
          sl: viewport.scrollLeft,
          st: viewport.scrollTop,
          moved: false,
          id: e.pointerId,
        };
      }
      function onSheetPointerMove(e) {
        if (sizeDrag) {
          if (sizeDrag.kind === "col") {
            const width = Math.max(48, sizeDrag.size + (e.clientX - sizeDrag.start));
            sizeDrag.el.style.width = width + "px";
            sizeDrag.el.style.minWidth = width + "px";
          } else {
            const height = Math.max(28, sizeDrag.size + (e.clientY - sizeDrag.start));
            sizeDrag.el.style.height = height + "px";
          }
          return;
        }
        if (!sheetDrag) return;
        const dx = e.clientX - sheetDrag.x;
        const dy = e.clientY - sheetDrag.y;
        if (!sheetDrag.moved) {
          if (dx * dx + dy * dy < 25) return;
          sheetDrag.moved = true;
          viewport.classList.add("is-panning");
          if (viewport.setPointerCapture) viewport.setPointerCapture(sheetDrag.id);
        }
        viewport.scrollLeft = sheetDrag.sl - dx;
        viewport.scrollTop = sheetDrag.st - dy;
      }
      let lastThumbTap = { t: 0, el: null };
      function thumbFromEvent(e) {
        const box = e.target.closest(".han-thumb-box");
        if (!box) return null;
        return box.querySelector("img.han-thumb");
      }
      function resetSheetSizes() {
        table.querySelectorAll("th,td,tr").forEach(function (el) {
          el.style.width = "";
          el.style.minWidth = "";
          el.style.maxWidth = "";
          el.style.height = "";
        });
      }
      function onSheetPointerUp(e) {
        sheetDrag = null;
        sizeDrag = null;
        viewport.classList.remove("is-panning");
        const img = thumbFromEvent(e);
        if (!img || !img.src) return;
        const now = Date.now();
        if (lastThumbTap.el === img && now - lastThumbTap.t < 420) {
          lastThumbTap = { t: 0, el: null };
          openHanLightbox(img.src);
          return;
        }
        lastThumbTap = { t: now, el: img };
      }
      function onSheetImageOpen(e) {
        const img = thumbFromEvent(e) || e.target.closest(".han-thumb");
        if (img && img.src && (e.detail === 2 || e.type === "dblclick")) {
          e.preventDefault();
          openHanLightbox(img.src);
          return true;
        }
        return false;
      }
      function onSheetDblClick(e) {
        if (onSheetImageOpen(e)) return;
        const plain = e.target.closest(".han-plain-cell");
        if (plain) {
          e.preventDefault();
          beginCellEdit(plain);
          return;
        }
        const box = e.target.closest(".han-thumb-box");
        if (!box) return;
        const input = box.querySelector('input[data-key="image"]');
        if (!input) return;
        const next = window.prompt("粘贴主图链接", input.value || "");
        if (next == null) return;
        setImageUrl(input, next);
      }
      function onSheetClick(e) {
        if (onSheetImageOpen(e)) return;
        onAdd(e);
      }

      paintHead();
      table.addEventListener("click", onSheetClick);
      table.addEventListener("change", onSheetChange);
      table.addEventListener("focusout", onSheetBlur);
      table.addEventListener("keydown", onSheetKeydown);
      table.addEventListener("dblclick", onSheetDblClick);
      const sizeResetBtn = root.querySelector("#han-sheet-size-reset");
      sizeResetBtn.addEventListener("click", resetSheetSizes);
      viewport.addEventListener("pointerdown", onSheetPointerDown);
      viewport.addEventListener("pointermove", onSheetPointerMove);
      viewport.addEventListener("pointerup", onSheetPointerUp);
      viewport.addEventListener("pointercancel", onSheetPointerUp);
      if (classifyBtn) classifyBtn.addEventListener("click", onClassify);
      if (rulesToggle) rulesToggle.addEventListener("click", onToggleRules);
      if (rulesSave) rulesSave.addEventListener("click", onSaveRules);
      if (rulesReset) rulesReset.addEventListener("click", onResetRules);
      exportBtn.addEventListener("click", onExport);
      if (tplBtn) tplBtn.addEventListener("click", onTpl);
      if (importInput) importInput.addEventListener("change", onImport);
      if (monthAdd) {
        monthAdd.addEventListener("click", function () {
          addPlan("month");
        });
      }
      if (weekAdd) {
        weekAdd.addEventListener("click", function () {
          addPlan("week");
        });
      }
      if (monthInput) {
        monthInput.addEventListener("keydown", function (e) {
          if (e.key === "Enter") {
            e.preventDefault();
            addPlan("month");
          }
        });
      }
      if (weekInput) {
        weekInput.addEventListener("keydown", function (e) {
          if (e.key === "Enter") {
            e.preventDefault();
            addPlan("week");
          }
        });
      }
      const plansBox = root.querySelector(".han-plans");
      if (plansBox) plansBox.addEventListener("click", onPlanClick);
      const boot = summaryView ? [load()] : [load(), loadRules(), loadPlans()];
      Promise.all(boot).catch(function (err) {
        if (!dead) msg.textContent = String(err);
      });
      return function unmount() {
        dead = true;
        closeHanLightbox();
        table.removeEventListener("click", onSheetClick);
        table.removeEventListener("change", onSheetChange);
        table.removeEventListener("focusout", onSheetBlur);
        table.removeEventListener("keydown", onSheetKeydown);
        table.removeEventListener("dblclick", onSheetDblClick);
        sizeResetBtn.removeEventListener("click", resetSheetSizes);
        viewport.removeEventListener("pointerdown", onSheetPointerDown);
        viewport.removeEventListener("pointermove", onSheetPointerMove);
        viewport.removeEventListener("pointerup", onSheetPointerUp);
        viewport.removeEventListener("pointercancel", onSheetPointerUp);
        if (classifyBtn) classifyBtn.removeEventListener("click", onClassify);
        if (rulesToggle) rulesToggle.removeEventListener("click", onToggleRules);
        if (rulesSave) rulesSave.removeEventListener("click", onSaveRules);
        if (rulesReset) rulesReset.removeEventListener("click", onResetRules);
        exportBtn.removeEventListener("click", onExport);
        if (tplBtn) tplBtn.removeEventListener("click", onTpl);
        if (importInput) importInput.removeEventListener("change", onImport);
        root.innerHTML = "";
      };
    },
  };

  function paidSearchKey(search) {
    const params = new URLSearchParams(String(search || "").replace(/^\?/, ""));
    const board = params.get("board") || "";
    const hanBoard = board === "rules" ? "rules" : board === "center" ? "center" : "live";
    if (hanBoard !== "live") return hanBoard;
    const liveShop = params.get("liveShop") || "";
    return "live:" + (params.get("team") || "") + ":" + (params.get("store") || "") + (liveShop ? ":" + liveShop : "");
  }

  window.hanLine = function (row, key) {
    function esc(value) {
      return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    function beijingText(date) {
      var parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(date);
      function part(type) { var hit = parts.find(function (item) { return item.type === type; }); return hit ? hit.value : ""; }
      var hour = part("hour") === "24" ? "00" : part("hour");
      return part("year") + "-" + part("month") + "-" + part("day") + " " + hour + ":" + part("minute") + ":" + part("second");
    }
    function returnAt(value) {
      var raw = String(value || "").trim();
      if (!raw) return NaN;
      if (/(?:Z|[+-]\d{2}:?\d{2})$/.test(raw)) return Date.parse(raw);
      var match = raw.match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})/);
      if (!match) return NaN;
      return Date.parse(match[1] + "-" + match[2] + "-" + match[3] + "T" + match[4] + ":" + match[5] + ":" + match[6] + "+08:00");
    }
    if (key === "stamp") {
      var at = returnAt(row && row.capturedAt);
      return esc(at === at ? beijingText(new Date(at)) : "—");
    }
    var stamp = returnAt(row && row.capturedAt);
    var on = stamp === stamp && Math.abs(Date.now() - stamp) <= 900000;
    return '<span class="han-line ' + (on ? "is-on" : "is-off") + '" data-at="' + esc((row && row.capturedAt) || "") + '">' + (on ? "在线" : "掉线") + "</span>";
  };

  window.hanCurve = function (rows, server) {
    var key = "han-curve";
    var book = {};
    try { book = JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (err) { book = {}; }
    var parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    function part(type) { return parts.find(function (item) { return item.type === type; }).value; }
    var hourNow = Number(part("hour"));
    if (hourNow === 24) hourNow = 0;
    var today = part("year") + "-" + part("month") + "-" + part("day");
    var hourKey = String(hourNow);
    book[today] = book[today] || {};
    book[today][hourKey] = book[today][hourKey] || {};
    (rows || []).forEach(function (row) {
      var name = String(row.store || "");
      if (!name) return;
      book[today][hourKey][name] = [Number(row.jingmaiGmv) || 0, Number(row.spend) || 0];
    });
    var kept = Object.keys(book).sort();
    while (kept.length > 2) delete book[kept.shift()];
    try { localStorage.setItem(key, JSON.stringify(book)); } catch (err) {}
    function cell(date, hour, store) {
      var remote = server && server[date] && server[date][String(hour)];
      if (remote && remote[store]) return remote[store];
      var local = book[date] && book[date][String(hour)];
      return local && local[store];
    }
    function series(date, kind) {
      var out = [];
      var last = null;
      var on = 0;
      for (var h = 0; h < 24; h += 1) {
        if (date === today && h > hourNow) break;
        var g = 0;
        var s = 0;
        var n = 0;
        (rows || []).forEach(function (row) {
          var hit = cell(date, h, row.store);
          if (!hit) return;
          g += Number(hit[0]) || 0;
          s += Number(hit[1]) || 0;
          n += 1;
        });
        var v = n ? (kind === "fee" ? (g > 0 ? s / g : null) : kind === "spend" ? s : g) : null;
        if (v == null) v = on ? last : null;
        else { on = 1; last = v; }
        out.push(v);
      }
      while (out.length && out[out.length - 1] == null) out.pop();
      return out;
    }
    var days = {};
    Object.keys(book).forEach(function (day) { days[day] = 1; });
    Object.keys(server || {}).forEach(function (day) { days[day] = 1; });
    var list = Object.keys(days).sort();
    var day = list[list.length - 1] || "";
    var prev = list.length > 1 ? list[list.length - 2] : "";
    return { gmv: series(day, "gmv"), spend: series(day, "spend"), fee: series(day, "fee"), yGmv: series(prev, "gmv"), ySpend: series(prev, "spend"), yFee: series(prev, "fee") };
  };

  function mountHanPaid(root, forcedBoard) {
      const board = forcedBoard || new URLSearchParams(window.location.search).get("board") || "";
      const hanBoard = board === "rules" ? "rules" : board === "center" ? "center" : "live";
      const title = hanBoard === "rules" ? "充值规则" : hanBoard === "center" ? "付费中心" : "实时付费";
      if (root && root.setAttribute) {
        root.setAttribute("data-han-paid-key", hanBoard === "live" ? paidSearchKey(window.location.search) : hanBoard);
      }
      root.innerHTML = page(title, "正在打开…", "");
      let stop = function () {};
      let dead = false;
      function bindDing() {
        if (root.__hanDingBound) return;
        root.__hanDingBound = true;
        if (!document.getElementById("han-ding-css")) {
          const style = document.createElement("style");
          style.id = "han-ding-css";
          style.textContent = ".han-ding-btn{margin-left:10px;height:24px;padding:0 10px;border:1px solid #91caff;border-radius:4px;background:#e6f4ff;color:#1677ff;font-size:12px;line-height:22px;cursor:pointer;vertical-align:middle}.han-ding-setup{display:flex;align-items:center;gap:6px;margin-top:8px}.han-ding-setup[hidden]{display:none!important}.han-ding-setup input{width:220px;height:28px}#han-paid-board .xm-hm-live-charts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}#han-paid-board .xm-hm-chart{background:#fff;border:1px solid #f0f0f0;border-radius:8px;box-shadow:0 4px 16px #0000000f;padding:14px 16px 10px;min-width:0}#han-paid-board .xm-hm-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;color:#8c8c8c;font-size:12px}#han-paid-board .xm-hm-legs{display:inline-flex;align-items:center;gap:10px;color:#8c8c8c;font-size:12px}#han-paid-board .xm-hm-legs i{width:10px;height:10px;border-radius:50%;display:inline-block}#han-paid-board .xm-hm-legs i.is-yest{background:#91caff}#han-paid-board .xm-hm-legs i.is-today{background:#ffa39e}#han-paid-board .xm-hm-index-num{margin:8px 0 6px;font-size:28px;font-weight:700;color:#1677ff;line-height:1.2}#han-paid-table .is-fee-hot{color:#cf1322}.han-fee-range{display:inline-flex;align-items:center;gap:4px;color:#8c8c8c;white-space:nowrap}.han-fee-range input{width:42px;height:26px;padding:0;border:1px solid #e4e7ed;border-radius:4px;text-align:center;color:#262626}.is-fee-cold{color:#d48806}#han-paid-board .xm-hm-trend{margin-top:6px;min-height:1.2em;font-size:12px;color:#8c8c8c}#han-paid-board .xm-hm-trend.is-up{color:#cf1322}#han-paid-board .xm-hm-trend.is-down{color:#389e0d}#han-paid-board .xm-hm-chart-sub{margin:10px 0 0;color:#8c8c8c;font-size:12px}#han-paid-board .xm-hm-line{display:block;width:100%;height:180px;margin-top:8px}#han-paid-board .xm-hm-live-cards{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px;width:100%}#han-paid-board .xm-hm-card{background:#fff;border:1px solid #f0f0f0;border-radius:8px;box-shadow:0 4px 16px #0000000f;padding:12px 14px 10px;min-height:96px;text-align:center}#han-paid-board .xm-hm-value{margin-top:8px;min-height:1.2em;font-size:22px;font-weight:700;color:#262626}#han-paid-board .xm-hm-card[data-card=asof] .xm-hm-value{font-size:14px;line-height:1.4}.han-live{background:#f5f7fb}.han-rank{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#f0f0f0;color:#8c8c8c;font-size:12px;font-weight:700}.han-rank.is-1{background:#fa8c16;color:#fff}.han-rank.is-2{background:#1677ff;color:#fff}.han-rank.is-3{background:#52c41a;color:#fff}.han-day-delta{display:block;margin-top:2px;font-size:12px;font-weight:600;color:#8c8c8c;line-height:1.2}.han-day-delta.is-up{color:#cf1322}.han-day-delta.is-down{color:#389e0d}.han-live-group{background:#fff;border-radius:8px;padding:12px 14px 4px;box-shadow:0 4px 16px #0000000f}.han-live .han-paid-table-wrap{border:0}.han-fee-target::placeholder{color:#fa8c16}.han-live table.han-live-grid th:first-child,.han-live table.han-live-grid td:first-child{text-align:center}.han-live table.han-live-grid th:nth-child(2),.han-live table.han-live-grid td:nth-child(2){text-align:left}@media (max-width:1100px){#han-paid-board .xm-hm-live-charts,#han-paid-board .xm-hm-live-cards{grid-template-columns:1fr 1fr}}.han-rules-sync{margin:0 0 10px;padding:8px 10px;border-radius:6px;font-size:13px;line-height:1.45;color:#ad6800;background:#fff7e6;border:1px solid #ffe58f}.han-rules-sync.is-error{color:#a8071a;background:#fff1f0;border-color:#ffa39e}.han-rules .han-rules-save{background:#1677ff;color:#fff;border-color:#1677ff}.han-rules-hint{margin:0 0 10px;color:#8c8c8c;font-size:13px;line-height:1.5}.han-rules-form{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:flex-end;margin:0 0 12px;padding:12px;border:1px dashed #e5e7eb;border-radius:8px;background:#fafafa}.han-rules-form h3{flex:1 0 100%;margin:0;font-size:14px}.han-rules-form label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#8c8c8c}.han-rules-form input,.han-rules-form select{min-width:160px}.han-rules-run.is-on{color:#237804;background:#f6ffed}.han-rules-run.is-stopping{color:#ad6800;background:#fff7e6}.han-rules-run.is-off{color:#8c8c8c;background:#f5f5f5}.han-rules-run{margin-left:0;padding:0 6px;border-radius:999px;font-size:12px;line-height:20px}.han-rules table.han-shop-table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px}.han-rules table.han-rules-grid{width:100%;table-layout:auto;border-collapse:collapse;font-size:12px}.han-rules table.han-shop-table th,.han-rules table.han-shop-table td{padding:6px 4px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle}.han-rules table.han-rules-grid th,.han-rules table.han-rules-grid td{padding:6px 4px;text-align:center;white-space:nowrap;overflow:visible;vertical-align:middle}.han-rules table.han-shop-table td:nth-child(2),.han-rules table.han-shop-table th:nth-child(2),.han-rules table.han-rules-grid td:nth-child(2),.han-rules table.han-rules-grid td:nth-child(4){text-align:left}.han-rules table.han-rules-grid thead th{position:static;background:#fafafa;color:#595959;font-size:12px;font-weight:600;white-space:nowrap;line-height:1.3}.han-roi-field{min-width:120px;height:32px;padding:0 8px;border:1px solid #faad14;border-radius:6px;background:#fffbe6;font-weight:700}.han-rules tr.is-deleted td{color:#8c8c8c;text-decoration:line-through}.han-rules tr.is-deleted td:last-child{text-decoration:none}.han-rules .han-paid-table-wrap{max-height:none;overflow:visible}.han-rules .han-rules-sheet{overflow:visible;max-height:none}.han-rules table.han-rules-grid tbody tr{height:44px}.han-rules table.han-rules-grid tbody td{height:44px;box-sizing:border-box}.han-rules-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin:0 0 12px}.han-rules-head h2{margin:0;font-size:16px;line-height:32px}.han-rules-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}.han-rules-filters{display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px 16px;margin:0 0 12px;padding:12px 14px;background:#fafafa;border:1px solid #f0f0f0;border-radius:8px}.han-rules-filters > label{display:flex;flex-direction:column;gap:4px;min-width:180px;color:#8c8c8c;font-size:12px}.han-rules-filters > label.han-rules-check,.han-rules-batch-group label.han-rules-check{flex-direction:row;align-items:center;min-width:0;height:32px;color:#262626;font-size:13px}.han-rules-check input{width:16px;height:16px;padding:0}.han-rules-batch{display:grid;grid-template-columns:minmax(150px,190px) minmax(240px,1fr) minmax(300px,1.25fr) auto;gap:12px;align-items:center;margin:0 0 12px;padding:12px 14px;background:#fff;border:1px solid #f0f0f0;border-radius:8px}.han-rules-batch-group{display:flex;align-items:center;gap:8px;min-width:0}.han-rules-batch-label{flex:0 0 auto;color:#595959;font-size:12px;font-weight:600}.han-rules-batch button.is-on{background:#1677ff;color:#fff;border-color:#1677ff}.han-rules-runsubs,.han-rules-schedule{grid-column:1 / -1}.han-rules-schedule input[type=time]{min-width:132px}.han-rules-clock{margin-left:6px;color:#8c8c8c;font-size:12px;font-weight:600}.han-rules-running{display:inline-block;margin-left:6px;padding:0 6px;border-radius:999px;background:#e6f4ff;color:#0958d9;font-size:12px;font-weight:600;line-height:18px;vertical-align:middle}.han-rules-batch-status{grid-column:1 / -1;margin:0;min-height:18px;font-size:13px;line-height:1.5}.han-rules-batch-status.is-ok{color:#027a48}.han-rules-batch-status.is-error{color:#b42318;font-weight:600}.han-rules-picked{color:#8c8c8c;font-size:13px;white-space:nowrap}.han-rules-pager{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 8px}.han-rules-sheet + .han-rules-pager{margin:8px 0 0}.han-rules-pager button[disabled]{opacity:.45}.han-rules-name{font-weight:600;color:#262626}";
          document.head.appendChild(style);
        }
        function say(text, bad) {
          const status = root.querySelector("#han-paid-status") || root.querySelector("#han-rules-status");
          if (!status) return;
          status.textContent = text;
          status.className = "status" + (bad ? " error" : " ok");
        }
        function ensureForm(chart) {
          let form = chart.querySelector("#han-ding-setup");
          if (form) return form;
          form = document.createElement("form");
          form.id = "han-ding-setup";
          form.className = "han-ding-setup";
          form.innerHTML = '<input id="han-ding-webhook" type="url" maxlength="500" placeholder="钉钉机器人 Webhook" autocomplete="off" spellcheck="false" /><button type="submit">保存钉钉提醒</button><button type="button" data-ding-test="1">发送测试</button>';
          form.addEventListener("click", function (event) {
            const test = event.target.closest && event.target.closest("[data-ding-test]");
            if (!test || !form.contains(test)) return;
            event.preventDefault();
            say("正在发送测试提醒…", false);
            fetch("/api/han/worker", {
              method: "PUT",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "dingtalk-test" }),
            }).then(function (res) {
              return res.json().catch(function () { return {}; }).then(function (data) {
                if (!res.ok) throw new Error((data && data.error) || "测试提醒发送失败");
                if (data && data.remindError) {
                  say("测试提醒没发出去：" + data.remindError, true);
                  return;
                }
                say("测试提醒已发到钉钉群。回传超过30分钟会自动再发。", false);
              });
            }).catch(function (err) {
              say(err.message || "测试提醒发送失败", true);
            });
          });
          form.addEventListener("submit", function (event) {
            event.preventDefault();
            const input = form.querySelector("#han-ding-webhook");
            const webhook = input ? input.value.trim() : "";
            if (!webhook) {
              say("先粘贴钉钉机器人 Webhook", true);
              return;
            }
            say("正在保存钉钉提醒…", false);
            fetch("/api/han/worker", {
              method: "PUT",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "dingtalk", webhook: webhook }),
            }).then(function (res) {
              return res.json().catch(function () { return {}; }).then(function (data) {
                if (!res.ok) throw new Error((data && data.error) || "钉钉提醒保存失败");
                if (input) input.value = "";
                if (data && data.remindError) {
                  say("钉钉地址已保存，但这次提醒没发出去：" + data.remindError, true);
                  return;
                }
                form.hidden = true;
                say("钉钉提醒已保存。回传超过30分钟会发到群里。", false);
                const refresh = root.querySelector("[data-refresh-live]");
                if (refresh) refresh.click();
              });
            }).catch(function (err) {
              say(err.message || "钉钉提醒保存失败", true);
            });
          });
          const line = chart.querySelector(".xm-hm-trend");
          if (line) line.insertAdjacentElement("afterend", form);
          else chart.appendChild(form);
          return form;
        }
        root.addEventListener("click", function (event) {
          const btn = event.target.closest && event.target.closest("[data-ding-remind]");
          if (!btn || !root.contains(btn)) return;
          event.preventDefault();
          const chart = btn.closest(".xm-hm-chart");
          if (!chart) return;
          const form = ensureForm(chart);
          form.hidden = !form.hidden;
          if (!form.hidden) {
            const input = form.querySelector("input");
            if (input) input.focus();
          }
        });
      }
      function start() {
        if (dead || !window.HanCenter) return;
        stop = window.HanCenter.mount(root, hanBoard) || function () {};
        bindDing();
      }
      const centerVer = "20261113-seven";
      if (window.HanCenter && window.HanCenter.version === centerVer) {
        start();
      } else {
        const script = document.createElement("script");
        script.src = "/shared/modules/han-center.js";
        script.onload = start;
        script.onerror = function () {
          if (!dead) root.innerHTML = page(title, "页面脚本没有加载出来。", "");
        };
        document.head.appendChild(script);
      }
      function unmount() {
        dead = true;
        if (typeof stop === "function") stop();
        root.innerHTML = "";
      }
      root.__hanGoodsUnmount = unmount;
      return unmount;
  }

  window.XmModules["/han/paid"] = {
    mount: function (root) {
      return mountHanPaid(root, "");
    },
  };
  window.XmModules["/han/paid-center"] = {
    mount: function (root) {
      return mountHanPaid(root, "center");
    },
  };
  window.XmModules["/han/recharge-rules"] = {
    mount: function (root) {
      return mountHanPaid(root, "rules");
    },
  };

  window.XmModules["/han/training"] = {
    mount: function (root) {
      root.innerHTML = page(
        "培训系统",
        "本中心培训安排。默认负责人韩梦凯。",
        '<div class="stack"><section class="panel"><h2>新增培训</h2>' +
          '<form id="train-form"><label for="train-title">课程（必填）</label>' +
          '<input id="train-title" required placeholder="课程名称" />' +
          '<label for="train-store">店</label><input id="train-store" placeholder="韩梦凯店" />' +
          '<label for="train-trainee">学员</label><input id="train-trainee" placeholder="学员姓名" />' +
          '<label for="train-date">日期</label><input id="train-date" type="date" />' +
          '<label for="train-note">备注</label><input id="train-note" placeholder="大纲 / 地点" />' +
          '<div class="actions"><button type="submit">添加</button></div>' +
          '<p class="msg status" id="train-msg"></p></form></section>' +
          '<section class="panel"><h2>培训列表</h2><table><thead><tr><th>课程</th><th>店</th><th>学员</th><th>日期</th><th>状态</th><th>负责人</th></tr></thead>' +
          '<tbody id="train-body"></tbody></table></section></div>',
      );
      const tbody = root.querySelector("#train-body");
      const msg = root.querySelector("#train-msg");
      const form = root.querySelector("#train-form");
      let dead = false;
      function load() {
        return jsonFetch("/api/han/training").then(function (json) {
          if (!dead) renderRows(tbody, json.items, ["title", "store", "trainee", "scheduledOn", "status", "owner"], "暂无培训");
        });
      }
      function onSubmit(e) {
        e.preventDefault();
        jsonFetch("/api/han/training", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: root.querySelector("#train-title").value,
            store: root.querySelector("#train-store").value,
            trainee: root.querySelector("#train-trainee").value,
            scheduledOn: root.querySelector("#train-date").value,
            note: root.querySelector("#train-note").value,
          }),
        }).then(function (json) {
          if (dead) return;
          msg.textContent = json.ok ? "已添加" : json.error || "失败";
          if (json.ok) {
            form.reset();
            return load();
          }
        });
      }
      form.addEventListener("submit", onSubmit);
      load().catch(function (err) {
        if (!dead) msg.textContent = String(err);
      });
      return function unmount() {
        dead = true;
        form.removeEventListener("submit", onSubmit);
        root.innerHTML = "";
      };
    },
  };

  function goodsRoot() {
    return (
      document.querySelector("[data-xm-mounted='/han/goods']") ||
      document.querySelector(".xm-workspace > .xm-pane.is-active") ||
      document.getElementById("xm-content")
    );
  }

  function remountGoods(root, path) {
    const modulePath = path || "/han/goods";
    const prev = root.__hanGoodsUnmount || (modulePath === "/han/paid" ? null : window.__xmUnmount);
    if (typeof prev === "function") {
      try {
        prev();
      } catch (_err) {}
    }
    if (!window.XmModules || !window.XmModules[modulePath]) {
      return;
    }
    const stop = window.XmModules[modulePath].mount(root);
    root.__hanGoodsUnmount = stop;
    window.__xmUnmount = stop;
  }

  function animateGoodsSwap(root, path) {
    if (!root || window.__hanGoodsBusy) {
      return;
    }
    window.__hanGoodsBusy = 1;
    const stage = root.querySelector(".han-goods-stage") || root;
    stage.classList.add("is-leave");
    window.setTimeout(function () {
      remountGoods(root, path);
      const fresh = root.querySelector(".han-goods-stage");
      if (fresh) {
        fresh.classList.add("is-enter");
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () {
            fresh.classList.remove("is-enter");
          });
        });
      }
      window.__hanGoodsBusy = 0;
    }, 180);
  }

  function paidPane() {
    return (
      document.querySelector("[data-xm-mounted='/han/paid']") ||
      document.querySelector(".xm-pane[data-xm-href='/han/paid']")
    );
  }

  function paidPaneOnScreen(root) {
    if (!root) return false;
    if (root.hidden) return false;
    const display = root.style && (root.style.display || "");
    if (display === "none") return false;
    if (root.getAttribute && root.getAttribute("data-xm-href") && root.classList && !root.classList.contains("is-active")) {
      return false;
    }
    return true;
  }

  function revealPaidPane() {
    const root = paidPane();
    if (paidPaneOnScreen(root)) return root;
    if (typeof window.__xmGo === "function") window.__xmGo("/han/paid");
    return paidPane();
  }

  function goHanPage(href) {
    const target = String(href || "/han/goods");
    const path = target.split("?")[0].replace(/\/+$/, "") || "/";
    if (path === "/han/paid") {
      const query = target.indexOf("?") >= 0 ? target.slice(target.indexOf("?")) : "";
      const root = revealPaidPane();
      if (root && window.XmModules["/han/paid"]) {
        const here = String(location.pathname || "") + String(location.search || "");
        const wantKey = paidSearchKey(query);
        const haveKey = root.getAttribute ? root.getAttribute("data-han-paid-key") || "" : "";
        const empty = !root.querySelector || !root.querySelector(".han-live, .han-rules, .page");
        if (here !== target && here !== target + "/") {
          history.pushState({ xm: "/han/paid" }, "", target);
        }
        if (haveKey !== wantKey || empty) remountGoods(root, "/han/paid");
        ensureHanChrome();
        return;
      }
      if (typeof window.__xmGo === "function") {
        window.__xmGo("/han/paid");
        return;
      }
      location.assign(target);
      return;
    }
    const here = String(location.pathname || "") + String(location.search || "");
    if (here === target || here === target + "/") {
      return;
    }
    if (path === "/han/goods" || path === "/han/selection") {
      history.pushState({ xm: path }, "", target);
      const root =
        document.querySelector("[data-xm-mounted='" + path + "']") || goodsRoot();
      if (root) {
        animateGoodsSwap(root, path);
        return;
      }
    }
    if (typeof window.__xmGo === "function" && target.indexOf("?") < 0) {
      window.__xmGo(target);
      return;
    }
    location.assign(target);
  }

  function ensureHanChrome() {
    if (!document.getElementById("han-top-tabs-css")) {
      const style = document.createElement("style");
      style.id = "han-top-tabs-css";
      style.textContent =
        ".han-goods-teams{display:none!important}" +
        ".han-tabs{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 14px}" +
        ".han-tab{display:inline-flex;align-items:center;min-height:34px;padding:6px 16px;border-radius:999px;background:#f3f4f6;color:#374151;text-decoration:none;font-size:14px;font-weight:600;transition:background .18s ease,color .18s ease,box-shadow .18s ease,transform .18s ease}" +
        ".han-tab:hover{background:#e5e7eb}" +
        ".han-tab:active{transform:scale(.98)}" +
        ".han-tab.is-active{background:#0f766e;color:#fff;box-shadow:0 0 0 2px #99f6e4}" +
        ".han-tab.is-active:hover{background:#0d9488;color:#fff}" +
        ".han-tabs-sub .han-tab{min-height:30px;font-size:13px;font-weight:500}" +
        ".han-tabs-sub .han-tab.is-active{font-weight:700}" +
        ".han-team-card{display:inline-block;margin:0 0.5rem 0.5rem 0;padding:0.55rem 0.9rem;border-radius:8px;background:#ccfbf1;color:#134e4a;text-decoration:none;font-weight:600;transition:transform .18s ease,box-shadow .18s ease}" +
        ".han-team-card:hover{transform:translateY(-1px)}" +
        ".han-goods-stage{opacity:1;transform:translate3d(0,0,0);transition:opacity .22s ease,transform .22s ease}" +
        ".han-goods-stage.is-leave,.han-goods-stage.is-enter{opacity:0;transform:translate3d(0,10px,0)}";
      document.head.appendChild(style);
    }
    const leftover = document.getElementById("han-goods-teams");
    if (leftover && leftover.parentNode) leftover.parentNode.removeChild(leftover);
    const paidLink = hanPaidAnchor();
    if (paidLink && paidLink.insertAdjacentElement) {
      const specs = [
        ["/han/paid?board=center", "付费中心", "center"],
        ["/han/paid?board=rules", "充值规则", "rules"],
      ];
      const board = new URLSearchParams(location.search || "").get("board") || "";
      let after = paidLink;
      specs.forEach(function (spec) {
        let anchor = paidLink.parentNode.querySelector('a[data-han-center="' + spec[2] + '"]');
        if (!anchor) {
          anchor = document.createElement("a");
          anchor.className = "xm-menu-item xm-menu-child";
          anchor.href = spec[0];
          anchor.setAttribute("data-han-center", spec[2]);
          anchor.setAttribute("data-han-tab", spec[0]);
          const label = document.createElement("span");
          label.textContent = spec[1];
          anchor.appendChild(label);
          after.insertAdjacentElement("afterend", anchor);
        }
        after = anchor;
        const on = board === spec[2];
        anchor.classList.toggle("is-active", on);
        if (on) anchor.setAttribute("aria-current", "page");
        else anchor.removeAttribute("aria-current");
      });
      if (board === "center" || board === "rules") {
        paidLink.classList.remove("is-active");
        paidLink.removeAttribute("aria-current");
      }
    }
    if (!window.__hanTabBound) {
      window.__hanTabBound = 1;
      document.addEventListener("click", function (event) {
        const link = event.target.closest ? event.target.closest("a") : null;
        if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
        const menu = link.closest(".xm-submenu, .han-nav-sub");
        if (menu && (link.getAttribute("data-han-center") || (link.getAttribute("href") === "/han/paid" && /[?&]board=/.test(location.search || "")))) {
          event.preventDefault();
          event.stopPropagation();
          goHanPage(link.getAttribute("data-han-center") ? link.getAttribute("href") : "/han/paid");
          ensureHanChrome();
          return;
        }
        const tab = link.closest("a[data-han-tab]");
        if (!tab || (tab.closest && tab.closest(".xm-submenu, .han-nav-sub"))) return;
        event.preventDefault();
        goHanPage(tab.getAttribute("href") || "/han/selection");
      }, true);
      window.addEventListener("popstate", function () {
        const path = String(location.pathname || "").replace(/\/+$/, "") || "/";
        if (path === "/han/paid") {
          const paidRoot = document.querySelector("[data-xm-mounted='/han/paid']");
          if (paidRoot && window.XmModules["/han/paid"]) remountGoods(paidRoot, "/han/paid");
          ensureHanChrome();
          return;
        }
        if (path !== "/han/goods" && path !== "/han/selection") return;
        const root = document.querySelector("[data-xm-mounted='" + path + "']") || goodsRoot();
        if (root && root.querySelector(".han-goods-stage")) animateGoodsSwap(root, path);
      });
    }
  }

  function hanPaidAnchor() {
    if (!document || typeof document.querySelectorAll !== "function") return null;
    const groups = document.querySelectorAll(".xm-menu-group");
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      if (!group.getAttribute || group.getAttribute("data-xm-group") !== "/han") continue;
      const sub = group.querySelector(".xm-submenu") || group.querySelector(".han-nav-sub");
      const paid = sub && sub.querySelector('a[href="/han/paid"]');
      if (paid) return paid;
    }
    const links = document.querySelectorAll('a[href="/han/paid"]');
    for (let i = 0; i < links.length; i++) {
      if (links[i].closest && links[i].closest(".xm-submenu, .han-nav-sub")) return links[i];
    }
    return links[0] || null;
  }

  function watchHanChrome() {
    ensureHanChrome();
    if (window.__hanCenterWatch) return;
    window.__hanCenterWatch = 1;
    const Observer = window.MutationObserver;
    if (typeof Observer !== "function") return;
    let queued = 0;
    new Observer(function () {
      if (queued) return;
      queued = 1;
      setTimeout(function () {
        queued = 0;
        ensureHanChrome();
      }, 30);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  window.__hanGo = goHanPage;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", watchHanChrome);
  } else {
    watchHanChrome();
  }
})();
