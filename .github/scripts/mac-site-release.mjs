import assert from "node:assert/strict";
import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
import { appendFileSync, createReadStream, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { recentDesktopVersions } from "./desktop-release-history.mjs";

const repo = "luocheng526/yunyingbu";
const apiRoot = "https://api.github.com/repos/" + repo;
const releaseRoot = "https://github.com/" + repo + "/releases/download/";
const siteFeed = "https://zx.xingmaierp.cc/shared/app/desktop-update.json.js";
const channelBranch = "desktop-mac-channel";
const manifestName = "desktop-update-mac.json";
const versionPattern = /^0\.3\.(0|[1-9][0-9]{0,4})$/;
const commitPattern = /^[a-f0-9]{40}$/;
const shaPattern = /^[a-f0-9]{64}$/;
const keyPattern = /^[A-Za-z0-9+/]{43}=$/;
const signaturePattern = /^[A-Za-z0-9+/]{86}==$/;
const maxDiskImage = 350 * 1024 * 1024;
const maxBlockMap = 2 * 1024 * 1024;
const imageName = version => "ZhenxuanFuture-" + version + "-mac-universal.dmg";
const macTag = version => "desktop-mac-v" + version;
const windowsTag = version => "desktop-v" + version;
const hash = data => createHash("sha256").update(data).digest("hex");

function number(version) {
  assert.match(version, versionPattern, "Invalid desktop release version");
  const n = Number(version.split(".").at(-1));
  assert.ok(n <= 65535, "Desktop release version exceeds the supported range");
  return n;
}

function versionFromTag(tag, prefix) {
  if (!tag?.startsWith(prefix)) return;
  const version = tag.slice(prefix.length);
  if (versionPattern.test(version) && Number(version.split(".").at(-1)) <= 65535) return version;
}

function releaseAsset(release, filename) {
  return release?.assets?.find(asset => asset.name === filename && asset.state === "uploaded");
}

function assetMatches(release, filename, size, sha256) {
  const asset = releaseAsset(release, filename);
  return asset?.size === size && asset.digest === "sha256:" + sha256;
}

function validateMac(manifest, version = manifest?.version) {
  assert.equal(manifest?.schema, 1);
  assert.equal(manifest.version, version);
  number(version);
  const dm = manifest.platforms?.["darwin-universal"];
  const installer = manifest.platforms?.["darwin-universal-dmg"];
  assert.equal(dm?.url, releaseRoot + macTag(version) + "/" + imageName(version));
  assert.equal(installer?.url, dm.url);
  assert.equal(installer.size, dm.size);
  assert.equal(installer.sha256, dm.sha256);
  assert.match(dm.sha256, shaPattern);
  assert.match(dm.edSignature, signaturePattern);
  assert.ok(Number.isSafeInteger(dm.size) && dm.size >= 1024 && dm.size <= maxDiskImage);
  assert.ok(Number.isSafeInteger(dm.blockMap?.size) && dm.blockMap.size > 0 && dm.blockMap.size <= maxBlockMap);
  assert.match(dm.blockMap.sha256, shaPattern);
  return dm;
}

function githubClient(token, fetchImpl) {
  assert.ok(token, "GitHub workflow token missing");
  const headers = {
    Authorization: "Bearer " + token,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "zhenxuan-mac-site-release"
  };
  return {
    async request(endpoint, { method = "GET", body, accepted = [200] } = {}) {
      const response = await fetchImpl(apiRoot + endpoint, {
        method, redirect: "error", signal: AbortSignal.timeout(30_000),
        headers: { ...headers, ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body)
      });
      if (!accepted.includes(response.status)) throw new Error(method + " GitHub HTTP " + response.status + " for " + endpoint);
      return [204, 404].includes(response.status) ? null : response.json();
    },
    async upload(releaseId, file) {
      assert.ok(Number.isSafeInteger(releaseId));
      const url = "https://uploads.github.com/repos/" + repo + "/releases/" + releaseId + "/assets?name=" + encodeURIComponent(file.name);
      const response = await fetchImpl(url, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(360_000),
        headers: { ...headers, "Content-Type": "application/octet-stream", "Content-Length": String(file.size) },
        body: Readable.toWeb(createReadStream(file.filename)), duplex: "half"
      });
      if (response.status !== 201) throw new Error("GitHub asset upload HTTP " + response.status + " for " + file.name);
      return response.json();
    }
  };
}

