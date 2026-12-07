import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repository = "luocheng526/yunyingbu";
const api = `https://api.github.com/repos/${repository}`;
const token = process.env.GH_TOKEN;
assert.ok(token, "GitHub 未提供发布令牌");
const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "zhenxuan-windows-release" };
const root = fileURLToPath(new URL("..", import.meta.url));
const manifestFile = path.join(root, "../xingmai/public/shared/app/desktop-update.json.js");
const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
const tag = "desktop-v" + manifest.version;
const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();

async function request(url, { method = "GET", payload, accepted = [200] } = {}) {
  const response = await fetch(url, {
    method, headers: { ...headers, ...(payload ? { "Content-Type": "application/json" } : {}) },
    body: payload ? JSON.stringify(payload) : undefined, signal: AbortSignal.timeout(30_000),
  });
  if (!accepted.includes(response.status)) throw new Error(`${method} GitHub HTTP ${response.status}`);
  return response.status === 204 ? null : response.json();
}

const files = Object.values(manifest.platforms).flatMap(artifact => {
  const name = new URL(artifact.url).pathname.split("/").at(-1);
  return [
    { name, filename: path.join(root, "dist", name), expected: artifact },
    { name: name + ".blockmap", filename: path.join(root, "dist", name + ".blockmap"), expected: artifact.blockMap },
  ];
});
files.push({ name: "desktop-update.json", filename: manifestFile });
for (const file of files) {
  file.size = statSync(file.filename).size;
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file.filename)) hash.update(chunk);
  file.digest = "sha256:" + hash.digest("hex");
  if (file.expected) {
    assert.equal(file.size, file.expected.size);
    assert.equal(file.digest, "sha256:" + file.expected.sha256);
  }
}

const releases = await request(api + "/releases?per_page=15");
let release = releases.find(item => item.tag_name === tag);
if (!release) {
  release = await request(api + "/releases", {
    method: "POST", accepted: [201],
    payload: {
      tag_name: tag, target_commitish: commit, name: "甄选未来 Windows App " + manifest.version,
      body: manifest.notes.map(note => "- " + note).join("\n"), draft: true, make_latest: "true",
    },
  });
}
if (!release.draft) {
  assert.ok(release.assets.some(asset => asset.name === "desktop-update.json" && asset.state === "uploaded"));
  console.log(tag + " 此前已发布，可以复用");
  process.exit(0);
}
assert.equal(release.target_commitish, commit, "同版本已有其他源码提交的草稿");
const uploadRoot = new URL(release.upload_url.split("{", 1)[0]);
assert.equal(uploadRoot.origin, "https://uploads.github.com");

for (const file of files) {
  const existing = release.assets.find(asset => asset.name === file.name);
  if (existing?.state === "uploaded" && existing.digest === file.digest && existing.size === file.size) continue;
  if (existing) {
    assert.ok(["uploaded", "starter"].includes(existing.state));
    await request(api + "/releases/assets/" + existing.id, { method: "DELETE", accepted: [204] });
  }
  const url = new URL(uploadRoot);
  url.searchParams.set("name", file.name);
  const response = await fetch(url, {
    method: "POST", headers: {
      ...headers, "Content-Type": "application/octet-stream", "Content-Length": String(file.size),
    },
    body: createReadStream(file.filename), duplex: "half", signal: AbortSignal.timeout(220_000),
  });
  if (response.status !== 201) throw new Error(`${file.name} 上传失败 HTTP ${response.status}`);
  const asset = await response.json();
  assert.equal(asset.size, file.size);
  assert.equal(asset.digest, file.digest);
  console.log("已上传并验证 " + file.name);
}
release = await request(api + "/releases/" + release.id, {
  method: "PATCH", payload: { draft: false, make_latest: "true" },
});
assert.equal(release.draft, false);
for (const file of files) {
  assert.equal(release.assets.find(asset => asset.name === file.name)?.digest, file.digest);
}
console.log(release.html_url);
