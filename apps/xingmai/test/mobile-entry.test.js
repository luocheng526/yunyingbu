import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { createApp } from "../src/app.js";
import { resetStoreForTests } from "../src/modules/profile/auth.js";

const phoneAgents = [
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36",
  "Mozilla/5.0 (Phone; OpenHarmony 5.0) AppleWebKit/537.36 Mobile HuaweiBrowser/15.0"
];
const desktopAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";
const server = createApp().listen(0, "127.0.0.1");
const ready = once(server, "listening");
let base;
let cookie;

before(async () => {
  resetStoreForTests();
  await ready;
  base = "http://127.0.0.1:" + server.address().port;
  const login = await fetch(base + "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "luocheng", password: "ChangeMe123!" })
  });
  assert.equal(login.status, 200);
  cookie = login.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
});
after(() => server.close());

function request(path, userAgent, headers = {}, method = "GET") {
  return fetch(base + path, { method, redirect: "manual", headers: { "User-Agent": userAgent, ...headers } });
}

test("signed-out phones reach the existing company login from old entry links", async () => {
  for (const agent of phoneAgents) {
    for (const path of ["/", "/home", "/home.html", "/index.html"]) {
      const response = await request(path, agent);
      assert.equal(response.status, 302);
      assert.equal(response.headers.get("location"), "/login?mobile=1");
      assert.match(response.headers.get("cache-control"), /no-store/);
      assert.match(response.headers.get("vary"), /User-Agent.*Sec-CH-UA-Mobile/i);
    }
  }
  const login = await request("/login?mobile=1", phoneAgents[0]);
  assert.equal(login.status, 200);
  assert.match(await login.text(), /verificationRequired/);
});

test("signed-in phones go directly to B and reuse their session", async () => {
  for (const path of ["/", "/home", "/home/", "/login?mobile=1", "/home?app=glass"]) {
    const response = await request(path, phoneAgents[0], { cookie });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/mobile/index.html");
  }
  const shell = await request("/mobile/index.html", phoneAgents[0], { cookie });
  assert.equal(shell.status, 200);
  assert.match(await shell.text(), /src="\.\/connected\.mjs"/);
  const me = await request("/api/auth/me", phoneAgents[0], { cookie });
  assert.equal(me.status, 200);
});

test("desktop, explicitly desktop-class requests and API access keep their own entry paths", async () => {
  for (const [agent, headers] of [
    [desktopAgent, {}],
    [desktopAgent + " Electron/33.0.0", { "Sec-CH-UA-Mobile": "?1" }],
    [phoneAgents[1], { "Sec-CH-UA-Mobile": "?0" }],
    [phoneAgents[1], { "Sec-Fetch-Dest": "empty" }]
  ]) {
    const page = await request("/", agent, headers);
    assert.equal(page.status, 200);
    assert.equal(page.headers.get("location"), null);
  }
  const desktopHome = await request("/", desktopAgent, { cookie });
  assert.equal(desktopHome.headers.get("location"), "/home");
  const api = await request("/api/auth/me", phoneAgents[0]);
  assert.equal(api.status, 401);
  const head = await request("/home", desktopAgent, { "Sec-CH-UA-Mobile": "?1" }, "HEAD");
  assert.equal(head.headers.get("location"), "/login?mobile=1");
});
