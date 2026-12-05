import { readFileSync, watch } from "node:fs";
import { basename, dirname } from "node:path";

const VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
const HEARTBEAT_MS = 25_000;
const WRITE_SETTLE_MS = 80;

export function createDesktopReleaseEvents(manifestPath) {
  const clients = new Set();
  let watcher, heartbeat, settle, version;

  function closeWatch() {
    watcher?.close();
    watcher = undefined;
    clearInterval(heartbeat);
    clearTimeout(settle);
  }

  function send(client, frame) {
    // Reconnecting clients receive the active version. A stalled client can
    // reconnect instead of buffering an indefinite stream of events.
    if (client.destroyed || !client.write(frame)) client.destroy();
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

  return function desktopReleaseEvents(_req, res) {
    if (!watcher && !startWatch()) {
      res.writeHead(503, { "Cache-Control": "no-store" }).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-store, no-transform",
      "X-Accel-Buffering": "no",
    });
    clients.add(res);
    res.once("close", () => {
      clients.delete(res);
      if (!clients.size) closeWatch();
    });
    send(res, releaseFrame());
  };
}