async function publicJSON(fetchImpl, url, { redirects = "error", expected } = {}) {
  const response = await fetchImpl(url, { cache: "no-store", redirect: redirects, signal: AbortSignal.timeout(25_000) });
  assert.ok(response.ok, "Release metadata HTTP " + response.status + " at " + url);
  if (redirects === "follow" && response.url) {
    const { protocol, hostname } = new URL(response.url);
    assert.ok(protocol === "https:" && ["github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"].includes(hostname));
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.ok(bytes.length <= 65_536, "Release metadata is too large");
  if (expected) {
    assert.equal(bytes.length, expected.size);
    assert.equal("sha256:" + hash(bytes), expected.digest);
  }
  return { data: JSON.parse(bytes.toString("utf8")), bytes };
}

async function activeSite(fetchImpl) {
  const { data } = await publicJSON(fetchImpl, siteFeed);
  assert.equal(data.schema, 1);
  number(data.version);
  return data.version;
}

async function readChannel(api) {
  const resource = await api.request("/contents/" + manifestName + "?ref=" + channelBranch);
  assert.match(resource.sha, /^[a-f0-9]{40}$/);
  assert.equal(resource.encoding, "base64");
  assert.ok(resource.size <= 65_536);
  const manifest = JSON.parse(Buffer.from(resource.content, "base64").toString("utf8"));
  validateMac(manifest);
  return { sha: resource.sha, manifest };
}

async function findReleasesSince(api, from, through) {
  const windows = new Set();
  const mac = new Map();
  // GitHub sorts releases by tag commit date. A delayed Mac artifact can be
  // interleaved with newer Windows releases, so accumulate across pages.
  for (let page = 1; page <= 30; page++) {
    const releases = await api.request("/releases?per_page=100&page=" + page);
    assert.ok(Array.isArray(releases));
    for (const release of releases) {
      const m = versionFromTag(release.tag_name, "desktop-mac-v");
      if (m && number(m) > from && number(m) <= through) mac.set(m, release);
      const w = versionFromTag(release.tag_name, "desktop-v");
      if (w && number(w) > from && number(w) <= through && !release.draft && !release.prerelease &&
          releaseAsset(release, "desktop-update.json")) windows.add(w);
    }
    if (releases.length < 100) return { windows, mac };
  }
  throw new Error("Could not finish scanning approved Windows releases");
}

async function approvedWindows(api, fetchImpl, version) {
  assert.ok(number(version) <= number(await activeSite(fetchImpl)), "Site has not published that version");
  const release = await api.request("/releases/tags/" + windowsTag(version));
  assert.ok(!release.draft && !release.prerelease);
  const asset = releaseAsset(release, "desktop-update.json");
  assert.ok(asset);
  const { data } = await publicJSON(fetchImpl, releaseRoot + windowsTag(version) + "/desktop-update.json",
    { redirects: "follow", expected: asset });
  assert.equal(data.schema, 1);
  assert.equal(data.version, version);
  assert.ok(Number.isFinite(Date.parse(data.publishedAt)));
  return data;
}

async function macBuildSource(api, version) {
  const tag = await api.request("/git/ref/tags/" + windowsTag(version));
  assert.equal(tag.object?.type, "commit", "Windows release tag must point directly to its source commit");
  const source = tag.object.sha;
  assert.match(source, commitPattern, "Windows release tag returned an invalid source commit");
  // Accept the exact pre-cutover Windows source if it was published during the migration.
  if (source === "89308614a179bd8891df87bac353686d6c46275f") return "8d4225c8a50296392f45b03b157cceaeccb3c039";
  return source;
}

export async function planMacRelease({ token, fetchImpl = fetch }) {
  const api = githubClient(token, fetchImpl);
  const [site, channel] = await Promise.all([activeSite(fetchImpl), readChannel(api)]);
  const from = number(channel.manifest.version);
  const through = number(site);
  if (through <= from) return null;
  const { windows, mac } = await findReleasesSince(api, from, through);
  assert.ok(windows.has(site), "Active Windows release was not found in published GitHub releases");
  const version = [...windows].sort((left, right) => number(left) - number(right))[0];
  const release = mac.get(version);
  if (release && !release.draft) return { version, mode: "repair" };
  return { version, mode: "build", source: await macBuildSource(api, version) };
}

async function signFiles(directory, version, privateKeyBase64, pinnedPublicKey, approval) {
  assert.match(pinnedPublicKey, keyPattern, "Missing repository Sparkle public key");
  assert.ok(privateKeyBase64, "The protected mac-release environment has no Sparkle key");
  const key = createPrivateKey({ key: Buffer.from(privateKeyBase64.trim(), "base64"), format: "der", type: "pkcs8" });
  assert.equal(key.asymmetricKeyType, "ed25519");
  assert.equal(createPublicKey(key).export({ format: "der", type: "spki" }).subarray(-32).toString("base64"), pinnedPublicKey,
    "The release signing key does not match installed Mac clients");
  const name = imageName(version);
  const dmgPath = path.join(directory, name);
  const mapPath = dmgPath + ".blockmap";
  const { size } = statSync(dmgPath);
  assert.ok(size >= 1024 && size <= maxDiskImage, "Unexpected DMG size");
  const image = readFileSync(dmgPath);
  assert.equal(image.subarray(-512, -508).toString("ascii"), "koly", "Artifact is not a UDIF installer image");
  const { size: mapSize } = statSync(mapPath);
  assert.ok(mapSize > 0 && mapSize <= maxBlockMap);
  const map = readFileSync(mapPath);
  const blocks = JSON.parse(gunzipSync(map, { maxOutputLength: 4 * 1024 * 1024 }));
  const sizes = blocks.files?.[0]?.sizes;
  assert.ok(blocks.version === "2" && blocks.files.length === 1 && blocks.files[0].offset === 0 && Array.isArray(sizes));
  assert.ok(sizes.every(block => Number.isSafeInteger(block) && block > 0));
  assert.equal(sizes.reduce((total, size) => total + size, 0), image.length);
  const installer = { url: releaseRoot + macTag(version) + "/" + name, size, sha256: hash(image) };
  const manifest = {
    schema: 1, version, publishedAt: approval.publishedAt, notes: ["已同步版本发布中心的正式版本。"],
    platforms: {
      "darwin-universal-dmg": installer,
      "darwin-universal": { ...installer, edSignature: sign(null, image, key).toString("base64"),
        blockMap: { size: mapSize, sha256: hash(map) } }
    }
  };
  validateMac(manifest, version);
  return { manifest, files: [
    { name, filename: dmgPath, size, sha256: installer.sha256 },
    { name: name + ".blockmap", filename: mapPath, size: mapSize, sha256: hash(map) }
  ] };
}

async function readPublicMac(fetchImpl, release, version) {
  const asset = releaseAsset(release, manifestName);
  assert.ok(!release.draft && asset && asset.size <= 65_536);
  const { data, bytes } = await publicJSON(fetchImpl, releaseRoot + macTag(version) + "/" + manifestName,
    { redirects: "follow", expected: asset });
  const image = validateMac(data, version);
  assert.ok(assetMatches(release, imageName(version), image.size, image.sha256));
  assert.ok(assetMatches(release, imageName(version) + ".blockmap", image.blockMap.size, image.blockMap.sha256));
  return bytes;
}

async function advanceChannel(api, fetchImpl, version, manifestBytes) {
  const previous = await readChannel(api);
  if (number(previous.manifest.version) >= number(version)) return;
  assert.ok(number(await activeSite(fetchImpl)) >= number(version));
  await api.request("/contents/" + manifestName, {
    method: "PUT",
    body: { message: "Publish Sparkle Mac " + version, branch: channelBranch,
      sha: previous.sha, content: manifestBytes.toString("base64") }
  });
  const next = await readChannel(api);
  assert.ok(number(next.manifest.version) >= number(version), "Mac channel write did not become active");
}

export async function publishMacRelease({
  version, token, mode, source, directory, privateKeyBase64, pinnedPublicKey,
  fetchImpl = fetch, pause = wait
}) {
  number(version);
  assert.ok(["build", "repair"].includes(mode));
  const api = githubClient(token, fetchImpl);
  const approval = await approvedWindows(api, fetchImpl, version);
  const channel = await readChannel(api);
  if (number(channel.manifest.version) >= number(version)) return;
  const tag = macTag(version);
  let release = await api.request("/releases/tags/" + tag, { accepted: [200, 404] });
  if (!release) {
    const { mac } = await findReleasesSince(api, number(channel.manifest.version), number(version));
    release = mac.get(version);
  }
  if (release && !release.draft) {
    await advanceChannel(api, fetchImpl, version, await readPublicMac(fetchImpl, release, version));
    return;
  }
  assert.equal(mode, "build", "Expected Mac release still needs a build");
  assert.equal(source, await macBuildSource(api, version), "Mac artifact source must match the approved Windows release");
  const { manifest, files } = await signFiles(directory, version, privateKeyBase64, pinnedPublicKey, approval);
  manifest.recentVersions = await recentDesktopVersions(version, "mac", api.request);
  const manifestData = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
  const manifestFile = path.join(directory, manifestName);
  writeFileSync(manifestFile, manifestData);
  files.push({ name: manifestName, filename: manifestFile, size: manifestData.length, sha256: hash(manifestData) });
  if (!release) {
    release = await api.request("/releases", {
      method: "POST", accepted: [201], body: { tag_name: tag, target_commitish: source, draft: true,
        prerelease: true, make_latest: "false", name: "甄选未来 Mac " + version,
        body: "版本发布中心已正式发布此版本。适用于 Apple 芯片和 Intel Mac。" }
    });
  }
  // A Mac build can be repacked with different bytes on retry. Drafts have
  // never been offered to users, so replace partial or stale draft assets.
  assert.equal(release.draft, true);
  if (release.target_commitish !== source) {
    release = await api.request("/releases/" + release.id, { method: "PATCH", body: { target_commitish: source } });
    assert.equal(release.draft, true);
    assert.equal(release.target_commitish, source);
  }
  for (const file of files) {
    if (assetMatches(release, file.name, file.size, file.sha256)) continue;
    const old = release.assets.find(asset => asset.name === file.name);
    if (old) await api.request("/releases/assets/" + old.id, { method: "DELETE", accepted: [204] });
    const asset = await api.upload(release.id, file);
    assert.ok(assetMatches({ assets: [asset] }, file.name, file.size, file.sha256));
  }
  await approvedWindows(api, fetchImpl, version);
  assert.equal(source, await macBuildSource(api, version), "Windows release source changed while staging the Mac release");
  release = await api.request("/releases/" + release.id, {
    method: "PATCH", body: { draft: false, prerelease: true, make_latest: "false" }
  });
  assert.ok(!release.draft);
  assert.ok(files.every(file => assetMatches(release, file.name, file.size, file.sha256)));
  let published;
  for (let attempt = 0; attempt < 5; attempt++) {
    try { published = await readPublicMac(fetchImpl, release, version); break; }
    catch (error) {
      if (attempt === 4) throw error;
      await pause(3000);
    }
  }
  await advanceChannel(api, fetchImpl, version, published);
}

async function main() {
  const [mode] = process.argv.slice(2);
  const token = process.env.GH_TOKEN;
  if (mode === "plan") {
    const plan = await planMacRelease({ token });
    if (plan) {
      const outputs = Object.entries(plan).map(([key, value]) => key + "=" + value);
      appendFileSync(process.env.GITHUB_OUTPUT, outputs.join("\n") + "\n");
    } else console.log("Mac channel is current for the approved site version");
  } else if (mode === "publish") {
    await publishMacRelease({ token, version: process.env.MAC_RELEASE_VERSION, mode: process.env.MAC_RELEASE_MODE,
      source: process.env.MAC_DESKTOP_SOURCE, directory: process.env.MAC_ARTIFACT_DIR,
      privateKeyBase64: process.env.ZX_SPARKLE_PRIVATE_KEY_B64, pinnedPublicKey: process.env.ZX_SPARKLE_PUBLIC_KEY });
  } else throw new Error("Expected plan or publish");
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
