const fs = require('node:fs');
const path = require('node:path');
const { createHash, createPrivateKey, createPublicKey, sign } = require('node:crypto');
const { createRequire } = require('node:module');
const { releaseAssetUrl, validateManifest } = require('../update-policy.cjs');
const { parseBlockMap } = require('../differential-update.cjs');
const { version } = require('../package.json');
const { notes, version: notesVersion } = require('../release-notes.json');

async function main() {
  if (notesVersion !== version) throw new Error('Release notes do not match the package');
  const dist = path.join(__dirname, '..', 'dist');
  const url = releaseAssetUrl(version, false, true);
  const archive = path.join(dist, new URL(url).pathname.split('/').at(-1));
  async function describe(filename) {
    const { size } = fs.statSync(filename);
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(filename)) hash.update(chunk);
    return { size, sha256: hash.digest('hex') };
  }
  const keyFile = process.env.ZX_SPARKLE_PRIVATE_KEY_FILE;
  if (!keyFile) throw new Error('Set ZX_SPARKLE_PRIVATE_KEY_FILE to the Ed25519 signing key file');
  const key = createPrivateKey(fs.readFileSync(keyFile));
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('The Sparkle signing key must use Ed25519');
  const publicKey = createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');
  if (publicKey !== process.env.ZX_SPARKLE_PUBLIC_KEY) throw new Error('The signing key does not match the packaged public key');
  const edSignature = sign(null, fs.readFileSync(archive), key).toString('base64');
  const zip = await describe(archive);
  const dmg = await describe(archive.replace(/\.zip$/, '.dmg'));

  const installerTools = createRequire(require.resolve('electron-builder/package.json'));
  const builder = path.dirname(installerTools.resolve('app-builder-lib/package.json'));
  const { buildBlockMap } = require(path.join(builder, 'out/targets/blockmap/blockmap.js'));
  await buildBlockMap(archive, 'gzip', archive + '.blockmap');
  const map = fs.readFileSync(archive + '.blockmap');
  parseBlockMap(map, zip.size);

  const manifest = { schema: 1, version, notes, publishedAt: new Date().toISOString(), platforms: {
    'darwin-universal-dmg': { url: url.replace(/\.zip$/, '.dmg'), ...dmg },
    'darwin-universal': { url, ...zip, edSignature, blockMap: {
      size: map.length, sha256: createHash('sha256').update(map).digest('hex'),
    } },
  } };
  validateManifest(manifest, { mac: true });
  fs.writeFileSync(path.join(dist, 'desktop-update-mac.json'), JSON.stringify(manifest, null, 2) + '\n');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
