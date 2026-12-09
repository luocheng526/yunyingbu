(() => {
  'use strict';

  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const days = ['一', '二', '三', '四', '五', '六', '日'];
  const detailRanges = [['day', '当天'], ['week', '本周'], ['month', '本月']];
  const statuses = { todo: '未开始', doing: '进行中', blocked: '有阻塞', done: '已完成' };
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
  const button = (action, title, css = '', attributes = '') => `<button type="button" data-plan="${action}" class="${css}" ${attributes}>${title}</button>`;
  const tag = item => `<span class="wp-tag ${item.status}">${statuses[item.status]}</span>`;
  const completed = items => items.filter(item => item.status === 'done').length;

  window.XmWorkPlans = {
    entryVersion: 'work-plan-calendar',
    create(seed, savePlan) {
      const { today, viewer, people, canWrite } = seed;
      const users = new Map(people.map(person => [person.id, person]));
      const groups = new Map(people.map(person => [person.groupId, person.group]));
      const items = [...seed.items];
      const saving = new Set();

      let host;
      let scope = 'mine';
      let selectedDate = today;
      let detailsRange = 'day';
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
        const statusesMarkup = options([['', '全部状态'], ['open', '待完成'], ['blocked', '有阻塞'], ['done', '已完成']], status);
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
        for (const item of visible) {
          if (!item.date) continue;
          if (!byDate.has(item.date)) byDate.set(item.date, []);
          byDate.get(item.date).push(item);
        }

        const cells = Array.from({ length: size }, (_, index) => {
          const date = shift(start, index);
          const entries = byDate.get(date) || [];
          const selected = date === selectedDate;
          const firstWeek = entries.find(item => item.kind === 'week');
          const firstMonth = entries.find(item => item.kind === 'month');
          const plans = firstWeek && firstMonth ? [firstWeek, firstMonth] : entries.slice(0, 2);
          const preview = plans.map(item => {
            const kindLabel = item.kind === 'week' ? '周' : '月';
            const title = escape(item.title);
            const label = `${kindLabel}计划：${title} · ${statuses[item.status]}`;
            return button('calendar-plan', `<span class="wp-kind" aria-hidden="true">${kindLabel}</span><span class="wp-cell-title">${title}</span>${tag(item)}`, 'wp-cell-plan', `data-kind="${item.kind}" data-date="${date}" data-plan-id="${escape(item.id)}" data-active="${focusedPlan === item.id}" tabindex="${selected ? 0 : -1}" aria-label="${label}" title="${label}"`);
          }).join('');
          const remaining = entries.length - plans.length;
          const label = `${dateLabel(date)} 周${days[weekday(date)]}${date === today ? ' 今天' : ''} · 周计划 ${entries.filter(item => item.kind === 'week').length} 项 · 月计划 ${entries.filter(item => item.kind === 'month').length} 项`;
          const dateButton = button('day', `<strong>${Number(date.slice(8))}</strong>${date === today ? '<span class="wp-today-chip">今天</span>' : ''}`, 'wp-calendar-day', `data-date="${date}" aria-label="${label}" aria-pressed="${selected}" tabindex="${selected ? 0 : -1}" ${date === today ? 'aria-current="date"' : ''}`);
          return `<div class="wp-calendar-cell" data-selected="${selected}" data-in-week="${Boolean(selectedWeek && date >= selectedWeek && date <= weekEnd)}" data-other-month="${monthOf(date) !== month}" data-weekend="${weekday(date) > 4}">${dateButton}${preview}${remaining ? `<small class="wp-cell-more">另有 ${remaining} 项</small>` : ''}</div>`;
        }).join('');

        const legend = '<div class="wp-calendar-legend"><span data-kind="week"><span class="wp-kind" aria-hidden="true">周</span>周计划</span><span data-kind="month"><span class="wp-kind" aria-hidden="true">月</span>月计划</span></div>';
        const navigateMonths = `<div class="wp-controls wp-period-controls">${button('shift-month', '‹', '', 'data-step="-1" aria-label="上个月"')}${button('shift-month', '›', '', 'data-step="1" aria-label="下个月"')}</div>`;
        const weekdays = days.map(day => `<span class="wp-weekday">周${day}</span>`).join('');
        return `<section class="wp-panel wp-month-board" aria-label="计划日历"><header class="wp-head wp-period-head"><div class="wp-controls"><h2>计划日历</h2><span class="wp-period" aria-live="polite">${monthLabel(month)}</span></div><div class="wp-controls">${legend}${navigateMonths}</div></header><div class="wp-calendar-grid" role="group" aria-label="选择计划日期">${weekdays}${cells}</div></section>`;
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

      function detailsSection(visible) {
        const daily = detailsRange === 'day';
        const isWeek = detailsRange === 'week';
        const title = daily ? '当天计划' : isWeek ? '周计划详情' : '月计划详情';
        const isTeam = scope === 'team';
        const key = daily ? '' : period(detailsRange);
        const entries = visible.filter(item => daily ? item.date === selectedDate : item.kind === detailsRange && item.period === key);
        entries.sort((a, b) => Number(b.date === selectedDate) - Number(a.date === selectedDate) || (a.date || '9999').localeCompare(b.date || '9999'));

        function record(item, heading) {
          const person = users.get(item.owner);
          const owner = isTeam ? `<span class="wp-detail-owner">${ownerLink(person)}<span>${escape(person.group)}</span></span>` : '';
          const note = item.note ? `<p class="wp-detail-note">${escape(item.note)}</p>` : '';
          const kind = item.kind === 'week' ? '周计划' : '月计划';
          const meta = daily ? `<span data-kind="${item.kind}"><span class="wp-kind">${kind}</span></span>` : `<span>${short(item.date)}</span>`;
          return `<article class="wp-detail-record" data-highlighted="${focusedPlan === item.id}"><div class="wp-detail-record-head"><div class="wp-detail-record-title">${!isTeam && canWrite ? checkbox(item) : ''}<${heading}>${itemLink(item)}</${heading}></div>${tag(item)}</div><div class="wp-detail-meta">${meta}${owner}</div>${note}</article>`;
        }

        const records = isTeam && !daily ? [...groups].map(([id, name]) => {
          const plans = entries.filter(item => users.get(item.owner).groupId === id);
          if (!plans.length) return '';
          return `<div class="wp-detail-group"><h4>${escape(name)} <small>${completed(plans)}/${plans.length} 完成</small></h4>${plans.map(item => record(item, 'h5')).join('')}</div>`;
        }).join('') : entries.map(item => record(item, 'h4')).join('');
        const kinds = daily ? ['week', 'month'] : [detailsRange];
        const add = !isTeam && canWrite ? `<div class="wp-controls wp-detail-add">${kinds.map(kind => {
          const label = kind === 'week' ? '周计划' : '月计划';
          return button('add', daily ? `＋ ${label}` : '＋ 新增', 'wp-link', `data-kind="${kind}" aria-label="新增${label}"`);
        }).join('')}</div>` : '';
        const empty = daily ? '当天没有计划。' : isWeek ? '所选周没有周计划。' : '所选月没有月计划。';
        return `<section class="wp-detail-section" aria-label="${title}"><header class="wp-head wp-detail-section-head"><div class="wp-controls"><h3>${title}</h3><small>${entries.length ? `${completed(entries)}/${entries.length} 完成` : '0 项'}</small></div>${add}</header>${records ? `<div class="wp-detail-records">${records}</div>` : `<p class="wp-empty">${empty}</p>`}</section>`;
      }

      function detailsPanel(visible) {
        let title = `${dateLabel(selectedDate)} 周${days[weekday(selectedDate)]}`;
        if (detailsRange === 'week') {
          const start = period('week');
          title = `${short(start)} – ${short(shift(start, 6))}`;
        } else if (detailsRange === 'month') title = monthLabel(period('month'));
        const ranges = detailRanges.map(([range, label]) => button('detail-range', label, '', `data-range="${range}" aria-pressed="${detailsRange === range}"`)).join('');
        return `<aside class="wp-panel wp-detail-panel" aria-label="计划详情"><header class="wp-head wp-period-head"><div><h2>计划详情</h2><small aria-live="polite">${title}</small></div><div class="wp-controls wp-mode wp-detail-mode" role="group" aria-label="详情范围">${ranges}</div></header>${detailsSection(visible)}</aside>`;
      }

      function render(focus, cursor) {
        const isTeam = scope === 'team';
        const visible = visiblePlans();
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
            selectedDate = date;
            focusedPlan = control.dataset.planId;
            if (detailsRange !== 'day') detailsRange = kind;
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
          focusedPlan = '';
          notice = '';
          render(`[name="${name}"]`);
        };
        function search(event) {
          const target = event.target;
          if (target.name !== 'keyword' || event.isComposing || keyword === target.value) return;
          keyword = target.value;
          focusedPlan = '';
          render('[name=keyword]', target.selectionStart);
        }
        host.oninput = search;
        host.oncompositionend = search;
        host.onkeydown = event => {
          const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
          if (event.target.dataset.plan === 'day' && move) {
            event.preventDefault();
            selectedDate = shift(event.target.dataset.date, move);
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
            if (item.date) selectedDate = item.date;
            focusedPlan = item.id;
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
