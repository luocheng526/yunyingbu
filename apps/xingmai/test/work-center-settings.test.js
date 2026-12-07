import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/shared/modules/work-center.js', import.meta.url), 'utf8');

test('经理工作设置保留工作规则入口，组织关系由组织中心维护', async () => {
  const data = {
    canManage: true,
    tabs: [{ id: 'work.settings', name: '工作设置', tab: 'settings' }],
    permissions: { 'work.settings': { enter: true, edit: true } },
    me: { name: '测试经理', role: '经理' },
    diarySettingsScope: '测试经理及下属',
    diarySettingsTeams: [],
    reportTemplateRoles: ['主管', '运营', '运营助理', '员工'],
    from: '2026-11-24',
    to: '2026-11-24',
    notices: [],
    alerts: [],
    options: { people: [], roles: ['员工', '运营助理'], reportPolicyRoles: ['储备', '运营助理'], boards: [], shops: [], departments: [] },
    settings: { reportRoles: ['运营助理'], reportFields: {}, weekdays: [], restDays: [] }
  };
  const window = {};
  const root = { innerHTML: '', addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
  runInNewContext(source, {
    window,
    AbortController,
    AbortSignal,
    FormData,
    URLSearchParams,
    location: { search: '?tab=settings' },
    document: { addEventListener() {} },
    setInterval: () => 1,
    clearInterval() {},
    fetch: async () => ({ ok: true, json: async () => data })
  });

  const unmount = window.XmWorkCenter.mount(root);
  await setImmediate();
  assert.match(root.innerHTML, /测试经理 · 经理/);
  assert.match(root.innerHTML, /aria-controls="wc-settings-policy"[^>]*>日报与提醒规则/);
  assert.match(root.innerHTML, /aria-controls="wc-settings-policy" aria-current="page"/);
  assert.match(root.innerHTML, /data-settings-panel="policy" tabindex="-1">/);
  assert.equal([...root.innerHTML.matchAll(/data-settings-panel="(.*?)" tabindex="-1" hidden>/g)].length,4);
  assert.match(root.innerHTML, /aria-controls="wc-settings-ding"[^>]*>钉钉设置/);
  assert.match(root.innerHTML, /<h3>自动钉钉提醒<\/h3>/);
  assert.doesNotMatch(root.innerHTML, /aria-controls="wc-settings-(reminders|diary-attendance)"|打开钉钉考勤与绑定/);
  assert.doesNotMatch(root.innerHTML, /任务分类与附件要求|任务模板|wc-settings-categories|wc-settings-task-templates/);
  assert.match(root.innerHTML, /aria-controls="wc-settings-report-templates"[^>]*>岗位日报模板/);
  assert.match(root.innerHTML, /保存范围 测试经理及下属/);
  assert.match(root.innerHTML, /name="fields_主管"/);
  assert.match(root.innerHTML, /name="fields_员工"/);
  assert.doesNotMatch(root.innerHTML, /name="fields_(总监|经理)"/);
  assert.doesNotMatch(root.innerHTML, /name="diarySettingsTeam"/);
  assert.match(root.innerHTML, /aria-controls="wc-settings-shop-diary"[^>]*>店铺日报设置/);
  assert.match(root.innerHTML, /<button type="submit" class="wc-btn primary">保存规则<\/button>/);
  assert.match(root.innerHTML, /name="reportRoles" value="储备"\s*>储备/);
  assert.match(root.innerHTML, /name="reportRoles" value="运营助理" checked>运营助理/);
  assert.doesNotMatch(root.innerHTML, /name="reportRoles" value="员工"/);
  assert.doesNotMatch(root.innerHTML, /组织关系|直属上级|wc-settings-organization/);
  assert.doesNotMatch(root.innerHTML, /name="from"|name="to"|data-quick-range/);
  unmount();
});
