import { model } from './work-performance-model.js';
import * as settlement from './work-performance-ledger.js';
import { remote } from './work-performance-state.js';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
  const currency = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' });
  const count = value => number.format(value);
  const money = cents => cents === null ? '待核算' : currency.format(cents / 100);
  const baseValue = cents => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
  const date = value => value ? value.slice(5).replace('-', '/') : '—';
  const monthLabel = value => `${value.slice(0, 4)}年${Number(value.slice(5))}月`;
  const profileNames = { shop: '店铺产出型', tasks: '任务协作型' };
  const ruleMeasures = {
    listing: '符合计数条件的上品数 ÷ 上品目标数。',
    sourcing: '已经核验的选品数 ÷ 选品目标数。',
    optimization: '符合计数条件的优化数 ÷ 优化目标数。',
    basic: '全部上品检查完毕后，按合格数 ÷ 应检查数计分。',
    evidence: '全部优化商品检查完毕后，按合格数 ÷ 应检查数计分。',
    completion: '到期独立任务中已验收通过的数量 ÷ 到期独立任务数。',
    timeliness: '到期独立任务中按时提交且最终验收通过的数量 ÷ 到期独立任务数。提交时间取验收通过的版本。',
  };
  const settingsStorage = 'xm-work-assistant-monthly-settings';
  const exemptionStorage = 'xm-work-assistant-manual-exemptions';
  const qualityStorage = 'xm-work-assistant-local-quality';
  const targetLabels = { listing: '上品', sourcing: '选品', optimization: '优化' };
  const qualityKinds = { basic: '商品基础合规', evidence: '成果凭证与变更' };
  const productAuditTypes = { listing: '上品', optimization: '优化' };
  const auditActions = { review: '检查', rework: '返工提交', recheck: '复验', close: '不合格结案', revoke: '撤销检查' };
  const localStamp = new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Taipei' });
  const loadPreviewData = () => remote.load();
  function style() {
    if (document.getElementById('work-performance-style')) return;
    const link = document.createElement('link');
    link.id = 'work-performance-style';
    link.rel = 'stylesheet';
    link.href = '/shared/modules/work-performance.css';
    document.head.append(link);
  }

  function auditPhase(review) {
    if (!review?.result) return 'pending';
    if (review.result === 'approved') return 'approved';
    return review.phase || 'rework';
  }

  const auditLabels = { pending: '待检查', approved: '合格', rework: '不合格 · 待返工', recheck: '待复验', closed: '不合格 · 已结案' };

  function avatar(person) {
    return `<span class="al-avatar ${escape(person.color)}" aria-hidden="true">${escape(person.name.slice(-1))}</span>`;
  }

  function personName(person) {
    return `<span class="al-person-name">${avatar(person)}<span><strong>${escape(person.name)}</strong><small>${escape(person.team)}</small></span></span>`;
  }

  function groupScores(metrics, groups) {
    return groups.map(group => {
      const items = metrics.filter(metric => metric.group === group.id);
      const applicable = items.filter(metric => metric.applies !== false);
      const scored = applicable.filter(metric => metric.earned !== null);
      const earned = scored.reduce((total, metric) => total + metric.earned, 0);
      const possible = applicable.reduce((total, metric) => total + metric.points, 0);
      const status = !possible ? '本月免考' : scored.length ? `${count(earned)} / ${count(possible)}` : '待核对';
      return `<section class="al-score-card ${group.color}"><header>${escape(group.title)}<span>${status}</span></header>
        <ul>${items.map(metric => {
          if (metric.applies === false) return `<li><span>${escape(metric.label)}<small data-score-formula>本月免考</small></span></li>`;
          const empty = metric.group === 'reports' ? '日报应交状态待核对' : '凭证或样本待补';
          const target = metric.group === 'output' && metric.target > 0 ? ` · 计分目标 ${count(metric.target)}` : '';
          const qualityProgress = metric.group === 'quality' && Number.isInteger(metric.checked) && metric.target > 0 ? `已检查 ${metric.checked} / ${metric.target} 件` : '';
          const formula = metric.earned === null ? `${qualityProgress || empty}${target} · 权重 ${count(metric.points)} 分`
            : `${count(metric.actual)} ÷ ${count(metric.target)} × ${count(metric.points)}${metric.actual > metric.target ? '（满分封顶）' : ''}`;
          const audit = metric.approved || metric.rejected ? `<small>合格 ${metric.approved} · 不合格 ${metric.rejected} · 待抽查 ${metric.pendingReview}</small>` : '';
          return `<li><span>${escape(metric.label)}<small data-score-formula>${formula}</small>${audit}</span><b>${metric.earned === null ? '—' : `${count(metric.earned)} 分`}</b></li>`;
        }).join('')}</ul></section>`;
    }).join('');
  }

  function rulesPanel(rules, taskRules, month, trialWindow) {
    const profiles = [[profileNames.shop, rules], [profileNames.tasks, taskRules]];
    const profileHeaders = profiles.map(([name]) => `<th scope="col">${name}</th>`).join('');
    const weights = profiles.map(([name, items]) => `<div><b>${name}</b><small>商品 ${items.listing.bucketPoints} 分 · 任务 ${items.completion.bucketPoints} 分 · 日报 ${items.reporting.bucketPoints} 分</small></div>`).join('');
    const productItems = [
      ['listing', '上品产出', 'listing'], ['basic', '上品全检', 'listing'],
      ['sourcing', '选品产出', 'sourcing'],
      ['optimization', '优化产出', 'optimization'], ['evidence', '优化全检', 'optimization'],
    ];
    const productRows = productItems.map(([key, label, target]) => `<tr><th scope="row">${label}<small>月${targetLabels[target]}目标大于 0</small></th><td>${escape(ruleMeasures[key])}</td>${profiles.map(([, items]) => `<td>${count(items[key].points)}</td>`).join('')}</tr>`).join('');
    const activeTargets = { listing: 1, sourcing: 1, optimization: 1 };
    const taskShares = profiles.map(([, items]) => model.plannedWeights(items, activeTargets));
    const taskOnly = model.plannedWeights(rules, {});
    const completionCap = taskOnly.get('completion');
    const timelinessCap = taskOnly.get('timeliness');
    const taskOnlyCap = count(completionCap + timelinessCap);
    const taskRows = ['completion', 'timeliness'].map(key => `<tr><th scope="row">${escape(rules[key].label)}</th><td>${escape(ruleMeasures[key])}</td>${taskShares.map(shares => `<td>${count(shares.get(key))} 分</td>`).join('')}</tr>`).join('');
    const progress = trialWindow
      ? `<p><b>本期计分截至 ${date(trialWindow.through)}</b>。阶段目标按月目标 × ${trialWindow.elapsedDays} ÷ ${trialWindow.totalDays} 向上取整。有 SKU 和凭证的待检查商品暂计试算产出，检查不合格后从试算产出中扣除。到期待归类任务暂纳入试算。</p>`
      : '';
    return `<div class="al-bases-form"><header><div><h2 id="al-rules-title">计分规则</h2><p>${monthLabel(month)} · 运营助理</p></div><button type="button" data-close-rules>关闭</button></header>
      <div class="al-rules-body"><div class="al-rules-weights">${weights}</div>
      <section><h3>商品分按当月目标分配</h3><p>上品、选品、优化可按实际工作任意组合。以「月度考核设置」保存的当月目标为准，目标大于 0 的项目参与分配，目标为 0 的项目免考。上品和优化的全检分也跟随各自的目标。</p>
      <p class="al-rules-formula"><strong>单项分值上限</strong> = 该分工的商品总分 × 该项基础权重 ÷ 所有适用商品计分项的基础权重之和</p>
      <p>目标数量用于计算产出达成率。<strong>三项月目标都为 0 时，商品分全部转入任务，两种分工的任务满分均为 ${taskOnlyCap} 分。</strong>每位助理当月分到的权重可在其所在行的「金额与得分」查看。</p>
      <div class="al-scroll"><table aria-label="商品基础权重和达成率"><thead><tr><th scope="col">计分项与适用条件</th><th scope="col">达成率</th>${profiles.map(([name]) => `<th scope="col">${name}<small>基础权重</small></th>`).join('')}</tr></thead><tbody>${productRows}</tbody></table></div></section>
      <section><h3>商品全检</h3><p>上品和优化分别按同店同 SKU 去重。每类已汇报商品必须全部检查并登记结果，才能按合格率算该类质量分。未检查完显示待核对，缺 SKU 先补日报明细。检查结果在工作汇报的商品截图下方登记。</p></section>
      <section><h3>任务分</h3><p>商品目标全为 0 时，任务验收占 ${count(completionCap)} 分，按时提交占 ${count(timelinessCap)} 分。有商品目标时，任务按下表计分。</p><div class="al-scroll"><table aria-label="任务计分分配"><thead><tr><th scope="col">计分项</th><th scope="col">达成率</th>${profileHeaders}</tr></thead><tbody>${taskRows}</tbody></table></div></section>
      <section><h3>日报分与绩效金额</h3><p>日报得分 = 已交天数 ÷ 应交天数 × 10 分。缺交减少日报分，迟交按已交，休息、请假和手动免交从应交天数中剔除。应交状态待核对时，日报分暂留空。</p><p>单项得分 = 达成率 × 分配后的权重，最高为该项满分。人效分按实得分占适用满分的比例折算为百分制，预计发放 = 绩效基数 × 人效分 ÷ 100。</p></section>
      <section><h3>试算与整月结算</h3>${progress}<p>试算时按已核算的实得分计算，待核对的适用项目仍计入满分。整月有适用项目待核对时，整月得分待核对。</p></section></div></div>`;
  }

  function reportCalendar(person, month, notice) {
    if (!person.reports.length) return '<p class="al-row-muted">暂无日报日历</p>';
    const labels = { missing: '缺交', submitted: '已交', exempt: '免交', pending: '待核对' };
    const indent = new Date(`${month}-01T00:00:00Z`).getUTCDay();
    const reports = new Map(person.reports.map(report => [Number(report.date.slice(8)), report]));
    const days = Array.from({ length: Math.max(...reports.keys()) }, (_, index) => {
      const report = reports.get(index + 1);
      if (!report) return '<span aria-hidden="true"></span>';
      const status = report.manualExemption ? '手动免交' : report.awaitingDeadline ? '未截止' : report.late ? '迟交' : labels[report.status];
      return `<div class="al-day ${report.status}${report.manualExemption ? ' manual' : ''}" title="${escape(`${report.date} ${status}${report.reason ? ` · ${report.reason}` : ''}`)}"><time datetime="${escape(report.date)}">${index + 1}</time><small>${status}</small></div>`;
    }).join('');
    const metric = (person.ledger?.bill?.metrics || person.metrics).find(item => item.key === 'reporting');
    const reportScore = person.profile && metric ? `<p class="al-row-muted" data-report-score>日报分 ${!metric.applies ? '免考' : metric.earned === null ? '待核对' : `${count(metric.earned)} / ${count(metric.points)} 分`}</p>` : '';
    const batches = new Map();
    for (const report of person.reports) {
      const entry = report.manualExemption;
      if (!entry) continue;
      if (!batches.has(entry.id)) batches.set(entry.id, { ...entry, dates: [] });
      batches.get(entry.id).dates.push(date(report.date));
    }
    const records = [...batches.values()].map(entry => `<li><span><b>${entry.scope === 'all' ? '批量登记' : '个人登记'}</b> · ${escape(entry.dates.join('、'))}<small>${escape(entry.reason)}</small></span>${person.canEdit ? `<button type="button" class="al-exemption-button" data-exempt-revoke="${escape(entry.id)}">${entry.scope === 'all' ? '撤销范围内批量免交' : '撤销本次免交'}</button>` : ''}</li>`).join('');
    const submitted = person.required.length - person.missing.length;
    return `<div class="al-calendar-section"><header><strong title="已交含迟交 / 已核对应交">已交 ${submitted} / ${person.required.length} 天</strong>${person.canEdit ? '<button type="button" class="al-exemption-button" data-exempt-open>手动添加免交</button>' : ''}</header>
      <p class="al-row-muted">免交 ${person.exemptDays} 天 · 缺交 ${person.missing.length} 天 · 待核对 ${person.pendingDays.length} 天</p>${reportScore}
      <div class="al-calendar">${['日','一','二','三','四','五','六'].map(weekday => `<span>${weekday}</span>`).join('')}${'<span aria-hidden="true"></span>'.repeat(indent)}${days}</div>
      <p class="al-exemption-notice" data-exempt-notice role="status">${escape(notice || '')}</p>${records ? `<section class="al-exemption-records"><h3>手动免交记录</h3><ul>${records}</ul></section>` : ''}</div>`;
  }

  const taskListTitles = { all: '本月全部任务', open: '未完成/已逾期任务', pending: '待验收任务' };

  function taskGroups(tasks, now) {
    const overdue = [];
    const unfinished = [];
    for (const task of tasks) {
      if (task.state !== 'unfinished') continue;
      const deadline = task.deadline || task.dueAt || '';
      const local = /^\d{4}-\d{2}-\d{2}$/.test(deadline) ? `${deadline}T23:59:59` : deadline;
      const due = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(local) ? local : `${local}+08:00`);
      (due <= now ? overdue : unfinished).push(task);
    }
    return { overdue, unfinished, pending: tasks.filter(task => task.state === 'pending') };
  }

  function taskRecords(person, now) {
    const tasks = person.assignedTasks;
    const { overdue, unfinished, pending } = taskGroups(tasks, now);
    const button = (view, label, value, length, description = `${length} 项`) => `<button type="button" data-open-task-list="${view}" aria-haspopup="dialog" aria-controls="al-task-list-dialog" aria-label="查看${escape(person.name)}的${taskListTitles[view]}（${description}）"${length ? '' : ' disabled'}><span class="al-task-stat-label${view === 'open' ? ' al-task-stat-combined' : ''}">${label}</span>${value}</button>`;
    const summary = `<div class="al-task-summary" role="group" aria-label="本月任务数量">
      ${button('all', '任务总数', `<strong data-task-total>${tasks.length}</strong>`, tasks.length)}
      ${button('open', '未完成/已逾期', `<strong data-task-open-count>${unfinished.length} / <span${overdue.length ? ' class="al-task-attention"' : ''}>${overdue.length}</span></strong>`, unfinished.length + overdue.length, `未完成 ${unfinished.length} 项，已逾期 ${overdue.length} 项`)}
      ${button('pending', '待验收', `<strong data-task-pending>${pending.length}</strong>`, pending.length)}
    </div>`;
    if (!overdue.length && !unfinished.length) return summary + (tasks.length ? '<p class="al-task-queue">暂无逾期或未完成任务</p>' : '');
    const rows = (items, state, label) => items.map(task => `<li><div class="al-record-heading"><strong>${escape(task.title)}</strong><span class="al-task-state ${state}">${label}</span></div><small>${task.publisher ? `${escape(task.publisher)} · ` : ''}截止 ${date(task.dueAt)}${task.category === 'unclassified' ? ' · 待归类' : ''}</small></li>`).join('');
    return `${summary}
      <ul class="al-inline-records al-task-list" aria-label="逾期和未完成任务">${rows(overdue, 'overdue', '已逾期')}${rows(unfinished, 'unfinished', model.taskStatuses.unfinished)}</ul>`;
  }

  function taskList(person, month, view) {
    const { overdue, unfinished, pending } = taskGroups(person.assignedTasks, Date.now());
    const tasks = view === 'all' ? person.assignedTasks : view === 'open' ? [...overdue, ...unfinished] : pending;
    const late = new Set(overdue);
    const title = taskListTitles[view];
    const rows = tasks.map(task => `<tr><th scope="row">${escape(task.title)}</th><td><span class="al-task-state ${late.has(task) ? 'overdue' : escape(task.state)}">${late.has(task) ? '已逾期' : model.taskStatuses[task.state] || '—'}</span></td><td>${escape(task.publisher || '—')}</td>
      <td>${escape(task.deadline ? task.deadline.slice(0, 16).replace('T', ' ') : task.dueAt || '—')}</td>
      <td>${task.reference ? `<button type="button" class="al-exemption-button" data-action="task" data-id="${escape(task.reference)}" aria-label="查看${escape(task.title)}的详情">查看详情</button>` : '—'}</td></tr>`).join('');
    return `<div class="al-bases-form"><header><div><h2 id="al-task-list-title">${title}</h2><p>${escape(person.name)} · ${monthLabel(month)} · ${tasks.length} 项</p></div><button type="button" class="al-exemption-button" data-close-task-list>关闭</button></header>
      <div class="al-task-list-scroll"><table aria-label="${escape(person.name)}的${title}"><thead><tr><th scope="col">任务</th><th scope="col">状态</th><th scope="col">发布人</th><th scope="col">截止时间</th><th scope="col">操作</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="al-empty">暂无任务</td></tr>'}</tbody></table></div></div>`;
  }

  function qualityPanel(person, notice) {
    const sorted = [...person.qualityReviews].sort((left, right) => right.date.localeCompare(left.date));
    const products = sorted.filter(review => Object.hasOwn(productAuditTypes, review.product?.metric));
    const other = sorted.filter(review => !Object.hasOwn(productAuditTypes, review.product?.metric));
    const checks = Object.entries(person.productChecks);
    const required = checks.reduce((total, [, check]) => total + check.target, 0);
    const completed = checks.reduce((total, [, check]) => total + check.checked, 0);
    const targets = person.ledger?.bill?.targets || person.targets;
    const summary = checks.map(([kind, check]) => {
      const type = kind === 'basic' ? 'listing' : 'optimization';
      const exempt = person.profile && !targets[type] ? '<small>本月免考</small>' : '';
      return `<li data-product-audit-type="${type}"><span><strong>${productAuditTypes[type]}</strong><small>已检查 ${check.checked} / ${check.target}</small></span><small>合格 ${check.actual} · 不合格 ${check.checked - check.actual}</small>${exempt}${check.unidentified ? `<small>缺 SKU 明细 ${check.unidentified} 件</small>` : ''}</li>`;
    }).join('');
    const record = review => {
      const afterCutoff = person.trial && review.date > person.trial.through;
      const source = review.product ? '工作汇报' : review.local ? '手动登记' : review.reviewer || '快照记录';
      const type = productAuditTypes[review.product?.metric] || qualityKinds[review.kind];
      const phase = review.product && review.result === 'returned' ? `<small>${auditLabels[auditPhase(review)]}</small>` : '';
      return `<li><div class="al-record-heading"><strong>${escape(review.reference)}</strong><b class="al-quality-${escape(review.result)}">${review.result === 'approved' ? '合格' : '不合格'}</b></div><small>${date(review.date)} · ${type} · ${escape(source)}${afterCutoff ? ' · 试算截止后' : ''}</small><small>${escape(review.reason)}</small>${phase}${person.canEdit && review.local && !review.product ? `<div class="al-record-actions"><button type="button" class="al-exemption-button" data-quality-edit="${escape(review.id)}">编辑</button><button type="button" class="al-exemption-button" data-quality-remove="${escape(review.id)}">撤销</button></div>` : ''}</li>`;
    };
    return `<div class="al-quality-panel">${person.canEdit ? '<button type="button" class="al-exemption-button" data-quality-open>登记其他检查</button>' : ''}<p data-quality-notice role="status">${escape(notice || '')}</p>
      <section class="al-quality-summary" aria-label="商品全检"><header><strong>商品全检</strong><span>已检查 ${completed} / ${required}</span></header><ul class="al-product-audit-types">${summary}</ul>
        ${products.length ? `<ul class="al-inline-records" aria-label="商品检查明细">${products.map(record).join('')}</ul>` : ''}</section>
      ${other.length ? `<section class="al-quality-other" aria-label="其他抽查记录"><strong>其他抽查</strong><ul class="al-inline-records">${other.map(record).join('')}</ul></section>` : ''}</div>`;
  }

  function scorePanel(person, groups) {
    const bill = person.ledger?.bill;
    const payment = person.ledger?.payment;
    const current = person.trial || person;
    const overall = bill ? bill.gross : current.gross;
    const score = bill?.points ?? person.points;
    const amount = bill?.amount ?? person.amount;
    const base = money(bill?.bonusCents ?? person.bonusCents);
    const baseControl = bill || !person.canEdit ? base : `<button type="button" class="al-month-basis" data-base-person="${escape(person.id)}" aria-label="设置${escape(person.name)}的绩效基数">${base}</button>`;
    const settlementStatus = payment ? `${bill.mode === 'rehearsal' ? '演练实发' : '实发'} ${money(payment.cents)}` : bill ? (bill.mode === 'rehearsal' ? '演练已锁账' : '已锁账') : '';
    const figures = `<dl class="al-row-figures"><div><dt>${bill ? '锁账应发' : '预计发放'}</dt><dd data-month-amount><strong>${money(amount)}</strong>${settlementStatus ? `<small>${settlementStatus}</small>` : ''}</dd></div><div><dt>人效分</dt><dd data-month-points>${score === null ? '—' : `${count(score)} 分`}</dd></div><div><dt>${bill ? '锁账基数' : '绩效基数'}</dt><dd>${baseControl}</dd></div></dl>`;
    const metrics = bill?.metrics || person.metrics;
    const quantity = key => {
      const actual = metrics.find(metric => metric.key === key)?.actual;
      return actual == null ? '—' : count(actual);
    };
    const output = `<p class="al-detail-output" data-output-detail>上品 ${quantity('listing')} · 优化 ${quantity('optimization')} · 独立任务已验收 ${quantity('completion')}</p>`;
    const targets = model.productKeys.map(key => `${targetLabels[key]} ${count((bill?.targets || person.targets)[key])}`).join(' · ');
    const targetLine = `<p class="al-detail-output" data-month-targets>月目标 ${targets}</p>`;
    const unchecked = person.trial?.metrics.filter(metric => metric.group === 'quality' && metric.applies).reduce((total, metric) => total + metric.pendingReview, 0);
    const sourcingPending = person.trial?.metrics.some(metric => metric.key === 'sourcing' && metric.applies && metric.pending);
    const gaps = bill?.issues || (person.trial
      ? [sourcingPending && '选品', unchecked && `商品待检查 ${unchecked} 件`, person.trial.pendingDays && `应交 ${person.trial.pendingDays} 天`, person.trial.pendingReview && `待验收 ${person.trial.pendingReview} 项`, person.trial.unclassified && `待归类 ${person.trial.unclassified} 项`].filter(Boolean)
      : person.blockers.map(item => item.reason));
    const review = gaps.length ? `<p class="al-detail-review"><b>待核对</b> ${escape(gaps.join(' · '))}</p>` : '';
    if (!bill && !person.profile) return figures + output + targetLine + review;
    const basis = bill ? bill.scoreBasis : person.scoreBasis;
    const raw = metrics.reduce((total, metric) => total + (metric.earned ?? 0), 0);
    const bucketSummary = metrics.some(metric => metric.basePoints !== undefined) ? [['商品', ['output', 'quality']], ['任务', ['tasks']], ['日报', ['reports']]].flatMap(([label, ids]) => {
      if (!metrics.some(metric => ids.includes(metric.group))) return [];
      const items = metrics.filter(metric => ids.includes(metric.group) && metric.applies);
      const cap = items.reduce((total, metric) => total + metric.points, 0);
      const earned = items.reduce((total, metric) => total + (metric.earned ?? 0), 0);
      return [cap ? `${label} ${items.every(metric => metric.earned === null) ? '待核对' : `${count(earned)} / ${count(cap)} 分`}` : `${label} 免考`];
    }).join(' · ') : '';
    const scoreConversion = basis === undefined ? '' : `<p class="al-detail-output" data-score-conversion>${!basis ? '本月暂无适用计分项' : score === null ? `适用权重 ${basis} 分 · 得分待核对` : `原始分 ${count(raw)} ÷ 适用权重 ${basis} × 100 = ${count(score)} 分`}</p>`;
    const grossFormula = score === null ? '' : `<small data-gross-formula>基数 × ${count(score)}%</small>`;
    const historicalDeduction = bill?.deduction ? `<div><dt>日报缺交扣减</dt><dd>−${money(bill.deduction)}</dd></div>` : '';
    return `${figures}${output}${targetLine}${bucketSummary ? `<p class="al-detail-output" data-score-buckets>${bucketSummary}</p>` : ''}${scoreConversion}${review}<dl class="al-money-strip"><div><dt>评分后</dt><dd>${money(overall)}${grossFormula}</dd></div>${historicalDeduction}</dl><div class="al-score-groups">${groupScores(metrics, groups)}</div>`;
  }

  const readLocalMap = key => remote.read(key);

  function readBaseInput(value, defaultCents) {
    const input = value.trim();
    if (!input) return defaultCents;
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(input)) return null;
    const [yuan, fraction = ''] = input.split('.');
    const cents = Number(yuan) * 100 + Number(fraction.padEnd(2, '0'));
    return Number.isSafeInteger(cents) ? cents : null;
  }

  function readTargetInput(value, fallback) {
    const input = value.trim();
    if (!input) return fallback;
    const target = Number(input);
    return /^\d+$/.test(input) && Number.isSafeInteger(target) ? target : null;
  }

  const validProfile = value => Object.hasOwn(profileNames, value) ? value : '';

  const columns = [
    ['person', '助理 / 团队'], ['score', '金额与得分'], ['quality', '质量检查'], ['reports', '日报日历'], ['tasks', '任务记录'],
  ];

  function monthlyView(people, month, groups, notices, sourceInfo, trialWindow) {
    const now = Date.now();
    const rows = people.map(person => {
      const bill = person.ledger?.bill;
      const profile = bill?.profile || person.profile;
      const notice = notices.get(person.id);
      return `<tr class="al-month-row" data-month-person="${escape(person.id)}"><th scope="row">${personName(person)}<span data-month-profile>${profileNames[profile] || '待设置分工'}</span>${profile ? `<small>${person.locked ? '本月已锁定' : '分工待确认'}</small>` : ''}</th>
        <td data-roster-cell="score">${scorePanel(person, groups)}</td>
        <td data-roster-cell="quality">${qualityPanel(person, notice?.quality)}</td>
        <td data-roster-cell="reports">${reportCalendar(person, month, notice?.exempt)}</td>
        <td data-roster-cell="tasks">${taskRecords(person, now)}</td></tr>`;
    }).join('');
    const scope = trialWindow ? `工作中心 ${date(sourceInfo.from)}–${date(sourceInfo.to)} 快照 · 计分截至 ${date(trialWindow.through)}` : '工作中心月度快照';
    const locked = people.filter(person => person.locked).length;
    const payable = people.map(person => person.ledger?.bill?.amount ?? person.amount).filter(amount => amount !== null);
    const total = payable.reduce((sum, amount) => sum + amount, 0);
    const summary = [
      ['名单内预计发放合计', money(payable.length ? total : null)], ['已试算', `${payable.length} 人`],
      ['已锁定分工', `${locked} / ${people.length} 人`], ['助理人数', `${people.length} 人`],
    ];
    return `<dl class="al-summary-cards" aria-label="月度绩效概览">${summary.map(([label, value], index) => `<div><dt>${label}</dt><dd${index === 0 ? ' data-month-total' : ''}>${value}</dd></div>`).join('')}</dl>
      <section class="al-month-table" aria-labelledby="al-roster-heading"><header><div><h3 id="al-roster-heading">助理人效清单</h3><p>${scope} · 选品与质量凭证缺失时暂留空分值，日报按提交率计分。</p></div></header>
      <div class="al-month-scroll" tabindex="0" role="region" aria-label="助理人效名单"><table class="al-roster" aria-label="助理月度人效"><colgroup>${columns.map(([key]) => `<col class="al-col-${key}">`).join('')}</colgroup><thead><tr>${columns.map(([, label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${columns.length}" class="al-empty">没有匹配的人员</td></tr>`}</tbody></table></div></section>`;
  }

  export function mount(host, canSettle = true) {
    style();
    host.classList.add('al');
    host.innerHTML = '<p class="al-empty" role="status">正在加载助理绩效…</p>';
    const demo = false;
    loadPreviewData(demo).then(({ months: initialMonths, rules: baseRules, groups: baseGroups, viewer }) => {
      if (!host.isConnected) return;
      let months = initialMonths;
      let selectedMonth = months[0].month;
      let selectedId = '';
      let query = '';
      let people = [];
      let roster = [];
      let sourceInfo;
      let trialWindow;
      let plans;
      let snapshotBases;
      let snapshotTargets;
      const notices = new Map();
      let savedSettings = demo ? {} : readLocalMap(settingsStorage);
      let savedExemptions = demo ? {} : readLocalMap(exemptionStorage);
      let savedQuality = demo ? {} : readLocalMap(qualityStorage);
      const getSettings = settings => settings[selectedMonth] || { profiles: {}, bases: {}, targets: {}, locked: {} };
      const rules = model.rulesForProfile(baseRules, 'shop');
      const taskRules = model.rulesForProfile(baseRules, 'tasks');
      const ruleSet = profile => profile === 'tasks' ? taskRules : rules;
      const groups = [...baseGroups, { id: 'reports', title: '日报提交', color: 'teal' }];
      host.innerHTML = `<header class="al-header"><div><h2>助理人效</h2><p>${escape(viewer.name)} · 工作中心数据</p></div></header>
        <div class="al-toolbar"><label><span id="al-month-label">考核月份</span><select name="layout-month" aria-labelledby="al-month-label"></select></label><label><span id="al-team-label">团队</span><select name="layout-team" aria-labelledby="al-team-label"></select></label><label>查找<input type="search" name="layout-query" placeholder="姓名或团队" autocomplete="off"></label><div class="al-toolbar-actions"><button type="button" class="al-rules-button" data-refresh>刷新数据</button><button type="button" class="al-rules-button" data-open-rules>计分规则</button><button type="button" class="al-rules-button" data-bases-open>月度考核设置</button><button type="button" class="al-settings-button" data-open-settlement>月末结算</button></div></div><p class="al-refresh-status" role="status" data-refresh-status></p>
        <div class="al-stage" data-al-content></div><dialog class="al-bases-dialog al-month-settings" aria-labelledby="al-bases-title"></dialog><dialog class="al-bases-dialog al-exemption-dialog" aria-labelledby="al-exemption-title"></dialog><dialog class="al-bases-dialog al-rules-dialog" aria-labelledby="al-rules-title"></dialog><dialog class="al-bases-dialog al-quality-dialog" aria-labelledby="al-quality-title"></dialog><dialog class="al-bases-dialog al-ledger-dialog" aria-labelledby="al-ledger-title"></dialog><dialog class="al-bases-dialog" id="al-task-list-dialog" aria-labelledby="al-task-list-title"></dialog>`;
      const stage = host.querySelector('[data-al-content]');
      const monthField = host.querySelector('[name="layout-month"]');
      const team = host.querySelector('[name="layout-team"]');
      const dialog = host.querySelector('[aria-labelledby="al-bases-title"]');
      const exemptionDialog = host.querySelector('.al-exemption-dialog');
      const rulesDialog = host.querySelector('.al-rules-dialog');
      const qualityDialog = host.querySelector('.al-quality-dialog');
      const ledgerDialog = host.querySelector('.al-ledger-dialog');
      const taskDialog = host.querySelector('#al-task-list-dialog');
      const editable = id => roster.some(person => person.id === id && person.canEdit);

      function renderMonths() {
        monthField.innerHTML = months.map(period => `<option value="${escape(period.month)}">${monthLabel(period.month)}</option>`).join('');
        monthField.value = selectedMonth;
      }

      function loadMonth() {
        const period = months.find(item => item.month === selectedMonth);
        sourceInfo = period.sourceInfo;
        trialWindow = model.monthTrialWindow(sourceInfo);
        const settings = getSettings(savedSettings);
        roster = period.people.filter(model.isAssistant);
        host.querySelector('[data-bases-open]').hidden = !roster.some(person => person.canEdit);
        const monthExemptions = savedExemptions[selectedMonth] || {};
        const monthQuality = savedQuality[selectedMonth] || {};
        const monthLedger = settlement.summarize(selectedMonth, demo);
        snapshotBases = new Map(roster.map(person => [person.id, person.bonusCents]));
        snapshotTargets = new Map();
        plans = new Map(roster.map(person => {
          const reports = model.applyManualExemptions(person.reports, monthExemptions[person.id]);
          const qualityReviews = [...person.qualityReviews, ...(monthQuality[person.id] || []).filter(review => review.result)];
          const input = { ...person, reports, qualityReviews };
          snapshotTargets.set(person.id, model.applyPlan(input, null, rules, true, trialWindow).targets);
          return [person.id, model.applyPlan(input, { bonusCents: settings.bases[person.id], targets: settings.targets?.[person.id] }, rules, true, trialWindow)];
        }));
        people = [...plans.values()].map(person => {
          const locked = validProfile(settings.locked[person.id]);
          const profile = locked || validProfile(settings.profiles[person.id]);
          const result = model.assess(person, ruleSet(profile), trialWindow);
          if (!sourceInfo?.sourcingAvailable && person.targets.sourcing > 0 && !result.trial) result.blockers.push({ count: 1, reason: '选品目标已设置，独立选品记录待接入' });
          return { ...result, profile, locked: Boolean(locked), amount: profile ? result.amount : null, points: profile ? result.points : null, ledger: monthLedger[person.id] };
        });
        const selectedTeam = team.value;
        const teams = [...new Set(people.map(person => person.team))];
        team.innerHTML = '<option value="">全部团队</option>' + teams.map(item => `<option>${escape(item)}</option>`).join('');
        team.value = teams.includes(selectedTeam) ? selectedTeam : '';
      }

      function openSettings(personId) {
        const editablePeople = people.filter(person => person.canEdit);
        if (!editablePeople.length || (personId && !editable(personId))) return;
        const teams = [...new Set(editablePeople.map(person => person.team).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
        const allLocked = editablePeople.every(person => person.locked);
        const rows = editablePeople.map(person => {
          const defaultCents = snapshotBases.get(person.id);
          const profile = person.locked ? `<span>${profileNames[person.profile]}</span><small>本月已锁定</small>`
            : `<select data-setup-profile="${escape(person.id)}" aria-label="${escape(person.name)}的岗位分工"><option value="">请选择分工</option>${Object.entries(profileNames).map(([key, label]) => `<option value="${key}"${key === person.profile ? ' selected' : ''}>${label}</option>`).join('')}</select>`;
          const targetInputs = model.productKeys.map(key => `<td><input data-target-key="${key}" aria-label="${escape(person.name)}的月${targetLabels[key]}目标" inputmode="numeric" autocomplete="off" value="${person.targets[key]}" placeholder="${snapshotTargets.get(person.id)[key]}"></td>`).join('');
          return `<tr data-base-row data-base-team="${escape(person.team)}"><td class="al-bases-check"><input type="checkbox" data-base-select aria-label="选择${escape(person.name)}"></td><th scope="row">${personName(person)}</th><td>${profile}</td><td><input name="monthly-base" data-base-id="${escape(person.id)}" aria-label="${escape(person.name)}的绩效基数（元）" inputmode="decimal" autocomplete="off" value="${baseValue(person.bonusCents)}" placeholder="${baseValue(defaultCents)}"></td>${targetInputs}<td data-base-estimate>${person.profile ? money(person.amount) : '待设置分工'}</td></tr>`;
        }).join('');
        dialog.innerHTML = `<form class="al-bases-form"><header><div><h2 id="al-bases-title">月度考核设置</h2><p>${monthLabel(selectedMonth)} · ${editablePeople.length} 位可编辑助理</p></div><button type="button" data-bases-close>关闭</button></header>
          <div class="al-bases-tools"><div class="al-bases-filters"><label>团队 <select name="base-team"><option value="">全部团队</option>${teams.map(name => `<option value="${escape(name)}">${escape(name)}</option>`).join('')}</select></label><label>查找助理 <input type="search" name="base-query" placeholder="姓名或团队" autocomplete="off" autofocus></label></div><div class="al-bases-filters"><span data-base-selection aria-live="polite"></span><button type="button" class="al-rules-button" data-base-bulk-toggle aria-controls="al-bases-bulk" aria-expanded="false">批量设置</button></div></div>
          <section id="al-bases-bulk" class="al-bases-bulk" hidden aria-label="批量设置">
            <div class="al-bases-bulk-fields"><label>本月分工<select data-bulk-profile ${allLocked ? 'disabled' : ''}><option value="">保持原分工</option>${Object.entries(profileNames).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select></label>
            <label>绩效基数（元）<input data-bulk-base inputmode="decimal" autocomplete="off" placeholder="保留原值"></label>
            ${model.productKeys.map(key => `<label>月${targetLabels[key]}目标<input data-bulk-target="${key}" inputmode="numeric" autocomplete="off" placeholder="保留原值"></label>`).join('')}
            <button type="button" class="al-settings-button" data-base-bulk-apply>应用到已选</button></div>
            <p data-base-bulk-message role="status">勾选人员并填写要修改的项目。应用后在下方核对，再保存设置。</p>
          </section>
          <div class="al-bases-scroll" tabindex="0" role="region" aria-label="助理月度设置，可滚动查看全部人员"><table aria-label="各助理月度分工、绩效基数和目标"><thead><tr><th scope="col" class="al-bases-check"><input type="checkbox" data-base-select-all aria-label="全选当前筛选结果"></th><th scope="col">助理</th><th scope="col">本月分工</th><th scope="col">绩效基数（元）</th>${model.productKeys.map(key => `<th scope="col">月${targetLabels[key]}目标</th>`).join('')}<th scope="col">预计发放</th></tr></thead><tbody>${rows}<tr data-bases-empty hidden><td colspan="8" class="al-empty">没有匹配的人员</td></tr></tbody></table></div>
          <div class="al-bases-note"><p>${allLocked ? '本月分工已锁定，仍可调整基数和目标。' : '选好全员分工后可锁定本月分工。'}单人设置留空恢复默认值，目标填 0 表示该项免考。上品和优化的质量分随目标一起免考。${trialWindow ? `阶段目标按本月进度 ${trialWindow.elapsedDays} / ${trialWindow.totalDays} 折算。` : ''}</p><p>按分工确定商品总分，再按基础权重分给适用的商品项目。预计发放随目标调整。</p><p data-bases-error role="alert"></p></div>
          <footer><button type="button" data-bases-close>取消</button><button type="submit" class="al-settings-button">保存设置</button>${allLocked || !people.length ? '' : '<button type="submit" class="al-settings-button" data-lock-profiles>锁定本月分工</button>'}</footer></form>`;
        if (!personId && teams.includes(team.value)) dialog.querySelector('[name="base-team"]').value = team.value;
        filterSettings();
        dialog.showModal();
        const field = personId ? dialog.querySelector(`[data-base-id="${CSS.escape(personId)}"]`) : null;
        field?.focus();
        field?.select();
        dialog.dataset.baseOpener = personId || '';
      }

      function visibleSettingSelections() {
        return [...dialog.querySelectorAll('[data-base-row]:not([hidden]) [data-base-select]')];
      }

      function updateSettingSelection() {
        const choices = visibleSettingSelections();
        const selected = choices.filter(choice => choice.checked).length;
        const selectAll = dialog.querySelector('[data-base-select-all]');
        selectAll.checked = choices.length > 0 && selected === choices.length;
        selectAll.indeterminate = selected > 0 && selected < choices.length;
        selectAll.disabled = choices.length === 0;
        dialog.querySelector('[data-base-bulk-apply]').disabled = selected === 0;
        dialog.querySelector('[data-base-selection]').textContent = `显示 ${choices.length} 人 · 已选 ${selected} 人`;
      }

      function filterSettings() {
        const search = dialog.querySelector('[name="base-query"]').value.trim().toLowerCase();
        const selectedTeam = dialog.querySelector('[name="base-team"]').value;
        for (const row of dialog.querySelectorAll('[data-base-row]')) {
          row.hidden = Boolean((selectedTeam && row.dataset.baseTeam !== selectedTeam) || !row.querySelector('th').textContent.toLowerCase().includes(search));
          if (row.hidden) row.querySelector('[data-base-select]').checked = false;
        }
        dialog.querySelector('[data-bases-empty]').hidden = visibleSettingSelections().length > 0;
        updateSettingSelection();
      }

      function applyBulkSettings() {
        const rows = visibleSettingSelections().filter(choice => choice.checked).map(choice => choice.closest('tr'));
        const profile = dialog.querySelector('[data-bulk-profile]').value;
        const baseField = dialog.querySelector('[data-bulk-base]');
        const targetFields = [...dialog.querySelectorAll('[data-bulk-target]')].filter(field => field.value.trim());
        const message = dialog.querySelector('[data-base-bulk-message]');
        const hasBase = Boolean(baseField.value.trim());
        if (!rows.length) return;
        if (!profile && !hasBase && !targetFields.length) {
          message.textContent = '请填写至少一项要修改的设置。';
          return;
        }
        const invalid = hasBase && readBaseInput(baseField.value, null) === null ? baseField
          : targetFields.find(field => readTargetInput(field.value, null) === null);
        if (invalid) {
          message.textContent = invalid === baseField ? '绩效基数须为非负金额，最多两位小数。' : '月目标请填写 0 或正整数。';
          invalid.setAttribute('aria-invalid', 'true');
          invalid.focus();
          return;
        }
        let skippedProfiles = 0;
        let applied = 0;
        for (const row of rows) {
          const profileField = row.querySelector('[data-setup-profile]');
          if (profile && profileField) profileField.value = profile;
          if (profile && !profileField) skippedProfiles++;
          if (hasBase) row.querySelector('[data-base-id]').value = baseField.value.trim();
          for (const field of targetFields) {
            row.querySelector(`[data-target-key="${field.dataset.bulkTarget}"]`).value = field.value.trim();
          }
          if (hasBase || targetFields.length || (profile && profileField)) {
            updateDraft(row);
            applied++;
          }
        }
        dialog.querySelector('[data-bases-error]').textContent = '';
        message.textContent = `已应用到 ${applied} 人的草稿。${skippedProfiles ? ` ${skippedProfiles} 人的分工已锁定。` : ''}${applied ? '核对预计发放后，点击保存设置。' : ''}`;
      }

      function updateDraft(row) {
        const field = row.querySelector('[data-base-id]');
        const id = field.dataset.baseId;
        const cents = readBaseInput(field.value, snapshotBases.get(id));
        const profile = row.querySelector('[data-setup-profile]')?.value ?? getSettings(savedSettings).locked[id];
        field.setAttribute('aria-invalid', String(cents === null));
        const fields = [...row.querySelectorAll('[data-target-key]')];
        const targets = Object.fromEntries(fields.map(input => {
          const key = input.dataset.targetKey;
          const target = readTargetInput(input.value, snapshotTargets.get(id)[key]);
          input.setAttribute('aria-invalid', String(target === null));
          return [key, target];
        }));
        const estimate = row.querySelector('[data-base-estimate]');
        if (cents === null || Object.values(targets).includes(null)) { estimate.textContent = '—'; return; }
        if (!validProfile(profile)) { estimate.textContent = '待设置分工'; return; }
        const planned = { ...plans.get(id), bonusCents: cents, targets };
        const applicableRules = ruleSet(profile);
        const { amount } = model.assess(planned, applicableRules, trialWindow);
        estimate.textContent = money(amount);
      }

      function openQuality(personId, id) {
        const person = people.find(item => item.id === personId);
        if (!person?.canEdit) return;
        const existing = id ? person.qualityReviews.find(review => review.local && review.id === id) : null;
        const lastDay = new Date(`${selectedMonth}-01T00:00:00Z`);
        lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
        const end = lastDay.toISOString().slice(0, 10);
        const defaultDate = trialWindow?.through || sourceInfo?.to || `${selectedMonth}-01`;
        qualityDialog.dataset.personId = personId;
        qualityDialog.dataset.reviewId = existing?.id || '';
        qualityDialog.innerHTML = `<form class="al-bases-form"><header><div><h2 id="al-quality-title">${existing ? '编辑抽查' : '登记其他检查'}</h2><p>${escape(person.name)} · ${monthLabel(selectedMonth)}</p></div><button type="button" data-close-quality>关闭</button></header>
          <div class="al-exemption-fields"><label>抽查类型<select name="quality-kind">${Object.entries(qualityKinds).map(([key, label]) => `<option value="${key}"${existing?.kind === key ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
          <p class="al-quality-guide">这里用于补录其他质量事项。商品检查结果在工作汇报的商品截图下方登记。</p>
          <label>样本日期<input name="quality-date" type="date" min="${selectedMonth}-01" max="${end}" value="${escape(existing?.date || defaultDate)}" required></label>
          <label>抽查对象<input name="quality-ref" required maxlength="250" value="${escape(existing?.reference || '')}" placeholder="店铺及 SKU、商品链接或任务编号"></label>
          <label>抽查结果<select name="quality-result" required><option value="">请选择</option><option value="approved"${existing?.result === 'approved' ? ' selected' : ''}>合格</option><option value="returned"${existing?.result === 'returned' ? ' selected' : ''}>不合格</option></select></label>
          <label>抽查依据<input name="quality-reason" required maxlength="250" value="${escape(existing?.reason || '')}" placeholder="填写核对内容或不合格原因"></label>
          <p data-quality-error role="alert"></p></div><footer><button type="button" data-close-quality>取消</button><button type="submit" class="al-settings-button">保存抽查结果</button></footer></form>`;
        qualityDialog.showModal();
      }

      function rowControl(personId, selector) {
        return stage.querySelector(`[data-month-person="${CSS.escape(personId)}"] ${selector}`);
      }

      function setNotice(personId, kind, message) {
        notices.set(personId, { ...notices.get(personId), [kind]: message });
        const status = rowControl(personId, kind === 'quality' ? '[data-quality-notice]' : '[data-exempt-notice]');
        if (status) status.textContent = message;
      }

      async function saveQuality(personId, stored, records, closeDialog = false) {
        const month = selectedMonth;
        if (!editable(personId)) return false;
        const next = { [month]: { ...stored[month], [personId]: records } };
        try { await remote.write(qualityStorage, next); } catch { return false; }
        savedQuality = readLocalMap(qualityStorage);
        if (closeDialog && qualityDialog.open && qualityDialog.dataset.personId === personId) qualityDialog.close();
        loadMonth();
        paint();
        if (month === selectedMonth) {
          setNotice(personId, 'quality', '');
          rowControl(personId, '[data-quality-open]')?.focus({ preventScroll: true });
        }
        return true;
      }

      function openExemption(personId) {
        const person = roster.find(item => item.id === personId);
        const dates = person?.reports.map(report => report.date).sort();
        if (!person?.canEdit || !dates?.length) return;
        const affected = roster.filter(candidate => candidate.canEdit).length;
        const dateRange = `type="date" min="${escape(dates[0])}" max="${escape(dates.at(-1))}" value="${escape(dates[0])}" required`;
        exemptionDialog.dataset.personId = personId;
        exemptionDialog.innerHTML = `<form class="al-bases-form"><header><div><h2 id="al-exemption-title">手动添加免交</h2><p>${monthLabel(selectedMonth)} · ${escape(person.name)}</p></div><button type="button" data-close-exemption>关闭</button></header>
          <div class="al-exemption-fields"><label>适用人员<select name="exemption-scope"><option value="person">仅 ${escape(person.name)}</option><option value="all">本月管理范围内助理（${affected} 人）</option></select></label>
          <div class="al-exemption-dates"><label>开始日期<input name="exemption-start" ${dateRange}></label><label>结束日期<input name="exemption-end" ${dateRange}></label></div>
          <label>免交原因<input name="exemption-reason" required maxlength="120" placeholder="例如：月初尚未启用工作中心" autocomplete="off"></label>
          <p data-exemption-error role="alert"></p></div><footer><button type="button" data-close-exemption>取消</button><button type="submit" class="al-settings-button">保存免交</button></footer></form>`;
        exemptionDialog.showModal();
      }

      async function saveExemptions(personId, entries, message, closeDialog = false) {
        const month = selectedMonth;
        try { await remote.write(exemptionStorage, { [month]: entries }); } catch { return false; }
        savedExemptions = readLocalMap(exemptionStorage);
        if (closeDialog && exemptionDialog.open && exemptionDialog.dataset.personId === personId) exemptionDialog.close();
        loadMonth();
        paint();
        if (month === selectedMonth) {
          setNotice(personId, 'exempt', message);
          rowControl(personId, '[data-exempt-open]')?.focus({ preventScroll: true });
        }
        return true;
      }

      async function revokeExemption(personId, id) {
        const month = selectedMonth;
        const person = people.find(item => item.id === personId);
        if (!person?.canEdit || !person.reports.some(report => report.manualExemption?.id === id)) return;
        const stored = demo ? savedExemptions : readLocalMap(exemptionStorage);
        const entries = { ...stored[month] };
        let removed = 0;
        for (const [targetId, dates] of Object.entries(entries)) {
          if (!editable(targetId)) continue;
          const remaining = Object.entries(dates).filter(([, entry]) => entry.id !== id);
          removed += Object.keys(dates).length - remaining.length;
          if (remaining.length) entries[targetId] = Object.fromEntries(remaining);
          else delete entries[targetId];
        }
        if (removed && !await saveExemptions(personId, entries, `已撤销 ${removed} 人天免交，并重新计算金额。`) && month === selectedMonth) {
          setNotice(personId, 'exempt', '保存失败，请刷新后重试。');
        }
      }

      function paint() {
        const scrollLeft = stage.querySelector('.al-month-scroll')?.scrollLeft || 0;
        const visible = people.filter(person => (!team.value || team.value === person.team) && (!query || `${person.name} ${person.team}`.includes(query)));
        if (!visible.some(person => person.id === selectedId)) selectedId = visible[0]?.id || '';
        stage.innerHTML = monthlyView(visible, selectedMonth, groups, notices, sourceInfo, trialWindow);
        stage.querySelector('.al-month-scroll').scrollLeft = scrollLeft;
      }

      async function refreshData(taskReviewed = false) {
        const button = host.querySelector('[data-refresh]');
        const status = host.querySelector('[data-refresh-status]');
        button.disabled = true;
        status.textContent = '正在刷新数据…';
        try {
          const data = await remote.load();
          if (!host.isConnected) return;
          months = data.months;
          if (!months.some(period => period.month === selectedMonth)) {
            selectedMonth = months[0].month;
            selectedId = '';
            notices.clear();
          }
          savedSettings = readLocalMap(settingsStorage);
          savedExemptions = readLocalMap(exemptionStorage);
          savedQuality = readLocalMap(qualityStorage);
          renderMonths();
          loadMonth();
          paint();
          if (taskDialog.open) {
            const person = people.find(item => item.id === taskDialog.dataset.personId);
            if (person) {
              taskDialog.innerHTML = taskList(person, selectedMonth, taskDialog.dataset.taskView);
              taskDialog.querySelector('[data-close-task-list]').focus({ preventScroll: true });
            } else taskDialog.close();
          }
          status.textContent = '数据已刷新。';
        } catch {
          status.textContent = taskReviewed ? '验收操作已保存，任务数量刷新失败。请点击刷新数据。' : '刷新失败，请重试。';
        } finally {
          button.disabled = false;
        }
      }

      host.addEventListener('work-task-reviewed', () => void refreshData(true));
      taskDialog.addEventListener('close', () => {
        const { personId, taskView } = taskDialog.dataset;
        const opener = rowControl(personId, `[data-open-task-list="${taskView}"]:enabled`) ||
          rowControl(personId, '[data-open-task-list="all"]:enabled');
        opener?.focus({ preventScroll: true });
      });

      host.addEventListener('input', event => {
        if (event.target.name === 'base-query') filterSettings();
        if (event.target.matches('[data-bulk-base], [data-bulk-target]')) event.target.removeAttribute('aria-invalid');
        if (event.target.dataset.baseId || event.target.dataset.targetKey) {
          dialog.querySelector('[data-bases-error]').textContent = '';
          updateDraft(event.target.closest('tr'));
        }
        if (event.target.name !== 'layout-query') return;
        query = event.target.value.trim();
        paint();
      });
      qualityDialog.addEventListener('submit', async event => {
        event.preventDefault();
        const { personId } = qualityDialog.dataset;
        if (!editable(personId)) return;
        const inputs = new FormData(event.target);
        const kind = inputs.get('quality-kind');
        const sampleDate = inputs.get('quality-date');
        const reference = String(inputs.get('quality-ref') || '').trim();
        const result = inputs.get('quality-result');
        const reason = String(inputs.get('quality-reason') || '').trim();
        const error = qualityDialog.querySelector('[data-quality-error]');
        if (!Object.hasOwn(qualityKinds, kind) || !sampleDate?.startsWith(`${selectedMonth}-`) || !reference || !reason || !['approved', 'returned'].includes(result)) {
          error.textContent = '请填写样本日期、抽查对象、抽查结果和依据。';
          return;
        }
        const stored = demo ? savedQuality : readLocalMap(qualityStorage);
        const records = stored[selectedMonth]?.[personId] || [];
        const id = qualityDialog.dataset.reviewId || crypto.randomUUID();
        const remaining = records.filter(record => record.id !== id);
        const original = roster.find(person => person.id === personId).qualityReviews;
        if ([...original, ...remaining].some(record => record.kind === kind && record.reference === reference)) {
          error.textContent = '该凭证已有这类抽查，请编辑原记录。';
          return;
        }
        if (!await saveQuality(personId, stored, [...remaining, { id, kind, date: sampleDate, reference, result, reason, local: true }], true)) error.textContent = '保存失败，请刷新后重试。';
      });
      host.addEventListener('change', event => {
        if (event.target.name === 'layout-month') { selectedMonth = event.target.value; selectedId = ''; notices.clear(); loadMonth(); }
        if (event.target.name === 'layout-month' || event.target.name === 'layout-team') paint();
        if (event.target.name === 'base-team') filterSettings();
        if (event.target.hasAttribute('data-base-select-all')) {
          visibleSettingSelections().forEach(choice => { choice.checked = event.target.checked; });
          updateSettingSelection();
        }
        if (event.target.hasAttribute('data-base-select')) updateSettingSelection();
        if (event.target.dataset.setupProfile) {
          dialog.querySelector('[data-bases-error]').textContent = '';
          updateDraft(event.target.closest('tr'));
        }
        if (event.target.name === 'exemption-start') {
          const end = exemptionDialog.querySelector('[name="exemption-end"]');
          end.min = event.target.value || event.target.min;
          if (end.value < end.min) end.value = end.min;
        }
      });
      exemptionDialog.addEventListener('submit', async event => {
        event.preventDefault();
        const { personId } = exemptionDialog.dataset;
        if (!editable(personId)) return;
        const inputs = new FormData(event.target);
        const start = inputs.get('exemption-start');
        const end = inputs.get('exemption-end');
        const reason = String(inputs.get('exemption-reason') || '').trim();
        const error = exemptionDialog.querySelector('[data-exemption-error]');
        const person = roster.find(item => item.id === personId);
        const dates = new Set(person?.reports.map(report => report.date));
        if (!dates.has(start) || !dates.has(end) || start > end || !reason || reason.length > 120) {
          error.textContent = '请选择日历中的起止日期，并填写免交原因。';
          return;
        }
        const scope = inputs.get('exemption-scope') === 'all' ? 'all' : 'person';
        const recipients = scope === 'all' ? roster.filter(candidate => candidate.canEdit) : [person];
        const stored = demo ? savedExemptions : readLocalMap(exemptionStorage);
        const entries = { ...stored[selectedMonth] };
        const entry = { id: crypto.randomUUID(), reason, scope };
        let affected = 0;
        let added = 0;
        for (const candidate of recipients) {
          const previous = entries[candidate.id] || {};
          const eligible = candidate.reports.filter(report => report.date >= start && report.date <= end && report.status !== 'exempt' && !previous[report.date]);
          if (!eligible.length) continue;
          entries[candidate.id] = { ...previous, ...Object.fromEntries(eligible.map(report => [report.date, entry])) };
          affected++;
          added += eligible.length;
        }
        if (!added) { error.textContent = '所选日期已经免交。'; return; }
        if (!await saveExemptions(personId, entries, `已为 ${affected} 人登记 ${added} 人天免交，并重新计算金额。`, true)) error.textContent = '保存失败，请刷新后重试。';
      });
      dialog.addEventListener('submit', async event => {
        event.preventDefault();
        const lock = event.submitter?.hasAttribute('data-lock-profiles');
        const current = demo ? savedSettings : readLocalMap(settingsStorage);
        const previous = getSettings(current);
        const bases = { ...previous.bases };
        const targets = { ...previous.targets };
        const profiles = { ...previous.profiles };
        const locked = { ...previous.locked };
        const error = dialog.querySelector('[data-bases-error]');
        const focusError = (field, message) => {
          if (field.closest('tr').hidden) {
            dialog.querySelector('[name="base-query"]').value = '';
            dialog.querySelector('[name="base-team"]').value = '';
            filterSettings();
          }
          error.textContent = message;
          field.focus();
        };
        for (const row of dialog.querySelectorAll('[data-base-row]')) {
          const field = row.querySelector('[data-base-id]');
          const id = field.dataset.baseId;
          if (!editable(id)) { error.textContent = '该助理不在当前编辑范围。'; return; }
          const fallback = snapshotBases.get(id);
          const cents = readBaseInput(field.value, fallback);
          if (cents === null) { focusError(field, '请输入大于或等于 0 的金额，最多两位小数。'); return; }
          if (cents === fallback) delete bases[id];
          else bases[id] = cents;
          const monthlyTargets = {};
          for (const input of row.querySelectorAll('[data-target-key]')) {
            const key = input.dataset.targetKey;
            const defaultTarget = snapshotTargets.get(id)[key];
            const target = readTargetInput(input.value, defaultTarget);
            if (target === null) { focusError(input, '月目标请填写 0 或正整数。'); return; }
            if (target !== defaultTarget) monthlyTargets[key] = target;
          }
          if (Object.keys(monthlyTargets).length) targets[id] = monthlyTargets;
          else delete targets[id];
          if (validProfile(locked[id])) continue;
          const selector = row.querySelector('[data-setup-profile]');
          const profile = validProfile(selector?.value);
          if (lock && !profile) { focusError(selector || field, '请先给本月名单里的每位助理选择分工。'); return; }
          if (profile) profiles[id] = profile;
          else delete profiles[id];
          if (lock) locked[id] = profile;
        }
        const next = { ...current, [selectedMonth]: { bases, targets, profiles, locked } };
        try { await remote.write(settingsStorage, next); } catch (problem) { error.textContent = problem.message; return; }
        savedSettings = readLocalMap(settingsStorage);
        dialog.close();
        loadMonth();
        paint();
        const opener = dialog.dataset.baseOpener;
        host.querySelector(opener ? `[data-base-person="${CSS.escape(opener)}"]` : '[data-bases-open]')?.focus({ preventScroll: true });
      });
      dialog.addEventListener('keydown', event => {
        if (event.key === 'Enter' && event.target.matches('[data-bulk-base], [data-bulk-target]')) {
          event.preventDefault();
          applyBulkSettings();
        }
      });
      host.addEventListener('click', async event => {
        const button = event.target.closest('button');
        if (!button) return;
        const personId = button.closest('tr[data-month-person]')?.dataset.monthPerson;
        if (personId) selectedId = personId;
        const taskView = button.dataset.openTaskList;
        if (Object.hasOwn(taskListTitles, taskView)) {
          const person = people.find(item => item.id === personId);
          if (person && !taskDialog.open) {
            taskDialog.dataset.personId = personId;
            taskDialog.dataset.taskView = taskView;
            taskDialog.innerHTML = taskList(person, selectedMonth, taskView);
            taskDialog.showModal();
          }
          return;
        }
        if (button.hasAttribute('data-close-task-list')) { taskDialog.close(); return; }
        if (button?.dataset.basePerson) {
          openSettings(button.dataset.basePerson);
          return;
        }
        if (button?.hasAttribute('data-refresh')) {
          await refreshData();
          return;
        }
        if (button?.hasAttribute('data-bases-open')) { openSettings(); return; }
        if (button?.hasAttribute('data-open-settlement')) {
          settlement.open(ledgerDialog, { month: selectedMonth, people, selectedId, coverage: sourceInfo, demo, canModify: person => canSettle && editable(person.id), onChange: () => { loadMonth(); paint(); } });
          return;
        }
        if (button?.hasAttribute('data-bases-close')) { dialog.close(); return; }
        if (button?.hasAttribute('data-base-bulk-toggle')) {
          const panel = dialog.querySelector('.al-bases-bulk');
          panel.hidden = !panel.hidden;
          button.setAttribute('aria-expanded', String(!panel.hidden));
          return;
        }
        if (button?.hasAttribute('data-base-bulk-apply')) { applyBulkSettings(); return; }
        if (button?.hasAttribute('data-open-rules')) {
          rulesDialog.innerHTML = rulesPanel(rules, taskRules, selectedMonth, trialWindow);
          rulesDialog.showModal();
          return;
        }
        if (button?.hasAttribute('data-close-rules')) { rulesDialog.close(); return; }
        if (button?.hasAttribute('data-quality-open') || button?.dataset.qualityEdit) { openQuality(personId, button.dataset.qualityEdit); return; }
        if (button?.hasAttribute('data-close-quality')) { qualityDialog.close(); return; }
        if (button?.dataset.qualityRemove) {
          if (!editable(personId)) return;
          const month = selectedMonth;
          const stored = demo ? savedQuality : readLocalMap(qualityStorage);
          const records = stored[month]?.[personId] || [];
          const remaining = records.filter(review => review.id !== button.dataset.qualityRemove);
          if (remaining.length !== records.length && !await saveQuality(personId, stored, remaining) && month === selectedMonth) setNotice(personId, 'quality', '保存失败，请刷新后重试。');
          return;
        }
        if (button?.hasAttribute('data-exempt-open')) { openExemption(personId); return; }
        if (button?.hasAttribute('data-close-exemption')) { exemptionDialog.close(); return; }
        if (button.dataset.exemptRevoke) await revokeExemption(personId, button.dataset.exemptRevoke);
      });
      renderMonths();
      loadMonth();
      paint();
    }).catch(() => {
      if (!host.isConnected) return;
      host.innerHTML = '<div class="al-empty"><p role="alert">绩效数据加载失败。</p><button type="button" class="al-rules-button">重新加载</button></div>';
      host.querySelector('button').addEventListener('click', () => mount(host, canSettle), { once: true });
    });
  }

  export function mountProductReview(root, item) {
    style();
    root.classList.add('al', 'al-product-audit');
    const month = item.day.slice(0, 7);
    const personId = String(item.personId);
    const shopId = String(item.shopId);
    const sku = String(item.sku || '').trim();
    const metric = item.metric === '优化' ? 'optimization' : 'listing';
    const kind = metric === 'optimization' ? 'evidence' : 'basic';
    const key = JSON.stringify([personId, metric, shopId, sku]);
    const title = '<h3>商品检查</h3>';
    let product;
    let busy = false;

    function showMessage(message, retry = false) {
      root.innerHTML = `${title}<p role="status">${escape(message)}</p>${retry ? '<button type="button" class="al-exemption-button" data-audit-reload>重新读取</button>' : ''}`;
    }

    function paint(review, notice = '', restoreFocus = false) {
      const phase = auditPhase(review);
      const rework = phase === 'rework' || phase === 'closed';
      const recheck = phase === 'recheck';
      const action = rework ? '登记返工提交' : recheck ? '保存复验并同步绩效' : '保存并同步绩效';
      const label = recheck ? '复验' : '检查';
      const writable = product.person.canEdit;
      const controls = writable ? `<form data-report-audit-form="${rework ? 'rework' : recheck ? 'recheck' : 'review'}">
        ${rework
          ? '<label>返工凭证<input name="audit-proof" required maxlength="250" placeholder="截图编号或链接"></label><label>返工说明<textarea name="audit-reason" rows="1" required maxlength="250"></textarea></label>'
          : `<label>${label}结果<select name="audit-result" required><option value="">请选择</option><option value="approved"${phase === 'approved' ? ' selected' : ''}>合格</option><option value="returned">不合格</option></select></label><label>${label}说明<textarea name="audit-reason" rows="1" maxlength="250" placeholder="不合格时需填写原因"></textarea></label>`}
        <p data-audit-error role="alert"></p><div class="al-audit-actions"><button class="al-settings-button" type="submit">${action}</button>${phase === 'rework' ? '<button class="al-exemption-button" type="button" data-audit-action="close">按不合格结案</button>' : ''}${review?.result ? '<button class="al-exemption-button" type="button" data-audit-action="revoke">撤销抽查</button>' : ''}</div></form>`
        : '<p>当前账号可查看此抽查记录。</p>';
      const history = review?.history || [];
      const timeline = history.length ? `<details class="al-audit-timeline"><summary>处理记录（${history.length}）</summary><ol>${[...history].reverse().map(event => `<li><b>${auditActions[event.action]}${event.result ? ` · ${event.result === 'approved' ? '合格' : '不合格'}` : ''}</b><small>${event.at ? localStamp.format(new Date(event.at)) + ' · ' : ''}${escape(event.actor || '抽查人')}</small>${event.reason ? `<p>${escape(event.reason)}</p>` : ''}${event.proof ? `<p>返工凭证 ${escape(event.proof)}</p>` : ''}</li>`).join('')}</ol></details>` : '';
      const sampleDate = review?.date && review.date !== item.day ? `<p class="al-audit-source">本月此 SKU 的抽查关联 ${date(review.date)} 的汇报记录。</p>` : '';
      root.innerHTML = `<header>${title}<span>${productAuditTypes[metric]} · <strong tabindex="-1" data-audit-status>${auditLabels[phase]}</strong></span></header>${sampleDate}${review?.reason ? `<p class="al-audit-source">登记说明：${escape(review.reason)}</p>` : ''}${controls}<p class="al-exemption-notice" role="status">${escape(notice)}</p>${timeline}`;
      if (restoreFocus) root.querySelector('[data-audit-status]').focus({ preventScroll: true });
    }

    async function load() {
      showMessage('正在读取当前商品的检查记录…');
      try {
        const { months, state } = await remote.load(month);
        if (!root.isConnected) return;
        const period = months.find(entry => entry.month === month);
        const person = period?.people.find(entry => String(entry.id) === personId);
        if (!person) { showMessage('该填报人不在当前助理人效考核范围。'); return; }
        const review = state[month]?.quality?.[personId]?.find(entry => entry.id === key);
        const sample = person.imported?.storeReports?.find(report => report.date === (review?.date || item.day)
          && String(report.shopId) === shopId
          && report.metrics?.[metric]?.products?.some(candidate => candidate.sku === sku));
        if (!sample) {
          showMessage(item.legacy ? '这条旧版汇报缺少可关联的逐商品记录。' : '这条商品汇报暂未匹配到当月考核数据。', !item.legacy);
          return;
        }
        product = { person, shop: sample.shop, date: sample.date };
        paint(review);
      } catch {
        if (root.isConnected) showMessage('抽查记录读取失败，请重试。', true);
      }
    }

    async function save(action, values = {}) {
      if (!product?.person.canEdit || busy) return;
      const previous = readLocalMap(qualityStorage)[month]?.[personId] || [];
      const prior = previous.find(entry => entry.id === key);
      const phase = auditPhase(prior);
      const error = root.querySelector('[data-audit-error]');
      const permitted = { review: ['pending', 'approved'], rework: ['rework', 'closed'], recheck: ['recheck'], close: ['rework'], revoke: ['approved', 'rework', 'recheck', 'closed'] };
      if (!permitted[action]?.includes(phase)) { error.textContent = '这条记录已更新，请重新打开商品截图。'; return; }
      const reference = `${product.shop} · ${sku}`;
      const records = previous.filter(entry => entry.id !== key && (action !== 'review' || entry.kind !== kind || entry.reference !== reference));
      const result = action === 'revoke' ? null : values.result || prior?.result;
      const nextPhase = action === 'rework' ? 'recheck' : action === 'close' ? 'closed' : result === 'returned' ? 'rework' : '';
      const event = { action, ...values, at: new Date().toISOString() };
      const history = prior?.history || (prior?.result ? [{ action: 'review', result: prior.result, reason: prior.reason }] : []);
      const updated = { id: key, reference, kind, date: product.date, product: { metric, shop: product.shop, shopId, sku }, local: true, result, phase: nextPhase, reason: values.result ? values.reason : prior?.reason || '', history: [...history, event] };
      const monthQuality = readLocalMap(qualityStorage)[month];
      const buttons = [...root.querySelectorAll('form button')];
      busy = true;
      buttons.forEach(button => { button.disabled = true; });
      error.textContent = '';
      try {
        await remote.write(qualityStorage, { [month]: { ...monthQuality, [personId]: [...records, updated] } });
        if (!root.isConnected) return;
        const saved = readLocalMap(qualityStorage)[month]?.[personId]?.find(entry => entry.id === key);
        const notice = action === 'rework' ? '已登记返工提交，等待复验。' : action === 'revoke' ? '已撤销，绩效试算已更新。' : '已保存，同步到助理人效。';
        paint(saved, notice, true);
      } catch (problem) {
        if (root.isConnected) error.textContent = problem.message;
      } finally {
        busy = false;
        buttons.forEach(button => { button.disabled = false; });
      }
    }

    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (button?.hasAttribute('data-audit-reload')) { void load(); return; }
      if (button?.dataset.auditAction) void save(button.dataset.auditAction);
    });
    root.addEventListener('submit', event => {
      event.preventDefault();
      const inputs = new FormData(event.target);
      const action = event.target.dataset.reportAuditForm;
      const reason = String(inputs.get('audit-reason') || '').trim();
      if (action === 'rework') {
        const proof = String(inputs.get('audit-proof') || '').trim();
        if (!proof || !reason) { root.querySelector('[data-audit-error]').textContent = '请填写返工凭证和说明。'; return; }
        void save(action, { proof, reason });
        return;
      }
      const result = inputs.get('audit-result');
      if (!['approved', 'returned'].includes(result)) return;
      if (result === 'returned' && !reason) { root.querySelector('[data-audit-error]').textContent = '请填写不合格原因。'; return; }
      void save(action, { result, reason });
    });

    if (!sku) { showMessage('这条汇报没有填写商品 SKU。'); return; }
    if (item.role && !model.isAssistant({ role: item.role })) { showMessage('填报人的岗位为' + item.role + '，该岗位不纳入助理人效考核。'); return; }
    void load();
  }
