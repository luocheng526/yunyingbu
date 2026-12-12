import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as profileShell from "../profile/middleware.js";
import { NAV_ITEMS, isHrDesk, orgNavFlags } from "./nav-items.js";
import { productsRouter } from "../operations-products/router.js";
import { topGoodsRouter } from "../operations-products/top-goods.js";
import { hrRouter } from "../hr/router.js";
import { workRouter } from "../work/router.js";
import { feedbackRouter } from "../feedback/router.js";
import { meetingRouter } from "../meeting/router.js";
import { boundRouter } from "../bound/router.js";

// xm-upgrade-mask 0.1.52  必须和 profile/middleware.js 成套发。
// xm-fast-shell 0.1.787-acadleaf
// xm-ui 内容区公共组件随壳加载，必须和 profile/middleware.js 成套发。
// xm-login-session 登录会话回读必须和 profile/middleware.js 成套发。
// login.html 不走 HTML 内存缓存，必须和 profile/middleware.js 成套发。
// 菜单与业务模块脚本由 profileShell 统一生成可重新验证的 URL，避免网页和桌面 App 沿用旧保存逻辑。

function renderExistingPage(filePath) {
  if (typeof profileShell.readThemedHtml === "function") {
    return profileShell.readThemedHtml(filePath);
  }
  return profileShell.withSharedShell(fs.readFileSync(filePath, "utf8"));
}

