import "./_memory-env.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { EventEmitter } from "node:events";
import { commitVerifiedProfile } from "../src/modules/home/profile-recovery.js";
import { loginPageAction } from "../src/modules/home/jingmai-desk.js";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "identity-profile-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const target = path.join(root, "p_" + "a".repeat(40));
  fs.mkdirSync(target);
  fs.writeFileSync(path.join(target, "Cookies"), "old-session");
  const candidate = fs.mkdtempSync(target + ".repair-");
  fs.mkdirSync(path.join(candidate, "Local Storage"));
  fs.writeFileSync(path.join(candidate, "Cookies"), "verified-session");
  fs.writeFileSync(path.join(candidate, "Local Storage", "identity"), "verified-browser-state");
  return { root, target, candidate, verified: true, stopped: true, available: () => true };
}

test("verified profile handoff keeps complete browser storage and one rollback copy", t => {
  const f = fixture(t);
  assert.equal(commitVerifiedProfile(f), true);
  assert.equal(fs.readFileSync(path.join(f.target, "Cookies"), "utf8"), "verified-session");
  assert.equal(fs.readFileSync(path.join(f.target, "Local Storage", "identity"), "utf8"), "verified-browser-state");
  assert.equal(fs.readFileSync(path.join(f.target + ".identity-backup", "Cookies"), "utf8"), "old-session");
  assert.equal(fs.existsSync(f.candidate), false);
  const next = fs.mkdtempSync(f.target + ".repair-");
  fs.writeFileSync(path.join(next, "Cookies"), "next-verified-session");
  assert.equal(commitVerifiedProfile({ ...f, candidate: next }), true);
  assert.equal(fs.readFileSync(path.join(f.target + ".identity-backup", "Cookies"), "utf8"), "verified-session");
});

for (const reason of ["unverified", "running", "busy", "outside", "wrong-shop", "lock"]) {
  test(`profile repair leaves the old session intact when ${reason}`, t => {
    const f = fixture(t);
    if (reason === "unverified") f.verified = false;
    if (reason === "running") f.stopped = false;
    if (reason === "busy") f.available = () => false;
    if (reason === "outside") f.candidate = path.join(f.root, "unrelated");
    if (reason === "wrong-shop") f.target = path.join(f.root, "p_" + "b".repeat(40));
    if (reason === "lock") fs.writeFileSync(path.join(f.target, "SingletonLock"), "busy");
    assert.equal(commitVerifiedProfile(f), false);
    assert.equal(fs.readFileSync(path.join(f.root, "p_" + "a".repeat(40), "Cookies"), "utf8"), "old-session");
  });
}

test("a failed profile swap restores the old directory and retains the verified candidate", t => {
  const f = fixture(t);
  const io = { ...fs, renameSync(from, to) { if (from === f.candidate) throw new Error("disk failure"); fs.renameSync(from, to); } };
  assert.equal(commitVerifiedProfile(f, io), false);
  assert.equal(fs.readFileSync(path.join(f.target, "Cookies"), "utf8"), "old-session");
  assert.equal(fs.readFileSync(path.join(f.candidate, "Cookies"), "utf8"), "verified-session");
});

test("a substituted profile directory link cannot delete or replace its destination", t => {
  const f = fixture(t);
  const outside = path.join(f.root, "unrelated-login");
  fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, "Cookies"), "do-not-touch");
  fs.rmSync(f.candidate, { recursive: true });
  fs.symlinkSync(outside, f.candidate, "junction");
  assert.equal(commitVerifiedProfile(f), false);
  assert.equal(fs.readFileSync(path.join(outside, "Cookies"), "utf8"), "do-not-touch");
  assert.equal(fs.readFileSync(path.join(f.target, "Cookies"), "utf8"), "old-session");
});

const source = fs.readFileSync(new URL("../src/modules/home/jingmai-desk.js", import.meta.url), "utf8");
function extract(start, end) { return source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start))).replace(/^export /, ""); }
for (const [verified, commit] of [[true, true], [true, false], [false, true]]) {
  test(`only an accepted login hands its profile to the collector (verified=${verified}, commit=${commit})`, async () => {
    const chrome = new EventEmitter(); chrome.exitCode = null;
    const desk = { chrome, ws: {}, store: "本店", identity: { key: "p_bound" }, repairTarget: "/profiles/p_bound",
      dir: "/profiles/p_bound.repair-owned", identityVerified: verified, persistProfile: false };
    let adopted = 0;
    const context = vm.createContext({ current: desk, readerDesk: null, openTicket: 0, loginVisible: true, shotCache: {}, booting: null,
      setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, process: { platform: "linux" },
      deskUsable: () => true, send: async () => {}, readdirSync: () => [],
      discard: value => { assert.equal(value.persistProfile, verified && commit); chrome.exitCode = 0; chrome.emit("exit"); },
      commitVerifiedProfile: options => { assert.equal(options.stopped, true); assert.equal(options.available(), true); adopted++; return true; }
    });
    await vm.runInContext(extract("export async function closeDesk(", "async function readLoginPage") +
      `\ncloseDesk({commitProfile:${commit}})`, context);
    assert.equal(adopted, verified && commit ? 1 : 0);
  });
}

test("normal login typing detects a remounted form and refills before reporting ready", async () => {
  const fields = {}, typed = [];
  let active, hydration = true;
  const result = await vm.runInNewContext(extract("async function fillLoginOnDesk", "async function verifiedDeskSession") +
    '\nfillLoginOnDesk({}, "fixture-account", "fixture-secret")', {
      loginPageAction, frameIds: async () => [""],
      sleep: async () => { if (hydration) { hydration = false; fields.account = ""; fields.password = ""; } },
      send: async (_ws, method, params) => {
        if (method === "Input.insertText") { fields[active] = params.text; typed.push(active); return {}; }
        assert.equal(method, "Runtime.evaluate");
        const marker = ")(document, ";
        const action = JSON.parse(params.expression.slice(params.expression.lastIndexOf(marker) + marker.length, -1));
        if (action.locateLoginField) { active = action.locateLoginField; return { result: { value: { kind: "field" } } }; }
        return { result: { value: { account: fields.account === action.matchesFilled.loginName,
          password: fields.password === action.matchesFilled.password } } };
      }
    });
  assert.equal(result, true);
  assert.deepEqual(typed, ["account", "password", "account", "password"]);
});
