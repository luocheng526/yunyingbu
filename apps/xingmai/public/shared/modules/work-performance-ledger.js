import { remote } from './work-performance-state.js';

  const storageKey = 'xm-work-assistant-settlement-ledger';
  const zone = 'Asia/Taipei';
  const dateFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const stampFormatter = new Intl.DateTimeFormat('zh-CN', { timeZone: zone, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const currency = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' });
  const points = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
  const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const money = cents => cents == null ? '待核算' : currency.format(cents / 100);
  const decimal = cents => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
  const profileNames = { shop: '店铺产出型', tasks: '任务协作型' };
  const labels = { lock: '锁账', payment: '登记发放', correction: '更正发放记录', reopen: '撤回锁账' };

  const read = () => remote.read(storageKey);

  function state(events = []) {
    let bill = null;
    let payment = null;
    for (const event of events) {
      if (event.type === 'lock') bill = event.bill;
      if (event.type === 'reopen') { bill = null; payment = null; }
      if (event.type === 'payment' || event.type === 'correction') payment = event.payment;
    }
    return { bill, payment, events };
  }

  function summarize(month, demo) {
    return Object.fromEntries(Object.entries(read(demo)[month] || {}).map(([id, events]) => [id, state(events)]));
  }

  function reviewItems(person, month, coverage) {
    const end = new Date(`${month}-01T00:00:00Z`);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    const first = `${month}-01`;
    const last = end.toISOString().slice(0, 10);
    const items = [];
    if (!person.profile) items.push('本月分工待设置');
    else if (!person.locked) items.push('本月分工待确认');
    if (coverage?.from !== first || coverage?.to !== last || person.trial) items.push(`记录尚未覆盖整月${coverage?.to ? `，快照截至 ${coverage.to}` : ''}`);
    if (person.trial) {
      const pending = person.trial.metrics.filter(metric => metric.applies && metric.earned === null);
      for (const metric of pending) {
        items.push(metric.group === 'quality' && metric.pendingReview
          ? `${metric.label}还有 ${metric.pendingReview} 件商品待检查`
          : `${metric.label}待补样本`);
      }
      const { pendingReview, unclassified, pendingDays } = person.trial;
      if (pendingReview) items.push(`${pendingReview} 项到期任务待验收`);
      if (unclassified) items.push(`${unclassified} 项到期任务待归类`);
      if (pendingDays) items.push(`${pendingDays} 天日报应交状态待核对`);
    } else {
      items.push(...person.blockers.map(item => `${item.count} ${item.reason}`));
    }
    const applies = new Set(person.metrics.filter(metric => metric.group === 'quality' && metric.applies).map(metric => metric.key));
    const openRework = person.qualityReviews.filter(review => applies.has(review.kind) && review.product && review.result === 'returned' && review.phase !== 'closed');
    if (openRework.length) items.push(`${openRework.length} 项商品仍待返工或复验`);
    return items;
  }

  function snapshot(person, coverage, issues, mode, note) {
    const trial = person.trial;
    return {
      mode, note, issues, through: trial?.through ?? coverage?.to,
      profile: person.profile, bonusCents: person.bonusCents, targets: person.targets,
      points: person.points, amount: person.amount, scoreBasis: person.scoreBasis, gross: trial ? trial.gross : person.gross,
      metrics: person.metrics, partial: Boolean(trial),
      quality: person.qualityReviews.map(({ date, reference, kind, result, phase }) => ({ date, reference, kind, result, phase })),
    };
  }

  function renderHistory(events) {
    if (!events.length) return '<p class="al-empty">本月暂无结算操作记录</p>';
    return '<ol>' + [...events].reverse().map(event => {
      const summary = event.bill ? `${event.bill.mode === 'rehearsal' ? '演练锁账' : '月末锁账'} · ${money(event.bill.amount)}`
        : event.payment ? `${labels[event.type]} · ${money(event.payment.cents)}` : labels[event.type];
      const note = event.bill?.note || event.payment?.note || event.note;
      const payment = event.payment ? `<p>${escape(event.payment.date)} · ${escape(event.payment.reference)}</p>` : '';
      return `<li><b>${summary}</b><small>${stampFormatter.format(new Date(event.at))} · ${escape(event.actor || '经办人')}</small>${payment}${note ? `<p>${escape(note)}</p>` : ''}</li>`;
    }).join('') + '</ol>';
  }

  function centsFrom(value) {
    const cleaned = String(value ?? '').trim();
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(cleaned)) return null;
    const [whole, decimals = ''] = cleaned.split('.');
    const cents = Number(whole) * 100 + Number(decimals.padEnd(2, '0'));
    return Number.isSafeInteger(cents) ? cents : null;
  }

  function open(dialog, { month, people, selectedId, coverage, demo, canModify = () => false, onChange }) {
    if (!people.length) return;
    let person = people.find(item => item.id === selectedId) || people[0];
    const today = dateFormatter.format(new Date());

    function render(notice = '') {
      const ledger = summarize(month, demo);
      const { bill, payment, events } = ledger[person.id] || state();
      const writable = canModify(person);
      const issues = bill?.issues || reviewItems(person, month, coverage);
      const mode = bill?.mode ?? (issues.length ? 'rehearsal' : 'closing');
      const amount = bill?.amount ?? person.amount;
      const gross = bill ? bill.gross : person.trial ? person.trial.gross : person.gross;
      const final = Object.values(ledger).filter(item => item.bill?.mode === 'closing');
      const rehearsals = Object.values(ledger).filter(item => item.bill?.mode === 'rehearsal');
      const paid = final.filter(item => item.payment);
      const status = payment ? '已登记发放' : bill ? '已锁账' : '待锁账';
      const details = (bill?.deductions || []).map(item => `${item.date.slice(5)} ${money(item.cents)}`).join('、');
      const score = bill?.points ?? person.points;
      const report = (bill?.metrics || person.metrics).find(metric => metric.key === 'reporting');
      const reportScore = report ? ` · 日报分 ${!report.applies ? '免考' : report.earned === null ? '待核对' : `${points.format(report.earned)} / ${report.points} 分`}` : '';
      const target = bill?.targets ?? person.targets;
      const check = issues.length ? `<ul>${issues.map(issue => `<li>${escape(issue)}</li>`).join('')}</ul>` : '<p>本月分工、任务、日报及计分样本已具备锁账条件。</p>';
      const lockForm = writable && !bill && amount !== null ? `<form data-ledger-form="lock"><label>复核说明<textarea name="note" maxlength="250" placeholder="例如：已核对日报缺交日期"></textarea></label><label class="al-ledger-check"><input type="checkbox" name="ack" required> 已核对金额和待核对事项</label><button type="submit" class="al-settings-button">${mode === 'rehearsal' ? '演练锁账' : '确认月末锁账'}</button></form>` : '';
      const payForm = writable && bill ? `<details${payment ? '' : ' open'}><summary>${payment ? '更正发放记录' : '登记发放'}</summary><form data-ledger-form="payment"><div class="al-ledger-fields"><label>实发金额（元）<input name="paid-amount" inputmode="decimal" required value="${decimal(payment?.cents ?? bill.amount)}"></label><label>发放日期<input name="paid-date" type="date" required max="${today}" value="${escape(payment?.date || today)}"></label></div><label>发放凭证或编号<input name="paid-reference" maxlength="180" required value="${escape(payment?.reference || '')}" placeholder="流水号、凭证编号或零元结算说明"></label><label>${payment ? '更正说明' : '发放说明'}<textarea name="payment-note" maxlength="250" placeholder="实发有差额时填写原因"></textarea></label><button type="submit" class="al-settings-button">${payment ? '保存更正记录' : '保存发放记录'}</button></form></details>` : '';
      const reopen = writable && bill && !payment ? '<details><summary>撤回未发放锁账</summary><form data-ledger-form="reopen"><label>撤回原因<input name="note" required maxlength="250"></label><button type="submit" class="al-exemption-button">撤回锁账</button></form></details>' : '';
      dialog.innerHTML = `<div class="al-bases-form"><header><div><h2 id="al-ledger-title">月末结算</h2><p>${escape(month)} · 结算记录</p></div><button type="button" class="al-exemption-button" data-ledger-close>关闭</button></header>
        <div class="al-ledger-toolbar"><label>助理 <select name="ledger-person" aria-label="选择结算助理">${people.map(item => `<option value="${escape(item.id)}"${item.id === person.id ? ' selected' : ''}>${escape(item.name)} · ${escape(item.team)}</option>`).join('')}</select></label><small>月结锁账 ${final.length} 人 · 月结实发 ${money(paid.reduce((sum, item) => sum + item.payment.cents, 0))} · 演练 ${rehearsals.length} 人</small></div>
        <div class="al-ledger-body"><section class="al-ledger-review"><header><div><h3>${mode === 'rehearsal' ? '演练账单' : '月结账单'}</h3><small>${escape(bill?.through || person.trial?.through || coverage?.to || '日期待核对')} · ${profileNames[bill?.profile || person.profile] || '分工待设置'}</small></div><strong data-ledger-status>${status}</strong></header>
        <dl class="al-ledger-figures"><div><dt>${bill ? '锁账应发' : '本次试算'}</dt><dd data-ledger-due>${money(amount)}</dd></div><div><dt>实发登记</dt><dd data-ledger-paid>${payment ? money(payment.cents) : '—'}</dd></div></dl>
        <p>绩效基数 ${money(bill?.bonusCents ?? person.bonusCents)} · 人效分 ${score == null ? '—' : `${points.format(score)} 分`}${reportScore} · 评分后 ${money(gross)}${bill?.deduction ? ` · 日报扣减 ${money(bill.deduction)}` : ''}</p>
        <p>月目标 上品 ${target.listing} · 选品 ${target.sourcing} · 优化 ${target.optimization}</p>${details ? `<small>缺交扣减 ${escape(details)}</small>` : ''}
        ${payment ? `<p data-ledger-difference>实发与锁账差额 ${money(payment.cents - bill.amount)}</p>` : ''}
        <section class="al-ledger-checks"><h3>${bill ? '锁账时的复核记录' : '锁账前复核'}</h3>${check}${mode === 'rehearsal' && !bill ? '<small>当前记录可用于演练。演练账单与月结分开登记。</small>' : ''}</section>
        ${writable ? '' : '<small>该助理的结算记录仅可查看。</small>'}${lockForm}${payForm}${reopen}<p data-ledger-error role="alert"></p>${notice ? `<p class="al-exemption-notice" role="status">${escape(notice)}</p>` : ''}</section>
        <section class="al-ledger-history"><h3>结算记录</h3>${renderHistory(events)}</section></div></div>`;
    }

    dialog.onchange = event => {
      if (event.target.name !== 'ledger-person') return;
      person = people.find(item => item.id === event.target.value);
      render();
      dialog.querySelector('[name="ledger-person"]').focus({ preventScroll: true });
    };
    dialog.onclick = event => { if (event.target.closest('[data-ledger-close]')) dialog.close(); };
    dialog.onsubmit = async event => {
      event.preventDefault();
      if (!canModify(person)) return;
      const form = event.target;
      const action = form.dataset.ledgerForm;
      const values = new FormData(form);
      const stored = read(demo);
      const ledger = { ...stored[month] };
      const current = state(ledger[person.id]);
      const error = dialog.querySelector('[data-ledger-error]');
      const note = String(values.get('note') || '').trim();
      const stamp = new Date().toISOString();
      let next;
      let notice;
      if (action === 'lock' && !current.bill && person.amount !== null && person.profile && values.has('ack')) {
        const issues = reviewItems(person, month, coverage);
        const mode = issues.length ? 'rehearsal' : 'closing';
        next = { type: 'lock', at: stamp, bill: snapshot(person, coverage, issues, mode, note) };
        notice = mode === 'rehearsal' ? '已保存演练锁账快照。' : '已保存月末锁账快照。';
      } else if (action === 'reopen' && current.bill && !current.payment && note) {
        next = { type: 'reopen', at: stamp, note };
        notice = '已撤回锁账，金额恢复随试算更新。';
      } else if (action === 'payment' && current.bill) {
        const cents = centsFrom(values.get('paid-amount'));
        const date = String(values.get('paid-date') || '');
        const reference = String(values.get('paid-reference') || '').trim();
        const explanation = String(values.get('payment-note') || '').trim();
        if (cents === null || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today || !reference) {
          error.textContent = '请填写有效的实发金额、发放日期和凭证。';
          return;
        }
        if ((cents !== current.bill.amount || current.payment) && !explanation) {
          error.textContent = '实发有差额或更正记录时，请填写说明。';
          return;
        }
        next = { type: current.payment ? 'correction' : 'payment', at: stamp, payment: { cents, date, reference, note: explanation } };
        notice = current.payment ? '已登记更正，原发放记录已保留。' : '已登记实发金额。';
      } else {
        error.textContent = '当前状态或填写内容有变化，请重新核对。';
        return;
      }
      const submit = event.submitter;
      if (submit?.disabled) return;
      if (submit) submit.disabled = true;
      try { await remote.ledger(month, person.id, { type: next.type, note: next.bill?.note || next.note, payment: next.payment }); }
      catch (problem) { error.textContent = problem.message; return; }
      finally { if (submit) submit.disabled = false; }
      if (action === 'lock') {
        const savedBill = summarize(month)[person.id]?.bill;
        notice = savedBill?.mode === 'closing' ? '已保存月末锁账快照。' : '已保存演练锁账快照。';
      }
      onChange();
      render(notice);
      dialog.querySelector('[name="ledger-person"]').focus({ preventScroll: true });
    };
    render();
    dialog.showModal();
  }

export { open, summarize, reviewItems, snapshot, state };
