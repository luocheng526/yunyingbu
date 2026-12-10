const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { EventEmitter } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { prepareMacUpdate } = require('../mac-update.cjs');
const { FEED_URL, MAC_CHANNEL_URL, macManifestUrl, releaseAssetUrl } = require('../update-policy.cjs');
const { UpdateService } = require('../update-service.cjs');

const bytes = Buffer.concat([Buffer.from('504b0304', 'hex'), Buffer.alloc(2048)]);
const sha256 = createHash('sha256').update(bytes).digest('hex');
function release(version, mac) {
  const key = mac ? 'darwin-universal' : 'win32-x64';
  return {
    schema: 1, version, notes: ['版本说明'],
    platforms: { [key]: { url: releaseAssetUrl(version, false, mac), size: bytes.length, sha256 } },
  };
}

async function scratch(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'zx-mac-update-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

test('Mac offers the last completed Mac build while the approved site version is building', async t => {
  const siteVersion = '0.3.1758';
  const fallbackVersion = '0.3.1757';
  const updater = new UpdateService({
    currentVersion: '0.3.1756', supported: true, mac: true, cacheDir: await scratch(t),
    fetch: async (url, options) => {
      assert.equal(options.credentials, 'omit');
      if (url === FEED_URL) return Response.json(release(siteVersion, false), { headers: { etag: 'site' } });
      if (url === macManifestUrl(siteVersion)) return new Response(null, { status: 404 });
      if (url === MAC_CHANNEL_URL) return Response.json(release(fallbackVersion, true));
      assert.equal(url, releaseAssetUrl(fallbackVersion, false, true));
      return new Response(bytes);
    },
  });
  assert.equal((await updater.check()).update.version, fallbackVersion);
  assert.equal(updater.feedTag, null);
  assert.equal((await updater.download()).status, 'ready');
  const { file } = await updater.verifiedPackage();
  assert.equal(path.extname(file), '.zip');
  assert.deepEqual(await fs.readFile(file), bytes);
  await fs.writeFile(file, Buffer.alloc(bytes.length));
  await assert.rejects(updater.verifiedPackage(), /格式无效/);
});

test('Mac never accepts a channel build ahead of the approved site version', async t => {
  const siteVersion = '0.3.1758';
  const updater = new UpdateService({
    currentVersion: '0.3.1756', supported: true, mac: true, cacheDir: await scratch(t),
    fetch: async url => {
      if (url === FEED_URL) return Response.json(release(siteVersion, false));
      if (url === macManifestUrl(siteVersion)) return new Response(null, { status: 404 });
      assert.equal(url, MAC_CHANNEL_URL);
      return Response.json(release('0.3.1759', true));
    },
  });
  const state = await updater.check();
  assert.equal(state.status, 'error');
  assert.equal(state.update, null);
  assert.match(state.message, /版本号不匹配/);
});

test('Mac installer hands only the checked ZIP to the native updater and closes its loopback feed', async t => {
  const file = path.join(await scratch(t), 'update.zip');
  await fs.writeFile(file, bytes);
  const version = '0.3.1758';
  class NativeUpdater extends EventEmitter {
    setFeedURL(options) { this.feed = options; }
    async checkForUpdates() {
      try {
        assert.equal(this.feed.serverType, 'json');
        const response = await fetch(this.feed.url);
        assert.equal(response.status, 200);
        assert.equal(new URL(this.feed.url).hostname, '127.0.0.1');
        const { currentRelease, releases } = await response.json();
        assert.equal(currentRelease, version);
        const payload = releases[0].updateTo;
        assert.equal(payload.sha256, sha256);
        assert.equal(payload.size, bytes.length);
        assert.equal((await fetch(new URL('/update.zip', this.feed.url))).status, 404);
        assert.deepEqual(Buffer.from(await (await fetch(payload.url)).arrayBuffer()), bytes);
        this.emit('update-downloaded');
      } catch (error) { this.emit('error', error); }
    }
  }
  const native = new NativeUpdater();
  await prepareMacUpdate({ autoUpdater: native, file, update: { version, size: bytes.length, sha256 } });
  assert.equal(native.listenerCount('update-downloaded'), 0);
  await assert.rejects(fetch(native.feed.url));
});
