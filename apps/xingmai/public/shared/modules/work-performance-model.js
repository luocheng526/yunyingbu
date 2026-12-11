
  const productKeys = ['listing', 'sourcing', 'optimization'];
  const taskStatuses = { approved: '已验收', pending: '待验收', unfinished: '未完成' };
  const sum = (items, key) => items.reduce((total, item) => total + item[key], 0);
  const isAssistant = person => ['运营助理', '助理'].includes(person.role);
  const isAmount = value => Number.isSafeInteger(value) && value >= 0;
  const round = value => Math.round((value + Number.EPSILON) * 100) / 100;
  const countExempt = reports => reports.filter(report => report.status === 'exempt').length;

  function applyManualExemptions(reports, entries) {
    return reports.map(report => {
      const entry = entries?.[report.date];
      if (!entry?.reason || report.status === 'exempt') return report;
      return {
        ...report, status: 'exempt', late: false, awaitingDeadline: false,
        manualExemption: entry, sourceReport: report, reason: entry.reason,
      };
    });
  }

  function applyPlan(person, setting, rules, hasData, trialWindow) {
    const workDays = trialWindow?.totalDays ?? person.reports.filter(item => ['submitted', 'missing'].includes(item.status)).length;
    const bonus = typeof setting === 'number' ? setting : setting?.bonusCents;
    const targets = Object.fromEntries(productKeys.map(key => {
      const saved = setting?.targets?.[key];
      return [key, isAmount(saved) ? saved : hasData ? workDays * rules[key].dailyTarget : 0];
    }));
    return { ...person, bonusCents: isAmount(bonus) ? bonus : person.bonusCents, targets };
  }

  function collectRecords(records) {
    const deliveries = new Map();
    for (const record of records) {
      const key = record.deliveryId || record.reference;
      const prior = deliveries.get(key);
      if (prior) {
        prior.sources.push({ type: record.source, reference: record.reference });
        continue;
      }
      deliveries.set(key, { ...record, sources: [{ type: record.source, reference: record.reference }] });
    }
    return [...deliveries.values()];
  }

  function outputStats(person, records) {
    return person.shops.map(name => {
      const shopRecords = records.filter(record => record.shop === name);
      return { name, ...Object.fromEntries(productKeys.map(key => [key, sum(shopRecords, key)])) };
    });
  }

  function statusCounts(tasks) {
    return Object.fromEntries(Object.keys(taskStatuses).map(state => [state, tasks.filter(task => task.state === state).length]));
  }

  function onTime(task) {
    return task.state === 'approved' && task.acceptedAt && Date.parse(task.acceptedAt) <= Date.parse(task.deadline);
  }

  function monthTrialWindow(info) {
    if (!info?.lastShopReport && !info?.partial) return null;
    const [year, month, through] = info.to.split('-').map(Number);
    const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (!info.partial && (through < 2 || through >= totalDays)) return null;
    const elapsedDays = through - 1;
    const previous = new Date(`${info.to}T00:00:00Z`);
    previous.setUTCDate(previous.getUTCDate() - 1);
    return { totalDays, elapsedDays, through: previous.toISOString().slice(0, 10) };
  }

  function bonusForScore(base, score) {
    return Number((BigInt(base) * BigInt(Math.round(score * 100)) + 5000n) / 10000n);
  }

  function qualitySample(reviews, key) {
    const reviewed = reviews.filter(review => review.kind === key);
    return { actual: reviewed.filter(review => review.result === 'approved').length, target: reviewed.length };
  }

  function calculateTrial(person, rules, window, qualityReviews = []) {
    if (!window || !person.imported) return null;
    const inRange = date => date && date.slice(0, 10) <= window.through;
    const reports = person.reports.filter(report => inRange(report.date));
    const exemptDays = countExempt(reports);
    const projectedWorkDays = Math.max(0, window.totalDays - countExempt(person.reports));
    const stores = (person.imported.storeReports || []).filter(row => inRange(row.date));
    const trialReviews = qualityReviews.filter(review => inRange(review.date));
    const stageTarget = key => Math.ceil(person.targets[key] * window.elapsedDays / window.totalDays);
    const available = person.imported.sourcingAvailable ? productKeys : ['listing', 'optimization'];
    const samples = available.map(key => {
      const goods = stores.flatMap(row => (row.metrics[key]?.products || []).filter(item => item.sku && item.proofs > 0).map(item => JSON.stringify([row.shopId || row.shop, item.sku])));
      const reported = new Set(goods);
      const marks = new Map(trialReviews.filter(review => review.product?.metric === key)
        .map(review => [JSON.stringify([review.product.shopId || review.product.shop, review.product.sku]), review.result])
        .filter(([product]) => reported.has(product)));
      const rejected = [...marks.values()].filter(result => result === 'returned').length;
      const approved = marks.size - rejected;
      const pendingReview = reported.size - marks.size;
      const actual = approved + pendingReview;
      const target = stageTarget(key);
      return { key, actual, target, pending: false, rejected, approved, pendingReview };
    });
    const due = person.assignedTasks.filter(task => task.category !== 'output' && inRange(task.dueAt));
    const done = due.filter(task => task.state === 'approved' && inRange(task.completedAt));
    const lateUnknown = done.filter(task => !task.acceptedAt).length;
    samples.push(
      { key: 'completion', actual: done.length, target: due.length, pending: false },
      { key: 'timeliness', actual: done.filter(onTime).length, target: due.length, pending: false },
      ...(!person.imported.sourcingAvailable ? [{ key: 'sourcing', actual: null, target: stageTarget('sourcing'), pending: true }] : []),
      ...['basic', 'evidence'].map(key => {
        const sample = qualitySample(trialReviews, key);
        return sample.target ? { key, ...sample, pending: false } : { key, actual: null, target: null, pending: true };
      }),
    );
    const metrics = Object.entries(rules).map(([key, rule]) => {
      const sample = samples.find(item => item.key === key);
      const earned = !sample.pending && sample.target ? round(Math.min(1, sample.actual / sample.target) * rule.points) : null;
      return { ...rule, ...sample, earned };
    });
    const score = round(sum(metrics.map(metric => ({ earned: metric.earned ?? 0 })), 'earned'));
    const gross = bonusForScore(person.bonusCents, score);
    const missing = reports.filter(report => report.status === 'missing').length;
    const pendingDays = reports.filter(report => report.status === 'pending' && !report.awaitingDeadline).length;
    const dayCents = projectedWorkDays ? Math.floor(gross / projectedWorkDays) : 0;
    const remainingCents = projectedWorkDays ? gross % projectedWorkDays : 0;
    const deductions = reports.filter(report => report.status !== 'exempt').flatMap((report, index) => report.status === 'missing'
      ? [{ ...report, cents: dayCents + Number(index < remainingCents) }] : []);
    const deduction = sum(deductions, 'cents');
    const covered = sum(metrics.filter(metric => metric.earned !== null), 'points');
    const unclassified = due.filter(task => task.category === 'unclassified').length;
    const pendingReview = due.filter(task => task.state === 'pending').length;
    return { ...window, metrics, score, covered, gross, deduction, deductions, amount: gross - deduction, missing, pendingDays, exemptDays, projectedWorkDays, unclassified, pendingReview, lateUnknown };
  }

  function calculate(person, rules) {
    const records = collectRecords(person.records);
    const shops = outputStats(person, records);
    const otherTasks = person.assignedTasks.filter(task => task.category === 'other' && task.dueForScore !== false);
    const unclassified = person.assignedTasks.filter(task => task.category === 'unclassified' && task.dueForScore !== false);
    const otherStats = statusCounts(otherTasks);
    const taskStats = statusCounts(person.assignedTasks);
    const required = person.reports.filter(report => ['submitted', 'missing'].includes(report.status));
    const pendingDays = person.reports.filter(report => report.status === 'pending' && !report.awaitingDeadline);
    const awaitingDays = person.reports.filter(report => report.awaitingDeadline).length;
    const exemptDays = countExempt(person.reports);
    const missing = required.filter(report => report.status === 'missing');
    const qualityApplies = productKeys.some(key => person.targets[key] > 0);
    const samples = Object.fromEntries(productKeys.map(key => [key, { actual: sum(shops, key), target: person.targets[key], applies: person.targets[key] > 0 }]));
    for (const key of ['basic', 'evidence']) {
      samples[key] = { ...qualitySample(person.qualityReviews, key), applies: qualityApplies };
    }
    samples.completion = { actual: otherStats.approved, target: otherTasks.length, applies: otherTasks.length > 0 };
    samples.timeliness = { actual: otherTasks.filter(onTime).length, target: otherTasks.length, applies: otherTasks.length > 0 };
    const metrics = Object.entries(rules).map(([key, rule]) => {
      const sample = samples[key];
      const earned = sample.applies && sample.target > 0 ? round(Math.min(1, sample.actual / sample.target) * rule.points) : null;
      return { key, ...rule, ...sample, earned };
    });
    const applicable = metrics.filter(metric => metric.applies);
    const possible = sum(applicable, 'points');
    const enoughEvidence = applicable.every(metric => metric.earned !== null);
    const score = possible && enoughEvidence ? round(sum(applicable, 'earned') / possible * 100) : null;
    const gross = score === null ? null : bonusForScore(person.bonusCents, score);
    const dailyBase = required.length && !pendingDays.length && !awaitingDays && gross !== null ? Math.floor(gross / required.length) : null;
    const deductions = dailyBase === null ? [] : required.flatMap((report, index) => report.status === 'missing'
      ? [{ ...report, cents: dailyBase + Number(index < gross % required.length) }] : []);
    const deduction = sum(deductions, 'cents');
    const blockers = [];
    if (person.pendingClaims.length) blockers.push({ key: 'quality', count: person.pendingClaims.length, reason: '日报申报待核验' });
    if (taskStats.pending) blockers.push({ key: 'tasks', count: taskStats.pending, reason: '任务待验收' });
    if (unclassified.length) blockers.push({ key: 'tasks', count: unclassified.length, reason: '任务类别待核对' });
    if (!enoughEvidence) blockers.push({ key: 'quality', count: 1, reason: '质量样本待核对' });
    if (!possible || !required.length) blockers.push({ key: 'bonus', count: 1, reason: '适用指标或应交日待核对' });
    if (pendingDays.length) blockers.push({ key: 'reports', count: pendingDays.length, reason: '天日报应交状态待核对', unit: '' });
    if (awaitingDays) blockers.push({ key: 'reports', count: awaitingDays, reason: '天日报未到截止', unit: '' });
    if (person.imported && !person.records.length && !person.qualityReviews.length) blockers.push({ key: 'quality', count: 1, reason: '业务凭证和抽查记录待核对' });
    return {
      ...person, records, shops, metrics, score, possible, gross, dailyBase, deduction, deductions, required, missing, pendingDays, awaitingDays, exemptDays, blockers,
      listing: samples.listing.actual, sourcing: samples.sourcing.actual, optimization: samples.optimization.actual,
      taskStats, paid: dailyBase === null ? null : gross - deduction,
    };
  }

  export const model = { calculate, calculateTrial, monthTrialWindow, applyPlan, applyManualExemptions, onTime, isAssistant, productKeys, taskStatuses };
