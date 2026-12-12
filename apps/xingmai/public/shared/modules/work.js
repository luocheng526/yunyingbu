/* xm-module-work — 工作汇报。今天页按填写日报，汇总可点开明细。 */
(function () {
 var state = {
  tab: "today",
  date: "",
  dept: "",
  boardQuery: "",
  diary: null,
  diaryDraft: null,
  diaryDraftDate: "",
  diaryOpen: [],
  diaryShop: "",
  diaryGroup: "goods",
  orderRecordType: "预警单",
  productDetails: {},
  summary: null,
  summaryFrom: "",
  summaryTo: "",
  summaryPerson: "",
  summaryShop: "",
  summarySpu: "",
  summaryDialog: null,
  todoOpen: false,
  badges: { todo: 0, mine: 0, review: 0 },
  openTask: "",
  badgeTimer: 0,
  duty: null,
  diarySettings: null,
  meta: null,
  report: null,
  msg: "",
  error: false,
  saving: false,
  compose: false
 };

 function esc(value) {
  return String(value == null ? "" : value)
   .replace(/&/g, "&amp;")
   .replace(/</g, "&lt;")
   .replace(/>/g, "&gt;")
   .replace(/"/g, "&quot;");
 }

 function xm() {
  return window.XmUI;
 }

 function uiButton(label, attrs, options) {
  var item = { label: label, size: "small", type: "button" };
  if (options) {
   Object.keys(options).forEach(function (key) {
    item[key] = options[key];
   });
  }
  var html = xm().button(item);
  return attrs ? html.replace("<button ", "<button " + attrs + " ") : html;
 }

 function uiCard(title, content, description) {
  return xm().ContentCard({ title: title || "", description: description || "", content: content || "" });
 }

 function uiEmpty(title, description) {
  return xm().EmptyState({ title: title || "暂无数据", description: description || "" });
 }

 function uiBadge(label, tone) {
  return xm().StatusBadge({ label: label, tone: tone || "neutral" });
 }

 function statusTone(status) {
  if (status === "已报" || status === "已完成" || status === "已提交" || status === "已交") return "success";
  if (status === "未报" || status === "已退回") return "danger";
  if (status === "待检查" || status === "待核对" || status === "进行中") return "warning";
  if (status === "免报" || status === "自愿" || status === "自愿填报") return "purple";
  return "blue";
 }

 function uiTab(id, label, active, extra) {
  var token = id === "" || id == null ? "all" : String(id);
  var bar = xm().FilterToolbar({
   tabs: [{ label: label, value: token, active: Boolean(active) }],
   search: false
  });
  var button = (bar.match(/<button class="xm-ui-tab[\s\S]*?<\/button>/) || [""])[0];
  return button.replace('data-xm-ui-tab="' + token + '"', 'data-xm-ui-tab="' + esc(token) + '" ' + (extra || ""));
 }

 function uiTabs(buttons) {
  return '<div class="xm-ui-filter-toolbar"><div class="xm-ui-tabs" role="tablist">' + buttons + "</div></div>";
 }

 function ensureStyle() {
  var style = document.getElementById("work-page-style");
  if (style && style.getAttribute("data-rev") === "xmui1") {
   return;
  }
  if (!style) {
   style = document.createElement("style");
   style.id = "work-page-style";
   document.head.appendChild(style);
  }
  style.setAttribute("data-rev", "xmui1");
  style.textContent =
   ".work-page.xm-ui-scope{padding:24px 28px 32px;min-height:100%}.work-page .xm-ui-filter-toolbar,.work-page .xm-ui-stat-grid{margin-bottom:16px}.work-page .work-stack{display:grid;gap:16px}.work-page .work-form,.work-page .work-tools,.work-page .work-filters,.work-page .work-checks{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end}.work-page .work-field{display:flex;flex-direction:column;gap:4px;min-width:140px;color:var(--xm-ui-text-secondary);font-size:12px}.work-page .work-field input,.work-page .work-field select,.work-page .work-field textarea{border:1px solid var(--xm-ui-border-strong);border-radius:8px;background:var(--xm-ui-surface);color:var(--xm-ui-text);font:inherit}.work-page .work-field input,.work-page .work-field select{height:34px;padding:0 10px}.work-page .work-field textarea,.work-page .xm-ui-table textarea{min-height:72px;width:100%;padding:8px 10px;box-sizing:border-box}.work-page .work-field.is-grow{flex:1;min-width:200px}.work-page .work-msg{min-height:18px;margin:0 0 12px;color:var(--xm-ui-text-secondary);font-size:13px}.work-page .work-msg.is-error{color:var(--xm-ui-red)}.work-page .work-lead,.work-page .work-muted,.work-page .work-sub{color:var(--xm-ui-text-muted);font-size:12px}.work-page .work-filler strong{margin-left:4px;color:var(--xm-ui-text)}.work-page .work-context{display:flex;align-items:center;flex-wrap:wrap;gap:10px 22px}.work-page .work-context .work-field{flex-direction:row;align-items:center}.work-page .xm-ui-tab{position:relative}.work-page .xm-ui-tab [data-work-count]{margin-left:6px}.work-page .work-sheet{min-width:0}.work-page .work-storebar,.work-page .work-storetitle,.work-page .work-storeactions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.work-page .work-storebar{justify-content:space-between;margin-bottom:12px}.work-page .work-groups{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}.work-page .work-lanes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.work-page .work-lanes.is-single{grid-template-columns:minmax(0,1fr)}.work-page .work-item-line{min-height:52px;display:grid;align-items:center;column-gap:8px;grid-template-columns:minmax(0,1fr) minmax(62px,92px) auto}.work-page .work-metric-num{display:flex;align-items:center;gap:6px}.work-page .work-metric-num input{width:72px;height:34px;border:1px solid var(--xm-ui-border-strong);border-radius:8px;padding:0 8px;font:inherit}.work-page .work-diary-more{display:grid;gap:10px;margin:0 0 12px}.work-page .work-diary-more[hidden]{display:none}.work-page .work-orders{display:grid;grid-template-columns:minmax(200px,.8fr) minmax(0,1.2fr);gap:16px}.work-page .work-shot{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.work-page .work-shot img{max-width:148px;max-height:72px;object-fit:cover;border-radius:8px}.work-page .work-submitbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px}.work-page .work-guide{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.work-page .work-guide b,.work-page .work-guide small{display:block}.work-page .work-guide small{color:var(--xm-ui-text-muted)}.work-page .work-modal{position:fixed;inset:0;z-index:40;display:flex;align-items:flex-start;justify-content:center;padding:40px 16px;overflow:auto;background:rgba(16,24,40,.36)}.work-page .work-dialog{width:min(920px,100%)}.work-page .work-sum-split{display:grid;grid-template-columns:minmax(180px,.7fr) minmax(280px,1.6fr);gap:16px}.work-page .work-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.work-page .work-row .work-main{flex:1;min-width:180px;color:var(--xm-ui-text-secondary)}@media(max-width:980px){.work-page .work-lanes,.work-page .work-orders,.work-page .work-sum-split,.work-page .work-guide{grid-template-columns:1fr}}.xm-work-badge{position:absolute;top:2px;right:8px;min-width:16px;height:16px;padding:0 4px;border-radius:8px;background:#e23b3b;color:#fff;font:700 11px/16px inherit;text-align:center}.work-page .work-check{display:flex;align-items:center;gap:6px;height:34px;margin:0;color:var(--xm-ui-text);font-size:13px;white-space:nowrap}.work-page .work-check input{width:16px;height:16px;margin:0}";
 }

 function oops(root) {
  return function (err) {
   setMsg(err.message, true);
   paint(root);
  };
 }

 function api(path, options) {
  var init = options || {};
  var headers = { Accept: "application/json" };
  if (init.body) {
   headers["Content-Type"] = "application/json";
  }
  return fetch(path, {
   method: init.method || "GET",
   credentials: "same-origin",
   signal: init.signal,
   headers: headers,
   body: init.body ? JSON.stringify(init.body) : undefined
  }).then(function (res) {
   return res
    .json()
    .catch(function () {
     return {};
    })
    .then(function (data) {
     if (!res.ok || data.ok === false) {
      var err = new Error((data && data.error) || "读取失败");
      err.status = res.status;
      throw err;
     }
     return data || {};
    });
  });
 }

 function setMsg(text, isError) {
  state.msg = text || "";
  state.error = Boolean(isError);
 }

 function todayIso() {
  if (state.meta && state.meta.today) {
   return state.meta.today;
  }
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
 }

 function isAdmin() {
  return Boolean(state.meta && state.meta.isAdmin);
 }

 function dateLabel(date) {
  return date === todayIso() ? "今日工作" : date + " 的工作";
 }

 function personShops(person) {
  return ((person && person.visibleShops) || []).filter(Boolean).join("、");
 }

 function boardDuty(person) {
  if (!person) {
   return "—";
  }
  if (personShops(person)) {
   return (person.seat ? person.seat + " · " : "") + (person.rights || personShops(person));
  }
  return person.duty || person.seat || person.rights || "—";
 }

 function reportRows() {
  var rows = (state.report && state.report.rows) || [];
  var q = String(state.boardQuery || "").trim().toLowerCase();
  if (!q) {
   return rows;
  }
  return rows.filter(function (row) {
   var person = row.person || {};
   var blob = [
    person.name,
    row.deptName,
    person.role,
    person.center,
    person.seat,
    person.duty,
    person.rights,
    personShops(person),
    row.status,
    (row.items || [])
     .map(function (item) {
      return item.label + " " + item.content;
     })
     .join(" ")
   ]
    .join(" ")
    .toLowerCase();
   return blob.indexOf(q) >= 0;
  });
 }

 function reportBlob(row) {
  var person = row.person || {};
  return [
   person.name,
   row.deptName,
   person.role,
   person.center,
   person.seat,
   person.duty,
   person.rights,
   personShops(person),
   row.status,
   (row.items || [])
    .map(function (item) {
     return item.label + " " + item.content;
    })
    .join(" ")
  ]
   .join(" ")
   .toLowerCase();
 }

 function applyBoardFilter(root) {
  var q = String(state.boardQuery || "").trim().toLowerCase();
  var groups = {};
  [].slice.call(root.querySelectorAll("[data-report-row]")).forEach(function (tr) {
   var id = tr.getAttribute("data-report-row");
   groups[id] = groups[id] || [];
   groups[id].push(tr);
  });
  var ids = Object.keys(groups);
  var shown = 0;
  ids.forEach(function (id) {
   var blob = groups[id][0].getAttribute("data-blob") || "";
   var ok = !q || blob.indexOf(q) >= 0;
   groups[id].forEach(function (tr) {
    tr.hidden = !ok;
   });
   if (ok) {
    shown += 1;
   }
  });
  var empty = root.querySelector("[data-board-empty]");
  if (empty) {
   empty.hidden = shown > 0;
  }
  var count = root.querySelector("[data-board-count]");
  if (count) {
   count.hidden = !q;
   count.textContent = "显示 " + shown + " / " + ids.length;
  }
 }

 function mineIn(rows) {
  var me = state.meta && state.meta.me;
  if (!me) {
   return (rows || [])[0] || null;
  }
  return (
   (rows || []).find(function (row) {
    return Number(row.person && row.person.id) === Number(me.id);
   }) || null
  );
 }

 function myRow() {
  return mineIn(state.report && state.report.rows);
 }

 function renderTodos() {
  if (!state.todoOpen) {
   return uiCard("", uiEmpty("没有待办", "今天的日报已经提交，或今天不用交。"));
  }
  return uiCard(
   "待办事项",
   '<div class="work-row"><strong>日报</strong>' + uiBadge("今天", "danger") + '<span class="work-main">今天的日报还没提交</span>' + uiButton("去填写", "data-todo-go") + "</div>"
  );
 }

 function kpi(index, value, label) {
  var tones = ["blue", "green", "orange", "purple", "blue", "orange"];
  var icons = ["users", "check", "file", "award", "chart", "file"];
  return xm().StatCard({
   label: label,
   value: String(value),
   icon: icons[index] || "chart",
   tone: tones[index] || "blue"
  });
 }

 function renderFillTable(row, editable) {
  if (!row || !(row.items || []).length) {
   return uiEmpty("今天没有需要填的事项。");
  }
  return xm().DataTable({
   columns: [
    { key: "label", label: "工作事项" },
    {
     key: "content",
     label: "今日工作",
     render: function (value, item) {
      if (!editable) return esc(value || "—");
      return '<textarea data-item-key="' + esc(item.key) + '" placeholder="写今天这项做了什么">' + esc(value) + "</textarea>";
     }
    }
   ],
   rows: row.items
  });
 }

 function renderAdminTable(date) {
  var rows = (state.report && state.report.rows) || [];
  if (!rows.length) {
   return uiCard("", uiEmpty("这一天还没有人需要汇报。"));
  }
  var visible = reportRows();
  if (!visible.length) {
   return uiCard("", uiEmpty("没有符合筛选的人。"));
  }
  var flat = [];
  visible.forEach(function (row) {
   (row.items || [{ label: "—", content: "" }]).forEach(function (item) {
    flat.push({
     name: row.person.name,
     dept: row.deptName,
     role: row.person.role,
     center: row.person.center,
     duty: boardDuty(row.person),
     item: item.label,
     content: item.content || "—",
     status: row.status,
     note: row.statusNote || ""
    });
   });
  });
  return uiCard(
   "当天汇报",
   xm().DataTable({
    columns: [
     { key: "name", label: "姓名" },
     { key: "dept", label: "部门" },
     { key: "role", label: "岗位" },
     { key: "center", label: "所属中心" },
     { key: "duty", label: "责权" },
     { key: "item", label: "工作事项" },
     { key: "content", label: dateLabel(date) },
     {
      key: "status",
      label: "状态",
      render: function (value, row) {
       return uiBadge(value, statusTone(value)) + (row.note ? '<span class="work-sub">' + esc(row.note) + "</span>" : "");
      }
     }
    ],
    rows: flat
   })
  );
 }

 function diarySections() {
  var nodes = (state.diary && state.diary.catalog && state.diary.catalog.nodes) || [];
  return nodes.filter(function (node) {
   return node.kind === "section" && node.enabled !== false;
  });
 }

 function diaryNodes(kind, parent) {
  var nodes = (state.diary && state.diary.catalog && state.diary.catalog.nodes) || [];
  return nodes.filter(function (node) {
   return node.kind === kind && node.parent === parent && node.enabled !== false;
  });
 }

 function combinedDiaryMetric(node, sectionId) {
  if (node.kind !== "metric" || !sectionId || sectionId === "other") return false;
  if (sectionId === "ops") return ["一键低价商品", "新增入仓量"].includes(node.id);
  return !["新增SPU", "新增单品", "违约单处置记录"].includes(node.id);
 }

 function combinedDiaryName(node) {
  return node.id === "上品" ? "新增商品数" : node.name;
 }

 function syncDiaryDraft() {
  var pack = state.diary || { shops: [], mine: [], sharedLabels: [] };
  if (state.diaryDraftDate === state.date && state.diaryDraft) {
   return;
  }
  var draft = {};
  var open = [];
  (pack.mine || []).forEach(function (row) {
   if (!row.shopId || row.shopId === "__personal__") {
    return;
   }
   open.push(String(row.shopId));
   draft[String(row.shopId)] = JSON.parse(JSON.stringify(row));
  });
  if (!open.length && pack.shops && pack.shops[0]) {
   open = [String(pack.shops[0].id)];
  }
  open.forEach(function (id) {
   if (!draft[id]) {
    draft[id] = { shopId: id, revision: 0, status: "未填报", items: {}, extra: [], notes: "", proofs: {} };
   }
  });
  state.diaryDraft = draft;
  state.diaryOpen = open;
  state.diaryDraftDate = state.date;
  if (!state.diaryShop || open.indexOf(state.diaryShop) < 0) {
   state.diaryShop = open[0] || "";
  }
 }

 function activeDraft() {
  syncDiaryDraft();
  return state.diaryDraft[state.diaryShop] || null;
 }

 function diaryDraftHasContent(row) {
  const hasText = value => typeof value === "string" && Boolean(value.trim());
  return hasText(row.notes) || row.extra?.some(hasText) ||
   Object.values(row.proofs || {}).some(images => images?.length) ||
   Object.entries(row.items || {}).some(([id, item]) =>
    Number(item.count) > 0 || [item.detail, item.sku, item.spus].some(hasText) || item.actions?.some(hasText) ||
    item.images?.length || item.products?.some(product =>
     hasText(product.sku) || product.extraProofs?.some(proof => hasText(proof.title) || proof.image) ||
     Object.keys(productImageLabels[id] || {}).some(kind => product[kind])));
 }

 function diaryIcon() {
  return '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 4h12v12H4z"/></svg>';
 }

 function quantityField(node, current) {
  var count = Number(current.count) > 0 ? String(current.count) : "";
  return (
   '<label class="work-metric-num"><input data-diary-count type="number" min="0" max="100000" step="1" aria-label="' +
   esc(node.name) + '数量" placeholder="0" value="' +
   esc(count) +
   '">' +
   (node.unit ? "<small>" + esc(node.unit) + "</small>" : "") +
   "</label>"
  );
 }

 function shotField(images) {
  return (
   '<div class="work-shot" data-diary-images>' +
   (images || [])
    .map(function (image) {
     return (
      uiButton("查看截图 · " + (image.name || ""), 'data-preview-image="' + esc(image.id) + '"', { variant: "secondary" }) +
      uiButton("移除", 'data-remove-image="' + esc(image.id) + '"', { variant: "secondary" })
     );
    })
    .join("") +
   '<label class="xm-ui-button xm-ui-button--secondary xm-ui-button--small">添加截图<input data-diary-file type="file" accept="image/png,image/jpeg,image/webp" hidden></label></div>'
  );
 }

 function choiceField(node, current) {
  var choices = diaryNodes("choice", node.id);
  if (!choices.length) {
   return "";
  }
  return (
   '<div class="work-checks" role="group" aria-label="优化项目"><span class="work-muted">优化项目</span>' +
   choices
    .map(function (choice) {
     var on = (current.actions || []).indexOf(choice.id) >= 0;
     return (
      '<label><input type="checkbox" data-diary-choice value="' +
      esc(choice.id) +
      '"' +
      (on ? " checked" : "") +
      ">" +
      esc(choice.name) +
      "</label>"
     );
    })
    .join("") +
   "</div>"
  );
 }

 function metricFilled(current) {
  return Boolean(
   (current.sku && String(current.sku).trim()) ||
    (current.spus && String(current.spus).trim()) ||
    (current.detail && String(current.detail).trim()) ||
    (current.actions && current.actions.length) ||
    (current.images && current.images.length)
  );
 }

 var productPageSize = 10;
 var productImageLabels = {
  "上品": { main: "商品主图", display: "前端展示" },
  "优化": { basic: "基本信息", skuInfo: "SKU信息", main: "主图", detail: "详情图", mainVideo: "主图视频", materials: "商品素材" }
 };
 var productMetricLabels = { "上品": "新增商品", "优化": "优化商品" };

 function defaultProductProofSlots(metricId) {
  return Object.entries(productImageLabels[metricId]).map(function (entry) {
   return { id: entry[0], title: entry[1], required: true };
  });
 }

 function productProofSlots(metricId, product) {
  var templates = state.diary.productProofTemplates?.[metricId] || defaultProductProofSlots(metricId);
  var extra = new Map((product.extraProofs || []).map(function (proof) { return [proof.id, proof]; }));
  var current = new Set(templates.map(function (slot) { return slot.id; }));
  var selected = templates.map(function (slot) {
   return { ...slot, image: Object.hasOwn(productImageLabels[metricId], slot.id) ? product[slot.id] : extra.get(slot.id)?.image };
  });
  defaultProductProofSlots(metricId).forEach(function (slot) {
   var image = product[slot.id];
   if (!current.has(slot.id) && image) selected.push({ ...slot, title: image.title || slot.title, image: image, retired: true });
  });
  extra.forEach(function (proof) {
   if (!current.has(proof.id)) selected.push({ ...proof, retired: !proof.id.startsWith("a-") });
  });
  return selected;
 }

 function productDetailsView(metricId) {
  return state.productDetails[metricId] || (state.productDetails[metricId] = { page: 1, open: null });
 }

 function diaryProduct(item, position) {
  item.products = item.products || [];
  var product = item.products.find(function (row) { return row.position === position; });
  if (!product) {
   product = { position: position, sku: "" };
   item.products.push(product);
  }
  return product;
 }

 function diaryImageUrl(id) {
  return "/api/work/diary/image?format=image&id=" + encodeURIComponent(id);
 }

 function productImageField(proof, position) {
  var image = proof.image;
  var kind = proof.id;
  var manual = kind.startsWith("a-");
  var label = esc(proof.title || "补充截图");
  var url = image ? diaryImageUrl(image.id) : "";
  var fieldLabel = '第 ' + position + ' 个商品的' + label;
  return '<div class="work-listed-label">' + (manual
   ? '<input data-product-proof-title maxlength="40" aria-label="补充截图标题" placeholder="截图标题" value="' + esc(proof.title) + '">'
   : '<span title="' + label + '">' + label + '</span>') +
   (image || manual ? '<button type="button" class="work-photo-remove" data-remove-listing-image="' + esc(kind) +
    '" title="' + (manual ? '移除补充截图' : '移除截图') + '" aria-label="移除' + fieldLabel + '"><span aria-hidden="true">×</span></button>' : '') +
   '</div><div class="work-listed-media">' +
   (image ? '<a href="' + esc(url) + '" target="_blank" rel="noopener" aria-label="查看' + fieldLabel +
    '"><img alt="' + (image.name ? esc(image.name) : label) + '" src="' + esc(url) + '" loading="lazy"></a>' : '') +
   (image && !proof.retired ? '<button type="button" class="work-listed-replace" data-listing-replace aria-label="替换' + fieldLabel + '">替换</button>' : '') +
   (proof.retired ? '' : '<textarea class="work-listed-paste' + (image ? ' is-replacing' : '') + '" data-listing-paste="' + esc(kind) +
   '" rows="1" aria-label="' + (image ? '按 Ctrl+V 替换' : '') + fieldLabel + '" placeholder="' +
   (image ? 'Ctrl+V' : 'Ctrl+V 粘贴') + '"' +
   (image ? ' hidden' : '') + '></textarea>') +
   '</div><span class="work-listed-paste-status" data-listed-paste-status role="status"></span>';
 }

 function renderProductProofSlots(metricId, product, position) {
  return productProofSlots(metricId, product).map(function (proof) {
   return '<div data-listed-slot="' + esc(proof.id) + '">' + productImageField(proof, position) + '</div>';
  }).join("");
 }

 function renderProductDetails(metricId, item) {
  var count = Math.max(0, Math.min(100000, Math.floor(Number(item.count) || 0)));
  if (!count) return '<p class="work-muted">填写商品数量后，可逐个填写明细。</p>';
  var pages = Math.ceil(count / productPageSize);
  var view = productDetailsView(metricId);
  view.page = Math.max(1, Math.min(view.page, pages));
  var from = (view.page - 1) * productPageSize + 1;
  var to = Math.min(count, from + productPageSize - 1);
  var products = new Map((item.products || []).map(function (row) { return [row.position, row]; }));
  var productClass = metricId === "上品" && count > 1 ? "work-listed-product is-multi-listing" : "work-listed-product";
  var rows = [];
  for (var position = from; position <= to; position++) {
   var product = products.get(position) || {};
   rows.push(
    '<section class="' + productClass + '" data-listed-position="' + position + '" aria-label="第 ' + position + ' 个商品">' +
    '<header class="work-listed-heading"><strong>商品 ' + position + '</strong>' +
     '<div class="work-listed-sku"><label class="work-field"><span>第一个 SKU</span>' +
     '<input type="text" data-listed-sku maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false" value="' +
     esc(product.sku || "") + '" placeholder="填写商品的第一个 SKU"></label>' +
     uiButton("粘贴", 'data-paste-sku aria-label="粘贴第 ' + position + ' 个商品的 SKU"', { variant: "secondary" }) +
     '<small data-sku-paste-status role="status"></small></div>' +
    uiButton("＋ 新增截图", 'data-add-product-proof aria-label="第 ' + position + ' 个商品新增截图"', { variant: "secondary" }) +
    '</header><div class="work-listed-fields">' + renderProductProofSlots(metricId, product, position) + '</div></section>'
   );
  }
  var pagination = pages > 1
   ? '<div class="work-listed-pagination">' +
    uiButton("上一页", 'data-listing-page="-1"' + (view.page === 1 ? ' disabled' : ''), { variant: "secondary" }) +
    '<span class="work-muted">' + from + '–' + to + ' / ' + count + '</span>' +
    uiButton("下一页", 'data-listing-page="1"' + (view.page === pages ? ' disabled' : ''), { variant: "secondary" }) + '</div>'
   : '';
  return rows.join("") + pagination;
 }

 function metricRow(node, item, byProduct, standardDetails) {
  var shared = ((state.diary && state.diary.sharedLabels) || []).indexOf(node.name) >= 0;
  if (shared) {
   return '<p class="work-muted">「' + esc(node.name) + "」和上面的部门事项是同一项，只填一次。</p>";
  }
  var current = item || {};
  var yesNo = node.id === "报名活动" || node.id === "一键低价商品";
  var countsOnly = node.id === "评价数" || node.id === "穿热销数量";
  var amount = standardDetails && node.id === "一键低价商品"
   ? '<label class="work-check"><input data-diary-check type="checkbox" aria-label="一键低价商品已完成"' +
    (Number(current.count) > 0 ? ' checked' : '') + '></label>'
   : quantityField(node, current);
  var open = byProduct ? (productDetailsView(node.id).open ?? Boolean(current.products?.length)) : metricFilled(current);
  var earlierDetails = byProduct && (current.detail || current.sku || current.spus || current.images?.length)
   ? '<details class="work-fold"><summary>历史明细</summary><div class="work-summary-note">' +
    esc([current.sku, current.spus, current.detail].filter(Boolean).join("\n")) + '</div>' + imageButtons(current.images) + '</details>'
   : '';
  var detail = yesNo
   ? '<label class="work-field">是否全部完成<select data-diary-detail><option value=""></option><option' +
    (current.detail === "是" ? " selected" : "") +
    '>是</option><option' +
    (current.detail === "否" ? " selected" : "") +
    ">否</option></select></label>"
   : '<label class="work-field">' +
    (node.id === "优化" ? "补充说明" : "工作明细") +
    '<input data-diary-detail value="' +
    esc(current.detail || "") +
    '" maxlength="600" placeholder="选填"></label>';
  var spus = countsOnly
   ? ""
   : '<label class="work-field">相关 SPU<input data-diary-spu value="' +
    esc(current.spus || "") +
    '" maxlength="2200" placeholder="' +
    (node.id === "优化" ? "按 SPU 去重，也可只填款数" : "多个 SPU 用逗号分隔") +
    '"></label>';
  return (
   '<div class="work-diary-item" data-metric="' +
   esc(node.id) +
   '"><div class="work-item-line"><span>' +
   esc(node.name) +
   "</span>" +
   amount +
   '<button type="button" class="work-detail-toggle" data-diary-more aria-expanded="' +
   (open ? "true" : "false") +
   '"><span class="work-detail-label">' +
   (open ? "收起明细" : "展开明细") +
   "</span></button></div><div class=\"work-diary-more\"" +
   (open ? "" : " hidden") +
   ">" +
   (byProduct ? '<div data-listed-details="' + esc(node.id) + '">' + renderProductDetails(node.id, current) + '</div>' + earlierDetails
    : standardDetails ? standardPhotoDetails(current)
    : spus + choiceField(node, current) + detail + shotField(current.images)) +
   "</div></div>"
  );
 }

 function diaryPhotoPreview(image) {
  var label = esc(image.name || "截图");
  var url = esc(diaryImageUrl(image.id));
  return '<span class="work-photo-thumb"><a href="' + url + '" target="_blank" rel="noopener" aria-label="查看' +
    label + '"><img src="' + url + '" alt="' + label + '" loading="lazy"></a>' +
    '<button type="button" class="work-photo-remove" data-remove-diary-photo="' + esc(image.id) +
    '" title="移除截图" aria-label="移除' + label + '"><span aria-hidden="true">×</span></button></span>';
 }

 function diaryPhotoComposer(input, images) {
  return '<div class="work-photo-compose"><div class="work-photo-previews" data-diary-photo-previews>' +
   (images || []).map(diaryPhotoPreview).join("") + '</div>' + input + '</div>' +
   '<span class="work-photo-status" data-diary-photo-status role="status"></span>';
 }

 function standardPhotoDetails(current) {
  return diaryPhotoComposer(
   '<textarea data-diary-detail data-metric-photo-paste maxlength="600" aria-label="工作明细" rows="2" placeholder="输入文字，或按 Ctrl+V 粘贴截图">' +
   esc(current.detail || "") + '</textarea>', current.images);
 }

 function orderCard(node, item, detailLabel, pasteEnabled) {
  var current = item || {};
  var late = node.id === "即将超时订单";
  var showCount = late || Boolean(detailLabel && node.unit);
  var heading = detailLabel ? (showCount ? '<strong>数量</strong>' : '') : '<h4>' + esc(node.name) + '</h4>';
  var header = heading ? '<header>' + heading + (showCount ? quantityField(node, current) : '') + '</header>' : '';
  var label = detailLabel || (late ? "即将超时原因" : "处置经过");
  var placeholder = late ? "数量大于 0 时请填写原因" : "记录发生了什么、如何处理、处理结果";
  var input = '<textarea data-diary-detail maxlength="600" placeholder="' + esc(placeholder) + '">' + esc(current.detail || "") + "</textarea>";
  var note = '<label class="work-field">' + label + input + "</label>" + shotField(current.images);
  if (pasteEnabled) {
   var inputId = "work-order-note-" + esc(node.id);
   note = '<label class="work-field" for="' + inputId + '">' + label + '</label>' +
    diaryPhotoComposer('<textarea id="' + inputId +
    '" data-diary-detail data-order-paste maxlength="600" placeholder="' + esc(placeholder) +
    '，也可按 Ctrl+V 粘贴截图">' + esc(current.detail || "") + '</textarea>', current.images);
  }
  return '<section class="work-order" data-metric="' + esc(node.id) + '">' + header + note + '</section>';
 }

 var orderRecordTypes = [
  { id: "预警单", name: "预警单", detailLabel: "预警情况" },
  { id: "违约单", name: "违约单", unit: "单", detailLabel: "违约情况" },
  { id: "处置记录", name: "处置记录", detailLabel: "处置经过" },
  { id: "信息违规", name: "信息违规", detailLabel: "违规情况" }
 ];

 function renderOrderRecords(draft) {
  var active = orderRecordTypes.find(function (type) { return type.id === state.orderRecordType; }) || orderRecordTypes[0];
  var tabs = orderRecordTypes.map(function (type) {
   var selected = type === active;
   return uiTab(type.id, type.name, selected, 'data-order-record="' + esc(type.id) + '" aria-pressed="' + selected + '"');
  }).join("");
  return '<section class="work-order-records" aria-label="订单记录"><div class="work-diary-tabs">' + uiTabs(tabs) + '</div>' +
   orderCard(active, draft.items?.[active.id], active.detailLabel, true) + '</section>';
 }

 function renderDiaryFill(combined) {
  var pack = state.diary;
  if (!pack) {
   return "";
  }
  var shops = pack.shops || [];
  if (!shops.length) {
   return "";
  }
  syncDiaryDraft();
  var draft = activeDraft();
  var sections = diarySections();
  if (combined) sections = sections.filter(function (section) { return section.id !== "other"; });
  if (sections.every(function (section) { return section.id !== state.diaryGroup; })) {
   state.diaryGroup = sections[0] ? sections[0].id : "goods";
  }
  var lanes = diaryNodes("lane", state.diaryGroup);
  var standardDetails = combined && pack.combinedDetailFormat === "standard";
  var fields = "";
  lanes.forEach(function (lane) {
   var metrics = diaryNodes("metric", lane.id);
   if (combined) {
    metrics = metrics.filter(function (node) {
     return pack.combinedMetricIds ? pack.combinedMetricIds.includes(node.id) : combinedDiaryMetric(node, state.diaryGroup);
    });
   }
   var extras = diaryNodes("extra", lane.id);
   var notes = diaryNodes("note", lane.id);
   var orderMetrics = metrics.filter(function (node) {
    return node.id === "即将超时订单" || node.id === "违约单处置记录";
   });
   if (combined && !metrics.length && !extras.length && !notes.length) return;
   var body = orderMetrics.length
    ? '<div class="work-orders' + (combined && orderMetrics.length === 1 ? ' is-single' : '') + '">' +
     orderMetrics
      .map(function (node) {
       return orderCard(node, (draft && draft.items && draft.items[node.id]) || {}, null, combined);
      })
      .join("") +
     "</div>"
    : "";
   body += metrics.filter(function (node) { return !orderMetrics.includes(node); })
      .map(function (node) {
       var displayNode = combined
        ? Object.assign({}, node, { name: combinedDiaryName(node) })
        : node;
       return metricRow(displayNode, (draft && draft.items && draft.items[node.id]) || {},
        combined && Object.hasOwn(productImageLabels, node.id),
        standardDetails || (combined && pack.skuPhotoMetrics?.includes(node.id)));
      })
      .join("");
   fields +=
    '<section class="work-lane"><h3 class="work-lane-title">' +
    esc(combined && lane.id === "campaign" ? "价格星级" : lane.name) +
    "</h3>" +
    body +
    (extras.length
     ? '<div class="work-checks">' +
      extras
       .map(function (node) {
        var on = draft && (draft.extra || []).indexOf(node.id) >= 0;
        return (
         '<label><input type="checkbox" data-diary-extra value="' +
         esc(node.id) +
         '"' +
         (on ? " checked" : "") +
         ">" +
         esc(node.name) +
         "</label>"
        );
       })
       .join("") +
      "</div>"
     : "") +
    notes
     .map(function () {
      return (
       '<label class="work-field">备注<textarea data-diary-notes maxlength="2000">' +
       esc((draft && draft.notes) || "") +
       "</textarea></label>"
      );
     })
     .join("") +
    "</section>";
  });
  var remaining = shops.filter(function (shop) {
   return state.diaryOpen.indexOf(String(shop.id)) < 0;
  });
  var currentShop = shops.find(function (item) { return String(item.id) === state.diaryShop; });
  var shopTitle = state.diaryOpen.length > 1
   ? '<select data-switch-shop aria-label="切换填写店铺">' +
    state.diaryOpen
     .map(function (id) {
      var shop = shops.find(function (item) { return String(item.id) === id; });
      return (
       '<option value="' +
       esc(id) +
       '"' +
       (id === state.diaryShop ? " selected" : "") +
       ">" +
       esc(shop ? shop.name : id) +
       "</option>"
      );
     })
     .join("") +
    "</select>"
   : "<h3>" + esc(currentShop ? currentShop.name : "选择填写店铺") + "</h3>";
  return uiCard(
   "店铺日报",
   '<div class="work-sheet"><div class="work-storebar"><div class="work-storetitle"><div><small>填写店铺</small>' +
   shopTitle +
   "</div>" +
   (draft ? uiBadge(draft.status || "未填报", statusTone(draft.status || "未填报")) : "") +
   '</div><div class="work-storeactions">' +
   (pack.shopScope ? '<span class="work-muted" data-diary-shop-scope>可选范围：' + esc(pack.shopScope.name) +
    '（' + esc(pack.shopScope.role) + '）</span>' : "") +
   (remaining.length
    ? '<select data-add-shop aria-label="添加店铺"><option value="">＋ 添加店铺</option>' +
     remaining
      .map(function (shop) {
       return '<option value="' + esc(shop.id) + '">' + esc(shop.name) + "</option>";
      })
      .join("") +
     "</select>"
    : "") +
   (state.diaryShop
    ? uiButton("移出店铺", 'data-remove-shop="' + esc(state.diaryShop) + '"', { variant: "secondary" })
    : "") +
   '</div></div><div class="work-diary-tabs">' +
   uiTabs(
    sections
     .map(function (section) {
      return uiTab(section.id, section.name, section.id === state.diaryGroup, 'data-diary-group="' + esc(section.id) + '" aria-pressed="' + (section.id === state.diaryGroup) + '"');
     })
     .join("")
   ) +
   '</div><div class="work-section"><div class="work-lanes' +
   (lanes.length === 1 ? " is-single" : "") +
   '">' +
   fields +
   "</div>" +
   (combined && state.diaryGroup === "orders" && draft ? renderOrderRecords(draft) : "") +
   "</div>" +
   '<footer class="work-submitbar"><strong>本次填报：' +
   state.diaryOpen.length +
   ' 家店</strong><div class="work-filters">' + uiButton("保存草稿", 'data-diary-save="草稿"', { variant: "secondary" }) + uiButton("提交日报", 'data-diary-save="已提交"') + "</div></footer></div>"
  );
 }

 function shiftIso(day, offset) {
  var date = new Date(String(day) + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
 }

 function summarySpu() {
  return String(state.summarySpu || "").trim().toUpperCase();
 }

 function splitSpus(value) {
  return String(value || "")
   .toUpperCase()
   .split(/[\s,，、;；]+/)
   .filter(Boolean);
 }

 function matchingProducts(item, code) {
  return (item.products || []).filter(function (product) {
   return !code || String(product.sku || "").toUpperCase() === code;
  });
 }

 function matchesDiaryCode(item, code) {
  return !code || splitSpus(item.spus).indexOf(code) >= 0 ||
   String(item.sku || "").toUpperCase() === code || matchingProducts(item, code).length > 0;
 }

 function summaryRows() {
  var spu = summarySpu();
  return ((state.summary && state.summary.rows) || []).filter(function (row) {
   if (state.summaryPerson && String(row.personId) !== String(state.summaryPerson)) {
    return false;
   }
   if (state.summaryShop && String(row.shopId) !== String(state.summaryShop)) {
    return false;
   }
   if (!spu) {
    return true;
   }
   var items = row.items || {};
   return Object.keys(items).some(function (id) {
    return matchesDiaryCode(items[id] || {}, spu);
   });
  });
 }

 function metricCount(row, id) {
  var item = (row.items && row.items[id]) || {};
  var spu = summarySpu();
  if (spu && !matchesDiaryCode(item, spu)) {
   return 0;
  }
  if (id === "一键低价商品") return Number(item.count) > 0 ? 1 : 0;
  if (id === "违约单处置记录") {
   if (String(item.detail || "").trim() || (item.images || []).length) {
    return 1;
   }
  }
  if (spu && ["上品", "优化"].includes(id)) {
   var matches = matchingProducts(item, spu).length;
   if (matches) return matches;
   return Number(item.count) > 0 ? 1 : 0;
  }
  return Number(item.count) || 0;
 }

 function metricTotal(rows, id) {
  return rows.reduce(function (sum, row) {
   return sum + metricCount(row, id);
  }, 0);
 }

 function metricLabel(metric) {
  return metric.name + (metric.unit ? "（" + metric.unit + "）" : "");
 }

 function choiceName(id) {
  var nodes = (state.diary && state.diary.catalog && state.diary.catalog.nodes) || [];
  var found = null;
  nodes.forEach(function (node) {
   if (node.id === id) {
    found = node.name;
   }
  });
  return found || id;
 }

 function itemDetailText(item) {
  var actions = (item && item.actions) || [];
  var parts = actions.map(choiceName);
  if (item && item.detail) {
   parts.push(item.detail);
  }
  return parts.filter(Boolean).join("、");
 }

 function imageButtons(images) {
  return (images || [])
   .map(function (image) {
    return (
     uiButton("查看截图 · " + (image.name || ""), 'data-preview-image="' + esc(image.id) + '"', { variant: "secondary" })
    );
   })
   .join("");
 }

 function summaryCodes(item, code) {
  var codes = matchingProducts(item, code).map(function (product) { return product.sku; }).filter(Boolean);
  if (!codes.length) codes = [item.sku, item.spus].filter(Boolean);
  return [...new Set(codes)].join("、");
 }

 var productProofLabels = { basic: "基本信息", skuInfo: "SKU 信息", main: "主图", display: "前端展示",
  detail: "详情图", mainVideo: "主图视频", materials: "商品素材" };
 var productReviewMetrics = ["上品", "优化", "新增SPU", "新增单品"];

 function productProofImages(product) {
  return Object.keys(productProofLabels).filter(function (key) { return product[key]?.id; }).map(function (key) {
   return { id: product[key].id, name: product[key].title || productProofLabels[key] };
  }).concat((product.extraProofs || []).filter(function (proof) { return proof.image?.id; }).map(function (proof) {
   return { id: proof.image.id, name: proof.title || proof.image.name || "补充截图" };
  }));
 }

 function summaryItemDetail(item, code) {
  var text = itemDetailText(item);
  return (text ? '<div class="work-summary-note">' + esc(text) + '</div>' : "") + imageButtons(item.images) +
   matchingProducts(item, code).map(function (product) {
    return '<div class="work-summary-product"><b>' + esc(product.sku || "商品 " + product.position) +
     '</b><div>' + imageButtons(productProofImages(product)) + '</div></div>';
   }).join("");
 }

 function summaryTable(headers, rows) {
  return (
   '<div class="xm-ui-table-wrap"><table class="xm-ui-table"><thead><tr>' +
   headers.map(function (header) { return "<th>" + esc(header) + "</th>"; }).join("") +
   "</tr></thead><tbody>" +
   (rows || '<tr><td colspan="' + headers.length + '">暂无明细</td></tr>') +
   "</tbody></table></div>"
  );
 }

 function reportingGroups(viewer, people, reports = []) {
  if (!viewer || !["总监", "经理"].includes(viewer.role)) return null;
  var director = viewer.role === "总监";
  var groups = people.filter(function (person) {
   return person.parentId === viewer.id && (director ? person.role === "经理" :
    person.role === "主管" || person.orgRole === "储备");
  }).map(function (person) { return { id: person.id, name: person.name + "组" }; });
  var groupIds = new Set(groups.map(function (group) { return group.id; }));
  var byId = new Map(people.map(function (person) { return [person.id, person]; }));
  var personGroups = new Map();
  people.forEach(function (person) {
   var leader = person;
   while (leader && leader.id !== viewer.id && !groupIds.has(leader.id)) leader = byId.get(leader.parentId);
   if (leader && (groupIds.has(leader.id) || !director)) personGroups.set(person.id, leader.id);
  });
  if (!director && (people.some(function (person) {
   return person.id !== viewer.id && personGroups.get(person.id) === viewer.id;
  }) || reports.some(function (row) { return personGroups.get(String(row.personId)) === viewer.id; }))) {
   groups.push({ id: viewer.id, name: viewer.name + "直属组" });
  }
  return { groups: groups, personGroups: personGroups };
 }

 function withReportingGroups(summary, viewer, people) {
  var organization = reportingGroups(viewer, people, summary.rows);
  if (!organization) return summary;
  var rows = summary.rows.map(function (row) {
   return Object.assign({}, row, { reportingGroupId: organization.personGroups.get(String(row.personId)) });
  });
  return Object.assign({}, summary, { rows: rows, reportingGroups: organization.groups });
 }

 function groupSummary(rows, key, groups = []) {
  var index = new Map(groups.map(function (group) {
   return [String(group.id), { id: String(group.id), name: group.name, rows: [] }];
  }));
  rows.forEach(function (row) {
   if (row[key] == null) return;
   var id = String(row[key]);
   if (!index.has(id)) {
    index.set(id, { id: id, name: key === "personId" ? row.personName : row.shopName, rows: [] });
   }
   index.get(id).rows.push(row);
  });
  return [...index.values()];
 }

 function summaryPeopleCount(rows) {
  return new Set(rows.map(function (row) { return String(row.personId); })).size;
 }

 function summaryMetricGroups(metrics) {
  var groups = [
   { name: "商品与评价", tone: "goods", metrics: [] },
   { name: "活动与库存", tone: "operations", metrics: [] },
   { name: "订单处置", tone: "orders", metrics: [] },
   { name: "其他指标", tone: "other", metrics: [] }
  ];
  var operations = ["报名活动", "一键低价商品", "新增活动提报", "新增入仓量", "库存调整"];
  var orders = ["即将超时订单", "违约单", "违约单处置记录"];
  var goods = ["上品", "优化", "新增SPU", "新增单品", "评价合并", "差评整改", "评价数", "穿热销数量"];
  metrics.forEach(function (metric) {
   var group = ["goods", "ops", "orders"].indexOf(metric.sectionId);
   if (group < 0) group = goods.includes(metric.id) ? 0 : operations.includes(metric.id) ? 1 : orders.includes(metric.id) ? 2 : 3;
   groups[group].metrics.push(metric);
  });
  return groups.filter(function (group) { return group.metrics.length; });
 }

 function summaryPanel(title, content, facts) {
  return xm().ContentCard({ className: "work-summary-panel",
   content: '<header class="work-summary-heading"><h2>' + esc(title) + "</h2>" + (facts || "") + "</header>" + content });
 }

 function summaryMetricCards(rows, groups) {
  return '<div class="work-summary-stats">' + groups.map(function (group) {
   return '<section class="work-summary-category tone-' + group.tone + '"><h3>' + esc(group.name) +
    '</h3><div class="work-summary-category-metrics">' + group.metrics.map(function (metric) {
     var count = metricTotal(rows, metric.id);
     return '<button type="button" class="work-summary-stat' + (count ? '' : ' is-zero') +
      '" data-summary-metric="' + esc(metric.id) + '" aria-label="' + esc(metricLabel(metric) + " " + count) +
      '"><span class="work-summary-stat-label">' + esc(metric.name) + '</span><span class="work-summary-stat-value"><strong>' +
      count + "</strong>" + (metric.unit ? "<small>" + esc(metric.unit) + "</small>" : "") + "</span></button>";
    }).join("") + "</div></section>";
  }).join("") + "</div>";
 }

 function summaryGroupTable(rows, key, metricGroups, groups) {
  var label = { reportingGroupId: "组", personId: "人员", shopId: "店铺" }[key];
  var title = "按" + label + "汇总";
  var entries = groupSummary(rows, key, groups);
  if (!entries.length) return summaryPanel(title, '<p class="work-summary-empty">' +
   (key === "reportingGroupId" ? "暂无可汇总的小组" : "暂无符合条件的店铺日报") + '</p>');
  var metrics = metricGroups.flatMap(function (group) { return group.metrics; });
  var sections = metricGroups.map(function (group) {
   return '<th class="work-summary-table-category tone-' + group.tone + '" scope="colgroup" role="columnheader" colspan="' +
    group.metrics.length + '">' + esc(group.name) + "</th>";
  }).join("");
  var header = metrics.map(function (metric) {
   return '<th scope="col" role="columnheader">' + esc(metric.name) +
    (metric.unit ? '<small class="work-summary-unit">' + esc(metric.unit) + "</small>" : "") + "</th>";
  }).join("");
  var body = entries.map(function (entry) {
   var reportCount = summaryPeopleCount(entry.rows);
   var reportCountCell = reportCount ? '<button type="button" class="work-summary-number" data-summary-submitters="' +
    esc(entry.name) + '" data-group="' + key + '" data-group-id="' + esc(entry.id) + '" aria-haspopup="dialog" aria-label="' +
    esc("查看" + entry.name + "的日报提交名单（" + reportCount + "人）") + '">' + reportCount + '</button>' :
    '<strong class="work-summary-report-count">0</strong>';
   var cells = metrics.map(function (metric) {
    var count = metricTotal(entry.rows, metric.id);
    var value = count ? '<button type="button" class="work-summary-number" data-summary-metric="' +
     esc(metric.id) + '" data-group="' + key + '" data-group-id="' + esc(entry.id) +
     '" aria-label="' + esc(entry.name + " " + metricLabel(metric) + " " + count) + '">' + count + "</button>" :
     '<span class="work-summary-zero">0</span>';
    return '<td role="cell"><span class="work-summary-cell-label" aria-hidden="true">' + esc(metricLabel(metric)) + "</span>" + value + "</td>";
   }).join("");
   return '<tr role="row"><th scope="row" role="rowheader" class="work-summary-entity">' + esc(entry.name) +
    '</th><td role="cell"><span class="work-summary-cell-label" aria-hidden="true">日报数</span>' +
    reportCountCell + "</td>" + cells + "</tr>";
  }).join("");
  return summaryPanel(title, '<div class="xm-ui-table-wrap work-summary-table-wrap"><table class="xm-ui-table work-summary-table" role="table" aria-label="' +
   title + '"><colgroup><col class="work-summary-entity-col">' +
   '<col class="work-summary-report-col"></colgroup>' + metricGroups.map(function (group) {
    return '<colgroup span="' + group.metrics.length + '"></colgroup>';
   }).join("") + '<thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" rowspan="2">' +
   label + '</th><th scope="col" role="columnheader" rowspan="2">日报数</th>' +
   sections + '</tr><tr role="row">' + header + '</tr></thead><tbody role="rowgroup">' + body + "</tbody></table></div>");
 }

 function openSummarySubmitters(root, trigger, viewDaily) {
  var { group, groupId, summarySubmitters } = trigger.dataset;
  var rows = summaryRows().filter(function (row) { return String(row[group]) === groupId; });
  var people = groupSummary(rows, "personId").sort(function (a, b) { return a.name.localeCompare(b.name, "zh"); });
  var list = people.map(function (person) {
   var team = root._summaryPeople?.get(String(person.id))?.teamName;
   var row = viewDaily ? '<button type="button" data-submitters-person="' + esc(person.id) +
    '" aria-haspopup="dialog" aria-label="' + esc('查看' + person.name + '的日报') + '">' :
    '<div class="work-summary-submitter">';
   return '<li>' + row + '<span class="wc-avatar" aria-hidden="true">' +
    esc(person.name.slice(-2)) + '</span><span><strong>' + esc(person.name) + '</strong>' +
    (team ? '<small>' + esc(team) + '</small>' : '') + '</span>' + uiBadge("已提交", "success") +
    (viewDaily ? '</button>' : '</div>') + '</li>';
  }).join("");
  var dialog = document.createElement("dialog");
  dialog.className = "wc-dialog work-summary-submitters";
  dialog.setAttribute("aria-labelledby", "work-summary-submitters-title");
  dialog.innerHTML = '<header class="wc-dialog-head"><h2 id="work-summary-submitters-title">' +
   esc(summarySubmitters + " · 日报提交") + '</h2>' +
   uiButton("关闭", 'data-submitters-close autofocus', { variant: "secondary" }) + '</header>' +
   '<div class="wc-dialog-body"><ul class="wc-compact-list" tabindex="0" aria-label="已提交人员">' + list +
   '</ul><p class="wc-small work-summary-submitters-total">共 ' + people.length + ' 人</p></div>';
  dialog.querySelector("[data-submitters-close]").addEventListener("click", function () { dialog.close(); });
  if (viewDaily) dialog.addEventListener("click", function (event) {
   var button = event.target.closest("[data-submitters-person]");
   if (!button) return;
   var person = people.find(function (entry) { return entry.id === button.dataset.submittersPerson; });
   if (person) viewDaily(person);
  });
  dialog.addEventListener("close", function () {
   dialog.remove();
   trigger.focus({ preventScroll: true });
  }, { once: true });
  trigger.closest(".work-page").appendChild(dialog);
  dialog.showModal();
 }

 function metricReviewDialog(trigger) {
  var id = trigger.dataset.summaryMetric;
  var group = trigger.dataset.group;
  var groupId = trigger.dataset.groupId;
  var metric = (state.summary?.metrics || []).find(function (entry) { return entry.id === id; });
  if (!metric) return null;
  var code = summarySpu();
  var entries = summaryRows().filter(function (row) {
   if (group && String(row[group]) !== groupId) return false;
   var item = row.items?.[id] || {};
   return matchesDiaryCode(item, code) &&
    (metricCount(row, id) || summaryCodes(item, code) || item.images?.length || itemDetailText(item) || matchingProducts(item, code).length);
  });
  var records = entries.flatMap(function (row) {
   var item = row.items?.[id] || {};
   var products = matchingProducts(item, code);
   var base = { shop: row.shopName, shopId: row.shopId, person: row.personName, personId: row.personId, day: row.day };
   var records = products.map(function (product) {
    return Object.assign({}, base, { product: true, sku: product.sku, code: product.sku || "商品 " + product.position,
     quantity: 1, images: productProofImages(product) });
   });
   var quantity = Math.max(0, metricCount(row, id) - products.length);
   var images = (item.images || []).filter(function (image) { return image.id; });
   var note = itemDetailText(item);
   var codes = String(item.sku || "").trim().split(/[\s,，、;；]+/).concat(
    String(item.spus || "").trim().split(/[\s,，、;；]+/)).filter(Boolean);
   var legacyCodes = [...new Set(codes)].filter(function (value) {
    return (!code || value.toUpperCase() === code) && !products.some(function (product) {
     return String(product.sku || "").toUpperCase() === value.toUpperCase();
    });
   });
   if (!products.length || quantity || images.length || note || legacyCodes.length) {
    records.push(Object.assign({}, base, { code: legacyCodes.join("、"), sku: legacyCodes.length === 1 ? legacyCodes[0] : "", legacy: true, quantity: quantity,
     images: images, note: note, report: products.length > 0,
     product: !products.length && quantity === 1 && legacyCodes.length === 1 && productReviewMetrics.includes(id) }));
   }
   return records;
  });
  return { type: "metric", id: id, group: group, groupId: groupId, metric: metric, records: records,
   total: metricTotal(entries, id), people: new Set(entries.map(function (row) { return row.personId; })).size,
   shops: new Set(entries.map(function (row) { return row.shopId; })).size };
 }

 function renderMetricReview(dialog) {
  var showCodes = dialog.records.some(function (record) { return record.code; }) ||
   productReviewMetrics.includes(dialog.id);
  var headers = (showCodes ? ["SKU / SPU"] : []).concat(["店铺", "填报人", "日期", "数量", "截图"]);
  var body = dialog.records.map(function (record, index) {
   return "<tr>" + (showCodes ? '<th scope="row" class="work-review-code">' +
    esc(record.code || (record.report ? "日报记录" : "—")) + "</th>" : "") +
    "<td>" + esc(record.shop) + "</td><td>" + esc(record.person) +
    '</td><td class="work-review-date">' + esc(record.day) + '</td><td>' + (record.quantity || (record.report ? "—" : "0")) +
    "</td><td>" + uiButton(record.images.length ? "查看 " + record.images.length + " 张" : "查看明细",
     'data-review-row="' + index + '" aria-expanded="false" aria-controls="work-review-preview"',
     { variant: "secondary" }) + "</td></tr>";
  }).join("");
  return '<div class="work-modal work-review-overlay"><section class="work-dialog work-review-dialog" role="dialog" ' +
   'aria-modal="true" aria-labelledby="work-review-title"><header class="work-review-header"><div>' +
   '<h2 id="work-review-title">' + esc(dialog.metric.name) + '明细</h2><p class="work-summary-facts">' +
   '<span>合计 <b>' + dialog.total + "</b>" + esc(dialog.metric.unit || "") + '</span><span><b>' +
   dialog.people + '</b> 人</span><span><b>' + dialog.shops + '</b> 家店</span></p></div>' +
   uiButton("关闭", "data-summary-close", { variant: "secondary" }) + '</header>' +
   '<div class="work-review-layout"><div class="work-review-list' + (showCodes ? ' has-codes' : '') + '">' + summaryTable(headers, body) +
   '</div><aside id="work-review-preview" class="work-review-preview" aria-label="截图预览" hidden></aside></div></section></div>';
 }

 function showReviewImage(pane, index, onResult) {
  var stage = pane.querySelector(".work-review-image");
  var zoom = pane.querySelector("[data-review-zoom]");
  zoom.disabled = true;
  stage.request?.abort();
  var button = pane.querySelector('[data-review-image="' + index + '"]');
  pane.querySelectorAll("[data-review-image]").forEach(function (choice) {
   choice.setAttribute("aria-pressed", String(choice === button));
  });
  stage.innerHTML = '<p role="status">正在读取截图…</p>';
  var request = new AbortController();
  stage.request = request;
  var image = state.summaryDialog.records[Number(pane.dataset.row)].images[index];
  function showError(message) {
   if (!stage.isConnected || request.signal.aborted) return;
   stage.innerHTML = '<div><p role="status"></p>' +
    uiButton("重新加载", 'data-review-image="' + index + '"', { variant: "secondary" }) + '</div>';
   stage.querySelector("p").textContent = message;
   onResult?.(null, message);
  }
  api("/api/work/diary/image?id=" + encodeURIComponent(image.id), { signal: request.signal })
   .then(function (data) {
    if (!stage.isConnected || request.signal.aborted) return;
    var img = document.createElement("img");
    img.alt = image.name || "截图";
    img.title = "双击放大截图";
    img.draggable = false;
    img.addEventListener("load", function () {
     if (!stage.isConnected || request.signal.aborted) return;
     stage.replaceChildren(img);
     zoom.disabled = !window.XmWorkRich?.preview;
     onResult?.(img);
    }, { once: true });
    img.addEventListener("error", function () { showError("截图无法显示"); }, { once: true });
    img.src = "data:" + data.mime + ";base64," + data.data;
   }).catch(function (error) { showError(error.message); });
 }

 function bindReviewGallery(pane, viewer, images, index) {
  var toolbar = viewer.querySelector(".wt-viewer-bar");
  toolbar.querySelector("strong").insertAdjacentHTML("afterend",
   '<div class="work-review-gallery-nav" role="group" aria-label="切换截图">' +
   uiButton("上一张", "data-review-gallery-prev", { variant: "secondary" }) +
   '<span role="status"></span>' +
   uiButton("下一张", "data-review-gallery-next", { variant: "secondary" }) + "</div>");
  var previous = toolbar.querySelector("[data-review-gallery-prev]");
  var next = toolbar.querySelector("[data-review-gallery-next]");
  var caption = toolbar.querySelector(".work-review-gallery-nav span");
  var body = viewer.querySelector(".wt-viewer-body");
  var enlarged = body.querySelector("img");
  body.insertAdjacentHTML("afterbegin", '<div class="work-review-gallery-message" hidden><p role="status"></p>' +
   uiButton("重新加载", "data-review-gallery-retry hidden", { variant: "secondary" }) + "</div>");
  var feedback = body.querySelector(".work-review-gallery-message");
  var message = feedback.querySelector("p");
  var retry = feedback.querySelector("[data-review-gallery-retry]");

  function updateNavigation() {
   var focused = document.activeElement;
   previous.disabled = index === 0;
   next.disabled = index === images.length - 1;
   caption.textContent = (images[index].name || "截图") + " · " + (index + 1) + " / " + images.length;
   if (focused === previous && previous.disabled) next.focus();
   if (focused === next && next.disabled) previous.focus();
  }

  function selectImage(position) {
   if (position < 0 || position >= images.length) return;
   index = position;
   updateNavigation();
   if (document.activeElement === retry) (next.disabled ? previous : next).focus();
   enlarged.hidden = true;
   retry.hidden = true;
   feedback.hidden = false;
   message.textContent = "正在读取截图…";
   body.scrollTo(0, 0);
   showReviewImage(pane, index, function (loadedImage, error) {
    if (!viewer.open) return;
    feedback.hidden = Boolean(loadedImage);
    retry.hidden = Boolean(loadedImage);
    message.textContent = error || "";
    if (!loadedImage) return;
    enlarged.alt = loadedImage.alt;
    enlarged.src = loadedImage.src;
    enlarged.hidden = false;
   });
  }

  previous.addEventListener("click", function () { selectImage(index - 1); });
  next.addEventListener("click", function () { selectImage(index + 1); });
  retry.addEventListener("click", function () { selectImage(index); });
  viewer.addEventListener("keydown", function (event) {
   if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
   if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
   event.preventDefault();
   selectImage(index + (event.key === "ArrowLeft" ? -1 : 1));
  });
  viewer.addEventListener("close", function () {
   (pane.querySelector("[data-review-zoom]:enabled") ||
    pane.querySelector('.work-review-images [aria-pressed="true"]'))?.focus({ preventScroll: true });
  });
  updateNavigation();
 }

 function openReviewImage(pane) {
  var image = pane.querySelector(".work-review-image img");
  var zoom = pane.querySelector("[data-review-zoom]");
  var dialog = pane.closest(".work-review-dialog");
  if (!image || !zoom || zoom.disabled || dialog.querySelector(".wt-image-viewer[open]")) return;
  zoom.focus({ preventScroll: true });
  window.XmWorkRich.style();
  window.XmWorkRich.preview(dialog, image.src, image.alt);
  var viewer = dialog.querySelector(".wt-image-viewer[open]");
  var images = state.summaryDialog.records[Number(pane.dataset.row)].images;
  if (viewer && images.length > 1) {
   var selected = pane.querySelector('.work-review-images [aria-pressed="true"]');
   bindReviewGallery(pane, viewer, images, Number(selected.dataset.reviewImage));
  }
 }

 function openReviewRecord(root, index, focusSelector) {
  var records = state.summaryDialog.records;
  var record = records[index];
  if (!record) return;
  var pane = root.querySelector(".work-review-preview");
  pane.querySelector(".work-review-image")?.request?.abort();
  pane.hidden = false;
  pane.dataset.row = String(index);
  pane.closest(".work-review-layout").classList.add("has-preview");
  var activeButton = root.querySelector('[data-review-row="' + index + '"]');
  root.querySelectorAll("[data-review-row]").forEach(function (button) {
   button.setAttribute("aria-expanded", String(button === activeButton));
   button.closest("tr").classList.toggle("is-current", button === activeButton);
  });
  var sequence = records.map(function (_, position) { return position; }).filter(function (position) {
   return !record.product || records[position].product;
  });
  var position = sequence.indexOf(index);
  var label = record.product ? "款" : "条";
  pane.innerHTML = '<header class="work-review-preview-header"><div><h3 tabindex="-1">截图预览</h3>' +
   '<p class="work-review-selection"><strong>' + esc(record.code || "日报记录") + "</strong> · " +
   esc(record.shop) + " · " + esc(record.person) + '</p></div>' +
   '<div class="work-review-preview-controls">' +
   (record.images.length ? uiButton("放大", "data-review-zoom disabled", { variant: "secondary" }) : "") +
   uiButton("收起", "data-review-hide", { variant: "secondary" }) + "</div></header>" +
   (record.note ? '<p class="work-summary-note">' + esc(record.note) + "</p>" : "") +
   (record.images.length ? '<div class="work-review-images" role="group" aria-label="截图类型">' +
    record.images.map(function (image, imageIndex) {
     return uiButton(image.name || "截图 " + (imageIndex + 1),
      'data-review-image="' + imageIndex + '" aria-pressed="false"', { variant: "secondary" });
    }).join("") + '</div>' : "") +
   '<div class="work-review-image">' + (record.images.length ? "" : "<p>这条记录没有截图</p>") + "</div>" +
   '<footer class="work-review-navigation">' +
   uiButton("上一" + label, 'data-review-step="' + (sequence[position - 1] ?? -1) + '" data-review-prev' +
    (position === 0 ? " disabled" : ""), { variant: "secondary" }) +
   '<span role="status">' + (position + 1) + " / " + sequence.length + "</span>" +
   uiButton("下一" + label, 'data-review-step="' + (sequence[position + 1] ?? -1) + '" data-review-next' +
    (position === sequence.length - 1 ? " disabled" : ""), { variant: "primary" }) + "</footer>";
  if (record.product && ['上品', '优化'].includes(state.summaryDialog.id) && state.summaryViewer?.assistantPerformance) {
   const metric = state.summaryDialog.id;
   const role = root._summaryPeople?.get(String(record.personId))?.role;
   const audit = document.createElement('section');
   audit.setAttribute('aria-label', '当前商品绩效抽查');
   pane.append(audit);
   import('/shared/modules/work-performance.js').then(feature => {
    if (audit.isConnected) feature.mountProductReview(audit, { ...record, metric, role });
   }).catch(() => { if (audit.isConnected) audit.textContent = '绩效抽查加载失败，请重新打开商品截图。'; });
  }
  if (record.images.length) showReviewImage(pane, 0);
  var heading = pane.querySelector("h3");
  (focusSelector && pane.querySelector(focusSelector + ":enabled") || heading).focus({ preventScroll: true });
  activeButton.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (matchMedia("(max-width: 940px)").matches) pane.scrollIntoView({ block: "nearest" });
 }

 function closeMetricReview(root) {
  var dialog = state.summaryDialog;
  root.querySelector(".work-review-image")?.request?.abort();
  state.summaryDialog = null;
  paint(root);
  Array.from(root.querySelectorAll("[data-summary-metric]")).find(function (button) {
   return button.dataset.summaryMetric === dialog.id && button.dataset.group === dialog.group &&
    button.dataset.groupId === dialog.groupId;
  })?.focus({ preventScroll: true });
 }

 function shopReportFields(report, metrics, compact) {
  function hasContent(item) {
   return item && (Number(item.count) || itemDetailText(item) || summaryCodes(item) || item.images?.length || item.products?.length);
  }
  var fields = metrics.slice();
  var known = new Set(metrics.map(metric => metric.id));
  var notesOnly = ["预警单", "处置记录", "信息违规"];
  var otherIds = compact ? Object.keys(report.items || {}) : notesOnly;
  for (var id of otherIds) {
   if (!known.has(id) && hasContent(report.items?.[id])) {
    fields.push({ id: id, name: id, notesOnly: notesOnly.includes(id) });
   }
  }
  return fields.filter(metric => !compact || hasContent(report.items?.[metric.id]));
 }

 function dailyProofButton(image, label, caption = "") {
  return '<button type="button" class="wc-daily-proof" data-preview-image="' + esc(image.id) +
   '" aria-label="' + esc(label) + '" title="' + esc(label) + '">' +
   '<span class="wc-daily-thumbnail" aria-hidden="true">' +
   '<img data-daily-thumbnail="' + esc(diaryImageUrl(image.id)) + '" width="156" height="88" ' +
   'style="max-width:100%;max-height:var(--wc-daily-thumbnail-height,88px);object-fit:contain" loading="lazy" decoding="async" alt="">' +
   '<span class="wc-daily-thumbnail-status">加载中</span></span>' +
   (caption ? '<span class="wc-daily-proof-caption">' + esc(caption) + '</span>' : '') + '</button>';
 }

 function dailyProductCell(proofs, code, showNames) {
  if (!proofs.length) return '<span class="wc-daily-evidence-empty" aria-label="未上传">—</span>';
  return proofs.map((image, index) => {
   const label = "查看 " + code + " 的 " + image.name + (proofs.length > 1 ? " " + (index + 1) : "");
   return dailyProofButton(image, label, showNames ? image.name : "");
  }).join("");
 }

 function dailyProductGallery(products, productProofs) {
  return products.map((product, index) => {
   const code = product.sku || "商品 " + product.position;
   const proofs = productProofs[index];
   return '<section class="wc-daily-product-evidence"><header><span>商品 SKU</span><strong>' + esc(code) + '</strong></header>' +
    (proofs.length ? '<div class="wc-daily-proof-grid">' + dailyProductCell(proofs, code, true) + '</div>' :
     '<p class="wc-muted">暂无截图</p>') + '</section>';
  }).join("");
 }

 function dailyProductTable(products, productProofs) {
  const columns = [...new Set(productProofs.flatMap(proofs => proofs.map(image => image.name)))];
  if (!columns.length) return '<ul class="wc-daily-codes">' +
   products.map(product => '<li>' + esc(product.sku || "商品 " + product.position) + '</li>').join("") + '</ul>';
  if (columns.length > 4) return dailyProductGallery(products, productProofs);
  const headers = columns.map(label => '<th scope="col">' + esc(label) + '</th>').join("");
  const rows = products.map((product, index) => {
   const code = product.sku || "商品 " + product.position;
   const proofs = productProofs[index];
   const cells = columns.map(label => '<td>' + dailyProductCell(proofs.filter(image => image.name === label), code, false) + '</td>');
   return '<tr><th scope="row">' + esc(code) + '</th>' + cells.join("") + '</tr>';
  });
  return '<div class="wc-daily-evidence-wrap"><table class="wc-daily-evidence-table" aria-label="商品截图">' +
   '<thead><tr><th scope="col">商品 SKU</th>' + headers + '</tr></thead><tbody>' + rows.join("") + '</tbody></table></div>';
 }

 function dailyShopReport(report, metrics, expandProducts = false) {
  let openedProducts = false;
  const rows = shopReportFields(report, metrics, true).map(metric => {
   const item = report.items[metric.id];
   const label = metricLabel(metric);
   const products = matchingProducts(item);
   const images = item.images || [];
   const productProofs = products.map(productProofImages);
   const photoCount = images.length + productProofs.reduce((total, proofs) => total + proofs.length, 0);
   const codes = summaryCodes(item).split("、").filter(Boolean);
   const note = itemDetailText(item);
   const count = metric.notesOnly || item.count == null ? "" : Number(item.count);
   const showDetails = products.length > 0 || photoCount > 0 || codes.length > 1 || Boolean(note);
   const facts = [codes.length > 1 ? codes.length + (products.length ? " 个 SKU" : " 个商品编号") : codes[0],
    showDetails && photoCount ? photoCount + " 张截图" : ""].filter(Boolean);
   const cells = '<span class="wc-daily-row-content"><strong>' + esc(metric.name) + '</strong>' +
    (facts.length ? '<small>' + esc(facts.join(" · ")) + '</small>' : '') + '</span>' +
    '<span class="wc-daily-row-count">' + (count === "" ? '—' :
     '<strong>' + esc(count) + '</strong>' + (metric.unit ? '<small>' + esc(metric.unit) + '</small>' : '')) + '</span>';
   if (!showDetails) return '<div class="wc-daily-row">' + cells + '</div>';
   const itemProofs = images.map((image, index) => dailyProofButton(image, "查看" + label + "截图 " + (index + 1))).join("");
   const moreCodes = codes.length > 1 && !products.length ?
    '<ul class="wc-daily-codes">' + codes.map(code => '<li>' + esc(code) + '</li>').join("") + '</ul>' : '';
   const open = expandProducts && !openedProducts && products.length >= 1 && products.length <= 8;
   openedProducts ||= open;
   return '<details class="wc-daily-row-details"' + (open ? ' open' : '') + '><summary class="wc-daily-row">' + cells +
    '<span class="wc-daily-row-control"><span class="wc-daily-row-action">' +
    '<span class="wc-daily-expand">展开明细</span><span class="wc-daily-collapse">收起明细</span>' +
    '<span class="wc-daily-chevron" aria-hidden="true"></span></span></span></summary>' +
    '<div class="wc-daily-row-panel">' + (note ? '<p class="wc-text">' + esc(note) + '</p>' : '') +
    moreCodes + (itemProofs ? '<div class="wc-daily-proof-group">' + itemProofs + '</div>' : '') +
    (products.length ? dailyProductTable(products, productProofs) : '') + '</div></details>';
  });
  const extras = (report.extra || []).map(choiceName).join("、");
  const proofs = Object.entries(report.proofs || {}).filter(([, images]) => images?.length);
  return '<section class="wc-daily-shop"><header class="wc-daily-shop-head"><h4>' + esc(report.shopName) + '</h4>' +
   (rows.length ? '<span>' + rows.length + ' 项工作</span>' : '') + '</header>' +
   (rows.length ? '<div class="wc-daily-row wc-daily-row-head" aria-hidden="true">' +
    '<span>工作内容</span><span>数量</span><span>明细</span></div>' + rows.join("") :
    (!extras && !report.notes && !proofs.length ? '<p class="wc-muted wc-daily-shop-empty">暂无填报明细</p>' : '')) +
   (extras || report.notes || proofs.length ? '<div class="wc-daily-shop-notes">' +
    (extras ? '<p>其他工作 · ' + esc(extras) + '</p>' : '') +
    (report.notes ? '<p class="wc-text">备注 · ' + esc(report.notes) + '</p>' : '') +
    proofs.map(([label, images]) => '<div class="wc-daily-proof-group"><b>' + esc(label) + '</b>' +
     images.map((image, index) => dailyProofButton(image, "查看" + label + "截图 " + (index + 1))).join("") + '</div>').join("") +
    '</div>' : '') + '</section>';
 }

 function shopReportBody(report, metrics) {
  return summaryTable(
    ["工作内容", "数量", "SKU / SPU", "明细"],
    shopReportFields(report, metrics, false)
     .map(function (metric) {
      var item = (report.items && report.items[metric.id]) || {};
      return (
       "<tr><td>" +
       esc(metricLabel(metric)) +
       "</td><td>" +
       (!metric.notesOnly && item.count != null ? Number(item.count) : "—") +
       "</td><td>" +
       esc(summaryCodes(item) || "—") +
       "</td><td>" +
       summaryItemDetail(item) +
       "</td></tr>"
      );
     })
     .join("")
   ) +
   ((report.extra || []).length ? "<p>其他工作　" + esc(report.extra.map(choiceName).join("、")) + "</p>" : "") +
   (report.notes ? "<p>备注　" + esc(report.notes) + "</p>" : "") +
   Object.entries(report.proofs || {}).filter(([,images]) => images?.length).map(([label,images]) =>
    "<p>" + esc(label) + "　" + imageButtons(images) + "</p>").join("");
 }

 function renderSummaryDialog(rows, metrics) {
  var dialog = state.summaryDialog;
  if (!dialog) return "";
  if (dialog.type === "metric") return renderMetricReview(dialog);
  var report = rows[dialog.index];
  if (!report) {
   return "";
  }
  var title = "日报详情";
  var body =
   "<p>" +
   esc(report.day) +
   "　" +
   esc(report.personName) +
   "　" +
   esc(report.shopName) +
   "</p>" +
   shopReportBody(report, metrics);
  return (
   '<div class="work-modal"><div class="work-dialog" role="dialog">' +
   uiCard(title, body + uiButton("关闭", "data-summary-close", { variant: "secondary" })) +
   "</div></div>"
  );
 }

 function renderSummary(embedded) {
  var data = state.summary;
  if (!data) {
   return uiCard("", uiEmpty("正在读取工作汇总"));
  }
  var rows = summaryRows();
  var metrics = data.metrics || [];
  var metricGroups = summaryMetricGroups(metrics);
  var peopleCount = summaryPeopleCount(rows);
  var shopCount = new Set(rows.map(function (row) { return row.shopId; })).size;
  var facts = '<div class="work-summary-facts"><span>已提交 <b>' + peopleCount +
   '</b> 人</span><span><b>' + shopCount + '</b> 家店</span></div>';
  var peopleOptions = !embedded && (data.people || [])
   .map(function (person) {
    return (
     '<option value="' +
     esc(person.id) +
     '"' +
     (String(state.summaryPerson) === String(person.id) ? " selected" : "") +
     ">" +
     esc(person.name) +
     "</option>"
    );
   })
   .join("");
  var shopOptions = !embedded && (data.shops || [])
   .map(function (shop) {
    return (
     '<option value="' +
     esc(shop.id) +
     '"' +
     (String(state.summaryShop) === String(shop.id) ? " selected" : "") +
     ">" +
     esc(shop.name) +
     "</option>"
    );
   })
   .join("");
  var diaries = !embedded && summaryTable(["日期", "填报人", "店铺", "操作"], rows.map(function (row, index) {
   return "<tr><td>" + esc(row.day) + "</td><td>" + esc(row.personName) + "</td><td>" + esc(row.shopName) +
    "</td><td>" + uiButton("查看详情", 'data-summary-report="' + index + '"', { variant: "secondary" }) + "</td></tr>";
  }).join(""));
  return (
   '<div class="work-stack">' +
   (embedded ? "" : uiCard(
    "汇总筛选",
    uiTabs(
     uiTab("今天", "今天", false, 'data-summary-period="今天"') +
      uiTab("昨天", "昨天", false, 'data-summary-period="昨天"') +
      uiTab("近7天", "近7天", false, 'data-summary-period="近7天"') +
      uiTab("本月", "本月", false, 'data-summary-period="本月"')
    ) +
     '<div class="work-form"><label class="work-field">开始日期<input type="date" data-summary-from value="' +
     esc(state.summaryFrom) +
     '"></label><label class="work-field">结束日期<input type="date" data-summary-to value="' +
     esc(state.summaryTo) +
     '"></label><label class="work-field">人员<select data-summary-person><option value="">全部人员</option>' +
     peopleOptions +
     '</select></label><label class="work-field">店铺<select data-summary-shop><option value="">全部店铺</option>' +
     shopOptions +
     '</select></label><label class="work-field">SKU / SPU<input data-summary-spu placeholder="输入完整编号" value="' +
     esc(state.summarySpu) +
     '"></label>' +
     uiButton("查询", "data-summary-query") +
     "</div>"
   )) +
   summaryPanel("工作量汇总", summaryMetricCards(rows, metricGroups), facts) +
   (data.reportingGroups ? summaryGroupTable(rows, "reportingGroupId", metricGroups, data.reportingGroups) : "") +
   summaryGroupTable(rows, "personId", metricGroups) +
   summaryGroupTable(rows, "shopId", metricGroups) +
   (embedded ? "" : uiCard("已提交日报", rows.length ? diaries : uiEmpty("这段时间还没有符合条件的店铺日报。"))) +
   renderSummaryDialog(rows, metrics) +
   "</div>"
  );
 }

 function renderDuty() {
  var data = state.duty;
  if (!data) {
   return uiCard("", uiEmpty("正在读取提交情况"));
  }
  var sum = data.summary || {};
  function tone(status) {
   if (status === "已报") {
    return "tone-ok";
   }
   if (status === "未报") {
    return "tone-miss";
   }
   if (status === "免报") {
    return "tone-rest";
   }
   if (status === "待核对") {
    return "tone-free";
   }
   return "tone-free";
  }
  var rows = (data.rows || [])
   .map(function (row) {
    var restLabel = row.manualRest ? "取消休息" : "登记休息";
    var restOn = row.manualRest ? "0" : "1";
    var showRest = row.manualRest || row.status === "未报" || row.status === "待核对" || row.status === "已报";
    var rest = showRest
      ? uiButton(restLabel, 'data-rest="' + esc(row.personId) + '" data-rest-on="' + restOn + '"', { variant: "secondary" })
      : "";
    return uiCard(
     row.name,
     '<div class="work-row">' +
      uiBadge(row.status, statusTone(row.status)) +
      '<span class="work-main">' +
      esc(row.role || "—") +
      " · " +
      esc(row.deptName || "—") +
      " · 部门事项 " +
      esc(row.template) +
      " · 店铺日报 " +
      esc(row.diary) +
      " · 已交店 " +
      esc(row.shops) +
      (row.note ? '<span class="work-sub">' + esc(row.note) + "</span>" : "") +
      "</span>" +
      rest +
      "</div>"
    );
   })
   .join("");
  return (
   '<div class="work-stack"><div class="xm-ui-stat-grid">' +
   kpi(0, sum.should || 0, "应报人数") +
   kpi(1, sum.done || 0, "已报人数") +
   kpi(5, sum.miss || 0, "未报人数") +
   kpi(2, sum.exempt || 0, "免报") +
   kpi(4, sum.shops || 0, "已交店铺数") +
   "</div>" +
   (sum.pending ? '<p class="work-lead">考勤待核对 ' + esc(sum.pending) + " 人，未计入未报。</p>" : "") +
   (rows || uiEmpty("这一天没有需要汇报的人")) +
   "</div>"
  );
 }

 function currentSettingKey(item) {
  return item.id || item.clientId;
 }

 function currentSettingStatus(item) {
  if (!item.id) return "待保存";
  if (item.savedEnabled !== undefined && item.enabled !== item.savedEnabled) return item.enabled ? "待恢复" : "待停用";
  return item.enabled ? "已启用" : "已停用";
 }

 function currentDiaryFieldRow(field, readonly) {
  var label = esc(field.name);
  var name = readonly || field.fixedName ? label : '<input data-current-name maxlength="40" aria-label="' +
   (label ? label + '名称' : '新增填报项名称') + '" value="' + label + '" placeholder="输入填报项名称">';
  var unit = readonly || field.fixedUnit ? esc(field.unit || "—") : '<input data-current-unit maxlength="8" aria-label="' +
   (label ? label + '单位' : '新增填报项单位') + '" value="' + esc(field.unit) + '" placeholder="单位选填">';
  var action = field.enabled ? "停用" : "恢复";
  var toggle = field.id ? uiButton(action, 'data-toggle-current-field aria-label="' + action + label + '"', { variant: "secondary" }) :
   "";
  var control = readonly ? "" : toggle + uiButton("删除", 'data-discard-current-field aria-label="删除' + label + '"', { variant: "secondary" });
  return '<div class="work-current-field" data-current-field="' + esc(currentSettingKey(field)) +
   '" data-current-enabled="' + field.enabled + '"><div>' + name + '</div><div>' + unit +
   '</div><div class="work-current-field-actions"><span data-current-field-state>' +
   currentSettingStatus(field) + '</span>' + control + '</div></div>';
 }

 function productProofSettingsData(model) {
  if (!model.productProofTemplates) return {};
  return {
   productProofTemplates: model.productProofTemplates,
   productProofRevision: model.productProofRevision,
   productProofSource: model.productProofSource,
   canEditProductProofTemplates: model.canEditProductProofTemplates
  };
 }

 function renderProductProofSettings(model, readonly) {
  if (!model.productProofTemplates) return "";
  var groups = Object.keys(productMetricLabels).map(function (metric) {
   var rows = model.productProofTemplates[metric].map(function (slot) {
    return '<div class="work-proof-template-row" data-product-template-slot="' + esc(slot.id) + '">' +
     (readonly ? '<span>' + esc(slot.title) + '</span><span class="work-muted">' + (slot.required ? "必传" : "选填") + '</span>'
      : '<input data-product-template-title aria-label="截图标题" maxlength="40" placeholder="截图标题" value="' + esc(slot.title) + '">' +
       '<label><input type="checkbox" data-product-template-required' + (slot.required ? " checked" : "") + '> 必传</label>' +
       uiButton("移除", 'data-remove-product-template aria-label="移除' + esc(slot.title || "截图标题") + '"', { variant: "secondary" })) + '</div>';
   }).join("");
   return '<section class="work-current-lane" data-product-template-metric="' + metric + '"><header><h3>' +
    productMetricLabels[metric] + '</h3>' +
    (readonly ? "" : uiButton("＋ 新增标题", 'data-add-product-template aria-label="' + productMetricLabels[metric] + '新增标题"', { variant: "secondary" })) +
    '</header>' + (rows || '<p class="work-muted">还没有默认截图</p>') + '</section>';
  }).join("");
  return uiCard("商品截图模板", '<div class="work-proof-template-groups">' + groups + '</div>' +
   (readonly ? "" : uiButton("保存截图模板", "data-save-product-templates")),
   "填报时按所属团队显示这些标题。标为必传的截图须在提交前上传，填报人也可以给单个商品补充截图。");
 }

 function renderCurrentDiaryFields(root) {
  var readonly = root.dataset.diaryFieldsEdit !== "1";
  var model = root._diaryFields;
  var proofEditor = renderProductProofSettings(model, model.canEditProductProofTemplates !== true);
  if (model.canViewDiaryFields === false) return proofEditor;
  var section = root._diarySection || model.sections[0]?.id;
  var tabs = uiTabs(model.sections.map(function (item) {
   return uiTab(item.id, item.name, item.id === section, 'data-current-section="' + esc(item.id) + '"');
  }).join(""));
  var addLane = !readonly && section === "goods" ? uiButton("新增子菜单", "data-add-current-lane", { variant: "secondary" }) : "";
  var lanes = model.lanes.filter(function (lane) { return lane.sectionId === section; }).map(function (lane) {
   var key = currentSettingKey(lane);
   var fields = model.fields.filter(function (field) { return field.laneId === key; });
   var name = readonly || section !== "goods"
    ? '<h3>' + esc(lane.lane) + '</h3>'
    : '<input data-current-lane-name maxlength="40" aria-label="子菜单名称" value="' + esc(lane.lane) + '" placeholder="输入子菜单名称">';
   var add = !readonly && lane.enabled ? uiButton("新增填报项", "data-add-current-field", { variant: "secondary" }) : "";
   var action = lane.enabled ? "停用" : "恢复";
   var toggle = lane.id
    ? uiButton(action + "子菜单", 'data-toggle-current-lane aria-label="' + action + esc(lane.lane) + '子菜单"', { variant: "secondary" })
    : "";
   var edit = readonly || section !== "goods" ? "" : toggle + uiButton("删除子菜单",
    'data-discard-current-lane aria-label="删除' + esc(lane.lane) + '子菜单"', { variant: "secondary" });
   return '<section class="work-current-lane" data-current-lane="' + esc(key) + '"><header><div class="work-current-lane-title">' +
    name + (section === "goods" ? '<small>' + currentSettingStatus(lane) + '</small>' : '') + '</div>' +
    '<div class="work-current-field-actions">' + add + edit + '</div></header>' +
    (!lane.enabled ? '<p class="work-muted">此子菜单含 ' + fields.length + ' 项，恢复后可继续使用。</p>' : fields.length
     ? '<div class="work-current-field work-current-field-head"><span>填报项</span><span>单位 / 形式</span><span>状态和操作</span></div>' +
      fields.map(function (field) { return currentDiaryFieldRow(field, readonly); }).join("")
     : '<p class="work-muted">还没有填报项</p>') + '</section>';
  }).join("");
  return proofEditor +
   uiCard("店铺日报填报项", '<div class="work-current-fields-toolbar">' + tabs + addLane +
   '</div><div class="work-current-lanes">' + (lanes || '<p class="work-muted">还没有子菜单</p>') + '</div>' +
   (section === "orders" ? '<p class="work-muted">订单处置还包含预警单、违约单、处置记录和信息违规。</p>' : "") +
   (readonly ? '<p class="work-muted">当前账号可查看填报项。</p>' : uiButton("保存填报内容", "data-save-current-fields")),
   (root._diaryScope ? "适用范围 " + esc(root._diaryScope) + "。" : "") +
    "按填写日报的栏目维护子菜单和填报项。停用的项目可恢复。删除在保存后生效，历史日报保留。");
 }

 function renderDiarySettings(attendanceOnly = false) {
  var data = state.diarySettings;
  if (!data) {
   return uiCard("", uiEmpty("正在读取日报设置"));
  }
  var policy = data.policy || {};
  var positions = (policy.options || [])
   .map(function (item) {
    var on = (policy.positions || []).indexOf(item) >= 0;
    return (
     '<label><input type="checkbox" data-position value="' +
     esc(item) +
     '"' +
     (on ? " checked" : "") +
     "> " +
     esc(item === "助理" ? "运营助理" : item) +
     "</label>"
    );
   })
   .join("");
  var delivery = policy.delivery || {};
  var link = policy.integration || {};
  var dingLead = link.app
   ? "已关联 " + (link.bound || 0) + " 人。排班休息、整天请假免报；半天假仍要交。未绑定或接口失败会标明原因。"
   : "密钥只放服务器环境变量，不在这里填写。";
  var operatorOptions = (data.binds || []).filter(function (row) { return row.confirmed; }).map(function (row) {
   return '<option value="' + row.personId + '"' + (Number(delivery.operatorPersonId) === Number(row.personId) ? " selected" : "") + ">" + esc(row.name) + "</option>";
  }).join("");
  var bindRows = (data.binds || []).map(function (row) {
   var options = (row.candidates || []).map(function (item) {
    return '<option value="' + esc(item.userid) + '">' + esc(item.name) + "</option>";
   }).join("");
   return "<tr><td>" + esc(row.name) + "</td><td>" + esc(row.employeeNo || "") + '</td><td><input data-ding-user data-person="' + row.personId + '" value="' + esc(row.userid || "") + '">' + (options ? '<select data-ding-fill="' + row.personId + '"><option value="">待核对</option>' + options + "</select>" : "") + "</td><td>" + esc(row.match || "") + "</td></tr>";
  }).join("");
  var catalogNodes = (data.catalog && data.catalog.nodes) || [];
  function parentSection(node) {
   var current = node;
   var guard = 0;
   while (current && current.kind !== "section" && guard < 6) {
    current = catalogNodes.find(function (item) {
     return item.id === current.parent;
    });
    guard += 1;
   }
   return current && current.kind === "section" ? current : null;
  }
  var nodes = catalogNodes
   .filter(function (node) {
    return node.kind === "metric" || node.kind === "extra" || node.kind === "note";
   })
   .map(function (node) {
    var name = node.name;
    var nameInput = '<input data-catalog-name aria-label="' +
     esc(name + "名称") + '" value="' + esc(name) + '">';
    var unit = '<input data-catalog-unit aria-label="' +
     esc(name + "单位") + '" value="' + esc(node.unit || "") + '">';
    return (
     '<tr data-catalog-row="' +
     esc(node.id) +
     '"><td>' +
     esc(parentSection(node)?.name || "") +
     '</td><td>' + nameInput + '</td><td>' + unit +
     '</td><td><input type="checkbox" data-catalog-on aria-label="' + esc("启用" + name) + '"' +
     (node.enabled !== false ? " checked" : "") +
     "></td></tr>"
    );
   })
   .join("");
  var catalogCard = uiCard("填报项目",
   '<div class="xm-ui-table-wrap"><table class="xm-ui-table"><thead><tr><th>栏目</th><th>名称</th><th>' +
   '单位</th><th>启用</th></tr></thead><tbody>' + nodes + '</tbody></table></div>' +
   uiButton("保存填报内容", "data-save-catalog"), "停用后，历史数据仍可在工作汇总中查看。");
  return (
   '<div class="work-stack">' +
   (attendanceOnly ? "" : uiCard("必须提交店铺日报的岗位", '<div class="work-checks">' + positions + "</div>" + uiButton("保存岗位设置", "data-save-positions"), "勾选岗位，并且已排进运营部、人事部或技术部、名下有店的人，当天要交店铺日报。登记休息后免报。")) +
   uiCard("钉钉考勤与人员绑定", '<p class="work-lead">' +
   dingLead +
   (link.app && !link.agent ? " 待配置工作通知 AgentId。" : "") +
   '</p><div class="work-checks"><label><input type="checkbox" data-delivery="useSchedule"' +
   (delivery.useSchedule ? " checked" : "") +
   '> 按钉钉排班识别休息日</label><label><input type="checkbox" data-delivery="useLeave"' +
   (delivery.useLeave ? " checked" : "") +
   '> 按钉钉请假记录识别已批休假</label></div><label class="work-field">排班查询人<select data-ding-operator><option value="">请选择</option>' +
   operatorOptions +
   '</select></label>' + uiButton("保存考勤设置", "data-save-delivery") +
   (link.app
    ? '<div class="xm-ui-table-wrap"><table class="xm-ui-table"><thead><tr><th>姓名</th><th>工号</th><th>钉钉 userId</th><th>核对</th></tr></thead><tbody>' +
     (bindRows || '<tr><td colspan="4">没有在职人员</td></tr>') +
     "</tbody></table></div>" + uiButton("从钉钉核对员工", "data-ding-sync", { variant: "secondary" }) + uiButton("保存员工绑定", "data-ding-save")
    : "")
   ) +
   (attendanceOnly ? "" : catalogCard) +
   "</div>"
  );
 }

 function fillerName() {
  var me = state.meta && state.meta.me;
  return me && me.name ? me.name : "";
 }

 function dutyBadge() {
  var row = myRow();
  if (!row || row.status === "自愿") {
   return "自愿填报";
  }
  if (row.status === "免报") {
   return "免报";
  }
  if (row.status === "已报") {
   return "已交";
  }
  if (row.status === "待核对") {
   return "待核对" + (row.statusNote ? "（" + row.statusNote + "）" : "");
  }
  if (row.status === "未报") {
   return "应交 · 待提交" + (row.statusNote ? "（" + row.statusNote + "）" : "");
  }
  return "自愿填报";
 }

 function rateText(part, whole) {
  var n = Number(whole) ? Math.round((Number(part) / Number(whole)) * 1000) / 10 : 0;
  return String(n).replace(/\.0$/, "") + "%";
 }

 function renderPulse() {
  var sum = (state.report && state.report.summary) || {};
  var should = sum.should || 0;
  var done = sum.done || 0;
  var miss = sum.miss || 0;
  var mine = myRow();
  var mineText = !mine ? "不用交" : mine.status === "已报" ? "已提交" : mine.status === "未报" ? "待提交" : mine.status === "免报" ? "免报" : mine.status === "待核对" ? "待核对" : "自愿填报";
  return (
   '<section class="xm-ui-stat-grid">' +
   xm().StatCard({ label: "今日应提交", value: String(should), unit: "人", icon: "users", tone: "blue" }) +
   xm().StatCard({ label: "已提交", value: String(done), unit: "人", note: "提交率 " + rateText(done, should), trend: "up", icon: "check", tone: "green" }) +
   xm().StatCard({ label: "待提交", value: String(miss), unit: "人", note: rateText(miss, should), icon: "file", tone: "orange" }) +
   xm().StatCard({ label: "我的汇报", value: mineText, note: mine ? dutyBadge() : "", icon: "award", tone: "purple" }) +
   xm().StatCard({ label: "今日提交率", value: rateText(done, should), note: "按今日应交", icon: "chart", tone: "blue" }) +
   "</section>"
  );
 }

 function renderFilterBar() {
  var date = state.date || todayIso();
  var max = (state.meta && state.meta.today) || todayIso();
  var chips = "";
  if (isAdmin()) {
   var depts = ((state.meta && state.meta.depts) || [])
    .map(function (item) {
     return uiTab(item.code, item.name, state.dept === item.code, 'data-dept-filter="' + esc(item.code) + '"');
    })
    .join("");
   chips =
    uiCard(
     "部门",
     uiTabs(uiTab("", "全部", !state.dept, 'data-dept-filter=""') + depts) +
      '<div class="work-form"><label class="work-field is-grow">找人<input data-board-q data-keep-focus="board" value="' +
      esc(state.boardQuery) +
      '" placeholder="姓名、工号、事项关键词"></label><span class="work-muted" data-board-count' +
      (state.boardQuery ? "" : " hidden") +
      ">显示 " +
      reportRows().length +
      " / " +
      ((state.report && state.report.rows) || []).length +
      "</span></div>"
    );
  }
  return (
   '<div class="work-context"><label class="work-field">工作日期<input type="date" data-work-date min="2020-01-01" max="' +
   esc(max) +
   '" value="' +
   esc(date) +
   '"></label>' +
   uiButton("今天", "data-today", { variant: "secondary" }) +
   '<span class="work-filler">填报人 <strong>' +
   esc(fillerName()) +
   "</strong></span></div>" +
   chips
  );
 }

 function renderBlank(text, offer) {
  return uiCard("", uiEmpty(text) + (offer ? uiButton("立即填写日报", "data-write") : ""));
 }

 function renderGuide() {
  return uiCard(
   "日报填写说明",
   '<div class="work-guide"><div><b>填写内容</b><small>总结当日工作、完成情况、问题与计划</small></div><div><b>提交当天</b><small>部门事项和店铺日报交上后记入汇总</small></div><div><b>汇总查看</b><small>在工作汇总中查看团队日报与统计</small></div></div>'
  );
 }

 function renderToday() {
  var date = state.date || todayIso();
  var mine = myRow();
  var canFill = Boolean(mine);
  var hasShops = Boolean(state.diary && state.diary.shops && state.diary.shops.length);
  var rows = ((state.report && state.report.rows) || []).length;
  var skip = state.report && state.report.needReport === false && !isAdmin() && !hasShops;
  var showForm = !skip && (state.compose || canFill || hasShops || (isAdmin() && rows));
  var fillBlock = "";
  var diary = "";
  if (!showForm) {
   fillBlock = renderBlank(skip ? "你所在部门不需要工作汇报。" : "这一天还没有人需要汇报。", !skip);
  } else {
   if (canFill) {
    fillBlock = uiCard(
     dateLabel(date) + (mine.deptName ? " · " + mine.deptName : ""),
     renderFillTable(mine, true) + uiButton("保存这一天", "data-save-mine"),
     "按罗成配好的模板填，一天一张表。"
    );
   } else if (!hasShops && !rows) {
    fillBlock = uiCard("", uiEmpty("今天没有需要填的事项。"));
   }
   if (isAdmin() && rows) {
    fillBlock += renderAdminTable(date);
   }
   diary = renderDiaryFill();
  }
  return '<div class="work-stack">' + renderPulse() + renderFilterBar() + fillBlock + diary + renderGuide() + "</div>";
 }

 function dot(count) {
  var n = Number(count) || 0;
  if (n < 1) return "";
  return '<i class="work-dot">' + (n > 99 ? "99" : n) + "</i>";
 }

 function paint(root) {
  ensureStyle();
  if (root.hasAttribute("data-current-diary-settings") || root.hasAttribute("data-diary-attendance-settings")) {
   var content = root.hasAttribute("data-current-diary-settings")
    ? root._diaryFields && renderCurrentDiaryFields(root)
    : state.diarySettings && renderDiarySettings(true);
   root.innerHTML = '<main class="xm-ui-scope work-page">' +
    '<p class="work-msg' + (state.error ? ' is-error' : '') + '" data-diary-settings-status role="status">' +
    esc(state.msg) + '</p>' + (content || '') + '</main>';
   return;
  }
  if (root.hasAttribute("data-work-summary")) {
   root.innerHTML = '<div class="xm-ui-scope work-page work-summary-page">' +
    (state.summary?.ok === false ? '<p class="work-msg is-error" role="alert">' + esc(state.summary.error) + '</p>' :
     renderSummary(true)) + '</div>';
   return;
  }
  if (root.hasAttribute("data-shop-diary-form")) {
   root.innerHTML = '<main class="xm-ui-scope work-page">' +
    (state.msg ? '<p class="work-msg' + (state.error ? ' is-error' : '') + '" role="status">' + esc(state.msg) + '</p>' : '') +
    renderDiaryFill(true) + '</main>';
   return;
  }
  var admin = isAdmin();
  var leader = Boolean(state.diary && state.diary.leader);
  function tabBtn(id, label, count) {
   var button = uiTab(id, label, state.tab === id, 'data-tab="' + id + '" aria-selected="' + (state.tab === id) + '"');
   var n = Number(count) || 0;
   if (n > 0) {
    button = button.replace("</button>", '<span data-work-count>' + uiBadge(String(n > 99 ? 99 : n), "danger") + "</span></button>");
   }
   return button;
  }
  var tabs = uiTabs(
   tabBtn("today", "填写日报") +
    tabBtn("summary", "工作汇总") +
    (leader ? tabBtn("duty", "提交情况") : "") +
    (admin ? tabBtn("diarySettings", "日报设置") : "") +
    tabBtn("todo", "待办事项", state.badges.todo) +
    tabBtn("taskPublish", "发布任务") +
    tabBtn("taskMine", "我的任务", state.badges.mine) +
    tabBtn("taskReview", "待检查任务", state.badges.review)
  );
  var taskTab = state.tab === "taskPublish" || state.tab === "taskMine" || state.tab === "taskReview";
  var body =
   taskTab
    ? '<div data-task-host></div>'
    : state.tab === "summary"
     ? renderSummary()
     : state.tab === "duty" && leader
      ? renderDuty()
      : state.tab === "diarySettings" && admin
       ? renderDiarySettings()
       : state.tab === "todo"
        ? renderTodos()
        : renderToday();
  var focusKey = state.keepFocus;
  var caret = state.keepCaret;
  state.keepFocus = "";
  state.keepCaret = null;
  var date = state.date || todayIso();
  var dateTools =
   state.tab === "duty"
    ? '<div class="work-tools"><label class="work-field">日期<input type="date" data-work-date min="2020-01-01" max="2099-12-31" value="' +
     esc(date) +
     '"></label>' +
     uiButton("今天", "data-today", { variant: "secondary" }) +
     '<span class="work-lead">人数按人计，店铺按店计。</span></div>'
    : "";
  var header = xm().PageContentHeader({
   title: "工作汇报",
   description: "员工日常工作汇报、任务进展与成果沉淀"
  }).replace(
   "</header>",
   '<div class="xm-ui-page-actions">' + uiButton("汇报统计", 'data-tab="summary"', { variant: "secondary" }) + uiButton("写日报", 'data-write="today"') + "</div></header>"
  );
  root.innerHTML =
   '<main class="xm-ui-scope work-page">' +
   header +
   tabs +
   '<p class="work-msg' +
   (state.error ? " is-error" : "") +
   '">' +
   esc(state.msg) +
   "</p>" +
   dateTools +
   body +
   "</main>";
  if (focusKey) {
   var focused = root.querySelector('[data-keep-focus="' + focusKey + '"]');
   if (focused) {
    focused.focus();
    if (typeof caret === "number" && focused.setSelectionRange) {
     focused.setSelectionRange(caret, caret);
    }
   }
  }
  paintNavBadge();
  if (taskTab) mountTasks(root, state.tab);
 }

 function mountTasks(root, tab) {
  var host = root.querySelector("[data-task-host]");
  if (!host) return;
  function run() {
   if (!host.isConnected || state.tab !== tab || !window.XmWorkTasks) return;
   var openId = state.openTask;
   state.openTask = "";
   window.XmWorkTasks.mount(host, tab, openId);
  }
  if (window.XmWorkTasks) {
   run();
   return;
  }
  var existing = document.querySelector("script[data-work-tasks]");
  if (existing) {
   existing.addEventListener("load", run);
   return;
  }
  var script = document.createElement("script");
  script.src = "/shared/modules/work-tasks.js";
  script.setAttribute("data-work-tasks", "");
  script.onload = run;
  script.onerror = function () {
   if (host.isConnected) host.innerHTML = uiCard("", uiEmpty("任务页面没有载入"));
  };
  document.head.appendChild(script);
 }

 function paintNavBadge() {
  var link = document.querySelector('a.xm-menu-item[href="/work"]');
  if (!link) return;
  var badge = link.querySelector("[data-work-nav-badge]");
  if (!state.todoOpen) {
   if (badge) badge.remove();
   return;
  }
  if (!badge) {
   badge = document.createElement("i");
   badge.className = "xm-work-badge";
   badge.setAttribute("data-work-nav-badge", "");
   link.appendChild(badge);
  }
  badge.textContent = "1";
 }

 function collectMine(root) {
  return [].slice.call(root.querySelectorAll("[data-item-key]")).map(function (node) {
   return { key: node.getAttribute("data-item-key"), content: node.value };
  });
 }

 async function reload(root) {
  if (!state.date) {
   state.date = todayIso();
  }
  var query = "/api/work/report?date=" + encodeURIComponent(state.date);
  if (state.dept) {
   query += "&dept=" + encodeURIComponent(state.dept);
  }
  var metaPromise = api("/api/work");
  var reportPromise = api(query);
  var diaryPromise = api("/api/work/diary?date=" + encodeURIComponent(state.date));
  var today = todayIso();
  var todayPromise = state.date !== today ? api("/api/work/report?date=" + encodeURIComponent(today)) : null;
  state.meta = await metaPromise;
  if (!state.date) {
   state.date = state.meta.today;
  }
  state.report = await reportPromise;
  state.diary = await diaryPromise;
  var todayRows = todayPromise ? (await todayPromise).rows : state.report.rows;
  var mine = mineIn(todayRows);
  var badgeData = await api("/api/work/badges").catch(function () { return null; });
  if (badgeData) {
   state.badges = {
    todo: Number(badgeData.todo) || 0,
    mine: Number(badgeData.mine) || 0,
    review: Number(badgeData.review) || 0
   };
   state.todoOpen = state.badges.todo > 0;
  } else {
   state.todoOpen = Boolean(mine && mine.status === "未报");
   state.badges.todo = state.todoOpen ? 1 : 0;
  }
  state.diaryDraftDate = "";
  if (state.tab === "summary") {
   var summaryDay = state.meta.today || state.date || todayIso();
   if (!state.summaryTo) {
    state.summaryTo = summaryDay;
   }
   if (!state.summaryFrom) {
    state.summaryFrom = shiftIso(state.summaryTo, -6);
   }
   state.summaryDialog = null;
   state.summary = await api(
    "/api/work/diary/summary?from=" +
     encodeURIComponent(state.summaryFrom) +
     "&to=" +
     encodeURIComponent(state.summaryTo)
   );
  }
  if (state.tab === "duty" && state.diary.leader) {
   state.duty = await api("/api/work/diary/duty?date=" + encodeURIComponent(state.date));
  }
  if (state.tab === "diarySettings" && isAdmin()) {
   state.diarySettings = await api("/api/work/diary/settings");
  }
  paint(root);
 }

 function readDiarySheet(root) {
  syncDiaryDraft();
  var draft = state.diaryDraft[state.diaryShop];
  if (!draft) {
   return;
  }
  draft.items = draft.items || {};
  [].slice.call(root.querySelectorAll("[data-metric]")).forEach(function (row) {
   var id = row.getAttribute("data-metric");
   var countNode = row.querySelector("[data-diary-count]");
   var checkNode = row.querySelector("[data-diary-check]");
   var detailNode = row.querySelector("[data-diary-detail]");
   var spuNode = row.querySelector("[data-diary-spu]");
   var standardDetails = row.querySelector("[data-metric-photo-paste]");
   var listingDetails = row.querySelector("[data-listed-details]");
   var previous = draft.items[id] || {};
   var count = countNode ? Number(countNode.value) || 0 : previous.count || 0;
   if (checkNode && checkNode.checked !== (count > 0)) count = checkNode.checked ? 1 : 0;
   var item = {
    count: count,
    detail: detailNode ? detailNode.value : previous.detail || "",
    spus: spuNode ? spuNode.value : previous.spus || "",
    actions: listingDetails || standardDetails
     ? previous.actions || []
     : [].slice.call(row.querySelectorAll("[data-diary-choice]:checked")).map(function (box) { return box.value; }),
    images: previous.images || []
   };
   if (previous.sku !== undefined) item.sku = previous.sku;
   if (previous.products) item.products = previous.products;
   if (listingDetails) {
    listingDetails.querySelectorAll("[data-listed-sku]").forEach(function (input) {
     var position = Number(input.closest("[data-listed-position]").dataset.listedPosition);
     diaryProduct(item, position).sku = input.value;
    });
    listingDetails.querySelectorAll("[data-product-proof-title]").forEach(function (input) {
     var position = Number(input.closest("[data-listed-position]").dataset.listedPosition);
     var proofId = input.closest("[data-listed-slot]").dataset.listedSlot;
     var proof = diaryProduct(item, position).extraProofs?.find(function (entry) { return entry.id === proofId; });
     if (proof) proof.title = input.value;
    });
    item.products = (item.products || []).filter(function (record) {
     return record.sku.trim() || record.extraProofs?.length || Object.keys(productImageLabels[id]).some(function (kind) { return record[kind]; });
    });
   }
   draft.items[id] = item;
  });
  var notes = root.querySelector("[data-diary-notes]");
  if (notes) {
   draft.notes = notes.value;
  }
  var extras = [].slice.call(root.querySelectorAll("[data-diary-extra]"));
  if (extras.length) {
   draft.extra = extras
    .filter(function (box) {
     return box.checked;
    })
    .map(function (box) {
     return box.value;
    });
  }
 }

 function readSummaryForm(root) {
  var from = root.querySelector("[data-summary-from]");
  var to = root.querySelector("[data-summary-to]");
  var person = root.querySelector("[data-summary-person]");
  var shop = root.querySelector("[data-summary-shop]");
  var spu = root.querySelector("[data-summary-spu]");
  if (from && from.value) {
   state.summaryFrom = from.value;
  }
  if (to && to.value) {
   state.summaryTo = to.value;
  }
  if (person) {
   state.summaryPerson = person.value;
  }
  if (shop) {
   state.summaryShop = shop.value;
  }
  if (spu) {
   state.summarySpu = spu.value;
  }
 }

 // Nginx limits the whole multipart request to 1 MiB. Leave room for the form fields.
 var diaryImageMaxBytes = 1000 * 1024;

 async function prepareDiaryImage(file) {
  if (file.size <= diaryImageMaxBytes) return file;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
   throw new Error("截图只接收 PNG、JPEG、WebP");
  }

  var bitmap = await createImageBitmap(file).catch(function () {
   throw new Error("无法读取这张截图，请重新截图后粘贴");
  });
  try {
   var canvas = document.createElement("canvas");
   var context = canvas.getContext("2d");
   var scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
   while (context) {
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    var image = await new Promise(function (resolve) { canvas.toBlob(resolve, "image/webp", 0.92); });
    if (image?.size && image.size <= diaryImageMaxBytes) {
     var extension = image.type === "image/webp" ? ".webp" : ".png";
     var name = (file.name || "截图").replace(/\.[^.]+$/, "") + extension;
     return new File([image], name, { type: image.type });
    }
    if (canvas.width === 1 && canvas.height === 1) break;
    scale *= 0.8;
   }
   throw new Error("截图过大，无法压缩上传，请缩小截图范围后重试");
  } finally {
   bitmap.close();
  }
 }

 function bind(root, viewDaily) {
  var pasteUploads = new Set();
  var galleryPastes = new Set();
  var imageUploads = new AbortController();
  root.closest('dialog')?.addEventListener('close', function () { imageUploads.abort(); }, { once: true });

  root.addEventListener("keydown", function (event) {
   var dialog = root.querySelector(".work-review-dialog");
   if (!dialog || dialog.querySelector(".wt-image-viewer[open]")) return;
   if (event.key === "Escape") {
    event.preventDefault();
    closeMetricReview(root);
   } else if (event.key === "Tab") {
    var controls = Array.from(dialog.querySelectorAll("button:enabled, input:enabled, select:enabled, textarea:enabled, summary")).filter(function (control) {
     return control.getClientRects().length > 0;
    });
    var first = controls[0];
    var last = controls[controls.length - 1];
    if (event.shiftKey ? event.target === first : event.target === last) {
     event.preventDefault();
     (event.shiftKey ? last : first).focus();
    }
   }
  });

  root.addEventListener("dblclick", function (event) {
   var image = event.target.closest(".work-review-image img");
   if (image) openReviewImage(image.closest(".work-review-preview"));
  });

  async function saveDiaryImage(picked, fieldKey, pasteTarget) {
   var imageKind = pasteTarget?.dataset.listingPaste;
   var orderPaste = pasteTarget?.hasAttribute("data-order-paste");
   var metricPhotoPaste = pasteTarget?.hasAttribute("data-metric-photo-paste");
   var galleryPaste = orderPaste || metricPhotoPaste;
   var metricId = pasteTarget?.closest("[data-metric]").dataset.metric;
   var position = imageKind ? Number(pasteTarget.closest("[data-listed-position]").dataset.listedPosition) : 0;
   var shopId = state.diaryShop;
   var shopDrafts = state.diaryDraft;
   var uploadKey = shopId + "/" + fieldKey;
   if (pasteTarget && pasteUploads.has(uploadKey)) return;
   readDiarySheet(root);

   function visiblePasteContainer() {
    if (state.diaryShop !== shopId) return null;
    if (galleryPaste) return root.querySelector('[data-metric="' + metricId + '"]');
    return root.querySelector('[data-listed-details="' + metricId + '"] [data-listed-position="' + position +
     '"] [data-listed-slot="' + imageKind + '"]');
   }

   function setPasteStatus(message) {
    var node = visiblePasteContainer()?.querySelector(galleryPaste ? "[data-diary-photo-status]" : "[data-listed-paste-status]");
    if (node) node.textContent = message;
   }

   if (orderPaste && (shopDrafts[shopId]?.items?.[metricId]?.images || []).length >= 3) {
    setPasteStatus("每条订单说明最多粘贴 3 张截图");
    return;
   }
   var localPreview, localUrl;
   if (pasteTarget) {
    pasteUploads.add(uploadKey);
    setPasteStatus("已收到截图，正在上传…");
    var previews = galleryPaste && visiblePasteContainer()?.querySelector('[data-diary-photo-previews]');
    if (previews) {
     localUrl = URL.createObjectURL(picked);
     localPreview = document.createElement('span');
     localPreview.className = 'work-photo-thumb';
     localPreview.setAttribute('aria-busy', 'true');
     var thumbnail = document.createElement('img');
     thumbnail.alt = '待上传截图';
     thumbnail.decoding = 'async';
     thumbnail.src = localUrl;
     localPreview.appendChild(thumbnail);
     previews.appendChild(localPreview);
    }
   }
   root.dataset.diaryUploads = String(Number(root.dataset.diaryUploads || 0) + 1);
   try {
    var form = new FormData();
    form.append("date", state.date);
    form.append("shopId", shopId);
    form.append("fieldKey", fieldKey);
    if (root.hasAttribute("data-shop-diary-form")) form.append("format", "combined");
    var image = await prepareDiaryImage(picked);
    form.append("file", image, image.name || "截图." + image.type.split("/")[1]);
    var response = await fetch("/api/work/diary/image", { method: "POST", credentials: "same-origin", body: form,
     signal: AbortSignal.any([imageUploads.signal, AbortSignal.timeout(30000)]) });
    if (response.status === 413) throw new Error("截图超过上传大小限制，请缩小截图范围后重试");
    if (response.status === 401) throw new Error("登录已失效，请重新登录后粘贴截图");
    var saved = await response.json().catch(function () { return null; });
    if (!response.ok || saved?.ok === false || !saved?.image?.id) {
     throw new Error(saved?.error || "截图上传失败，请重试");
    }
    if (!root.isConnected || state.diaryDraft !== shopDrafts) return;
    if (state.diaryShop === shopId) readDiarySheet(root);
    var draft = shopDrafts[shopId];
    if (!draft) return;
    if (imageKind) {
     var product = diaryProduct(draft.items[metricId], position);
     if (Object.hasOwn(productImageLabels[metricId], imageKind)) {
      product[imageKind] = saved.image;
     } else {
      var extraProof = product.extraProofs?.find(function (proof) { return proof.id === imageKind; });
      if (!extraProof) {
       if (imageKind.startsWith("a-")) return;
       extraProof = { id: imageKind };
       (product.extraProofs ||= []).push(extraProof);
      }
      extraProof.image = saved.image;
     }
     var slot = visiblePasteContainer();
     if (slot) {
      var keepFocus = slot.contains(document.activeElement);
      var current = productProofSlots(metricId, product).find(function (proof) { return proof.id === imageKind; });
      slot.innerHTML = productImageField(current, position);
      if (keepFocus) slot.querySelector("[data-listing-replace]").focus({ preventScroll: true });
     }
    } else if (galleryPaste) {
     var galleryItem = draft.items[metricId];
     galleryItem.images = (galleryItem.images || []).concat([saved.image]);
     var previews = visiblePasteContainer()?.querySelector("[data-diary-photo-previews]");
     if (previews) previews.insertAdjacentHTML("beforeend", diaryPhotoPreview(saved.image));
     setPasteStatus("截图已添加");
    } else {
     draft.items[fieldKey] = draft.items[fieldKey] || { count: 0, detail: "", spus: "", actions: [], images: [] };
     draft.items[fieldKey].images = (draft.items[fieldKey].images || []).concat([saved.image]);
     setMsg("截图已上传");
     if (state.diaryShop === shopId) paint(root);
    }
   } catch (error) {
    if (imageUploads.signal.aborted || !root.isConnected || state.diaryDraft !== shopDrafts) return false;
    if (pasteTarget) {
     setPasteStatus(error.name === 'TimeoutError' ? '截图上传超时，请重新粘贴。' : error.message);
    } else {
     readDiarySheet(root);
     oops(root)(error);
    }
    return false;
   } finally {
    if (localPreview) localPreview.remove();
    if (localUrl) URL.revokeObjectURL(localUrl);
    if (pasteTarget) pasteUploads.delete(uploadKey);
    root.dataset.diaryUploads = String(Number(root.dataset.diaryUploads) - 1);
   }
   return true;
  }

  root.addEventListener("paste", async function (event) {
   var target = event.target.closest("[data-listing-paste], [data-order-paste], [data-metric-photo-paste]");
   if (!target) return;
   var orderPaste = target.hasAttribute("data-order-paste");
   var metricPhotoPaste = target.hasAttribute("data-metric-photo-paste");
   var clipboard = event.clipboardData;
   var images = Array.from(clipboard?.items || []).filter(function (candidate) {
    return candidate.kind === "file" && candidate.type.startsWith("image/");
   }).map(function (item) { return item.getAsFile(); }).filter(Boolean);
   if (!images.length) {
    images = Array.from(clipboard?.files || []).filter(function (file) { return file.type.startsWith("image/"); });
   }
   var image = images[0];
   if ((orderPaste || metricPhotoPaste) && !image) return;
   event.preventDefault();
   if (!image) {
    var status = target.closest("[data-listed-slot]").querySelector("[data-listed-paste-status]");
    status.textContent = "请先复制图片，再粘贴到这里";
    return;
   }
   if (orderPaste) {
    saveDiaryImage(image, "订单:" + target.closest("[data-metric]").dataset.metric, target);
    return;
   }
   if (metricPhotoPaste) {
    var fieldKey = "通版:" + target.closest("[data-metric]").dataset.metric;
    var key = state.diaryShop + '/' + fieldKey;
    if (galleryPastes.has(key)) return;
    galleryPastes.add(key);
    try {
     for (var picture of images) {
      if (!target.isConnected || state.diaryShop + '/' + fieldKey !== key) break;
      if (!await saveDiaryImage(picture, fieldKey, target)) break;
     }
    } finally { galleryPastes.delete(key); }
    return;
   }
   var position = target.closest("[data-listed-position]").dataset.listedPosition;
   var metricId = target.closest("[data-listed-details]").dataset.listedDetails;
   saveDiaryImage(image, metricId + ":" + position + ":" + target.dataset.listingPaste, target);
  });

  root.addEventListener("beforeinput", function (event) {
   if (event.target.matches("[data-listing-paste]")) event.preventDefault();
  });

  root.addEventListener("focusout", function (event) {
   if (!event.target.matches(".work-listed-paste.is-replacing")) return;
   event.target.hidden = true;
   event.target.parentElement.querySelector("[data-listing-replace]").hidden = false;
  });

  root.addEventListener("click", function (event) {
   var pasteSku = event.target.closest("[data-paste-sku]");
   if (pasteSku) {
    var skuField = pasteSku.closest(".work-listed-sku");
    var input = skuField.querySelector("[data-listed-sku]");
    var status = skuField.querySelector("[data-sku-paste-status]");
    input.focus({ preventScroll: true });
    status.textContent = "";
    var value = input.value;
    var start = input.selectionStart;
    var end = input.selectionEnd;
    Promise.resolve().then(function () {
     return navigator.clipboard.readText();
    }).then(function (text) {
     if (!input.isConnected || document.activeElement !== input || input.value !== value ||
         input.selectionStart !== start || input.selectionEnd !== end) return;
     var sku = text.trim().replace(/[\r\n]/g, "");
     if (!sku) {
      status.textContent = "剪贴板里没有 SKU 文本";
      return;
     }
     var available = input.maxLength - value.length + end - start;
     if (available > 0) input.setRangeText(sku.slice(0, available), start, end, "end");
     input.dispatchEvent(new Event("input", { bubbles: true }));
     status.textContent = sku.length > available ? "SKU 最多可输入 64 个字符" : "";
    }).catch(function () {
     if (input.isConnected && document.activeElement === input) {
      status.textContent = "请在输入框按 Ctrl / ⌘ + V，或长按输入框粘贴";
     }
    });
    return;
   }
   var write = event.target.closest("[data-write]");
   if (write) {
    state.compose = true;
    state.tab = "today";
    if (write.getAttribute("data-write") === "today") {
     state.date = (state.meta && state.meta.today) || todayIso();
    }
    setMsg("");
    reload(root).catch(oops(root));
    return;
   }
   var todoGo = event.target.closest("[data-todo-go]");
   if (todoGo) {
    state.tab = "today";
    state.date = (state.meta && state.meta.today) || todayIso();
    setMsg("");
    reload(root).catch(oops(root));
    return;
   }
   var tab = event.target.closest("[data-tab]");
   if (tab) {
    state.tab = tab.getAttribute("data-tab") || "today";
    setMsg("");
    reload(root).catch(oops(root));
    return;
   }
   var summaryPeriod = event.target.closest("[data-summary-period]");
   if (summaryPeriod) {
    readSummaryForm(root);
    var summaryToday = (state.meta && state.meta.today) || todayIso();
    var period = summaryPeriod.getAttribute("data-summary-period");
    state.summaryTo = period === "昨天" ? shiftIso(summaryToday, -1) : summaryToday;
    state.summaryFrom = period === "今天" ? summaryToday : period === "昨天" ? state.summaryTo : period === "本月" ? summaryToday.slice(0, 7) + "-01" : shiftIso(summaryToday, -6);
    reload(root).catch(oops(root));
    return;
   }
   var summaryQuery = event.target.closest("[data-summary-query]");
   if (summaryQuery) {
    readSummaryForm(root);
    reload(root).catch(oops(root));
    return;
   }
   var summarySubmitters = event.target.closest("[data-summary-submitters]");
   if (summarySubmitters) {
    openSummarySubmitters(root, summarySubmitters, viewDaily);
    return;
   }
   var summaryMetric = event.target.closest("[data-summary-metric]");
   if (summaryMetric) {
    state.summaryDialog = metricReviewDialog(summaryMetric);
    paint(root);
    root.querySelector(".work-review-dialog [data-summary-close]")?.focus({ preventScroll: true });
    return;
   }
   var reviewRow = event.target.closest("[data-review-row]");
   if (reviewRow) {
    openReviewRecord(root, Number(reviewRow.dataset.reviewRow));
    return;
   }
   var reviewStep = event.target.closest("[data-review-step]");
   if (reviewStep) {
    openReviewRecord(root, Number(reviewStep.dataset.reviewStep),
     reviewStep.hasAttribute("data-review-next") ? "[data-review-next]" : "[data-review-prev]");
    return;
   }
   var reviewImage = event.target.closest("[data-review-image]");
   if (reviewImage) {
    var pane = reviewImage.closest(".work-review-preview");
    var imageIndex = Number(reviewImage.dataset.reviewImage);
    pane.querySelector('.work-review-images [data-review-image="' + imageIndex + '"]').focus({ preventScroll: true });
    showReviewImage(pane, imageIndex);
    return;
   }
   var reviewZoom = event.target.closest("[data-review-zoom]");
   if (reviewZoom) {
    openReviewImage(reviewZoom.closest(".work-review-preview"));
    return;
   }
   var reviewHide = event.target.closest("[data-review-hide]");
   if (reviewHide) {
    var pane = reviewHide.closest(".work-review-preview");
    pane.querySelector(".work-review-image")?.request?.abort();
    pane.hidden = true;
    pane.closest(".work-review-layout").classList.remove("has-preview");
    var active = root.querySelector('[data-review-row="' + pane.dataset.row + '"]');
    active.setAttribute("aria-expanded", "false");
    active.closest("tr").classList.remove("is-current");
    active.focus({ preventScroll: true });
    return;
   }
   var summaryReport = event.target.closest("[data-summary-report]");
   if (summaryReport) {
    state.summaryDialog = { type: "report", index: Number(summaryReport.getAttribute("data-summary-report")) };
    paint(root);
    return;
   }
   if ((event.target.classList && event.target.classList.contains("work-modal")) || event.target.closest("[data-summary-close]")) {
    if (state.summaryDialog?.type === "metric") {
     closeMetricReview(root);
    } else {
     state.summaryDialog = null;
     paint(root);
    }
    return;
   }
   var today = event.target.closest("[data-today]");
   if (today) {
    state.date = todayIso();
    reload(root).catch(oops(root));
    return;
   }
   var diaryShop = event.target.closest("[data-diary-shop]");
   if (diaryShop) {
    readDiarySheet(root);
    state.diaryShop = diaryShop.getAttribute("data-diary-shop") || "";
    paint(root);
    return;
   }
   var diaryGroup = event.target.closest("[data-diary-group]");
   if (diaryGroup) {
    readDiarySheet(root);
    state.diaryGroup = diaryGroup.getAttribute("data-diary-group") || "goods";
    paint(root);
    root.querySelector('[data-diary-group][aria-pressed="true"]')?.focus({ preventScroll: true });
    return;
   }
   var orderRecord = event.target.closest("[data-order-record]");
   if (orderRecord) {
    readDiarySheet(root);
    state.orderRecordType = orderRecord.dataset.orderRecord;
    paint(root);
    root.querySelector('[data-order-record][aria-pressed="true"]')?.focus({ preventScroll: true });
    return;
   }
   var removeDiaryPhoto = event.target.closest("[data-remove-diary-photo]");
   if (removeDiaryPhoto) {
    readDiarySheet(root);
    var photoRow = removeDiaryPhoto.closest("[data-metric]");
    var photoItem = activeDraft().items[photoRow.dataset.metric];
    photoItem.images = photoItem.images.filter(function (image) {
     return image.id !== removeDiaryPhoto.dataset.removeDiaryPhoto;
    });
    removeDiaryPhoto.closest(".work-photo-thumb").remove();
    photoRow.querySelector("[data-diary-photo-status]").textContent = "";
    photoRow.querySelector("[data-order-paste], [data-metric-photo-paste]").focus({ preventScroll: true });
    return;
   }
   var more = event.target.closest("[data-diary-more]");
   if (more) {
    var row = more.closest("[data-metric]");
    var box = row ? row.querySelector(".work-diary-more") : null;
    if (box) {
     box.hidden = !box.hidden;
     more.setAttribute("aria-expanded", box.hidden ? "false" : "true");
     var byProduct = box.querySelector("[data-listed-details]");
     if (byProduct) productDetailsView(byProduct.dataset.listedDetails).open = !box.hidden;
     more.querySelector(".work-detail-label").textContent = box.hidden ? "展开明细" : "收起明细";
    }
    return;
   }
   var listingPage = event.target.closest("[data-listing-page]");
   if (listingPage) {
    readDiarySheet(root);
    var listingDetails = listingPage.closest("[data-listed-details]");
    var metricId = listingDetails.dataset.listedDetails;
    productDetailsView(metricId).page += Number(listingPage.dataset.listingPage);
    listingDetails.innerHTML = renderProductDetails(metricId, activeDraft().items[metricId]);
    var direction = listingPage.dataset.listingPage;
    (listingDetails.querySelector('[data-listing-page="' + direction + '"]:not(:disabled)') ||
     listingDetails.querySelector('[data-listing-page]:not(:disabled)'))?.focus();
    return;
   }
   var addProductProof = event.target.closest("[data-add-product-proof]");
   if (addProductProof) {
    readDiarySheet(root);
    var card = addProductProof.closest("[data-listed-position]");
    var metric = card.closest("[data-listed-details]").dataset.listedDetails;
    var placement = Number(card.dataset.listedPosition);
    var product = diaryProduct(activeDraft().items[metric], placement);
    var proof = { id: "a-" + crypto.randomUUID(), title: "" };
    (product.extraProofs ||= []).push(proof);
    var fields = card.querySelector(".work-listed-fields");
    fields.insertAdjacentHTML("beforeend", '<div data-listed-slot="' + proof.id + '">' + productImageField(proof, placement) + '</div>');
    fields.lastElementChild.querySelector("[data-product-proof-title]").focus();
    return;
   }
   var replaceListingImage = event.target.closest("[data-listing-replace]");
   if (replaceListingImage) {
    var pasteField = replaceListingImage.parentElement.querySelector("[data-listing-paste]");
    pasteField.hidden = false;
    pasteField.focus({ preventScroll: true });
    replaceListingImage.hidden = true;
    return;
   }
   var removeListingImage = event.target.closest("[data-remove-listing-image]");
   if (removeListingImage) {
    readDiarySheet(root);
    var kind = removeListingImage.dataset.removeListingImage;
    var position = Number(removeListingImage.closest("[data-listed-position]").dataset.listedPosition);
    var metricId = removeListingImage.closest("[data-listed-details]").dataset.listedDetails;
    var product = diaryProduct(activeDraft().items[metricId], position);
    if (Object.hasOwn(productImageLabels[metricId], kind)) delete product[kind];
    else product.extraProofs = (product.extraProofs || []).filter(function (proof) { return proof.id !== kind; });
    var listingSlot = removeListingImage.closest("[data-listed-slot]");
    var proof = productProofSlots(metricId, product).find(function (entry) { return entry.id === kind; });
    if (proof) {
     listingSlot.innerHTML = productImageField(proof, position);
     listingSlot.querySelector("[data-listing-paste]").focus({ preventScroll: true });
    } else {
     removeListingImage.closest("[data-listed-position]").querySelector("[data-add-product-proof]").focus({ preventScroll: true });
     listingSlot.remove();
    }
    return;
   }
   var removeShop = event.target.closest("[data-remove-shop]");
   if (removeShop) {
    readDiarySheet(root);
    var removeId = removeShop.getAttribute("data-remove-shop");
    state.diaryOpen = state.diaryOpen.filter(function (id) { return id !== removeId; });
    delete state.diaryDraft[removeId];
    state.diaryShop = state.diaryOpen[0] || "";
    state.productDetails = {};
    paint(root);
    return;
   }
   var saveDiaryBtn = event.target.closest("[data-diary-save]");
   if (saveDiaryBtn) {
    readDiarySheet(root);
    var reports = state.diaryOpen.map(function (id) {
     var row = state.diaryDraft[id] || { shopId: id, revision: 0, items: {}, extra: [], notes: "", proofs: {} };
     return {
      shopId: id,
      revision: row.revision || 0,
      items: row.items || {},
      extra: row.extra || [],
      notes: row.notes || "",
      proofs: row.proofs || {}
     };
    });
    api("/api/work/diary", {
     method: "PUT",
     body: { date: state.date, status: saveDiaryBtn.getAttribute("data-diary-save"), reports: reports }
    })
     .then(function () {
      setMsg(saveDiaryBtn.getAttribute("data-diary-save") === "草稿" ? "草稿已保存" : "日报已提交");
      return reload(root);
     })
     .catch(oops(root));
    return;
   }
   var preview = event.target.closest("[data-preview-image]");
   if (preview) {
    api("/api/work/diary/image?id=" + encodeURIComponent(preview.getAttribute("data-preview-image")))
     .then(function (image) {
      var img = document.createElement("img");
      img.alt = image.name || "截图";
      img.src = "data:" + image.mime + ";base64," + image.data;
      if (!preview.isConnected) return;
      if (root.hasAttribute("data-work-summary")) {
       img.className = "work-summary-preview";
       preview.replaceWith(img);
      } else {
       preview.parentNode.appendChild(img);
      }
     })
     .catch(function (error) {
      if (!root.hasAttribute("data-work-summary")) return oops(root)(error);
      if (!preview.isConnected) return;
      preview.insertAdjacentText("afterend", " " + error.message);
     });
    return;
   }
   var restBtn = event.target.closest("[data-rest]");
   if (restBtn) {
    api("/api/work/diary/rest", {
     method: "PUT",
     body: {
      date: state.date,
      personId: Number(restBtn.getAttribute("data-rest")),
      rest: restBtn.getAttribute("data-rest-on") === "1"
     }
    })
     .then(function (data) {
      state.duty = data;
      setMsg(restBtn.getAttribute("data-rest-on") === "1" ? "已登记休息" : "已取消休息");
      paint(root);
     })
     .catch(oops(root));
    return;
   }
   var savePositions = event.target.closest("[data-save-positions]");
   if (savePositions) {
    api("/api/work/diary/settings", {
     method: "PUT",
     body: {
      revision: state.diarySettings.policy.revision,
      positions: [].slice.call(root.querySelectorAll("[data-position]:checked")).map(function (box) { return box.value; })
     }
    })
     .then(function (data) {
      state.diarySettings = data;
      setMsg("日报岗位设置已保存");
      paint(root);
     })
     .catch(oops(root));
    return;
   }
   var saveDelivery = event.target.closest("[data-save-delivery]");
   if (saveDelivery) {
    var delivery = Object.assign({}, state.diarySettings.policy.delivery);
    [].slice.call(root.querySelectorAll("[data-delivery]")).forEach(function (box) {
     delivery[box.getAttribute("data-delivery")] = box.checked;
    });
    delivery.operatorPersonId = Number((root.querySelector("[data-ding-operator]") || {}).value) || 0;
    api("/api/work/diary/settings", {
     method: "PUT",
     body: { delivery: delivery }
    })
     .then(function (data) {
      state.diarySettings = data;
      var ready = data.policy && data.policy.integration && data.policy.integration.app;
      setMsg(ready ? "考勤设置已保存" : "已保存。企业应用未配置，暂不查询钉钉。");
      paint(root);
     })
     .catch(oops(root));
    return;
   }
   var dingSync = event.target.closest("[data-ding-sync]");
   if (dingSync) {
    api("/api/work/diary/ding/sync", { method: "POST", body: {} })
     .then(function (data) {
      state.diarySettings = data;
      setMsg("工号已自动绑定，重名请人工确认");
      paint(root);
     })
     .catch(oops(root));
    return;
   }
   var dingSave = event.target.closest("[data-ding-save]");
   if (dingSave) {
    api("/api/work/diary/ding", {
     method: "PUT",
     body: {
      binds: [].slice.call(root.querySelectorAll("[data-ding-user]")).map(function (input) {
       return { personId: Number(input.getAttribute("data-person")), userid: input.value || "" };
      })
     }
    })
     .then(function (data) {
      state.diarySettings = data;
      setMsg("员工绑定已保存");
      paint(root);
     })
     .catch(oops(root));
    return;
   }
   var saveCatalog = event.target.closest("[data-save-catalog]");
   if (saveCatalog) {
    var catalog = JSON.parse(JSON.stringify(state.diarySettings.catalog));
    var nodesById = new Map(catalog.nodes.map(function (node) { return [node.id, node]; }));
    [].slice.call(root.querySelectorAll("[data-catalog-row]")).forEach(function (row) {
     var node = nodesById.get(row.dataset.catalogRow);
     if (!node) return;
     var name = row.querySelector("[data-catalog-name]");
     var unit = row.querySelector("[data-catalog-unit]");
     if (name) node.name = name.value;
     if (unit) node.unit = unit.value;
     node.enabled = row.querySelector("[data-catalog-on]").checked;
    });
    api("/api/work/diary/settings", { method: "PUT", body: { catalog: catalog } })
     .then(function (data) {
      state.diarySettings = data;
      setMsg("填报内容已保存");
      paint(root);
     })
     .catch(oops(root));
    return;
   }
   var deptFilter = event.target.closest("[data-dept-filter]");
   if (deptFilter) {
    state.dept = deptFilter.getAttribute("data-dept-filter") || "";
    reload(root).catch(oops(root));
    return;
   }
   var saveMine = event.target.closest("[data-save-mine]");
   if (saveMine) {
    if (state.saving) {
     return;
    }
    state.saving = true;
    api("/api/work/report", { method: "PUT", body: { date: state.date, items: collectMine(root) } })
     .then(function (data) {
      state.report = data;
      setMsg(state.date === todayIso() ? "今日汇报已保存" : "这一天的汇报已保存");
     })
     .catch(function (err) {
      setMsg(err.message, true);
     })
     .finally(function () {
      state.saving = false;
      paint(root);
     });
    return;
   }
  });
  root.addEventListener("change", function (event) {
   var date = event.target.closest("[data-work-date]");
   if (date) {
    state.date = date.value || todayIso();
    reload(root).catch(oops(root));
    return;
   }
  });
  root.addEventListener("change", function (event) {
   var switchShop = event.target.closest("[data-switch-shop]");
   if (switchShop && switchShop.value) {
    readDiarySheet(root);
    state.diaryShop = String(switchShop.value);
    state.productDetails = {};
    paint(root);
    return;
   }
   var addShop = event.target.closest("[data-add-shop]");
   if (addShop && addShop.value) {
    readDiarySheet(root);
    var id = String(addShop.value);
    if (state.diaryOpen.indexOf(id) < 0) {
     state.diaryOpen.push(id);
     state.diaryDraft[id] = state.diaryDraft[id] || {
      shopId: id,
      revision: 0,
      status: "未填报",
      items: {},
      extra: [],
      notes: "",
      proofs: {}
     };
    }
    state.diaryShop = id;
    state.productDetails = {};
    paint(root);
    return;
   }
   var file = event.target.closest("[data-diary-file]");
   if (file && file.files && file.files[0]) {
    var metric = file.closest("[data-metric]");
    saveDiaryImage(file.files[0], metric ? metric.getAttribute("data-metric") : "备注");
   }
  });
  root.addEventListener("change", function (event) {
   var pick = event.target.closest("[data-ding-fill]");
   if (!pick) {
    return;
   }
   var input = root.querySelector('[data-ding-user][data-person="' + pick.getAttribute("data-ding-fill") + '"]');
   if (input && pick.value) {
    input.value = pick.value;
   }
  });
  root.addEventListener("input", function (event) {
   if (event.target.matches("[data-listed-sku]")) {
    event.target.closest(".work-listed-sku").querySelector("[data-sku-paste-status]").textContent = "";
    return;
   }
   var listingCount = event.target.closest('[data-metric] [data-diary-count]');
   var listingDetails = listingCount?.closest("[data-metric]").querySelector("[data-listed-details]");
   if (listingDetails) {
    readDiarySheet(root);
    var metricId = listingDetails.dataset.listedDetails;
    listingDetails.innerHTML = renderProductDetails(metricId, activeDraft().items[metricId]);
    return;
   }
   var boardQuery = event.target.closest("[data-board-q]");
   if (boardQuery) {
    state.boardQuery = boardQuery.value || "";
    state.keepFocus = "board";
    state.keepCaret = boardQuery.selectionStart;
    paint(root);
   }
  });
 }

 function readDeepLink() {
  var params;
  try {
   params = new URLSearchParams(window.location.search);
  } catch (err) {
   return;
  }
  var tab = params.get("tab") || "";
  if (tab === "todo" || tab === "taskPublish" || tab === "taskMine" || tab === "taskReview" || tab === "today") {
   state.tab = tab;
  }
  state.openTask = params.get("task") || "";
 }

 function refreshBadges(root) {
  return api("/api/work/badges").then(function (data) {
   state.badges = {
    todo: Number(data.todo) || 0,
    mine: Number(data.mine) || 0,
    review: Number(data.review) || 0
   };
   state.todoOpen = state.badges.todo > 0;
   var map = { todo: state.badges.todo, taskMine: state.badges.mine, taskReview: state.badges.review };
   Object.keys(map).forEach(function (id) {
    var btn = root.querySelector('.xm-ui-tab[data-tab="' + id + '"]');
    if (!btn) return;
    var mark = btn.querySelector("[data-work-count]");
    if (!map[id]) {
     if (mark) mark.remove();
     return;
    }
    if (!mark) {
     mark = document.createElement("span");
     mark.setAttribute("data-work-count", "");
     btn.appendChild(mark);
    }
    mark.innerHTML = uiBadge(String(map[id] > 99 ? 99 : map[id]), "danger");
   });
   paintNavBadge();
  }).catch(function () {});
 }

 window.XmModules = window.XmModules || {};
 function loadShopDiaryUi() {
  if (!document.querySelector('link[href^="/shared/xm-ui.css"]')) {
   var css = document.createElement("link");
   css.rel = "stylesheet";
   css.href = "/shared/xm-ui.css";
   document.head.appendChild(css);
  }
  return loadWorkScript('/shared/xm-ui.js?v=work-open-recovery', function () {
   return Boolean(window.XmUI);
  }).catch(function () {
   throw new Error('店铺日报组件加载失败，请重试');
  });
 }

 function bindCurrentDiarySettings(root) {
  function selectedItem(target, selector, entries) {
   var key = target.closest(selector)?.getAttribute(selector.slice(1, -1));
   return entries.find(function (entry) { return currentSettingKey(entry) === key; });
  }

  root.addEventListener("input", function (event) {
   var target = event.target;
   var model = root._diaryFields;
   if (target.matches("[data-product-template-title], [data-product-template-required]")) {
    var metric = target.closest("[data-product-template-metric]").dataset.productTemplateMetric;
    var slot = target.closest("[data-product-template-slot]").dataset.productTemplateSlot;
    var proof = model.productProofTemplates[metric].find(function (entry) { return entry.id === slot; });
    if (target.hasAttribute("data-product-template-title")) proof.title = target.value;
    else proof.required = target.checked;
   } else if (target.matches("[data-current-lane-name]")) {
    selectedItem(target, "[data-current-lane]", model.lanes).lane = target.value;
   } else if (target.matches("[data-current-name], [data-current-unit]")) {
    var field = selectedItem(target, "[data-current-field]", model.fields);
    field[target.hasAttribute("data-current-name") ? "name" : "unit"] = target.value;
   }
  });

  root.addEventListener("click", function (event) {
   var target = event.target.closest("button");
   if (!target) return;
   var model = root._diaryFields;
   if (target.hasAttribute("data-current-section")) {
    root._diarySection = target.dataset.currentSection;
    paint(root);
    root.querySelector('[data-current-section="' + CSS.escape(root._diarySection) + '"]')?.focus({ preventScroll: true });
    return;
   }
   var proofMetric = target.closest("[data-product-template-metric]")?.dataset.productTemplateMetric;
   if (proofMetric && model.canEditProductProofTemplates) {
    var slots = model.productProofTemplates[proofMetric];
    if (target.hasAttribute("data-add-product-template")) {
     var proofId = "t-" + crypto.randomUUID();
     slots.push({ id: proofId, title: "", required: false });
     paint(root);
     root.querySelector('[data-product-template-slot="' + proofId + '"] [data-product-template-title]').focus();
    } else if (target.hasAttribute("data-remove-product-template")) {
     var slotId = target.closest("[data-product-template-slot]").dataset.productTemplateSlot;
     model.productProofTemplates[proofMetric] = slots.filter(function (entry) { return entry.id !== slotId; });
     paint(root);
     root.querySelector('[data-product-template-metric="' + proofMetric + '"] [data-add-product-template]')?.focus();
    }
    return;
   }
   var proofSave = target.hasAttribute("data-save-product-templates") && model.canEditProductProofTemplates;
   if (root.dataset.diaryFieldsEdit !== "1" && !proofSave) return;
   var lane = selectedItem(target, "[data-current-lane]", model.lanes);
   var field = selectedItem(target, "[data-current-field]", model.fields);
   if (target.hasAttribute("data-add-current-lane")) {
    var laneKey = "new-" + crypto.randomUUID();
    model.lanes.push({ clientId: laneKey, sectionId: "goods", lane: "", enabled: true });
    paint(root);
    root.querySelector('[data-current-lane="' + laneKey + '"] [data-current-lane-name]')?.focus();
   } else if (target.hasAttribute("data-add-current-field") && lane) {
    var fieldKey = "new-" + crypto.randomUUID();
    model.fields.push({ clientId: fieldKey, laneId: currentSettingKey(lane), name: "", unit: "", enabled: true });
    paint(root);
    root.querySelector('[data-current-field="' + fieldKey + '"] [data-current-name]')?.focus();
   } else if ((target.hasAttribute("data-toggle-current-lane") && lane) || (target.hasAttribute("data-toggle-current-field") && field)) {
    var item = field || lane;
    item.savedEnabled ??= item.enabled;
    item.enabled = !item.enabled;
    paint(root);
   } else if (target.hasAttribute("data-discard-current-lane") && lane) {
    if (lane.id) {
     var count = model.fields.filter(entry => entry.laneId === lane.id).length;
     if (!window.confirm("删除子菜单「" + lane.lane + "」及其下 " + count + " 个填报项？保存填报内容后生效，历史日报保留。")) return;
     (model.deletedIds ||= []).push(lane.id);
    }
    model.lanes = model.lanes.filter(function (entry) { return entry !== lane; });
    model.fields = model.fields.filter(function (entry) { return entry.laneId !== currentSettingKey(lane); });
    paint(root);
   } else if (target.hasAttribute("data-discard-current-field") && field) {
    if (field.id) {
     if (!window.confirm("删除填报项「" + field.name + "」？保存填报内容后生效，历史日报保留。")) return;
     (model.deletedIds ||= []).push(field.id);
    }
    model.fields = model.fields.filter(function (entry) { return entry !== field; });
    paint(root);
   } else if (target.hasAttribute("data-save-current-fields") || proofSave) {
    var status = root.querySelector("[data-diary-settings-status]");
    var controls = root.querySelectorAll("input:enabled, button:enabled");
    var scopeControl = root._diaryScopeControl;
    if (scopeControl) scopeControl.disabled = true;
    status.classList.remove("is-error");
    status.textContent = "正在保存…";
    controls.forEach(function (control) { control.disabled = true; });
    var lanes = model.lanes.filter(function (entry) { return entry.sectionId === "goods"; }).map(function (entry) {
     return { id: entry.id, clientId: entry.clientId, sectionId: entry.sectionId, name: entry.lane, enabled: entry.enabled };
    });
    var fields = model.fields.map(function (entry) {
     return { id: entry.id, laneId: entry.laneId, name: entry.name, unit: entry.unit, enabled: entry.enabled };
    });
    var payload = proofSave ? productProofSettingsData(model) : { revision: model.revision, sourceScope: model.sourceScope, lanes: lanes, fields: fields, deletedIds: model.deletedIds || [] };
    api(root._diaryFieldsPath, { method: "PUT", body: payload })
     .then(function (data) {
      if (!root.isConnected) return;
      var savedModel = JSON.parse(root._diaryFieldsSaved);
      if (proofSave) {
       var savedProofs = productProofSettingsData(data);
       Object.assign(model, savedProofs);
       root._diaryFieldsSaved = JSON.stringify(Object.assign(savedModel, savedProofs));
      } else {
       root._diaryFields = Object.assign({}, data, productProofSettingsData(model));
       root._diaryFieldsSaved = JSON.stringify(Object.assign({}, data, productProofSettingsData(savedModel)));
      }
      setMsg(proofSave ? "截图模板已保存" : "填报内容已保存");
      paint(root);
     }).catch(function (error) {
      if (!root.isConnected) return;
      status.classList.add("is-error");
      status.textContent = error.message;
     }).finally(function () {
      controls.forEach(function (control) { control.disabled = false; });
      if (scopeControl) scopeControl.disabled = false;
     });
   }
  });
 }

 window.XmWorkLegacy = {
  loadShopDiaryUi: loadShopDiaryUi,
  mountDiarySettings: function (root, mode, canEdit, scope, teamId, scopeControl) {
   var current = mode === "fields";
   root.setAttribute(current ? "data-current-diary-settings" : "data-diary-attendance-settings", "");
   if (current) root.dataset.diaryFieldsEdit = canEdit ? "1" : "0";
   else state.diarySettings = null;
   root._diaryScope = scope;
   root._diaryScopeControl = scopeControl;
   root._diaryFieldsPath = "/api/work/center/settings/diary-fields" +
    (teamId ? "?" + new URLSearchParams({ diaryTeamId: teamId }) : "");
   setMsg("");
   if (current) bindCurrentDiarySettings(root);
   else bind(root);
   root.innerHTML = '<p class="wc-muted" role="status">正在读取设置…</p>';
   loadShopDiaryUi().then(function () {
    return api(current ? root._diaryFieldsPath : "/api/work/diary/settings");
   }).then(function (data) {
    if (!root.isConnected) return;
    if (current) {
     root._diaryFields = data;
     root._diaryFieldsSaved = JSON.stringify(data);
    } else state.diarySettings = data;
    paint(root);
   }).catch(function (error) {
    if (root.isConnected) oops(root)(error);
   });
  },
  dailyShopReport: dailyShopReport,
  reportingGroups: reportingGroups,
  mountSummary: function (root, summary, sku, viewer, people = [], viewDaily) {
   state.summaryViewer = viewer;
   root._summaryPeople = new Map(people.map(function (person) { return [String(person.id), person]; }));
   state.summary = withReportingGroups(summary, viewer, people);
   state.summaryDialog = null;
   state.summaryPerson = "";
   state.summaryShop = "";
   state.summarySpu = sku;
   bind(root, viewDaily);
   paint(root);
  },
  mountShopDiary: function (root, pack, date) {
   root.setAttribute("data-shop-diary-form", "");
   state.date = date;
   state.diary = Object.assign({}, pack, { sharedLabels: [] });
   state.diaryDraftDate = "";
   state.diaryShop = "";
   state.diaryGroup = "goods";
   state.orderRecordType = "预警单";
   state.productDetails = {};
   setMsg("");
   bind(root);
   paint(root);
   return {
    hasContent: function () {
     if (Number(root.dataset.diaryUploads)) return true;
     readDiarySheet(root);
     return state.diaryOpen.some(id => diaryDraftHasContent(state.diaryDraft[id]));
    },
    collect: function () {
     if (Number(root.dataset.diaryUploads)) throw new Error("请等店铺截图上传完成后再提交");
     readDiarySheet(root);
     var allowed = new Set(pack.shops.map(function (shop) { return String(shop.id); }));
     var selected = new Set(state.diaryOpen);
     return {
      detailFormat: pack.combinedDetailFormat,
      catalogRevision: pack.catalogSource === undefined ? undefined : pack.catalog.revision,
      catalogSource: pack.catalogSource,
      productProofRevision: pack.productProofRevision,
      productProofSource: pack.productProofSource,
      reports: state.diaryOpen.filter(function (id) { return allowed.has(id); }).map(function (id) {
       return state.diaryDraft[id];
      }),
      removed: (pack.mine || []).filter(function (row) {
       return row.status === "草稿" && allowed.has(String(row.shopId)) && !selected.has(String(row.shopId));
      }).map(function (row) {
       return { shopId: row.shopId, revision: row.revision };
      })
     };
    }
   };
  },
  mount: function (root, initialTab) {
   ensureStyle();
   state.tab = "today";
   readDeepLink();
   if (initialTab && initialTab !== "settings") state.tab = initialTab;
   state.date = "";
   state.dept = "";
   state.boardQuery = "";
   state.compose = false;
   state.keepFocus = "";
   state.msg = "";
   state.error = false;
   root.innerHTML = '<main class="xm-ui-scope work-page">' + (window.XmUI ? window.XmUI.EmptyState({ title: "正在打开工作汇报" }) : "") + "</main>";
   if (!root.dataset.workBound) {
    root.dataset.workBound = "1";
    bind(root);
   }
   reload(root).catch(oops(root));
   if (state.badgeTimer) clearInterval(state.badgeTimer);
   state.badgeTimer = setInterval(function () {
    if (!root.isConnected) return;
    refreshBadges(root);
   }, 10000);
   return function unmount() {
    clearInterval(state.badgeTimer);
    state.badgeTimer = 0;
    root.innerHTML = "";
   };
  }
 };
 const workScripts = new Map();
 function loadWorkScript(src, ready, retry) {
  if (ready()) return Promise.resolve();
  if (workScripts.has(src)) return workScripts.get(src);
  const pending = new Promise(function (resolve, reject) {
   const script = document.createElement('script');
   script.src = retry ? src + '&retry=' + Date.now() : src;
   const timer = setTimeout(function () { finish(false); }, 15000);
   function finish(loaded) {
    clearTimeout(timer);
    script.onload = script.onerror = null;
    if (loaded && ready()) return resolve();
    script.remove();
    reject(new Error('工作中心组件未能加载'));
   }
   script.onload = function () { finish(true); };
   script.onerror = function () { finish(false); };
   document.head.appendChild(script);
  }).finally(function () { workScripts.delete(src); });
  workScripts.set(src, pending);
  return pending;
 }
 const centerScriptVersion = 'work-assistant-performance-one-page';
 const planAssetsVersion = 'work-plan-incomplete-rollover';
 function loadPlanner() {
  const cssPath = '/shared/modules/work-plans.css?v=' + planAssetsVersion;
  let css = document.getElementById('work-plans-css');
  if (!css) {
   css = document.createElement('link');
   css.id = 'work-plans-css';
   css.rel = 'stylesheet';
   css.href = cssPath;
   document.head.appendChild(css);
  } else if (css.getAttribute('href') !== cssPath) {
   css.href = cssPath;
  }
  return loadWorkScript('/shared/modules/work-plans.js?v=' + planAssetsVersion,
   () => window.XmWorkPlans?.entryVersion === planAssetsVersion && typeof window.XmWorkPlans.create === 'function', false);
 }
 window.XmModules['/work'] = {
  permissionVersion: 'catalog-2',
  mount: function (root) {
   let stopped = false;
   let cleanup;
   const cssPath = '/shared/modules/work-center.css?v=' + centerScriptVersion;
   let css = document.getElementById('work-center-css');
   if (!css) {
    css = document.createElement('link');
    css.id = 'work-center-css';
    css.rel = 'stylesheet';
    css.href = cssPath;
    document.head.appendChild(css);
   } else if (css.getAttribute('href') !== cssPath) {
    css.href = cssPath;
   }
   async function open(retry) {
    root.innerHTML = '<div style="padding:32px" role="status">正在打开工作中心…</div>';
    try {
     await Promise.all([
      loadWorkScript('/shared/modules/work-center.js?v=' + centerScriptVersion, function () {
       return window.XmWorkCenter?.entryVersion === centerScriptVersion && typeof window.XmWorkCenter.mount === 'function';
      }, retry),
      loadWorkScript('/shared/modules/work-tasks.js?v=work-daily-draft-history', function () {
       return window.XmWorkRich?.entryVersion === 'work-daily-draft-history' && typeof window.XmWorkRich.style === 'function';
      }, retry)
     ]);
     if (stopped || !root.isConnected) return;
     window.XmWorkRich.style();
     cleanup = window.XmWorkCenter.mount(root,loadPlanner);
    } catch (error) {
     if (stopped || !root.isConnected) return;
     console.error('工作中心初始化失败', error);
     root.innerHTML = '<div style="padding:32px"><p role="alert">工作中心暂时无法打开，请重试。</p><button type="button" class="wc-btn primary">重新加载</button></div>';
     root.querySelector('button').addEventListener('click', function () { open(true); }, { once: true });
    }
   }
   open(false);
   return function () {
    stopped = true;
    if (cleanup) cleanup();
    root.innerHTML = '';
   };
  }
 };
})();
