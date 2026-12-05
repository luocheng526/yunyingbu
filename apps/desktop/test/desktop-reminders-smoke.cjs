const { app, BrowserWindow, screen } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const windows = process.platform === 'win32';
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'zx-desktop-reminders-'));
app.setPath('userData', scratch);
app.on('browser-window-created', (_event, window) => {
  window.setOpacity(0);
  window.setIgnoreMouseEvents(true);
});
const task = { id: 'event:smoke', title: '新的工作任务', taskId: 'sample', url: '/work?tab=taskMine&task=sample' };
const daily = { id: 'reminder:smoke', title: '请提交日报', workDate: '2026-12-05', url: '/work?tab=reports' };
const unread = windows ? [task, daily] : [];
const acknowledged = new Set();
let enabled = false;
let update;
let updateState = {status:'idle',currentVersion:'0.2.10',supported:true};
let publishedRelease;
let downloads = 0;
let replacementCount = 0;

if (windows) mockWindowsUpdater();

function mockWindowsUpdater() {
  const api = require.resolve('../update-service.cjs');
  require(api);
  require.cache[api].exports.UpdateService = class {
    constructor({onState, cacheDir}) {
      this.cacheDir = cacheDir;
      update = patch => {
        updateState = { ...updateState, ...patch };
        onState(updateState);
      };
    }
    check() {
      if (publishedRelease && !updateState.update) update({status:'available',update:publishedRelease});
      return this.snapshot();
    }
    async download() { downloads++; return this.emit({status:'downloading'}); }
    snapshot() { return updateState; }
    get state() { return this.snapshot(); }
    emit(state) { update(state); return this.snapshot(); }
    async verifiedPackage() { return { file: path.join(this.cacheDir, 'verified.exe'), update: updateState.update }; }
    cancel() {}
    pause() {}
  };
  const replacement = require.resolve('../portable-update.cjs');
  require(replacement);
  require.cache[replacement].exports.startReplacement = async args => {
    assert.equal(path.basename(args.staged), 'verified.exe');
    assert.equal(args.update.version, '0.2.11');
    replacementCount++;
    return {cancel() {}};
  };
}

const manifest = path.join(scratch, 'desktop-update.json.js');
const writeManifest = (file, version) => fs.writeFileSync(file, JSON.stringify({ schema: 1, version }));
writeManifest(manifest, '0.2.10');
let releaseConnected = false;
const releaseEvents = import('../../xingmai/src/modules/releases/desktop-events.js')
  .then(({createDesktopReleaseEvents}) => createDesktopReleaseEvents(manifest));
const server = http.createServer(async (req, res) => {
  if (req.url === '/api/desktop/release-events') {
    const handler = await releaseEvents;
    handler(req, res);
    releaseConnected = true;
    return;
  }
  if (req.url.startsWith('/api/work/center/notices/')) {
    res.setHeader('Content-Type', 'application/json');
    if (!req.headers.cookie?.includes('mk_sid=desktop-smoke')) {
      res.writeHead(401).end('{}');
      return;
    }
    if (req.method === 'GET') {
      res.end(JSON.stringify({ ok:true, account:'1', notices:unread }));
      return;
    }
    let raw = '';
    for await (const part of req) raw += part;
    const body = JSON.parse(raw);
    assert.equal(body.account, '1');
    if (req.url.endsWith('/read')) {
      acknowledged.add(body.id);
      const index = unread.findIndex(item => item.id === body.id);
      if (index >= 0) unread.splice(index, 1);
    } else {
      enabled = true;
    }
    res.end('{"ok":true}');
    return;
  }
  res.setHeader('Set-Cookie','mk_sid=desktop-smoke; Path=/; HttpOnly; SameSite=Lax');
  res.end('<!doctype html><meta charset="utf-8"><title>Desktop smoke</title><div id="xm-content"></div>');
});

async function waitFor(check, explanation) {
  const timeout = Date.now() + 30000;
  while (Date.now() < timeout) {
    const result = await check();
    if (result) return result;
    await delay(50);
  }
  throw new Error('Timed out: ' + explanation + ' ' + JSON.stringify({
    update: updateState.status, downloads, windows: BrowserWindow.getAllWindows().map(window => ({
      title: window.getTitle(), visible: window.isVisible(), loading: window.webContents.isLoading(),
    })),
  }));
}

