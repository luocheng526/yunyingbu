import { Router } from "express";
import { currentUser } from "../profile/auth.js";
import { hydratePeopleRoster } from "../people/store.js";
import { noticeAccess } from "./audience.js";
import {
  bannerNotices,
  getNotice,
  hydrateNotices,
  listNotices,
  popupNotice,
  removeNotice,
  upsertNotice
} from "./store.js";

export const noticesRouter = Router();

noticesRouter.use(async (req, res, next) => {
  try {
    const user = req.user?.username ? req.user : currentUser(req);
    if (!user?.username) return res.status(401).json({ ok: false, error: "未登录" });
    await Promise.all([hydratePeopleRoster(), hydrateNotices()]);
    res.set("Cache-Control", "private, no-store");
    res.locals.noticeAccess = noticeAccess(user.username);
    next();
  } catch (error) { next(error); }
});

const mountedOn = new WeakSet();

export function attachNoticesBeside(app, peoplePath = "/api/people") {
  if (!app || typeof app.use !== "function") {
    return false;
  }
  if (mountedOn.has(app)) {
    return true;
  }
  const trimmed = String(peoplePath || "").replace(/\/+$/, "");
  const noticesPath = trimmed.endsWith("/people") ? `${trimmed.slice(0, -"/people".length)}/notices` : "/api/notices";
  mountedOn.add(app);
  app.use(noticesPath, noticesRouter);
  hydrateNotices().catch((err) => {
    console.error("[notices] hydrate failed", err);
  });
  return true;
}

export function attachNotices(app) {
  return attachNoticesBeside(app, "/api/people");
}

noticesRouter.get("/", (req, res) => {
  const access = res.locals.noticeAccess;
  res.json({
    ...listNotices(req.query, access.visible),
    canCreate: Boolean(access.scope),
    publishScope: access.scope === "team" ? "本人及所属团队" : "全员"
  });
});

noticesRouter.get("/banner", (_req, res) => {
  res.json({ ok: true, items: bannerNotices(undefined, res.locals.noticeAccess.visible) });
});

noticesRouter.get("/popup", (_req, res) => {
  res.json({ ok: true, item: popupNotice(undefined, res.locals.noticeAccess.visible) });
});

noticesRouter.param("id", (req, res, next, id) => {
  const item = getNotice(id);
  if (!item || !res.locals.noticeAccess.visible(item)) {
    return res.status(404).json({ ok: false, error: "公告不存在" });
  }
  res.locals.notice = item;
  next();
});

noticesRouter.get("/:id", (_req, res) => {
  const { notice: item, noticeAccess: access } = res.locals;
  res.json({ ok: true, item: { ...item, canEdit: access.canEdit(item), canDelete: access.canDelete(item) } });
});

function forbidden(res) {
  return res.status(403).json({ ok: false, error: "没有管理此公告的权限" });
}

noticesRouter.post("/", async (req, res, next) => {
  const access = res.locals.noticeAccess;
  if (!access.scope) return forbidden(res);
  try {
    const result = await upsertNotice({ ...req.body, id: undefined, author: access.author, ...access.audience });
    res.status(result.ok ? 201 : result.statusCode || 400).json(result);
  } catch (error) { next(error); }
});

noticesRouter.put("/:id", async (req, res, next) => {
  const { notice: item, noticeAccess: access } = res.locals;
  if (!access.canEdit(item)) return forbidden(res);
  try {
    const result = await upsertNotice({ ...req.body, author: item.author, audience: item.audience, managerId: item.managerId }, item.id);
    res.status(result.ok ? 200 : result.statusCode || 400).json(result);
  } catch (error) { next(error); }
});

noticesRouter.delete("/:id", async (req, res, next) => {
  if (!res.locals.noticeAccess.canDelete(res.locals.notice)) return forbidden(res);
  try {
    const result = await removeNotice(req.params.id);
    res.status(result.ok ? 200 : result.statusCode || 400).json(result);
  } catch (error) { next(error); }
});
