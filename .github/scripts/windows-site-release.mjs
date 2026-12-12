import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, createReadStream, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { recentDesktopVersions } from "./desktop-release-history.mjs";

const repository = "luocheng526/yunyingbu";
const github = "https://api.github.com/repos/" + repository;
const releaseBase = "https://github.com/" + repository + "/releases/download/";
const approvalUrl = "https://zx.xingmaierp.cc/shared/app/desktop-build-request.json.js";
const digestPattern = /^[a-f0-9]{64}$/;
const ticketPattern = /^rel-[1-9][0-9]*$/;

function artifactInfo(artifact, name) {
  assert.ok(artifact && Number.isSafeInteger(artifact.size) && artifact.size > 0);
  assert.match(artifact.sha256, digestPattern);
  return { name, size: artifact.size, digest: "sha256:" + artifact.sha256 };
}

function manifestAssets(manifest, version) {
  assert.equal(manifest.schema, 1);
  assert.equal(manifest.version, version);
  assert.ok(Number.isFinite(Date.parse(manifest.publishedAt)));
  assert.ok(Array.isArray(manifest.notes) && manifest.notes.length <= 20);
  assert.ok(manifest.notes.every(note => typeof note === "string" && note.length <= 500));
  return [["win32-x64", ""], ["win32-x64-setup", "Setup-"]].flatMap(([platform, prefix]) => {
    const name = "ZhenxuanFuture-" + prefix + version + "-win-x64.exe";
    const artifact = manifest.platforms?.[platform];
    assert.equal(artifact?.url, releaseBase + "desktop-v" + version + "/" + name);
    assert.ok(artifact.size >= 1024 && artifact.size <= 350 * 1024 * 1024);
    assert.ok(artifact.blockMap?.size <= 2 * 1024 * 1024);
    return [artifactInfo(artifact, name), artifactInfo(artifact.blockMap, name + ".blockmap")];
  });
}

function assetMatches(asset, expected) {
  return asset?.state === "uploaded" && asset.size === expected.size && asset.digest === expected.digest;
}

