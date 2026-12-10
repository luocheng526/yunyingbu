import { readFileSync, watch } from "node:fs";
import { basename, dirname } from "node:path";

const VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
const HEARTBEAT_MS = 25_000;
const WRITE_SETTLE_MS = 80;
const SITE_CHECK_MS = 5_000;

function writeEventHeaders(res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-store, no-transform",
    "X-Accel-Buffering": "no",
  });
}

function send(client, frame) {
  // A stalled client can reconnect instead of buffering a stream of events.
  if (!client.destroyed && !client.write(frame)) client.destroy();
}

async function readSiteReleases() {
  const { getPool } = await import("../../db/pool.js");
  const [rows] = await getPool().query({
    sql: `SELECT id, publish_finished_at
          FROM release_tickets
          WHERE status = 'success' AND demo = 0 AND publish_finished_at IS NOT NULL
          ORDER BY publish_finished_at DESC, CAST(SUBSTRING(id, 5) AS UNSIGNED) DESC
          LIMIT 32`,
    timeout: SITE_CHECK_MS,
  });
  // The public stream carries only the receipt number and completion time.
  return rows
    .map(row => ({ id: Number(String(row.id).match(/^rel-(\d+)$/)?.[1]), at: new Date(row.publish_finished_at).getTime() }))
    .filter(release => Number.isSafeInteger(release.id) && Number.isSafeInteger(release.at));
}

function createSiteReleaseEvents(readReleases, interval) {
  const clients = new Set();
  let timer, frame, running, reportedError;

  async function refresh() {
    if (running || !clients.size) return;
    running = true;
    try {
      const releases = await readReleases();
      if (!clients.size) return;
      const next = `event: site-release\ndata: ${JSON.stringify(releases)}\n\n`;
      if (next !== frame) {
        frame = next;
        for (const client of clients) send(client, frame);
      }
      reportedError = false;
    } catch (error) {
      if (!reportedError) console.error("site release events unavailable:", error.code || error.name);
      reportedError = true;
    } finally {
      running = false;
    }
  }

  return function siteReleaseEvents(res) {
    writeEventHeaders(res);
    // Flush the headers even if the first database read is slow or unavailable.
    send(res, "retry: 3000\n\n");
    if (res.destroyed) return;
    clients.add(res);
    res.once("close", () => {
      clients.delete(res);
      if (clients.size) return;
      clearInterval(timer);
      timer = undefined;
      frame = undefined;
    });
    if (frame) send(res, frame);
    if (!timer) {
      let lastHeartbeat = Date.now();
      timer = setInterval(() => {
        if (Date.now() - lastHeartbeat >= HEARTBEAT_MS) {
          lastHeartbeat = Date.now();
          for (const client of clients) send(client, ": keepalive\n\n");
        }
        void refresh();
      }, interval);
      timer.unref();
      void refresh();
    }
  };
}

export function createDesktopReleaseEvents(manifestPath, { readReleases = readSiteReleases, siteInterval = SITE_CHECK_MS } = {}) {
  const clients = new Set();
  const siteReleaseEvents = createSiteReleaseEvents(readReleases, siteInterval);
  let watcher, heartbeat, settle, version;

  function closeWatch() {
    watcher?.close();
    watcher = undefined;
    clearInterval(heartbeat);
    clearTimeout(settle);
  }

  function releaseFrame() {
    return `event: release\ndata: ${JSON.stringify({ version })}\n\n`;
  }

  function refresh() {
    try {
      const raw = readFileSync(manifestPath);
      if (raw.length > 65_536) return;
      const manifest = JSON.parse(raw);
      const next = manifest?.version;
      if (manifest?.schema !== 1 || typeof next !== "string" || next.length > 50 ||
          !VERSION.test(next) || next === version) return;
      version = next;
      const frame = releaseFrame();
      for (const client of clients) send(client, frame);
    } catch {
      // During a deploy the file can briefly be absent or incomplete. Keep the
      // last active version until the manifest contains a complete release.
    }
  }

  function startWatch() {
    try {
      // Watch the directory so replacing the manifest atomically keeps the
      // subscription live through successive releases.
      watcher = watch(dirname(manifestPath), { persistent: false }, (_event, filename) => {
        if (filename && filename !== basename(manifestPath)) return;
        clearTimeout(settle);
        settle = setTimeout(refresh, WRITE_SETTLE_MS);
        settle.unref();
      });
    } catch {
      return false;
    }
    watcher.on("error", () => {
      closeWatch();
      for (const client of clients) client.destroy();
    });
    version = undefined;
    refresh();
    if (!version) {
      closeWatch();
      return false;
    }
    heartbeat = setInterval(() => {
      for (const client of clients) send(client, ": keepalive\n\n");
    }, HEARTBEAT_MS);
    heartbeat.unref();
    return true;
  }

  return function desktopReleaseEvents(req, res) {
    if (new URLSearchParams(req.url?.split("?", 2)[1]).get("site") === "1") {
      return siteReleaseEvents(res);
    }
    if (!watcher && !startWatch()) {
      res.writeHead(503, { "Cache-Control": "no-store" }).end();
      return;
    }
    writeEventHeaders(res);
    clients.add(res);
    res.once("close", () => {
      clients.delete(res);
      if (!clients.size) closeWatch();
    });
    send(res, releaseFrame());
  };
}
