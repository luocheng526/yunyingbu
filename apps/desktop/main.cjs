const { app, BrowserWindow, ipcMain, Menu, screen, shell, dialog, net, session, Tray, powerMonitor } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { centeredBounds, allowedUrl, desktopOrigin, updateWindowChrome } = require('./window-policy.cjs');
const { UpdateService } = require('./update-service.cjs');
const { startReplacement } = require('./portable-update.cjs');
const { createUpdateFetch } = require('./update-network.cjs');
const { newerVersion } = require('./update-policy.cjs');
const { subscribeToReleases } = require('./release-events.cjs');
const { Reminders, reminderBounds, updateNotice } = require('./reminders.cjs');
const windows = process.platform === 'win32';
const partition = 'persist:zhenxuan-native';
const portablePath = process.env.PORTABLE_EXECUTABLE_FILE;
const installedWindows = windows && app.isPackaged && !portablePath;

const origin = desktopOrigin(app.isPackaged, process.env.XM_DESKTOP_PREVIEW);
let mainWindow, updater, releaseEvents, replacementJob, confirmingUpdate = false;
let mainWindowIsLogin = false;
let reminders, updateWindow, tray, quitting = false;
let workNavigation = 0;
let workspaceAssets;
const workReminder = {};
const releaseReminder = {};
const cssFiles = ['desktop.css', 'layout.css', 'update-entry.css'];
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'assets', 'logo-transparent.png')).toString('base64');
function rendererSource() {
  return fs.readFileSync(path.join(__dirname, 'renderer', 'shortcut-model.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(__dirname, 'renderer', 'desktop.js'), 'utf8').replace('__XM_APP_ICON__', JSON.stringify(logo)) + '\n' +
    fs.readFileSync(path.join(__dirname, 'renderer', 'layout.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(__dirname, 'renderer', 'update-entry.js'), 'utf8');
}

function desktopWorkspaceAssets() {
  workspaceAssets ??= {
    css: cssFiles.map(file => fs.readFileSync(path.join(__dirname, 'renderer', file), 'utf8')).join('\n'),
    script: rendererSource(),
  };
  return workspaceAssets;
}

app.setName('甄选未来');
app.setAppUserModelId('cn.xingmai.zhenxuan.desktop');
// Keep a read-only development preview separate from employees' running App.
if (!app.isPackaged && (process.env.XM_DESKTOP_PREVIEW || process.env.XM_DESKTOP_LOGIN_PREVIEW === '1')) {
  const previewName = process.env.XM_DESKTOP_PREVIEW ? new URL(origin).port || '80' : 'site';
  app.setPath('userData', path.join(app.getPath('userData'), 'preview-' + previewName));
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => openMain());
  app.whenReady().then(() => {
    if (windows) setupReminders();
    setupUpdates();
    if (!process.argv.includes('--background')) createWindow();
  });
}

function openMain() {
  if (!app.isReady()) return;
  if (!mainWindow) return createWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

async function openWorkNotice(url) {
  if (!allowedUrl(url, origin) || new URL(url).pathname !== '/work') return;
  const request = ++workNavigation;
  if (!mainWindow) return createWindow(url);
  openMain();
  const window = mainWindow;
  const contents = window.webContents;
  if (!contents.isLoadingMainFrame() && allowedUrl(contents.getURL(), origin)) {
    const result = await contents.executeJavaScript(`window.__xmOpenWorkFromDesktop?.(${JSON.stringify(url)})`).catch(() => false);
    if (result === true || request !== workNavigation || window.isDestroyed()) return;
    if (result === 'editing') {
      const { response } = await dialog.showMessageBox(window, {
        type: 'question', title: '打开工作提醒', message: '工作中心还有一个表单打开着。',
        buttons: ['继续编辑', '放弃编辑并打开提醒'], cancelId: 0, defaultId: 0,
      });
      if (response !== 1) return;
    }
  }
  if (request === workNavigation && !window.isDestroyed()) contents.loadURL(url).catch(() => {});
}

function setupReminders() {
  const icon = path.join(__dirname, 'assets', 'icon.ico');
  tray = new Tray(icon);
  tray.setToolTip('甄选未来 · 桌面提醒');
  tray.on('double-click', openMain);
  const refreshMenu = () => tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开甄选未来', click: openMain },
    { label: 'App 版本更新', click: openUpdates },
    { label: '随 Windows 登录启动', type: 'checkbox', enabled: installedWindows,
      checked: installedWindows && app.getLoginItemSettings({ args: ['--background'] }).openAtLogin,
      click: ({ checked }) => { app.setLoginItemSettings({ openAtLogin: checked, args: ['--background'] }); refreshMenu(); } },
    { type: 'separator' },
    { label: '退出甄选未来', click: () => app.quit() },
  ]));
  if (installedWindows) {
    const marker = path.join(app.getPath('userData'), 'windows-startup-configured');
    if (!fs.existsSync(marker)) {
      app.setLoginItemSettings({ openAtLogin: true, args: ['--background'] });
      fs.mkdirSync(path.dirname(marker), { recursive: true });
      fs.writeFileSync(marker, '');
    }
  }
  refreshMenu();

  const website = session.fromPartition(partition);
  reminders = new Reminders({
    origin, filename: path.join(app.getPath('userData'), 'reminder-actions.json'),
    fetch: (url, options) => website.fetch(url, options),
    getSession: async () => (await website.cookies.get({ url: origin, name: 'mk_sid' }))[0]?.value || null,
    onChange: syncReminderWindows,
  });
  website.cookies.on('changed', (_event, cookie) => {
    if (cookie.name === 'mk_sid' && cookie.domain?.replace(/^\./, '') === new URL(origin).hostname) reminders.sessionChanged();
  });
  powerMonitor.on('resume', () => {
    reminders.poll();
    releaseEvents?.reconnect();
  });
  screen.on('display-metrics-changed', repositionReminder);
  screen.on('display-added', repositionReminder);
  screen.on('display-removed', repositionReminder);
  reminders.start();
}

function repositionReminder() {
  const area = screen.getPrimaryDisplay().workArea;
  const workBounds = reminderBounds(area);
  if (workReminder.window) workReminder.window.setBounds(workBounds);
  if (releaseReminder.window) {
    const offset = reminders.current ? workBounds.height + 12 : 0;
    releaseReminder.window.setBounds(reminderBounds(area, reminders.updateCurrent?.today, offset));
  }
}

function syncReminderWindows(work, count, update) {
  if (quitting) return;
  syncReminderWindow(workReminder, work, count, '甄选未来提醒');
  syncReminderWindow(releaseReminder, update, 1, '甄选未来 · 更新提醒');
  repositionReminder();
  if (work && workReminder.ready && !workReminder.window.isVisible()) workReminder.window.showInactive();
  if (update && releaseReminder.ready && !releaseReminder.window.isVisible()) releaseReminder.window.showInactive();
}

function syncReminderWindow(slot, item, count, windowTitle) {
  if (!item) {
    slot.window?.hide();
    slot.payload = slot.key = null;
    return;
  }
  if (!slot.window) {
    const popup = new BrowserWindow({
      ...reminderBounds(screen.getPrimaryDisplay().workArea, item.today), show: false,
      title: windowTitle, frame: false, resizable: false, minimizable: false,
      maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true,
      autoHideMenuBar: true, backgroundColor: '#101b35',
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false,
        preload: path.join(__dirname, 'reminder-preload.cjs') },
    });
    slot.window = popup;
    popup.on('close', event => { if (!quitting) event.preventDefault(); });
    popup.on('page-title-updated', event => event.preventDefault());
    popup.once('closed', () => { slot.window = null; slot.ready = false; slot.payload = slot.key = null; });
    popup.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    popup.webContents.on('will-navigate', event => event.preventDefault());
    popup.webContents.once('did-finish-load', () => {
      slot.ready = true;
      reminders.render();
    });
    popup.loadFile(path.join(__dirname, 'renderer', 'reminder.html')).catch(console.error);
  }
  if (!slot.ready) return;
  const { key, title, text, category, priority, button, update, version, today } = item;
  const payload = { key, title, text, category, priority, button, update, version, today, count };
  const signature = JSON.stringify(payload);
  if (slot.payload !== signature) {
    slot.payload = signature;
    const animate = slot.key !== key;
    slot.key = key;
    slot.window.webContents.send('xm:reminder:notice', { ...payload, animate });
  }
}

