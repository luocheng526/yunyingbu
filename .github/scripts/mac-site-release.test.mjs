import assert from "node:assert/strict";
import { createHash, createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { planMacRelease, publishMacRelease } from "./mac-site-release.mjs";

const repo = "luocheng526/yunyingbu";
const root = "https://github.com/" + repo + "/releases/download/";
const current = "0.3.1758";
const next = "0.3.1759";
const nextAfter = "0.3.1761";
const source = "a".repeat(40);
const updatedSource = "b".repeat(40);
const image = version => "ZhenxuanFuture-" + version + "-mac-universal.dmg";
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const encode = object => Buffer.from(JSON.stringify(object));
const hash = "a".repeat(64);

function publishedManifest(version) {
  const installer = { url: root + "desktop-mac-v" + version + "/" + image(version), size: 4096, sha256: hash };
  return { schema: 1, version, platforms: {
    "darwin-universal-dmg": installer,
    "darwin-universal": { ...installer, edSignature: "a".repeat(86) + "==", blockMap: { size: 200, sha256: hash } }
  } };
}

function simulate({ active = nextAfter, windows = [current, next, nextAfter], existing = [] } = {}) {
  const posted = [];
  const controls = [];
  const windowsData = version => ({ schema: 1, version, publishedAt: "2026-12-10T03:30:00Z" });
  let channel = encode(publishedManifest(current));
  const versionReleases = new Map(windows.map(version => ["desktop-v" + version, {
    tag_name: "desktop-v" + version,
    draft: false,
    assets: [{ name: "desktop-update.json", state: "uploaded", size: encode(windowsData(version)).length,
      digest: "sha256:" + digest(encode(windowsData(version))) }]
  }]));
  for (const release of existing) versionReleases.set(release.tag_name, release);
  const windowsSources = new Map(windows.map(version => [version, version === nextAfter ? updatedSource : source]));
  const bytesByName = new Map();
  const releases = () => [...versionReleases.values()];
  const response = (data, status = 200) => new Response(JSON.stringify(data), { status });
  const fetchImpl = async (value, options = {}) => {
    const url = new URL(value);
    const method = options.method || "GET";
    const body = typeof options.body === "string" ? JSON.parse(options.body) : undefined;
    if (url.hostname === "zx.xingmaierp.cc") {
      assert.equal(options.headers?.Authorization, undefined);
      return response({ schema: 1, version: active });
    }
    if (url.hostname === "github.com") {
      assert.equal(options.headers?.Authorization, undefined);
      const version = url.pathname.match(/desktop-v(0\.3\.\d+)\/desktop-update\.json$/)?.[1];
      if (version) return response(windowsData(version));
      const match = url.pathname.match(/desktop-mac-v(0\.3\.\d+)\/desktop-update-mac\.json$/);
      assert.ok(match);
      return new Response(bytesByName.get("desktop-update-mac.json") || encode(publishedManifest(match[1])));
    }
    assert.equal(options.headers.Authorization, "Bearer TEST");
    if (url.hostname === "uploads.github.com") {
      const name = url.searchParams.get("name");
      const bytes = Buffer.from(await new Response(options.body).arrayBuffer());
      const release = releases().find(entry => entry.id === Number(url.pathname.split("/").at(-2)));
      assert.equal(release.draft, true);
      assert.equal(String(bytes.length), options.headers["Content-Length"]);
      const asset = { id: 100 + posted.length, name, state: "uploaded", size: bytes.length, digest: "sha256:" + digest(bytes) };
      posted.push(name);
      bytesByName.set(name, bytes);
      release.assets.push(asset);
      return response(asset, 201);
    }
    assert.equal(url.hostname, "api.github.com");
    const endpoint = url.pathname.slice("/repos/".length + repo.length);
    if (endpoint === "/contents/desktop-update-mac.json") {
      if (method === "PUT") {
        const release = versionReleases.get("desktop-mac-v" + JSON.parse(Buffer.from(body.content, "base64")).version);
        assert.ok(!release.draft, "Channel cannot point at a draft release");
        channel = Buffer.from(body.content, "base64");
        controls.push("channel");
        return response({});
      }
      return response({ encoding: "base64", sha: "d".repeat(40), size: channel.length, content: channel.toString("base64") });
    }
    if (endpoint === "/releases/tags/" + endpoint.split("/").at(-1)) {
      const found = versionReleases.get(endpoint.split("/").at(-1));
      return found ? response(found) : response({}, 404);
    }
    if (endpoint.startsWith("/git/ref/tags/desktop-v")) {
      const commit = windowsSources.get(endpoint.split("desktop-v").at(-1));
      return commit ? response({ object: { type: "commit", sha: commit } }) : response({}, 404);
    }
    if (endpoint === "/releases" && method === "GET") return response(releases());
    if (endpoint === "/releases" && method === "POST") {
      assert.equal(body.draft, true);
      const release = { ...body, id: 1, assets: [] };
      versionReleases.set(body.tag_name, release);
      controls.push("draft");
      return response(release, 201);
    }
    if (endpoint.startsWith("/releases/assets/") && method === "DELETE") {
      const id = Number(endpoint.split("/").at(-1));
      for (const release of releases()) {
        if (release.draft) release.assets = release.assets.filter(asset => asset.id !== id);
      }
      controls.push("delete draft asset");
      return new Response(null, { status: 204 });
    }
    if (endpoint === "/releases/1" && method === "PATCH") {
      const release = releases().find(entry => entry.id === 1);
      if (body.draft === false) {
        assert.equal(release.assets.length, 3);
        assert.equal(body.make_latest, "false");
        controls.push("publish");
      }
      Object.assign(release, body);
      return response(release);
    }
    throw new Error(method + " " + url);
  };
  return { fetchImpl, posted, controls, bytesByName, versionReleases, windowsSources,
    channelVersion: () => JSON.parse(channel).version };
}

function options(simulation, overrides = {}) {
  return { token: "TEST", version: next, source, mode: "build", pause: async () => {},
    fetchImpl: simulation.fetchImpl, ...overrides };
}

test("selects the oldest pending approved version and skips draft or future Windows releases", async () => {
  const sim = simulate({ windows: [nextAfter, current, "0.3.1762", next] });
  sim.versionReleases.set("desktop-v0.3.1760", {
    tag_name: "desktop-v0.3.1760", draft: true, assets: [{ name: "desktop-update.json", state: "uploaded" }]
  });
  assert.deepEqual(await planMacRelease(options(sim)), { version: next, mode: "build", source });
});

test("returns no build when the Mac channel matches the approved site", async () => {
  const sim = simulate({ active: current });
  assert.equal(await planMacRelease(options(sim)), null);
  assert.deepEqual(sim.controls, []);
});

test("signs only the checked installer, stages all assets, then publishes and advances the channel", async t => {
  const sim = simulate();
  const dir = mkdtempSync(path.join(os.tmpdir(), "zx-mac-ci-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dmg = Buffer.alloc(4096);
  dmg.write("koly", dmg.length - 512);
  writeFileSync(path.join(dir, image(next)), dmg);
  writeFileSync(path.join(dir, image(next) + ".blockmap"), gzipSync(encode({
    version: "2", files: [{ offset: 0, sizes: [2048, 2048] }]
  })));
  const pair = generateKeyPairSync("ed25519");
  const pin = pair.publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("base64");
  const key = pair.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
  sim.versionReleases.set("desktop-mac-v" + next, { id: 1, tag_name: "desktop-mac-v" + next,
    draft: true, target_commitish: source, assets: [{ id: 40, name: image(next), state: "starter" }] });
  sim.versionReleases.set("desktop-mac-v" + current, { id: 2, tag_name: "desktop-mac-v" + current,
    published_at: "2026-12-10T03:20:00Z", draft: false, prerelease: true,
    assets: [{ name: "desktop-update-mac.json", state: "uploaded" }] });
  await publishMacRelease(options(sim, { directory: dir, privateKeyBase64: key, pinnedPublicKey: pin }));
  assert.deepEqual(sim.posted, [image(next), image(next) + ".blockmap", "desktop-update-mac.json"]);
  assert.deepEqual(sim.controls, ["delete draft asset", "publish", "channel"]);
  const manifest = JSON.parse(sim.bytesByName.get("desktop-update-mac.json"));
  assert.deepEqual(manifest.recentVersions, [next, current]);
  const result = manifest.platforms["darwin-universal"];
  assert.ok(verify(null, dmg, createPublicKey(pair.privateKey), Buffer.from(result.edSignature, "base64")));
  assert.equal(sim.channelVersion(), next);
  assert.deepEqual(await planMacRelease(options(sim)), { version: nextAfter, mode: "build", source: updatedSource });
  await publishMacRelease(options(sim, { mode: "repair" }));
  assert.deepEqual(sim.controls, ["delete draft asset", "publish", "channel"]);
});

test("repairs the channel after the Mac assets were already published, without credentials for signing", async () => {
  const published = publishedManifest(next);
  const sim = simulate({ existing: [{ tag_name: "desktop-mac-v" + next, draft: false, assets: [
    { name: "desktop-update-mac.json", state: "uploaded", size: encode(published).length, digest: "sha256:" + digest(encode(published)) },
    { name: image(next), state: "uploaded", size: 4096, digest: "sha256:" + hash },
    { name: image(next) + ".blockmap", state: "uploaded", size: 200, digest: "sha256:" + hash }
  ] }] });
  assert.deepEqual(await planMacRelease(options(sim)), { version: next, mode: "repair" });
  await publishMacRelease(options(sim, { mode: "repair" }));
  assert.deepEqual(sim.posted, []);
  assert.deepEqual(sim.controls, ["channel"]);
  assert.equal(sim.channelVersion(), next);
});

test("rejects any Mac publication ahead of the active site", async () => {
  const sim = simulate({ active: current });
  await assert.rejects(() => publishMacRelease(options(sim)), /Site has not published that version/);
  assert.deepEqual(sim.controls, []);
});

test("rejects a Mac build after the Windows release tag moves to a different source", async () => {
  const sim = simulate();
  const plan = await planMacRelease(options(sim));
  sim.windowsSources.set(next, updatedSource);
  await assert.rejects(() => publishMacRelease(options(sim, plan)), /source must match the approved Windows release/);
  assert.deepEqual(sim.controls, []);
});