server.listen(0, '127.0.0.1', async () => {
  try {
    process.env.XM_DESKTOP_PREVIEW = 'http://127.0.0.1:' + server.address().port;
    require('../main.cjs');
    await app.whenReady();
    const main = await waitFor(() => BrowserWindow.getAllWindows().find(w =>
      w.webContents.getURL() === process.env.XM_DESKTOP_PREVIEW + '/home' && w.isVisible()), 'signed-in window');
    if (!windows) {
      await waitFor(() => enabled, 'desktop reminders enabled');
      main.close();
      assert.equal(main.isVisible(), false);
      unread.push(task, daily);
    }
    const popup = await waitFor(() => BrowserWindow.getAllWindows().find(w => w.getTitle() === '甄选未来提醒' && w.isVisible()), 'native popup');
    const title = () => popup.webContents.executeJavaScript("document.querySelector('h1').textContent");
    await waitFor(async () => await title() === task.title &&
      await popup.webContents.executeJavaScript("!document.querySelector('[data-action=confirm]').disabled"), 'task reminder rendered');
    assert.equal(popup.isAlwaysOnTop(), true);
    const area = screen.getPrimaryDisplay().workArea;
    const bounds = popup.getBounds();
    assert.equal(bounds.x + bounds.width, area.x + area.width - 16);
    assert.equal(bounds.y + bounds.height, area.y + area.height - 16);
    if (!windows) {
      assert.equal(popup.isVisibleOnAllWorkspaces(), true);
      assert.equal(main.isVisible(), false);
      await verifyWorkActions(main, popup, title);
      console.log('Mac smoke passed: closing the main window keeps task and daily reminders active.');
      server.close();
      app.quit();
      return;
    }
    main.close();
    assert.equal(main.isVisible(), false);
    await waitFor(() => releaseConnected, 'release stream connected');
    assert.equal(downloads, 0);
    publishedRelease = {version:'0.2.11',notes:['版本说明']};
    writeManifest(manifest + '.next', publishedRelease.version);
    fs.renameSync(manifest + '.next', manifest);
    const publishedAt = Date.now();
    await waitFor(() => downloads === 1, 'download triggered by server push');
    const releasePopup = await waitFor(() => BrowserWindow.getAllWindows().find(w =>
      w !== main && w !== popup && w.isVisible()), 'separate update alert');
    const releaseTitle = () => releasePopup.webContents.executeJavaScript("document.querySelector('h1').textContent");
    await waitFor(async () => await releaseTitle() === '发现新版', 'immediate publication alert');
    assert.ok(Date.now() - publishedAt < 5000, 'Windows shows the push without waiting for a polling interval');
    assert.equal(downloads,1);
    assert.equal(updateState.status,'downloading');
    const alertBounds = releasePopup.getBounds();
    assert.ok(alertBounds.y + alertBounds.height < popup.getBounds().y);
    assert.equal(popup.isVisible(), true);
    assert.equal(acknowledged.size, 0);
    assert.equal(await title(), task.title);
    assert.equal(enabled, true);
    await verifyWorkActions(main, popup, title);
    update({ status:'ready', progress:100 });
    await waitFor(async () => releasePopup.isVisible() && (await releaseTitle()) === '新版已就绪', 'verified desktop update notification');
    assert.equal(releasePopup.isAlwaysOnTop(), true);
    assert.equal(releasePopup.getBounds().height,116);
    assert.equal(await releasePopup.webContents.executeJavaScript("document.querySelector('#version').textContent"),'v0.2.11');
    await waitFor(() => releasePopup.webContents.executeJavaScript("!document.querySelector('[data-action=open]').disabled"), 'active update button');
    await releasePopup.webContents.executeJavaScript("document.querySelector('[data-action=open]').click()");
    const versionWindow = await waitFor(() => BrowserWindow.getAllWindows().find(w => w.getTitle() === '甄选未来 · 版本更新' && w.isVisible()), 'independent version window');
    const versionUI = () => versionWindow.webContents.executeJavaScript(`({
      title:document.querySelector('h1').textContent, version:document.querySelector('#next-version').textContent,
      status:document.querySelector('#status').textContent, notes:document.querySelector('#notes').textContent,
      button:document.querySelector('#primary').textContent, fits:document.body.scrollHeight <= innerHeight
    })`);
    await waitFor(async () => (await versionUI()).title === '新版已就绪', 'version window reads ready state');
    assert.deepEqual(await versionUI(),{title:'新版已就绪',version:'v0.2.11',status:'安装包已校验',notes:'版本说明',button:'更新并重启',fits:true});
    assert.equal(releasePopup.isVisible(),false);
    assert.deepEqual([...acknowledged], [task.id, daily.id]);
    const quit = app.quit.bind(app);
    let restart = 0;
    try {
      app.quit = () => { restart++; };
      await versionWindow.webContents.executeJavaScript("document.querySelector('#primary').click()");
      await waitFor(() => restart === 1, 'one-click confirmed restart');
      assert.equal(replacementCount, 1);
    } finally {
      app.quit = quit;
    }
    console.log('Windows smoke passed: task, daily, persistent popup, verified-update popup and the independent version window.');
    server.close();
    app.quit();
  } catch (error) {
    console.error(error);
    server.close();
    app.exit(1);
  }
});

async function verifyWorkActions(main, popup, title) {
  await popup.webContents.executeJavaScript("document.querySelector('[data-action=confirm]').click()");
  await waitFor(async () => await title() === daily.title &&
    await popup.webContents.executeJavaScript("!document.querySelector('[data-action=open]').disabled"), 'second queued notification');
  await popup.webContents.executeJavaScript("document.querySelector('[data-action=open]').click()");
  await waitFor(() => main.isVisible() && main.webContents.getURL().includes('/work?tab=reports'), 'report deep link');
  await waitFor(() => acknowledged.size === 2, 'server acknowledgment');
  assert.equal(popup.isVisible(), false);
}
