import { Router } from "express";
import { fileURLToPath } from "node:url";
import { dbMode } from "../profile/auth.js";
import { canEditRoster } from "../people/org-acl.js";
import { rosterTemplates } from "./roster-template.js";
import { createDingClient, dingCallsEnabled, readDingEnv } from "./dingtalk.js";
import { startDingStream } from "./stream.js";
import { monthRecheckStatus, monthlyPunchDates, recheckPreviousMonth, startMonthRecheck } from "./month-recheck.js";
import {
  archiveYesterday,
  canSeeHr,
  refreshLeaves,
  archiveEffortMonth,
  loadRoster,
  readStoredBoard,
  readStoredEffort,
  refreshBoardDay,
  shanghaiToday,
  startScheduler
} from "./sync.js";
import {
  HR_TABS,
  cancelRecruit,
  createInterview,
  createOnboard,
  createRecruit,
  createRecruitDemand,
  createStaff,
  createTalent,
  deleteInterview,
  deleteOnboard,
  deleteLink,
  deleteRecruit,
  deleteStaff,
  deleteTalent,
  latestSync,
  listAttendanceSyncRuns,
  listDingUsers,
  listInterviews,
  importInterviews,
  listLinks,
  importStaff,
  listOnboards,
  listRecruits,
  listRecruitDemands,
  listStaff,
  readAttendanceScope,
  readHrHome,
  readRecruitMonthlyReport,
  listLeaves,
  listOvertime,
  listPunches,
  listQuotas,
  listTalents,
  registerRecruitJoin,
  syncStaffFromPunches,
  updateInterview,
  updateRecruit,
  updateRecruitDemand,
  updateStaff,
  upsertLink
} from "./store.js";

export const hrRouter = Router();

function requireUser(req, res, next) {
  if (!req.user) {
    res.status(401).json({ ok: false, error: "未登录" });
    return;
  }
  next();
}

function actorName(req) {
  return String(req.user?.displayName || req.user?.username || "").trim();
}

async function usageNow() {
  const paused = !dingCallsEnabled(process.env, { scheduled: true });
  try {
    const mod = await import("./store.js");
    if (typeof mod.readApiUsage === "function") {
      const usage = await mod.readApiUsage();
      usage.paused = paused;
      return usage;
    }
  } catch {
    /* 用量表还没接上时，仍然告诉页面调用已暂停 */
  }
  return { cap: 10000, stopAt: 9000, month: "", total: 0, months: [], paused };
}

function sendErr(res, err) {
  const status = Number(err?.statusCode) || 500;
  const detail = String(err?.code || err?.sqlMessage || err?.message || "").replace(/\s+/g, " ").slice(0, 180);
  const safe = /password|secret|token/i.test(detail) ? "" : detail;
  res.status(status).json({
    ok: false,
    error: status >= 500 ? "人事数据暂时读不出来" : err.message,
    detail: status >= 500 ? safe : undefined
  });
}

hrRouter.use(requireUser);

const accessCache = new Map();

async function viewerAllowed(req) {
  const { hydratePeopleRoster } = await import("../people/store.js");
  const { hydrateSiteAcl, navVisibility } = await import("../people/site-acl.js");
  await hydratePeopleRoster();
  await hydrateSiteAcl();
  const visibility = navVisibility(req.user?.username);
  if (visibility.configured) return Boolean(visibility.paths["/hr"]?.enter);
  if (canSeeHr(req.user)) return true;
  const key = [req.user?.username, req.user?.displayName, req.user?.name, req.user?.department]
    .map((value) => String(value || ""))
    .join("|");
  const hit = accessCache.get(key);
  if (hit && Date.now() - hit.at < 1500) return hit.allowed;
  const [people, users] = await Promise.all([
    loadRoster().catch(() => []),
    listDingUsers().catch(() => [])
  ]);
  const allowed = canSeeHr(req.user, people, users);
  accessCache.set(key, { at: Date.now(), allowed });
  return allowed;
}

async function staffWriteOptions(req) {
  const { navVisibility } = await import("../people/site-acl.js");
  const rosterActor = req.user.username;
  const visibility = navVisibility(rosterActor);
  const employmentEditor = visibility.configured ? Boolean(visibility.paths["/hr"]?.edit) : canEditRoster(rosterActor);
  return { rosterActor, employmentEditor };
}

