const fs = require('node:fs');
const path = require('node:path');
const { hasMissedReleaseThreshold } = require('./update-policy.cjs');

const BASE = '/api/work/center';
const POLL_MS = 15000;
const SNOOZE_MS = 30 * 60000;
const UPDATE_QUIET_KEY = 'update:quiet-until';
const taskPriorityRanks = new Map([['紧急', 4], ['高', 3], ['普通', 2], ['低', 1]]);
const priorityRank = item => taskPriorityRanks.get(item.priority) ?? taskPriorityRanks.get('普通');

function cleanText(value, length) {
  return typeof value === 'string' ? value.trim().slice(0, length) : '';
}

function workNotice(raw, origin) {
  if (!raw || raw.readAt || raw.deliveryStatus === 'cancelled') return null;
  const id = cleanText(raw.id, 120);
  const title = cleanText(raw.title, 120);
  if (!id || id !== raw.id || !title) return null;

  let url = new URL('/work', origin);
  try {
    const link = new URL(raw.url, origin);
    if (link.origin === origin && link.pathname === '/work' && !link.username && !link.password) url = link;
  } catch {}
  const daily = String(raw.reminderKind || raw.eventKind || '').startsWith('daily') || !!raw.workDate;
  const category = daily ? '日报' : raw.taskId ? '任务' : '工作提醒';
  // Older feeds include the priority as a structured field on new-task cards.
  const previousPriority = Array.isArray(raw.card?.fields)
    ? raw.card.fields.find(field => field?.label === '优先级')?.value : undefined;
  const priority = raw.priority ?? previousPriority;
  return {
    key: 'work:' + id, id, title, url: url.href,
    category,
    priority: category === '任务' && taskPriorityRanks.has(priority) ? priority : undefined,
    text: cleanText(raw.card?.summary, 300) || cleanText(raw.text, 300),
    button: cleanText(raw.button, 16) || '查看详情',
  };
}