ipcMain.handle('xm:reminder:action', (event, key, action) => {
  const belongsTo = slot => slot.window && event.sender === slot.window.webContents &&
    event.senderFrame === slot.window.webContents.mainFrame;
  const active = belongsTo(workReminder) ? reminders.current :
    belongsTo(releaseReminder) ? reminders.updateCurrent : null;
  if (active?.key !== key) return false;
  const item = reminders.act(key, action);
  if (!item) return false;
  if (action === 'open') {
    if (item.update) openUpdates();
    else void openWorkNotice(item.url);
  }
  return true;
});

function openUpdates() {
  if (!updater || quitting) return;
  if (updateWindow) {
    updateWindow.show();
    updateWindow.focus();
    return;
  }
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = Math.min(524, area.width - 24);
  const height = Math.min(410, area.height - 24);
  const panel = new BrowserWindow({
    x: area.x + Math.floor((area.width - width) / 2),
    y: area.y + Math.floor((area.height - height) / 2),
    width, height, title: '甄选未来 · 版本更新', show: false, autoHideMenuBar: true,
    maximizable: false, minimizable: false, resizable: false, fullscreenable: false,
    ...updateWindowChrome(process.platform), icon: path.join(__dirname, 'assets', 'icon.ico'),
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      preload: path.join(__dirname, 'update-window-preload.cjs'),
    },
  });
  updateWindow = panel;
  panel.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  panel.webContents.on('will-navigate', event => event.preventDefault());
  panel.once('ready-to-show', () => panel.show());
  panel.once('closed', () => {
    updateWindow = null;
    const notice = updateNotice(updater.snapshot());
    if (!quitting && !confirmingUpdate && notice?.today) {
      try { reminders?.defer(notice, Date.now() + 30 * 60000); }
      catch (error) { console.error('无法保留更新提醒', error.message); }
    }
  });
  const options = windows ? { query: { chrome: 'overlay' } } : undefined;
  panel.loadFile(path.join(__dirname, 'renderer', 'update-window.html'), options).catch(console.error);
  if (['idle','current'].includes(updater.snapshot().status)) void checkAndPrepareUpdate();
}

