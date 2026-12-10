(function () {
  'use strict';

  const root = document.documentElement;
  const bursts = new Set();
  const patterns = {
    kuromi: [
      { shape: 'heart', x: -15, y: -37, angle: -20, size: 15 },
      { shape: 'star', x: 18, y: -29, angle: 29, size: 16 },
      { shape: 'star', x: -32, y: -12, angle: -30, size: 11 },
      { shape: 'heart', x: 31, y: 0, angle: 25, size: 11 },
      { shape: 'star', x: -5, y: -49, angle: 15, size: 8 },
    ],
    'one-piece': [
      { shape: 'compass', x: 2, y: -36, angle: 100, size: 22 },
      { shape: 'wave', x: -31, y: -15, angle: -11, size: 20 },
      { shape: 'wave', x: 30, y: -11, angle: 10, size: 19 },
      { shape: 'coin', x: -27, y: -32, angle: -40, size: 11 },
      { shape: 'coin', x: 26, y: -34, angle: 35, size: 10 },
    ],
  };

  function retire(burst) {
    clearTimeout(burst.timer);
    burst.element.remove();
    bursts.delete(burst);
  }

  document.addEventListener('click', event => {
    const theme = root.dataset.xdAppearance;
    const pattern = patterns[theme];
    if (!pattern || root.dataset.xdMotion === 'off' || !event.isTrusted || event.detail < 1 || event.button !== 0) return;
    if (bursts.size >= 8) retire(bursts.values().next().value);

    const scene = document.createElement('div');
    scene.className = 'xd-click-burst';
    scene.dataset.theme = theme;
    scene.setAttribute('aria-hidden', 'true');
    scene.style.left = event.clientX + 'px';
    scene.style.top = event.clientY + 'px';

    // Dialogs and popovers are above normal page layers. Put effects for their
    // buttons in the same top layer without ever receiving focus or pointer input.
    const topLayer = event.target.closest?.('dialog[open], [popover]:popover-open');
    if (topLayer) scene.setAttribute('popover', 'manual');
    (topLayer || document.body).appendChild(scene);
    if (topLayer) scene.showPopover();

    for (const { shape, x, y, angle, size } of pattern) {
      const particle = document.createElement('span');
      particle.className = 'xd-click-particle';
      particle.dataset.shape = shape;
      particle.style.setProperty('--xd-particle-size', size + 'px');
      scene.appendChild(particle);
      particle.animate([
        { transform: 'translate(-50%, -50%) scale(.36)', opacity: .75 },
        { transform: 'translate(calc(-50% + ' + x * .7 + 'px), calc(-50% + ' + y * .57 + 'px)) rotate(' + angle * .55 + 'deg) scale(1.1)', opacity: 1, offset: .37 },
        { transform: 'translate(calc(-50% + ' + x + 'px), calc(-50% + ' + y + 'px)) rotate(' + angle + 'deg) scale(.48)', opacity: 0 },
      ], { duration: 590, easing: 'cubic-bezier(.17,.68,.3,1)', fill: 'forwards' });
    }

    const burst = { element: scene, timer: setTimeout(() => retire(burst), 620) };
    bursts.add(burst);
  }, { capture: true, passive: true });

  new MutationObserver(() => {
    for (const burst of bursts) retire(burst);
  }).observe(root, { attributes: true, attributeFilter: ['data-xd-appearance', 'data-xd-motion'] });
})();
