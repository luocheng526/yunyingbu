const VIEWS = { marketInsight: "市场洞察", marketCap: "市场大盘分析" };
const RANKS = { product: "商品排行榜", shop: "店铺排行榜", brand: "品牌排行榜" };
const PLATFORMS = { TX: "淘系", DY: "抖音", DYNEW: "抖音", PDD: "拼多多" };
const METRICS = { gmv: "销售额", gmvqj2: "销售额(区间)", payCount: "支付人数", zfrsqj2: "支付人数(区间)", unitPrice: "客单价" };
const labels = { gmv: "销售额", gmvYoy: "销售额同比", buyerCount: "支付买家数", buyerYoy: "支付买家数同比", gmvGrow: "销售额环比", unitPrice: "客单价", buyerCountRatio: "支付人数占比", gmvRatio: "销售额占比", gmvqj2: "销售额(区间)", payCount: "支付人数" };
const rankingFields = {
  product: ["gmv", "gmvGrow", "gmvqj2", "gmvRatio", "buyerCount", "unitPrice"],
  shop: ["gmv", "gmvqj2", "gmvRatio", "gmvYoy", "gmvGrow", "buyerCount", "unitPrice"],
  brand: ["gmv", "gmvRatio", "buyerCountRatio", "gmvYoy", "gmvGrow", "unitPrice"]
};
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const list = value => Array.isArray(value) ? value : [];
const ARCHIVE_FROM = "2024-01";
const ARCHIVE_TO = "2026-11";

