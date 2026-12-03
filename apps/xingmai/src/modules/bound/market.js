import { createDecipheriv } from "node:crypto";
const WIRE_KEY = "xishuiwangluoMDF";

const INSIGHT = "marketInsight";
const CAP = "marketCap";
const RANKING = {
  product: "/market/insight/getGoodListByCategoryId",
  shop: "/market/insight/getShopListByCategoryId",
  brand: "/market/insight/getBrandListByCategoryId"
};
const PLATFORM_CAP = {
  TX: "/marketcap/getCateListByCategoryId",
  PDD: "/marketcap/getPddListByCategoryId",
  DY: "/marketcap/getDyMarketCapCateGmv",
  DYNEW: "/marketcap/getDyMarketCapCateGmv"
};
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const ID = /^\d{1,24}$/;

export function marketRequest(query) {
  const { report, rank, month, startMonth, platform = "TX", category = "0", level = "1" } = query;
  if (typeof platform !== "string" || !Object.hasOwn(PLATFORM_CAP, platform) ||
      typeof category !== "string" || !ID.test(category) || !["1", "2", "3", "4", "5"].includes(level) ||
      (month !== undefined && (typeof month !== "string" || !MONTH.test(month))) ||
      (startMonth !== undefined && (typeof startMonth !== "string" || !MONTH.test(startMonth)))) return null;
  const view = query.view === CAP || ["cap", "trend", "keywords"].includes(report) ? CAP : INSIGHT;
  const componentModule = view === CAP ? "gzt_scdp" : "gzt_scdc";
  const build = (method, path, data) => ({
    market: true, marketAccess: componentModule, marketView: view, method, path,
    [method === "get" ? "query" : "body"]: data
  });

  if (report === "platforms") return build("get", "/category/getChannelListByPlugin", { pluginType: view });
  if (report === "categories") {
    const data = { platform, componentModule, isAuth: true };
    if (category === "0") return build("get", "/category/categoryFirstList", { platform, componentModule });
    return build("get", "/category/getCategoryById", { ...data, categoryId: category });
  }
  if (report === "latest") return build("get", "/market/insight/getCateCoreRefreshDate", { cateId: category, platform });
  if (report === "distribution" && month && startMonth && startMonth <= month) {
    return build("get", "/market/insight/categoryDistribution", {
      cateId: category, categoryId: category, platform, type: 1, startMonth, endMonth: month
    });
  }
  if (report === "cap" && category !== "0") {
    return build("json", PLATFORM_CAP[platform], {
      categoryId: category, cateId: category, platform, cateLevel: Number(level),
      month, startMonth: month, endMonth: month
    });
  }
  if (report === "keywords" && category !== "0" && platform === "TX") {
    const { date, period = "day30" } = query;
    if (typeof date !== "string" || !/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(date) || !["day", "day7", "day30", "month"].includes(period)) return null;
    const end = new Date(date + "T12:00:00Z");
    if (!Number.isFinite(+end) || end.toISOString().slice(0, 10) !== date) return null;
    const begin = new Date(end);
    if (period === "month") begin.setUTCDate(1);
    else begin.setUTCDate(begin.getUTCDate() - ({ day: 0, day7: 6, day30: 29 }[period]));
    return build("json", "/marketcap/hotSearchWords", { categoryId: category, beginTime: begin.toISOString().slice(0, 10), endTime: date, type: period });
  }
  if (report === "trend" && category !== "0" && month) {
    const path = platform.startsWith("DY") ? "/marketcap/getDyTrendListByCategoryId" : "/marketcap/getTrendByCategoryIdNew";
    return build("json", path, { categoryId: category, cateLevel: Number(level), month });
  }
  if (report === "ranking" && typeof rank === "string" && Object.hasOwn(RANKING, rank) && category !== "0" && month && platform === "TX") {
    return build("json", RANKING[rank], { categoryId: category, month });
  }
  return null;
}

function decode(value) {
  if (typeof value !== "string") return value;
  if (value.startsWith("[") || value.startsWith("{")) return JSON.parse(value);
  // The vendor applies the same public wire format used by its normal login client.
  // The vendor must still authenticate and authorize every report request.
  const decipher = createDecipheriv("aes-128-ecb", Buffer.from(WIRE_KEY, "utf8"), null);
  return JSON.parse(decipher.update(value, "base64", "utf8") + decipher.final("utf8"));
}

function reply(status, body) {
  return { status, body };
}

export async function readMarketReport(query, request, signal) {
  const spec = marketRequest(query);
  if (!spec) return reply(400, { error: "请选择有效的平台、类目和统计月份。" });
  try {
    const result = await request({ ...spec, signal });
    if (result.blocked === "server_login_required") {
      return reply(409, { error: "请先在「连接旧站」登录边界账号，再重试。", connection: true });
    }
    if (result.blocked === "upstream_cooldown") return { ...reply(429, { error: "边界 BI 请求频繁，请稍后重试。" }), retryAfterMs: result.retryAfterMs };
    if (result.blocked) return reply(503, { error: "边界数据连接暂忙，请稍后重试。" });
    const { httpStatus, payload } = result;
    if (httpStatus === 429) return reply(429, { error: "边界 BI 请求频繁，请稍后重试。" });
    if (httpStatus === 401 || [-1, -7, 9901, 1011].includes(payload?.code)) {
      return reply(409, { error: "边界登录已失效，请在「连接旧站」重新登录。", connection: true });
    }
    if (httpStatus === 403) return reply(403, { error: "当前边界账号无权查看此市场报告。" });
    if (httpStatus >= 400 || !payload || payload.code !== 0 || !Object.hasOwn(payload, "data")) {
      return reply(502, { error: "边界 BI 暂未返回市场数据。请确认该账号开通了对应报告。" });
    }
    const data = decode(payload.data);
    if (data != null && typeof data !== "object") return reply(502, { error: "边界 BI 返回了无法识别的报表格式。" });
    return reply(200, { data });
  } catch {
    return reply(502, { error: "边界 BI 数据暂时无法读取，请重试。" });
  }
}
