
  const productKeys = ['listing', 'sourcing', 'optimization'];
  const qualityProductTypes = { basic: 'listing', evidence: 'optimization' };
  const profileBudgets = { shop: { product: 65, tasks: 25, reports: 10 }, tasks: { product: 25, tasks: 65, reports: 10 } };
  const taskProfileWeights = { listing: 10, sourcing: 13, optimization: 7, completion: 20, timeliness: 10 };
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

  const productKey = (shop, sku) => JSON.stringify([String(shop.shopId || shop.shop), String(sku).trim()]);

  function productChecks(stores, reviews) {
    return Object.fromEntries(Object.entries(qualityProductTypes).map(([kind, type]) => {
      const details = stores.map(report => ({ report, metric: report.metrics?.[type] }));
      const submitted = new Set(details.flatMap(({ report, metric }) => (metric?.products || [])
        .filter(product => String(product.sku || '').trim()).map(product => productKey(report, product.sku))));
      const unidentified = details.reduce((total, { metric }) => total + (metric?.unidentified || 0), 0);
      const results = new Map();
      for (const review of reviews) {
        if (review.kind !== kind || review.product?.metric !== type) continue;
        const key = productKey(review.product, review.product.sku);
        if (submitted.has(key) && ['approved', 'returned'].includes(review.result)) results.set(key, review.result);
      }
      const target = submitted.size + unidentified;
      const checked = results.size;
      const actual = [...results.values()].filter(result => result === 'approved').length;
      return [kind, { actual, target, checked, unidentified, pendingReview: target - checked, pending: !target || checked < target }];
    }));
  }

  const bucket = group => group === 'tasks' || group === 'reports' ? group : 'product';
  const appliesToTarget = (key, targets) => targets[qualityProductTypes[key] || key] > 0;

  function rulesForProfile(baseRules, profile) {
    const budgets = profileBudgets[profile] || profileBudgets.shop;
    const reporting = { label: '日报提交', group: 'reports', points: budgets.reports };
    return Object.fromEntries(Object.entries({ ...baseRules, reporting }).map(([key, rule]) => [key, {
      ...rule, points: (profile === 'tasks' ? taskProfileWeights[key] : undefined) ?? rule.points,
      bucketPoints: budgets[bucket(rule.group)],
    }]));
  }

  function distributePoints(items, cap = items[0]?.bucketPoints ?? sum(items, 'basePoints')) {
    const applicable = items.filter(metric => metric.applies);
    const base = sum(applicable, 'basePoints');
    if (!base) return [];
    const budget = Math.round(cap * 100);
    const shares = applicable.map(metric => {
      const scaled = budget * metric.basePoints;
      return { key: metric.key, whole: Math.floor(scaled / base), remainder: scaled % base };
    });
    // Assign leftover hundredths by largest remainder so the displayed weights add up to the bucket cap.
    const remaining = budget - sum(shares, 'whole');
    return shares.sort((left, right) => right.remainder - left.remainder)
      .map((share, index) => [share.key, (share.whole + Number(index < remaining)) / 100]);
  }

  function allocatePoints(items) {
    const product = items.filter(metric => bucket(metric.group) === 'product');
    const tasks = items.filter(metric => metric.group === 'tasks');
    const reports = items.filter(metric => metric.group === 'reports');
    const unusedProductCap = product.some(metric => metric.applies) ? 0 : (product[0]?.bucketPoints ?? 0);
    const taskCap = tasks[0]?.bucketPoints ?? sum(tasks, 'basePoints');
    return new Map([
      ...distributePoints(product),
      ...distributePoints(tasks, taskCap + unusedProductCap),
      ...distributePoints(reports),
    ]);
  }

  function plannedWeights(rules, targets) {
    const items = Object.entries(rules).map(([key, rule]) => ({
      key, ...rule, basePoints: rule.points, applies: bucket(rule.group) !== 'product' || appliesToTarget(key, targets),
    }));
    return allocatePoints(items);
  }

  function scoreMetrics(rules, samples, partial) {
    const items = Object.entries(rules).map(([key, rule]) => ({ key, ...rule, ...samples[key], basePoints: rule.points }));
    const weights = allocatePoints(items);
    const metrics = items.map(metric => {
      const points = weights.get(metric.key) ?? 0;
      const earned = metric.applies && !metric.pending && metric.target > 0 ? round(Math.min(1, metric.actual / metric.target) * points) : null;
      return { ...metric, points, earned };
    });
    const applicable = metrics.filter(metric => metric.applies);
    const graded = applicable.filter(metric => metric.earned !== null);
    const possible = round(sum(applicable, 'points'));
    const covered = round(sum(graded, 'points'));
    const complete = applicable.length === graded.length;
    const score = possible && covered && (partial || complete) ? round(sum(graded, 'earned') / possible * 100) : null;
    return { metrics, possible, covered, score };
  }

  function reportSample(required, missing, unverified) {
    return { actual: required - missing, target: required, pending: unverified > 0, applies: required + unverified > 0 };
  }

  function calculateTrial(person, rules, window, qualityReviews = []) {
    if (!window || !person.imported) return null;
    const inRange = date => date && date.slice(0, 10) <= window.through;
    const reports = person.reports.filter(report => inRange(report.date));
    const stores = (person.imported.storeReports || []).filter(row => inRange(row.date));
    const trialReviews = qualityReviews.filter(review => inRange(review.date));
    const checks = productChecks(stores, trialReviews);
    const stageTarget = key => Math.ceil(person.targets[key] * window.elapsedDays / window.totalDays);
    const available = person.imported.sourcingAvailable ? productKeys : ['listing', 'optimization'];
    const samples = Object.fromEntries(available.map(key => {
      const goods = stores.flatMap(row => (row.metrics[key]?.products || []).filter(item => item.sku && item.proofs > 0).map(item => productKey(row, item.sku)));
      const reported = new Set(goods);
      const marks = new Map(trialReviews.filter(review => review.product?.metric === key)
        .map(review => [productKey(review.product, review.product.sku), review.result])
        .filter(([product]) => reported.has(product)));
      const rejected = [...marks.values()].filter(result => result === 'returned').length;
      const approved = marks.size - rejected;
      const pendingReview = reported.size - marks.size;
      const actual = approved + pendingReview;
      const target = stageTarget(key);
      return [key, { actual, target, applies: appliesToTarget(key, person.targets), pending: false, rejected, approved, pendingReview }];
    }));
    if (!person.imported.sourcingAvailable) samples.sourcing = { actual: null, target: stageTarget('sourcing'), applies: appliesToTarget('sourcing', person.targets), pending: true };
    for (const [key, check] of Object.entries(checks)) {
      samples[key] = { ...check, applies: appliesToTarget(key, person.targets) };
    }
    const due = person.assignedTasks.filter(task => task.category !== 'output' && inRange(task.dueAt));
    const done = due.filter(task => task.state === 'approved' && inRange(task.completedAt));
    const lateUnknown = done.filter(task => !task.acceptedAt).length;
    const missing = reports.filter(report => report.status === 'missing').length;
    const pendingDays = reports.filter(report => report.status === 'pending' && !report.awaitingDeadline).length;
    samples.completion = { actual: done.length, target: due.length, applies: due.length > 0 };
    samples.timeliness = { actual: done.filter(onTime).length, target: due.length, applies: due.length > 0 };
    samples.reporting = reportSample(missing + reports.filter(report => report.status === 'submitted').length, missing, pendingDays);
    const assessment = scoreMetrics(rules, samples, true);
    const gross = assessment.score === null ? null : bonusForScore(person.bonusCents, assessment.score);
    const unclassified = due.filter(task => task.category === 'unclassified').length;
    const pendingReview = due.filter(task => task.state === 'pending').length;
    return { ...window, ...assessment, gross, amount: gross, pendingDays, unclassified, pendingReview, lateUnknown };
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
    const checks = productChecks(person.imported?.storeReports || [], person.qualityReviews);
    const samples = Object.fromEntries(productKeys.map(key => [key, { actual: sum(shops, key), target: person.targets[key], applies: appliesToTarget(key, person.targets) }]));
    if (person.imported?.sourcingAvailable === false) Object.assign(samples.sourcing, { actual: null, pending: true });
    for (const [key, check] of Object.entries(checks)) {
      samples[key] = { ...check, applies: appliesToTarget(key, person.targets) };
    }
    samples.completion = { actual: otherStats.approved, target: otherTasks.length, applies: otherTasks.length > 0 };
    samples.timeliness = { actual: otherTasks.filter(onTime).length, target: otherTasks.length, applies: otherTasks.length > 0 };
    samples.reporting = reportSample(required.length, missing.length, pendingDays.length + awaitingDays);
    const assessment = scoreMetrics(rules, samples, false);
    const gross = assessment.score === null ? null : bonusForScore(person.bonusCents, assessment.score);
    const blockers = [];
    if (person.pendingClaims.length) blockers.push({ key: 'quality', count: person.pendingClaims.length, reason: '日报申报待核验' });
    if (taskStats.pending) blockers.push({ key: 'tasks', count: taskStats.pending, reason: '任务待验收' });
    if (unclassified.length) blockers.push({ key: 'tasks', count: unclassified.length, reason: '任务类别待核对' });
    if (assessment.metrics.some(metric => metric.group === 'quality' && metric.applies && metric.earned === null)) blockers.push({ key: 'quality', count: 1, reason: '质量样本待核对' });
    if (!assessment.possible) blockers.push({ key: 'bonus', count: 1, reason: '适用指标待核对' });
    if (pendingDays.length) blockers.push({ key: 'reports', count: pendingDays.length, reason: '天日报应交状态待核对', unit: '' });
    if (awaitingDays) blockers.push({ key: 'reports', count: awaitingDays, reason: '天日报未到截止', unit: '' });
    if (person.imported && !person.records.length && !person.qualityReviews.length) blockers.push({ key: 'quality', count: 1, reason: '业务凭证和抽查记录待核对' });
    return {
      ...person, ...assessment, records, shops, productChecks: checks, gross, required, missing, pendingDays, awaitingDays, exemptDays, blockers,
      listing: samples.listing.actual, sourcing: samples.sourcing.actual, optimization: samples.optimization.actual,
      taskStats, paid: gross,
    };
  }

  function assess(person, rules, window) {
    const result = calculate(person, rules);
    const trial = calculateTrial(person, rules, window, person.qualityReviews);
    const current = trial || result;
    return { ...result, trial, metrics: current.metrics, scoreBasis: current.possible, points: current.score, amount: trial ? trial.amount : result.paid };
  }

  export const model = { calculate, calculateTrial, assess, rulesForProfile, plannedWeights, monthTrialWindow, applyPlan, applyManualExemptions, onTime, isAssistant, productKeys, taskStatuses };
