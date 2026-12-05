const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { FEED_URL, newerVersion, releaseAssetUrl, validateManifest, allowedDownloadRedirect } = require('./update-policy.cjs');
const { assembleUpdate, writeChunks } = require('./differential-update.cjs');

async function limitedText(response, maxBytes) {
  const chunks = []; let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw new Error('更新信息过大');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}
async function verifyFile(filename, update) {
  const handle = await fs.open(filename, 'r');
  try {
    if ((await handle.stat()).size !== update.size) throw new Error('更新包大小校验失败，请重新下载');
    const hash = createHash('sha256'); let first = true;
    for await (const chunk of handle.createReadStream({autoClose:false})) {
      if (first && chunk.subarray(0,2).toString() !== 'MZ') throw new Error('更新包格式无效');
      first = false; hash.update(chunk);
    }
    if (hash.digest('hex') !== update.sha256) throw new Error('更新包校验失败，请重新下载');
  } finally { await handle.close(); }
}

function createAssetFetcher(fetch) {
  const resolved = new Map();
  return async (initialUrl, options) => {
    let url = resolved.get(initialUrl) || initialUrl;
    for (let hops = 0; hops <= 5; hops++) {
      if (!allowedDownloadRedirect(url)) throw new Error('更新包跳转来源不正确');
      const response = await fetch(url, { ...options, credentials:'omit', redirect:'manual' });
      if (![301,302,303,307,308].includes(response.status)) {
        if (response.ok) resolved.set(initialUrl, url);
        return response;
      }
      const next = response.headers.get('location');
      await response.body?.cancel();
      if (!next) break;
      url = new URL(next, url).href;
    }
    throw new Error('更新下载地址无效');
  };
}

