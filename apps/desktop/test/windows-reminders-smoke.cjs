const { app, BrowserWindow, screen } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'zx-windows-reminders-'));
app.setPath('userData', scratch);
const task = { id: 'event:smoke', title: '新的工作任务', taskId: 'sample', url: '/work?tab=taskMine&task=sample' };
const daily = { id: 'reminder:smoke', title: '请提交日报', workDate: '2026-12-05', url: '/work?tab=reports' };
const unread = [task, daily];
const acknowledged = [];
let enabled = false;
let update;

const api = require.resolve('../update-service.cjs');
require(api);
require.cache[api].exports.UpdateService = class {
  constructor({onState}) { update = onState; }
  check() { return this.snapshot(); }
  snapshot() { return { status:'idle', currentVersion:'0.2.6', supported:true }; }
  cancel() {}
};

const server = http.createServer(async (req, res) => {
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
      acknowledged.push(body.id);
      unread.splice(unread.findIndex(item => item.id === body.id), 1);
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
  const timeout = Date.now() + 15000;
  while (Date.now() < timeout) {
    const result = await check();
    if (result) return result;
    await delay(50);
  }
  throw new Error('Timed out: ' + explanation);
}

server.listen(0, '127.0.0.1', async () => {
  try {
    process.env.XM_DESKTOP_PREVIEW = 'http://127.0.0.1:' + server.address().port;
    require('../main.cjs');
    await app.whenReady();
    const popup = await waitFor(() => BrowserWindow.getAllWindows().find(w => w.getTitle() === '甄选未来提醒' && w.isVisible()), 'native popup');
    const main = BrowserWindow.getAllWindows().find(w => w !== popup);
    const title = () => popup.webContents.executeJavaScript("document.querySelector('h1').textContent");
    assert.equal(await title(), task.title);
    assert.equal(popup.isAlwaysOnTop(), true);
    const area = screen.getPrimaryDisplay().workArea;
    const bounds = popup.getBounds();
    assert.equal(bounds.x + bounds.width, area.x + area.width - 16);
    assert.equal(bounds.y + bounds.height, area.y + area.height - 16);
    main.close();
    assert.equal(main.isVisible(), false);
    await delay(16000);
    assert.equal(popup.isVisible(), true);
    assert.equal(await title(), task.title);
    assert.equal(enabled, true);
    await popup.webContents.executeJavaScript("document.querySelector('[data-action=confirm]').click()");
    await waitFor(async () => await title() === daily.title &&
      await popup.webContents.executeJavaScript("!document.querySelector('[data-action=open]').disabled"), 'second queued notification');
    await popup.webContents.executeJavaScript("document.querySelector('[data-action=open]').click()");
    await waitFor(() => main.webContents.getURL().includes('/work?tab=reports'), 'report deep link');
    await waitFor(() => acknowledged.length === 2, 'server acknowledgment');
    update({ status:'available', update:{ version:'0.2.7', notes:['版本说明'] } });
    await waitFor(async () => popup.isVisible() && (await title()).includes('0.2.7'), 'desktop update notification');
    assert.equal(popup.isAlwaysOnTop(), true);
    assert.deepEqual(acknowledged, [task.id, daily.id]);
    console.log('Windows smoke passed: task, daily, update, foreground-independent positioning, click-only dismissal.');
    server.close();
    app.quit();
  } catch (error) {
    console.error(error);
    server.close();
    app.exit(1);
  }
});