async function canImportInterviews(req) {
  const { featureAllowed, isConfigured } = await import("../people/site-acl.js");
  const actor = req.user.username;
  return !isConfigured(actor) || featureAllowed(actor, "hr.recruit", "edit");
}

async function requireInterviewImportAccess(req, res, next) {
  try {
    if (await canImportInterviews(req)) return next();
    res.status(403).json({ ok: false, error: "需要招聘管理编辑权限才能导入面试" });
  } catch (err) {
    sendErr(res, err);
  }
}

hrRouter.get("/access", async (req, res) => {
  try {
    res.json({ ok: true, allowed: await viewerAllowed(req) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.use(async (req, res, next) => {
  try {
    if (await viewerAllowed(req)) {
      next();
      return;
    }
    res.status(403).json({ ok: false, error: "没有智能人事权限" });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/", (_req, res) => {
  res.json({ ok: true, module: "hr", name: "智能人事", tabs: HR_TABS });
});

hrRouter.get("/status", async (req, res) => {
  try {
    if (Object.hasOwn(req.query, "syncDate")) {
      if (!["罗成", "luocheng"].includes(req.user.username)) {
        res.status(403).json({ ok: false, error: "只有站点管理员可以查看同步诊断" });
        return;
      }
      const syncDate = req.query.syncDate;
      const runs = await listAttendanceSyncRuns(syncDate);
      res.set("Cache-Control", "private, no-store").json({ ok: true, syncDate, runs });
      return;
    }
    const links = await listLinks();
    const usage = await usageNow();
    const paused = usage.paused;
    res.json({
      ok: true,
      configured: readDingEnv().configured,
      paused,
      linked: links.length,
      lastSync: await latestSync(),
      usage
    });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/links", async (_req, res) => {
  try {
    res.json({ ok: true, links: await listLinks() });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/roster", async (_req, res) => {
  try {
    res.json({ ok: true, people: await loadRoster() });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/home", async (req, res) => {
  try {
    const range = String(req.query.range || "30");
    res.json({ ok: true, ...(await readHrHome({ range, viewer: actorName(req) })) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/board", async (req, res) => {
  try {
    const today = shanghaiToday();
    const raw = String(req.query.date || today);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : today;
    const stored = await readStoredBoard(date);
    res.json({
      ok: true,
      configured: readDingEnv().configured,
      saved: stored.saved,
      updatedAt: stored.updatedAt,
      boards: stored.boards,
      board: stored.board,
      days: stored.days,
      punches: stored.punches
    });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/attendance", async (req, res) => {
  try {
    const { month, date, from, to } = req.query;
    const [punches, scope] = await Promise.all([listPunches({ month, date, from, to }), readAttendanceScope()]);
    res.json({ ok: true, punches: punches.filter(scope.includes) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/effort", async (req, res) => {
  try {
    const month = String(req.query.month || shanghaiToday().slice(0, 7));
    res.json({ ok: true, ...(await readStoredEffort(month)) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/links", async (req, res) => {
  try {
    const link = await upsertLink(req.body || {});
    await archiveEffortMonth(shanghaiToday().slice(0, 7)).catch(() => {});
    res.status(201).json({ ok: true, link });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.delete("/links/:personId", async (req, res) => {
  try {
    const removed = await deleteLink(req.params.personId);
    await archiveEffortMonth(shanghaiToday().slice(0, 7)).catch(() => {});
    res.json({ ok: true, ...removed });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/overtime", async (req, res) => {
  try {
    const [overtime, scope] = await Promise.all([listOvertime({ month: req.query.month }), readAttendanceScope()]);
    res.json({ ok: true, overtime: overtime.filter(scope.includes) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/timeoff", async (_req, res) => {
  try {
    const [quotas, leaves, scope, users] = await Promise.all([
      listQuotas(), listLeaves(), readAttendanceScope(), listDingUsers()
    ]);
    const directory = new Map(users.map((user) => [user.userId, user]));
    res.json({
      ok: true,
      quotas: quotas.filter(scope.includes),
      leaves: leaves.filter(scope.includes).map((row) => {
        const person = directory.get(row.dingtalkUserId);
        return { ...row, userName: person?.userName || "", department: person?.department || "" };
      })
    });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/month-recheck", async (req, res) => {
  try {
    const month = String(req.query.month || "");
    if (!monthlyPunchDates(month).length) {
      res.status(400).json({ ok: false, error: "请选择已结束的月份" });
      return;
    }
    res.json({ ok: true, ...(await monthRecheckStatus(month)) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/month-recheck", async (req, res) => {
  try {
    const { navVisibility } = await import("../people/site-acl.js");
    if (!navVisibility(req.user?.username).paths["/hr"]?.edit) {
      res.status(403).json({ ok: false, error: "没有智能人事编辑权限" });
      return;
    }
    const month = String(req.body?.month || "");
    const date = String(req.body?.date || "");
    if (dbMode() !== "mysql") {
      res.status(503).json({ ok: false, error: "考勤存储尚未就绪" });
      return;
    }
    const job = startMonthRecheck(month, { date });
    job.catch(() => console.error("月度打卡回查记录失败", month));
    res.status(202).json({ ok: true, ...(await monthRecheckStatus(month)) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/sync", async (req, res) => {
  try {
    if (readDingEnv().configured && !dingCallsEnabled()) {
      const usage = await usageNow();
      res.json({ ok: true, configured: true, paused: true, usage });
      return;
    }
    const rawDate = String((req.body && req.body.date) || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      const refreshed = await refreshBoardDay(rawDate, createDingClient());
      res.json({ ok: true, ...refreshed });
      return;
    }
    if (!readDingEnv().configured) {
      res.json({ ok: true, configured: false });
      return;
    }
    const client = createDingClient();
    const result = await archiveYesterday(client);
    const leaves = await refreshLeaves(client);
    res.json({ ok: true, ...result, leaveCount: (leaves.leaves || []).length });
  } catch (err) {
    sendErr(res, err);
  }
});

const recruitDemandAuthors = new Map([
  ["罗成", "罗成"], ["luocheng", "罗成"], ["韩梦凯", "韩梦凯"], ["沈子晗", "沈子晗"]
]);

function recruitDemandAuthor(req) {
  return recruitDemandAuthors.get(String(req.user?.username || "").trim().toLowerCase()) || "";
}

function requireRecruitDemandAuthor(req, res, next) {
  const author = recruitDemandAuthor(req);
  if (!author) return res.status(403).json({ ok: false, error: "招聘需求由罗成、韩梦凯、沈子晗填报" });
  req.recruitDemandAuthor = author;
  next();
}

hrRouter.get("/recruit-monthly", async (req, res) => {
  try {
    res.json({ ok: true, ...(await readRecruitMonthlyReport(req.query.month)) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/recruit-demands", async (req, res) => {
  try {
    res.json({ ok: true, author: recruitDemandAuthor(req), demands: await listRecruitDemands() });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/recruit-demands", requireRecruitDemandAuthor, async (req, res) => {
  try {
    const demand = await createRecruitDemand(req.body || {}, req.recruitDemandAuthor);
    res.status(201).json({ ok: true, demand });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.put("/recruit-demands/:id", requireRecruitDemandAuthor, async (req, res) => {
  try {
    const demand = await updateRecruitDemand(req.params.id, req.body || {}, req.recruitDemandAuthor);
    res.json({ ok: true, demand });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/recruits", async (req, res) => {
  try {
    res.json({ ok: true, recruits: await listRecruits({ date: req.query.date, month: req.query.month }) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/recruits", async (req, res) => {
  try {
    const recruit = await createRecruit(req.body || {}, actorName(req));
    res.status(201).json({ ok: true, recruit });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.put("/recruits/:id", async (req, res) => {
  try {
    res.json({ ok: true, recruit: await updateRecruit(req.params.id, req.body || {}) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/onboards", async (_req, res) => {
  try {
    res.json({ ok: true, onboards: await listOnboards() });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/onboards", async (req, res) => {
  try {
    const onboard = await createOnboard(req.body || {}, actorName(req));
    res.status(201).json({ ok: true, onboard });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.delete("/onboards/:id", async (req, res) => {
  try {
    res.json({ ok: true, ...(await deleteOnboard(req.params.id)) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/staff/template", (req, res) => {
  const template = req.query.kind === "leave" ? rosterTemplates.leave : rosterTemplates.active;
  res.set("Cache-Control", "private, no-store");
  res.attachment(template.filename).send(template.data);
});

hrRouter.get("/staff", async (req, res) => {
  try {
    res.json({ ok: true, staff: await listStaff({ status: req.query.status }) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/staff/import", async (req, res) => {
  try {
    const { rows, departures } = req.body || {};
    res.json({ ok: true, ...(await importStaff(rows, actorName(req), {
      ...(await staffWriteOptions(req)), departures: departures === true
    })) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/staff/sync", async (req, res) => {
  try {
    res.json({ ok: true, ...(await syncStaffFromPunches(actorName(req))) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/staff", async (req, res) => {
  try {
    const person = await createStaff(req.body || {}, actorName(req), await staffWriteOptions(req));
    res.status(201).json({ ok: true, staff: person });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.put("/staff/:id", async (req, res) => {
  try {
    const body = req.body || {};
    const person = await updateStaff(req.params.id, body, actorName(req), {
      ...(await staffWriteOptions(req)), replace: body.replace === true
    });
    res.json({ ok: true, staff: person });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.delete("/staff/:id", async (req, res) => {
  try {
    res.json({ ok: true, ...(await deleteStaff(req.params.id, { rosterActor: req.user.username })) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/recruits/:id/join", async (req, res) => {
  try {
    res.json({ ok: true, ...(await registerRecruitJoin(req.params.id, actorName(req), await staffWriteOptions(req), req.body || {})) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/recruits/:id/cancel", async (req, res) => {
  try {
    res.json({ ok: true, recruit: await cancelRecruit(req.params.id) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.delete("/recruits/:id", async (req, res) => {
  try {
    res.json({ ok: true, ...(await deleteRecruit(req.params.id)) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/interviews", async (req, res) => {
  try {
    const [interviews, canImport] = await Promise.all([listInterviews(), canImportInterviews(req)]);
    res.json({ ok: true, interviews, canImport });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/interviews", async (req, res) => {
  try {
    const interview = await createInterview(req.body || {}, actorName(req));
    res.status(201).json({ ok: true, interview });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/interviews/template", requireInterviewImportAccess, (_req, res) => {
  const template = fileURLToPath(new URL("./interview-template.xlsx", import.meta.url));
  res.set("Cache-Control", "private, no-store");
  res.download(template, "面试导入模板.xlsx");
});

hrRouter.post("/interviews/import", requireInterviewImportAccess, async (req, res) => {
  try {
    const result = await importInterviews(req.body || {}, actorName(req));
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.put("/interviews/:id", async (req, res) => {
  try {
    res.json({ ok: true, interview: await updateInterview(req.params.id, req.body || {}, actorName(req)) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.delete("/interviews/:id", async (req, res) => {
  try {
    res.json({ ok: true, ...(await deleteInterview(req.params.id)) });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.get("/talents", async (_req, res) => {
  try {
    res.json({ ok: true, talents: await listTalents() });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.post("/talents", async (req, res) => {
  try {
    const talent = await createTalent(req.body || {}, actorName(req));
    res.status(201).json({ ok: true, talent });
  } catch (err) {
    sendErr(res, err);
  }
});

hrRouter.delete("/talents/:id", async (req, res) => {
  try {
    res.json({ ok: true, ...(await deleteTalent(req.params.id)) });
  } catch (err) {
    sendErr(res, err);
  }
});

export function shouldStartHrJobs() {
  if (process.env.NODE_TEST_CONTEXT) return false;
  if (process.argv.includes("--test")) return false;
  if (process.env.MENGKAI_SMOKE_LIVE) return false;
  return true;
}

if (shouldStartHrJobs()) {
  const client = createDingClient();
  startScheduler(undefined, { afterDaily: (options) => {
    if (dbMode() === "mysql") return recheckPreviousMonth(options);
  } });
  startDingStream({ client });
}

export default hrRouter;
