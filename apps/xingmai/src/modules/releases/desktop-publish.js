import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";

export const DESKTOP_MANIFEST = "public/shared/app/desktop-update.json.js";
const BUILD_REQUEST = "public/shared/app/desktop-build-request.json.js";
const REPOSITORY = "https://github.com/luocheng526/yunyingbu/releases/download/";
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const HASH = /^[a-f0-9]{64}$/;
const BUILD_LIMIT_MS = 25 * 60_000;

export function desktopVersion(siteVersion) {
  const revision = /^0\.1\.(0|[1-9]\d*)(?:-|$)/.exec(siteVersion)?.[1];
  if (!revision || Number(revision) > 65_535) throw new Error("无法从发布单分配 Windows App 版本");
  return "0.3." + revision;
}

export function writeDesktopJson(filename, contents) {
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  const staged = filename + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(staged, JSON.stringify(contents, null, 2) + "\n");
    fs.renameSync(staged, filename);
  } finally {
    fs.rmSync(staged, { force: true });
  }
}

function assertArtifact(artifact, max) {
  if (!artifact || !Number.isSafeInteger(artifact.size) || artifact.size <= 0 ||
      artifact.size > max || !HASH.test(artifact.sha256)) throw new Error("Windows 发布制品校验信息无效");
}

export function verifyDesktopManifest(data, version) {
  if (data?.schema !== 1 || data.version !== version || !VERSION.test(version) ||
      !Number.isFinite(Date.parse(data.publishedAt)) || !Array.isArray(data.notes) ||
      data.notes.length > 20 || data.notes.some(note => typeof note !== "string" || note.length > 500)) {
    throw new Error("Windows 发布清单版本或格式无效");
  }
  for (const [platform, prefix] of [["win32-x64", ""], ["win32-x64-setup", "Setup-"]]) {
    const artifact = data.platforms?.[platform];
    assertArtifact(artifact, 350 * 1024 * 1024);
    assertArtifact(artifact.blockMap, 2 * 1024 * 1024);
    const expected = REPOSITORY + `desktop-v${version}/ZhenxuanFuture-${prefix}${version}-win-x64.exe`;
    if (artifact.url !== expected || artifact.size < 1024) throw new Error("Windows 安装包来源或大小无效");
  }
  return data;
}

function compareVersions(a, b) {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

export async function prepareDesktopPublish({ item, liveRoot, fetchImpl = fetch, wait = sleep, now = Date.now, timeout = BUILD_LIMIT_MS }) {
  const version = desktopVersion(item.version);
  const active = JSON.parse(fs.readFileSync(path.join(liveRoot, DESKTOP_MANIFEST), "utf8")).version;
  if (!VERSION.test(active) || compareVersions(version, active) <= 0) {
    throw new Error("Windows 安装包版本必须高于官网现用版本");
  }
  const requestPath = path.join(liveRoot, BUILD_REQUEST);
  const request = { schema: 1, version, expiresAt: now() + timeout };
  const url = REPOSITORY + `desktop-v${version}/desktop-update.json`;
  writeDesktopJson(requestPath, request);
  try {
    let lastStatus = 404;
    while (now() < request.expiresAt) {
      let response;
      try {
        response = await fetchImpl(url, { cache: "no-store", signal: AbortSignal.timeout(12_000) });
      } catch {
        lastStatus = "连接超时";
      }
      if (response) {
        lastStatus = response.status;
        if (response.ok) return verifyDesktopManifest(await response.json(), version);
        await response.body?.cancel().catch(() => {});
      }
      await wait(10_000);
    }
    throw new Error(`等待 Windows 安装包 ${version} 超时（GitHub ${lastStatus}），本单未上线`);
  } finally {
    // Never delete a newer request left by a different release process.
    let current;
    try { current = JSON.parse(fs.readFileSync(requestPath, "utf8")); } catch {}
    if (current?.version === version && current.expiresAt === request.expiresAt) fs.rmSync(requestPath, { force: true });
  }
}
