const endpoint = '/api/work/center?view=assistant-efficiency';
const names = {
  'xm-work-assistant-monthly-settings': 'settings',
  'xm-work-assistant-manual-exemptions': 'exemptions',
  'xm-work-assistant-local-quality': 'quality',
  'xm-work-assistant-settlement-ledger': 'ledger',
};
let snapshot;
let loading;

async function request(body, month) {
  const response = await fetch(month ? `${endpoint}&month=${encodeURIComponent(month)}` : endpoint, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/vnd.xm-work+json' }, body: JSON.stringify(body),
  } : { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok || result.ok === false) throw Object.assign(new Error(result.error || '助理绩效数据读取失败'), { status: response.status });
  return result;
}

function monthData(field, month) { return snapshot?.state?.[month]?.[field] || {}; }

function normalizeSettings(values) {
  const ids = new Set(Object.values(values).flatMap(item => Object.keys(item || {})));
  return Object.fromEntries([...ids].map(id => [id, {
    bonus: values.bases?.[id], targets: values.targets?.[id], profile: values.profiles?.[id], locked: values.locked?.[id],
  }]));
}

export const remote = {
  load(month) {
    if (month) return request(undefined, month).then(result => { snapshot = result; return result; });
    loading ??= request().then(result => { snapshot = result; return result; }).finally(() => { loading = null; });
    return loading;
  },
  read(key) {
    const field = names[key];
    if (!field) return {};
    return Object.fromEntries(Object.keys(snapshot?.state || {}).map(month => [month, monthData(field, month)]));
  },
  async write(key, next) {
    const field = names[key];
    if (!field || field === 'ledger') throw new Error('无效的绩效操作');
    for (const [month, value] of Object.entries(next)) {
      const read = field === 'settings' ? normalizeSettings : data => data;
      const previous = read(monthData(field, month));
      const proposed = read(value);
      const ids = new Set([...Object.keys(previous), ...Object.keys(proposed)]);
      const changes = Object.fromEntries([...ids].filter(id => JSON.stringify(previous[id]) !== JSON.stringify(proposed[id])).map(id => [id, proposed[id] ?? null]));
      if (!Object.keys(changes).length) continue;
      const result = await request({ month, field, changes, revision: snapshot.state[month]?.revision || 0 });
      snapshot.state[month] = result.record;
    }
  },
  async ledger(month, id, event) {
    const result = await request({ month, field: 'ledger', id, event, revision: snapshot.state[month]?.revision || 0 });
    snapshot.state[month] = result.record;
  },
};
