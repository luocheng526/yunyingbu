/* global window, URLSearchParams, location, AbortController, getComputedStyle, FormData, setTimeout, setInterval, clearInterval */
export function mountCompetition(root) {
  const api = "/api/stores/competition";
  const ui = window.XmUI;
  const URLState = new URLSearchParams(location.search);
  const tabs = { overview: "概览", products: "我的商品", items: "竞品池", trend: "价格趋势", alerts: "预警", report: "日报" };
  const alertNames = { drop: "重点竞品降价", promotion_started: "优惠开始", promotion_ended: "优惠结束", target: "低于目标价差", failed: "采集失败" };
  const currency = amount => amount == null ? "—" : "¥" + (amount / 100).toFixed(2);
  const yuan = amount => amount == null ? "" : String(amount / 100);
  const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const button = (label, action, extra = "") => `<button type="button" class="xm-ui-btn xm-ui-button competition-button" data-c-action="${action}" ${extra}>${escape(label)}</button>`;
  const option = (value, label, selected) => `<option value="${escape(value)}"${String(value) === String(selected) ? " selected" : ""}>${escape(label)}</option>`;
  const link = url => /^https:\/\//i.test(url || "") ? `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">商品链接</a>` : "";
  const mainImage = url => /^https:\/\/img10\.360buyimg\.com\/n1\/jfs\/(?:[a-z0-9_-]+\/)+[a-z0-9_-]+\.(?:png|jpe?g|webp|avif|gif)$/i.test(url || "")
    ? `<img src="${escape(url)}" alt="竞品主图" width="56" height="56" loading="lazy" decoding="async" referrerpolicy="no-referrer" style="object-fit:contain;border-radius:6px;margin-right:8px">` : "";
  const field = (label, name, value = "", type = "text", required = false, readonly = false) => `<label>${escape(label)}<input name="${name}" type="${type}" value="${escape(value)}"${required ? " required" : ""}${readonly ? " readonly" : ""}></label>`;
  const area = (label, name, value = "") => `<label>${label}<textarea name="${name}" rows="3">${escape(value)}</textarea></label>`;
  const check = (label, name, value) => `<label class="competition-check"><input name="${name}" type="checkbox"${value ? " checked" : ""}>${label}</label>`;
  const when = (timestamp, seconds = false) => timestamp ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: seconds ? "medium" : "short" }).format(new Date(timestamp)) : "—";
  const moveDay = (value, offset) => new Date(Date.parse(value + "T00:00:00Z") + offset * 86400000).toISOString().slice(0, 10);
  const controller = new AbortController();
  const watchedQuotes = new Set();
  const state = {
    shops: [], shop: "", product: "", view: URLState.has("competitionDate") ? "report" : "overview",
    date: URLState.get("competitionDate"), days: 30, type: "listed", trendItem: "",
    onlyPending: true, filter: "", today: "", data: null, sourceReady: false, loading: true
  };
  let version = 0;
  let mutation = false;
  let poolRequest;

  root.innerHTML = `<div class="competition-panel">
    <div class="competition-toolbar" data-c-toolbar></div>
    <nav class="competition-tabs" data-c-tabs aria-label="竞争监控功能"></nav>
    <p class="competition-status xm-ui-page-description" data-c-status role="status" aria-live="polite"></p>
    <p class="xm-ui-page-description" data-c-schedule-status hidden></p>
    <section data-c-content></section>
    <dialog class="competition-dialog" data-c-dialog></dialog>
  </div>`;
  const toolbar = root.querySelector("[data-c-toolbar]");
  const section = root.querySelector("[data-c-content]");
  const tabbar = root.querySelector("[data-c-tabs]");
  const status = root.querySelector("[data-c-status]");
  const scheduleStatus = root.querySelector("[data-c-schedule-status]");
  const dialog = root.querySelector("[data-c-dialog]");
  const currentShop = () => state.shops.find(shop => String(shop.id) === state.shop);
  const canEdit = () => Boolean(currentShop()?.edit);
  const currentProduct = () => state.data?.products.find(product => String(product.id) === state.product);
  const currentItems = () => (state.data?.items || []).filter(item => String(item.product_id) === state.product);
  const target = (suffix = "") => `/${encodeURIComponent(state.shop)}${suffix}`;
  const productPath = product => target(`/products/${product.id}`);
  const itemPath = (itemId = "") => target(`/products/${state.product}/items${itemId ? "/" + itemId : ""}`);
  const productCover = product => {
    let source = /^https:\/\//i.test(product.imageUrl || "") ? product.imageUrl : "";
    if (!source && (product.erpId || /^https:\/\/item\.jd\.com\//i.test(product.url || ""))) {
      source = api + productPath(product) + "/main-image";
    }
    return `<span class="competition-product-cover"><span>暂无主图</span>${source
      ? `<img data-c-cover src="${escape(source)}" alt="商品主图" width="56" height="56" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
      : ""}</span>`;
  };
  const productIdentity = product => `<div class="competition-product-identity">${productCover(product)}
    <strong>${escape(product.name)}</strong></div>`;
  const productLabel = product => [product.name, product.sku].filter(Boolean).join(" · ");
  const binding = product => `<p class="competition-binding-note">对应自家商品 <strong>${escape(productLabel(product))}</strong></p>`;

  async function request(path, method = "GET", body) {
    const response = await fetch(api + path, {
      method, credentials: "same-origin", signal: controller.signal,
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || "请求失败");
    return json;
  }

  function chrome() {
    const allShop = state.view === "report";
    const products = state.data?.products || [];
    toolbar.innerHTML = `<label>店铺<select data-c-shop>${option("", "请选择店铺", state.shop)}${state.shops.map(shop => option(shop.id, shop.name, state.shop)).join("")}</select></label>
      ${allShop ? `<label>日报日期<input type="date" max="${escape(state.today)}" value="${escape(state.date || state.today)}" data-c-date></label>` :
        `<label>自家商品<select data-c-product>${option("", "请选择商品", state.product)}${products.map(p => option(p.id, productLabel(p), state.product)).join("")}</select></label>`}
      <div class="competition-toolbar-actions">
        ${allShop && state.shop ? `<a class="competition-button" href="${api + target("/daily.xlsx")}?date=${encodeURIComponent(state.date || state.today)}">下载 Excel</a>` : ""}
        ${canEdit() && currentProduct() && state.sourceReady && !allShop ? button("立即采集", "collect", mutation ? "disabled" : "") : ""}
        ${canEdit() && !allShop ? button("配置京东取价", "browser-collector") : ""}
        ${canEdit() && state.view === "items" ? button("定时重采", "browser-schedule") : ""}
      </div>`;
    tabbar.innerHTML = Object.entries(tabs).map(([key, label]) =>
      `<button type="button" data-c-tab="${key}" class="xm-ui-tab${key === state.view ? " is-active" : ""}" aria-current="${key === state.view ? "page" : "false"}">${label}</button>`).join("");
  }

  function table(headers, rows, empty = "暂无记录") {
    if (!rows.length) return ui.EmptyState({ title: empty });
    return `<div class="competition-table-wrap"><table><thead><tr>${headers.map(head => `<th scope="col">${head}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function totals(data) {
    const active = data.items.filter(item => item.active);
    const ids = new Set(active.map(item => item.id));
    const observations = data.quotes.filter(quote => ids.has(quote.item_id));
    const successful = new Set(observations.filter(quote => quote.success).map(quote => quote.item_id));
    const observed = new Set(observations.map(quote => quote.item_id));
    return { competitors: active.length, important: active.filter(item => item.important).length,
      pending: data.alerts.filter(alert => !alert.handled_at).length, success: successful.size,
      failed: [...observed].filter(item => !successful.has(item)).length, missing: active.length - observed.size };
  }

  function cards(summary) {
    return `<div class="competition-stats">${Object.entries({ competitors: "监测竞品", important: "重点竞品",
      success: "报价成功", failed: "采集失败", missing: "未采", pending: "待处理预警" })
      .map(([key, label]) => ui.StatCard({ label, value: summary[key] ?? 0, tone: key === "failed" ? "orange" : "blue", icon: "chart" })).join("")}</div>`;
  }

  function quoteTable(quotes, items) {
    const names = new Map(items.map(item => [item.id, item.name]));
    return table(["竞品", "采集时间", "页面售价", "预估到手价", "来源 / 状态", "适用条件"], quotes.slice(0, 200).map(q => [
      escape(names.get(q.item_id)), escape(when(q.captured_at)), currency(q.listed), currency(q.estimated),
      escape(q.error || (q.source === "manual" ? "手工录入" : "自动采集")), escape(q.conditions || "—")
    ]), "暂无报价");
  }

  function poolPrices(items) {
    const latest = new Map(state.data.latest.map(q => [q.item_id, q]));
    const attempts = new Map([...state.data.quotes].reverse().map(q => [q.item_id, q]));
    return new Map(items.map(item => {
      const quote = latest.get(item.id);
      const attempt = attempts.get(item.id);
      return [item.id, [
        `${currency(quote?.listed)}<br><small>${escape(when(quote?.captured_at, true))}</small>`,
        currency(quote?.estimated),
        !item.active ? "已暂停" : escape(attempt?.error || (attempt ? "成功" : "未采"))
      ]];
    }));
  }

  function render() {
    chrome();
    if (state.loading) { section.innerHTML = `<p class="xm-ui-page-description">正在加载…</p>`; return; }
    if (!state.data) {
      section.innerHTML = ui.EmptyState({ title: "请选择有权限的店铺" });
      return;
    }
    const product = currentProduct();
    const data = state.data;
    const items = currentItems();
    const itemIds = new Set(items.map(item => item.id));
    const viewData = state.view === "report" ? data : {
      items, quotes: data.quotes.filter(quote => itemIds.has(quote.item_id)), alerts: data.alerts.filter(alert => itemIds.has(alert.item_id))
    };
    if (state.view === "products" || (!product && state.view !== "report")) {
      const counts = new Map();
      for (const item of data.items) counts.set(item.product_id, (counts.get(item.product_id) || 0) + 1);
      section.innerHTML = `<article class="competition-block"><header><h2>我的商品</h2><div>${canEdit() ? button("新增商品", "create-product") : ""}</div></header>
        ${table(["商品", "规格", "对标价", "来源", "关联竞品", "操作"], data.products.map(p => {
          const attrs = `data-id="${p.id}"`;
          const actions = button("查看竞品池", "open-items", attrs) + (canEdit()
            ? button("编辑", "edit-product", attrs) + button("删除", "delete-product", attrs + " data-c-danger") : "");
          return [productIdentity(p), escape(p.sku || "—"), currency(p.target), p.erpId ? "ERP" : "手工录入",
            counts.get(p.id) || 0, `<div class="competition-row-actions">${actions}</div>`];
        }), "还没有监测商品")}</article>`;
      return;
    }
    if (state.view === "items") {
      const visible = items.filter(i => !state.filter || [i.name, i.platform, i.shop, i.sku].join(" ").toLowerCase().includes(state.filter.toLowerCase()));
      const prices = poolPrices(visible);
      section.innerHTML = `<article class="competition-block"><header><h2>竞品池</h2><div>
        <label class="competition-search">搜索 <input type="search" data-c-filter placeholder="名称、平台或规格" value="${escape(state.filter)}"></label>
        ${canEdit() ? button("添加竞品", "create-item") + button("批量导入", "batch") : ""}</div></header>
        <div class="competition-pool-product"><div>对应自家商品 · ${items.length} 个关联竞品</div>
          ${productIdentity(product)}${product.sku ? `<p>规格 ${escape(product.sku)}</p>` : ""}</div>
        ${!state.sourceReady ? `<p class="xm-ui-page-description">自动采集待接入价格数据源。可在竞品行录入报价。</p>` : ""}
        ${table(["竞品", "平台 / 规格", "上次成功售价", "上次成功到手价", "今日采集", "操作"], visible.map(i => {
          return [`<div style="display:flex;align-items:center">${mainImage(i.imageUrl)}<div><strong>${escape(i.name)}</strong> ${i.important ? "★" : ""}<br>${link(i.url)}</div></div>`,
            `${escape(i.platform)} / ${escape(i.sku)}`, ...prices.get(i.id).map((price, column) =>
              `<span data-c-item-price="${i.id}" data-column="${column}">${price}</span>`),
            canEdit() ? button("编辑", "edit-item", `data-id="${i.id}"`) + (i.active
              ? (/^https:\/\/item\.jd\.com\/(?:product\/)?\d{5,20}\.html(?:[?#]|$)/i.test(i.url || "")
                ? button("重新取价", "retry-browser-quote", `data-id="${i.id}"`) : "") +
                button("录入报价", "quote", `data-id="${i.id}"`)
              : "") : "—"];
        }), state.filter ? "暂无匹配竞品" : "这款自家商品还没有关联竞品")}</article>`;
      return;
    }
    if (state.view === "alerts") {
      const names = new Map(items.map(item => [item.id, item.name]));
      const rows = viewData.alerts.filter(alert => !state.onlyPending || !alert.handled_at);
      section.innerHTML = `<article class="competition-block"><header><h2>最近 30 天预警</h2><div>
        <label class="competition-check"><input type="checkbox" data-c-pending ${state.onlyPending ? "checked" : ""}>只看待处理</label>
        ${canEdit() && rows.some(a => !a.handled_at) ? button("标记已处理", "handle") : ""}</div></header>
        ${table(["选择", "类型", "竞品", "触发说明", "日期", "状态"], rows.map(a => [canEdit() && !a.handled_at ? `<input type="checkbox" aria-label="选择预警" data-c-alert="${a.id}">` : "—",
          escape(alertNames[a.kind] || a.kind), escape(names.get(a.item_id)), escape(a.detail) + (a.to == null ? "" : ` ${currency(a.from)} → ${currency(a.to)}`),
          escape(a.business_day), a.handled_at ? `已处理 · ${escape(a.handled_by)}` : "待处理"]), "暂无预警")}</article>`;
      return;
    }
    if (state.view === "trend") {
      section.innerHTML = `<article class="competition-block"><header><h2>价格趋势</h2><div>
        <select data-c-trend-item aria-label="竞品">${option("", "全池对比", state.trendItem)}${items.map(i => option(i.id, i.name, state.trendItem)).join("")}</select>
        <select data-c-type aria-label="价格口径">${option("listed", "页面售价", state.type)}${option("estimated", "预估到手价", state.type)}</select>
        <select data-c-days aria-label="时间范围">${[7, 30, 90].map(n => option(n, n + " 天", state.days)).join("")}</select>
        </div></header><p class="xm-ui-page-description">蓝线为竞品均价，绿线为最低价，橙线为最高价。灰色虚线为同价格口径的当前对标价。缺测日期不连线。</p>
        <canvas class="competition-chart" aria-label="价格趋势图" role="img"></canvas>
        <h3>报价明细</h3>${quoteTable(viewData.quotes.filter(q => !state.trendItem || String(q.item_id) === state.trendItem), items)}</article>`;
      drawTrend(viewData.quotes);
      return;
    }
    const today = state.view === "report" ? state.date || state.today : state.today;
    const todayAlerts = viewData.alerts.filter(a => a.business_day === today);
    const stats = totals({ ...viewData, alerts: todayAlerts });
    section.innerHTML = `${cards(stats)}<article class="competition-block">
      <header><h2>${state.view === "report" ? "竞品价格日报 · " + escape(today) : "今日报价"}</h2>
      <div>${state.view === "overview" ? button("查看竞品池", "open-items") : ""}</div></header>
      ${state.view === "report" ? `<p class="xm-ui-page-description">重点降价 ${todayAlerts.filter(a => a.kind === "drop").length} 条，优惠变化 ${todayAlerts.filter(a => a.kind.startsWith("promotion_")).length} 条。</p>` : ""}
      ${quoteTable(viewData.quotes, viewData.items)}</article>`;
  }

  function drawTrend(quotes) {
    const canvas = section.querySelector("canvas");
    const focus = state.trendItem;
    const byDay = new Map();
    for (const q of quotes) {
      if (!q.success || q[state.type] == null || (focus && String(q.item_id) !== focus)) continue;
      const records = byDay.get(q.business_day) || new Map();
      if (!records.has(q.item_id)) records.set(q.item_id, q[state.type] / 100);
      byDay.set(q.business_day, records);
    }
    const width = canvas.clientWidth || 750;
    const height = canvas.clientHeight || 260;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * ratio; canvas.height = height * ratio;
    const pen = canvas.getContext("2d");
    pen.scale(ratio, ratio);
    const points = Array.from({ length: state.days }, (_, n) => {
      const date = moveDay(state.today, n - state.days + 1);
      const values = [...(byDay.get(date)?.values() || [])];
      return { date, values };
    });
    const values = points.flatMap(p => p.values);
    const ink = getComputedStyle(canvas).color;
    pen.font = "12px sans-serif";
    pen.fillStyle = ink;
    if (!values.length) { pen.fillText("暂无有效报价", 20, 32); return; }
    const product = currentProduct();
    const targetPrice = product.priceType === state.type && product.target != null ? product.target / 100 : null;
    const limits = targetPrice == null ? values : [...values, targetPrice];
    const top = Math.max(...limits), bottom = Math.min(...limits);
    const margin = Math.max(1, (top - bottom) * 0.12);
    const min = Math.max(0, bottom - margin), max = top + margin;
    const x = i => 68 + i * (width - 91) / Math.max(1, points.length - 1);
    const y = amount => height - 30 - (amount - min) * (height - 60) / (max - min);
    for (let tick = 0; tick <= 4; tick++) {
      const amount = min + tick * (max - min) / 4;
      const at = y(amount);
      pen.fillText("¥" + amount.toFixed(2), 8, at + 4);
      pen.globalAlpha = 0.18; pen.strokeStyle = ink; pen.beginPath(); pen.moveTo(68, at); pen.lineTo(width - 16, at); pen.stroke(); pen.globalAlpha = 1;
    }
    if (targetPrice != null) {
      pen.save(); pen.strokeStyle = ink; pen.globalAlpha = 0.65; pen.setLineDash([5, 4]);
      pen.beginPath(); pen.moveTo(68, y(targetPrice)); pen.lineTo(width - 16, y(targetPrice)); pen.stroke(); pen.restore();
    }
    const series = focus ? [["#1677ff", group => group[0]]] : [
      ["#11a578", group => Math.min(...group)], ["#e88228", group => Math.max(...group)],
      ["#1677ff", group => group.reduce((sum, value) => sum + value, 0) / group.length]
    ];
    for (const [color, aggregate] of series) {
      pen.strokeStyle = color; pen.lineWidth = 2; pen.beginPath();
      let previous = false;
      points.forEach(({ values: row }, i) => {
        if (!row.length) { previous = false; return; }
        const at = y(aggregate(row));
        if (previous) pen.lineTo(x(i), at); else pen.moveTo(x(i), at);
        previous = true;
      });
      pen.stroke();
      pen.fillStyle = color;
      points.forEach(({ values: row }, i) => {
        if (!row.length) return;
        pen.beginPath(); pen.arc(x(i), y(aggregate(row)), 2.5, 0, Math.PI * 2); pen.fill();
      });
    }
    pen.fillStyle = ink;
    [0, Math.floor((points.length - 1) / 2), points.length - 1].forEach(i => pen.fillText(points[i].date.slice(5), x(i) - 21, height - 8));
  }

  async function reload() {
    const token = ++version;
    state.loading = true;
    state.data = null;
    render();
    status.textContent = "";
    scheduleStatus.hidden = true;
    try {
      if (!state.shop) return;
      const isReport = state.view === "report";
      const to = isReport ? state.date || state.today : state.today;
      const from = state.view === "trend" ? moveDay(to, 1 - state.days) : state.view === "alerts" ? moveDay(to, -29) : to;
      const path = isReport ? `/daily?date=${encodeURIComponent(to)}` : `/board?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      const result = await request(target(path));
      if (token !== version) return;
      state.data = result;
      if (!result.products.some(product => String(product.id) === state.product)) state.product = String(result.products[0]?.id || "");
    } catch (error) {
      if (token === version && error.name !== "AbortError") status.textContent = error.message;
    } finally {
      if (token === version) {
        state.loading = false;
        render();
        void refreshPool();
      }
    }
  }

  async function refreshPool() {
    if (controller.signal.aborted || state.view !== "items" || !currentProduct() || !canEdit() ||
        root.ownerDocument.hidden || !root.getClientRects().length) return;
    const token = { version, product: state.product };
    if (poolRequest?.version === token.version && poolRequest?.product === token.product) return;
    poolRequest = token;
    const stillCurrent = () => poolRequest === token && version === token.version && state.product === token.product;
    const schedulePath = target("/browser-schedule");
    const quotePath = target(`/board?productId=${encodeURIComponent(token.product)}`);
    try {
      const schedule = await request(schedulePath);
      if (!stillCurrent()) return;
      scheduleStatus.hidden = schedule.mode === "disabled";
      if (scheduleStatus.hidden) return;
      const [collector, board] = await Promise.all([request("/browser-collector"), request(quotePath)]);
      if (!stillCurrent()) return;
      const next = schedule.nextRunAt ? when(schedule.nextRunAt, true) : "";
      const connection = collector.online ? "在线" : collector.connected ? "离线，请恢复或重新连接专用窗口" : "尚未连接，请配置京东取价";
      scheduleStatus.textContent = `定时重采已开启 · 专用 Edge ${connection}${next ? " · 计划采集 " + next : ""}`;
      const items = currentItems();
      const ids = new Set(items.map(item => item.id));
      state.data.latest = state.data.latest.filter(quote => !ids.has(quote.item_id)).concat(board.latest.filter(quote => ids.has(quote.item_id)));
      state.data.quotes = state.data.quotes.filter(quote => !ids.has(quote.item_id)).concat(board.quotes.filter(quote => ids.has(quote.item_id)));
      const prices = poolPrices(items);
      for (const cell of section.querySelectorAll("[data-c-item-price]")) {
        const content = prices.get(Number(cell.dataset.cItemPrice))?.[Number(cell.dataset.column)];
        if (content !== undefined && cell.innerHTML !== content) cell.innerHTML = content;
      }
    } catch {
      if (stillCurrent() && !scheduleStatus.hidden) scheduleStatus.textContent = "暂时无法读取定时重采状态";
    } finally {
      if (poolRequest === token) poolRequest = undefined;
    }
  }

  function openForm(title, fields, submit, body = "", pending = "", submitLabel = "保存") {
    dialog.innerHTML = `<form><header><h2>${escape(title)}</h2>${button("关闭", "close")}</header>${body}
      ${fields ? `<div class="competition-fields">${fields}</div>` : ""}<p data-c-form-status role="status"></p>
      <footer><button class="competition-button" type="submit"${submitLabel === "确认删除" ? " data-c-danger" : ""}>${escape(submitLabel)}</button></footer></form>`;
    const form = dialog.querySelector("form");
    form.onsubmit = async event => {
      event.preventDefault();
      const submitter = form.querySelector('[type="submit"]');
      const feedback = form.querySelector("[data-c-form-status]");
      submitter.disabled = true;
      feedback.textContent = pending;
      const values = Object.fromEntries(new FormData(form));
      try {
        const result = await submit(values);
        if (typeof result === "string") { feedback.textContent = result; return; }
        dialog.close(); await reload();
        status.textContent = result?.notice || "已保存";
        if (result?.browserJob) void watchBrowserQuote(result.browserJob);
      } catch (error) {
        if (!controller.signal.aborted) feedback.textContent = error.message;
      } finally {
        submitter.disabled = false;
      }
    };
    if (!dialog.open) dialog.showModal();
  }

  function productForm(product = {}, initialPage = 1) {
    const existing = Boolean(product.id);
    let page = initialPage;
    openForm(existing ? "编辑商品" : "新增监测商品",
      field("商品名称", "name", product.name, "text", true) + field("品牌", "brand", product.brand) +
      field("SKU / 规格", "sku", product.sku, "text", false, Boolean(product.erpId && existing)) +
      field("商品链接", "url", product.url, "url") + field("主图链接（留空自动读取 ERP 或京东）", "imageUrl", product.imageUrl, "url") +
      field("对标价（元）", "target", yuan(product.target)) +
      `<label>预警价格口径<select name="priceType">${option("listed", "页面售价", product.priceType)}${option("estimated", "预估到手价", product.priceType)}</select></label>` +
      field("重点降价阈值（元）", "drop", yuan(product.drop) || "0.01") + field("目标价差（元）", "gap", yuan(product.gap) || "0") +
      field("价格区间下限（元）", "min", yuan(product.min)) + field("价格区间上限（元）", "max", yuan(product.max)) +
      area("核心规格", "specs", product.specs) + area("核心卖点", "sellingPoints", product.sellingPoints),
      async values => {
        const result = await request(target("/products" + (existing ? "/" + product.id : "")), existing ? "PUT" : "POST", {
          ...values, erpId: dialog.querySelector("[data-c-erp-list]")?.value || "", erpPage: page
        });
        state.product = String(result.id);
      },
      existing ? productIdentity(product) : `<div class="competition-erp">${button("从 ERP 店铺选择", "erp")}${button("上一页", "erp-prev", "hidden")}${button("下一页", "erp-next", "hidden")}
        <select data-c-erp-list aria-label="ERP 商品" hidden></select><span class="xm-ui-page-description" data-c-erp-info></span></div>`);
    dialog.erp = async action => {
      const nextPage = action === "erp-next" ? page + 1 : action === "erp-prev" ? page - 1 : 1;
      const info = dialog.querySelector("[data-c-erp-info]");
      const list = dialog.querySelector("[data-c-erp-list]");
      info.textContent = "正在读取 ERP 商品…";
      let result;
      try {
        result = await request(target("/erp?page=" + nextPage));
        if (!dialog.open || !info.isConnected) return;
      } catch (error) {
        info.textContent = error.message;
        return;
      }
      page = nextPage;
      info.textContent = `第 ${page} 页`;
      list.hidden = false;
      list.innerHTML = option("", "手工录入或选择商品", "") + result.records.map((row, index) =>
        `<option value="${escape(row.productId)}" data-index="${index}">${escape(row.productName)} ${escape(row.itemNum)}</option>`).join("");
      dialog.querySelector('[data-c-action="erp-prev"]').hidden = page <= 1;
      dialog.querySelector('[data-c-action="erp-next"]').hidden = page >= Number(result.pages || Math.ceil((result.total || 0) / 20));
      list.onchange = () => {
        const row = result.records[list.selectedOptions[0]?.dataset.index];
        if (!row) return;
        const form = dialog.querySelector("form");
        form.elements.name.value = row.productName || "";
        form.elements.sku.value = row.itemNum || "";
        form.elements.target.value = row.jdPrice ?? "";
      };
    };
  }

  function deleteProduct(product) {
    const path = productPath(product);
    const count = state.data.items.filter(item => String(item.product_id) === String(product.id)).length;
    openForm("删除监测商品", "", async () => {
      await request(path, "DELETE");
      if (state.product === String(product.id)) { state.product = ""; state.trendItem = ""; }
      return { notice: "已从监测列表删除商品" };
    }, `${productIdentity(product)}
      <p>商品将从监测列表移除，${count ? `其 ${count} 个关联竞品将停止监测，` : ""}历史数据会保留。</p>`,
    "正在删除…", "确认删除");
  }

  function itemForm(product, item = {}) {
    const path = itemPath(item.id);
    openForm(item.id ? "编辑竞品" : "添加竞品",
      field("商品链接", "url", item.url, "url", false, Boolean(item.url)) +
      field("竞品名称", "name", item.name) + field("平台", "platform", item.platform, "text", false, Boolean(item.id)) +
      field("SKU / 规格", "sku", item.sku, "text", false, Boolean(item.id)) +
      field("外部商品 ID", "externalId", item.externalId, "text", false, Boolean(item.externalId)) + field("店铺名称", "shop", item.shop) +
      area("核心规格", "specs", item.specs) + check("重点竞品", "important", item.important) + check("监测中", "active", item.active !== 0 && item.active !== false),
      async values => {
        const saved = await request(path, item.id ? "PUT" : "POST", {
          ...values, important: values.important === "on", active: values.active === "on"
        });
        if (saved.collection?.status === "success") return { notice: "已保存并采集售价 " + currency(saved.collection.listed) };
        if (saved.collection?.status === "queued") {
          return { browserJob: saved.collection.job, notice: browserQuoteNotice(saved.collection, "竞品已保存，") };
        }
        if (saved.collection?.error) return { notice: "竞品已保存。 " + saved.collection.error };
      },
      binding(product) + (item.id ? "" : `<p class="xm-ui-page-description">保存京东商品链接后，已连接的专用窗口会自动读取该规格的主售价。</p>`),
      "正在保存，符合条件的链接会自动采集报价…");
  }

  function browserQuoteNotice({ connected, online }, prefix = "") {
    return prefix + (!connected ? "请先配置京东取价。" :
      online ? "等待专用窗口取价。" : "专用窗口上线后自动取价。");
  }

  async function watchBrowserQuote(job) {
    if (watchedQuotes.has(job)) return;
    watchedQuotes.add(job);
    try {
      for (let attempts = 0; attempts < 24 && !controller.signal.aborted; attempts++) {
        await new Promise(resolve => setTimeout(resolve, 5000));
        if (controller.signal.aborted) return;
        const result = await request("/browser-collector/jobs/" + encodeURIComponent(job));
        if (result.status === "success" || result.status === "failed") {
          if (state.shop) await reload();
          status.textContent = result.status === "success" ? "已自动回填主售价 " + currency(result.listed) : result.error;
          return;
        }
      }
    } catch { return; }
    finally {
      watchedQuotes.delete(job);
    }
  }

  async function browserCollectorSetup() {
    const collector = await request("/browser-collector");
    dialog.innerHTML = `<h2>配置京东取价</h2>
      <p>${collector.online ? "专用窗口已连接。" : collector.connected ? "等待专用窗口上线。" : "尚未连接专用窗口。"}</p>
      <ol><li><a href="${api}/browser-collector/download">下载取价扩展</a>并解压，在专用 Edge 的扩展页加载解压后的目录。</li>
      <li>在该专用窗口登录自己的甄选未来和京东账号。</li>
      <li>点扩展里的「连接当前账号」，保持一个普通专用窗口打开。</li></ol>
      <footer>${button("关闭", "close")}</footer>`;
    if (!dialog.open) dialog.showModal();
  }

  async function browserScheduleForm() {
    const shop = state.shop;
    const shopName = currentShop().name;
    const path = target("/browser-schedule");
    const schedule = await request(path);
    if (state.shop !== shop || state.view !== "items") return;
    openForm("定时重采 · " + shopName,
      `<label>采集方式<select name="mode">${option("disabled", "关闭", schedule.mode)}${option("interval", "按间隔", schedule.mode)}${option("daily", "每天固定时间", schedule.mode)}</select></label>
      <div data-c-interval><label>采集间隔（分钟）<input name="interval" type="number" min="0.5" max="10080" step="0.5" value="${escape(schedule.intervalSeconds ? schedule.intervalSeconds / 60 : 30)}" required></label></div>
      <div data-c-daily><label>每日采集时间（北京时间）<input name="dailyAt" type="time" value="${escape(schedule.dailyAt || "09:00")}" required></label></div>`,
      async values => {
        const result = await request(path, "PUT", {
          mode: values.mode,
          intervalSeconds: values.mode === "interval" ? Number(values.interval) * 60 : null,
          dailyAt: values.dailyAt
        });
        return { notice: result.nextRunAt ? "定时重采已保存，计划下次采集 " + when(result.nextRunAt) : "定时重采已关闭" };
      },
      `<p>使用你已连接的专用 Edge 为本店铺重采监测中的京东竞品。专用窗口离线期间到期的任务，上线后补采一轮。</p>
      ${schedule.nextRunAt ? `<p>计划下次采集 ${escape(when(schedule.nextRunAt))}（北京时间）</p>` : ""}`);
    const form = dialog.querySelector("form");
    const mode = form.elements.namedItem("mode");
    const toggleFields = () => {
      for (const name of ["interval", "daily"]) {
        const field = form.querySelector(`[data-c-${name}]`);
        const active = mode.value === name;
        field.hidden = !active;
        field.querySelector("input").disabled = !active;
      }
    };
    mode.onchange = toggleFields;
    toggleFields();
  }

  async function clicked(event) {
    const tab = event.target.closest("[data-c-tab]");
    if (tab) { state.view = tab.dataset.cTab; await reload(); return; }
    const action = event.target.closest("[data-c-action]");
    if (!action) return;
    const item = currentItems().find(i => String(i.id) === action.dataset.id);
    const name = action.dataset.cAction;
    if (name === "close") { dialog.close(); return; }
    if (name === "open-items") {
      state.product = action.dataset.id || state.product;
      state.filter = ""; state.trendItem = "";
      state.view = "items"; await reload(); return;
    }
    if (!canEdit()) return;
    if (name === "browser-collector" || name === "browser-schedule") {
      try {
        if (name === "browser-collector") await browserCollectorSetup();
        else await browserScheduleForm();
      }
      catch (error) { if (!controller.signal.aborted) status.textContent = error.message; }
      return;
    }
    if (name === "retry-browser-quote" && item) {
      action.disabled = true;
      try {
        const collection = await request(itemPath(item.id) + "/browser-quote", "POST");
        status.textContent = browserQuoteNotice(collection);
        void watchBrowserQuote(collection.job);
      } catch (error) {
        if (!controller.signal.aborted) status.textContent = error.message;
      } finally {
        action.disabled = false;
      }
      return;
    }
    if (name.startsWith("erp")) {
      action.disabled = true;
      try { await dialog.erp(name); } finally { action.disabled = false; }
      return;
    }
    if (name === "create-product") productForm();
    if (name === "edit-product" || name === "delete-product") {
      const product = state.data.products.find(p => String(p.id) === action.dataset.id);
      if (product && name === "edit-product") productForm(product);
      if (product && name === "delete-product") deleteProduct(product);
    }
    if (name === "create-item") itemForm(currentProduct());
    if (name === "edit-item" && item) itemForm(currentProduct(), item);
    if (name === "quote" && item) openForm("录入报价 · " + item.name,
      field("页面售价（元）", "listed", "", "text", true) + field("预估到手价（元）", "estimated") +
      area("到手价适用条件", "conditions") + area("优惠活动，每行一条", "promotions") + check("已确认当前优惠活动（允许无活动）", "known", false),
      async values => { await request(itemPath(item.id) + "/quotes", "POST", { ...values, promotions: values.known || values.promotions.trim() ? values.promotions : null }); });
    if (name === "batch") openForm("批量导入竞品",
      area("每行字段用 Tab 分隔。顺序为名称、平台、SKU、链接、外部商品 ID", "rows"), async values => {
        const rows = values.rows.trim().split(/\r?\n/).filter(Boolean).map(line => {
          const [itemName, platform, sku, url, externalId] = line.split("\t");
          return { name: itemName, platform, sku, url, externalId };
        });
        const result = await request(itemPath(), "POST", { items: rows });
        const failures = result.results.filter(r => r.error);
        if (failures.length) {
          const message = "已导入 " + (rows.length - failures.length) + " 条。" +
            failures.map(f => ` 第 ${f.row} 行 ${f.error}`).join("；");
          dialog.querySelector("textarea").value = failures.map(f => Object.values(rows[f.row - 1]).join("\t")).join("\n");
          await reload();
          return message;
        }
      }, binding(currentProduct()));
    if (name === "handle" || name === "collect") {
      if (mutation) return;
      const ids = [...section.querySelectorAll("[data-c-alert]:checked")].map(el => Number(el.dataset.cAlert));
      if (name === "handle" && !ids.length) { status.textContent = "请先选择预警"; return; }
      mutation = true; action.disabled = true;
      status.textContent = name === "collect" ? "正在采集…" : "正在处理…";
      try {
        const result = await request(name === "collect" ? target(`/products/${state.product}/collect`) : target("/alerts/handle"),
          "POST", name === "collect" ? {} : { ids });
        await reload();
        status.textContent = name === "collect" ? `采集完成，已检查 ${result.count} 个竞品` : `已处理 ${result.updated} 条预警`;
      } catch (error) { status.textContent = error.message; }
      finally { mutation = false; action.disabled = false; chrome(); }
    }
  }

  async function changed(event) {
    const el = event.target;
    if (el.matches("[data-c-shop]")) { state.shop = el.value; state.product = ""; state.filter = ""; state.trendItem = ""; await reload(); }
    if (el.matches("[data-c-product]")) { state.product = el.value; state.filter = ""; state.trendItem = ""; render(); void refreshPool(); }
    if (el.matches("[data-c-days]")) { state.days = Number(el.value); await reload(); }
    if (el.matches("[data-c-date]") && el.value) { state.date = el.value; await reload(); }
    if (el.matches("[data-c-type]")) { state.type = el.value; render(); }
    if (el.matches("[data-c-trend-item]")) { state.trendItem = el.value; render(); }
    if (el.matches("[data-c-pending]")) { state.onlyPending = el.checked; render(); }
    if (el.matches("[data-c-filter]")) { state.filter = el.value; render(); }
  }
  const hideBrokenCover = event => {
    if (event.target.matches?.("[data-c-cover]")) event.target.remove();
  };
  root.addEventListener("error", hideBrokenCover, true);
  root.addEventListener("click", clicked);
  root.addEventListener("change", changed);
  root.ownerDocument.addEventListener("visibilitychange", refreshPool);
  const poolTimer = setInterval(refreshPool, 30000);
  render();
  request("/shops").then(data => {
    state.shops = data.shops;
    state.today = data.today;
    state.sourceReady = data.sourceReady;
    const linked = URLState.get("competitionShop");
    state.shop = data.shops.some(shop => String(shop.id) === linked) ? linked : String(data.shops[0]?.id || "");
    return reload();
  }).catch(error => {
    if (error.name === "AbortError") return;
    state.loading = false; render(); status.textContent = error.message;
  });
  return () => {
    controller.abort(); version++;
    clearInterval(poolTimer);
    root.ownerDocument.removeEventListener("visibilitychange", refreshPool);
    root.removeEventListener("error", hideBrokenCover, true);
    root.removeEventListener("click", clicked);
    root.removeEventListener("change", changed);
    root.innerHTML = "";
  };
}