function renderRouteShell(href, user) {
  const key = String(href || "/").replace(/\/+$/, "") || "/";
  if (typeof profileShell.renderAppShell === "function") {
    return profileShell.renderAppShell(href, user);
  }
  return renderExistingPage(pageFiles.get(href) || path.join(publicDir, "data.html"));
}

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../public");
const pageFiles = new Map();
const placeholderPages = new Map();
for (const item of NAV_ITEMS) {
  const filePath = item.file ? path.join(publicDir, item.file) : "";
  pageFiles.set(item.href, filePath && fs.existsSync(filePath) ? filePath : "");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export const withSharedShell = profileShell.withSharedShell;

function placeholderHtml(label) {
  const title = escapeHtml(label);
  return `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title} · 运营部</title>
    <link rel="stylesheet" href="/shared/layout.css" />
  </head>
  <body>
    <div id="site-nav" hidden></div>
    <main class="page">
      <p class="kicker">星脉</p>
      <h1>${title}</h1>
      <p class="lead">该模块 Agent 尚未交付</p>
    </main>
    <script src="/shared/nav.js"></script>
  </body>
</html>
`;
}

for (const item of NAV_ITEMS) {
  if (!pageFiles.get(item.href)) {
    placeholderPages.set(item.href, profileShell.withSharedShell(placeholderHtml(item.label)));
  }
}

function bounceOtherCenter(req, res, dest) {
  const flags = orgNavFlags(req.user);
  if (!flags.known) {
    return false;
  }
  if (dest === "shen" && !flags.shen) {
    res.redirect(302, flags.han ? "/han/new-products" : "/home");
    return true;
  }
  if (dest === "han" && !flags.han) {
    res.redirect(302, flags.shen ? "/shen/new-products" : "/home");
    return true;
  }
  return false;
}

function bounceHrDesk(req, res) {
  if (!isHrDesk(req.user)) {
    return false;
  }
  const path = String(req.path || "").replace(/\/+$/, "") || "/";
  if (path.startsWith("/api/")) {
    return false;
  }
  if (path === "/hr" || path.startsWith("/hr/") || path === "/me" || path.startsWith("/me/")) {
    return false;
  }
  if (/\.(?:js|css|png|jpe?g|svg|ico|webp|woff2?|map)$/i.test(path)) {
    return false;
  }
  res.redirect(302, "/hr");
  return true;
}

export function registerPageRoutes(app) {
  app.use("/api/operations-products", productsRouter());
  app.use("/api/operations-top-goods", topGoodsRouter());
  app.use("/api/hr", hrRouter);
  app.use("/api/work", workRouter);
  app.use("/api/feedback", feedbackRouter);
  app.use("/api/meeting", meetingRouter);
  app.use("/api/bound", boundRouter);
  app.use((req, res, next) => {
    const method = String(req.method || "GET").toUpperCase();
    const path = String(req.path || "").replace(/\/+$/, "") || "/";
    if ((method === "GET" || method === "HEAD") && bounceHrDesk(req, res)) {
      return;
    }
    if ((method === "GET" || method === "HEAD") && path.startsWith("/shen") && bounceOtherCenter(req, res, "shen")) {
      return;
    }
    if ((method === "GET" || method === "HEAD") && path.startsWith("/han") && bounceOtherCenter(req, res, "han")) {
      return;
    }
    if ((method === "GET" || method === "HEAD") && (path === "/" || path === "/index.html")) {
      res.redirect(302, "/home");
      return;
    }
    if ((method === "GET" || method === "HEAD") && path === "/bound") {
      const query = new URLSearchParams(String(req.originalUrl || "").split("?")[1]);
      const market = query.get("view") === "market" && !query.has("probeDate");
      if (market) query.delete("view");
      const dest = market ? "/bound/market" : "/bound/overview";
      const suffix = query.toString();
      res.redirect(302, suffix ? dest + "?" + suffix : dest);
      return;
    }
    if ((method === "GET" || method === "HEAD") && path === "/data") {
      res.redirect(302, "/data/overview");
      return;
    }
    if ((method === "GET" || method === "HEAD") && path === "/data/paid") {
      res.redirect(302, "/home");
      return;
    }
    if ((method === "GET" || method === "HEAD") && path === "/shen") {
      res.redirect(302, "/shen/new-products");
      return;
    }
    if ((method === "GET" || method === "HEAD") && path === "/shen/selection") {
      res.redirect(302, "/shen/product");
      return;
    }
    if ((method === "GET" || method === "HEAD") && path === "/shen/growth") {
      res.redirect(302, "/shen/product");
      return;
    }
    if ((method === "GET" || method === "HEAD") && path === "/shen/recharge-rules/index.html") {
      res.redirect(302, "/shen/recharge-rules");
      return;
    }
    if ((method === "GET" || method === "HEAD") && path === "/notices") {
      res.redirect(302, "/people?pane=notices");
      return;
    }
    next();
  });
  app.get("/data", (_req, res) => {
    res.redirect(302, "/data/overview");
  });
  app.get("/data/paid", (_req, res) => {
    res.redirect(302, "/home");
  });
  app.get("/shen", (_req, res) => {
    res.redirect(302, "/shen/new-products");
  });
  app.get("/shen/selection", (_req, res) => {
    res.redirect(302, "/shen/product");
  });
  app.get("/shen/growth", (_req, res) => {
    res.redirect(302, "/shen/product");
  });
  app.get("/shen/recharge-rules/index.html", (_req, res) => {
    res.redirect(302, "/shen/recharge-rules");
  });
  app.get("/han", (_req, res) => {
    res.redirect(302, "/han/new-products");
  });
  for (const href of ["/academy/courses", "/academy/exams", "/academy/handbook"]) {
    app.get(href, (req, res) => {
      res.status(200).type("html").set("Cache-Control", "private, no-store").send(renderRouteShell(href, req.user));
    });
  }
  for (const item of NAV_ITEMS) {
    app.get(item.href, (req, res) => {
      if (pageFiles.get(item.href) || typeof profileShell.renderAppShell === "function") {
        res.status(200).type("html").set("Cache-Control", "private, no-store").send(renderRouteShell(item.href, req.user));
        return;
      }
      let ready = placeholderPages.get(item.href);
      if (!ready) {
        ready = profileShell.withSharedShell(placeholderHtml(item.label));
        placeholderPages.set(item.href, ready);
      }
      res.status(200).type("html").set("Cache-Control", "private, no-store").send(ready);
    });
  }
}
