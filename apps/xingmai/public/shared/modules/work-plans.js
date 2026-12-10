(() => {
  'use strict';

  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const days = ['一', '二', '三', '四', '五', '六', '日'];
  const detailRanges = [['day', '当天'], ['week', '本周'], ['month', '本月']];
  const statuses = { todo: '未开始', doing: '进行中', blocked: '有阻塞', incomplete: '未完成', done: '已完成' };
  const statusChoices = Object.entries(statuses);
  const statusOptions = selected => statusChoices.map(([id, label]) => `<option value="${id}" ${id === selected ? 'selected' : ''}>${label}</option>`).join('');
  const iso = date => date.toISOString().slice(0, 10);
  const shift = (date, amount) => iso(new Date(Date.parse(date) + amount * 86400000));
  const weekday = date => (new Date(date).getUTCDay() + 6) % 7;
  const weekOf = date => shift(date, -weekday(date));
  const monthOf = date => date.slice(0, 7);
  const monthEnd = month => iso(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)));
  const nextMonth = (month, amount) => monthOf(iso(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + amount, 1))));
  const short = date => date ? date.slice(5).replace('-', '/') : '未定日期';
  const dateLabel = date => `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8))} 日`;
  const monthLabel = month => `${month.slice(0, 4)} 年 ${Number(month.slice(5))} 月`;
  const dateRange = (start, end) => start.slice(0, 4) === end.slice(0, 4) ? `${short(start)} – ${short(end)}` : `${start.replaceAll('-', '/')} – ${end.replaceAll('-', '/')}`;
  const startOf = item => item.startDate || item.date;
  const endOf = item => item.endDate || item.date;
  const overlaps = (item, start, end) => Boolean(startOf(item) && startOf(item) <= end && endOf(item) >= start);
  const scheduleLabel = item => item.schedule === 'week' ? `整周 · ${dateRange(startOf(item), endOf(item))}` :
    item.schedule === 'range' ? dateRange(startOf(item), endOf(item)) : short(item.date);
  const button = (action, title, css = '', attributes = '') => `<button type="button" data-plan="${action}" class="${css}" ${attributes}>${title}</button>`;
  const tag = item => `<span class="wp-tag ${item.status}">${statuses[item.status]}</span>`;
  const completed = items => items.filter(item => item.status === 'done').length;

  window.XmWorkPlans = {
    entryVersion: 'work-plan-incomplete-rollover',
    create(seed, savePlan, { searchTasks, openTask }) {
      const { today, viewer, people, canWrite, canLinkTasks } = seed;
      const users = new Map(people.map(person => [person.id, person]));
      const groups = new Map(people.map(person => [person.groupId, person.group]));
      const saving = new Set();

      let items = [...seed.items];
      let host;
      let scope = 'mine';
      let selectedDate = today;
      let detailsRange = 'day';
      let dateFilter = null;
      let focusedPlan = '';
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
      let taskSearchTimer;
      let taskSearchVersion = 0;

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

      async function changeStatus(item, target, message, { undo = false, field = 'complete' } = {}) {
        if (saving.has(item.id)) return;
        saving.add(item.id);
        try {
          const updated = await storePlan(item.id, { action: 'status', revision: item.revision, status: target });
          lastCompleted = undo && !updated.completedByTask ? { id: item.id, status: updated.prior } : null;
          announce(updated.completedByTask ? '关联任务已完成，计划已同步完成。' : message);
        } catch (error) {
          announce(error.message);
        } finally {
          saving.delete(item.id);
        }
        if (host?.querySelector('dialog:modal')) refreshAfterEditor = true;
        else if (host?.isConnected) render(`[data-${field}="${CSS.escape(item.id)}"]`);
      }

      function period(kind) {
        return kind === 'week' ? weekOf(selectedDate) : monthOf(selectedDate);
      }

      function matchesPerson(person) {
        if (!person) return false;
        return scope === 'mine' ? person.id === viewer : (!group || person.groupId === group) && (!member || person.id === member);
      }

      function visiblePlans() {
        const query = keyword.trim().toLowerCase();
        return items.filter(item => {
          const person = users.get(item.owner);
          if (!matchesPerson(person)) return false;
          if (scope === 'mine') return true;
          return (!status || (status === 'open' ? item.status !== 'done' : item.status === status)) &&
            (!query || [person.name, person.group, item.title, item.note].some(value => String(value ?? '').toLowerCase().includes(query)));
        });
      }

      function filters() {
        const options = (choices, value) => choices.map(([id, name]) => `<option value="${escape(id)}" ${id === value ? 'selected' : ''}>${escape(name)}</option>`).join('');
        const groupOptions = options([['', '全部小组'], ...groups], group);
        const memberOptions = options([['', '全部成员'], ...people.filter(person => !group || person.groupId === group).map(person => [person.id, person.name])], member);
        const statusesMarkup = options([['', '全部状态'], ['open', '待完成'], ...statusChoices], status);
        const statusFilter = `<select name="status" aria-label="计划状态">${statusesMarkup}</select>`;
        const reset = group || member || status || keyword ? button('reset', '清除筛选', 'wp-link wp-reset') : '';
        return `<div class="wp-controls wp-filter" role="group" aria-label="团队筛选"><select name="group" aria-label="小组">${groupOptions}</select><select name="member" aria-label="成员">${memberOptions}</select>${statusFilter}<input type="search" name="keyword" class="wp-search" placeholder="搜人名或事项" aria-label="搜人名或事项" value="${escape(keyword)}">${reset}</div>`;
      }

      function calendarPanel(visible) {
        const month = period('month');
        const first = month + '-01';
        const start = weekOf(first);
        const size = Math.ceil((weekday(first) + Number(monthEnd(month).slice(8))) / 7) * 7;
        const selectedWeek = detailsRange === 'week' ? period('week') : '';
        const weekEnd = selectedWeek ? shift(selectedWeek, 6) : '';
        const byDate = new Map();
        const spans = [];
        for (const item of visible) {
          if (item.kind === 'week' && ['week', 'range'].includes(item.schedule) && startOf(item) !== endOf(item)) {
            if (overlaps(item, start, shift(start, size - 1))) spans.push(item);
            continue;
          }
          const date = startOf(item);
          if (!date) continue;
          if (!byDate.has(date)) byDate.set(date, []);
          byDate.get(date).push(item);
        }

        function cell(date, entries, spanCount) {
          const selected = date === selectedDate;
          const label = `${dateLabel(date)} 周${days[weekday(date)]}${date === today ? ' 今天' : ''} · 周计划 ${entries.filter(item => item.kind === 'week').length + spanCount} 项 · 月计划 ${entries.filter(item => item.kind === 'month').length} 项`;
          const dateButton = button('day', `<strong>${Number(date.slice(8))}</strong>${date === today ? '<span class="wp-today-chip">今天</span>' : ''}`, 'wp-calendar-day', `data-date="${date}" aria-label="${label}" aria-pressed="${selected}" tabindex="${selected ? 0 : -1}" ${date === today ? 'aria-current="date"' : ''}`);
          const inPeriod = detailsRange === 'range' ? date >= dateFilter.start && date <= dateFilter.end : selectedWeek && date >= selectedWeek && date <= weekEnd;
          return `<div class="wp-calendar-cell" data-selected="${selected}" data-in-week="${Boolean(inPeriod)}" data-other-month="${monthOf(date) !== month}" data-weekend="${weekday(date) > 4}">${dateButton}</div>`;
        }

        function calendarItem(item, date, firstColumn, endColumn, lane) {
          const spansDays = endColumn - firstColumn > 1;
          const title = escape(item.title);
          const kind = item.kind === 'week' ? '周' : '月';
          const marker = spansDays ? (item.schedule === 'week' ? '整周' : '跨日') : kind;
          const label = spansDays ? `${title} · ${scheduleLabel(item)} · ${statuses[item.status]}` : `${kind}计划：${title} · ${statuses[item.status]}`;
          const tab = !spansDays && date !== selectedDate ? 'tabindex="-1"' : '';
          return button('calendar-plan', `<span class="wp-kind" aria-hidden="true">${marker}</span><span class="wp-cell-title">${title}</span>${tag(item)}`, spansDays ? 'wp-week-span' : 'wp-cell-plan', `data-kind="${item.kind}" data-schedule="${item.schedule || 'day'}" data-date="${date}" data-plan-id="${escape(item.id)}" data-active="${focusedPlan === item.id}" style="grid-column:${firstColumn + 1} / ${endColumn + 1};grid-row:${lane + 1}" ${tab} aria-label="${label}"`);
        }

        const cells = Array.from({ length: size / 7 }, (_, row) => {
          const begin = shift(start, row * 7);
          const end = shift(begin, 6);
          const entries = spans.filter(item => overlaps(item, begin, end))
            .sort((a, b) => startOf(a).localeCompare(startOf(b)) || endOf(b).localeCompare(endOf(a)));
          // Each lane reserves one bit for each of its seven date columns.
          const lanes = [];
          const events = [];
          const dayCells = Array.from({ length: 7 }, (_, column) => {
            const date = shift(begin, column);
            const daily = byDate.get(date) || [];
            daily.forEach((item, lane) => {
              lanes[lane] = (lanes[lane] || 0) | (1 << column);
              events.push(calendarItem(item, date, column, column + 1, lane));
            });
            return cell(date, daily, entries.filter(item => overlaps(item, date, date)).length);
          }).join('');
          for (const item of entries) {
            const firstDay = startOf(item) < begin ? begin : startOf(item);
            const lastDay = endOf(item) > end ? end : endOf(item);
            const firstColumn = weekday(firstDay);
            const endColumn = weekday(lastDay) + 1;
            const used = ((1 << endColumn) - 1) & ~((1 << firstColumn) - 1);
            const available = lanes.findIndex(occupied => !(occupied & used));
            const lane = available < 0 ? lanes.length : available;
            lanes[lane] = (lanes[lane] || 0) | used;
            events.push(calendarItem(item, firstDay, firstColumn, endColumn, lane));
          }
          const eventGrid = events.length ? `<div class="wp-week-events">${events.join('')}</div>` : '';
          return `<div class="wp-calendar-week" style="--wp-event-lanes:${lanes.length}">${dayCells}${eventGrid}</div>`;
        }).join('');

        const legend = '<div class="wp-calendar-legend"><span data-kind="week"><span class="wp-kind" aria-hidden="true">周</span>周计划</span><span data-kind="month"><span class="wp-kind" aria-hidden="true">月</span>月计划</span></div>';
        const navigateMonths = `<div class="wp-controls wp-period-controls">${button('shift-month', '‹', '', 'data-step="-1" aria-label="上个月"')}${button('shift-month', '›', '', 'data-step="1" aria-label="下个月"')}</div>`;
        const weekdays = days.map(day => `<span class="wp-weekday">周${day}</span>`).join('');
        return `<section class="wp-panel wp-month-board" aria-label="计划日历"><header class="wp-head wp-period-head"><div class="wp-controls"><h2>计划日历</h2><span class="wp-period" aria-live="polite">${monthLabel(month)}</span></div><div class="wp-controls">${legend}${navigateMonths}</div></header><div class="wp-calendar-grid" role="group" aria-label="选择计划日期">${weekdays}${cells}</div></section>`;
      }

      function checkbox(item) {
        const label = item.completedByTask ? `${item.title}已随关联任务完成` : `${item.status === 'done' ? '恢复' : '完成'}${item.title}`;
        return `<input type="checkbox" data-complete="${escape(item.id)}" aria-label="${escape(label)}" ${item.status === 'done' ? 'checked' : ''} ${item.completedByTask || saving.has(item.id) ? 'disabled' : ''}>`;
      }

      function planStatus(item) {
        if (scope !== 'mine' || !canWrite || item.completedByTask) return tag(item);
        return `<select class="wp-tag wp-status-select ${item.status}" data-plan-status="${escape(item.id)}" aria-label="${escape(item.title)}的状态" ${saving.has(item.id) ? 'disabled' : ''}>${statusOptions(item.status)}</select>`;
      }

      function itemLink(item) {
        return button('details', escape(item.title), 'wp-link wp-item-link', `data-id="${escape(item.id)}"`);
      }

      function ownerLink(person) {
        return button('pick-member', escape(person.name), 'wp-link wp-owner-link', `data-member="${escape(person.id)}" aria-label="只看${escape(person.name)}的计划" title="${escape(person.group)}"`);
      }

      function taskLink(item) {
        if (!item.task) return '';
        return `<div class="wp-related-task"><span>关联任务</span>${button('open-task', escape(item.task.title), 'wp-link', `data-id="${escape(item.task.id)}" aria-label="查看关联任务 ${escape(item.task.title)}"`)}</div>`;
      }

      function incompleteNote(item) {
        if (!item.incompleteReason) return '';
        return `<p class="wp-detail-note"><strong>未完成原因</strong> ${escape(item.incompleteReason)}${item.postponedFrom ? `<small class="wp-postponed-from">从 ${escape(item.postponedFrom.replaceAll('-', '/'))} 所在周顺延</small>` : ''}</p>`;
      }

      function detailsSection(visible) {
        const daily = detailsRange === 'day';
        const filtered = detailsRange === 'range';
        const mixed = daily || filtered;
        const isWeek = detailsRange === 'week';
        const title = daily ? '当天计划' : filtered ? '范围内计划' : isWeek ? '周计划详情' : '月计划详情';
        const isTeam = scope === 'team';
        const key = mixed ? '' : period(detailsRange);
        const matches = mixed ? item => overlaps(item, filtered ? dateFilter.start : selectedDate, filtered ? dateFilter.end : selectedDate) : item => item.kind === detailsRange && item.period === key;
        const entries = visible.filter(matches);
        entries.sort((a, b) => Number(overlaps(b, selectedDate, selectedDate)) - Number(overlaps(a, selectedDate, selectedDate)) || (startOf(a) || '9999').localeCompare(startOf(b) || '9999'));

        function record(item, heading) {
          const person = users.get(item.owner);
          const owner = isTeam ? `<span class="wp-detail-owner">${ownerLink(person)}<span>${escape(person.group)}</span></span>` : '';
          const note = item.note ? `<p class="wp-detail-note">${escape(item.note)}</p>` : '';
          const kind = item.kind === 'week' ? '周计划' : '月计划';
          const type = mixed ? `<span data-kind="${item.kind}"><span class="wp-kind">${kind}</span></span>` : '';
          const meta = `${type}${!daily || item.schedule === 'week' || item.schedule === 'range' ? `<span>${scheduleLabel(item)}</span>` : ''}`;
          return `<article class="wp-detail-record" data-highlighted="${focusedPlan === item.id}"><div class="wp-detail-record-head"><div class="wp-detail-record-title">${!isTeam && canWrite ? checkbox(item) : ''}<${heading}>${itemLink(item)}</${heading}></div>${planStatus(item)}</div><div class="wp-detail-meta">${meta}${owner}</div>${taskLink(item)}${note}${incompleteNote(item)}</article>`;
        }

        const records = isTeam && !mixed ? [...groups].map(([id, name]) => {
          const plans = entries.filter(item => users.get(item.owner).groupId === id);
          if (!plans.length) return '';
          return `<div class="wp-detail-group"><h4>${escape(name)} <small>${completed(plans)}/${plans.length} 完成</small></h4>${plans.map(item => record(item, 'h5')).join('')}</div>`;
        }).join('') : entries.map(item => record(item, 'h4')).join('');
        const kinds = mixed ? ['week', 'month'] : [detailsRange];
        const add = !isTeam && canWrite ? `<div class="wp-controls wp-detail-add">${kinds.map(kind => {
          const label = kind === 'week' ? '周计划' : '月计划';
          return button('add', mixed ? `＋ ${label}` : '＋ 新增', 'wp-link', `data-kind="${kind}" aria-label="新增${label}"`);
        }).join('')}</div>` : '';
        const empty = daily ? '当天没有计划。' : filtered ? '所选日期范围内没有计划。' : isWeek ? '所选周没有周计划。' : '所选月没有月计划。';
        return `<section class="wp-detail-section" aria-label="${title}"><header class="wp-head wp-detail-section-head"><div class="wp-controls"><h3>${title}</h3><small>${entries.length ? `${completed(entries)}/${entries.length} 完成` : '0 项'}</small></div>${add}</header>${records ? `<div class="wp-detail-records">${records}</div>` : `<p class="wp-empty">${empty}</p>`}</section>`;
      }

      function detailsPanel(visible) {
        let title = `${dateLabel(selectedDate)} 周${days[weekday(selectedDate)]}`;
        if (detailsRange === 'week') {
          const start = period('week');
          title = `${short(start)} – ${short(shift(start, 6))}`;
        } else if (detailsRange === 'month') title = monthLabel(period('month'));
        else if (detailsRange === 'range') title = dateRange(dateFilter.start, dateFilter.end);
        const ranges = detailRanges.map(([range, label]) => button('detail-range', label, '', `data-range="${range}" aria-pressed="${detailsRange === range}"`)).join('');
        const filter = button('filter-range', '日期范围', '', `aria-haspopup="dialog" aria-pressed="${detailsRange === 'range'}"`);
        return `<aside class="wp-panel wp-detail-panel" aria-label="计划详情"><header class="wp-head wp-period-head"><div><h2>计划详情</h2><small aria-live="polite">${title}</small></div><div class="wp-controls wp-mode wp-detail-mode" role="group" aria-label="详情范围">${ranges}${filter}</div></header>${detailsSection(visible)}</aside>`;
      }

      function render(focus, cursor) {
        const isTeam = scope === 'team';
        const plans = visiblePlans();
        const visible = detailsRange === 'range' ? plans.filter(item => overlaps(item, dateFilter.start, dateFilter.end)) : plans;
        const scopeSwitch = `<div class="wp-controls wp-mode" role="group" aria-label="计划视角">${button('scope', '我的计划', '', `data-scope="mine" aria-pressed="${!isTeam}"`)}${button('scope', '团队计划', '', `data-scope="team" aria-pressed="${isTeam}"`)}</div>`;
        const returnToday = selectedDate !== today ? button('today', '回到今天') : '';
        host.className = 'wp-local';
        selectedDetail = null;
        reviewLinks = [];
        refreshAfterEditor = false;
        const feedback = notice ? `<div class="wp-feedback"><p role="status">${escape(notice)}</p>${lastCompleted ? button('undo', '撤销', 'wp-link') : ''}</div>` : '';
        host.innerHTML = `<div class="wp-toolbar"><div class="wp-controls">${scopeSwitch}${returnToday}</div>${isTeam ? filters() : ''}</div><div class="wp-layout">${calendarPanel(visible)}${detailsPanel(visible)}</div>${feedback}<dialog aria-labelledby="wp-dialog-title"></dialog>`;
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

      function rangeFields(start, end, min = '', max = '') {
        const value = `${start.replaceAll('-', '/')} – ${end.replaceAll('-', '/')}`;
        const trigger = button('range-picker', `<span id="wp-range-value">${value}</span><span aria-hidden="true">▾</span>`, 'wp-range-trigger', 'popovertarget="wp-range-picker" aria-haspopup="dialog" aria-expanded="false" aria-controls="wp-range-picker" aria-describedby="wp-range-value" aria-label="选择日期范围"');
        return `<div class="wp-range-field" data-min="${min}" data-max="${max}">${trigger}<input type="hidden" name="startDate" value="${escape(start)}"><input type="hidden" name="endDate" value="${escape(end)}"><div popover="auto" class="wp-range-calendar" id="wp-range-picker" role="dialog" aria-label="日期范围日历"></div></div>`;
      }

      function previewRange(popup, date = '') {
        const { anchor } = popup.dataset;
        if (!anchor) return;
        const [start, end] = [anchor, date].sort();
        for (const cell of popup.querySelectorAll('[data-plan="range-date"]:enabled')) {
          cell.toggleAttribute('data-preview', Boolean(date && cell.dataset.date >= start && cell.dataset.date <= end));
        }
      }

      function drawRangePicker(popup, focus) {
        const field = popup.closest('.wp-range-field');
        const { min, max } = field.dataset;
        const { month, anchor } = popup.dataset;
        const first = weekOf(month + '-01');
        const start = anchor || field.querySelector('[name="startDate"]').value;
        const end = anchor || field.querySelector('[name="endDate"]').value;
        const weekdays = days.map(day => `<span>${day}</span>`).join('');
        const cells = Array.from({ length: 42 }, (_, index) => {
          const date = shift(first, index);
          const disabled = (min && date < min) || (max && date > max);
          const label = `${date.slice(0, 4)} 年 ${dateLabel(date)}${date === start ? '，开始日期' : ''}${date === end ? '，结束日期' : ''}`;
          return button('range-date', date.slice(8).replace(/^0/, ''), '', `data-date="${date}" data-other="${monthOf(date) !== month}" data-inside="${date >= start && date <= end}" data-endpoint="${date === start || date === end}" tabindex="${date === focus ? 0 : -1}" aria-label="${label}" ${disabled ? 'disabled' : ''}`);
        }).join('');
        const prev = min && nextMonth(month, -1) < monthOf(min) ? 'disabled' : '';
        const next = max && nextMonth(month, 1) > monthOf(max) ? 'disabled' : '';
        popup.innerHTML = `<header class="wp-range-caption">${button('range-month', '‹', '', `data-step="-1" aria-label="上个月" ${prev}`)}<strong aria-live="polite">${monthLabel(month)}</strong>${button('range-month', '›', '', `data-step="1" aria-label="下个月" ${next}`)}</header><div class="wp-range-weekdays" aria-hidden="true">${weekdays}</div><div class="wp-range-days" role="group" aria-label="选择日期">${cells}</div><small class="wp-range-hint" aria-live="polite">${anchor ? '请选择结束日期' : '先选开始日期，再选结束日期'}</small>`;
        const grid = popup.querySelector('.wp-range-days');
        grid.onpointerover = event => {
          if (event.pointerType !== 'touch') previewRange(popup, event.target.closest('[data-plan="range-date"]:enabled')?.dataset.date);
        };
        grid.onpointerleave = () => previewRange(popup);
        const active = popup.querySelector(`[data-date="${focus}"]:enabled`) || popup.querySelector('[data-plan="range-date"][data-other="false"]:enabled') || popup.querySelector('[data-plan="range-date"]:enabled');
        if (active) {
          active.tabIndex = 0;
          active.focus({ preventScroll: true });
        }
      }

      function showRangePicker(trigger) {
        const field = trigger.closest('.wp-range-field');
        const popup = field.querySelector('[popover]');
        if (popup.matches(':popover-open')) return popup.hidePopover();
        const start = field.querySelector('[name="startDate"]').value;
        popup.dataset.month = monthOf(start);
        popup.dataset.anchor = '';
        popup.ontoggle = () => trigger.setAttribute('aria-expanded', String(popup.matches(':popover-open')));
        popup.showPopover();
        drawRangePicker(popup, start);
        const anchor = trigger.getBoundingClientRect();
        const below = anchor.bottom + 6;
        const top = below + popup.offsetHeight <= innerHeight - 8 ? below : anchor.top - popup.offsetHeight - 6;
        popup.style.left = `${Math.max(8, Math.min(anchor.left, innerWidth - popup.offsetWidth - 8))}px`;
        popup.style.top = `${Math.max(8, top)}px`;
      }

      function pickRangeDate(popup, date) {
        const { anchor } = popup.dataset;
        if (!anchor) {
          popup.dataset.anchor = date;
          popup.dataset.month = monthOf(date);
          drawRangePicker(popup, date);
          return;
        }
        const field = popup.closest('.wp-range-field');
        const [start, end] = [anchor, date].sort();
        field.querySelector('[name="startDate"]').value = start;
        field.querySelector('[name="endDate"]').value = end;
        const trigger = field.querySelector('[data-plan="range-picker"]');
        trigger.firstElementChild.textContent = `${start.replaceAll('-', '/')} – ${end.replaceAll('-', '/')}`;
        popup.hidePopover();
        trigger.focus({ preventScroll: true });
      }

      function openDateFilter() {
        const dialog = host.querySelector('dialog');
        dialog.className = '';
        dialog.innerHTML = `<header class="wp-head"><h2 id="wp-dialog-title">按日期范围筛选</h2>${button('close', '×', '', 'aria-label="关闭筛选"')}</header><form class="wp-dialog-body" data-plan-filter>${rangeFields(dateFilter?.start || selectedDate, dateFilter?.end || selectedDate)}<div class="wp-dialog-actions">${button('close', '取消')}<button type="submit" class="wp-primary">应用</button></div></form>`;
        dialog.showModal();
        showRangePicker(dialog.querySelector('.wp-range-trigger'));
      }

      function planTimeFields(item, kind, date, min, max) {
        const bounds = `min="${min}" max="${max}"`;
        if (kind === 'month') return `<label>计划日期<input type="date" name="date" ${bounds} value="${escape(item?.date ?? date ?? '')}"></label>`;
        const start = item ? startOf(item) || min : min;
        const end = item ? endOf(item) || max : max;
        return `<fieldset class="wp-plan-time"><legend>自定义时间</legend>${rangeFields(start, end, min, max)}</fieldset>`;
      }

      function taskFields(item) {
        if (!canLinkTasks) return '';
        const title = item?.task?.title || (item?.taskUnavailable ? '当前无法查看原任务' : '');
        return `<fieldset class="wp-plan-task"><legend>关联任务 <small>选填</small></legend>
          <input type="hidden" name="taskId" value="${escape(item?.task?.id)}" ${item?.taskUnavailable ? 'data-preserve' : ''}>
          <div class="wp-task-selection"><span class="wp-task-name">${escape(title || '未关联任务')}</span>
          ${button('task-picker', title ? '更换' : '选择任务', '', 'aria-expanded="false" aria-controls="wp-task-picker"')}
          ${button('clear-task', '移除', 'wp-link', `aria-label="移除关联任务" ${title ? '' : 'hidden'}`)}</div>
          <small>关联任务验收通过后，计划自动完成。</small>
          <div id="wp-task-picker" class="wp-task-picker" hidden>
            <input type="search" name="taskQuery" aria-label="搜索任务名称" placeholder="搜索任务名称" maxlength="90">
            <p class="wp-task-feedback" role="status"></p>
            <ul class="wp-task-results" aria-label="可关联任务"></ul>
          </div></fieldset>`;
      }

      function searchTaskPicker(input, delay = 0) {
        clearTimeout(taskSearchTimer);
        const version = ++taskSearchVersion;
        const picker = input.closest('.wp-task-picker');
        const results = picker.querySelector('.wp-task-results');
        const feedback = picker.querySelector('.wp-task-feedback');
        results.replaceChildren();
        feedback.textContent = '正在查找任务…';
        taskSearchTimer = setTimeout(async () => {
          try {
            const { tasks, hasMore } = await searchTasks(input.value.trim());
            if (version !== taskSearchVersion || !picker.isConnected || picker.hidden) return;
            feedback.textContent = tasks.length ? (hasMore ? '显示前 30 条，可输入任务名称缩小范围。' : '') : '没有找到可关联的任务。';
            results.innerHTML = tasks.map(task => {
              const subtitle = [task.status, task.dueDate && `截止 ${short(task.dueDate)}`].filter(Boolean).join(' · ');
              return `<li>${button('select-task', `<strong>${escape(task.title)}</strong><small>${escape(subtitle)}</small>`, '', `data-id="${escape(task.id)}" data-task-title="${escape(task.title)}"`)}</li>`;
            }).join('');
          } catch (error) {
            if (version === taskSearchVersion && picker.isConnected && !picker.hidden) feedback.textContent = error.message;
          }
        }, delay);
      }

      function toggleTaskPicker(field, open) {
        const picker = field.querySelector('.wp-task-picker');
        const trigger = field.querySelector('[data-plan="task-picker"]');
        picker.hidden = !open;
        trigger.setAttribute('aria-expanded', String(open));
        if (!open) return;
        const input = field.querySelector('[name="taskQuery"]');
        input.focus();
        searchTaskPicker(input);
      }

      function setRelatedTask(field, id, title) {
        const input = field.querySelector('[name="taskId"]');
        input.value = id;
        delete input.dataset.preserve;
        field.querySelector('.wp-task-name').textContent = title || '未关联任务';
        const trigger = field.querySelector('[data-plan="task-picker"]');
        trigger.textContent = id ? '更换' : '选择任务';
        field.querySelector('[data-plan="clear-task"]').hidden = !id;
        toggleTaskPicker(field, false);
        trigger.focus();
      }

      function incompleteFields(item, visible) {
        return `<fieldset class="wp-incomplete-fields" ${visible ? '' : 'hidden disabled'}>
          <label>未完成原因<textarea name="incompleteReason" required maxlength="350" rows="3" placeholder="填写未完成的原因">${escape(item?.incompleteReason)}</textarea></label>
          <label class="wp-postpone"><input type="checkbox" name="postpone">顺延到下一周</label>
        </fieldset>`;
      }

      function openIncomplete(item) {
        const dialog = host.querySelector('dialog');
        selectedDetail = item.id;
        dialog.className = '';
        dialog.innerHTML = `<header class="wp-head"><h2 id="wp-dialog-title">标记为未完成</h2>${button('close', '×', '', 'aria-label="关闭详情"')}</header>
          <form class="wp-dialog-body" data-plan-edit data-status-only data-id="${escape(item.id)}" data-revision="${item.revision}">
            <p>${escape(item.title)} <small>${scheduleLabel(item)}</small></p>
            <input type="hidden" name="status" value="incomplete">${incompleteFields(item, true)}
            <p class="wp-error" role="alert" hidden></p><div class="wp-dialog-actions">${button('close', '取消')}<button type="submit" class="wp-primary">保存</button></div>
          </form>`;
        dialog.showModal();
        dialog.querySelector('[name="incompleteReason"]').focus();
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
        const statusField = !readOnly ? `<div class="wp-detail-field">${item?.completedByTask ?
          '<span>状态</span><p class="wp-muted">已随关联任务完成</p>' :
          `<label for="wp-plan-status">状态</label><select id="wp-plan-status" name="status">${statusOptions(item?.status || 'todo')}</select>`}</div>` : '';
        const fields = readOnly ? `<div class="wp-dialog-body"><p class="wp-muted">${escape(owner.name)} · ${escape(owner.group)} · ${scheduleLabel(item)}</p><div>${tag(item)}</div>${taskLink(item)}${item.note ? `<p>${escape(item.note)}</p>` : '<p class="wp-muted">暂无备注。</p>'}${incompleteNote(item)}</div>` :
          `<form class="wp-dialog-body" data-plan-edit data-id="${escape(item?.id || `plan:${crypto.randomUUID()}`)}" data-kind="${kind}" data-period="${key}" data-revision="${item?.revision ?? 0}"><label>计划名称<input name="title" required maxlength="90" value="${escape(item?.title)}"></label>${planTimeFields(item, kind, date, min, max)}${statusField}${incompleteFields(item, item?.status === 'incomplete')}${taskFields(item)}<div class="wp-detail-field"><label for="wp-plan-note">详细内容</label><textarea id="wp-plan-note" name="note" maxlength="350" rows="5" placeholder="可填写执行要点、交付结果或备注">${escape(item?.note)}</textarea></div><p class="wp-error" role="alert" hidden></p><div class="wp-dialog-actions">${button('close', '取消')}<button type="submit" class="wp-primary">保存</button></div></form>`;
        dialog.innerHTML = `<header class="wp-head"><h2 id="wp-dialog-title">${heading}</h2>${button('close', '×', '', 'aria-label="关闭详情"')}</header>${fields}${readOnly ? reviewNavigation(item) : ''}`;
        if (!dialog.open) readOnly ? dialog.show() : dialog.showModal();
        dialog.querySelector('input[name=title]')?.focus();
      }

      function mount(node, destination) {
        host = node;
        if (destination) {
          const { kind, date, team, person } = destination;
          scope = 'team';
          selectedDate = date;
          detailsRange = kind === 'month' ? 'month' : 'week';
          focusedPlan = '';
          group = groups.has(team) ? team : '';
          member = users.has(person) && (!group || users.get(person).groupId === group) ? person : '';
          status = keyword = '';
        }
        host.onclick = event => {
          const control = event.target.closest('[data-plan]');
          if (!control || !host.contains(control)) return;
          const { plan, id, kind, date, step } = control.dataset;
          if (plan === 'close') return closeDetails();
          if (plan === 'open-task') {
            if (control.closest('dialog')) closeDetails();
            return openTask(id);
          }
          const taskField = control.closest('.wp-plan-task');
          if (taskField) {
            if (taskField.form?.getAttribute('aria-busy') === 'true') return;
            if (plan === 'task-picker') toggleTaskPicker(taskField, control.getAttribute('aria-expanded') !== 'true');
            if (plan === 'select-task' || plan === 'clear-task') setRelatedTask(taskField, id || '', control.dataset.taskTitle || '');
            return;
          }
          if (plan === 'filter-range') return openDateFilter();
          if (plan === 'range-picker') {
            event.preventDefault();
            return showRangePicker(control);
          }
          if (plan === 'range-date') return pickRangeDate(control.closest('[popover]'), date);
          if (plan === 'range-month') {
            const popup = control.closest('[popover]');
            popup.dataset.month = nextMonth(popup.dataset.month, Number(step));
            drawRangePicker(popup, popup.dataset.month + '-01');
            return;
          }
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
              if (scope === 'team' || !canWrite) reviewLinks = [...control.closest('.wp-detail-section').querySelectorAll('[data-plan="details"]')];
              openDetails(record, record.kind);
            }
            return;
          }
          if (plan === 'add' && scope === 'mine' && canWrite) return openDetails(null, kind, selectedDate);
          if (plan === 'calendar-plan') {
            focusedPlan = control.dataset.planId;
            const item = items.find(entry => entry.id === focusedPlan);
            if (!item || !overlaps(item, selectedDate, selectedDate)) selectedDate = date;
            if (detailsRange === 'week' || detailsRange === 'month') detailsRange = kind;
            const selector = `[data-plan="details"][data-id="${CSS.escape(focusedPlan)}"]`;
            render(selector);
            host.querySelector(selector)?.closest('article')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            return;
          }
          let focus = '';
          if (plan === 'scope') {
            scope = control.dataset.scope;
            focus = `[data-scope="${scope}"]`;
          } else if (plan === 'detail-range') {
            detailsRange = control.dataset.range;
            focus = `[data-range="${detailsRange}"]`;
          } else if (plan === 'today') {
            selectedDate = today;
            focus = `[data-plan="day"][data-date="${selectedDate}"]`;
          } else if (plan === 'day') {
            selectedDate = date;
            if (detailsRange === 'range') detailsRange = 'day';
            focus = `[data-plan="day"][data-date="${date}"]`;
          } else if (plan === 'shift-month') {
            const month = nextMonth(period('month'), Number(step));
            selectedDate = `${month}-${String(Math.min(Number(selectedDate.slice(8)), Number(monthEnd(month).slice(8)))).padStart(2, '0')}`;
            focus = `[data-plan="shift-month"][data-step="${step}"]`;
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
          focusedPlan = '';
          notice = '';
          lastCompleted = null;
          render(focus);
        };
        host.onchange = event => {
          const { name, value, dataset, checked } = event.target;
          const form = event.target.form;
          if (form?.hasAttribute('data-plan-edit')) {
            if (name === 'status') {
              const field = form.querySelector('.wp-incomplete-fields');
              field.hidden = field.disabled = value !== 'incomplete';
            }
            return;
          }
          if (name === 'group') { group = value; member = ''; }
          else if (name === 'member') member = value;
          else if (name === 'status') status = value;
          else if ((dataset.complete || dataset.planStatus) && scope === 'mine' && canWrite) {
            const item = items.find(entry => entry.id === (dataset.complete || dataset.planStatus) && entry.owner === viewer);
            if (!item || saving.has(item.id) || item.completedByTask) return;
            const target = dataset.planStatus ? value : checked ? 'done' : item.prior || 'todo';
            if (!Object.hasOwn(statuses, target) || item.status === target) return;
            if (dataset.planStatus && target === 'incomplete') {
              event.target.value = item.status;
              return openIncomplete(item);
            }
            event.target.disabled = true;
            void changeStatus(item, target, `计划状态已更新为「${statuses[target]}」。`, {
              undo: target === 'done', field: dataset.planStatus ? 'plan-status' : 'complete'
            });
            return;
          } else return;
          focusedPlan = '';
          notice = '';
          render(`[name="${name}"]`);
        };
        function search(event) {
          const target = event.target;
          if (target.name === 'taskQuery' && !event.isComposing) return searchTaskPicker(target, 180);
          if (target.name !== 'keyword' || event.isComposing || keyword === target.value) return;
          keyword = target.value;
          focusedPlan = '';
          render('[name=keyword]', target.selectionStart);
        }
        host.oninput = search;
        host.oncompositionend = search;
        host.onkeydown = event => {
          if (event.target.name === 'taskQuery' && event.key === 'Enter' && !event.isComposing) {
            event.preventDefault();
            return searchTaskPicker(event.target);
          }
          const taskPicker = event.target.closest('.wp-task-picker');
          if (taskPicker && event.key === 'Escape') {
            event.preventDefault();
            const field = taskPicker.closest('.wp-plan-task');
            toggleTaskPicker(field, false);
            field.querySelector('[data-plan="task-picker"]').focus();
            return;
          }
          const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
          const popup = event.target.closest('[popover]:popover-open');
          if (popup && event.key === 'Escape') {
            event.preventDefault();
            popup.hidePopover();
            popup.closest('.wp-range-field').querySelector('.wp-range-trigger').focus({ preventScroll: true });
            return;
          }
          if (popup && event.target.dataset.plan === 'range-date' && move) {
            event.preventDefault();
            const date = shift(event.target.dataset.date, move);
            const { min, max } = popup.closest('.wp-range-field').dataset;
            if ((!min || date >= min) && (!max || date <= max)) {
              popup.dataset.month = monthOf(date);
              drawRangePicker(popup, date);
              previewRange(popup, date);
            }
            return;
          }
          if (event.target.dataset.plan === 'day' && move) {
            event.preventDefault();
            selectedDate = shift(event.target.dataset.date, move);
            if (detailsRange === 'range') detailsRange = 'day';
            focusedPlan = '';
            render(`[data-plan="day"][data-date="${selectedDate}"]`);
            return;
          }
          if (event.key !== 'Escape') return;
          if (host.querySelector('dialog').open) {
            event.preventDefault();
            closeDetails();
          }
        };
        host.onsubmit = async event => {
          const form = event.target;
          if (form.hasAttribute('data-plan-filter')) {
            event.preventDefault();
            const start = form.elements.startDate.value, end = form.elements.endDate.value;
            dateFilter = { start, end };
            detailsRange = 'range';
            selectedDate = start;
            focusedPlan = '';
            render('[data-plan="filter-range"]');
            return;
          }
          if (scope !== 'mine' || !canWrite || !form.hasAttribute('data-plan-edit')) return;
          event.preventDefault();
          if (form.getAttribute('aria-busy') === 'true') return;
          const values = new FormData(form);
          for (const name of ['title', 'incompleteReason']) {
            if (values.has(name) && !values.get(name).trim()) {
              form.elements[name].value = '';
              form.elements[name].reportValidity();
              return;
            }
          }
          const { id, kind, period: key, revision } = form.dataset;
          const start = values.get('startDate'), end = values.get('endDate');
          const message = form.querySelector('[role="alert"]');
          const controls = [...form.elements].filter(control => !control.disabled);
          form.setAttribute('aria-busy', 'true');
          message.hidden = true;
          controls.forEach(control => { control.disabled = true; });
          try {
            const fields = form.hasAttribute('data-status-only') ? { action: 'status', revision: Number(revision) } :
              { kind, period: key, revision: Number(revision), title: values.get('title').trim(), date: values.get('date') || '', note: values.get('note').trim() };
            if (values.has('taskId') && !form.elements.taskId.hasAttribute('data-preserve')) fields.taskId = values.get('taskId');
            if (kind === 'week') {
              if (start === end) {
                fields.schedule = 'day';
                fields.date = start;
              } else if (start === key && end === shift(key, 6)) fields.schedule = 'week';
              else Object.assign(fields, { schedule: 'range', startDate: start, endDate: end });
            }
            if (values.has('status')) fields.status = values.get('status');
            const postpone = fields.status === 'incomplete' && values.has('postpone');
            if (fields.status === 'incomplete') {
              fields.incompleteReason = values.get('incompleteReason').trim();
              if (postpone) Object.assign(fields, { postpone: true, anchorDate: selectedDate });
            }
            const item = await storePlan(id, fields);
            if (!host?.isConnected) return;
            if (startOf(item) && !overlaps(item, selectedDate, selectedDate)) selectedDate = startOf(item);
            if (postpone && item.status === 'incomplete' && detailsRange === 'range') detailsRange = 'day';
            focusedPlan = item.id;
            lastCompleted = null;
            announce(postpone && item.status === 'incomplete' ? `已顺延到下一周（${scheduleLabel(item)}）。` : '计划已保存。');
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

      function replaceItems(latest) {
        items = [...latest];
      }

      return { mount, replaceItems };
    }
  };
})();
