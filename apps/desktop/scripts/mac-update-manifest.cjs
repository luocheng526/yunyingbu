const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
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
  const { size } = fs.statSync(archive);
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(archive)) hash.update(chunk);

  const installerTools = createRequire(require.resolve('electron-builder/package.json'));
  const builder = path.dirname(installerTools.resolve('app-builder-lib/package.json'));
  const { buildBlockMap } = require(path.join(builder, 'out/targets/blockmap/blockmap.js'));
  await buildBlockMap(archive, 'gzip', archive + '.blockmap');
  const map = fs.readFileSync(archive + '.blockmap');
  parseBlockMap(map, size);

  const manifest = { schema: 1, version, notes, publishedAt: new Date().toISOString(), platforms: {
    'darwin-universal': { url, size, sha256: hash.digest('hex'), blockMap: {
      size: map.length, sha256: createHash('sha256').update(map).digest('hex'),
    } },
  } };
  validateManifest(manifest, { mac: true });
  fs.writeFileSync(path.join(dist, 'desktop-update-mac.json'), JSON.stringify(manifest, null, 2) + '\n');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
