(function () {
  if (window.XmChartMotion || !Element.prototype.animate || !window.IntersectionObserver) return;

  const pace = { metric: 950, fade: 240, countDelay: 70, line: 1250, ring: 1350, bar: 1100, stagger: 35, maxStagger: 210 };
  const curve = "cubic-bezier(.32,.08,.55,1)";
  const metricSelector = [
    ".xm-hm-kpis .xm-hm-value", ".xm-hm-team-kpis .xm-hm-value",
    ".xm-hm-live-cards .xm-hm-value", ".xm-hm-index-num", ".xm-hm-over-card > strong", ".xm-hm-week-kpis b",
    ".xm-hl-value", ".xm-paid .xm-ui-stat-grid .xm-ui-stat-card__value", ".han-paid .kpi-card > .value",
    ".wc-dashboard .wc-dash-metric > strong", ".wc-assistant-metric strong", ".wc-donut strong", ".wc-kpi > .value",
    ".hr-dashboard .xm-ui-stat-card__value", ".hr-dashboard-recruit-kpis b", ".hr-clock .hr-home-kpi-main > b",
    ".hr-effort-stat strong", "[data-motion-recruitment] [data-recruit-motion='value']",
    ".xr-kpi > strong", ".xr-live-values strong", ".ch-metrics .ch-card > .value", ".bd-kpi > b",
    ".org-hero-kpi .value", ".rights-watch-kpi .value", ".fb-kpi b",
    ".stores-workbench [data-kpi] .xm-ui-stat-card__value"
  ].join(", ");
  const fadeIn = [{ opacity: 0 }, { opacity: 1 }];
  const metricDuration = pace.countDelay + pace.metric;
  const metricFrames = [
    { opacity: 0, easing: "ease-out" },
    { opacity: 1, offset: pace.fade / metricDuration },
    { opacity: 1 }
  ];
  const chartTypes = [
    ["metric", metricSelector],
    ["line", "svg.xm-hm-line, svg.xm-hm-sales-svg, svg.xm-hl-spark, svg.ch-spark, svg.org-hero-spark, svg[aria-label='本模块任务与工时趋势']", "path[d], polyline[points], polygon[points], circle"],
    ["line", ".wc-trend-graph > svg", ".wc-overview-chart-area, .wc-overview-chart-line"],
    ["line", ".hr-chart-plot > svg, svg.hr-line", "polygon[points], polyline[points], circle"],
    ["line", ".bd-block > svg[viewBox='0 0 800 220'], .bd-operating-trend > svg", "path[stroke-width], circle"],
    ["line", ".xr-chart > svg", ".xr-today[d]:not([d='']), .xr-yesterday[d]:not([d=''])"],
    ["line", "canvas.competition-chart, [data-motion-recruitment] canvas[data-recruit-motion='trend']"],
    ["column", ".wc-trend-graph > svg", ".wc-dash-bar[height]:not([height='0'])"],
    ["bar", ".fb-category-list", ".fb-bar > i"],
    ["bar", ".bd-bars", ".bd-bar > i"],
    ["bar", ".hr-dashboard-ranks", ".hr-rank-track > i"],
    ["bar", ".wc-rank-bar, .hr-dashboard-meter", "i"],
    ["stackedBar", ".hr-demographic-bar"],
    ["stackedBar", ".hr-effort-list", ".hr-effort-score-track"],
    ["ring", ".wc-donut"],
    ["ringLayer", "[data-motion-recruitment] [data-recruit-motion='ring']"],
    ["svgRing", "svg.hr-donut", "circle[stroke-dasharray]"],
    ["svgRing", "svg.org-donut", "path[d]"]
  ];
  const pageControls = [
    ["button[data-view].is-on", "view"],
    ["[data-action='tab'][aria-current='page']", "id"],
    [".hr-tab[aria-selected='true']", "tab"],
    [".org-tab.is-active[data-pane]", "pane"],
    [".stores-tabs [data-page][aria-current='page']", "page"],
    ["[data-c-tab][aria-current='page']", "cTab"],
    ["[data-act='page'].is-on[data-page]", "page"],
    ["[data-act='tab'].is-on[data-tab]", "tab"],
    ["[data-act='shop-view'].is-on[data-view]", "view"],
    ["[data-act='view'].is-on[data-view]", "view"],
    ["[data-motion-recruitment] [data-motion-month]", "motionMonth"]
  ];
  const trendControls = [
    ["[data-action='chartMode'][aria-pressed='true']", "mode", ".wc-trend-graph > svg"],
    ["[data-recruit-trend-mode][aria-pressed='true']", "recruitTrendMode", "canvas[data-recruit-motion='trend']"]
  ];
  const plotSelector = chartTypes.map(([, selector]) => selector).join(", ");
  const contentSelector = [plotSelector, ...pageControls.map(([selector]) => selector), ...trendControls.map(([selector]) => selector)].join(", ");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function sweepFrames(start, box = "view-box") {
    const edge = ["50% -5%", "105% -5%", "105% 50%", "105% 105%", "50% 105%", "-5% 105%", "-5% 50%", "-5% -5%"];
    const perimeter = Array.from({ length: 9 }, (_, index) => edge[(index + start) % edge.length]);
    return perimeter.map((_, step) => ({
      clipPath: "polygon(50% 50%, " + perimeter.map((point, index) => index <= step ? point : perimeter[step]).join(", ") + ") " + box
    }));
  }
  const topSweep = sweepFrames(0);
  // Human resources circles are rotated -90° by the renderer, so use their unrotated start.
  const rotatedSweep = sweepFrames(2);
  const workRingSweep = sweepFrames(0, "border-box");

  function lineFrames(plot, marks) {
    const view = plot.viewBox?.baseVal;
    if (!view?.width) return [
      { clipPath: "inset(0 100% 0 0)" },
      { clipPath: "inset(0)" }
    ];
    let left = Infinity;
    let right = -Infinity;
    for (const mark of marks) {
      const box = mark.getBBox();
      if (box.width || box.height) {
        left = Math.min(left, box.x);
        right = Math.max(right, box.x + box.width);
      }
    }
    if (!Number.isFinite(left)) return null;
    const margin = Math.max(view.width * 0.012, 1);
    const start = (left - margin - view.x) / view.width * 100;
    const end = (right + margin - view.x) / view.width * 100;
    return [start, end].map(x => ({ clipPath: "inset(-100% " + (100 - x) + "% -100% -100%) view-box" }));
  }

  function animate(playback, mark, frames, duration, elapsed, delay = 0, easing = curve) {
    if (elapsed >= duration + delay) return;
    const animation = mark.animate(frames, { duration, delay, easing, fill: "backwards" });
    animation.currentTime = elapsed;
    playback.effects.add(animation);
    animation.onfinish = () => playback.effects.delete(animation);
    return animation;
  }

  const counters = new Set();
  const counterWrites = new WeakMap();
  let counterFrame = 0;

  function readMetric(plot) {
    const text = Array.from(plot.childNodes).find(node => node.nodeType === Node.TEXT_NODE && node.data.trim());
    // Units in child elements, such as a report total in <small>, stay in place.
    const parts = text?.data.match(/^(\s*[¥￥$]?\s*[+−-]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,8}))?(\s*(?:[%％]|[万亿元人单件条个天家笔项次]|万元|亿元|小时|分钟|人次)?\s*)$/);
    if (!parts) return null;
    const [, prefix, integer, fraction = "", suffix] = parts;
    const hoursAndMinutes = plot.nextElementSibling?.textContent.trim() === "时.分";
    if (hoursAndMinutes && (fraction.length !== 2 || Number(fraction) >= 60)) return null;
    const digits = integer.replaceAll(",", "");
    const target = hoursAndMinutes ? Number(digits) * 60 + Number(fraction) : Number(digits + "." + fraction);
    if (target > Number.MAX_SAFE_INTEGER) return null;
    return { text, original: text.data, target, prefix, integer, fraction, suffix, hoursAndMinutes };
  }

  function writeCounterText(text, value) {
    if (text.data === value) return;
    counterWrites.set(text, value);
    text.data = value;
  }

  function updateCounter(counter) {
    const { text, original, target, format, prefix, suffix, animation, countStart, hoursAndMinutes } = counter;
    if (text.data !== counter.rendered) return false;
    if (!root?.contains(text)) {
      writeCounterText(text, original);
      return false;
    }
    const progress = Math.max(0, Math.min(1, (animation.currentTime - countStart) / pace.metric));
    const eased = 1 - (1 - progress) ** 3;
    const amount = target * eased;
    const minutes = Math.round(amount);
    const number = hoursAndMinutes
      ? format.format(Math.floor(minutes / 60)) + "." + String(minutes % 60).padStart(2, "0")
      : format.format(amount);
    const sign = /[1-9]/.test(number) ? prefix : prefix.replace(/[+−-]/, "");
    const value = progress === 1 ? original : sign + number + suffix;
    writeCounterText(text, value);
    counter.rendered = value;
    return progress < 1;
  }

  function tickCounters() {
    counterFrame = 0;
    for (const counter of counters) {
      if (!updateCounter(counter)) counters.delete(counter);
    }
    if (counters.size) counterFrame = requestAnimationFrame(tickCounters);
  }

  function playMetric(playback, elapsed) {
    const { metric, plot, delay } = playback;
    if (!metric.target) {
      animate(playback, plot, fadeIn, pace.fade, elapsed, delay, "ease-out");
      return;
    }
    const animation = animate(playback, plot, metricFrames, metricDuration, elapsed, delay, "linear");
    if (!animation) return;
    const precision = metric.hoursAndMinutes ? 0 : metric.fraction.length;
    const format = new Intl.NumberFormat("en-US", {
      useGrouping: metric.integer.includes(","),
      minimumFractionDigits: precision,
      maximumFractionDigits: precision
    });
    const counter = { ...metric, format, animation, countStart: delay + pace.countDelay, rendered: metric.original };
    playback.counter = counter;
    if (updateCounter(counter)) {
      counters.add(counter);
      if (!counterFrame) counterFrame = requestAnimationFrame(tickCounters);
    }
  }

  function playWorkRing(playback, plot, elapsed, delay) {
    const colors = plot.style.backgroundImage;
    if (!colors || elapsed >= pace.ring + delay) return;

    // Keep the track and center visible while a separate color layer is clipped.
    const layer = document.createElement("span");
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = "position:absolute;inset:0;border-radius:inherit;pointer-events:none;" +
      "mask-image:radial-gradient(circle closest-side,transparent 65%,#000 66%)";
    layer.style.backgroundImage = colors;
    plot.prepend(layer);

    const track = { backgroundImage: "none", backgroundColor: "var(--wc-line,#e2eaf4)" };
    animate(playback, plot, [track, track], pace.ring, elapsed, delay);
    const sweep = animate(playback, layer, workRingSweep, pace.ring, elapsed, delay, "linear");
    const removeLayer = () => layer.remove();
    sweep.addEventListener("finish", removeLayer, { once: true });
    sweep.addEventListener("cancel", removeLayer, { once: true });
  }

  function play(group, now, previous) {
    const elapsed = previous ? previous.counter?.animation.currentTime ?? now - previous.startedAt : 0;
    const delay = previous?.delay ?? group.delay;
    const hasNumber = previous?.hasNumber || group.metric?.target > 0;
    const playback = { ...group, delay, hasNumber, startedAt: previous?.startedAt ?? now, effects: new Set() };
    const { type, plot, marks } = group;
    const line = type === "line" ? lineFrames(plot, marks) : null;
    if (type === "line" && !line) return;
    stop(previous);
    played.set(group.key, playback);
    if (type === "metric") {
      playMetric(playback, elapsed);
      return;
    }
    if (type === "ring") {
      playWorkRing(playback, plot, elapsed, delay);
      return;
    }
    if (type === "ringLayer") {
      animate(playback, plot, workRingSweep, pace.ring, elapsed, delay, "linear");
      return;
    }
    if (type === "line" && plot.matches(".hr-chart-plot > svg")) {
      const lastPoint = plot.parentElement.querySelector(".hr-chart-point");
      if (lastPoint) animate(playback, lastPoint, fadeIn, 120, elapsed, delay + pace.line - 120, "ease-out");
    }
    for (const [index, mark] of marks.entries()) {
      if (type === "line") {
        animate(playback, mark, line, pace.line, elapsed, delay, "linear");
      } else if (type === "svgRing") {
        animate(playback, mark, plot.matches(".hr-donut") ? rotatedSweep : topSweep, pace.ring, elapsed, delay, "linear");
      } else {
        const column = type === "column";
        const from = column ? "inset(100% -2px -2px) fill-box" : "inset(0 100% 0 0)";
        const to = column ? "inset(-2px) fill-box" : "inset(0)";
        const markDelay = Math.min(pace.maxStagger, (column ? Math.floor(index / 2) : index) * pace.stagger);
        animate(playback, mark, [{ clipPath: from }, { clipPath: to }], pace.bar, elapsed, delay + markDelay);
      }
    }
  }

  function stop(playback) {
    if (!playback) return;
    const counter = playback.counter;
    if (counter && counters.delete(counter) && counter.text.data === counter.rendered) {
      writeCounterText(counter.text, counter.original);
    }
    for (const animation of playback.effects) animation.cancel();
    playback.effects.clear();
  }

  let root = null;
  let subpage = "";
  const trendModes = new Map();
  let scheduled = false;
  const played = new Map();
  const pending = new Map();

  function resetPlayback() {
    visibility.disconnect();
    pending.clear();
    for (const playback of played.values()) stop(playback);
    played.clear();
    trendModes.clear();
    if (counterFrame) cancelAnimationFrame(counterFrame);
    counterFrame = 0;
  }

  function isVisible(plot) {
    const box = plot.getBoundingClientRect();
    const visibleHeight = Math.min(window.innerHeight, box.bottom) - Math.max(0, box.top);
    return box.width > 0 && box.height > 0 && box.right > 0 && box.left < window.innerWidth &&
      visibleHeight >= Math.min(36, box.height * 0.2) && getComputedStyle(plot).visibility !== "hidden";
  }

  function sameMarks(previous, marks) {
    return previous?.marks.length === marks.length && previous.marks.every((mark, index) => mark === marks[index]);
  }

  function hasFirstValue(previous, metric) {
    return previous?.metric && !previous.hasNumber && metric?.target > 0;
  }

  function show(batch, now) {
    for (const group of batch) {
      const earlier = played.get(group.key);
      if (hasFirstValue(earlier, group.metric)) {
        // Some dashboards render zero while the first response is pending.
        stop(earlier);
        play(group, now);
        continue;
      }
      if (sameMarks(earlier, group.marks)) continue;
      play(group, now, earlier);
    }
  }

  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const plot = entry.target;
      const batch = pending.get(plot);
      if (!batch || !root?.contains(plot) || !entry.isIntersecting ||
          !entry.intersectionRect.width || !entry.intersectionRect.height || !isVisible(plot)) continue;
      pending.delete(plot);
      visibility.unobserve(plot);
      show(batch, performance.now());
    }
  }, { threshold: [0, 0.01, 0.2] });

  function scan() {
    scheduled = false;
    if (!root || reducedMotion.matches) return;
    const selection = pageControls.map(([selector, attr]) => root.querySelector(selector)?.dataset[attr] || "").join("|");
    if (selection !== subpage) {
      subpage = selection;
      resetPlayback();
    }
    for (const [selector, attribute, plotSelector] of trendControls) {
      const mode = root.querySelector(selector)?.dataset[attribute] || "";
      if (!mode) continue;
      const previousMode = trendModes.get(selector);
      trendModes.set(selector, mode);
      if (!previousMode || previousMode === mode) continue;
      for (const [key, item] of played) {
        if (!item.plot.matches(plotSelector)) continue;
        stop(item);
        played.delete(key);
      }
    }
    const next = new Map();
    const metricPlots = [];
    const chartPlots = new Set();
    chartTypes.forEach(([type, selector, target], chartIndex) => {
      const slots = new Map();
      root.querySelectorAll(selector).forEach(plot => {
        const identity = plot.closest("[data-chart], [data-card], [id]") || plot;
        const label = identity.id || identity.dataset.chart || identity.dataset.card || "";
        const slot = slots.get(label) || 0;
        slots.set(label, slot + 1);
        const key = chartIndex + ":" + label + ":" + slot;
        if (!plot.getClientRects().length) return;
        const metric = type === "metric" ? readMetric(plot) : null;
        if (type === "metric" && !metric) return;
        let marks = metric ? [metric.text] : target ? Array.from(plot.querySelectorAll(target)) : [plot];
        if (type === "bar") marks = marks.filter(mark => parseFloat(mark.style.width) > 0);
        if (marks.length === 0) return;
        if (metric) metricPlots.push(plot);
        else chartPlots.add(plot);
        const earlier = played.get(key);
        if (sameMarks(earlier, marks) && !hasFirstValue(earlier, metric)) return;
        if (!next.has(plot)) next.set(plot, []);
        next.get(plot).push({ key, type, plot, marks, metric });
      });
    });
    const metricStep = Math.min(65, 260 / Math.max(1, metricPlots.length - 1));
    metricPlots.forEach((plot, index) => {
      for (const group of next.get(plot) || []) group.delay = index * metricStep;
    });
    const orderedCharts = Array.from(chartPlots).sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    const chartStart = metricPlots.length ? (metricPlots.length - 1) * metricStep + 150 : 0;
    const chartStep = Math.min(70, 280 / Math.max(1, orderedCharts.length - 1));
    orderedCharts.forEach((plot, index) => {
      for (const group of next.get(plot) || []) group.delay = chartStart + index * chartStep;
    });
    for (const plot of pending.keys()) {
      if (next.has(plot)) continue;
      visibility.unobserve(plot);
      pending.delete(plot);
    }
    for (const [plot, batch] of next) {
      if (isVisible(plot)) {
        visibility.unobserve(plot);
        pending.delete(plot);
        show(batch, performance.now());
      } else {
        if (!pending.has(plot)) visibility.observe(plot);
        pending.set(plot, batch);
      }
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(scan);
  }

  const updates = new MutationObserver(records => {
    if (records.some(record => {
      if (record.type === "characterData") {
        return record.target.parentElement?.matches(metricSelector) && counterWrites.get(record.target) !== record.target.data;
      }
      if (record.type === "childList") {
        if (record.target.closest?.(plotSelector)) return true;
        const changes = [...record.addedNodes, ...record.removedNodes];
        return changes.some(node => node.nodeType === Node.ELEMENT_NODE &&
          (node.matches(contentSelector) || node.querySelector(contentSelector)));
      }
      const attr = record.attributeName;
      if (attr === "class") return record.target.matches("[data-view], [data-act='page'], [data-act='tab'], .org-tab");
      if (attr === "style") return record.target.matches(".wc-donut, .fb-bar > i, .bd-bar > i, .hr-rank-track > i, .wc-rank-bar > i, .hr-dashboard-meter > i");
      if (attr === "aria-pressed") return record.target.matches("[data-action='chartMode'], [data-recruit-trend-mode]");
      return true;
    })) schedule();
  });

  function activate(nextRoot, replay = false) {
    if (root === nextRoot && !replay) return;
    updates.disconnect();
    resetPlayback();
    subpage = "";
    root = nextRoot;
    if (!root || reducedMotion.matches) return;
    updates.observe(root, {
      subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ["class", "aria-current", "aria-selected", "aria-pressed", "hidden", "style", "d", "points", "height", "data-motion-month"]
    });
    schedule();
  }

  window.XmChartMotion = { activate, recruitment: true };
  activate(document.getElementById("xm-content"));
  reducedMotion.addEventListener("change", () => activate(root, true));
  window.addEventListener("pageshow", event => {
    if (event.persisted) activate(root, true);
  });
})();
