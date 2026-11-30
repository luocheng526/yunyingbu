import { createHash } from "node:crypto";
import { jdLinkSku, jdProductLink, readJdQuote } from "./competition-jd.js";

export const FEATURE = "shopkeep.competition";
export const ALERT_LABELS = {
  drop: "重点竞品降价", promotion_started: "优惠开始", promotion_ended: "优惠结束",
  target: "低于目标价差", failed: "采集失败"
};
const shanghai = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "medium"
});

export function businessTime(now = new Date()) {
  const local = shanghai.format(now);
  return { day: local.slice(0, 10), hour: Number(local.slice(11, 13)) };
}

export function httpError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

export function text(value, max = 200) {
  return String(value ?? "").trim().slice(0, max);
}

export function id(value) {
  const normalized = Number(value);
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(normalized) || normalized < 1) {
    throw httpError("记录编号不正确");
  }
  return normalized;
}

export function day(value = businessTime().day) {
  const input = text(value, 24);
  const parsed = new Date(input + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input) || Number.isNaN(parsed.valueOf()) ||
      input !== parsed.toISOString().slice(0, 10)) throw httpError("日期不正确");
  return input;
}

export function cents(value, label) {
  const amount = text(value, 30);
  if (!amount) return null;
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(amount)) throw httpError(label + "必须为非负金额，最多保留两位小数");
  const [integer, decimal = ""] = amount.split(".");
  return Number(integer) * 100 + Number(decimal.padEnd(2, "0"));
}

function productUrl(value, label = "商品链接") {
  const raw = text(value, 2049);
  if (!raw) return "";
  let parsed;
  try { parsed = new URL(raw); } catch { /* Validate below. */ }
  if (raw.length > 2048 || parsed?.protocol !== "https:" || parsed.username || parsed.password) {
    throw httpError(label + "须为有效的 HTTPS 地址");
  }
  parsed.hash = "";
  return parsed.toString();
}

export function productInput(input, boundErpId = "") {
  const name = text(input.name, 180);
  if (!name) throw httpError("请填写商品名称");
  const target = cents(input.target, "对标价");
  const min = cents(input.min, "价格区间下限");
  const max = cents(input.max, "价格区间上限");
  if (min != null && max != null && min > max) throw httpError("价格区间下限不能超过上限");
  const drop = cents(input.drop, "降价阈值") ?? 1;
  if (drop < 1) throw httpError("降价阈值至少为 0.01 元");
  return {
    name, target, min, max, drop, gap: cents(input.gap, "目标价差") ?? 0,
    priceType: input.priceType === "estimated" ? "estimated" : "listed",
    brand: text(input.brand), sku: text(input.sku, 100), specs: text(input.specs, 600),
    sellingPoints: text(input.sellingPoints, 600), url: productUrl(input.url),
    imageUrl: productUrl(input.imageUrl, "主图链接"), erpId: text(boundErpId, 90)
  };
}

export function competitorInput(input) {
  const url = productUrl(input.url);
  const jdLink = jdProductLink(url);
  const linkSku = jdLink && jdLinkSku(jdLink);
  const name = text(input.name, 180) || (jdLink ? "京东竞品 " + linkSku : "");
  const platform = text(input.platform, 32) || (jdLink ? "京东" : "");
  const sku = text(input.sku, 120) || (jdLink ? (/^\d+$/.test(linkSku) ? linkSku : "链接指定规格") : "");
  if (!name || !platform || !sku) throw httpError("请填写竞品名称、平台和 SKU 或规格");
  const externalId = text(input.externalId, 150);
  const stable = [platform.toLowerCase(), externalId.toLowerCase() || jdLink?.href || (url || name).toLowerCase(), sku.toLowerCase()].join("\n");
  return {
    name, platform, sku, url, externalId, shop: text(input.shop, 120), specs: text(input.specs, 600),
    important: input.important === true, active: input.active !== false,
    identity: createHash("sha256").update(stable).digest("hex")
  };
}

