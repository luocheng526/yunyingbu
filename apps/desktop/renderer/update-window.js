const api = window.versionUpdates;
const byId = id => document.getElementById(id);
const primary = byId('primary'), later = byId('later'), secondary = byId('secondary');

const headings = {
  idle: '版本更新', checking: '正在检查版本', current: '已是最新版本', available: '发现新版本',
  downloading: '正在准备新版', ready: '新版已就绪', installing: '正在更新',
  error: '更新暂未完成', unsupported: '版本更新',
};
const descriptions = {
  idle: '可以检查是否有新版本。', checking: '正在读取版本清单…', current: '可以继续使用当前版本。',
  available: '可以下载更新包。', downloading: '下载完成后会校验安装包。', ready: '安装包已校验',
  installing: '请等待 App 重新打开。', unsupported: '当前平台暂不支持应用内更新。',
};

let action;
let requestPending = false;
let visibleNotes = '';
function render(state) {
  if (!state) return;
  const {status, currentVersion, update, supported, progress, message} = state;
  byId('current-version').textContent = 'v' + currentVersion;
  byId('headline').textContent = headings[status] || headings.idle;
  byId('next-arrow').hidden = byId('next-version-chip').hidden = !update;
  byId('next-version').textContent = update ? 'v' + update.version : '';
  const notes = update?.notes || [];
  const noteKey = JSON.stringify(notes);
  if (noteKey !== visibleNotes) {
    visibleNotes = noteKey;
    byId('notes').replaceChildren(...notes.map(note => {
      const line = document.createElement('li');
      line.textContent = note;
      return line;
    }));
  }
  byId('no-notes').hidden = notes.length > 0;
  byId('no-notes').textContent = update ? '此版本没有附加说明。' : '取得新版后，这里会显示更新说明。';
  byId('progress-row').hidden = status !== 'downloading' && !(status === 'error' && state.resumable);
  byId('progress').value = progress || 0;
  byId('percent').textContent = (progress || 0) + '%';
  const preparingDifference = status === 'downloading' && state.downloadMode === 'differential';
  const downloadingHint = state.retrying ? '连接不稳定，正在自动重试…' :
    preparingDifference ? '正在复用已有文件，仅下载有变化的部分。' : descriptions[status];
  byId('status').textContent = message || downloadingHint || '请稍后重试。';
  byId('status').toggleAttribute('data-verified', status === 'ready' && !message);
  byId('save-hint').hidden = status !== 'ready';
  later.textContent = update ? '稍后' : '关闭';
  later.disabled = status === 'installing';
  secondary.hidden = status !== 'downloading';
  action = status === 'ready' ? 'install' : update && ['available','error'].includes(status) ? 'download' : 'check';
  primary.hidden = !supported || ['checking','downloading','installing'].includes(status);
  primary.disabled = requestPending;
  const downloadLabel = state.resumable ? '继续下载' : status === 'error' ? '重新下载' : '下载新版';
  primary.textContent = action === 'install' ? '更新并重启' : action === 'download' ? downloadLabel : '检查更新';
}

async function send(command) {
  if (command === 'close') {
    await api.invoke(command).catch(() => {});
    return;
  }
  requestPending = true;
  primary.disabled = true;
  try { render(await api.invoke(command)); }
  catch { byId('status').textContent = '暂时无法完成，请重试。'; }
  finally { requestPending = false; primary.disabled = false; }
}

primary.addEventListener('click', () => send(action));
later.addEventListener('click', () => send('close'));
secondary.addEventListener('click', () => send('cancel'));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !later.disabled) send('close');
});
api.onState(render);
send('state');