export async function manageWindowsRelease({
  mode, version, ticket = "", token, commit, desktopRoot,
  fetchImpl = fetch, now = Date.now
}) {
  assert.match(version, /^0\.3\.(0|[1-9][0-9]{0,4})$/);
  assert.ok(Number(version.split(".").at(-1)) <= 65535);
  assert.ok(!ticket || ticketPattern.test(ticket));
  assert.match(commit, /^[a-f0-9]{40}$/);
  assert.ok(token, "GitHub 未提供发布令牌");
  assert.ok(["prebuild", "reuse", "publish"].includes(mode));
  if (mode === "prebuild") assert.match(ticket, ticketPattern);
  if (mode === "reuse" && !ticket) return false;

  const finalTag = "desktop-v" + version;
  const draftTag = ticket ? "desktop-stage-" + ticket + "-" + version : "";
  const releaseName = "甄选未来 Windows App " + version;
  const headers = {
    Authorization: "Bearer " + token,
    Accept: "application/vnd.github+json",
    "User-Agent": "zhenxuan-windows-release"
  };
  const api = async (endpoint, { method = "GET", payload, status = 200 } = {}) => {
    const response = await fetchImpl(github + endpoint, {
      method,
      headers: { ...headers, ...(payload && { "Content-Type": "application/json" }) },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(30_000)
    });
    if (response.status !== status) throw new Error(method + " GitHub HTTP " + response.status);
    return response.status === 204 ? null : response.json();
  };

  const assertApproval = async () => {
    const response = await fetchImpl(approvalUrl, {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000)
    });
    assert.ok(response.ok, "无法读取批准的 Windows 构建请求");
    const request = await response.json();
    assert.ok(request.schema === 1 && request.version === version &&
      (request.ticket ?? "") === ticket && Number.isFinite(request.expiresAt) &&
      request.expiresAt > now(), "批准的 Windows 构建请求已过期或变更");
  };

  async function findReleases() {
    const found = new Map();
    for (let page = 1; ; page += 1) {
      const releases = await api("/releases?per_page=100&page=" + page);
      for (const release of releases) {
        if (release.tag_name === finalTag || release.tag_name === draftTag) {
          found.set(release.tag_name, release);
        }
      }
      if (releases.length < 100 || (found.has(finalTag) && (!ticket || found.has(draftTag)))) return found;
    }
  }

  async function publish(release, expected, manifest) {
    // Earlier queued releases can become public between prebuild and approval.
    const recentVersions = await recentDesktopVersions(version, "windows", api);
    const body = Buffer.from(JSON.stringify({ ...manifest, recentVersions }, null, 2) + "\n");
    const finalManifest = {
      name: "desktop-update.json", body, size: body.length,
      digest: "sha256:" + createHash("sha256").update(body).digest("hex")
    };
    await assertApproval();
    await uploadAsset(release, finalManifest);
    await assertApproval();
    const result = await api("/releases/" + release.id, {
      method: "PATCH",
      payload: { tag_name: finalTag, draft: false, name: releaseName, make_latest: "true" }
    });
    assert.equal(result.draft, false);
    assert.equal(result.tag_name, finalTag);
    assert.ok([...expected, finalManifest]
      .every(file => assetMatches(result.assets.find(asset => asset.name === file.name), file)));
    return true;
  }

  async function uploadAsset(release, file) {
    const existing = release.assets.find(asset => asset.name === file.name);
    if (assetMatches(existing, file)) return;
    if (existing) {
      assert.ok(["uploaded", "starter"].includes(existing.state));
      await api("/releases/assets/" + existing.id, { method: "DELETE", status: 204 });
    }
    const url = new URL(release.upload_url.split("{", 1)[0]);
    assert.equal(url.origin, "https://uploads.github.com");
    url.searchParams.set("name", file.name);
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/octet-stream", "Content-Length": String(file.size) },
      body: file.body ?? createReadStream(file.filename), duplex: "half", signal: AbortSignal.timeout(220_000)
    });
    if (response.status !== 201) throw new Error(file.name + " 上传失败 HTTP " + response.status);
    assert.ok(assetMatches(await response.json(), file), file.name + " 上传校验失败");
  }

  if (mode !== "prebuild") await assertApproval();
  const releases = await findReleases();
  const published = releases.get(finalTag);
  if (published && !published.draft) {
    assert.ok(published.assets.some(asset => asset.name === "desktop-update.json" && asset.state === "uploaded"));
    return true;
  }

  if (mode === "reuse") {
    const staged = releases.get(draftTag);
    if (published || !staged?.draft || staged.target_commitish !== commit) return false;
    const manifestAsset = staged.assets.find(asset => asset.name === "desktop-update.json");
    if (manifestAsset?.state !== "uploaded" || !Number.isSafeInteger(manifestAsset.id) ||
        !Number.isSafeInteger(manifestAsset.size) || manifestAsset.size < 1 || manifestAsset.size > 65_536 ||
        !manifestAsset.digest?.startsWith("sha256:")) return false;

    let expected, manifest;
    try {
      const response = await fetchImpl(github + "/releases/assets/" + manifestAsset.id, {
        headers: { ...headers, Accept: "application/octet-stream" },
        signal: AbortSignal.timeout(20_000)
      });
      if (!response.ok) return false;
      const data = Buffer.from(await response.arrayBuffer());
      const digest = "sha256:" + createHash("sha256").update(data).digest("hex");
      if (data.length !== manifestAsset.size || digest !== manifestAsset.digest) return false;
      manifest = JSON.parse(data.toString("utf8"));
      expected = manifestAssets(manifest, version);
    } catch {
      return false;
    }
    if (!expected.every(file => assetMatches(staged.assets.find(asset => asset.name === file.name), file))) return false;
    return publish(staged, expected, manifest);
  }

  const manifestFile = path.join(desktopRoot, "../xingmai/public/shared/app/desktop-update.json.js");
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  const files = manifestAssets(manifest, version).map(info => ({
    ...info, filename: path.join(desktopRoot, "dist", info.name)
  }));
  if (mode === "prebuild") files.push({ name: "desktop-update.json", filename: manifestFile });
  for (const file of files) {
    const size = statSync(file.filename).size;
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(file.filename)) hash.update(chunk);
    const digest = "sha256:" + hash.digest("hex");
    if (file.digest) {
      assert.equal(size, file.size);
      assert.equal(digest, file.digest);
    }
    file.size = size;
    file.digest = digest;
  }

  const tag = mode === "prebuild" ? draftTag : finalTag;
  let release = releases.get(tag);
  if (!release) {
    release = await api("/releases", {
      method: "POST", status: 201,
      payload: {
        tag_name: tag, target_commitish: commit, draft: true, make_latest: "false",
        name: releaseName, body: manifest.notes.map(note => "- " + note).join("\n")
      }
    });
  }
  assert.ok(release.draft && release.tag_name === tag && release.target_commitish === commit,
    "同标签已有其他源码提交的发布或草稿");
  for (const file of files) await uploadAsset(release, file);
  if (mode === "prebuild") return true;
  return publish(release, files, manifest);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2];
  const desktopRoot = process.cwd();
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: desktopRoot, encoding: "utf8" }).trim();
  const ready = await manageWindowsRelease({
    mode, commit, desktopRoot, version: process.env.DESKTOP_VERSION,
    ticket: process.env.SITE_RELEASE_TICKET, token: process.env.GH_TOKEN
  });
  if (mode === "reuse") appendFileSync(process.env.GITHUB_OUTPUT, "ready=" + ready + "\n");
}