class UpdateService {
  constructor({ currentVersion, supported, installer = false, baseFile, cacheDir, fetch, onState = () => {}, onError = () => {} }) {
    this.cacheDir = cacheDir; this.fetch = fetch; this.onState = onState; this.onError = onError;
    this.installer = installer;
    this.baseFile = baseFile;
    this.state = { status: supported ? 'idle' : 'unsupported', currentVersion, supported, update: null, progress: 0, message: '', checkedAt: null };
    this.pending = null; this.file = null; this.controller = null; this.lastCheck = 0;
    this.checking = null;
    this.feedTag = null;
  }
  snapshot() { return structuredClone(this.state); }
  emit(patch) { Object.assign(this.state, patch); this.onState(this.snapshot()); return this.snapshot(); }
  check(force = false) {
    if (this.checking) return this.checking;
    if (!this.state.supported || this.state.status === 'installing' || (!force && Date.now() - this.lastCheck < 10000)) {
      return Promise.resolve(this.snapshot());
    }
    this.lastCheck = Date.now();
    this.checking = this.checkNow().finally(() => { this.checking = null; });
    return this.checking;
  }
  async checkNow() {
    if (this.state.status === 'idle') this.emit({status:'checking',message:''});
    try {
      const headers = this.feedTag ? { 'If-None-Match': this.feedTag } : undefined;
      const response = await this.fetch(FEED_URL, {
        headers, cache:'no-store', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(12000),
      });
      if (response.status === 304 && this.feedTag) return this.snapshot();
      if (!response.ok) throw new Error(response.status === 404 ? '更新服务正在准备中，请稍后再试' : '暂时无法检查更新，请稍后重试');
      const manifest = JSON.parse(await limitedText(response, 65536));
      const release = validateManifest(manifest);
      const available = newerVersion(release.version, this.state.currentVersion);
      const update = available && this.installer ? validateManifest(manifest, { installer: true }) : release;
      if (this.state.status === 'installing') return this.snapshot();
      const tag = response.headers.get('etag');
      const previous = this.state.update;
      if ((available && previous?.version === update.version && previous.sha256 === update.sha256) ||
          (!available && this.state.status === 'current')) {
        this.feedTag = tag;
        return this.snapshot();
      }
      if (this.pending) {
        this.cancel();
        await this.pending;
      }
      if (this.state.status === 'installing') return this.snapshot();
      const previousFile = this.file;
      this.file = null;
      if (previousFile && (!available || previousFile !== this.cachedPath(update))) {
        await fs.rm(previousFile, {force:true}).catch(() => {});
      }
      if (available) {
        const cached = this.cachedPath(update);
        try {
          await verifyFile(cached, update);
          this.file = cached;
          this.feedTag = tag;
          return this.emit({status:'ready',update,checkedAt:Date.now(),message:'',progress:100});
        } catch (error) {
          if (error.code !== 'ENOENT') await fs.rm(cached, {force:true}).catch(() => {});
        }
      }
      this.feedTag = tag;
      return this.emit({ status:available?'available':'current', update:available?update:null, checkedAt:Date.now(), message:'', progress:0 });
    } catch (error) {
      this.onError(error);
      if (this.state.update || this.state.status === 'current') return this.snapshot();
      return this.emit({status:'error',phase:'check',message:/^更新|^暂时/.test(error.message)?error.message:'网络连接失败，请稍后重试'});
    }
  }
  download() {
    if (this.pending) return this.pending;
    if (!this.state.supported || !this.state.update || ['ready','installing'].includes(this.state.status)) return Promise.resolve(this.snapshot());
    this.pending = this.downloadNow().finally(() => { this.pending = null; this.controller = null; });
    return this.pending;
  }
  cachedPath(update) {
    return path.join(this.cacheDir, 'ready-' + update.sha256 + '.exe');
  }
  async downloadNow() {
    const update = this.state.update;
    let directory;
    this.controller = new AbortController();
    const signal = AbortSignal.any([this.controller.signal, AbortSignal.timeout(15 * 60 * 1000)]);
    const fetchAsset = createAssetFetcher(this.fetch);
    const tryDifferential = !!(this.baseFile && update.blockMap);
    this.emit({status:'downloading',phase:'download',message:'',progress:0,
      downloadMode:tryDifferential ? 'differential' : 'full'});
    let lastEmit = 0;
    const progress = bytes => {
      if (Date.now()-lastEmit > 200) {
        lastEmit = Date.now();
        this.emit({progress:Math.min(99,Math.floor(bytes/update.size*100))});
      }
    };
    try {
      await fs.mkdir(this.cacheDir,{recursive:true});
      directory = await fs.mkdtemp(path.join(this.cacheDir,'download-'));
      const partial = path.join(directory,'package.partial');
      let verified = false;
      if (tryDifferential) {
        try {
          const assembled = await assembleUpdate({
            baseFile:this.baseFile, baseUrl:releaseAssetUrl(this.state.currentVersion,this.installer),
            update, destination:partial, fetchAsset, signal, onProgress:progress,
          });
          if (assembled) {
            await verifyFile(partial,update);
            verified = true;
          }
        } catch (error) {
          signal.throwIfAborted();
          if (error.code !== 'ENOENT') this.onError(error);
        }
      }
      if (!verified) {
        if (tryDifferential) this.emit({downloadMode:'full',progress:0});
        const handle = await fs.open(partial,'w');
        try {
          const response = await fetchAsset(update.url,{signal});
          if (response.status !== 200 || !response.body) {
            await response.body?.cancel();
            throw new Error('更新下载失败，请检查网络后重试');
          }
          await writeChunks(handle,response.body,update.size,signal,progress);
        } finally {
          await handle.close();
        }
        await verifyFile(partial,update);
      }
      signal.throwIfAborted();
      this.file = this.cachedPath(update);
      await fs.rename(partial,this.file);
      await fs.rmdir(directory).catch(() => {});
      return this.emit({status:'ready',progress:100,message:''});
    } catch (error) {
      this.onError(error);
      if (directory) { await fs.rm(path.join(directory,'package.partial'),{force:true}); await fs.rmdir(directory).catch(()=>{}); }
      this.file = null;
      if (this.controller.signal.aborted) return this.emit({status:'available',progress:0,message:'已取消下载'});
      return this.emit({status:'error',phase:'download',progress:0,message:/^更新/.test(error.message)?error.message:'下载中断，请检查网络后重新下载'});
    }
  }
  cancel() { if (this.state.status === 'downloading') this.controller?.abort(); return this.snapshot(); }
  async verifiedPackage() {
    const file = this.file, update = this.state.update;
    if (this.state.status !== 'ready' || !file) throw new Error('请先下载更新');
    await verifyFile(file,update);
    if (this.state.status !== 'ready' || this.file !== file || this.state.update !== update) {
      throw new Error('更新版本已变化，请稍后重试');
    }
    return { file, update };
  }
}
module.exports = { UpdateService, verifyFile };