function offsetMonth(month, offset) {
  const date = new Date(month + "-01T12:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

function display(value, column = "") {
  if (Array.isArray(value)) return value.map(part => display(part, column)).join(" ~ ");
  if (value === null || value === undefined || value === "" || typeof value === "object") return "—";
  if (typeof value !== "number") return String(value);
  if (/占比|同比|环比|转化率/.test(column)) return (value * 100).toLocaleString("zh-CN", { maximumFractionDigits: 2 }) + "%";
  return value.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
}

function measure(value) {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return null;
  const match = value.replace(/,/g, "").trim().match(/^(-?\+?[\d.]+)\s*(亿|万|%)?$/);
  if (!match) return null;
  const number = Number(match[1]) * ({ 亿: 1e8, 万: 1e4, "%": 0.01 }[match[2]] || 1);
  return Number.isFinite(number) ? number : null;
}

function category(row, fallbackName) {
  const id = String(row.cateId ?? row.categoryId ?? row.id ?? row.value ?? "");
  const name = row.cateName ?? row.categoryName ?? row.name ?? row.label ?? fallbackName;
  const leaf = row.yz === "Y" || row.isLeaf === true || row.leaf === true;
  return /^\d{1,24}$/.test(id) && typeof name === "string" && name ? { id, name, leaf } : null;
}

function rowsFrom(data) {
  if (Array.isArray(data)) return data;
  return list(data?.columnData ?? data?.constituteList ?? data?.categoryList ?? data?.dataList ?? data?.list ?? data?.rows ?? data?.records);
}

function rankRows(data, rank) {
  const keys = { product: ["goodsList", "goodList", "productList"], shop: ["shopList", "storeList"], brand: ["brandList"] }[rank];
  const rows = rowsFrom(data);
  if (rows.length) return rows;
  return keys.map(key => data?.[key]).find(Array.isArray) || [];
}

function columnsFrom(data, cap, rank, rows) {
  if (cap || rank) {
    const remote = list(data?.columnInfo).flatMap(col => {
      const key = col.columnKey ?? col.prop;
      const label = col.columnName ?? col.label;
      return typeof key === "string" && typeof label === "string" && !["index", "rank", "secondName", "name", "cateName", "fullCateName", "goods", "goodsName", "shop", "shopName", "brand", "brandName", "salesTrend", "category"].includes(key) && rows.some(row => Object.hasOwn(row, key) && (typeof row[key] !== "object" || Array.isArray(row[key])))
        ? [{ key, label }] : [];
    });
    if (remote.length) return [...new Map(remote.map(col => [col.key, col])).values()];
  }
  return (rankingFields[rank] || []).filter(key => rows.some(row => Object.hasOwn(row, key))).map(key => ({ key, label: labels[key] }));
}

function platformOptions(data) {
  const entries = rowsFrom(data).map(row => typeof row === "string" ? row : row.platform ?? row.channel ?? row.code ?? row.value ?? row.pluginChannel ?? row.channelCode);
  return [...new Set(entries)].filter(key => Object.hasOwn(PLATFORMS, key));
}

function rowTitle(row, rank, cap) {
  if (cap) return row.name ?? row.cateName ?? row.fullCateName ?? "—";
  if (rank === "shop") return row.shopName ?? row.name ?? row.title ?? "—";
  if (rank === "brand") return row.brandName ?? row.name ?? "—";
  return row.goodsName ?? row.goodsTitle ?? row.title ?? row.name ?? "—";
}

function options(items, value) {
  return (Array.isArray(items) ? items : Object.entries(items)).map(([key, name]) => '<option value="' + esc(key) + '"' + (value === key ? " selected" : "") + ">" + esc(name) + "</option>").join("");
}

function button(action, text, attrs = "") {
  return '<button type="button" data-market="' + action + '"' + attrs + ">" + esc(text) + "</button>";
}

export function mountMarket(root, { openConnection } = {}) {
  const defaultMonth = ARCHIVE_TO;
  let view = "marketInsight", platform = "TX", platforms = ["TX"], path = [], levels = [];
  let month = defaultMonth, duration = "12", metric = "gmv", rank = "", data = null, error = "", connection = false;
  let page = 1, pageSize = 25, search = "", filterKey = "", min = "", max = "", sort = null;
  let columns = [], selections = null, draft = null, detail = null, trend = null, busy = false, live = true, activeRequest;
  let run = 0;
  let keywordRequest;
  let coverage = null, coverageMessage = "";

  if (!document.getElementById("bound-market-css")) {
    const style = document.createElement("link");
    style.id = "bound-market-css";
    style.rel = "stylesheet";
    style.href = "/api/bound/market/style.css";
    document.head.append(style);
  }

  const selected = () => path.at(-1);
  const cap = () => view === "marketCap";
  const distribution = () => !cap() && !rank;
  const scope = () => ({ view, platform, ...(selected() ? { category: selected().id, level: String(path.length) } : {}) });

  async function request(report, params, signal) {
    const query = new URLSearchParams({ report, ...scope(), ...params });
    const response = await fetch("/api/bound/market/report?" + query, { signal, cache: "no-store" });
    const content = await response.json();
    if (!response.ok || response.status === 202) throw Object.assign(Error(content.error || "读取报告失败，请重试。"), { connection: content.connection });
    if (report === "cap" && monthPattern.test(content.month)) month = content.month;
    return content.data;
  }

  async function readCoverage() {
    try {
      const response = await fetch("/api/bound/market/archive-status", { cache: "no-store" });
      if (!response.ok) return;
      coverage = await response.json();
      if (live && !detail && !draft && (!root.contains(document.activeElement) || document.activeElement?.dataset?.market === "refresh-archive")) paint();
    } catch { /* Report viewing is independent of the archive status query. */ }
  }

  function start() {
    activeRequest?.abort();
    keywordRequest?.abort();
    activeRequest = new AbortController();
    const version = ++run;
    return { signal: activeRequest.signal, current: () => live && version === run };
  }

  async function load({ resetScope = false, refreshMonth = false } = {}) {
    const job = start();
    busy = true;
    error = "";
    connection = false;
    data = null;
    detail = null;
    draft = null;
    paint();
    try {
      if (resetScope) {
        levels = [];
        path = [];
        const enabled = await request("platforms", {}, job.signal);
        if (!job.current()) return;
        platforms = platformOptions(enabled);
        if (!platforms.length) { error = "当前连接的边界账号没有可归档的市场平台。"; return; }
        if (!platforms.includes(platform)) platform = platforms[0];
        const roots = await request("categories", { category: "0" }, job.signal);
        if (!job.current()) return;
        levels = [rowsFrom(roots).map(category).filter(Boolean)];
        path = cap() && levels[0].length ? [levels[0][0]] : [];
      }
      if (cap() && !selected()) return;
      if (!cap() && !selected() && rank) return;
      if (refreshMonth && !cap()) {
        const latest = await request("latest", rank ? { rank } : {}, job.signal);
        if (!job.current()) return;
        const latestMonth = rank ? latest?.competeMonth ?? latest?.month : latest?.month;
        month = monthPattern.test(latestMonth) ? latestMonth : defaultMonth;
        if (!rank) duration = latest?.duration === "1" ? "1" : "12";
      }
      const kind = cap() ? "cap" : rank ? "ranking" : "distribution";
      const params = cap() ? (refreshMonth ? {} : { month })
        : rank ? { rank, month } : { startMonth: offsetMonth(month, 1 - Number(duration)), month };
      const result = await request(kind, params, job.signal);
      if (!job.current()) return;
      data = result;
      if (cap() && monthPattern.test(data?.month)) month = data.month;
      const rows = cap() ? rowsFrom(data) : rank ? rankRows(data, rank) : [];
      columns = columnsFrom(data, cap(), rank, rows);
      if (selections) selections = selections.filter(key => columns.some(col => col.key === key));
      if (refreshMonth || resetScope) page = 1;
    } catch (failure) {
      if (job.current()) { error = failure.message; connection = failure.connection; }
    } finally {
      if (job.current()) { busy = false; paint(); }
    }
  }

  async function selectCategory(id, level, explicit) {
    const found = explicit || levels[level]?.find(item => item.id === id);
    path = [...path.slice(0, level), ...(found ? [found] : [])];
    levels = levels.slice(0, level + 1);
    page = 1;
    const job = start();
    if (found && !found.leaf) {
      busy = true;
      data = null;
      paint();
      try {
        const children = await request("categories", { category: found.id }, job.signal);
        if (!job.current()) return;
        const choices = rowsFrom(children).map(category).filter(row => row && row.id !== found.id);
        if (choices.length) levels.push(choices);
      } catch (failure) {
        if (!job.current()) return;
        if (failure.connection) { busy = false; error = failure.message; connection = true; paint(); return; }
      }
    }
    if (job.current()) await load({ refreshMonth: Boolean(rank) });
  }

  function tableRows() {
    const rows = cap() || distribution() ? rowsFrom(data) : rankRows(data, rank);
    const needle = search.trim().toLowerCase();
    const filtered = rows.filter(row => {
      if (needle && ![rowTitle(row, rank, cap()), row.cateName, row.secondName, row.shopName, row.goodsId, row.productId].some(value => String(value ?? "").toLowerCase().includes(needle))) return false;
      if (!filterKey || (!min && !max)) return true;
      const value = measure(row[filterKey]);
      return value !== null && (!min || value >= Number(min)) && (!max || value <= Number(max));
    });
    if (sort) filtered.sort((a,b) => {
      const first = measure(a[sort.key]), second = measure(b[sort.key]);
      return first === null ? (second === null ? 0 : 1) : second === null ? -1 : (first - second) * sort.dir;
    });
    return filtered;
  }

  function filterForm() {
    return '<form class="bm-filter" data-market-form><label>搜索<input name="search" value="' + esc(search) + '" placeholder="' + (cap() ? "二级类目或叶子类目" : "名称或商品 ID") +
      '"></label><label>指标<select name="filterKey"><option value="">全部</option>' + options(Object.fromEntries(columns.map(col => [col.key,col.label])), filterKey) + '</select></label>' +
      '<label>最小值<input name="min" type="number" step="any" value="' + esc(min) + '"></label><label>最大值<input name="max" type="number" step="any" value="' + esc(max) + '"></label>' +
      '<button type="submit">筛选</button>' + button("clear", "清空") + "</form>";
  }

  function configDialog() {
    if (!draft) return "";
    return '<dialog aria-label="选择报表指标" data-market-dialog><h2>选择报表指标</h2><p>已选 ' + draft.length + ' 项</p><div class="bm-metrics">' +
      columns.map(col => '<label><input type="checkbox" data-market="column" value="' + esc(col.key) + '"' + (draft.includes(col.key) ? " checked" : "") + '> ' + esc(col.label) + '</label>').join("") +
      '</div><div class="bm-dialog-actions">' + button("restore", "恢复默认") + button("cancel", "取消") + button("confirm", "确定") + "</div></dialog>";
  }

  function trendDialog() {
    if (!detail) return "";
    if (detail.kind === "keywords") return keywordDialog();
    const points = rowsFrom(trend?.data ?? trend).flatMap(row => {
      const value = measure(row[detail.metric]);
      return row.month && value !== null ? [{ month: row.month, value }] : [];
    }).slice(-18);
    const high = Math.max(1, ...points.map(point => point.value));
    const chart = points.length ? '<ol class="bm-chart">' + points.map(point => '<li><span>' + esc(point.month) + '</span><meter min="0" max="' + high + '" value="' + Math.max(0,point.value) + '"></meter><strong>' + esc(display(point.value)) + "</strong></li>").join("") + "</ol>" : "";
    return '<dialog aria-label="类目走势" data-market-dialog><h2>类目走势 · ' + esc(detail.name) + '</h2><label>指标<select data-market="trend-metric">' + options(METRICS, detail.metric) + '</select></label>' +
      (detail.loading ? '<p role="status">正在读取类目走势…</p>' : detail.error ? '<p role="alert">' + esc(detail.error) + '</p>' : chart || '<p>该指标暂无走势数据。</p>') +
      '<div class="bm-dialog-actions">' + button("close-trend", "关闭") + '</div></dialog>';
  }

  function keywordDialog() {
    const words = rowsFrom(trend).map(row => ({
      word: row.ssc ?? row.keyword ?? row.searchWord ?? row.word ?? row.gjc ?? row.name,
      score: measure(row.ssrq ?? row.score)
    })).filter(row => row.word).sort((a,b) => (b.score ?? 0) - (a.score ?? 0)).slice(0,50);
    return '<dialog aria-label="关键词云" data-market-dialog><h2>关键词云 · ' + esc(detail.name) + '</h2><p>统计月份 ' + esc(detail.month) + '</p>' +
      (detail.loading ? '<p role="status">正在读取关键词…</p>' : detail.error ? '<p role="alert">' + esc(detail.error) + '</p>' :
      words.length ? '<ul class="bm-keywords">' + words.map(row => '<li>' + esc(row.word) + (row.score === null ? "" : '<small> ' + esc(display(row.score)) + '</small>') + '</li>').join("") + '</ul>' : '<p>该类目和期间暂无关键词。</p>') +
      '<div class="bm-dialog-actions">' + button("close-trend","关闭") + '</div></dialog>';
  }

  function showDistribution() {
    const yoy = metric === "gmv" ? "gmvYoy" : "buyerYoy";
    const rows = visibleRows();
    const high = Math.max(1, ...rows.map(row => measure(row[metric]) || 0));
    return '<div class="bm-section-head"><h2>类目分布 <small>' + rows.length + ' 个类目</small></h2><div class="bm-segment" aria-label="类目分布指标">' + button("metric-gmv","销售额",' aria-pressed="' + (metric === "gmv") + '"') + button("metric-buyers","支付买家数",' aria-pressed="' + (metric === "buyerCount") + '"') + '</div></div>' +
      (rows.length ? '<ol class="bm-categories">' + rows.map((row,i) => {
        const item = category(row);
        const amount = measure(row[metric]);
        return '<li><div><strong>' + esc(item.name) + '</strong><span>' + esc(display(row[metric], labels[metric])) + '</span><span aria-label="' + labels[yoy] + '">' + esc(display(row[yoy], labels[yoy])) + '</span></div>' +
          (amount === null ? "" : '<meter aria-label="' + labels[metric] + '" min="0" max="' + high + '" value="' + amount + '"></meter>') + '<div class="bm-card-actions">' +
          (item.leaf || item.id === selected()?.id ? "" : button("drill","查看子类目",' data-row="' + i + '"')) +
          (platform === "TX" ? '<a href="https://hejun.ecbis.cn/workTable/DemandInsight?categoryId=' + item.id + '&amp;from=marketInsight&amp;platform=TX" target="_blank" rel="noopener noreferrer">原站需求分析</a>' : "") +
          (platform === "TX" ? button("rank","排行榜",' data-row="' + i + '"') : "") + '</div></li>';
      }).join("") + "</ol>" : '<p class="bm-empty">该类目和期间暂无数据。</p>');
  }

  function visibleRows() {
    return tableRows().filter(row => category(row)).sort((a,b) => (measure(b[metric]) ?? -1) - (measure(a[metric]) ?? -1));
  }

  function renderTable() {
    const showing = columns.filter(col => !selections || selections.includes(col.key));
    const rows = tableRows(), lastPage = Math.max(1, Math.ceil(rows.length / pageSize));
    const start = (page - 1) * pageSize;
    const head = showing.map(col => '<th scope="col" aria-sort="' + (sort?.key === col.key ? sort.dir === 1 ? "ascending" : "descending" : "none") + '">' + button("sort", col.label, ' data-key="' + esc(col.key) + '"') + '</th>').join("");
    return '<div class="bm-section-head"><h2>' + (cap() ? "细分类目" : esc(RANKS[rank])) + '</h2>' + (columns.length ? button("columns","选择指标") : "") + '</div>' + filterForm() +
      (rows.length ? '<div class="bm-table" tabindex="0"><table><thead><tr><th scope="col">' + (cap() ? "序号" : "排名") + '</th>' +
        (cap() ? '<th scope="col">二级类目</th><th scope="col">叶子类目</th><th scope="col">类目走势</th><th scope="col">关键词</th><th scope="col">竞争分析</th>' : '<th scope="col">' + ({product:"商品",shop:"店铺",brand:"品牌"}[rank]) + '</th>' +
        (rank === "product" ? '<th scope="col">店铺</th>' : '')) + head + '</tr></thead><tbody>' + rows.slice(start,start+pageSize).map((row,i) => '<tr><td>' +
        esc(row.rank ?? row.index ?? start+i+1) + '</td>' + (cap() ? '<td>' + esc(row.secondName ?? "—") + '</td><th scope="row">' +
        esc(rowTitle(row,rank,true)) + '</th><td>' + (category(row) || row.leafId ? button("trend","查看",' data-index="' + (start+i) + '"') : '—') + '</td><td>' + (platform === "TX" && category(row) ? button("keywords","关键词云",' data-index="' + (start+i) + '"') : '—') + '</td><td><a href="https://hejun.ecbis.cn/workTable/marketCompetition" target="_blank" rel="noopener noreferrer">原站竞争分析</a></td>' :
        '<th scope="row">' + esc(rowTitle(row,rank,false)) + (row.goodsId ? '<small>' + esc(row.goodsId) + '</small>' : '') + '</th>' +
        (rank === 'product' ? '<td>' + esc(row.shopName ?? "—") + '</td>' : '')) +
        showing.map(col => '<td>' + esc(display(row[col.key], col.label)) + '</td>').join("") + '</tr>').join("") + '</tbody></table></div>' :
        '<p class="bm-empty">' + (search || min || max ? "没有符合筛选条件的结果。" : "该类目和期间暂无数据。") + '</p>') +
      '<div class="bm-pager"><span>共 ' + rows.length + ' 条</span><label>每页<select data-market="page-size">' + options({25:"25",50:"50",100:"100"}, String(pageSize)) + '</select></label>' +
      button("previous","上一页",page <= 1 ? " disabled" : "") + '<label>页码<input type="number" min="1" max="' + lastPage + '" value="' + page + '" data-market="page-number"> / ' + lastPage + '</label>' +
      button("next","下一页",page >= lastPage ? " disabled" : "") + '</div>';
  }

  function archiveSummary() {
    const records = list(coverage?.coverage).filter(row => row.view === view && row.month === month);
    const count = status => records.filter(row => status.includes(row.status)).reduce((sum, row) => sum + row.total, 0);
    const saved = count(["ready", "empty"]), total = count(["ready", "empty", "pending", "failed", "unavailable"]);
    const missing = count(["failed", "unavailable"]);
    return '<div class="bm-archive"><span>本库归档 · 2024-01 至 2026-11' +
      (coverage ? ' · 本月 ' + (total ? saved + '/' + total + ' 项已核验' : '尚未建立采集清单') +
        (missing ? ' · ' + missing + ' 项不可用或待重试' : '') : '') +
      '</span>' + button("refresh-archive", "刷新进度") + (count(["failed"]) && coverage?.connected ? button("retry-archive", "重试失败项") : "") +
      (coverageMessage ? '<span role="status">' + esc(coverageMessage) + '</span>' : "") + '</div>';
  }

  function paint() {
    if (!live) return;
    const current = root.querySelector("dialog[open]");
    if (current) current.close();
    const tab = (key, name) => button("view-" + key, name, ' aria-pressed="' + (key === view) + '"');
    const selectors = levels.map((level, index) => '<label>' + (index + 1) + '级类目 <select data-market="category" data-level="' + index + '"><option value="">' +
      (index === 0 && !cap() ? "全部类目" : "请选择") + '</option>' + options(level.map(item => [item.id,item.name]), path[index]?.id) + '</select></label>').join("");
    const rankTabs = !cap() && rank ? '<div class="bm-segment">' + button("distribution","类目分布") +
      Object.entries(RANKS).map(([key,label]) => button("rank-" + key,label,' aria-pressed="' + (key === rank) + '"')).join("") + '</div>' : "";
    root.innerHTML = '<header class="bm-head"><h1>边界市场分析</h1><div class="bm-segment" aria-label="市场报告">' + Object.entries(VIEWS).map(([key,name]) => tab(key,name)).join("") + '</div></header>' +
      '<section class="bm-panel"><div class="bm-controls"><label>平台<select data-market="platform">' + options(Object.fromEntries(platforms.map(key => [key,PLATFORMS[key]])),platform) + '</select></label>' +
      selectors + (distribution() ? '<label>统计周期<select data-market="duration">' + options(Object.entries({1:"单月",3:"最近3个月",6:"最近半年",12:"最近1年"}).filter(([key]) => offsetMonth(month, 1 - Number(key)) >= ARCHIVE_FROM),duration) + '</select></label>' : '') +
      '<label>截至月份<input type="month" data-market="month" value="' + esc(month) + '" min="' + ARCHIVE_FROM + '" max="' + ARCHIVE_TO + '"></label>' + rankTabs + '</div>' + archiveSummary() +
      (busy ? '<p class="bm-empty" role="status">正在读取边界 BI 数据…</p>' : error ? '<div class="bm-empty" role="alert"><p>' + esc(error) + '</p>' +
      (connection ? button("connect","连接旧站") : "") + button("retry","重试") + '</div>' : cap() && !selected() ? '<p class="bm-empty">请选择类目。</p>' :
        distribution() ? showDistribution() : renderTable()) + '</section>' + configDialog() + trendDialog();
    root.querySelector("[data-market-dialog]")?.showModal();
  }

  async function showTrend(row) {
    if (!row) return;
    const item = category(row);
    const categoryId = String((platform === "TX" ? row.categoryId : row.cateId) ?? row.leafId ?? item?.id ?? "");
    if (!/^\d{1,24}$/.test(categoryId)) return;
    detail = { name: rowTitle(row,rank,true), metric:"gmv", loading:true };
    trend = null;
    const record = detail;
    paint();
    try { trend = await request("trend", { category:categoryId, month, level:String(Math.min(path.length+1,5)) }, activeRequest.signal); }
    catch (failure) { record.error = failure.message; }
    finally {
      record.loading = false;
      if (detail === record) paint();
    }
  }

  async function loadKeywords() {
    keywordRequest?.abort();
    keywordRequest = new AbortController();
    const { signal } = keywordRequest, record = detail;
    record.loading = true;
    record.error = "";
    trend = null;
    paint();
    try {
      const result = await request("keywords", { category:record.category, month:record.month, period:"month" }, signal);
      if (!signal.aborted && detail === record) trend = result;
    } catch (failure) {
      if (!signal.aborted && detail === record) record.error = failure.message;
    } finally {
      if (!signal.aborted && detail === record) { record.loading = false; paint(); }
    }
  }

  function onClick(event) {
    const node = event.target.closest("button[data-market]");
    if (!node) return;
    const action = node.dataset.market;
    if (action.startsWith("view-")) {
      const nextView = action.slice(5);
      if (nextView === view) return;
      view = nextView;
      page = 1; search = filterKey = min = max = rank = ""; selections = sort = null;
      month = defaultMonth;
      load({ resetScope:true, refreshMonth:true });
    } else if (action === "connect") {
      openConnection?.();
    } else if (action === "retry" || action === "refresh-archive") {
      load({ resetScope: !levels.length, refreshMonth: !levels.length });
      readCoverage();
    } else if (action === "retry-archive") {
      fetch("/api/bound/market/archive-retry", { method:"POST", headers:{"Content-Type":"application/json"}, body:"{}" })
        .then(async response => {
          const result = await response.json();
          coverageMessage = response.ok ? "已重新排队 " + result.queued + " 项。" : result.error;
        }).catch(() => { coverageMessage = "暂时无法重试归档。"; }).finally(() => { paint(); readCoverage(); });
    } else if (action === "metric-gmv" || action === "metric-buyers") {
      metric = action === "metric-gmv" ? "gmv" : "buyerCount"; paint();
    } else if (action === "drill" || action === "rank") {
      const item = category(visibleRows()[Number(node.dataset.row)] || {});
      if (!item) return;
      if (action === "rank") { rank = "product"; page = 1; selections = sort = null; }
      selectCategory(item.id, item.id === selected()?.id ? path.length-1 : path.length, item);
    } else if (action === "distribution" || action.startsWith("rank-")) {
      rank = action === "distribution" ? "" : action.slice(5);
      page = 1; search = filterKey = min = max = ""; selections = sort = null; load();
    } else if (action === "sort") {
      const key = node.dataset.key;
      sort = { key, dir: sort?.key === key ? -sort.dir : -1 }; page = 1; paint();
    } else if (action === "next" || action === "previous") {
      page += action === "next" ? 1 : -1; paint();
    } else if (action === "clear") {
      search = filterKey = min = max = ""; page = 1; paint();
    } else if (action === "columns" || action === "restore") {
      draft = action === "restore" ? columns.map(c => c.key) : [...(selections || columns.map(c => c.key))]; paint();
    } else if (action === "cancel" || action === "confirm") {
      if (action === "confirm") selections = draft;
      draft = null; paint();
    } else if (action === "trend") {
      showTrend(tableRows()[Number(node.dataset.index)]);
    } else if (action === "keywords") {
      const row = tableRows()[Number(node.dataset.index)];
      const item = row && category(row, row.secondName);
      if (!item) return;
      detail = { kind:"keywords", name:rowTitle(row,rank,true), category:item.id, month };
      loadKeywords();
    } else if (action === "close-trend") {
      keywordRequest?.abort(); detail = null; paint();
    }
  }

  function onChange(event) {
    const node = event.target, action = node.dataset.market;
    if (action === "category") selectCategory(node.value, Number(node.dataset.level));
    else if (action === "platform") { platform = node.value; rank = ""; load({ resetScope:true, refreshMonth:true }); }
    else if (action === "month" && monthPattern.test(node.value) && node.value >= ARCHIVE_FROM && node.value <= ARCHIVE_TO) {
      month = node.value;
      if (offsetMonth(month, 1 - Number(duration)) < ARCHIVE_FROM) duration = "1";
      page = 1; load();
    }
    else if (action === "duration") { duration = node.value; load(); }
    else if (action === "page-size") { pageSize = Number(node.value); page = 1; paint(); }
    else if (action === "page-number") { page = Math.max(1,Math.min(Number(node.max),Math.floor(Number(node.value) || 1))); paint(); }
    else if (action === "trend-metric" && detail) { detail.metric = node.value; paint(); }
    else if (action === "column" && draft) {
      draft = node.checked ? [...draft,node.value] : draft.filter(key=>key!==node.value);
      const count = root.querySelector("dialog p");
      if (count) count.textContent = "已选 " + draft.length + " 项";
    }
  }

  function onSubmit(event) {
    if (!event.target.matches("[data-market-form]")) return;
    event.preventDefault();
    const fields = new FormData(event.target);
    search = fields.get("search"); filterKey = fields.get("filterKey"); min = fields.get("min"); max = fields.get("max"); page = 1;
    paint();
  }

  function onCancel(event) {
    if (!event.target.matches("[data-market-dialog]")) return;
    event.preventDefault();
    keywordRequest?.abort(); detail = draft = null; paint();
  }

  root.addEventListener("click",onClick);
  root.addEventListener("change",onChange);
  root.addEventListener("submit",onSubmit);
  root.addEventListener("cancel",onCancel,true);
  load({ resetScope:true, refreshMonth:true });
  readCoverage();
  return () => {
    live = false;
    activeRequest?.abort();
    keywordRequest?.abort();
    root.removeEventListener("click",onClick);
    root.removeEventListener("change",onChange);
    root.removeEventListener("submit",onSubmit);
    root.removeEventListener("cancel",onCancel,true);
  };
}
