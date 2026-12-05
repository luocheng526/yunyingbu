const { app, BrowserWindow, ipcMain, Menu, screen, shell, nativeTheme, dialog, net, session, Tray, powerMonitor } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { centeredBounds, allowedUrl, desktopOrigin, backgroundFor } = require('./window-policy.cjs');
const { UpdateService } = require('./update-service.cjs');
const { startReplacement } = require('./portable-update.cjs');
const { createUpdateFetch } = require('./update-network.cjs');
const { Reminders, reminderBounds, updateNotice } = require('./reminders.cjs');
const windows = process.platform === 'win32';
const partition = 'persist:zhenxuan-native';
const portablePath = process.env.PORTABLE_EXECUTABLE_FILE;
const installedWindows = windows && app.isPackaged && !portablePath;

const origin = desktopOrigin(app.isPackaged, process.env.XM_DESKTOP_PREVIEW);
const material = backgroundFor(process.platform, os.release());
let mainWindow, updater, updateTimer, updateStartTimer, replacementJob, confirmingUpdate = false;
let reminders, reminderWindow, tray, reminderReady = false, quitting = false, showUpdatePanel = false;
const cssFiles = ['desktop.css', 'modules.css', 'layout.css', 'updates.css'];
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'assets', 'logo-transparent.png')).toString('base64');
function rendererSource() {
  return fs.readFileSync(path.join(__dirname, 'renderer', 'shortcut-model.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(__dirname, 'renderer', 'desktop.js'), 'utf8').replace('__XM_APP_ICON__', JSON.stringify(logo)) + '\n' +
    fs.readFileSync(path.join(__dirname, 'renderer', 'layout.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(__dirname, 'renderer', 'updates.js'), 'utf8');
}

app.setName('甄选未来');
app.setAppUserModelId('cn.xingmai.zhenxuan.desktop');
// Keep a read-only development preview separate from employees' running App.
if (!app.isPackaged && process.env.XM_DESKTOP_PREVIEW) {
  app.setPath('userData', path.join(app.getPath('userData'), 'preview'));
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

function setupReminders() {
  const icon = path.join(__dirname, 'assets', 'icon.ico');
  tray = new Tray(icon);
  tray.setToolTip('甄选未来 · 桌面提醒');
  tray.on('double-click', openMain);
  const refreshMenu = () => tray.setContextMenu(Menu.buildFromTemplate([
    { label: '打开甄选未来', click: openMain },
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
    onChange: syncReminderWindow,
  });
  website.cookies.on('changed', (_event, cookie) => {
    if (cookie.name === 'mk_sid' && cookie.domain.replace(/^\./, '') === new URL(origin).hostname) reminders.sessionChanged();
  });
  powerMonitor.on('resume', () => reminders.poll());
  screen.on('display-metrics-changed', repositionReminder);
  screen.on('display-added', repositionReminder);
  screen.on('display-removed', repositionReminder);
  reminders.start();
}

function repositionReminder() {
  if (reminderWindow && !reminderWindow.isDestroyed()) {
    reminderWindow.setBounds(reminderBounds(screen.getPrimaryDisplay().workArea));
  }
}

function syncReminderWindow(item, count) {
  if (quitting) return;
  if (!item) {
    if (reminderReady) reminderWindow.hide();
    return;
  }
  if (!reminderWindow) {
    reminderWindow = new BrowserWindow({
      ...reminderBounds(screen.getPrimaryDisplay().workArea), show: false,
      title: '甄选未来提醒', frame: false, resizable: false, minimizable: false,
      maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true,
      autoHideMenuBar: true, backgroundColor: '#f9fcfa',
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false,
        preload: path.join(__dirname, 'reminder-preload.cjs') },
    });
    reminderWindow.on('close', event => { if (!quitting) event.preventDefault(); });
    reminderWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    reminderWindow.webContents.on('will-navigate', event => event.preventDefault());
    reminderWindow.webContents.once('did-finish-load', () => {
      reminderReady = true;
      reminders.render();
    });
    reminderWindow.loadFile(path.join(__dirname, 'renderer', 'reminder.html')).catch(console.error);
  }
  if (!reminderReady) return;
  const { key, title, text, category, button, update } = item;
  reminderWindow.webContents.send('xm:reminder:notice', { key, title, text, category, button, update, count });
  if (!reminderWindow.isVisible()) reminderWindow.showInactive();
}

ipcMain.handle('xm:reminder:action', (event, key, action) => {
  if (!reminderWindow || event.sender !== reminderWindow.webContents ||
      event.senderFrame !== reminderWindow.webContents.mainFrame) return false;
  const item = reminders.act(key, action);
  if (!item) return false;
  if (action === 'open') {
    if (item.update) {
      showUpdatePanel = true;
      openMain();
      openUpdates();
    } else {
      openMain();
      mainWindow.loadURL(item.url).catch(() => {});
    }
  }
  return true;
});

function openUpdates(injected = false) {
  if (!showUpdatePanel || !mainWindow || (!injected && mainWindow.webContents.isLoadingMainFrame())) return;
  const contents = mainWindow.webContents;
  if (!allowedUrl(contents.getURL(), origin)) return;
  contents.send('xm:update-open');
  showUpdatePanel = false;
}

function setupUpdates() {
  const cacheDir = path.join(app.getPath('userData'),'app-updates');
  updater = new UpdateService({currentVersion:app.getVersion(),
    supported:app.isPackaged && windows && process.arch === 'x64',
    installer:installedWindows,
    cacheDir, fetch:createUpdateFetch(net),
    onState:state=>{
      const notice = updateNotice(state);
      if (notice) reminders?.offer(notice);
      const contents=mainWindow?.webContents;
      if(contents && !contents.isDestroyed() && allowedUrl(contents.getURL(),origin)) contents.send('xm:update-state',state);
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
  updateStartTimer=setTimeout(()=>updater.check(),10000+Math.random()*10000); updateStartTimer.unref();
  updateTimer=setInterval(()=>updater.check(),6*60*60*1000); updateTimer.unref();
}

function trustedSender(event) {
  return mainWindow && event.sender === mainWindow.webContents && event.senderFrame === mainWindow.webContents.mainFrame && allowedUrl(event.senderFrame.url,origin);
}
ipcMain.handle('xm:update',async(event,action)=>{
  if(!trustedSender(event) || !updater) throw new Error('Update request denied');
  if(action==='state') return updater.snapshot();
  if(action==='check') return updater.check();
  if(action==='download') return updater.download();
  if(action==='cancel') return updater.cancel();
  if(action!=='install' || confirmingUpdate || updater.state.status!=='ready') return updater.snapshot();
  confirmingUpdate=true;
  try {
    const {response}=await dialog.showMessageBox(mainWindow,{type:'question',title:'重启并更新 App',
      message:'现在重启并更新到 '+updater.state.update.version+'？',
      detail:'请先保存正在编辑的内容。更新将关闭并重新打开 App，账号和快捷菜单设置会保留。',
      buttons:['稍后更新','重启并更新'],defaultId:0,cancelId:0,noLink:true});
    if(response!==1) return updater.snapshot();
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

function createWindow() {
  Menu.setApplicationMenu(null);
  nativeTheme.themeSource = 'light';
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const bounds = centeredBounds(area);
  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: Math.min(820, bounds.width), minHeight: Math.min(580, bounds.height),
    title: '甄选未来', show: false, frame: false, icon: path.join(__dirname, 'assets', 'icon.ico'),
    backgroundColor: material === 'solid' ? '#e5e2dc' : '#00000000',
    ...(material === 'acrylic' ? { backgroundMaterial: 'acrylic' } : {}),
    ...(material === 'vibrancy' ? { transparent: true, vibrancy: 'under-window', visualEffectState: 'active' } : {}),
    roundedCorners: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true,
      partition,
      additionalArguments: ['--xm-window=' + encodeURIComponent(JSON.stringify({ platform: process.platform, material, version: app.getVersion() }))],
    },
  });
  const contents = mainWindow.webContents;
  contents.on('will-prevent-unload',()=>{
    if(replacementJob && updater.state.status==='installing') {
      replacementJob.cancel(); replacementJob=null; quitting=false;
      updater.emit({status:'ready',message:'页面阻止了关闭，请保存工作后再重启更新'});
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
    if (!allowedUrl(contents.getURL(), origin)) return;
    await contents.insertCSS(cssFiles.map(file => fs.readFileSync(path.join(__dirname, 'renderer', file), 'utf8')).join('\n'));
    await contents.executeJavaScript(rendererSource());
    openUpdates(true);
  });
  let loadErrorOpen = false;
  contents.on('did-fail-load', async (_event, code, _description, _url, isMainFrame) => {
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
    if (response === 0) mainWindow.loadURL(target.href).catch(() => {});
    else if (windows) mainWindow.hide();
    else mainWindow.close();
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('close', event => {
    if (!windows || quitting) return;
    event.preventDefault();
    mainWindow.hide();
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  const target = new URL('/home?app=glass', origin);
  if (!app.isPackaged && process.env.XM_DESKTOP_LOGIN_PREVIEW === '1') target.pathname = '/login';
  mainWindow.loadURL(target.href).catch(() => {});
}

ipcMain.on('xm:window', (event, action) => {
  if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame || !allowedUrl(event.senderFrame.url, origin)) return;
  if (action === 'minimize') mainWindow.minimize();
  if (action === 'maximize') mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
  if (action === 'close') mainWindow.close();
  if (action === 'center') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    mainWindow.setBounds(centeredBounds(screen.getDisplayMatching(mainWindow.getBounds()).workArea));
  }
});
app.on('activate', openMain);
app.on('window-all-closed', () => { if (!windows && process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { quitting = true; updater?.cancel(); });
app.on('will-quit', () => { reminders?.stop(); clearTimeout(updateStartTimer); clearInterval(updateTimer); });
