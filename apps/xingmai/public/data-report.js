(function () {
  const assetVersion = "bi-goods-shops-4";
  const firstArchiveDay = "2026-01-01";
  const numberFormat = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
  const moneyFormat = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });
  const percentFormat = new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 2 });
  const dateFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" });
  const timeFormat = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", hourCycle: "h23", hour: "2-digit", minute: "2-digit" });
  const ranges = ["日", "7天", "30天", "周", "月", "年", "自定义"];
  const pages = {
    overview: "渠道总览",
    shops: "渠道详情",
    goods: "商品总览"
  };
  const sections = [
    ["channels", "渠道列表"], ["groups", "店铺分组"], ["history", "经营数据"],
    ["compare", "业绩对比"], ["categories", "品类分析"], ["brands", "品牌分析"], ["hot", "热销商品"]
  ];
  const detailSections = [
    ["products", "商品详情"], ["history", "经营数据"], ["compare", "业绩对比"],
    ["categories", "品类分析"], ["area", "销售地域分析"], ["hour", "销售时段分析"]
  ];

  const fields = {
    payAmount: ["支付金额", "money"],
    orderCount: ["销售单数", "number"],
    netOrderCount: ["净销售单数", "number"],
    invalidAmount: ["无效单金额", "money"],
    refundAmount: ["退款金额", "money"],
    refundRate: ["退款率", "rate"],
    netSales: ["净销售额", "money"],
    promotionCost: ["推广花费", "money"],
    promotionRate: ["推广费比", "rate"],
    profit: ["预估利润", "money"],
    profitRate: ["大毛利率", "rate"],
    saleFee: ["销售费用", "money"],
    platformFee: ["平台费用", "money"],
    goodsCost: ["总货款成本", "money"],
    goodsCostRate: ["总货款成本占比", "rate"],
    netGoodsCost: ["净货款成本", "money"],
    netGoodsCostRate: ["净货款成本占比", "rate"],
    dropshipCount: ["代发单量", "number"],
    invalidCount: ["无效单量", "number"],
    customFee: ["自定义费用", "money"],
    materialFee: ["物料费", "money"],
    packFee: ["打包费", "money"],
    productCount: ["商品数", "number"],
    skuCount: ["销售件数", "number"],
    promoteSkuIds: ["推广 SKU", "text"],
    growthStage: ["成长阶段", "text"]
  };
  const periodFields = ["payAmount", "orderCount", "netOrderCount", "invalidAmount", "refundAmount", "refundRate", "netSales", "promotionCost", "promotionRate", "profit", "profitRate"];
  const shopFields = periodFields.concat(["saleFee", "platformFee", "goodsCost", "goodsCostRate", "netGoodsCost", "netGoodsCostRate", "dropshipCount", "invalidCount", "customFee", "materialFee", "packFee"]);
  const goodsFields = ["promoteSkuIds", "growthStage", "orderCount", "netOrderCount", "skuCount", "payAmount", "invalidAmount", "refundAmount", "refundRate", "netSales", "promotionCost", "profit"];
  const sortable = new Set(["payAmount", "orderCount", "promotionCost", "profit", "refundAmount", "skuCount"]);
  const ratioFields = { refundRate: "refundAmount", profitRate: "profit", promotionRate: "promotionCost", goodsCostRate: "goodsCost", netGoodsCostRate: "netGoodsCost" };

  function escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char]);
  }

  function format(value, type) {
    if (value == null || value === "") return "—";
    if (type === "text") return escape(value);
    if (!Number.isFinite(Number(value))) return "—";
    if (type === "money") return moneyFormat.format(value);
    if (type === "rate") return percentFormat.format(value);
    return numberFormat.format(value);
  }

  function shiftDay(ymd, offset) {
    const date = new Date(ymd + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  }

  function selectedPeriod(range, end = shiftDay(dateFormat.format(new Date()), -1)) {
    if (range === "日") return { from: end, to: end };
    const weekday = new Date(end + "T00:00:00Z").getUTCDay() || 7;
    const from = {
      "7天": shiftDay(end, -6),
      "30天": shiftDay(end, -29),
      "周": shiftDay(end, 1 - weekday),
      "月": end.slice(0, 8) + "01",
      "年": end.slice(0, 4) + "-01-01"
    };
    return { from: from[range] < firstArchiveDay ? firstArchiveDay : from[range], to: end };
  }

  async function request(path, params, signal) {
    const values = Object.fromEntries(Object.entries(params).filter(([, value]) => value != null && value !== ""));
    const json = path === "goods/catalog";
    const response = await fetch("/api/data/" + path + (json ? "" : "?" + new URLSearchParams(values)), {
      credentials: "same-origin", headers: { Accept: "application/json", ...(json ? { "Content-Type": "application/json" } : {}) },
      signal, ...(json ? { method: "POST", body: JSON.stringify(values) } : {})
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.ok) throw new Error(body?.error || "数据读取失败，请重试");
    return body;
  }

  function installStyles() {
    const href = "/data-report.css?v=" + assetVersion;
    const existing = document.querySelector('link[href^="/data-report.css"]');
    if (existing) {
      if (existing.getAttribute("href") !== href) existing.href = href;
      return;
    }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  }

  function info(message, kind = "info") {
    return '<p class="xr-message" data-kind="' + kind + '">' + escape(message) + "</p>";
  }

  function nameCell(value) {
    return '<th scope="row">' + escape(value || "—") + "</th>";
  }

  function shopName(row) {
    const id = String(row.erpShopId || ""), name = escape(row.shopName || "—");
    if (!/^\d{1,25}$/.test(id)) return name;
    return '<a class="xr-shop-link" target="_blank" rel="noopener noreferrer" href="https://mall.jd.com/index-' +
      id + '.html?from=pc">' + name + "</a>";
  }

  function productLead(row) {
    const id = escape(row.productId);
    const name = escape(row.productName || "未命名商品");
    const image = row.imageUrl
      ? '<img class="xr-product-image" src="' + escape(row.imageUrl) +
        '" alt="" width="52" height="52" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
      : "";
    return '<th scope="row"><div class="xr-product"><span class="xr-product-photo" aria-hidden="true">' + image +
      '</span><span><span class="xr-product-name">' + name + "</span>" +
      (id ? '<small>SPU ID ' + id + "</small>" : "") +
      (row.skuId ? '<small>SKU ID ' + escape(row.skuId) + "</small>" : "") +
      "</span></div></th><td>" + shopName(row) + "</td>";
  }

  function cumulative(hours) {
    let total = 0;
    return hours.map(value => {
      if (value == null) return null;
      total += value;
      return total;
    });
  }

  function chart(live) {
    const current = cumulative(live.today);
    const prior = cumulative(live.yesterday);
    const values = current.concat(prior).filter(value => value != null);
    if (!values.length) return info("星脉 ERP 暂无小时数据");
    const min = Math.min(0, ...values);
    const max = Math.max(0, ...values);
    const y = value => 112 - (value - min) * 98 / (max - min || 1);
    const x = hour => 12 + hour * 596 / 23;
    function trace(points) {
      return points.map((value, hour) => value == null ? "" :
        (hour && points[hour - 1] != null ? "L" : "M") + x(hour).toFixed(1) + "," + y(value).toFixed(1)
      ).join(" ");
    }
    const details = current.map((value, hour) =>
      value == null && prior[hour] == null ? "" : "<tr><th scope=\"row\">" + String(hour).padStart(2, "0") +
      ":00</th><td>" + format(value, "money") + "</td><td>" + format(prior[hour], "money") + "</td></tr>"
    ).join("");
    return '<div class="xr-chart"><svg viewBox="0 0 620 126" role="img" aria-label="今昨累计小时支付金额">' +
      '<path class="xr-axis" d="M12 ' + y(0).toFixed(1) + 'H608"></path><path class="xr-yesterday" d="' + trace(prior) +
      '"></path><path class="xr-today" d="' + trace(current) + '"></path></svg><div class="xr-hours"><span>00:00</span><span>12:00</span><span>23:00</span></div></div>' +
      '<details class="xr-hour-table"><summary>查看每小时金额</summary><div class="xr-scroll"><table><thead><tr><th>小时</th><th>今天累计</th><th>昨天累计</th></tr></thead><tbody>' +
      details + "</tbody></table></div></details>";
  }

  function renderLive(live) {
    if (!live.shopsWithData) return info("所选店铺暂无实时销售数据");
    return '<div class="xr-live-values"><div><span>今天支付金额</span><strong>' + format(live.todayPayAmount, "money") +
      '</strong></div><div><span>昨天支付金额</span><strong>' + format(live.yesterdayPayAmount, "money") +
      '</strong></div></div><div class="xr-legend"><span>今天</span><span>昨天</span></div>' + chart(live) +
      '<p class="xr-note">读取于 ' + escape(timeFormat.format(new Date(live.updatedAt))) +
      ' · 数据库快照覆盖 ' + live.shopsWithData + " / " + live.shopsInScope + " 家店铺。</p>";
  }


  function button(label, attrs, selected) {
    return '<button type="button" ' + attrs + (selected == null ? "" : ' aria-pressed="' + selected + '"') + ">" + escape(label) + "</button>";
  }

  function total(rows, keys) {
    const sum = key => {
      const values = rows.map(row => row[key]).filter(Number.isFinite);
      return values.length ? values.reduce((a, b) => a + b, 0) : null;
    };
    return Object.fromEntries(keys.map(key => {
      if (!ratioFields[key]) return [key, sum(key)];
      const base = sum("payAmount"), value = sum(ratioFields[key]);
      return [key, base && value !== null ? value / base : null];
    }));
  }

  function bars(series, key) {
    const values = series.flatMap(item => item.rows.map(row => row[key]).filter(Number.isFinite));
    if (!values.length) return info("暂无数据");
    const scale = Math.max(1, ...values.map(Math.abs)), signed = values.some(value => value < 0);
    const groups = series[0].rows.map((row, idx) => {
      const label = row.name ?? idx + 1;
      return '<div class="xr-bar-group"><div>' + series.map((line, i) => {
        const value = line.rows[idx]?.[key];
        return value == null ? "<span></span>" : '<span tabindex="0" aria-label="' +
          escape(label + " " + line.label + " " + format(value, fields[key][1])) +
          '" title="' + escape(label + " · " + line.label + " " + format(value, fields[key][1])) +
          '" class="xr-bar" data-series="' + i + '" data-negative="' + (value < 0) +
          '" style="--size:' + (Math.abs(value) / scale * (signed ? 45 : 92)).toFixed(2) + '%"></span>';
      }).join("") + "</div><span>" + escape(String(label).slice(0, 11)) + "</span></div>";
    });
    return '<div class="xr-bar-scroll" tabindex="0" aria-label="' + fields[key][0] + '图表">' +
      '<div class="xr-bar-chart" data-signed="' + signed + '" style="--bars:' + groups.length + '">' + groups.join("") +
      '</div></div><div class="xr-chart-keys">' + series.map((item, i) =>
        '<span data-series="' + i + '">' + escape(item.label) + "</span>").join("") + "</div>";
  }

  function exportTable(table, filename) {
    const quote = value => {
      let text = value.trim().replace(/\s+/g, " ");
      if (/^[=+@]/.test(text) || /^-[^\d]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const csv = [...table.rows].filter(row => !row.querySelector(".xr-empty"))
      .map(row => [...row.cells].map(cell => quote(cell.innerText)).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function monthOf(day, offset = 0) {
    const date = new Date(day + "T00:00:00Z");
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return date.toISOString().slice(0, 10);
  }

  function calendar(month, start, end, max) {
    const before = (new Date(month + "T00:00:00Z").getUTCDay() + 6) % 7;
    const last = Number(shiftDay(monthOf(month, 1), -1).slice(-2));
    const cells = Array.from({ length: before }, () => "<span></span>");
    for (let n = 1; n <= last; n += 1) {
      const day = month.slice(0, 8) + String(n).padStart(2, "0");
      cells.push(button(n, 'data-day="' + day + '" aria-label="' + day + '"' + (day < firstArchiveDay || day > max ? " disabled" : ""),
        day >= start && day <= (end || start)));
    }
    return '<div><h3>' + month.slice(0, 4) + " 年 " + Number(month.slice(5, 7)) +
      ' 月</h3><div class="xr-calendar">' + [..."一二三四五六日"].map(day => "<span>" + day + "</span>").join("") +
      cells.join("") + "</div></div>";
  }

  function mount(root, mode) {
    installStyles();
    const board = root.querySelector("#board") || root;
    const overview = mode === "overview", detail = mode === "shops", goods = mode === "goods";
    const title = pages[mode], tabs = overview ? sections : detailSections;
    const today = dateFormat.format(new Date());
    const yesterday = shiftDay(today, -1), year = Number(today.slice(0, 4));
    const metricKeys = detail ? ["payAmount", "platformFee", "goodsCost", "netGoodsCost", "promotionCost", "profit"] :
      ["payAmount", "orderCount", "promotionCost", "profit", "profitRate", "customFee", "refundRate", "promotionRate"];
    const s = {
      ...selectedPeriod("日", yesterday), range: "日", anchor: yesterday, section: detail ? "products" : "channels",
      shops: [], shopIds: [], tableShops: [], initializedShops: false, dimension: detail ? "sku" : "spu",
      page: 1, size: 20, productIds: [], skuIds: [], categoryIds: [], view: "list", sort: "payAmount",
      ascending: false, zero: false, profit: false, chart: "payAmount",
      years: [year - 1, year], columns: new Map(), values: {}, errors: {}, pending: new Map()
    };
    let active = true, dialog, opener, timer;
    const tables = new Map();
    board.innerHTML = '<main class="xr-report xr-bi"><header class="xr-bi-header"><div class="xr-toolbar">' +
      '<h1>' + title + '</h1>' + (detail ? button("选择店铺", 'data-pick-shops="detail"') : "") +
      '<span class="xr-spacer"></span><span data-period class="xr-note"></span></div>' +
      '<div class="xr-toolbar"><div class="xr-ranges" data-ranges></div><span class="xr-spacer"></span>' +
      button("刷新", "data-refresh") + '</div></header><div data-options></div>' +
      '<section class="xr-panel xr-overview-panel"><div class="xr-toolbar"><h2>综合指标</h2><span data-totals-count></span><div class="xr-spacer"></div>' +
      (goods ? '<label><input type="checkbox" data-dimension-toggle checked> SPU</label>' + button("卡片设置", 'data-unavailable="open"') :
        button("设定指标", 'data-columns="metrics"')) + '</div><div data-metrics aria-live="polite"></div></section>' +
      '<nav class="xr-tabs" data-tabs aria-label="分析分类"></nav><div data-filters></div><div data-list aria-live="polite"></div>' +
      '<div data-toast role="status" class="xr-toast" hidden></div><dialog class="xr-dialog" aria-labelledby="xr-title"></dialog></main>';
    const view = board.querySelector(".xr-bi");
    const $ = selector => view.querySelector(selector);
    const dialogEl = $("dialog"), list = $("[data-list]");
    const alert = (text, kind = "info") => {
      clearTimeout(timer);
      const toast = $("[data-toast]");
      toast.textContent = text;
      toast.dataset.kind = kind;
      toast.hidden = false;
      timer = setTimeout(() => { toast.hidden = true; }, 3200);
    };
    const query = extra => ({ from: s.from, to: s.to, erpShopId: detail ? s.shopIds[0] : "", ...extra });
    const cycle = () => ({ "周": "week", "月": "month", "年": "year" }[s.range] || "");
    const sorting = () => ({ sort: s.sort, direction: s.ascending ? "asc" : "desc" });

    function get(key, endpoint, params, paint, deliver) {
      s.pending.get(key)?.abort();
      const requestId = new AbortController();
      s.pending.set(key, requestId);
      delete s.errors[key];
      delete s.values[key];
      paint();
      request(endpoint, params, requestId.signal).then(data => {
        if (active && s.pending.get(key) === requestId) {
          s.values[key] = data;
          deliver?.(data);
        }
      }).catch(error => {
        if (active && s.pending.get(key) === requestId && error.name !== "AbortError") s.errors[key] = error.message;
      }).finally(() => {
        if (active && s.pending.get(key) === requestId) {
          s.pending.delete(key);
          paint();
        }
      });
    }

    function feedback(key, empty = "暂无数据") {
      if (s.pending.has(key)) return info("数据加载中…", "loading");
      if (s.errors[key]) return info(s.errors[key], "error") + button("重试", 'data-retry="' + key + '"');
      return info(empty);
    }

    function paintControls() {
      $("[data-period]").textContent = (overview ? "统计时间 " : "支付时间 ") + s.from + (s.from === s.to ? "" : " 至 " + s.to);
      $("[data-ranges]").innerHTML = ranges.slice(0, -1).map(range =>
        button(range, 'data-range="' + range + '"', s.range === range)).join("") +
        button("‹", 'data-step="-1" aria-label="上一周期"' + (s.from <= firstArchiveDay ? " disabled" : "")) +
        button("›", 'data-step="1" aria-label="下一周期"' + (s.to >= yesterday ? " disabled" : "")) +
        button("自定义", 'data-date', s.range === "自定义");
      const shop = $('[data-pick-shops="detail"]');
      if (shop) shop.textContent = s.shops.find(row => row.erpShopId === s.shopIds[0])?.shopName || "选择店铺";
      const tabsEl = $("[data-tabs]");
      tabsEl.hidden = goods;
      tabsEl.innerHTML = goods ? "" : tabs.map(([key, label]) =>
        button(label, 'data-tab="' + key + '"', s.section === key)).join("");
    }

    function paintFilters() {
      if (!goods) return;
      const filter = $("[data-filters]");
      if (!filter.innerHTML) filter.innerHTML = '<section class="xr-panel xr-filters"><div class="xr-toolbar">' +
        button("选择店铺", 'data-pick-shops="goods"') + button("选择标准类目", "data-categories") +
        '<form data-search-form><input type="search" data-goods-search placeholder="输入商品ID/SKU ID" aria-label="输入商品ID/SKU ID">' +
        '<button type="submit">查询</button>' + button("…", 'data-batch aria-label="更多商品搜索条件"') +
        '</form></div><div class="xr-toolbar"><label><input type="checkbox" data-zero> 包含零销售额</label>' +
        '<label><input type="checkbox" data-profit> 显示盈亏</label><span class="xr-note" data-id-note></span></div></section>';
      const names = s.shops.filter(shop => s.shopIds.includes(shop.erpShopId)).map(shop => shop.shopName);
      const picker = $('[data-pick-shops="goods"]');
      picker.textContent = names.length ? names[0] + (names.length > 1 ? " +" + (names.length - 1) : "") :
        !s.initializedShops ? "选择店铺" : !s.shops.length ? "暂无授权店铺" :
        s.shops.length === 1 ? s.shops[0].shopName : "全部授权店铺（" + s.shops.length + "）";
      picker.disabled = !s.initializedShops || !s.shops.length;
      $("[data-categories]").disabled = picker.disabled;
      $("[data-categories]").textContent = s.categoryIds.length ? "已选 " + s.categoryIds.length + " 个类目" : "选择标准类目";
      const count = s.productIds.length || s.skuIds.length;
      $("[data-id-note]").textContent = count ? "已应用 " + count + " 个 " + (s.skuIds.length ? "SKU ID" : "商品 ID") : "";
    }

    function paintMetrics() {
      if (goods) {
        const items = s.values.cards?.records;
        const sum = items?.some(card => card.value !== null) ? items.reduce((count, card) => count + (card.value ?? 0), 0) : null;
        const hasCards = items?.length;
        $("[data-metrics]").innerHTML = hasCards ? '<div class="xr-kpis xr-product-kpis"><div class="xr-kpi xr-primary-kpi"><span>全部</span><strong>' +
          format(sum, "number") + '</strong></div>' + items.map(card => '<div class="xr-kpi"><span>' + escape(card.name) +
          '</span><strong>' + format(card.value, "number") + "</strong>" +
          (card.description ? '<small>' + escape(card.description) + '</small>' : "") + "</div>").join("") + "</div>" :
          goodsFeedback("cards", "暂无商品指标");
        return;
      }
      const key = overview ? "overview" : detail && s.section !== "products" ? "summary" : "data";
      const data = s.values[key], values = data?.values || {};
      $("[data-totals-count]").textContent = overview && data ? "渠道 " + (data.shopCount ? 1 : 0) + " 个 · 店铺 " + data.shopCount + " 个" : "";
      const live = '<div class="xr-live-strip"><h3>实时销售指数</h3>' +
        (s.values.live ? renderLive(s.values.live.live) : feedback("live", "暂无实时销售数据")) + "</div>";
      const cards = (s.columns.get("metrics") || metricKeys).map(field => '<div class="xr-kpi"><span>' + fields[field][0] +
        "</span><strong>" + format(values[field], fields[field][1]) + "</strong></div>").join("");
      $("[data-metrics]").innerHTML = '<div class="xr-metric-grid">' + live + '<div class="xr-kpis">' + cards + '</div></div>' +
        (s.pending.has(key) || s.errors[key] ? feedback(key) : "");
    }

    function pagination(data) {
      const { page, pages: last, count } = data.pagination;
      const first = Math.max(1, Math.min(page - 2, last - 4));
      return '<div class="xr-pagination"><span>共 ' + count + ' 条</span><select data-size aria-label="每页条数">' +
        [10, 20, 50].map(size => '<option value="' + size + '"' + (s.size === size ? " selected" : "") + ">" + size + " 条/页</option>").join("") +
        '</select>' + button("上一页", 'data-page="' + (page - 1) + '"' + (page <= 1 ? " disabled" : "")) +
        Array.from({ length: Math.min(5, last) }, (_, i) => button(first + i, 'data-page="' + (first + i) + '"', page === first + i)).join("") +
        button("下一页", 'data-page="' + (page + 1) + '"' + (page >= last ? " disabled" : "")) +
        '<form data-jump><label>前往 <input type="number" name="page" min="1" max="' + last + '" value="' + page + '" aria-label="页码"> 页</label></form></div>';
    }

    function grid(id, name, labels, keys, rows, lead, options = {}) {
      const visible = s.columns.get(id) || keys;
      tables.set(id, keys);
      const headings = labels.map((label, i) => '<th scope="col">' + escape(label) + (i === 0 && options.storePicker ?
        button(s.tableShops.length ? "已筛选 " + s.tableShops.length : "筛选", 'data-pick-shops="table" aria-label="店铺筛选"') : "") + "</th>").join("");
      const headers = visible.map(key => {
        const canSort = options.sort && sortable.has(key), selected = canSort && s.sort === key;
        return '<th scope="col"' + (selected ? ' aria-sort="' + (s.ascending ? "ascending" : "descending") + '"' : "") + ">" +
          (canSort ? button(fields[key][0] + (selected ? s.ascending ? " ↑" : " ↓" : ""), 'data-sort="' + key + '"') : fields[key][0]) + "</th>";
      }).join("");
      const cells = (row, periodic) => visible.map(key => {
        const style = s.profit && key === "profit" && Number.isFinite(row[key]) ? (row[key] < 0 ? ' class="xr-loss"' : ' class="xr-gain"') : "";
        const periods = periodic && s.view === "cycle" && row.periods?.length ? '<small class="xr-period-values">' +
          row.periods.map(period => '<span>' + escape(String(period.from).slice(5, 10) || "—") + " " + format(period[key], fields[key][1]) + "</span>").join("") +
          "</small>" : "";
        return "<td" + style + ">" + format(row[key], fields[key][1]) + periods + "</td>";
      }).join("");
      const summary = options.summary ? '<tr class="xr-total"><th scope="row" colspan="' + labels.length + '">' +
        (options.summaryLabel || "汇总：全部") + "</th>" + cells(options.summary, false) + "</tr>" : "";
      const body = rows.map(row => "<tr>" + lead(row) + cells(row, options.views) + "</tr>").join("");
      const actions = options.views ? '<div class="xr-segment">' + button("列表", 'data-view="list"', s.view === "list") +
        button("周期", 'data-view="cycle"', s.view === "cycle") + (goods ? button("大图", 'data-unavailable="open"') : "") + "</div>" : "";
      return '<section class="xr-panel xr-table-panel" data-grid="' + id + '"><div class="xr-toolbar"><h2>' + escape(name) +
        '</h2><div class="xr-spacer"></div>' + actions + (goods ? button("表格操作", "data-table-actions") : "") +
        button("更多数据", 'data-columns="' + id + '"') + button("导出", "data-export" + (rows.length ? "" : " disabled")) +
        '</div><div class="xr-scroll" tabindex="0" aria-label="' + escape(name) + '"><table><thead><tr>' + headings +
        headers + "</tr></thead><tbody>" + summary + (body || '<tr><td class="xr-empty" colspan="' +
        (labels.length + visible.length) + '">暂无数据</td></tr>') + "</tbody></table></div>" + (options.footer || "") + "</section>";
    }

    function chartControls() {
      return '<div class="xr-chart-controls">' + ["payAmount", "orderCount", "promotionCost", "profit", "refundAmount"].map(key =>
        button(fields[key][0], 'data-chart="' + key + '"', key === s.chart)).join("") + "</div>";
    }

    function chartPanel(name, rows, controls = chartControls()) {
      return '<section class="xr-panel"><h2>' + name + "</h2>" + controls +
        bars([{ label: fields[s.chart][0], rows: rows.slice(0, 30) }], s.chart) + "</section>";
    }

    function comparePanel(data) {
      const selects = s.years.map((selected, index) => '<select data-year="' + index + '" aria-label="对比年份 ' + (index + 1) + '">' +
        Array.from({ length: year - 2019 }, (_, i) => 2020 + i).map(value => '<option' +
        (value === selected ? " selected" : "") + ">" + value + "</option>").join("") + "</select>").join("<span>至</span>");
      const series = data?.series?.map((rows, index) => ({
        label: String(data.years[index]), rows: Array.from({ length: 12 }, (_, i) => ({
          ...rows.find(row => Number(row.name.slice(5, 7)) === i + 1), name: i + 1 + "月"
        }))
      }));
      return '<section class="xr-panel"><div class="xr-toolbar"><h2>业绩对比</h2><span>对比年份</span>' + selects + '</div>' +
        (data ? '<p class="xr-note">展示已归档月份，历史从 ' + firstArchiveDay + ' 开始。</p>' : "") +
        (data?.series?.some(rows => rows.length) ? chartControls() + bars(series, s.chart) : feedback("data", "所选年份暂无已归档数据")) + "</section>";
    }

    function content() {
      const data = s.values.data, channels = s.values.overview;
      if (overview && s.section === "channels") {
        if (!channels) return feedback("overview");
        const ids = new Set(s.tableShops);
        const scoped = ids.size ? channels.records.filter(row => ids.has(row.erpShopId)) : channels.records;
        const ordered = [...scoped].sort((a, b) => a[s.sort] == null || b[s.sort] == null
          ? Number(a[s.sort] == null) - Number(b[s.sort] == null)
          : (s.ascending ? 1 : -1) * (a[s.sort] - b[s.sort]));
        return grid("channels", "渠道列表", ["渠道"], periodFields, channels.shopCount ? [channels.values] : [],
          () => nameCell("京东"), { summary: channels.shopCount ? channels.values : null, summaryLabel: "全渠道" }) +
          grid("stores", "店铺列表", ["店铺", "公司名称", "店铺 ID"], shopFields, ordered,
            row => '<th scope="row">' + shopName(row) + "</th><td>" + escape(row.companyName || "—") + "</td><td>" + escape(row.erpShopId) + "</td>",
            { summary: ordered.length ? ids.size ? total(scoped, shopFields) : channels.values : null,
              sort: true, views: true, storePicker: true });
      }
      if (goods) return data ? grid("catalog", "商品列表", ["商品", "店铺"], goodsFields, data.records, productLead,
        { summary: data.values, summaryLabel: "全部汇总", sort: true, views: true, footer: pagination(data) }) :
        goodsFeedback("data", "暂无数据");
      if (detail && s.section === "products") {
        const actions = '<div class="xr-toolbar">' + button("SKU", 'data-dimension="sku"', s.dimension === "sku") +
          button("SPU", 'data-dimension="spu"', s.dimension === "spu") +
          '<label><input type="checkbox" data-profit' + (s.profit ? " checked" : "") + '> 显示盈亏</label>' +
          '<span class="xr-note">多 SKU 订单会重复计数。列表最多 50 条，图表展示前 30 条。</span></div>';
        return '<section class="xr-panel"><h2>商品详情</h2>' + actions + (data ?
          bars([{ label: fields[s.sort][0], rows: data.records.slice(0, 30) }], s.sort) :
          feedback("data", s.shopIds.length ? "暂无数据" : "请选择店铺")) + "</section>" +
          (data ? grid("detail", "商品明细", ["商品", "店铺"], goodsFields, data.records, productLead,
            { summary: data.values, sort: true }) : "");
      }
      if (s.section === "compare") return comparePanel(data);
      if (!data) return feedback("data");
      if (s.section === "groups") {
        const groups = data.groups.map(group => {
          const ids = new Set(group.members.map(shop => shop.erpShopId));
          return { ...group, ...total((channels?.records || []).filter(row => ids.has(row.erpShopId)), periodFields) };
        });
        return grid("groups", "店铺分组", ["分组", "可见店铺"], periodFields, groups,
          row => nameCell(row.name) + "<td>" + escape(row.members.map(shop => shop.shopName).join("、")) + "</td>");
      }
      if (s.section === "hot") {
        const rows = data.records.map(row => ({ ...row, name: row.productName }));
        return chartPanel("热销商品", rows) + grid("hot", "热销商品明细", ["商品", "店铺"], goodsFields, rows, productLead);
      }
      const label = tabs.find(([key]) => key === s.section)[1];
      return chartPanel(label, data.records) + grid(s.section, label + "明细", [s.section === "history" ? "日期" : "名称"], periodFields,
        data.records, row => nameCell(row.name));
    }

    function paintList() {
      const positions = new Map([...list.querySelectorAll("[data-grid]")].map(panel => {
        const scroll = panel.querySelector(".xr-scroll");
        return [panel.dataset.grid, [scroll.scrollLeft, scroll.scrollTop]];
      }));
      tables.clear();
      list.innerHTML = content();
      for (const panel of list.querySelectorAll("[data-grid]")) {
        const position = positions.get(panel.dataset.grid);
        if (position) panel.querySelector(".xr-scroll").scrollTo(...position);
      }
    }

    const paint = () => { paintMetrics(); paintList(); };

    function goodsFeedback(key, empty) {
      if (!s.initializedShops) return feedback("shops", "正在读取授权店铺…");
      return s.shops.length ? feedback(key, empty) : info("当前账号暂无授权店铺");
    }

    function loadReport() {
      s.pending.get("data")?.abort();
      s.pending.delete("data");
      delete s.errors.data;
      delete s.values.data;
      if (overview && s.section === "channels" || detail && !s.shopIds.length ||
          goods && (!s.initializedShops || !s.shops.length)) { paint(); return; }
      const endpoints = {
        products: "shops/detail", groups: "overview/groups", history: "bi/history", compare: "bi/compare",
        categories: "bi/categories", brands: "bi/brands", hot: "goods/catalog"
      };
      const options = goods ? { shopIds: s.shopIds.join(","), categoryIds: s.categoryIds.join(","),
        productIds: s.productIds.join(","), skuIds: s.skuIds.join(","), includeZero: s.zero,
        page: s.page, pageSize: s.size, dimension: s.dimension, view: s.view, cycle: cycle() } :
        { page: 1, pageSize: 30, dimension: overview ? "sku" : s.dimension, yearA: s.years[0], yearB: s.years[1] };
      get("data", goods ? "goods/catalog" : endpoints[s.section], query({ ...options, ...sorting() }), paint, data => {
        if (detail && s.section === "products") s.values.summary = data;
      });
    }

    function loadOverview() {
      if (overview) get("overview", "overview/channel", query({ view: s.view, cycle: cycle() }), paint);
    }

    function loadSummary() {
      if (detail && s.section !== "products" && s.shopIds.length) {
        get("summary", "shops/detail", query({ dimension: s.dimension }), paintMetrics);
      }
    }

    function loadLive() {
      if (overview || detail && s.shopIds.length) get("live", "overview/realtime", query(), paintMetrics);
    }

    function loadCards() {
      if (goods && s.initializedShops && s.shops.length) get("cards", "goods/cards", { shopIds: s.shopIds.join(",") }, paintMetrics);
    }

    function refresh() { loadOverview(); loadSummary(); loadReport(); loadLive(); }

    function loadShops() {
      if (goods) {
        s.initializedShops = false;
        s.shops = [];
        for (const key of ["cards", "data", "tree", "shopGroups"]) {
          s.pending.get(key)?.abort();
          s.pending.delete(key);
          delete s.values[key];
          delete s.errors[key];
        }
        paintFilters();
      }
      get("shops", goods ? "goods/shops" : "overview/options", {}, () => {
        $("[data-options]").innerHTML = s.errors.shops ? feedback("shops") : "";
        if (goods) paint();
        if (dialog?.kind === "shops") paintShopResults();
      }, data => {
        s.shops = data.records;
        if (!s.initializedShops && (detail || goods)) {
          s.initializedShops = true;
          if (goods) {
            const previous = new Set(s.shopIds);
            s.shopIds = s.shops.map(shop => shop.erpShopId).filter(id => previous.has(id));
          } else if (s.shops.length) s.shopIds = [s.shops[0].erpShopId];
          refresh();
          loadCards();
        }
        paintControls();
        paintFilters();
      });
    }

    function actionFooter(primary, action, extra = "") {
      return "<footer>" + extra + '<div class="xr-spacer"></div>' + button("取消", "data-close") +
        button(primary, action + ' class="xr-primary"') + "</footer>";
    }

    function show(kind, titleText, html, context = {}, css = "") {
      if (dialogEl.open) dialogEl.close();
      opener = document.activeElement;
      dialog = { kind, ...context };
      dialogEl.className = "xr-dialog " + css;
      dialogEl.innerHTML = '<header><h2 id="xr-title">' + escape(titleText) + '</h2>' +
        button("×", 'data-close aria-label="关闭窗口"') + "</header>" + html;
      dialogEl.showModal();
    }

    function close() {
      dialog = null;
      dialogEl.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    }

    function paintDates() {
      const { month, start } = dialog;
      $("[data-calendars]").innerHTML = calendar(month, start, "", yesterday) +
        calendar(monthOf(month, 1), start, "", yesterday);
      $('[data-month="-1"]').disabled = month <= monthOf(firstArchiveDay);
      $('[data-month="1"]').disabled = month >= monthOf(yesterday);
      $("[data-date-hint]").textContent = start ? "已选 " + start + "，请选择结束日期" : "请选择开始日期";
    }

    function openDates() {
      show("date", "自定义日期", '<div class="xr-dialog-body"><div class="xr-toolbar">' +
        button("‹", 'data-month="-1" aria-label="上个月"') + '<div class="xr-spacer"></div>' +
        button("›", 'data-month="1" aria-label="下个月"') + '</div><div data-calendars class="xr-months"></div>' +
        '<p class="xr-note" data-date-hint></p></div>', { month: monthOf(s.from), start: "" }, "xr-date-dialog");
      paintDates();
    }

    function setRange(range, anchor = yesterday) {
      s.range = range;
      s.anchor = anchor;
      Object.assign(s, selectedPeriod(range, anchor));
      s.page = 1;
      paintControls();
      refresh();
    }

    function stepDate(step) {
      if (s.range === "自定义") {
        const length = (Date.parse(s.to) - Date.parse(s.from)) / 86_400_000 + 1;
        const end = shiftDay(s.to, length * step);
        const start = shiftDay(s.from, length * step);
        if (end > yesterday || start < firstArchiveDay) return;
        s.from = start;
        s.to = end;
        s.page = 1;
        paintControls();
        refresh();
        return;
      }
      const offset = { "日": 1, "7天": 7, "30天": 30, "周": 7 }[s.range];
      const end = offset ? shiftDay(s.anchor, offset * step) :
        shiftDay(monthOf(s.anchor, (s.range === "年" ? 12 : 1) * step + 1), -1);
      setRange(s.range, end > yesterday ? yesterday : end < firstArchiveDay ? firstArchiveDay : end);
    }

    function paintShopResults() {
      const keyword = $("[data-shop-search]").value.trim().toLowerCase(), { group, selected, target } = dialog;
      const source = group ? s.values.shopGroups?.groups || [] : s.shops;
      const records = source.filter(row => (group ? row.name : row.shopName).toLowerCase().includes(keyword));
      dialog.matches = records;
      const key = group ? "shopGroups" : "shops";
      $("[data-shop-results]").innerHTML = s.pending.has(key) || s.errors[key] || !records.length
        ? feedback(key, group ? "暂无分组" : "暂无店铺")
        : records.map((row, i) => group ? button(row.name, 'data-group-row="' + i + '"') : target === "detail" ?
          button(row.shopName, 'data-shop-row="' + escape(row.erpShopId) + '"', selected.has(row.erpShopId)) :
          '<label class="xr-picker-option"><input type="checkbox" data-shop-check value="' + escape(row.erpShopId) + '"' +
          (selected.has(row.erpShopId) ? " checked" : "") + ">" + escape(row.shopName) + "</label>").join("");
    }

    function showShops(target) {
      show("shops", target === "table" ? "筛选店铺" : "选择店铺", '<div class="xr-dialog-body">' +
        '<input type="search" data-shop-search placeholder="请输入店铺名称" aria-label="请输入店铺名称" autofocus>' +
        '<div class="xr-segment">' + button("店铺", 'data-shop-kind="shops"', true) + button("分组", 'data-shop-kind="groups"', false) +
        '</div><div data-shop-results class="xr-picker-results"></div></div>' +
        (target === "detail" ? "" : actionFooter("确定", "data-apply-shops", button("清空", "data-clear-shops"))),
        { target, group: false, selected: new Set(target === "table" ? s.tableShops :
          goods && !s.shopIds.length ? s.shops.map(shop => shop.erpShopId) : s.shopIds) }, "xr-picker");
      paintShopResults();
    }

    function applyShopIds(ids) {
      const { target } = dialog;
      close();
      if (target === "table") {
        s.tableShops = [...ids];
        paintList();
      } else {
        const selected = [...ids];
        s.shopIds = goods && selected.length === s.shops.length ? [] : selected;
        if (goods) {
          s.pending.get("tree")?.abort();
          s.pending.delete("tree");
          delete s.values.tree;
        }
        s.page = 1;
        paintControls();
        paintFilters();
        refresh();
        loadCards();
      }
    }

    function openColumns(id) {
      const available = id === "metrics" ? shopFields : tables.get(id);
      if (!available) return;
      const selected = s.columns.get(id) || (id === "metrics" ? metricKeys : available);
      show("columns", id === "metrics" ? "设定指标" : "更多数据", '<div class="xr-dialog-body xr-column-layout">' +
        '<div><input type="search" data-column-search placeholder="输入指标关键字" aria-label="搜索指标" autofocus>' +
        '<div data-column-list></div></div><aside><h3 data-column-count></h3><div data-column-selected></div></aside></div>' +
        actionFooter("确定", "data-apply-columns"), { id, available, selected: [...selected] }, "xr-drawer");
      paintColumns();
    }

    function paintColumns() {
      const keyword = $("[data-column-search]").value.trim().toLowerCase(), { available, selected } = dialog;
      $("[data-column-count]").textContent = "已选 " + selected.length + " / " + available.length;
      $("[data-column-list]").innerHTML = available.filter(key => fields[key][0].toLowerCase().includes(keyword)).map(key =>
        '<label class="xr-picker-option"><input type="checkbox" data-column-check value="' + key + '"' +
        (selected.includes(key) ? " checked" : "") + ">" + fields[key][0] + "</label>").join("") || info("暂无匹配指标");
      $("[data-column-selected]").innerHTML = selected.map((key, index) =>
        '<div class="xr-chosen"><span>' + fields[key][0] + '</span><div>' +
        button("↑", 'data-column-up="' + index + '" aria-label="上移 ' + fields[key][0] + '"' + (index ? "" : " disabled")) +
        button("×", 'data-column-remove="' + key + '" aria-label="移除 ' + fields[key][0] + '"') + "</div></div>").join("");
    }

    function openBatch() {
      show("batch", "商品 ID 搜索", '<div class="xr-dialog-body"><div class="xr-toolbar">' +
        '<label><input type="radio" name="id-kind" value="productIds"' + (s.skuIds.length ? "" : " checked") + '> 商品ID</label>' +
        '<label><input type="radio" name="id-kind" value="skuIds"' + (s.skuIds.length ? " checked" : "") + '> SKU ID</label></div>' +
        '<textarea data-ids rows="6" placeholder="多个 ID 换行输入，最多 50 个" aria-label="批量 ID" autofocus>' +
        escape((s.skuIds.length ? s.skuIds : s.productIds).join("\n")) + '</textarea><p data-id-error role="alert"></p></div>' +
        actionFooter("搜索", "data-search-batch", button("清空", "data-clear-batch")), {}, "xr-picker");
    }

    function search(kind, value) {
      const ids = [...new Set(value.trim().split(/[\s,，]+/).filter(Boolean))];
      if (ids.length > 50 || ids.some(id => !/^\d{1,25}$/.test(id))) {
        const message = "请输入数字 ID，一次最多查询 50 个。";
        if ($("[data-id-error]")) $("[data-id-error]").textContent = message;
        else alert(message, "error");
        return;
      }
      s.productIds = kind === "productIds" ? ids : [];
      s.skuIds = kind === "skuIds" ? ids : [];
      s.page = 1;
      if (dialogEl.open) close();
      paintFilters();
      loadReport();
    }

    function categoryLeaves(node) {
      return node.children?.length ? node.children.flatMap(categoryLeaves) : [node.id];
    }

    function paintCategories() {
      const tree = s.values.tree?.records;
      const nodes = new Map();
      const branches = rows => rows.map(node => {
        nodes.set(node.id, node);
        const check = '<label><input type="checkbox" data-category-check value="' + escape(node.id) + '">' + escape(node.name) + "</label>";
        return node.children?.length ? '<details><summary>' + check + '</summary>' + branches(node.children) + "</details>" :
          '<div class="xr-tree-leaf">' + check + "</div>";
      }).join("");
      $("[data-tree-results]").innerHTML = tree?.length ? branches(tree) : feedback("tree", "暂无类目");
      dialog.nodes = nodes;
      syncTreeChecks();
    }

    function syncTreeChecks() {
      for (const input of dialogEl.querySelectorAll("[data-category-check]")) {
        const leaves = categoryLeaves(dialog.nodes.get(input.value));
        const n = leaves.filter(key => dialog.selected.has(key)).length;
        input.checked = n === leaves.length;
        input.indeterminate = n > 0 && n < leaves.length;
      }
    }

    function openTree() {
      const selected = new Set(s.categoryIds);
      show("tree", "选择标准类目", '<div data-tree-results class="xr-dialog-body xr-picker-results"></div>' +
        actionFooter("完成", "data-apply-tree", button("清空", "data-clear-tree")), { selected }, "xr-picker");
      if (s.values.tree) paintCategories();
      else get("tree", "goods/category-tree", query({ shopIds: s.shopIds.join(",") }), () => {
        if (dialog?.kind === "tree") paintCategories();
      });
    }

    function jump(page) {
      if (Number.isInteger(page) && page >= 1 && page <= (s.values.data?.pagination?.pages || 1) && page !== s.page) {
        s.page = page;
        loadReport();
      }
    }

    const retry = {
      shops: loadShops, overview: loadOverview, live: loadLive, data: loadReport, summary: loadSummary, cards: loadCards,
      tree: () => { close(); openTree(); },
      shopGroups: () => get("shopGroups", goods ? "goods/groups" : "overview/groups", {}, () => { if (dialog?.kind === "shops") paintShopResults(); })
    };
    const clicks = {
      refresh() { loadShops(); if (!goods) refresh(); },
      retry: key => retry[key]?.(),
      range: range => setRange(range),
      step: n => stepDate(Number(n)),
      date: openDates,
      month: n => { dialog.month = monthOf(dialog.month, Number(n)); paintDates(); },
      day: day => {
        if (!dialog.start) {
          dialog.start = day;
          paintDates();
          $('[data-day="' + day + '"]')?.focus();
          return;
        }
        [s.from, s.to] = [dialog.start, day].sort();
        s.range = "自定义";
        s.page = 1;
        close();
        paintControls();
        refresh();
      },
      tab: key => {
        if (key === "area" || key === "hour") { alert("功能暂未开发"); return; }
        if (key === s.section) return;
        s.section = key;
        s.chart = key === "history" ? "promotionCost" : "payAmount";
        paintControls();
        $('[data-tab="' + key + '"]')?.focus({ preventScroll: true });
        loadSummary();
        loadReport();
      },
      pickShops: showShops,
      shopKind: key => {
        dialog.group = key === "groups";
        for (const button of dialogEl.querySelectorAll("[data-shop-kind]")) {
          button.setAttribute("aria-pressed", String(button.dataset.shopKind === key));
        }
        if (dialog.group && !s.values.shopGroups) retry.shopGroups();
        else paintShopResults();
      },
      shopRow: id => applyShopIds([id]),
      groupRow: index => {
        const ids = dialog.matches[Number(index)].members.map(row => row.erpShopId);
        if (dialog.target === "detail") { if (ids.length) applyShopIds([ids[0]]); return; }
        ids.forEach(id => dialog.selected.add(id));
        clicks.shopKind("shops");
      },
      applyShops: () => applyShopIds(dialog.selected),
      clearShops: () => { dialog.selected.clear(); paintShopResults(); },
      columns: openColumns,
      applyColumns: () => { s.columns.set(dialog.id, [...dialog.selected]); close(); paint(); },
      columnUp: index => {
        const i = Number(index), selected = dialog.selected;
        [selected[i - 1], selected[i]] = [selected[i], selected[i - 1]];
        paintColumns();
      },
      columnRemove: key => { dialog.selected = dialog.selected.filter(item => item !== key); paintColumns(); },
      categories: openTree,
      clearTree: () => { dialog.selected.clear(); syncTreeChecks(); },
      applyTree: () => { s.categoryIds = [...dialog.selected]; s.page = 1; close(); paintFilters(); loadReport(); },
      batch: openBatch,
      searchBatch: () => search($('[name="id-kind"]:checked').value, $("[data-ids]").value),
      clearBatch: () => { $("[data-goods-search]").value = ""; search("productIds", ""); },
      chart: key => { s.chart = key; paintList(); $('[data-chart="' + key + '"]')?.focus({ preventScroll: true }); },
      sort: key => {
        s.ascending = s.sort === key && !s.ascending;
        s.sort = key;
        s.page = 1;
        if (overview) { paintList(); $('[data-sort="' + key + '"]')?.focus({ preventScroll: true }); }
        else loadReport();
      },
      view: key => {
        if (s.view === key) return;
        s.view = key;
        s.page = 1;
        if (overview) loadOverview();
        else loadReport();
      },
      dimension: dimension => { if (s.dimension !== dimension) { s.dimension = dimension; loadReport(); } },
      page: page => jump(Number(page)),
      export: (_, button) => {
        exportTable(button.closest("[data-grid]").querySelector("table"), title + "_" + s.from + "_" + s.to);
        alert("已生成当前表格的 CSV 文件");
      },
      tableActions: () => show("actions", "表格操作", '<div class="xr-dialog-body xr-table-actions">' +
        ["修改成长阶段", "批量打标", "设置跟进", "设置目标"].map(label => button(label, 'data-unavailable="write"')).join("") + "</div>", {}, "xr-picker"),
      unavailable: kind => {
        if (dialogEl.open) close();
        alert(kind === "write" ? "当前页面未接入此操作" : detail ? "功能暂未开发" : "功能暂未开放");
      },
      close
    };

    view.addEventListener("click", event => {
      const control = event.target.closest("button");
      if (!control || control.disabled || control.type === "submit") return;
      const key = Object.keys(control.dataset).find(name => Object.hasOwn(clicks, name));
      if (key) clicks[key](control.dataset[key], control);
    });
    view.addEventListener("input", event => {
      if (event.target.matches("[data-shop-search]")) paintShopResults();
      if (event.target.matches("[data-column-search]")) paintColumns();
    });
    view.addEventListener("change", event => {
      const control = event.target, d = control.dataset;
      if (d.shopCheck !== undefined) {
        if (control.checked) dialog.selected.add(control.value);
        else dialog.selected.delete(control.value);
      } else if (d.columnCheck !== undefined) {
        dialog.selected = control.checked ? [...dialog.selected, control.value] : dialog.selected.filter(key => key !== control.value);
        paintColumns();
        $('[data-column-check][value="' + control.value + '"]')?.focus();
      } else if (d.categoryCheck !== undefined) {
        for (const key of categoryLeaves(dialog.nodes.get(control.value))) {
          if (control.checked) dialog.selected.add(key);
          else dialog.selected.delete(key);
        }
        syncTreeChecks();
      } else if (d.dimensionToggle !== undefined || d.zero !== undefined || d.size !== undefined) {
        if (d.dimensionToggle !== undefined) s.dimension = control.checked ? "spu" : "sku";
        if (d.zero !== undefined) s.zero = control.checked;
        if (d.size !== undefined) s.size = Number(control.value);
        s.page = 1;
        loadReport();
      } else if (d.year !== undefined) {
        s.years[Number(d.year)] = Number(control.value);
        loadReport();
      } else if (d.profit !== undefined) {
        s.profit = control.checked;
        paintList();
      }
    });
    view.addEventListener("submit", event => {
      event.preventDefault();
      if (event.target.matches("[data-search-form]")) {
        const value = $("[data-goods-search]").value.trim();
        if (value) search(s.dimension === "sku" ? "skuIds" : "productIds", value);
      } else if (event.target.matches("[data-jump]")) {
        jump(Number(event.target.elements.page.value));
      }
    });
    view.addEventListener("error", event => {
      if (event.target.matches?.(".xr-product-image")) event.target.hidden = true;
    }, true);
    dialogEl.addEventListener("cancel", event => { event.preventDefault(); close(); });
    dialogEl.addEventListener("click", event => {
      if (event.target !== dialogEl) return;
      const box = dialogEl.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
    });

    paintControls();
    paintFilters();
    loadShops();
    refresh();
    return function unmount() {
      active = false;
      clearTimeout(timer);
      for (const connection of s.pending.values()) connection.abort();
      s.pending.clear();
      if (dialogEl.open) dialogEl.close();
      if (board.contains(view)) view.remove();
    };
  }

  window.XmDataReport = { mount, version: assetVersion };
})();
