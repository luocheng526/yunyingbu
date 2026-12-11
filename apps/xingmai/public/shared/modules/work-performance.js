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
  const sections = [['score', '金额与得分'], ['quality', '质量抽查'], ['reports', '日报日历'], ['tasks', '任务记录']];
  const profileNames = { shop: '店铺产出型', tasks: '任务协作型' };
  const taskProfilePoints = { listing: 10, sourcing: 13, optimization: 7, completion: 20, timeliness: 10 };
  const ruleMeasures = {
    listing: '店铺日报中符合计数条件的上品数 ÷ 上品目标数。',
    sourcing: '有记录且经核验的选品数 ÷ 选品目标数。',
    optimization: '店铺日报中符合计数条件的优化数 ÷ 优化目标数。',
    basic: '主管基础合规抽查通过数 ÷ 基础合规抽查样本数。',
    evidence: '成果与变更凭证核验通过数 ÷ 成果凭证核验样本数。',
    completion: '到期独立任务中已验收通过的数量 ÷ 到期独立任务数。',
    timeliness: '到期独立任务中按时提交且最终验收通过的数量 ÷ 到期独立任务数。提交时间取验收通过的版本。',
  };
  const settingsStorage = 'xm-work-assistant-monthly-settings';
  const exemptionStorage = 'xm-work-assistant-manual-exemptions';
  const qualityStorage = 'xm-work-assistant-local-quality';
  const targetLabels = { listing: '上品', sourcing: '选品', optimization: '优化' };
  const qualityKinds = { basic: '商品基础合规', evidence: '成果凭证与变更' };
  const auditActions = { review: '抽查', rework: '返工提交', recheck: '复验', close: '不合格结案', revoke: '撤销抽查' };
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

  const auditLabels = { pending: '待抽查', approved: '合格', rework: '不合格 · 待返工', recheck: '待复验', closed: '不合格 · 已结案' };

  function summarize(planned, rules, window) {
    const result = model.calculate(planned, rules);
    const trial = model.calculateTrial(planned, rules, window, planned.qualityReviews);
    const metrics = trial?.metrics || result.metrics;
    return { ...result, trial, metrics, amount: trial?.amount ?? result.paid, points: trial?.score ?? result.score };
  }

  function avatar(person) {
    return `<span class="al-avatar ${escape(person.color)}" aria-hidden="true">${escape(person.name.slice(-1))}</span>`;
  }

  function personName(person) {
    return `<span class="al-person-name">${avatar(person)}<span><strong>${escape(person.name)}</strong><small>${escape(person.team)}</small></span></span>`;
  }

  function groupScores(person, groups) {
    return groups.map(group => {
      const metrics = person.metrics.filter(metric => metric.group === group.id);
      const scored = metrics.filter(metric => metric.earned !== null);
      const earned = scored.reduce((total, metric) => total + metric.earned, 0);
      return `<section class="al-score-card ${group.color}"><header>${escape(group.title)}<span>${scored.length ? `${count(earned)} / ${group.points}` : '待核对'}</span></header>
        <div class="al-score-track" aria-hidden="true"><i style="width:${Math.round(earned / group.points * 100)}%"></i></div>
        <ul>${metrics.map(metric => {
          const empty = metric.applies === false || metric.group === 'output' && metric.target === 0 ? '本月免考' : metric.group === 'tasks' ? '暂无到期任务' : '凭证或样本待补';
          const target = metric.group === 'output' && metric.target > 0 ? ` · 计分目标 ${count(metric.target)}` : '';
          const formula = metric.earned === null ? `${empty}${target} · 权重 ${metric.points} 分`
            : `${count(metric.actual)} ÷ ${count(metric.target)} × ${metric.points}${metric.actual > metric.target ? '（满分封顶）' : ''}`;
          const audit = metric.approved || metric.rejected ? `<small>合格 ${metric.approved} · 不合格 ${metric.rejected} · 待抽查 ${metric.pendingReview}</small>` : '';
          return `<li><span>${escape(metric.label)}<small data-score-formula>${formula}</small>${audit}</span><b>${metric.earned === null ? '—' : `${count(metric.earned)} 分`}</b></li>`;
        }).join('')}</ul></section>`;
    }).join('');
  }

  function rulesPanel(rules, taskRules, groups, taskGroups, month, trialWindow) {
    const weights = [groups, taskGroups].map((items, index) => `<div><b>${index ? profileNames.tasks : profileNames.shop}</b><small>${items.map(group => `${escape(group.title)} ${group.points} 分`).join(' · ')}</small></div>`).join('');
    const rows = Object.entries(rules).map(([key, rule]) => `<tr><th scope="row">${escape(rule.label)}${rule.dailyTarget ? `<small>默认日目标 ${count(rule.dailyTarget)} 项</small>` : ''}</th><td>${escape(ruleMeasures[key])}</td><td>${rule.points} 分</td><td>${taskRules[key].points} 分</td></tr>`).join('');
    const progress = trialWindow
      ? `<p><b>本期截至 ${date(trialWindow.through)}</b>　阶段目标按月目标 × ${trialWindow.elapsedDays} ÷ ${trialWindow.totalDays} 向上取整。上品和优化分别按同店同 SKU 去重。有 SKU 和凭证的待抽查记录暂计参考产出，抽查不合格的商品从产出中扣除。质量分使用已抽查样本，按样本所属日期计入试算。到期待归类任务暂纳入试算。</p>`
      : '<p><b>整月计分</b>　适用指标的实得分合计 ÷ 适用指标的满分合计 × 100。缺少适用指标的计分样本时，分数待核对。</p>';
    const scoreRule = trialWindow ? '本期人效参考分为各项已得分之和。' : '';
    const days = trialWindow ? '预计应交日按整月天数减去已知免交日计算。' : '整月扣减按已核对的应交天数分摊。';
    return `<div class="al-bases-form"><header><div><h2 id="al-rules-title">计分规则</h2><p>${monthLabel(month)} · 运营助理</p></div><button type="button" data-close-rules>关闭</button></header>
      <div class="al-rules-body"><div class="al-rules-weights">${weights}</div><p>单项得分 = 达成率 × 该项分值，单项满分封顶。${scoreRule}</p>
      <div class="al-scroll"><table aria-label="助理计分权重与取数"><thead><tr><th scope="col">计分项</th><th scope="col">取数与达成率</th><th scope="col">店铺产出型</th><th scope="col">任务协作型</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${progress}<section><h3>奖金与日报扣减</h3><p>评分后金额 = 绩效基数 × 人效分 ÷ 100。评分后金额按应交日逐日分摊，确认缺交的当天扣除当日金额。</p><p>${days}同步的休息、请假及手动免交计入免交日。仅扣已核对的缺交日，已有迟交记录按已提交处理。</p></section></div></div>`;
  }

  function reportCalendar(person, month, notice) {
    const labels = { missing: '缺交', submitted: '已交', exempt: '免交', pending: '待核对' };
    const indent = new Date(`${month}-01T00:00:00Z`).getUTCDay();
    const days = person.reports.map(report => {
      const status = report.manualExemption ? '手动免交' : report.awaitingDeadline ? '未截止' : report.late ? '迟交' : labels[report.status];
      return `<div class="al-day ${report.status}${report.manualExemption ? ' manual' : ''}" title="${escape(`${report.date} ${status}${report.reason ? ` · ${report.reason}` : ''}`)}"><time datetime="${escape(report.date)}">${Number(report.date.slice(8))}</time><small>${status}</small></div>`;
    }).join('');
    const deductions = person.profile ? (person.trial?.deductions || person.deductions) : [];
    const batches = new Map();
    for (const report of person.reports) {
      const entry = report.manualExemption;
      if (!entry) continue;
      if (!batches.has(entry.id)) batches.set(entry.id, { ...entry, dates: [] });
      batches.get(entry.id).dates.push(date(report.date));
    }
    const records = [...batches.values()].map(entry => `<li><span><b>${entry.scope === 'all' ? '批量登记' : '个人登记'}</b> · ${escape(entry.dates.join('、'))}<small>${escape(entry.reason)}</small></span>${person.canEdit ? `<button type="button" class="al-exemption-button" data-exempt-revoke="${escape(entry.id)}">${entry.scope === 'all' ? '撤销范围内批量免交' : '撤销本次免交'}</button>` : ''}</li>`).join('');
    return `<section class="al-calendar-section"><header><h3>日报应交状态</h3>${person.canEdit && person.reports.length ? '<button type="button" class="al-exemption-button" data-exempt-open>手动添加免交</button>' : ''}</header><div class="al-calendar">${['日','一','二','三','四','五','六'].map(weekday => `<span>${weekday}</span>`).join('')}${'<span></span>'.repeat(indent)}${days}</div></section>
      <section class="al-report-totals"><h3>应交与扣减</h3><dl>${[['已交（含迟交）', person.required.length - person.missing.length], ['已核对应交', person.required.length], ['免交', person.exemptDays], ['缺交', person.missing.length], ['待核对', person.pendingDays.length]].map(([label, value]) => `<div><dt>${label}</dt><dd>${value} 天</dd></div>`).join('')}</dl>
      ${deductions.length ? `<ul class="al-deductions">${deductions.map(row => `<li><time datetime="${escape(row.date)}">${date(row.date)}</time><span>缺交扣减</span><b>−${money(row.cents)}</b></li>`).join('')}</ul>` : ''}</section>
      ${notice ? `<p class="al-exemption-notice" role="status">${escape(notice)}</p>` : ''}${records ? `<section class="al-exemption-records"><h3>手动免交记录</h3><ul>${records}</ul></section>` : ''}`;
  }

  function taskTable(person) {
    return `<section class="al-task-detail"><h3>工作中心指派任务</h3><div class="al-scroll"><table><thead><tr><th>任务</th><th>截止</th><th>状态</th></tr></thead><tbody>${person.assignedTasks.length ? person.assignedTasks.map(task => `<tr><th scope="row">${escape(task.title)}<small>${escape(task.publisher)}</small></th><td>${date(task.dueAt)}</td><td><span class="al-task-state ${task.state}">${model.taskStatuses[task.state]}</span>${task.category === 'unclassified' ? '<small>待归类</small>' : ''}</td></tr>`).join('') : '<tr><td colspan="3" class="al-empty">该助理暂无可计入的指派任务</td></tr>'}</tbody></table></div></section>`;
  }

  function qualityPanel(person) {
    const summary = Object.entries(qualityKinds).map(([key, label]) => {
      const metric = person.metrics.find(item => item.key === key);
      const checked = metric.target ?? 0;
      const passed = metric.actual ?? 0;
      const score = person.profile && metric.earned !== null ? `${count(metric.earned)} / ${metric.points} 分` : '待核对';
      return `<div><h3>${label}</h3><p>${checked} 件已抽查 · ${passed} 件合格 · ${checked - passed} 件不合格</p><b>${score}</b></div>`;
    }).join('');
    const records = [...person.qualityReviews].sort((left, right) => right.date.localeCompare(left.date)).map(review => {
      const afterCutoff = person.trial && review.date > person.trial.through;
      const source = afterCutoff ? '试算截止后' : review.product ? '工作汇报抽查' : review.local ? '补录登记' : review.reviewer || '快照记录';
      const phase = review.product && review.result === 'returned' ? `<small>${auditLabels[auditPhase(review)]}</small>` : '';
      return `<tr><th scope="row">${escape(review.reference)}<small>${escape(review.reason)}</small></th><td>${date(review.date)}<small>${escape(source)}</small></td><td>${qualityKinds[review.kind]}</td><td><b class="al-quality-${review.result}">${review.result === 'approved' ? '合格' : '不合格'}</b>${phase}</td><td>${person.canEdit && review.local && !review.product ? `<button type="button" class="al-exemption-button" data-quality-edit="${escape(review.id)}">编辑</button> <button type="button" class="al-exemption-button" data-quality-remove="${escape(review.id)}">撤销</button>` : ''}</td></tr>`;
    }).join('');
    return `<section class="al-quality-panel"><header><div><h3>抽查结果</h3><small>按合格数 ÷ 抽查数 × 对应权重计分。</small></div>${person.canEdit ? '<button type="button" class="al-exemption-button" data-quality-open>登记抽查</button>' : ''}</header><p data-quality-notice role="status"></p><div class="al-quality-summary">${summary}</div>
      ${records ? `<div class="al-scroll"><table aria-label="质量抽查明细"><thead><tr><th>商品 / 任务凭证</th><th>样本日期</th><th>抽查类型</th><th>结果</th><th>操作</th></tr></thead><tbody>${records}</tbody></table></div>` : '<p class="al-empty">暂无抽查结果。核对商品或任务凭证后，可登记结果。</p>'}</section>`;
  }

  function personPanel(person, section, groups, month, notice) {
    const bill = person.ledger?.bill;
    const payment = person.ledger?.payment;
    const deduction = bill?.deduction ?? person.trial?.deduction ?? person.deduction;
    const overall = bill?.gross ?? person.trial?.gross ?? person.gross;
    const score = bill?.points ?? person.points;
    let body;
    if (section === 'reports') body = `<div class="al-report-grid">${reportCalendar(person, month, notice)}</div>`;
    else if (section === 'tasks') body = taskTable(person);
    else if (section === 'quality') body = qualityPanel(person);
    else {
      const quantity = key => {
        const actual = (bill?.metrics || person.metrics).find(metric => metric.key === key)?.actual;
        return actual == null ? '—' : count(actual);
      };
      const output = `<p class="al-detail-output" data-output-detail>上品 ${quantity('listing')} · 优化 ${quantity('optimization')} · 独立任务已验收 ${quantity('completion')}</p>`;
      const targets = model.productKeys.map(key => `${targetLabels[key]} ${count((bill?.targets || person.targets)[key])}`).join(' · ');
      const targetLine = `<p class="al-detail-output" data-month-targets>月目标 ${targets}</p>`;
      const grossFormula = score === null ? '' : `<small data-gross-formula>基数 × ${count(score)}%</small>`;
      const reportDays = bill?.reportDays ?? person.trial?.projectedWorkDays ?? person.required.length;
      const missing = (bill?.deductions ?? person.trial?.deductions ?? person.deductions).length;
      const deductionFormula = !bill && person.amount === null ? '' : `<small>按 ${reportDays} 个${(bill?.partial ?? Boolean(person.trial)) ? '预计' : ''}应交日分摊 · 缺交 ${missing} 天</small>`;
      body = output + targetLine + (bill || person.profile ? `<div class="al-score-grid">${groupScores({ metrics: bill?.metrics || person.metrics }, groups)}</div><dl class="al-money-strip"><div><dt>${bill ? '锁账基数' : '试算基数'}</dt><dd>${money(bill?.bonusCents ?? person.bonusCents)}</dd></div><div><dt>评分后</dt><dd>${money(overall)}${grossFormula}</dd></div><div><dt>日报缺交扣减</dt><dd>${deduction ? '−' : ''}${money(deduction)}${deductionFormula}</dd></div></dl>` : '<p class="al-empty">请在月度考核设置中选择该助理的分工。</p>');
    }
    const gaps = bill?.issues || (person.trial
      ? [person.targets.sourcing > 0 && '选品', person.trial.metrics.some(metric => metric.group === 'quality' && metric.pending) && '质量凭证', person.trial.pendingDays && `应交 ${person.trial.pendingDays} 天`, person.trial.pendingReview && `待验收 ${person.trial.pendingReview} 项`, person.trial.unclassified && `待归类 ${person.trial.unclassified} 项`].filter(Boolean)
      : person.blockers.map(item => item.reason));
    const formattedPay = bill ? `<strong>${money(bill.amount)}</strong><small>${count(bill.points)} 分${payment ? ` · ${bill.mode === 'rehearsal' ? '演练实发' : '实发'} ${money(payment.cents)}` : ''}</small>` : referenceAmount(person);
    return `<article class="al-profile" aria-label="${escape(person.name)}的个人详情"><header class="al-profile-top"><div><div class="al-overline">${profileNames[bill?.profile || person.profile] || '待设置分工'}${bill ? ` · ${bill.mode === 'rehearsal' ? '演练锁账' : '月末锁账'}` : person.locked ? ' · 已锁定' : ''}</div>${personName(person)}</div><div class="al-profile-amount"><span>${bill ? '锁账应发' : '预计发放参考额'}</span>${formattedPay}</div></header>
      ${gaps.length ? `<p class="al-detail-review"><b>待核对</b> ${escape(gaps.join(' · '))}</p>` : ''}
      <nav class="al-detail-tabs" aria-label="助理详情">${sections.map(([key, label]) => `<button type="button" data-section="${key}" aria-pressed="${key === section}">${label}</button>`).join('')}</nav>
      <div class="al-profile-content">${body}</div></article>`;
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

  function referenceAmount(person) {
    if (!person.profile) return '<strong>待设置分工</strong>';
    return `<strong>${money(person.amount)}</strong><small>${person.points === null ? '得分待核对' : `${count(person.points)} 参考分`}</small>`;
  }

  function monthlyView(people, selectedId, sourceInfo, trialWindow) {
    const rows = people.map(person => {
      const selected = person.id === selectedId;
      const bill = person.ledger?.bill;
      const payment = person.ledger?.payment;
      const score = bill?.points ?? person.points;
      const amount = bill?.amount ?? person.amount;
      return `<tr class="al-month-row${selected ? ' al-selected' : ''}" data-month-person="${escape(person.id)}"><th scope="row"><button type="button" class="al-month-person" aria-label="查看${escape(person.name)}的详情" aria-controls="al-person-detail" aria-pressed="${selected}">${personName(person)}</button></th>
        <td data-month-profile>${profileNames[bill?.profile || person.profile] || '待设置'}<small>${person.locked ? '本月已锁定' : person.profile ? '待确认' : ''}</small></td>
        <td>${bill || !person.canEdit ? money(bill?.bonusCents ?? person.bonusCents) : `<button type="button" class="al-month-basis" data-base-person="${escape(person.id)}" aria-label="设置${escape(person.name)}的绩效基数">${money(person.bonusCents)}</button>`}</td>
        <td data-month-points>${score === null ? (person.profile ? '待核对' : '—') : `<strong>${count(score)} 分</strong>`}</td>
        <td data-month-amount>${amount === null ? `<span class="al-pay-status">${person.profile ? '待核算' : '待设置分工'}</span>` : `<strong>${money(amount)}</strong>`}${bill ? `<small>${payment ? `${bill.mode === 'rehearsal' ? '演练实发' : '实发'} ${money(payment.cents)}` : bill.mode === 'rehearsal' ? '演练已锁账' : '已锁账'}</small>` : ''}</td></tr>`;
    }).join('');
    const scope = trialWindow ? `工作中心 ${date(sourceInfo.from)}–${date(sourceInfo.to)} 快照 · 计分截至 ${date(trialWindow.through)}` : '工作中心月度快照';
    const locked = people.filter(person => person.locked).length;
    const payable = people.map(person => person.ledger?.bill?.amount ?? person.amount).filter(amount => amount !== null);
    const total = payable.reduce((sum, amount) => sum + amount, 0);
    return `<section class="al-month-table"><header><div><h3>月度预计发放</h3><p>${scope}</p><p>选品与质量凭证缺失时暂留空分值，日报按已核对缺交日扣减。</p></div>
      <div class="al-month-total"><small>名单内预计发放合计 · ${payable.length} 人已试算</small><strong data-month-total>${money(payable.length ? total : null)}</strong><small>${locked} / ${people.length} 人已锁定分工</small></div></header>
      <div class="al-month-scroll" tabindex="0" role="region" aria-label="助理月度绩效，可滚动查看全部人员"><table aria-label="助理月度预计发放"><colgroup><col class="al-col-person"><col class="al-col-profile"><col class="al-col-base"><col class="al-col-points"><col class="al-col-pay"></colgroup><thead><tr><th scope="col">助理</th><th scope="col">本月分工</th><th scope="col">绩效基数</th><th scope="col">人效分</th><th scope="col">预计发放</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="al-empty">没有匹配的人员</td></tr>'}</tbody></table></div></section>`;
  }

  export function mount(host, canSettle = true) {
    style();
    host.classList.add('al');
    host.innerHTML = '<p class="al-empty" role="status">正在加载助理绩效…</p>';
    const demo = false;
    loadPreviewData(demo).then(({ months, rules, groups, viewer }) => {
      if (!host.isConnected) return;
      let selectedMonth = months[0].month;
      let section = 'score';
      let selectedId = '';
      let query = '';
      let people = [];
      let roster = [];
      let sourceInfo;
      let trialWindow;
      let plans;
      let snapshotBases;
      let snapshotTargets;
      let exemptionNotice = '';
      let savedSettings = demo ? {} : readLocalMap(settingsStorage);
      let savedExemptions = demo ? {} : readLocalMap(exemptionStorage);
      let savedQuality = demo ? {} : readLocalMap(qualityStorage);
      const getSettings = settings => settings[selectedMonth] || { profiles: {}, bases: {}, targets: {}, locked: {} };
      const taskRules = Object.fromEntries(Object.entries(rules).map(([key, rule]) => [key, { ...rule, points: taskProfilePoints[key] ?? rule.points }]));
      const ruleSet = profile => profile === 'tasks' ? taskRules : rules;
      const taskGroups = groups.map(group => ({ ...group, points: Object.values(taskRules).filter(rule => rule.group === group.id).reduce((sum, rule) => sum + rule.points, 0) }));
      host.innerHTML = `<header class="al-header"><div><h2>助理人效</h2><p>${escape(viewer.name)} · 工作中心数据</p></div></header>
        <div class="al-toolbar"><label>考核月份<select name="layout-month">${months.map(period => `<option value="${escape(period.month)}">${monthLabel(period.month)}</option>`).join('')}</select></label><label>团队<select name="layout-team"></select></label><label>查找<input type="search" name="layout-query" placeholder="姓名或团队" autocomplete="off"></label><span data-al-summary></span><button type="button" class="al-rules-button" data-open-rules>计分规则</button><button type="button" class="al-rules-button" data-bases-open>月度考核设置</button><button type="button" class="al-settings-button" data-open-settlement>月末结算</button></div>
        <div class="al-stage" data-al-content></div><dialog class="al-bases-dialog al-month-settings" aria-labelledby="al-bases-title"></dialog><dialog class="al-bases-dialog al-exemption-dialog" aria-labelledby="al-exemption-title"></dialog><dialog class="al-bases-dialog al-rules-dialog" aria-labelledby="al-rules-title"></dialog><dialog class="al-bases-dialog al-quality-dialog" aria-labelledby="al-quality-title"></dialog><dialog class="al-bases-dialog al-ledger-dialog" aria-labelledby="al-ledger-title"></dialog>`;
      const stage = host.querySelector('[data-al-content]');
      const team = host.querySelector('[name="layout-team"]');
      const dialog = host.querySelector('[aria-labelledby="al-bases-title"]');
      const exemptionDialog = host.querySelector('.al-exemption-dialog');
      const rulesDialog = host.querySelector('.al-rules-dialog');
      const qualityDialog = host.querySelector('.al-quality-dialog');
      const ledgerDialog = host.querySelector('.al-ledger-dialog');
      const editable = id => roster.some(person => person.id === id && person.canEdit);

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
          const result = summarize(person, ruleSet(profile), trialWindow);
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
          <div class="al-bases-note"><p>${allLocked ? '本月分工已锁定，仍可调整基数和目标。' : '选好全员分工后可锁定本月分工。'}单人设置留空恢复默认值，目标填 0 表示该项免考。${trialWindow ? `阶段目标按本月进度 ${trialWindow.elapsedDays} / ${trialWindow.totalDays} 折算。` : ''}</p><p>产出 / 质量 / 任务权重：店铺产出型 45 / 40 / 15，任务协作型 30 / 40 / 30。</p><p data-bases-error role="alert"></p></div>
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
        const amount = model.calculateTrial(planned, applicableRules, trialWindow, planned.qualityReviews)?.amount ?? model.calculate(planned, applicableRules).paid;
        estimate.textContent = money(amount);
      }

      function openQuality(id) {
        const person = people.find(item => item.id === selectedId);
        if (!person?.canEdit) return;
        const existing = id ? person.qualityReviews.find(review => review.local && review.id === id) : null;
        const lastDay = new Date(`${selectedMonth}-01T00:00:00Z`);
        lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
        const end = lastDay.toISOString().slice(0, 10);
        const defaultDate = trialWindow?.through || sourceInfo?.to || `${selectedMonth}-01`;
        qualityDialog.dataset.reviewId = existing?.id || '';
        qualityDialog.innerHTML = `<form class="al-bases-form"><header><div><h2 id="al-quality-title">${existing ? '编辑抽查' : '登记抽查'}</h2><p>${escape(person.name)} · ${monthLabel(selectedMonth)}</p></div><button type="button" data-close-quality>关闭</button></header>
          <div class="al-exemption-fields"><label>抽查类型<select name="quality-kind">${Object.entries(qualityKinds).map(([key, label]) => `<option value="${key}"${existing?.kind === key ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
          <p class="al-quality-guide">基础合规核对主图、标题、SKU 和详情。成果凭证核对实际交付和佐证，例如优化前后的记录或任务验收资料。</p>
          <label>样本日期<input name="quality-date" type="date" min="${selectedMonth}-01" max="${end}" value="${escape(existing?.date || defaultDate)}" required></label>
          <label>抽查对象<input name="quality-ref" required maxlength="250" value="${escape(existing?.reference || '')}" placeholder="店铺及 SKU、商品链接或任务编号"></label>
          <label>抽查结果<select name="quality-result" required><option value="">请选择</option><option value="approved"${existing?.result === 'approved' ? ' selected' : ''}>合格</option><option value="returned"${existing?.result === 'returned' ? ' selected' : ''}>不合格</option></select></label>
          <label>抽查依据<input name="quality-reason" required maxlength="250" value="${escape(existing?.reason || '')}" placeholder="填写核对内容或不合格原因"></label>
          <p data-quality-error role="alert"></p></div><footer><button type="button" data-close-quality>取消</button><button type="submit" class="al-settings-button">保存抽查结果</button></footer></form>`;
        qualityDialog.showModal();
      }

      async function saveQuality(stored, records) {
        if (!editable(selectedId)) return false;
        const next = { ...stored, [selectedMonth]: { ...stored[selectedMonth], [selectedId]: records } };
        try { await remote.write(qualityStorage, next); } catch { return false; }
        savedQuality = readLocalMap(qualityStorage);
        if (qualityDialog.open) qualityDialog.close();
        loadMonth();
        paint();
        stage.querySelector('[data-quality-open]')?.focus({ preventScroll: true });
        return true;
      }

      function openExemption() {
        const person = roster.find(item => item.id === selectedId);
        const dates = person?.reports.map(report => report.date).sort();
        if (!person?.canEdit || !dates?.length) return;
        const affected = roster.filter(candidate => candidate.canEdit).length;
        const dateRange = `type="date" min="${escape(dates[0])}" max="${escape(dates.at(-1))}" value="${escape(dates[0])}" required`;
        exemptionDialog.innerHTML = `<form class="al-bases-form"><header><div><h2 id="al-exemption-title">手动添加免交</h2><p>${monthLabel(selectedMonth)} · ${escape(person.name)}</p></div><button type="button" data-close-exemption>关闭</button></header>
          <div class="al-exemption-fields"><label>适用人员<select name="exemption-scope"><option value="person">仅 ${escape(person.name)}</option><option value="all">本月管理范围内助理（${affected} 人）</option></select></label>
          <div class="al-exemption-dates"><label>开始日期<input name="exemption-start" ${dateRange}></label><label>结束日期<input name="exemption-end" ${dateRange}></label></div>
          <label>免交原因<input name="exemption-reason" required maxlength="120" placeholder="例如：月初尚未启用工作中心" autocomplete="off"></label>
          <p data-exemption-error role="alert"></p></div><footer><button type="button" data-close-exemption>取消</button><button type="submit" class="al-settings-button">保存免交</button></footer></form>`;
        exemptionDialog.showModal();
      }

      async function saveExemptions(next, message) {
        try { await remote.write(exemptionStorage, next); } catch { return false; }
        savedExemptions = readLocalMap(exemptionStorage);
        exemptionNotice = message;
        if (exemptionDialog.open) exemptionDialog.close();
        loadMonth();
        paint();
        stage.querySelector('[data-exempt-open]')?.focus({ preventScroll: true });
        return true;
      }

      async function revokeExemption(id) {
        const person = people.find(item => item.id === selectedId);
        if (!person?.canEdit || !person.reports.some(report => report.manualExemption?.id === id)) return;
        const stored = demo ? savedExemptions : readLocalMap(exemptionStorage);
        const entries = { ...stored[selectedMonth] };
        let removed = 0;
        for (const [personId, dates] of Object.entries(entries)) {
          if (!editable(personId)) continue;
          const remaining = Object.entries(dates).filter(([, entry]) => entry.id !== id);
          removed += Object.keys(dates).length - remaining.length;
          if (remaining.length) entries[personId] = Object.fromEntries(remaining);
          else delete entries[personId];
        }
        if (removed && !await saveExemptions({ ...stored, [selectedMonth]: entries }, `已撤销 ${removed} 人天免交，并重新计算金额。`)) {
          exemptionNotice = '保存失败，请刷新后重试。';
          paint();
        }
      }

      function paint() {
        const scrollTop = stage.querySelector('.al-month-scroll')?.scrollTop || 0;
        const visible = people.filter(person => (!team.value || team.value === person.team) && (!query || `${person.name} ${person.team}`.includes(query)));
        const selected = visible.find(person => person.id === selectedId) || visible[0];
        if (selected?.id !== selectedId) { section = 'score'; exemptionNotice = ''; }
        selectedId = selected?.id || '';
        host.querySelector('[data-al-summary]').textContent = `${visible.length} 位助理`;
        const activeProfile = selected?.ledger?.bill?.profile || selected?.profile;
        const profile = selected ? personPanel(selected, section, activeProfile === 'tasks' ? taskGroups : groups, selectedMonth, exemptionNotice) : '<p class="al-empty">没有匹配的助理</p>';
        stage.innerHTML = `<div class="al-split">${monthlyView(visible, selectedId, sourceInfo, trialWindow)}<aside class="al-detail-pane" id="al-person-detail" aria-label="个人详情">${profile}</aside></div>`;
        stage.querySelector('.al-month-scroll').scrollTop = scrollTop;
      }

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
        if (!editable(selectedId)) return;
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
        const records = stored[selectedMonth]?.[selectedId] || [];
        const id = qualityDialog.dataset.reviewId || crypto.randomUUID();
        const remaining = records.filter(record => record.id !== id);
        const original = roster.find(person => person.id === selectedId).qualityReviews;
        if ([...original, ...remaining].some(record => record.kind === kind && record.reference === reference)) {
          error.textContent = '该凭证已有这类抽查，请编辑原记录。';
          return;
        }
        if (!await saveQuality(stored, [...remaining, { id, kind, date: sampleDate, reference, result, reason, local: true }])) error.textContent = '保存失败，请刷新后重试。';
      });
      host.addEventListener('change', event => {
        if (event.target.name === 'layout-month') { selectedMonth = event.target.value; selectedId = ''; section = 'score'; exemptionNotice = ''; loadMonth(); }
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
        if (!editable(selectedId)) return;
        const inputs = new FormData(event.target);
        const start = inputs.get('exemption-start');
        const end = inputs.get('exemption-end');
        const reason = String(inputs.get('exemption-reason') || '').trim();
        const error = exemptionDialog.querySelector('[data-exemption-error]');
        const person = roster.find(item => item.id === selectedId);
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
        if (!await saveExemptions({ ...stored, [selectedMonth]: entries }, `已为 ${affected} 人登记 ${added} 人天免交，并重新计算金额。`)) error.textContent = '保存失败，请刷新后重试。';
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
        const row = event.target.closest('tr[data-month-person]');
        if (row && row.dataset.monthPerson !== selectedId) {
          selectedId = row.dataset.monthPerson;
          section = 'score';
          exemptionNotice = '';
        }
        if (button?.dataset.basePerson) {
          paint();
          stage.querySelector(`[data-base-person="${CSS.escape(button.dataset.basePerson)}"]`)?.focus({ preventScroll: true });
          openSettings(button.dataset.basePerson);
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
          rulesDialog.innerHTML = rulesPanel(rules, taskRules, groups, taskGroups, selectedMonth, trialWindow);
          rulesDialog.showModal();
          return;
        }
        if (button?.hasAttribute('data-close-rules')) { rulesDialog.close(); return; }
        if (button?.hasAttribute('data-quality-open') || button?.dataset.qualityEdit) { openQuality(button.dataset.qualityEdit); return; }
        if (button?.hasAttribute('data-close-quality')) { qualityDialog.close(); return; }
        if (button?.dataset.qualityRemove) {
          if (!editable(selectedId)) return;
          const stored = demo ? savedQuality : readLocalMap(qualityStorage);
          const records = stored[selectedMonth]?.[selectedId] || [];
          const remaining = records.filter(review => review.id !== button.dataset.qualityRemove);
          if (remaining.length !== records.length && !await saveQuality(stored, remaining)) stage.querySelector('[data-quality-notice]').textContent = '保存失败，请刷新后重试。';
          return;
        }
        if (button?.hasAttribute('data-exempt-open')) { openExemption(); return; }
        if (button?.hasAttribute('data-close-exemption')) { exemptionDialog.close(); return; }
        if (button?.dataset.exemptRevoke) { revokeExemption(button.dataset.exemptRevoke); return; }
        let refocus;
        if (button?.dataset.section) { section = button.dataset.section; refocus = '[data-section][aria-pressed="true"]'; }
        else if (row) refocus = '.al-month-person[aria-pressed="true"]';
        else return;
        paint();
        stage.querySelector(refocus)?.focus({ preventScroll: true });
        if (row) {
          const detail = stage.querySelector('.al-detail-pane');
          const table = stage.querySelector('.al-month-table');
          if (detail.offsetTop > table.offsetTop) detail.scrollIntoView({ block: 'nearest' });
        }
      });
      loadMonth();
      paint();
    }).catch(() => {
      if (host.isConnected) host.innerHTML = '<p class="al-empty" role="alert">绩效数据加载失败。请刷新重试。</p>';
    });
  }

  function reportProducts(period, metric) {
    const products = new Map();
    for (const person of period.people.filter(model.isAssistant)) {
      for (const report of person.imported?.storeReports || []) {
        for (const product of report.metrics[metric]?.products || []) {
          if (!product.sku) continue;
          const key = JSON.stringify([person.id, metric, report.shopId, product.sku]);
          const previous = products.get(key);
          const match = { key, person, metric, shop: report.shop, shopId: report.shopId, sku: product.sku, date: report.date, proofs: product.proofs };
          if (!previous || (product.proofs > 0 && !previous.proofs) || (Boolean(product.proofs) === Boolean(previous.proofs) && report.date < previous.date)) products.set(key, match);
        }
      }
    }
    return [...products.values()].sort((first, second) => second.date.localeCompare(first.date));
  }

  export function mountReport(host, canReview = true) {
    style();
    const demo = false;
    host.classList.add('al', 'al-report-entry');
    host.innerHTML = `<div><h3>商品汇报明细</h3><small>按商品查看抽查结果，已登记的结果自动进入助理人效。</small></div><button type="button" class="al-settings-button" data-report-audit-open>查看商品抽查</button><dialog class="al-bases-dialog al-report-audit-dialog" aria-labelledby="al-report-audit-title"></dialog>`;
    const dialog = host.querySelector('dialog');
    const trigger = host.querySelector('[data-report-audit-open]');
    trigger.addEventListener('click', async () => {
      trigger.disabled = true;
      try {
        const { months } = await loadPreviewData(demo);
        if (!host.isConnected) return;
        openReportAudit(dialog, months, canReview, demo);
      } catch {
        host.querySelector('small').textContent = '商品快照加载失败，请重试。';
      } finally {
        trigger.disabled = false;
      }
    });
  }

  export function mountProductReview(pane, item) {
    if (!item?.personId || !item.shopId || !item.sku || !['上品', '优化'].includes(item.metric)) return;
    style();
    const root = document.createElement('div');
    root.className = 'al al-report-entry';
    root.innerHTML = '<button type="button" class="al-rules-button">查看或登记绩效抽查</button><dialog class="al-bases-dialog al-report-audit-dialog" aria-labelledby="al-report-audit-title"></dialog>';
    pane.append(root);
    const button = root.querySelector('button');
    const dialog = root.querySelector('dialog');
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const { months } = await remote.load(item.day.slice(0, 7));
        if (root.isConnected) openReportAudit(dialog, months, true, false, item);
      } catch (error) {
        if (root.isConnected) root.append(document.createTextNode(error.message));
      } finally { button.disabled = false; }
    });
  }

  function openReportAudit(dialog, months, canReview, demo, focus) {
    let period = months.find(item => item.month === focus?.day?.slice(0, 7)) || months[0];
    let metric = focus?.metric === '优化' ? 'optimization' : 'listing';
    let products = reportProducts(period, metric);
    let selectedKey = focus ? JSON.stringify([String(focus.personId), metric, String(focus.shopId), focus.sku]) : '';
    let store = demo ? {} : readLocalMap(qualityStorage);
    const reviewFor = product => (store[period.month]?.[product.person.id] || []).find(review => review.id === product.key);
    const label = review => auditLabels[auditPhase(review)];
    dialog.innerHTML = `<div class="al-bases-form"><header><div><h2 id="al-report-audit-title">商品汇报明细与抽查</h2><p>与店铺日报商品按 SKU 关联。证据截图请在工作汇报原明细查看。</p></div><button type="button" class="al-exemption-button" data-report-audit-close>关闭</button></header>
      <div class="al-audit-filters"><label>考核月份 <select name="audit-month">${months.map(item => `<option value="${item.month}">${monthLabel(item.month)}</option>`).join('')}</select></label><label>产出类型 <select name="audit-metric"><option value="listing">商品上品</option><option value="optimization">链接优化</option></select></label><label>查找商品 <input type="search" name="audit-search" placeholder="SKU、姓名或店铺" autofocus></label></div>
      <div class="al-audit-body"><div class="al-audit-list" tabindex="0" aria-label="商品记录列表"><table aria-label="商品抽查名单"><thead><tr><th>SKU</th><th>填报人 / 店铺</th><th>日期</th><th>凭证</th><th>抽查</th></tr></thead><tbody></tbody></table></div><aside class="al-audit-selection" aria-label="商品抽查详情"></aside></div></div>`;
    const list = dialog.querySelector('.al-audit-list');
    const tableRows = list.querySelector('tbody');
    const detail = dialog.querySelector('.al-audit-selection');
    const search = dialog.querySelector('[name="audit-search"]');
    search.value = focus?.sku || '';
    dialog.querySelector('[name="audit-month"]').value = period.month;
    dialog.querySelector('[name="audit-metric"]').value = metric;

    function paintAudit(notice = '') {
      const scroll = list.scrollTop;
      const query = search.value.trim().toLowerCase();
      const focusKey = focus ? JSON.stringify([String(focus.personId), focus.metric === '优化' ? 'optimization' : 'listing', String(focus.shopId), focus.sku]) : '';
      const visible = products.filter(product => (!focus || product.key === focusKey) && `${product.sku} ${product.shop} ${product.person.name}`.toLowerCase().includes(query));
      const selected = visible.find(product => product.key === selectedKey) || visible[0];
      selectedKey = selected?.key || '';
      tableRows.innerHTML = visible.map(product => {
        const active = product.key === selectedKey;
        const review = reviewFor(product);
        return `<tr class="${active ? 'al-audit-selected' : ''}"><th scope="row"><button type="button" class="al-exemption-button" data-audit-product="${escape(product.key)}" aria-pressed="${active}">${escape(product.sku)}</button></th><td>${escape(product.person.name)}<small>${escape(product.shop)}</small></td><td>${date(product.date)}</td><td>${product.proofs} 张</td><td class="al-quality-${review?.result || 'pending'}">${label(review)}</td></tr>`;
      }).join('') || '<tr><td colspan="5" class="al-empty">没有匹配的商品记录</td></tr>';
      list.scrollTop = scroll;
      if (!selected) { detail.innerHTML = '<p class="al-empty">请选择一条有 SKU 的商品记录。</p>'; return; }
      const review = reviewFor(selected);
      const phase = auditPhase(review);
      const rework = phase === 'rework' || phase === 'closed';
      const recheck = phase === 'recheck';
      const checkLabel = recheck ? '复验' : '抽查';
      const fields = rework
        ? `<label>返工凭证<input name="audit-proof" required maxlength="250" placeholder="返工截图编号、链接或任务编号"></label><label>返工说明<textarea name="audit-reason" required maxlength="250" placeholder="填写已修正的内容"></textarea></label>`
        : `<label>${checkLabel}结果<select name="audit-result" required><option value="">请选择</option><option value="approved"${!recheck && phase === 'approved' ? ' selected' : ''}>合格</option><option value="returned">不合格</option></select></label><label>${checkLabel}说明<textarea name="audit-reason" maxlength="250" placeholder="不合格时需填写原因"></textarea></label>`;
      const action = rework ? '登记返工提交' : recheck ? '保存复验并同步绩效' : '保存并同步绩效';
      const controls = canReview && selected.person.canEdit ? `<form data-report-audit-form="${rework ? 'rework' : recheck ? 'recheck' : 'review'}">${fields}<p data-audit-error role="alert"></p><div class="al-audit-actions"><button class="al-settings-button" type="submit">${action}</button>${phase === 'rework' ? '<button class="al-exemption-button" type="button" data-audit-close-case>按不合格结案</button>' : ''}${review?.result ? '<button class="al-exemption-button" type="button" data-audit-revoke>撤销抽查</button>' : ''}</div></form>`
        : `<p>查看权限 · ${label(review)}</p>${review?.reason ? `<p>${escape(review.reason)}</p>` : ''}`;
      const history = auditHistory(review);
      const timeline = history.length ? `<section class="al-audit-timeline" aria-label="抽查返工复验记录"><h3>处理记录</h3><ol>${[...history].reverse().map(event => `<li><b>${auditActions[event.action]}${event.result ? ` · ${event.result === 'approved' ? '合格' : '不合格'}` : ''}</b><small>${event.at ? localStamp.format(new Date(event.at)) + ' · ' : ''}${escape(event.actor || '抽查人')}</small>${event.reason ? `<p>${escape(event.reason)}</p>` : ''}${event.proof ? `<p>返工凭证 ${escape(event.proof)}</p>` : ''}</li>`).join('')}</ol></section>` : '';
      detail.innerHTML = `<h3>${escape(selected.sku)}</h3><p>${escape(selected.person.name)} · ${escape(selected.shop)}</p><p>${date(selected.date)} · ${targetLabels[metric]} · ${selected.proofs} 张凭证</p><p class="al-audit-phase"><strong>${label(review)}</strong></p>${controls}${notice ? `<p class="al-exemption-notice" role="status">${escape(notice)}</p>` : ''}${timeline}`;
    }

    function auditHistory(review) {
      return review?.history || (review?.result ? [{ action: 'review', result: review.result, reason: review.reason }] : []);
    }

    async function saveProduct(action, values = {}) {
      if (!canReview) return;
      const product = products.find(item => item.key === selectedKey);
      if (!product?.person.canEdit) return;
      const current = demo ? store : readLocalMap(qualityStorage);
      const entries = { ...current[period.month] };
      const kind = metric === 'listing' ? 'basic' : 'evidence';
      const reference = `${product.shop} · ${product.sku}`;
      const previous = entries[product.person.id] || [];
      const prior = previous.find(item => item.id === selectedKey);
      const phase = auditPhase(prior);
      const permitted = { review: ['pending', 'approved'], rework: ['rework', 'closed'], recheck: ['recheck'], close: ['rework'], revoke: ['approved', 'rework', 'recheck', 'closed'] };
      const error = detail.querySelector('[data-audit-error]');
      if (!permitted[action].includes(phase)) { error.textContent = '这条记录已更新，请重新打开抽查明细。'; return; }
      const event = { action, ...values, at: new Date().toISOString() };
      const records = previous.filter(item => item.id !== selectedKey && (action !== 'review' || item.kind !== kind || item.reference !== reference));
      const result = action === 'revoke' ? null : values.result || prior?.result;
      const nextPhase = action === 'rework' ? 'recheck' : action === 'close' ? 'closed' : result === 'returned' ? 'rework' : '';
      entries[product.person.id] = [...records, { id: selectedKey, reference, kind, date: product.date, product: { metric, shop: product.shop, shopId: product.shopId, sku: product.sku }, local: true, result, phase: nextPhase, reason: values.result ? values.reason : prior?.reason || '', history: [...auditHistory(prior), event] }];
      const next = { ...current, [period.month]: entries };
      try { await remote.write(qualityStorage, next); } catch (problem) { error.textContent = problem.message; return; }
      store = readLocalMap(qualityStorage);
      paintAudit(action === 'rework' ? '已登记返工提交，等待复验。' : action === 'revoke' ? '已撤销，绩效试算已更新。' : '已保存，同步到助理人效。');
    }

    dialog.oninput = event => { if (event.target === search) paintAudit(); };
    dialog.onchange = event => {
      if (!['audit-month', 'audit-metric'].includes(event.target.name)) return;
      period = months.find(item => item.month === dialog.querySelector('[name="audit-month"]').value);
      metric = dialog.querySelector('[name="audit-metric"]').value;
      products = reportProducts(period, metric);
      selectedKey = '';
      list.scrollTop = 0;
      paintAudit();
    };
    dialog.onclick = event => {
      const button = event.target.closest('button');
      if (button?.hasAttribute('data-report-audit-close')) { dialog.close(); return; }
      if (button?.hasAttribute('data-audit-revoke')) { saveProduct('revoke'); return; }
      if (button?.hasAttribute('data-audit-close-case')) { saveProduct('close'); return; }
      if (!button?.dataset.auditProduct) return;
      selectedKey = button.dataset.auditProduct;
      paintAudit();
      list.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    };
    dialog.onsubmit = event => {
      if (!event.target.hasAttribute('data-report-audit-form')) return;
      event.preventDefault();
      const inputs = new FormData(event.target);
      const action = event.target.dataset.reportAuditForm;
      const result = inputs.get('audit-result');
      const reason = String(inputs.get('audit-reason') || '').trim();
      const proof = String(inputs.get('audit-proof') || '').trim();
      if (action === 'rework') {
        if (!proof || !reason) { detail.querySelector('[data-audit-error]').textContent = '请填写返工凭证和说明。'; return; }
        saveProduct(action, { reason, proof });
        return;
      }
      if (!['approved', 'returned'].includes(result)) return;
      if (result === 'returned' && !reason) {
        detail.querySelector('[data-audit-error]').textContent = '请填写不合格原因。';
        return;
      }
      saveProduct(action, { result, reason });
    };
    paintAudit();
    dialog.showModal();
  }