async function checkAndPrepareUpdate(force = false) {
  if (!updater || quitting || confirmingUpdate) return updater?.snapshot();
  const state = await updater.check(force);
  if (!quitting && state.status === 'available' && !state.message) void updater.download();
  return updater.snapshot();
}

async function onReleasePublished(version) {
  // A manual check already in flight may have started before this release.
  if (updater.checking) await updater.checking;
  const state = updater.snapshot();
  const expected = newerVersion(version, state.currentVersion) ? version : null;
  if ((state.update?.version ?? null) === expected) return true;
  const latest = await checkAndPrepareUpdate(true);
  return (latest.update?.version ?? null) === expected;
}

function setupUpdates() {
  const cacheDir = path.join(app.getPath('userData'),'app-updates');
  // electron-builder saves the last NSIS installer here after each successful install.
  const baseFile = installedWindows && process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'zhenxuan-future-desktop-updater', 'installer.exe')
    : portablePath;
  updater = new UpdateService({currentVersion:app.getVersion(),
    supported:app.isPackaged && windows && process.arch === 'x64',
    installer:installedWindows, baseFile,
    cacheDir, fetch:createUpdateFetch(net),
    fetchFallback:(url, options)=>fetch(url, {...options, cache:'no-store'}),
    onState:state=>{
      const notice = updateNotice(state);
      if (notice) reminders?.offer(notice);
      else if (state.status === 'current') reminders?.clearRelease();
      const contents=mainWindow?.webContents;
      if(contents && !contents.isDestroyed() && allowedUrl(contents.getURL(),origin)) contents.send('xm:update-state',state);
      if (updateWindow && !updateWindow.isDestroyed()) updateWindow.webContents.send('xm:update-state',state);
    }});
  try {
    const result=JSON.parse(fs.readFileSync(path.join(cacheDir,'last-result.json'),'utf8'));
    if(result.status==='error') updater.emit({status:'error',phase:'install',message:result.message});
    if(result.status==='installed' && result.version===app.getVersion()) reminders?.offer({
      key:'update:installed:'+result.version, category:'软件更新', title:'已更新到 '+result.version,
      text:'可以继续使用甄选未来。', button:'查看版本', update:true,
    });
    fs.rmSync(path.join(cacheDir,'last-result.json'), { force: true });
  } catch {}
  if (updater.snapshot().supported) {
    releaseEvents = subscribeToReleases({
      origin: app.isPackaged ? undefined : origin,
      fetch: createUpdateFetch(net),
      onRelease: onReleasePublished,
    });
  }
}

