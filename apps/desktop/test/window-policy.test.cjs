const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { centeredBounds, allowedUrl, desktopOrigin, applyWindowsCornerShape } = require('../window-policy.cjs');

test('window stays centered inside small, scaled, and secondary-display work areas', () => {
  for (const area of [{x:0,y:0,width:1920,height:1040},{x:0,y:0,width:1280,height:680},{x:-1920,y:120,width:1920,height:1080},{x:2560,y:0,width:1536,height:824}]) {
    for (const login of [false, true]) {
      const b = centeredBounds(area, login);
      assert.ok(b.width <= (login ? 1040 : 1380) && b.height <= (login ? 660 : 880));
      assert.ok(b.x >= area.x && b.y >= area.y);
      assert.ok(b.x + b.width <= area.x + area.width && b.y + b.height <= area.y + area.height);
      assert.ok(Math.abs((b.x - area.x) * 2 + b.width - area.width) <= 1);
      assert.ok(Math.abs((b.y - area.y) * 2 + b.height - area.height) <= 1);
    }
  }
});
test('native renderer privileges are restricted to the exact company origin', () => {
  assert.equal(allowedUrl('https://zx.xingmaierp.cc/home'),true);
  for(const url of ['https://zx.xingmaierp.cc.evil.example','https://evil.example/?https://zx.xingmaierp.cc','http://zx.xingmaierp.cc','file:///C:/Windows','javascript:alert(1)','https://name:password@zx.xingmaierp.cc']) assert.equal(allowedUrl(url),false,url);
});
test('production always ignores development URL overrides', () => {
  assert.equal(desktopOrigin(true,'http://127.0.0.1:4187'),'https://zx.xingmaierp.cc');
  assert.equal(desktopOrigin(false,'http://127.0.0.1:4187/home'),'http://127.0.0.1:4187');
  assert.throws(()=>desktopOrigin(false,'https://example.com'));
});

test('Windows corners clip the outer window and follow its size and display mode', () => {
  let size = [840, 610];
  let minimized = false;
  let maximized = false;
  let fullScreen = false;
  const shapes = [];
  const window = Object.assign(new EventEmitter(), {
    isMinimized: () => minimized,
    isMaximized: () => maximized,
    isFullScreen: () => fullScreen,
    getSize: () => size,
    setShape: shape => shapes.push(shape),
  });
  const includes = (shape, x, y) => shape.some(rect =>
    x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height);
  function assertRounded([width, height]) {
    const shape = shapes.at(-1);
    for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]) {
      assert.equal(includes(shape, x, y), false);
    }
    for (const [x, y] of [[22, 0], [0, 22], [width - 1, 22], [22, height - 1]]) {
      assert.equal(includes(shape, x, y), true);
    }
  }

  applyWindowsCornerShape(window);
  assertRounded(size);
  window.emit('resize');
  assert.equal(shapes.length, 1);
  size = [1024, 720];
  window.emit('resize');
  assertRounded(size);
  minimized = true;
  window.emit('resize');
  assert.equal(shapes.length, 2);
  minimized = false;
  maximized = true;
  window.emit('maximize');
  assert.deepEqual(shapes.at(-1), []);
  maximized = false;
  window.emit('unmaximize');
  assertRounded(size);
  fullScreen = true;
  window.emit('enter-full-screen');
  assert.deepEqual(shapes.at(-1), []);
  fullScreen = false;
  window.emit('leave-full-screen');
  assertRounded(size);
});
