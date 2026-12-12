import { openMetricPicker } from "./top-goods-metrics.mjs";

const fixedColumns = [["商品"], ["店铺", "shopName"]];
const salesMetrics = [
  ["推广 SKU", "promoteSkuIds"], ["成长阶段", "growthStage"],
  ["销售单数", "orderCount", "number"], ["净销售单数", "netOrderCount", "number"],
  ["销售件数", "skuCount", "number"], ["支付金额", "payAmount", "money"],
  ["无效单金额", "invalidAmount", "money"], ["退款金额", "refundAmount", "money"], ["退款率", "refundRate", "rate"],
  ["净销售额", "netSales", "money"], ["推广花费", "promotionCost", "money"], ["预估利润", "profit", "money"]
];
const metrics = [
  ...salesMetrics,
  ["定制内容 / 备注", "customizationNotes"], ["定制图片", "customizationImage"],
  ["工厂信息", "factoryInfo"], ["定制状态", "customizationStatus"],
  ["定制进度", "customizationProgress"], ["任务跟进", "taskFollowUp"]
];
const formats = {
  number: new Intl.NumberFormat("zh-CN"),
  money: new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }),
  rate: new Intl.NumberFormat("zh-CN", { style: "percent", maximumFractionDigits: 2 })
};
const cnDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" });
const firstDay = "2026-01-01";
function shift(day, amount) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
function startOf(mode, end) {
  const day = new Date(end + "T00:00:00Z").getUTCDay() || 7;
  const start = { 日: end, "7天": shift(end, -6), "30天": shift(end, -29), 周: shift(end, 1-day), 月: end.slice(0,7)+"-01", 年: end.slice(0,4)+"-01-01" }[mode];
  return start < firstDay ? firstDay : start;
}
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function style(href) {
  if (document.querySelector('link[href="' + href + '"]')) return;
  const link = el("link");
  link.rel = "stylesheet"; link.href = href; document.head.append(link);
}
function goodsRow(row, rank, columns) {
  const tr = el("tr");
  const first = el("td");
  const product = el("div", null, "tg-product");
  product.append(el("span", String(rank), "tg-rank"));
  if (/^https?:\/\//i.test(row.imageUrl)) {
    const img = el("img");
    img.src = row.imageUrl; img.loading = "lazy"; img.alt = ""; img.referrerPolicy = "no-referrer";
    product.append(img);
  }
  const description = el("div");
  description.append(el("span", row.productName || "未命名商品"), el("small", "SPU ID " + row.productId));
  product.append(description); first.append(product); tr.append(first);
  for (const [,key,type] of columns.slice(1)) {
    const raw = row[key];
    const has = raw != null && raw !== "";
    const value = !has ? "—" : type ? formats[type].format(raw) : raw;
    tr.append(el("td", value, key === "profit" ? "tg-profit" : ""));
  }
  return tr;
}
export function mountTopGoods(page, center) {
  style("/shared/operations-products.css");
  style("/shared/top-goods.css");
  const yesterday = shift(cnDay.format(new Date()), -1);
  let mode = "日", from = yesterday, to = yesterday, request;
  const head = el("header", null, "tg-head");
  head.append(page.querySelector("h1"));
  const filter = el("div", null, "tg-filter");
  filter.setAttribute("aria-label", "支付时间筛选");
  const dates = el("span", null, "tg-dates");
  const buttons = el("div", null, "tg-buttons");
  head.append(filter); filter.append(dates, buttons); page.append(head);
  const custom = el("form", null, "tg-custom");
  custom.hidden = true;
  const inputs = ["开始日期","结束日期"].map(label => {
    const input = el("input");
    input.type = "date"; input.required = true; input.min = firstDay; input.max = yesterday;
    input.setAttribute("aria-label", label);
    return input;
  });
  const apply = el("button", "确定");
  custom.append(inputs[0], el("span","至"), inputs[1], apply);
  filter.append(custom);
  const card = el("section", null, "op-products tg-card");
  const info = el("div", null, "tg-info"); info.setAttribute("role","status");
  const toolbar = el("div", null, "tg-table-toolbar");
  const more = el("button", "更多数据", "op-secondary");
  more.type = "button";
  more.setAttribute("aria-haspopup", "dialog");
  toolbar.append(info, more);
  const scroll = el("div", null, "op-sheet-scroll");
  scroll.tabIndex = 0; scroll.setAttribute("aria-label","商品利润排行榜");
  const table = el("table");
  const headings = table.createTHead().insertRow();
  const body = table.createTBody();
  scroll.append(table); card.append(toolbar, scroll); page.append(card);
  const metricByKey = new Map(metrics.map(metric => [metric[1], metric]));
  const storageKey = JSON.stringify(["top100-metrics", window.__xmBootUser?.username || "local", center]);
  let selected = [...metricByKey.keys()];
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    // Older preferences only recorded the selection among the original sales metrics.
    const previous = Array.isArray(saved) ? { selected: saved, available: salesMetrics.map(metric => metric[1]) } : saved;
    if (Array.isArray(previous?.selected) && Array.isArray(previous.available)) {
      const added = selected.filter(key => !previous.available.includes(key));
      selected = [...new Set([...previous.selected.filter(key => metricByKey.has(key)), ...added])];
    }
  } catch { /* use default columns if preferences are unavailable */ }
  let records = [];
  function renderTable() {
    const columns = fixedColumns.concat(selected.map(key => metricByKey.get(key)));
    headings.replaceChildren(...columns.map(([label, key]) => {
      const th = el("th", label + (key === "profit" ? " ↓" : ""));
      th.scope = "col";
      if (key === "profit") th.setAttribute("aria-sort", "descending");
      return th;
    }));
    body.replaceChildren(...records.map((row, i) => goodsRow(row, i + 1, columns)));
  }
  more.onclick = () => openMetricPicker(card, metricByKey, selected, keys => {
    selected = keys;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ selected: keys, available: [...metricByKey.keys()] }));
    } catch { /* keep in this view */ }
    renderTable();
  });
  renderTable();
  const presets = new Map();
  function button(text, click, label) {
    const b = el("button", text); b.type="button";
    if (label) b.setAttribute("aria-label",label);
    b.onclick = click; buttons.append(b); return b;
  }
  for (const choice of ["日","7天","30天","周","月","年"]) {
    presets.set(choice,button(choice, () => { mode = choice; to = yesterday; from = startOf(mode,to); load(); }));
  }
  const prev = button("‹", () => move(-1), "上一时段");
  const next = button("›", () => move(1), "下一时段");
  const customButton = button("自定义", () => {
    custom.hidden = !custom.hidden;
    customButton.setAttribute("aria-expanded", String(!custom.hidden));
    inputs[0].value = from; inputs[1].value = to;
    if (!custom.hidden) inputs[0].focus();
  });
  presets.set("自定义", customButton);
  custom.onsubmit = event => {
    event.preventDefault();
    inputs[1].setCustomValidity(inputs[0].value > inputs[1].value ? "结束日期不能早于开始日期" : "");
    if (!custom.reportValidity()) return;
    [from,to] = inputs.map(n => n.value); mode = "自定义"; load();
  };
  inputs.forEach(n => n.oninput = () => inputs[1].setCustomValidity(""));
  function move(direction) {
    const width = Math.round((Date.parse(to)-Date.parse(from))/86400000)+1;
    let a, b;
    if (mode === "月" || mode === "年") {
      const date = new Date(from+"T00:00:00Z");
      const months = mode === "月" ? 1 : 12;
      date.setUTCMonth(date.getUTCMonth()+direction*months,1);
      a = date.toISOString().slice(0,10);
      date.setUTCMonth(date.getUTCMonth()+months,0);
      b = date.toISOString().slice(0,10);
    } else {
      const days = ({ "7天":7, "30天":30, 周:7 })[mode] || width;
      a = shift(from,direction*days);
      b = shift(a,days-1);
    }
    from = a < firstDay ? firstDay : a;
    to = b > yesterday ? yesterday : b;
    load();
  }
  async function load() {
    request?.abort();
    const token = new AbortController(); request = token;
    custom.hidden = true; customButton.setAttribute("aria-expanded","false");
    for (const [choice,b] of presets) b.setAttribute("aria-pressed", String(choice===mode));
    prev.disabled = from <= firstDay; next.disabled = to >= yesterday;
    dates.textContent = "支付时间  " + (from===to ? from : from+" 至 "+to);
    info.textContent = "正在读取商品总览…";
    records = [];
    body.replaceChildren();
    try {
      const res = await fetch("/api/operations-top-goods/"+center+"?"+new URLSearchParams({from,to}), {signal:token.signal,cache:"no-store"});
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.records)) throw new Error(data.error || "读取排行榜失败");
      if (request !== token) return;
      info.textContent = !data.shopCount ? "当前权限下没有该中心的授权店铺" :
        !data.records.length ? "所选时段暂无商品" : data.shopCount+" 家授权店铺 · "+data.records.length+" 件商品";
      records = data.records;
      renderTable();
    } catch (error) {
      if (token.signal.aborted) return;
      info.textContent = error.message+" ";
      const retry = el("button","重试"); retry.onclick=load; info.append(retry);
    }
  }
  load();
  return () => request?.abort();
}
