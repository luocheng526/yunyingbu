const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { gzipSync } = require('node:zlib');
const { UpdateService } = require('../update-service.cjs');
const { FEED_URL, releaseAssetUrl } = require('../update-policy.cjs');
const { parseBlockMap } = require('../differential-update.cjs');

const makeHash = bytes => createHash('sha256').update(bytes).digest('hex');
const blockMap = blocks => gzipSync(JSON.stringify({version:'2',files:[{
  name:'file',offset:0,sizes:blocks.map(block=>block.length),
  checksums:blocks.map(block=>createHash('sha256').update(block).digest().subarray(0,18).toString('base64')),
}]}));
const size = 64 * 1024;
const oldVersion = '0.2.8', newVersion = '0.2.9';

async function withRelease(t, { corruptRange = false, baseMissing = false, installer = true } = {}) {
  const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(),'xm-delta-test-'));
  assert.equal(path.dirname(path.resolve(cacheDir)),path.resolve(os.tmpdir()));
  t.after(()=>fs.rm(cacheDir,{recursive:true,force:true}));
  const baseFile = path.join(cacheDir,'base.exe');
  const blocks = Array.from({length:8},(_,index)=>Buffer.alloc(size,index));
  blocks[0].write('MZ');
  if (!baseMissing) await fs.writeFile(baseFile,Buffer.concat(blocks));
  const changed = [...blocks];
  changed[4] = Buffer.alloc(size,42);
  const sourceMap = blockMap(blocks);
  const targetMap = blockMap(changed);
  const target = Buffer.concat(changed);
  const currentUrl = releaseAssetUrl(oldVersion,installer), nextUrl = releaseAssetUrl(newVersion,installer);
  const artifact = {size:target.length,sha256:makeHash(target),url:nextUrl,
    blockMap:{size:targetMap.length,sha256:makeHash(targetMap)}};
  const release = {schema:1,version:newVersion,notes:[],platforms:{
    'win32-x64':{...artifact,url:releaseAssetUrl(newVersion,false)},
    'win32-x64-setup':{...artifact,url:releaseAssetUrl(newVersion,true)},
  }};
  const requests = [];
  const update = new UpdateService({currentVersion:oldVersion,supported:true,installer,baseFile,cacheDir,
    fetch: async (url,options) => {
      if (url.startsWith(FEED_URL)) return Response.json(release);
      const range = options.headers?.Range;
      requests.push({url,range,credentials:options.credentials});
      if (url === currentUrl+'.blockmap') return new Response(sourceMap);
      if (url === nextUrl+'.blockmap') return new Response(targetMap);
      if (url === nextUrl && range) {
        const [start,end] = range.split('=')[1].split('-').map(Number);
        const bytes = Buffer.from(target.subarray(start,end+1));
        if (corruptRange) bytes[0] ^= 0xff;
        return new Response(bytes,{status:206,headers:{'content-range':'bytes '+start+'-'+end+'/'+target.length}});
      }
      if (url === nextUrl) return new Response(target);
      throw Error('Unexpected download '+url);
    },
  });
  return {update, requests, nextUrl, target};
}

for (const installer of [true,false]) {
  test('a differential download reuses the installed bytes for ' + (installer ? 'Setup' : 'portable'), async t => {
    const {update,requests,nextUrl,target} = await withRelease(t,{installer});
    await update.check();
    await update.download();
    assert.equal(update.state.status,'ready');
    assert.equal(update.state.downloadMode,'differential');
    assert.deepEqual(requests.filter(item=>item.url===nextUrl).map(item=>item.range),['bytes=262144-327679']);
    assert.ok(requests.every(item=>item.credentials==='omit'));
    assert.deepEqual(await fs.readFile((await update.verifiedPackage()).file),target);
  });
}

test('a corrupt differential result retries as a full verified download', async t => {
  const {update,requests,nextUrl,target} = await withRelease(t,{corruptRange:true});
  await update.check();
  await update.download();
  assert.equal(update.state.status,'ready');
  assert.equal(update.state.downloadMode,'full');
  assert.deepEqual(requests.filter(item=>item.url===nextUrl).map(item=>item.range),['bytes=262144-327679',undefined]);
  assert.deepEqual(await fs.readFile((await update.verifiedPackage()).file),target);
});

test('without a local base, the updater skips straight to the full package', async t => {
  const {update,requests,nextUrl} = await withRelease(t,{baseMissing:true});
  await update.check();
  await update.download();
  assert.equal(update.state.status,'ready');
  assert.deepEqual(requests.map(item=>item.url),[nextUrl]);
});

test('block maps have to account for the full package', () => {
  assert.throws(()=>parseBlockMap(blockMap([Buffer.alloc(size)]),size+1));
  assert.throws(()=>parseBlockMap(blockMap([Buffer.alloc(size)]),size-1));
});