export function quoteInput(input, source) {
  const listed = cents(input.listed, "页面售价");
  const estimated = cents(input.estimated, "预估到手价");
  const conditions = text(input.conditions, 500);
  if (listed == null) throw httpError("请填写页面售价");
  if (estimated != null && !conditions) throw httpError("请填写预估到手价的适用条件");
  const supplied = input.promotions;
  const promotions = supplied == null ? null : [...new Set(
    (Array.isArray(supplied) ? supplied : String(supplied).split(/\r?\n/))
      .map(value => text(value, 180)).filter(Boolean)
  )].slice(0, 30).sort();
  return { listed, estimated, conditions, promotions, source };
}

export function changes(product, competitor, previous, current) {
  if (current.error) return [{ kind: "failed", detail: current.error }];
  const result = [];
  const latest = current[product.priceType];
  const prior = previous?.[product.priceType];
  const comparable = latest != null && prior != null &&
    (product.priceType === "listed" || previous.conditions === current.conditions);
  if (competitor.important && comparable && prior - latest >= product.drop) {
    result.push({ kind: "drop", detail: "达到降价阈值", from: prior, to: latest, threshold: product.drop });
  }
  if (Array.isArray(previous?.promotions) && Array.isArray(current.promotions)) {
    const started = current.promotions.filter(promotion => !previous.promotions.includes(promotion));
    const ended = previous.promotions.filter(promotion => !current.promotions.includes(promotion));
    if (started.length) result.push({ kind: "promotion_started", detail: started.join("、") });
    if (ended.length) result.push({ kind: "promotion_ended", detail: ended.join("、") });
  }
  const below = price => price != null && price < product.target && product.target - price >= product.gap;
  if (product.target != null && below(latest) && (!comparable || !below(prior))) {
    result.push({ kind: "target", detail: "低于自家对标价", from: product.target, to: latest, threshold: product.gap });
  }
  return result;
}

function externalFeed(url, token, request) {
  const endpoint = new URL(url);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) {
    throw new Error("COMPETITION_PRICE_FEED_URL must use HTTPS");
  }
  return async items => {
    const response = await request(endpoint, {
      method: "POST", redirect: "error", signal: globalThis.AbortSignal.timeout(12000),
      headers: { "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: JSON.stringify({ items: items.map(({ id, platform, externalId, sku }) => ({ id, platform, externalId, sku })) })
    });
    if (!response.ok) throw new Error("价格数据源返回 HTTP " + response.status);
    const data = await response.json();
    if (!Array.isArray(data?.items)) throw new Error("价格数据源未返回报价列表");
    return new Map(data.items.map(item => [Number(item.id), item]));
  };
}

export function configuredFeed(env = process.env, request = fetch) {
  const external = env.COMPETITION_PRICE_FEED_URL
    ? externalFeed(env.COMPETITION_PRICE_FEED_URL, env.COMPETITION_PRICE_FEED_TOKEN, request) : null;
  const useExternal = item => Boolean(external && item.externalId);
  const isJdLink = item => Boolean(jdProductLink(item.url));
  async function feed(items) {
    const linked = items.filter(item => !useExternal(item) && isJdLink(item));
    const externalItems = items.filter(useExternal);
    const prices = new Map();
    const readExternal = async () => {
      if (!externalItems.length) return;
      try {
        for (const [id, quote] of await external(externalItems)) prices.set(id, quote);
      } catch (error) {
        const message = error.name === "TimeoutError" ? "价格数据源超时" : "价格数据源暂不可用";
        for (const item of externalItems) prices.set(item.id, { error: message });
      }
    };
    const readLinked = async () => {
      for (let i = 0; i < linked.length; i += 4) {
        await Promise.all(linked.slice(i, i + 4).map(async item => prices.set(item.id, await readJdQuote(item, request))));
      }
    };
    await Promise.all([readExternal(), readLinked()]);
    return prices;
  }
  feed.supports = item => useExternal(item) || isJdLink(item);
  return feed;
}
