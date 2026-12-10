const fs = require('node:fs');
const path = require('node:path');
const { createHash, createPrivateKey, createPublicKey, sign } = require('node:crypto');
const { createRequire } = require('node:module');
const { releaseAssetUrl, validateManifest } = require('../update-policy.cjs');
const { parseBlockMap } = require('../differential-update.cjs');
const packageInfo = require('../package.json');
const releaseNotes = require('../release-notes.json');

async function main() {
  const version = process.argv[2] || packageInfo.version;
  const url = releaseAssetUrl(version, false, true);
  const filename = new URL(url).pathname.split('/').at(-1);
  const archive = process.argv[3] ? path.resolve(process.argv[3]) : path.join(__dirname, '..', 'dist', filename);
  if (path.basename(archive) !== filename) throw new Error('The installation image filename does not match the release');
  const dist = path.dirname(archive);
  const notes = releaseNotes.version === version ? releaseNotes.notes : [
    '支持 Mac App 右下角版本提醒、后台下载安装包和更新后重启。',
  ];
  async function describe(filename) {
    const { size } = fs.statSync(filename);
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(filename)) hash.update(chunk);
    return { size, sha256: hash.digest('hex') };
  }
  const keyFile = process.env.ZX_SPARKLE_PRIVATE_KEY_FILE;
  const key = keyFile ? createPrivateKey(fs.readFileSync(keyFile)) : createPrivateKey({
    key: Buffer.from(fs.readFileSync(0, 'utf8').trim(), 'base64'), format: 'der', type: 'pkcs8',
  });
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('The Sparkle signing key must use Ed25519');
  const publicKey = createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');
  if (publicKey !== process.env.ZX_SPARKLE_PUBLIC_KEY) throw new Error('The signing key does not match the packaged public key');
  const edSignature = sign(null, fs.readFileSync(archive), key).toString('base64');
  const dmg = await describe(archive);

  const installerTools = createRequire(require.resolve('electron-builder/package.json'));
  const builder = path.dirname(installerTools.resolve('app-builder-lib/package.json'));
  const { buildBlockMap } = require(path.join(builder, 'out/targets/blockmap/blockmap.js'));
  await buildBlockMap(archive, 'gzip', archive + '.blockmap');
  const map = fs.readFileSync(archive + '.blockmap');
  parseBlockMap(map, dmg.size);

  const publishedAt = process.env.ZX_SPARKLE_PUBLISHED_AT || new Date().toISOString();
  if (!Number.isFinite(Date.parse(publishedAt))) throw new Error('Invalid release timestamp');
  const manifest = { schema: 1, version, notes, publishedAt, platforms: {
    'darwin-universal-dmg': { url, ...dmg },
    'darwin-universal': { url, ...dmg, edSignature, blockMap: {
      size: map.length, sha256: createHash('sha256').update(map).digest('hex'),
    } },
  } };
  validateManifest(manifest, { mac: true });
  fs.writeFileSync(path.join(dist, 'desktop-update-mac.json'), JSON.stringify(manifest, null, 2) + '\n');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
