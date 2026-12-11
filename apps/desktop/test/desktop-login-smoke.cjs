const { app, BrowserWindow, screen } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { centeredBounds } = require('../window-policy.cjs');

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'zx-desktop-login-')));
app.on('browser-window-created', (_event, window) => {
  window.setOpacity(0);
  window.setIgnoreMouseEvents(true);
});

let pendingHome, loadingOpacity;
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/login') {
    res.writeHead(303, { Location: '/home', 'Set-Cookie': 'mk_sid=login-smoke; Path=/; HttpOnly' }).end();
    return;
  }
  if (req.url === '/login') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end('<!doctype html><form id="login-form" method="POST"><button>登录</button></form>');
    return;
  }
  if (req.url.startsWith('/paint/')) {
    loadingOpacity = req.url.slice('/paint/'.length);
    return res.writeHead(204).end();
  }
  if (req.url !== '/home') return res.writeHead(404).end();
  if (!req.headers.cookie?.includes('mk_sid=login-smoke')) {
    res.writeHead(302, { Location: '/login' }).end();
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.write(`<!doctype html><title>Workspace</title>
    <style>
      body { margin: 0; }
      .xm-topbar, .xm-tabs, .xm-brand, .xm-logo { display: flex; align-items: center; }
      html:has(#xm-content) .xm-shell { height: 100vh !important; min-height: 100vh !important; }
    </style>
    <div class="xm-shell"><aside class="xm-sider">
      <div class="xm-brand"><a class="xm-logo" href="/home">首页</a></div>
    </aside>
      <main class="xm-main"><header class="xm-topbar">
        <div class="xm-tabs" style="flex:1"><div class="xm-tab" role="tab">工作台<button class="xm-tab-close" aria-label="关闭工作台">×</button></div></div>
        <div class="xm-user"><a href="/me">用户</a><button type="button">App 更新</button></div>
      </header>
      <div class="xm-workspace"><div id="xm-content"></div></div></main>
    </div><script>
      requestAnimationFrame(() => fetch('/paint/' + getComputedStyle(document.documentElement).opacity));
    </script>`);
  pendingHome = res;
});

async function waitFor(check, description) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(30);
  }
  throw new Error('Timed out: ' + description);
}

function assertCenteredWindow(window, expected) {
  const actual = window.getBounds();
  const tolerance = process.platform === 'darwin' ? 4 : 0;
  for (const key of ['x', 'y', 'width', 'height']) {
    assert.ok(Math.abs(actual[key] - expected[key]) <= tolerance,
      key + ': expected ' + expected[key] + ', got ' + actual[key]);
  }
}

async function assertWorkspaceFillsWindow(evaluate) {
  assert.equal(await evaluate(`(() => {
    const shell = document.querySelector('.xm-shell');
    const bounds = shell.getBoundingClientRect();
    const style = getComputedStyle(shell);
    return bounds.left === 0 && bounds.top === 0 &&
      bounds.right === innerWidth && bounds.bottom === innerHeight &&
      style.borderTopWidth === '0px' && style.borderRightWidth === '0px' &&
      style.borderBottomWidth === '0px' && style.borderLeftWidth === '0px' &&
      style.borderRadius === '0px';
  })()`), true, 'workspace fills the window without an inset frame');
}

