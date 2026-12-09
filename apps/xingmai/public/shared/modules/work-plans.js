(() => {
  'use strict';

  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const days = ['一', '二', '三', '四', '五', '六', '日'];
  const statuses = { todo: '未开始', doing: '进行中', blocked: '有阻塞', done: '已完成' };
  const iso = date => date.toISOString().slice(0, 10);
  const shift = (date, amount) => iso(new Date(Date.parse(date) + amount * 86400000));
  const weekday = date => (new Date(date).getUTCDay() + 6) % 7;
  const weekOf = date => shift(date, -weekday(date));
  const monthOf = date => date.slice(0, 7);
  const monthEnd = month => iso(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)));
  const nextMonth = (month, amount) => monthOf(iso(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + amount, 1))));
  const short = date => date ? date.slice(5).replace('-', '/') : '待排期';
  const button = (action, title, css = '', attributes = '') => `<button type="button" data-plan="${action}" class="${css}" ${attributes}>${title}</button>`;
  const tag = item => `<span class="wp-tag ${item.status}">${statuses[item.status]}</span>`;
  const completed = items => items.filter(item => item.status === 'done').length;

  window.XmWorkPlans = {
    create(seed, savePlan) {
      const { today, viewer, people, canWrite } = seed;
      const users = new Map(people.map(person => [person.id, person]));
      const groups = new Map(people.map(person => [person.groupId, person.group]));
      const items = [...seed.items];
      const saving = new Set();

      let host;
      let scope = 'mine';
      let weekDate = today;
      let viewedMonth = monthOf(today);
      let monthDate = today;
      let detailMode = '';
      let pickerYear = Number(today.slice(0, 4));
      let group = '';
      let member = '';
      let status = '';
      let keyword = '';
      let notice = '';
      let noticeTimer;
      let lastCompleted = null;
      let selectedDetail = null;
      let reviewLinks = [];
      let refreshAfterEditor = false;

      function dismissNotice() {
        const feedback = host?.querySelector('.wp-feedback');
        if (feedback?.matches(':hover, :focus-within')) {
          noticeTimer = setTimeout(dismissNotice, 2000);
          return;
        }
        notice = '';
        lastCompleted = null;
        feedback?.remove();
      }

      function announce(message) {
        notice = message;
        clearTimeout(noticeTimer);
        noticeTimer = setTimeout(dismissNotice, 8000);
      }

      async function storePlan(id, fields) {
        const { item } = await savePlan(id, fields);
        const index = items.findIndex(entry => entry.id === id);
        if (index === -1) items.push(item);
        else items[index] = item;
        return item;
      }

      async function changeStatus(item, target, message, undo = false) {
        if (saving.has(item.id)) return;
        saving.add(item.id);
        try {
          const updated = await storePlan(item.id, { action: 'status', revision: item.revision, status: target });
          lastCompleted = undo ? { id: item.id, status: updated.prior } : null;
          announce(message);
        } catch (error) {
          announce(error.message);
        } finally {
          saving.delete(item.id);
        }
        if (host?.querySelector('dialog:modal')) refreshAfterEditor = true;
        else if (host?.isConnected) render(`[data-complete="${CSS.escape(item.id)}"]`);
      }

      function period(kind) {
        return kind === 'week' ? weekOf(weekDate) : viewedMonth;
      }

      function periodLabel(kind) {
        const key = period(kind);
        return kind === 'week' ? `${short(key)} – ${short(shift(key, 6))}` : `${key.slice(0, 4)} 年 ${Number(key.slice(5))} 月`;
      }

      function selectWeek(date) {
        weekDate = date;
        if (monthOf(date) === viewedMonth) monthDate = date;
      }

      function matchesPerson(person) {
        if (!person) return false;
        return scope === 'mine' ? person.id === viewer : (!group || person.groupId === group) && (!member || person.id === member);
      }

      function list(kind, key = period(kind)) {
        const query = keyword.trim().toLowerCase();
        return items.filter(item => {
          const person = users.get(item.owner);
          return person && item.kind === kind && item.period === key && matchesPerson(person) &&
            (scope === 'mine' || !query || [person.name, person.group, item.title, item.note].some(value => String(value ?? '').toLowerCase().includes(query)));
        });
      }

      function filters() {
        const options = (choices, value) => choices.map(([id, name]) => `<option value="${escape(id)}" ${id === value ? 'selected' : ''}>${escape(name)}</option>`).join('');
        const groupOptions = options([['', '全部小组'], ...groups], group);
        const memberOptions = options([['', '全部成员'], ...people.filter(person => !group || person.groupId === group).map(person => [person.id, person.name])], member);
        const statusesMarkup = options([['', '全部状态'], ['open', '待完成'], ['blocked', '有阻塞'], ['done', '已完成']], status);
        const statusFilter = detailMode ? '' : `<select name="status" aria-label="计划状态">${statusesMarkup}</select>`;
        const reset = group || member || (!detailMode && status) || keyword ? button('reset', '清除筛选', 'wp-link wp-reset') : '';
        return `<div class="wp-controls wp-filter" role="group" aria-label="团队筛选"><select name="group" aria-label="小组">${groupOptions}</select><select name="member" aria-label="成员">${memberOptions}</select>${statusFilter}<input type="search" name="keyword" class="wp-search" placeholder="搜人名或事项" aria-label="搜人名或事项" value="${escape(keyword)}">${reset}</div>`;
      }

      function summary(weekly, monthly) {
        const overview = button('overview', `<span class="wp-stat-title"><strong class="wp-overview-name">计划总览</strong><small>周计划 ${weekly.length} 项 · 月计划 ${monthly.length} 项</small></span><span class="wp-stat-destination">${detailMode ? '查看总览 ›' : '正在查看'}</span>`, 'wp-stat wp-stat-button wp-overview-card', `aria-pressed="${!detailMode}" aria-label="计划总览"`);
        function detailCard(kind, label, entries) {
          const done = completed(entries);
          const active = detailMode === kind;
          return button('view-details', `<span class="wp-stat-title"><span>${label}</span><strong><small>已完成 </small>${done}<small> / ${entries.length} 项</small></strong></span><span class="wp-stat-action"><span>${active ? '正在查看' : '查看详情 ›'}</span><progress aria-hidden="true" value="${done}" max="${entries.length || 1}"></progress></span>`, 'wp-stat wp-stat-button', `data-kind="${kind}" aria-pressed="${active}" aria-label="${label}"`);
        }
        return `<div class="wp-stats">${overview}${detailCard('week', '周计划详情', weekly)}${detailCard('month', '月计划详情', monthly)}</div>`;
      }

      function panelHeader(kind) {
        const isWeek = kind === 'week';
        return `<header class="wp-head wp-period-head"><div class="wp-controls"><h2>${isWeek ? '周计划' : '月计划'}</h2><small class="wp-period" aria-live="polite">${periodLabel(kind)}</small></div><div class="wp-controls wp-period-controls">${button('shift', '‹', '', `data-kind="${kind}" data-step="-1" aria-label="${isWeek ? '上一周' : '上个月'}"`)}${button('shift', '›', '', `data-kind="${kind}" data-step="1" aria-label="${isWeek ? '下一周' : '下个月'}"`)}</div></header>`;
      }

      function dateButton(date, place, filteredItems) {
        const entries = filteredItems.filter(item => item.date === date);
        const month = place === 'month';
        const text = month ? `<span class="wp-cal-number">${Number(date.slice(8))}</span>` : `<span class="wp-day-label"><strong>周${days[weekday(date)]}</strong>${date === today ? '<span class="wp-today-chip">今天</span>' : ''}</span><span>${short(date)}</span>`;
        const extra = month ? (entries.length ? `<small>${entries.length} 项</small>` : '') : `<small>${entries.length ? `${completed(entries)}/${entries.length} 完成` : '0 项'}</small>`;
        const selected = month ? monthDate : weekDate;
        return button('day', text + extra, month ? '' : 'wp-date', `data-place="${place}" data-date="${date}" data-today="${date === today}" data-this-week="${weekOf(date) === weekOf(weekDate)}" ${date === today ? 'aria-current="date"' : ''} aria-pressed="${date === selected}" aria-label="${short(date)}${date === today ? ' 今天' : ''}${month ? ' 月历' : ''}" title="${entries.length} 项计划"`);
      }

      function calendar(monthly) {
        const key = period('month');
        const first = key + '-01';
        const blank = '<span aria-hidden="true"></span>';
        const offset = weekday(first);
        const length = Number(monthEnd(key).slice(8));
        const dates = Array.from({ length }, (_, index) => dateButton(shift(first, index), 'month', monthly)).join('');
        const weeks = Math.ceil((offset + length) / 7);
        return `<div class="wp-calendar" style="--wp-calendar-weeks: ${weeks}" role="group" aria-label="月历">${days.map(day => `<span class="wp-weekday">周${day}</span>`).join('')}${blank.repeat(offset)}${dates}</div>`;
      }

      function checkbox(item) {
        return `<input type="checkbox" data-complete="${escape(item.id)}" aria-label="${item.status === 'done' ? '恢复' : '完成'}${escape(item.title)}" ${item.status === 'done' ? 'checked' : ''} ${saving.has(item.id) ? 'disabled' : ''}>`;
      }

      function itemLink(item) {
        return button('details', escape(item.title), 'wp-link wp-item-link', `data-id="${escape(item.id)}"`);
      }

      function ownerLink(person) {
        return button('pick-member', escape(person.name), 'wp-link wp-owner-link', `data-member="${escape(person.id)}" aria-label="只看${escape(person.name)}的计划" title="${escape(person.group)}"`);
      }

      function monthlyRows(monthly, isTeam) {
        return monthly.map(item => {
          const person = users.get(item.owner);
          const info = isTeam ? `<div class="wp-month-owner">${ownerLink(person)}<small>${escape(person.group)}</small></div>` : '';
          const selected = item.kind === 'week' ? weekDate : monthDate;
          return `<li data-focus="${Boolean(selected && item.date === selected)}"><span class="wp-item-date">${short(item.date)}</span><div><div class="wp-item-name">${!isTeam && canWrite ? checkbox(item) : ''}${itemLink(item)}</div>${info}</div>${tag(item)}</li>`;
        }).join('');
      }

      function monthPanel(monthly, visible) {
        const isTeam = scope === 'team';
        const shown = isTeam ? visible : monthly;
        const selected = item => Boolean(monthDate && item.date === monthDate);
        const sorted = [...shown].sort((a, b) => selected(b) - selected(a) || (a.date || '9999').localeCompare(b.date || '9999'));
        const focused = monthDate ? shown.filter(item => item.date === monthDate).length : 0;
        const selection = monthDate ? `<small class="wp-month-selection" role="status">${Number(monthDate.slice(5, 7))} 月 ${Number(monthDate.slice(8))} 日 · 当天 ${focused} 项</small>` : '';
        const weekPicker = detailMode === 'week' ? `<div class="wp-head wp-section-head wp-detail-week-picker" role="group" aria-label="选择周次"><div class="wp-controls"><h3>查看周次</h3><small class="wp-period">${periodLabel('week')}</small></div><div class="wp-controls wp-period-controls">${button('detail-week', '‹', '', 'data-step="-1" aria-label="查看上一周计划"')}${button('detail-week', '›', '', 'data-step="1" aria-label="查看下一周计划"')}</div><small class="wp-week-picker-hint">也可点击月历日期选择所在周。</small></div>` : '';
        return `<section class="wp-panel wp-month-panel" aria-label="月计划">${panelHeader('month')}${calendar(isTeam ? visible : monthly)}${weekPicker}<div class="wp-head wp-section-head"><div class="wp-month-list-heading"><div class="wp-controls"><h3>月计划清单</h3><small>${shown.length} 项</small></div>${selection}</div>${!isTeam && canWrite ? button('add', '＋ 新增', '', 'data-kind="month" aria-label="新增月计划"') : ''}</div>${shown.length ? `<ul class="wp-items">${monthlyRows(sorted, isTeam)}</ul>` : '<p class="wp-empty">当前范围没有月计划。</p>'}</section>`;
      }

      function planDetailsPanel(kind, entries, isTeam) {
        const label = kind === 'week' ? '周计划详情' : '月计划详情';
        const sorted = [...entries].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
        function record(item, heading) {
          const person = users.get(item.owner);
          return `<article class="wp-detail-record"><div class="wp-detail-record-head"><div class="wp-detail-record-title">${!isTeam && canWrite ? checkbox(item) : ''}<${heading}>${escape(item.title)}</${heading}></div>${tag(item)}</div><div class="wp-detail-meta"><span>计划日期 ${short(item.date)}</span><span>负责人 ${escape(person.name)}</span></div><div class="wp-detail-note"><small>详细内容</small><p${item.note ? '' : ' class="wp-muted"'}>${escape(item.note || '暂无详细内容')}</p></div></article>`;
        }
        const records = isTeam ? [...groups].map(([id, name]) => {
          const plans = sorted.filter(item => users.get(item.owner).groupId === id);
          if (!plans.length) return '';
          return `<section class="wp-detail-group" aria-label="${escape(name)}"><div class="wp-detail-group-head"><h3>${escape(name)}</h3><small>${plans.length} 项 · 已完成 ${completed(plans)} 项</small></div>${plans.map(item => record(item, 'h4')).join('')}</section>`;
        }).join('') : sorted.map(item => record(item, 'h3')).join('');
        return `<section class="wp-panel wp-detail-panel" aria-label="${label}"><header class="wp-head wp-period-head"><div class="wp-controls"><h2>${label}</h2><small class="wp-period" aria-live="polite">${periodLabel(kind)}</small><small>${entries.length} 项</small></div>${button('overview', '‹ 返回总览')}</header>${records ? `<div class="wp-detail-records">${records}</div>` : `<p class="wp-empty wp-detail-empty">当前范围没有${kind === 'week' ? '周计划' : '月计划'}。</p>`}</section>`;
      }

      function detailMonthPicker() {
        const months = Array.from({ length: 12 }, (_, index) => {
          const number = index + 1;
          const key = `${pickerYear}-${String(number).padStart(2, '0')}`;
          const count = list('month', key).length;
          return button('detail-month', `<strong>${number} 月</strong><small>${count} 项计划</small>`, 'wp-year-month', `data-month="${key}" aria-pressed="${key === viewedMonth}" aria-label="${pickerYear} 年 ${number} 月"`);
        }).join('');
        return `<section class="wp-panel wp-year-picker" aria-label="选择年月"><header class="wp-head wp-period-head"><div class="wp-controls"><h2>选择月份</h2><small class="wp-period" aria-live="polite">${pickerYear} 年</small></div><div class="wp-controls wp-period-controls">${button('detail-year', '‹', '', 'data-step="-1" aria-label="上一年"')}${button('detail-year', '›', '', 'data-step="1" aria-label="下一年"')}</div></header><div class="wp-year-grid" role="group" aria-label="月份">${months}</div></section>`;
      }

      function weekRibbon(weekly, className, dayContent) {
        const key = period('week');
        return `<div class="wp-week-grid ${className}">${days.map((day, index) => {
          const date = shift(key, index);
          const scheduled = weekly.filter(item => item.date === date);
          return `<section class="wp-day" aria-label="周${day} ${short(date)}" data-date="${date}" data-selected="${date === weekDate}" data-weekend="${index > 4}">${dateButton(date, 'week', weekly)}${dayContent(scheduled, date)}</section>`;
        }).join('')}</div>`;
      }

      function personalWeek(weekly) {
        const ribbon = weekRibbon(weekly, 'wp-personal-week', (scheduled, date) => {
          const rows = scheduled.map(item => `<li data-state="${item.status}">${canWrite ? checkbox(item) : ''}<div>${itemLink(item)}<div>${tag(item)}</div></div></li>`).join('');
          const add = canWrite ? button('add', '＋ 新增', 'wp-insert', `data-kind="week" data-date="${date}" aria-label="新增 ${short(date)} 周事项"`) : '';
          return `<ul>${rows}</ul>${add}`;
        });
        return `<section class="wp-panel" aria-label="个人周计划">${panelHeader('week')}${ribbon}</section>`;
      }

      function teamWeek(visible) {
        const order = { blocked: 0, doing: 1, todo: 2, done: 3 };
        const ribbon = weekRibbon(visible, 'wp-team-week', scheduled => scheduled.length ? `<ul>${scheduled.sort((a, b) => order[a.status] - order[b.status]).map(item => {
          const person = users.get(item.owner);
          return `<li data-state="${item.status}">${itemLink(item)}<div class="wp-team-item-meta">${ownerLink(person)}${tag(item)}</div></li>`;
        }).join('')}</ul>` : '<p class="wp-day-empty" aria-label="当天无安排">—</p>');
        return `<section class="wp-panel" aria-label="团队周计划">${panelHeader('week')}${ribbon}</section>`;
      }

      const byStatus = entries => entries.filter(item => !status || (status === 'open' ? item.status !== 'done' : item.status === status));

      function render(focus, cursor) {
        const isTeam = scope === 'team';
        const weekly = list('week');
        const monthly = list('month');
        const scopeSwitch = `<div class="wp-controls wp-mode" role="group" aria-label="计划视角">${button('scope', '我的计划', '', `data-scope="mine" aria-pressed="${!isTeam}"`)}${button('scope', '团队计划', '', `data-scope="team" aria-pressed="${isTeam}"`)}</div>`;
        const returnToday = weekDate !== today || viewedMonth !== monthOf(today) || (detailMode === 'month' && pickerYear !== Number(today.slice(0, 4))) ? button('today', '回到今天') : '';
        host.className = 'wp-local';
        selectedDetail = null;
        reviewLinks = [];
        refreshAfterEditor = false;
        const feedback = notice ? `<div class="wp-feedback"><p role="status">${escape(notice)}</p>${lastCompleted ? button('undo', '撤销', 'wp-link') : ''}</div>` : '';
        const left = detailMode ? planDetailsPanel(detailMode, detailMode === 'week' ? weekly : monthly, isTeam) : isTeam ? teamWeek(byStatus(weekly)) : personalWeek(weekly);
        const right = detailMode === 'month' ? detailMonthPicker() : monthPanel(monthly, detailMode ? monthly : byStatus(monthly));
        host.innerHTML = `<div class="wp-toolbar"><div class="wp-controls">${scopeSwitch}${returnToday}</div>${isTeam ? filters() : ''}</div>${feedback}${summary(weekly, monthly)}<div class="wp-layout${detailMode ? '' : ' wp-layout-overview'}">${left}${right}</div><dialog aria-labelledby="wp-dialog-title"></dialog>`;
        const control = focus && host.querySelector(focus);
        if (control) {
          control.focus({ preventScroll: true });
          if (cursor != null) control.setSelectionRange(cursor, cursor);
        }
      }

      function closeDetails() {
        const dialog = host.querySelector('dialog');
        if (dialog.querySelector('form[aria-busy="true"]')) return;
        dialog.close();
        if (refreshAfterEditor) return render(selectedDetail ? `[data-id="${CSS.escape(selectedDetail)}"]` : '');
        if (selectedDetail) {
          const link = host.querySelector(`[data-id="${CSS.escape(selectedDetail)}"]`);
          link?.removeAttribute('data-reviewing');
          link?.focus({ preventScroll: true });
        }
        selectedDetail = null;
        reviewLinks = [];
      }

      function reviewNavigation(item) {
        host.querySelector('[data-reviewing]')?.removeAttribute('data-reviewing');
        const index = reviewLinks.findIndex(link => link.dataset.id === item.id);
        reviewLinks[index]?.setAttribute('data-reviewing', '');
        if (reviewLinks.length < 2) return '';
        const previous = button('review-step', '‹ 上一条', '', `data-step="-1" ${index === 0 ? 'disabled' : ''}`);
        const next = button('review-step', '下一条 ›', '', `data-step="1" ${index === reviewLinks.length - 1 ? 'disabled' : ''}`);
        return `<footer class="wp-review-nav" role="group" aria-label="切换计划">${previous}<small>${index + 1} / ${reviewLinks.length}</small>${next}</footer>`;
      }

      function openDetails(item, kind, date) {
        const dialog = host.querySelector('dialog');
        const readOnly = scope === 'team' || !canWrite;
        if (readOnly && dialog.open && selectedDetail === item.id) return closeDetails();
        selectedDetail = item?.id || null;
        dialog.className = readOnly ? 'wp-review-dialog' : '';
        const heading = readOnly ? escape(item.title) : item ? '编辑计划' : (kind === 'week' ? '新增周计划' : '新增月计划');
        const owner = item && users.get(item.owner);
        const key = item?.period || period(kind);
        const min = kind === 'week' ? key : key + '-01';
        const max = kind === 'week' ? shift(key, 6) : monthEnd(key);
        const statusField = item && !readOnly ? `<div class="wp-detail-field"><label for="wp-plan-status">状态</label><select id="wp-plan-status" name="status">${Object.entries(statuses).map(([id, label]) => `<option value="${id}" ${id === item.status ? 'selected' : ''}>${label}</option>`).join('')}</select></div>` : '';
        const fields = readOnly ? `<div class="wp-dialog-body"><p class="wp-muted">${escape(owner.name)} · ${escape(owner.group)} · ${short(item.date)}</p><div>${tag(item)}</div>${item.note ? `<p>${escape(item.note)}</p>` : '<p class="wp-muted">暂无备注。</p>'}</div>` :
          `<form class="wp-dialog-body" data-plan-edit data-id="${escape(item?.id || `plan:${crypto.randomUUID()}`)}" data-kind="${kind}" data-period="${key}" data-revision="${item?.revision ?? 0}"><label>计划名称<input name="title" required maxlength="90" value="${escape(item?.title)}"></label><label>计划日期<input type="date" name="date" min="${min}" max="${max}" value="${escape(item?.date ?? date ?? '')}" ${kind === 'week' ? 'required' : ''}></label>${statusField}<div class="wp-detail-field"><label for="wp-plan-note">详细内容</label><textarea id="wp-plan-note" name="note" maxlength="350" rows="5" placeholder="可填写执行要点、交付结果或备注">${escape(item?.note)}</textarea></div><p class="wp-error" role="alert" hidden></p><div class="wp-dialog-actions">${button('close', '取消')}<button type="submit" class="wp-primary">保存</button></div></form>`;
        dialog.innerHTML = `<header class="wp-head"><h2 id="wp-dialog-title">${heading}</h2>${button('close', '×', '', 'aria-label="关闭详情"')}</header>${fields}${readOnly ? reviewNavigation(item) : ''}`;
        if (!dialog.open) readOnly ? dialog.show() : dialog.showModal();
        dialog.querySelector('input[name=title]')?.focus();
      }

      function mount(node, destination) {
        host = node;
        if (destination) {
          const { kind, date, team, person } = destination;
          scope = 'team';
          detailMode = kind;
          weekDate = monthDate = date;
          viewedMonth = monthOf(date);
          pickerYear = Number(date.slice(0, 4));
          group = groups.has(team) ? team : '';
          member = users.has(person) && (!group || users.get(person).groupId === group) ? person : '';
          status = keyword = '';
        }
        host.onclick = event => {
          const control = event.target.closest('[data-plan]');
          if (!control || !host.contains(control)) return;
          const { plan, id, kind, date, place, step } = control.dataset;
          if (plan === 'close') return closeDetails();
          if (plan === 'review-step' && (scope === 'team' || !canWrite)) {
            const index = reviewLinks.findIndex(link => link.dataset.id === selectedDetail);
            const link = reviewLinks[index + Number(step)];
            const record = link && items.find(item => item.id === link.dataset.id);
            if (record) {
              openDetails(record, record.kind);
              const dialog = host.querySelector('dialog');
              const nextFocus = dialog.querySelector(`[data-step="${step}"]:enabled`) || dialog.querySelector('[data-plan="review-step"]:enabled');
              nextFocus?.focus({ preventScroll: true });
            }
            return;
          }
          if (plan === 'details') {
            const record = items.find(item => item.id === id);
            if (record && (scope === 'team' || record.owner === viewer)) {
              if (scope === 'team' || !canWrite) reviewLinks = [...control.closest('.wp-panel').querySelectorAll('[data-plan="details"]')];
              openDetails(record, record.kind);
            }
            return;
          }
          if (plan === 'add' && scope === 'mine' && canWrite) return openDetails(null, kind, kind === 'week' ? date || weekDate : monthDate || `${viewedMonth}-01`);
          let focus = '';
          if (plan === 'scope') {
            scope = control.dataset.scope;
            detailMode = '';
            focus = `[data-scope="${scope}"]`;
          } else if (plan === 'view-details') {
            detailMode = kind;
            if (kind === 'week') {
              viewedMonth = monthOf(weekDate);
              monthDate = weekDate;
            } else pickerYear = Number(viewedMonth.slice(0, 4));
            focus = '.wp-detail-panel [data-plan="overview"]';
          } else if (plan === 'overview') {
            detailMode = '';
            focus = '.wp-stats [data-plan="overview"]';
          } else if (plan === 'detail-week' && detailMode === 'week') {
            weekDate = shift(weekDate, Number(step) * 7);
            viewedMonth = monthOf(weekDate);
            monthDate = weekDate;
            focus = `[data-plan="detail-week"][data-step="${step}"]`;
          } else if (plan === 'detail-year' && detailMode === 'month') {
            pickerYear += Number(step);
            focus = `[data-plan="detail-year"][data-step="${step}"]`;
          } else if (plan === 'detail-month' && detailMode === 'month') {
            viewedMonth = control.dataset.month;
            monthDate = monthOf(weekDate) === viewedMonth ? weekDate : '';
            focus = `[data-plan="detail-month"][data-month="${viewedMonth}"]`;
          } else if (plan === 'today') {
            weekDate = monthDate = today;
            viewedMonth = monthOf(today);
            pickerYear = Number(today.slice(0, 4));
            focus = detailMode === 'month' ? `[data-plan="detail-month"][data-month="${viewedMonth}"]` : `[data-place="${detailMode === 'week' ? 'month' : 'week'}"][data-date="${today}"]`;
          } else if (plan === 'day') {
            if (place === 'month') monthDate = weekDate = date;
            else selectWeek(date);
            focus = `[data-place="${place}"][data-date="${date}"]`;
          } else if (plan === 'shift') {
            if (kind === 'week') {
              weekDate = shift(weekDate, Number(step) * 7);
            } else {
              viewedMonth = nextMonth(viewedMonth, Number(step));
              monthDate = monthOf(weekDate) === viewedMonth ? weekDate : '';
            }
            focus = `[data-plan="shift"][data-kind="${kind}"][data-step="${step}"]`;
          } else if (plan === 'reset') {
            group = member = status = keyword = '';
            focus = '[name=group]';
          } else if (plan === 'pick-member' && scope === 'team') {
            member = control.dataset.member;
            focus = '[name=member]';
          } else if (plan === 'undo' && lastCompleted) {
            const record = items.find(item => item.id === lastCompleted.id && item.owner === viewer);
            if (record) void changeStatus(record, lastCompleted.status, '已撤销完成。');
            return;
          } else return;
          notice = '';
          lastCompleted = null;
          render(focus);
        };
        host.onchange = event => {
          if (event.target.form?.hasAttribute('data-plan-edit')) return;
          const { name, value, dataset, checked } = event.target;
          if (name === 'group') { group = value; member = ''; }
          else if (name === 'member') member = value;
          else if (name === 'status') status = value;
          else if (dataset.complete && scope === 'mine' && canWrite) {
            const item = items.find(entry => entry.id === dataset.complete && entry.owner === viewer);
            if (!item || saving.has(item.id)) return;
            event.target.disabled = true;
            void changeStatus(item, checked ? 'done' : item.prior || 'todo', checked ? '事项已标记为完成。' : '事项已恢复为待完成。', checked);
            return;
          } else return;
          notice = '';
          render(`[name="${name}"]`);
        };
        function search(event) {
          const target = event.target;
          if (target.name !== 'keyword' || event.isComposing || keyword === target.value) return;
          keyword = target.value;
          render('[name=keyword]', target.selectionStart);
        }
        host.oninput = search;
        host.oncompositionend = search;
        host.onkeydown = event => {
          if (event.key !== 'Escape') return;
          if (host.querySelector('dialog').open) {
            event.preventDefault();
            closeDetails();
          }
        };
        host.onsubmit = async event => {
          const form = event.target;
          if (scope !== 'mine' || !canWrite || !form.hasAttribute('data-plan-edit')) return;
          event.preventDefault();
          if (form.getAttribute('aria-busy') === 'true') return;
          const values = new FormData(form);
          const title = values.get('title').trim();
          if (!title) { form.elements.title.value = ''; form.elements.title.reportValidity(); return; }
          const { id, kind, period: key, revision } = form.dataset;
          const message = form.querySelector('[role="alert"]');
          const controls = [...form.elements];
          form.setAttribute('aria-busy', 'true');
          message.hidden = true;
          controls.forEach(control => { control.disabled = true; });
          try {
            const fields = { kind, period: key, revision: Number(revision), title, date: values.get('date'), note: values.get('note').trim() };
            if (values.has('status')) fields.status = values.get('status');
            const item = await storePlan(id, fields);
            if (!host?.isConnected) return;
            if (kind === 'week') selectWeek(item.date);
            else if (item.date) monthDate = item.date;
            lastCompleted = null;
            announce('计划已保存。');
            render(`[data-id="${CSS.escape(item.id)}"]`);
          } catch (error) {
            message.textContent = error.message;
            message.hidden = false;
          } finally {
            form.removeAttribute('aria-busy');
            controls.forEach(control => { control.disabled = false; });
          }
        };
        render();
      }

      return { mount };
    }
  };
})();