class Reminders {
  constructor({ origin, fetch, getSession, filename, onChange, now = Date.now }) {
    Object.assign(this, { origin, fetch, getSession, filename, onChange, now });
    this.scope = { session: null, account: null };
    this.items = new Map();
    this.current = null;
    this.updateCurrent = null;
    this.pending = null;
    this.timer = null;
    this.running = false;
    this.failedPolls = 0;
    this.registered = false;
    this.hasDesktopFeed = true;
    this.dispositions = {};
    try {
      const saved = JSON.parse(fs.readFileSync(filename, 'utf8'));
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) this.dispositions = saved;
    } catch {}
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.poll().then(() => this.scheduleNext());
  }

  scheduleNext() {
    if (!this.running) return;
    const delay = POLL_MS * 2 ** Math.min(this.failedPolls, 2) + Math.round(Math.random() * 4000);
    this.timer = setTimeout(() => this.poll().then(() => this.scheduleNext()), delay);
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
    this.scope = { session: null, account: null };
  }

  sessionChanged() {
    const scope = this.scope;
    void this.getSession().then(session => {
      if (this.scope !== scope) return;
      if (session !== scope.session) this.resetAccount(session, null);
      this.refreshSoon();
    }).catch(() => {});
  }

  refreshSoon() {
    if (this.pending) void this.pending.then(() => this.poll());
    else void this.poll();
  }

  resetAccount(session, account) {
    this.scope = { session, account };
    this.registered = false;
    for (const [key, item] of this.items) if (item.id) this.items.delete(key);
    if (this.current?.id) this.current = null;
    this.render();
  }

  poll() {
    if (this.pending) return this.pending;
    this.pending = this.refresh().then(() => {
      this.failedPolls = 0;
    }, () => {
      this.failedPolls++;
      this.render();
    }).finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  async request(route, body) {
    return this.fetch(new URL(route, this.origin).href, {
      method: body ? 'POST' : 'GET', redirect: 'manual', credentials: 'include', cache: 'no-store',
      headers: body ? { 'content-type': 'application/json', 'x-xm-desktop': '1' } : { accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12000),
    });
  }

  async refresh() {
    const initial = this.scope;
    const session = await this.getSession();
    if (this.scope !== initial) return;
    if (session !== this.scope.session) this.resetAccount(session, null);
    if (!session) return this.render();

    let scope = this.scope;
    let response = await this.request(BASE + '/notices/desktop');
    if (response.status === 404) {
      this.hasDesktopFeed = false;
      response = await this.request(BASE);
    } else if (response.ok) {
      this.hasDesktopFeed = true;
    }
    if (this.scope !== scope) return;
    if ([0, 301, 302, 303, 307, 308, 401, 403].includes(response.status)) {
      if (scope.account) this.resetAccount(session, null);
      return;
    }
    if (response.status === 429 || response.status >= 500) throw new Error('Reminder service unavailable');
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) return;
    const payload = await response.json();
    if (this.scope !== scope || !payload.ok || !Array.isArray(payload.notices)) return;
    const account = String(payload.account ?? payload.me?.id ?? '');
    if (!account) return;
    if (account !== this.scope.account) this.resetAccount(session, account);
    scope = this.scope;
    for (const raw of payload.notices) {
      const item = workNotice(raw, this.origin);
      if (item && !this.items.has(item.key)) this.items.set(item.key, { ...item, account });
    }
    this.render();
    if (this.hasDesktopFeed && !this.registered) {
      const activated = await this.request(BASE + '/notices/desktop', { account });
      if (this.scope === scope && activated.ok) this.registered = true;
    }
    await this.flushAcknowledgments(scope);
  }

  dispositionKey(item) {
    return JSON.stringify([item.account || '', item.key]);
  }

  record(key, value) {
    const next = { ...this.dispositions };
    if (value) next[key] = value;
    else delete next[key];
    fs.mkdirSync(path.dirname(this.filename), { recursive: true });
    const temp = this.filename + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(next), { mode: 0o600 });
    fs.renameSync(temp, this.filename);
    this.dispositions = next;
  }

  async flushAcknowledgments(scope) {
    const pending = Object.entries(this.dispositions).filter(([, value]) => value.id && value.account === scope.account);
    for (const [key, value] of pending.slice(0, 50)) {
      if (this.scope !== scope) return;
      const result = await this.request(BASE + '/notices/read', { id: value.id, account: value.account });
      if (this.scope !== scope) return;
      if (result.ok || result.status === 404) {
        this.items.delete(value.key);
        this.record(key, null);
      }
    }
    this.render();
  }

  offer(item) {
    if (item.update) {
      for (const [key, previous] of this.items) {
        if (previous.update && key !== item.key) this.items.delete(key);
      }
    }
    this.items.set(item.key, item);
    this.render();
  }

  clearRelease() {
    const release = [...this.items.values()].find(item => item.update);
    if (release && this.items.delete(release.key)) this.render();
  }

  defer(item, until) {
    const key = this.dispositionKey(item);
    if (this.dispositions[key]?.dismissed) return;
    this.record(key, { until: Math.max(until, this.dispositions[key]?.until || 0) });
    this.offer(item);
  }

  render() {
    const now = this.now();
    const updatesMuted = this.dispositions[UPDATE_QUIET_KEY]?.until > now;
    const available = [...this.items.values()].filter(item => {
      const choice = this.dispositions[this.dispositionKey(item)];
      return !(item.update && updatesMuted) && !choice?.dismissed && !(choice?.until > now);
    });
    const work = available.filter(item => !item.update);
    const shown = work.find(item => item.key === this.current?.key);
    const first = work[0];
    // Choose the highest-priority pending task only when opening a new card.
    this.current = shown || (first?.category === '任务'
      ? work.reduce((best, item) =>
        item.category === '任务' && priorityRank(item) > priorityRank(best) ? item : best, first)
      : first || null);
    this.updateCurrent = available.find(item => item.update) || null;
    this.onChange(this.current, work.length, this.updateCurrent);
  }

  act(key, action) {
    const item = [this.current, this.updateCurrent].find(candidate => candidate?.key === key);
    if (!item || !['open', 'confirm', 'later', 'today'].includes(action)) return null;
    if (action === 'today') {
      if (!item.update || !item.today) return null;
      this.record(UPDATE_QUIET_KEY, { until: new Date(this.now()).setHours(24, 0, 0, 0) });
      this.render();
      return item;
    }
    if (action === 'later') {
      this.defer(item, this.now() + SNOOZE_MS);
      return item;
    }
    let choice = { dismissed: true };
    if (item.id) choice = { ...choice, id: item.id, account: item.account, key: item.key };
    this.record(this.dispositionKey(item), choice);
    this.items.delete(item.key);
    this.render();
    if (choice.id) this.refreshSoon();
    return item;
  }
}

function updateNotice(state) {
  const version = state.update?.version;
  if (!version || !['available', 'downloading', 'ready', 'error'].includes(state.status) ||
      !hasMissedReleaseThreshold(state.currentVersion, state.update)) return null;
  const title = state.status === 'error' ? '更新未完成' : state.status === 'ready' ? '新版已就绪' : '发现新版';
  // Acknowledging the reminder applies until the installed version changes.
  return { key: 'update:behind:' + state.currentVersion, category: '软件更新',
    title, version, text: '', button: '查看版本', update: true, today: true };
}

function reminderBounds(area, compact = false, bottomOffset = 0) {
  const width = Math.min(380, area.width);
  const height = Math.min(compact ? 116 : 166, area.height);
  return { width, height, x: Math.max(area.x, area.x + area.width - width - 16),
    y: Math.max(area.y, area.y + area.height - height - 16 - bottomOffset) };
}

module.exports = { Reminders, reminderBounds, updateNotice, workNotice };