function trustedSender(event) {
  return mainWindow && event.sender === mainWindow.webContents && event.senderFrame === mainWindow.webContents.mainFrame && allowedUrl(event.senderFrame.url,origin);
}
ipcMain.handle('xm:update',async(event,action)=>{
  const local = updateWindow && event.sender === updateWindow.webContents && event.senderFrame === updateWindow.webContents.mainFrame;
  if ((!local && !trustedSender(event)) || !updater) throw new Error('Update request denied');
  if(action==='state') return updater.snapshot();
  if (action === 'open') { openUpdates(); return updater.snapshot(); }
  if (!local) throw new Error('Update control must originate from the version window');
  if (action === 'close') { updateWindow.close(); return updater.snapshot(); }
  if(action==='check') return checkAndPrepareUpdate(true);
  if(action==='download') return updater.download();
  if(action==='cancel') return updater.cancel();
  if(action!=='install' || confirmingUpdate || updater.state.status!=='ready') return updater.snapshot();
  confirmingUpdate=true;
  try {
    const {file,update}=await updater.verifiedPackage();
    updater.emit({status:'installing',message:''});
    replacementJob=await startReplacement({target:portablePath || process.execPath,staged:file,update,cacheDir:updater.cacheDir,installer:installedWindows});
    app.quit();
    return updater.snapshot();
  } catch(error) {
    // The original executable stays in place if preparation or verification fails.
    return updater.emit({status:'error',phase:'download',message:error.message || '更新未完成，请重试'});
  } finally { confirmingUpdate=false; }
});