function assertWindowDragRegions(evaluate, workspace) {
  return evaluate(`(() => {
    const region = element => element && getComputedStyle(element).getPropertyValue('app-region');
    const grip = document.querySelector('.xd-window-grip');
    const tabs = document.querySelector('.xm-tabs');
    return {
      grip: region(grip),
      gripWidth: grip?.getBoundingClientRect().width || 0,
      topbar: region(document.querySelector('.xm-topbar')),
      tabs: region(tabs),
      tab: region(tabs?.querySelector('.xm-tab')),
      tabClose: region(tabs?.querySelector('.xm-tab-close')),
      brand: region(document.querySelector('.xd-sidebar .xm-brand')),
      logo: region(document.querySelector('.xd-sidebar .xm-logo')),
      userActions: [...document.querySelectorAll('.xm-topbar .xm-user :is(a, button)')].map(region),
      close: region(document.querySelector('#xd-controls button[title="关闭 App"]'))
    };
  })()`).then(regions => {
    if (process.platform === 'darwin') {
      assert.equal(regions.grip, 'drag');
      assert.ok(regions.gripWidth >= 38);
    } else {
      assert.equal(regions.gripWidth, 0);
    }
    if (workspace) {
      assert.equal(regions.topbar, 'drag');
      assert.equal(regions.tabs, 'drag');
      assert.equal(regions.tab, 'no-drag');
      assert.equal(regions.tabClose, 'no-drag');
      assert.deepEqual(regions.userActions, ['no-drag', 'no-drag']);
      assert.equal(regions.close, 'no-drag');
      if (process.platform === 'win32') {
        assert.equal(regions.brand, 'drag');
        assert.equal(regions.logo, 'no-drag');
      }
    }
  });
}

server.listen(0, '127.0.0.1', async () => {
  const watchdog = setTimeout(() => {
    console.error('Desktop login paint smoke did not complete');
    app.exit(1);
  }, 25000);
  try {
    process.env.XM_DESKTOP_PREVIEW = 'http://127.0.0.1:' + server.address().port;
    require('../main.cjs');
    await app.whenReady();
    await waitFor(() => BrowserWindow.getAllWindows().some(window => window.isVisible()), 'show login');
    const window = BrowserWindow.getAllWindows().find(window => window.isVisible());
    const evaluate = code => window.webContents.mainFrame.executeJavaScript(code);
    const area = screen.getDisplayMatching(window.getBounds()).workArea;
    assertCenteredWindow(window, centeredBounds(area, true));
    assert.equal(await evaluate("!!document.querySelector('#login-form') && !!document.querySelector('#xd-controls') && getComputedStyle(document.documentElement).opacity === '1'"), true);
    await assertWindowDragRegions(evaluate, false);

    const toggleTheme = () => evaluate("document.querySelector('.xd-theme-toggle').click()");
    const currentTheme = () => evaluate("document.documentElement.dataset.theme");
    await toggleTheme();
    const theme = await currentTheme();
    assert.equal(theme, "dark");
    await evaluate("setTimeout(() => document.getElementById('login-form').requestSubmit(), 0)");
    for (const attempt of ['after login', 'after reloading the same URL']) {
      await waitFor(() => pendingHome && loadingOpacity, 'parse home shell ' + attempt);
      assert.equal(window.isVisible(), true);
      assert.equal(loadingOpacity, '0');

      pendingHome.end();
      pendingHome = null;
      loadingOpacity = null;
      await waitFor(() => evaluate("getComputedStyle(document.documentElement).opacity === '1'"), 'show home ' + attempt);
      assert.equal(await evaluate("!!document.querySelector('.xm-topbar #xd-controls') && !!document.querySelector('.xd-sidebar')"), true);
      assertCenteredWindow(window, centeredBounds(area));
      await assertWorkspaceFillsWindow(evaluate);
      await assertWindowDragRegions(evaluate, true);
      assert.equal(await currentTheme(), theme, 'desktop theme persists across login and reload');
      if (attempt === 'after login') window.reload();
    }
    assert.equal(window.isResizable(), true);
    const toggleMaximize = () => evaluate(`document.querySelector('#xd-controls button[title="最大化或还原"]').click()`);
    await toggleMaximize();
    await waitFor(() => window.isMaximized(), 'maximize the workspace');
    await assertWorkspaceFillsWindow(evaluate);
    await toggleMaximize();
    await waitFor(() => !window.isMaximized(), 'restore the workspace');
    await assertWorkspaceFillsWindow(evaluate);
    console.log('Desktop login paint smoke passed');
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  } finally {
    clearTimeout(watchdog);
    server.closeAllConnections();
    server.close();
  }
});
