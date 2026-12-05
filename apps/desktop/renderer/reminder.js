const byId = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('button')];
let visibleKey;
window.desktopReminder.onNotice(({ key, title, text, category, count, button, update, version, today }) => {
  if (visibleKey !== key) byId('status').textContent = '';
  visibleKey = key;
  byId('title').textContent = title;
  document.body.toggleAttribute('data-compact', !!today);
  byId('text').textContent = text;
  byId('text').hidden = !text;
  byId('version').hidden = !version;
  byId('version').textContent = version ? 'v' + version : '';
  byId('category').textContent = category;
  byId('count').textContent = count > 1 ? '还有 ' + (count - 1) + ' 条提醒' : '';
  byId('open').textContent = button;
  buttons.find(element => element.dataset.action === 'confirm').hidden = update === true;
  buttons.find(element => element.dataset.action === 'later').hidden = !!today;
  buttons.find(element => element.dataset.action === 'today').hidden = !today;
});
for (const button of buttons) {
  button.addEventListener('click', async () => {
    const key = visibleKey;
    buttons.forEach(element => { element.disabled = true; });
    try {
      if (!await window.desktopReminder.act(key, button.dataset.action)) {
        byId('status').textContent = '请重试';
      }
    } catch {
      byId('status').textContent = '请重试';
    } finally {
      buttons.forEach(element => { element.disabled = false; });
    }
  });
}