function createWindow(initialUrl) {
  Menu.setApplicationMenu(null);
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const bounds = centeredBounds(area);
  mainWindowIsLogin = false;
  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: Math.min(820, bounds.width), minHeight: Math.min(580, bounds.height),
    title: '甄选未来', show: false, frame: false, icon: path.join(__dirname, 'assets', 'icon.ico'),
    backgroundColor: '#f5f7fb',
    roundedCorners: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true,
      partition,
      additionalArguments: ['--xm-window=' + encodeURIComponent(JSON.stringify({ platform: process.platform, version: app.getVersion() }))],
    },
  });
  const window = mainWindow;
  const contents = window.webContents;
  let workspaceBounds;
  let finishInitialLayout;
  const initialLayout = new Promise(resolve => { finishInitialLayout = resolve; });
  contents.on('will-prevent-unload',()=>{
    if(replacementJob && updater.state.status==='installing') {
      replacementJob.cancel(); replacementJob=null; quitting=false;
      updater.emit({status:'ready',message:'页面阻止了关闭，请保存工作后再重启更新'});
      setImmediate(openUpdates);
    }
  });
  contents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  contents.session.setPermissionCheckHandler(() => false);
  contents.setWindowOpenHandler(({ url }) => {
    if (allowedUrl(url, origin)) contents.loadURL(url);
    else if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!allowedUrl(url, origin)) { event.preventDefault(); if (/^https:\/\//i.test(url)) shell.openExternal(url); }
  });
  contents.on('will-redirect', (event, url) => { if (!allowedUrl(url, origin)) event.preventDefault(); });
  contents.on('will-attach-webview', event => event.preventDefault());
  contents.on('dom-ready', async () => {
    const url = contents.getURL();
    try {
      if (!allowedUrl(url, origin)) return;
      const page = await contents.executeJavaScript(`
        document.getElementById('login-form') ? 'login' :
          document.querySelector('.xm-shell') ? 'workspace' : null;
      `);
      if (window.isDestroyed() || contents.getURL() !== url) return;
      if (page && (page === 'login') !== mainWindowIsLogin) {
        mainWindowIsLogin = page === 'login';
        if (!window.isMaximized() && !window.isFullScreen() && !window.isMinimized()) {
          const currentBounds = window.getBounds();
          const display = screen.getDisplayMatching(currentBounds);
          if (mainWindowIsLogin) {
            workspaceBounds = currentBounds;
            window.setBounds(centeredBounds(display.workArea, true));
          } else {
            const restore = workspaceBounds && screen.getDisplayMatching(workspaceBounds).id === display.id;
            window.setBounds(restore ? workspaceBounds : centeredBounds(display.workArea));
            workspaceBounds = undefined;
          }
        }
      }
      const assets = desktopWorkspaceAssets();
      await contents.insertCSS(assets.css);
      await contents.executeJavaScript(assets.script);
    } catch (error) {
      if (!window.isDestroyed() && contents.getURL() === url) console.error('Could not apply desktop layout:', error);
    } finally {
      finishInitialLayout();
    }
  });
  let loadErrorOpen = false;
  contents.on('did-fail-load', async (_event, code, _description, url, isMainFrame) => {
    if (!isMainFrame || code === -3 || !mainWindow || mainWindow.isDestroyed()) return;
    if (loadErrorOpen) return;
    loadErrorOpen = true;
    mainWindow.show();
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'warning', title: '暂时无法连接',
      message: '暂时无法连接公司网站', detail: '请检查网络连接后重试。',
      buttons: ['重试', '关闭 App'], defaultId: 0, cancelId: 1,
    });
    loadErrorOpen = false;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (response === 0) mainWindow.loadURL(allowedUrl(url, origin) ? url : target.href).catch(() => {});
    else if (windows) mainWindow.hide();
    else mainWindow.close();
  });
  window.once('ready-to-show', async () => {
    await initialLayout;
    if (!window.isDestroyed()) window.show();
  });
  mainWindow.on('close', event => {
    if (!windows || quitting) return;
    event.preventDefault();
    mainWindow.hide();
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  const target = new URL(allowedUrl(initialUrl, origin) ? initialUrl : '/home', origin);
  if (!initialUrl && !app.isPackaged && process.env.XM_DESKTOP_LOGIN_PREVIEW === '1') target.pathname = '/login';
  mainWindow.loadURL(target.href).catch(() => {});
}

ipcMain.on('xm:window', (event, action) => {
  if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame || !allowedUrl(event.senderFrame.url, origin)) return;
  if (action === 'minimize') mainWindow.minimize();
  if (action === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
  if (action === 'close') mainWindow.close();
  if (action === 'center') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    mainWindow.setBounds(centeredBounds(screen.getDisplayMatching(mainWindow.getBounds()).workArea, mainWindowIsLogin));
  }
});
app.on('activate', openMain);
app.on('window-all-closed', () => { if (!windows && process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { quitting = true; updater?.pause(); });
app.on('will-quit', () => { reminders?.stop(); releaseEvents?.stop(); });
