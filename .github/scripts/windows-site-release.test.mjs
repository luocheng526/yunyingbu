import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { manageWindowsRelease } from "./windows-site-release.mjs";

test("adds the current Windows history to a staged installer at approval", async () => {
  const version = "0.3.111";
  const commit = "a".repeat(40);
  const ticket = "rel-20";
  const sha256 = "b".repeat(64);
  const root = "https://github.com/luocheng526/yunyingbu/releases/download/desktop-v" + version + "/";
  const manifest = { schema: 1, version, publishedAt: "2026-12-12T00:00:00Z", notes: [], platforms: {} };
  const staged = { id: 20, tag_name: "desktop-stage-" + ticket + "-" + version,
    draft: true, target_commitish: commit, assets: [],
    upload_url: "https://uploads.github.com/repos/example/releases/20/assets{?name}" };
  const digest = bytes => "sha256:" + createHash("sha256").update(bytes).digest("hex");
  for (const [platform, prefix] of [["win32-x64", ""], ["win32-x64-setup", "Setup-"]]) {
    const name = "ZhenxuanFuture-" + prefix + version + "-win-x64.exe";
    manifest.platforms[platform] = { url: root + name, size: 1024, sha256, blockMap: { size: 20, sha256 } };
    staged.assets.push({ name, state: "uploaded", size: 1024, digest: "sha256:" + sha256 },
      { name: name + ".blockmap", state: "uploaded", size: 20, digest: "sha256:" + sha256 });
  }
  const original = Buffer.from(JSON.stringify(manifest));
  const manifestName = "desktop-update.json";
  staged.assets.push({ id: 30, name: manifestName, state: "uploaded", size: original.length, digest: digest(original) });
  const published = [101, 102, 104, 105, 106, 107, 108, 109, 110].map(revision => ({
    tag_name: "desktop-v0.3." + revision, published_at: manifest.publishedAt,
    assets: [{ name: manifestName, state: "uploaded" }],
  }));
  published.push({ ...published[0], tag_name: "desktop-v0.3.103", draft: true });
  published.push({ ...published[0], tag_name: "desktop-mac-v0.3.103", prerelease: true,
    assets: [{ name: "desktop-update-mac.json", state: "uploaded" }] });
  let uploaded;
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input);
    if (url.hostname === "zx.xingmaierp.cc") {
      return Response.json({ schema: 1, version, ticket, expiresAt: 200 });
    }
    if (url.hostname === "uploads.github.com") {
      assert.equal(url.searchParams.get("name"), manifestName);
      assert.equal(staged.draft, true);
      uploaded = JSON.parse(options.body);
      const asset = { id: 31, name: manifestName, state: "uploaded", size: options.body.length, digest: digest(options.body) };
      staged.assets.push(asset);
      return Response.json(asset, { status: 201 });
    }
    if (url.pathname.endsWith("/releases")) return Response.json([staged, ...published]);
    if (url.pathname.endsWith("/releases/assets/30")) {
      if (!options.method) return new Response(original);
      assert.equal(options.method, "DELETE");
      staged.assets = staged.assets.filter(asset => asset.id !== 30);
      return new Response(null, { status: 204 });
    }
    assert.ok(url.pathname.endsWith("/releases/20"));
    assert.equal(options.method, "PATCH");
    assert.ok(uploaded);
    Object.assign(staged, JSON.parse(options.body));
    return Response.json(staged);
  };
  assert.equal(await manageWindowsRelease({
    mode: "reuse", version, ticket, token: "TEST", commit, fetchImpl, now: () => 100,
  }), true);
  assert.deepEqual(uploaded.recentVersions, [111, 110, 109, 108, 107, 106, 105, 104, 102, 101].map(n => "0.3." + n));
  assert.deepEqual(uploaded.platforms, manifest.platforms);
});
