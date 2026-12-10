const byId = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('button')];
const later = document.querySelector('footer [data-action="later"]');
const confirm = document.querySelector('[data-action="confirm"]');
const todayButton = document.querySelector('[data-action="today"]');
const card = document.querySelector('main');
let visibleKey;
window.desktopReminder.onNotice(({ key, title, text, category, priority, count, button, update, version, today, animate }) => {
  if (visibleKey !== key) byId('status').textContent = '';
  visibleKey = key;
  byId('title').textContent = title;
  document.body.dataset.kind = update ? 'update' : category === '日报' ? 'daily' : category === '任务' ? 'task' : 'work';
  const taskPriority = document.body.dataset.kind === 'task' ? priority : '';
  if (taskPriority) document.body.dataset.priority = taskPriority;
  else delete document.body.dataset.priority;
  byId('priority').textContent = taskPriority || '';
  byId('priority').hidden = !taskPriority;
  byId('dismiss-update').hidden = !update;
  byId('text').textContent = text;
  byId('text').hidden = !text;
  byId('version').hidden = !version;
  byId('version').textContent = version ? 'v' + version : '';
  byId('category').textContent = category;
  byId('count').textContent = count > 1 ? '还有 ' + (count - 1) + ' 条提醒' : '';
  byId('open').textContent = button;
  confirm.hidden = !!update;
  later.hidden = !!update;
  todayButton.hidden = !today;
  if (animate) {
    card.classList.add('is-entering');
    for (const animation of card.getAnimations({ subtree: true })) {
      animation.currentTime = 0;
      animation.play();
    }
  }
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
