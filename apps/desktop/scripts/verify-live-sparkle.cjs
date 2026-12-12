const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const { once } = require('node:events');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { root, run, prepareSparkle, buildApp, dmgVersion } = require('./pack-sparkle.cjs');
const { FEED_URL, MAC_CHANNEL_URL, macManifestUrl, validateManifest, newerVersion } = require('../update-policy.cjs');

const read = async url => {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error('HTTP ' + response.status + ': ' + url);
  return response.json();
};

async function waitFor(name, check, timeout = 120_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await delay(200);
  }
  throw new Error('Timed out: ' + name);
}

async function evaluate(target, expression) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  try {
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    const result = new Promise((resolve, reject) => {
      socket.addEventListener('message', ({ data }) => {
        const message = JSON.parse(data);
        if (message.id !== 1) return;
        if (message.error || message.result.exceptionDetails) reject(new Error(JSON.stringify(message)));
        else resolve(message.result.result.value);
      });
      socket.addEventListener('error', reject, { once: true });
    });
    socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
    return await result;
  } finally { socket.close(); }
}

async function main() {
  const [previous, version] = process.argv.slice(2);
  assert.ok(newerVersion(version, previous));
  assert.equal(process.platform, 'darwin');
  const official = await read(FEED_URL);
  assert.ok(official.version === version || newerVersion(official.version, version));
  const release = await waitFor('published Mac update and stable channel', async () => {
    try {
      const [manifest, channel] = await Promise.all([read(macManifestUrl(version)), read(MAC_CHANNEL_URL + '?verification=' + Date.now())]);
      const approved = validateManifest(manifest, { mac: true });
      if (approved.version === version && channel.version === version &&
          channel.platforms['darwin-universal'].sha256 === approved.sha256 &&
          channel.platforms['darwin-universal'].edSignature === approved.edSignature) return approved;
    } catch { /* wait for release assets and channel propagation */ }
    await delay(2500);
  }, 240_000);

  const install = '/Applications/甄选未来.app';
  assert.ok(!fs.existsSync(install), 'A pre-existing installation is present on the runner');
  const plist = path.join(install, 'Contents', 'Info.plist');
  const executable = path.join(install, 'Contents', 'MacOS', '甄选未来');
  const name = '^' + executable.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&') + '( |$)';
  function pids() {
    try {
      return run('/usr/bin/pgrep', ['-f', name], { encoding: 'utf8', stdio: 'pipe' }).trim().split(/\s+/);
    } catch { return []; }
  }
  function installedVersion() {
    try {
      return run('/usr/libexec/PlistBuddy', ['-c', 'Print CFBundleShortVersionString', plist],
        { encoding: 'utf8', stdio: 'pipe' }).trim();
    } catch { return ''; }
  }

  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'zx-sparkle-live-'));
  const log = path.join(scratch, 'app.log');
  let installed = false;
  try {
    const sparkle = prepareSparkle(scratch);
    const old = buildApp({ version: previous, publicKey: process.env.ZX_SPARKLE_PUBLIC_KEY, sparkle,
      destination: path.join(scratch, 'baseline') });
    run('/usr/bin/ditto', [old, install]);
    installed = true;
    assert.equal(installedVersion(), previous);

    const probe = http.createServer();
    probe.listen(0, '127.0.0.1');
    await once(probe, 'listening');
    const debugPort = probe.address().port;
    await new Promise(resolve => probe.close(resolve));
    run('/usr/bin/open', ['-n', '-a', install, '--stdout', log, '--stderr', log, '--args', '--remote-debugging-port=' + debugPort]);
    const before = await waitFor('old app process', () => pids()[0], 20_000);
    async function find(matchesUrl, expression) {
      try {
        const response = await fetch('http://127.0.0.1:' + debugPort + '/json/list', { signal: AbortSignal.timeout(2500) });
        const targets = await response.json();
        const target = targets.find(entry => entry.type === 'page' && matchesUrl(entry.url));
        if (target && await evaluate(target, expression)) return target;
      } catch {}
    }

    const companyOrigin = new URL(FEED_URL).origin;
    const workspace = await waitFor('toolbar shows verified update from the official release', () =>
      find(url => url.startsWith(companyOrigin + '/'), 'document.querySelector("#xd-update-entry")?.textContent === "新版已就绪"'), 160_000);
    console.log('PASS: the company release feed and GitHub download displayed 新版已就绪 in the toolbar for ' + version);
    await evaluate(workspace, 'document.querySelector("#xd-update-entry").click()');
    const panel = await waitFor('update and restart button', () =>
      find(url => url.split('?')[0].endsWith('/update-window.html'),
        'document.visibilityState === "visible" && document.querySelector("#primary")?.textContent === "更新并重启"'));
    await evaluate(panel, 'setTimeout(() => document.querySelector("#primary").click(), 30)');
    const after = await waitFor('same installed bundle replaced and relaunched', () => {
      if (installedVersion() !== version) return false;
      const active = pids();
      return !active.includes(before) && active[0];
    }, 150_000);
    run('/usr/bin/codesign', ['--verify', '--deep', '--strict', install]);
    console.log('PASS: one click restarted the real installed app, ' + previous + ' → ' + version + ', new PID ' + after);

    const dist = path.join(root, 'dist');
    fs.mkdirSync(dist, { recursive: true });
    const officialImage = path.join(dist, dmgVersion(version));
    run('/usr/bin/curl', ['-fsSL', '--retry', '3', '--max-time', '180', '-o', officialImage, release.url]);
    const digest = createHash('sha256');
    for await (const chunk of fs.createReadStream(officialImage)) digest.update(chunk);
    assert.equal(digest.digest('hex'), release.sha256);
    console.log('PASS: distributed DMG hash matches the exact update the app installed');
  } catch (error) {
    if (fs.existsSync(log)) console.error(fs.readFileSync(log, 'utf8').slice(-16000));
    throw error;
  } finally {
    if (installed) {
      for (const pid of pids()) {
        try { process.kill(Number(pid), 'SIGTERM'); } catch {}
      }
    }
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
