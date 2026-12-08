const PRODUCTION_ORIGIN = 'https://zx.xingmaierp.cc';
const WINDOW_CORNER_RADIUS = 22;

function centeredBounds(area, login = false) {
  // All dimensions are device-independent pixels, including displays with scaling.
  const width = Math.min(login ? 1040 : 1380, Math.floor(area.width * 0.82));
  const height = Math.min(login ? 660 : 880, Math.floor(area.height * 0.86));
  return {
    x: area.x + Math.floor((area.width - width) / 2),
    y: area.y + Math.floor((area.height - height) / 2),
    width, height,
  };
}

function allowedUrl(value, origin = PRODUCTION_ORIGIN) {
  try { const url = new URL(value); return url.origin === origin && !url.username && !url.password; }
  catch { return false; }
}

function roundedWindowRegion(width, height) {
  const radius = Math.min(WINDOW_CORNER_RADIUS, Math.floor(Math.min(width, height) / 2));
  const region = [];
  for (let row = 0; row < radius; row++) {
    const offset = radius - row - 0.5;
    const inset = radius - Math.round(Math.sqrt(radius ** 2 - offset ** 2));
    const strip = { x: inset, width: width - 2 * inset, height: 1 };
    region.push({ ...strip, y: row }, { ...strip, y: height - row - 1 });
  }
  if (height > 2 * radius) {
    region.push({ x: 0, y: radius, width, height: height - 2 * radius });
  }
  return region;
}

function applyWindowsCornerShape(window) {
  let outline;
  function update() {
    if (window.isMinimized()) return;
    const rounded = !window.isMaximized() && !window.isFullScreen();
    const [width, height] = rounded ? window.getSize() : [0, 0];
    const next = rounded ? `${width}x${height}` : 'rectangular';
    if (next === outline) return;
    outline = next;
    window.setShape(rounded ? roundedWindowRegion(width, height) : []);
  }

  for (const event of ['resize', 'maximize', 'unmaximize', 'restore', 'enter-full-screen', 'leave-full-screen']) {
    window.on(event, update);
  }
  update();
}

function desktopOrigin(packaged, developmentUrl) {
  if (packaged || !developmentUrl) return PRODUCTION_ORIGIN;
  const url = new URL(developmentUrl);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Development preview must use a local HTTP server');
  }
  return url.origin;
}

function updateWindowChrome(platform) {
  const backgroundColor = '#131b2e';
  if (platform !== 'win32') return { backgroundColor };
  return {
    backgroundColor,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: backgroundColor, symbolColor: '#dbe7ff', height: 33 },
  };
}

module.exports = { PRODUCTION_ORIGIN, centeredBounds, allowedUrl, desktopOrigin, updateWindowChrome, applyWindowsCornerShape };
