const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { gunzipSync } = require('node:zlib');
const { MAX_DOWNLOAD, MAX_BLOCKMAP } = require('./update-policy.cjs');

function parseBlockMap(bytes, fileSize) {
  const map = JSON.parse(gunzipSync(bytes, { maxOutputLength: 4 * 1024 * 1024 }).toString('utf8'));
  const file = map.files?.[0];
  if (map.version !== '2' || map.files.length !== 1 || file?.offset !== 0 ||
      !Array.isArray(file.sizes) || !Array.isArray(file.checksums) ||
      file.sizes.length !== file.checksums.length) throw new Error('Unsupported update block map');
  let offset = 0;
  const blocks = file.sizes.map((size, index) => {
    const hash = file.checksums[index];
    if (!Number.isSafeInteger(size) || size < 1 || size > fileSize - offset ||
        typeof hash !== 'string' || !/^[A-Za-z0-9+/]{24}$/.test(hash)) {
      throw new Error('Invalid update block map');
    }
    const block = { offset, size, hash };
    offset += size;
    return block;
  });
  if (offset !== fileSize) throw new Error('Update block map did not cover the package');
  return blocks;
}

function differentialPlan(base, target) {
  const reusable = new Map(base.map(block => [block.hash + ':' + block.size, block.offset]));
  const steps = [];
  let downloadBytes = 0;
  let requestCount = 0;
  for (const block of target) {
    const baseOffset = reusable.get(block.hash + ':' + block.size);
    const remote = baseOffset === undefined;
    const offset = remote ? block.offset : baseOffset;
    const previous = steps.at(-1);
    if (previous?.remote === remote && previous.offset + previous.size === offset) {
      previous.size += block.size;
    } else {
      steps.push({ remote, offset, size: block.size });
      if (remote) requestCount++;
    }
    if (remote) downloadBytes += block.size;
  }
  return { steps, downloadBytes, requestCount };
}

async function fetchBlockMap(fetchAsset, url, expected, signal) {
  const response = await fetchAsset(url, { signal });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error('Update block map unavailable');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > (expected?.size ?? MAX_BLOCKMAP)) throw new Error('Update block map too large');
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks, length);
  if (expected && (length !== expected.size ||
      createHash('sha256').update(bytes).digest('hex') !== expected.sha256)) {
    throw new Error('Update block map failed verification');
  }
  return bytes;
}

async function writeChunks(file, chunks, size, signal, onBytes) {
  let total = 0;
  for await (const chunk of chunks) {
    signal.throwIfAborted();
    total += chunk.length;
    if (total > size) throw new Error('更新包大小校验失败，请重新下载');
    let offset = 0;
    while (offset < chunk.length) {
      const { bytesWritten } = await file.write(chunk, offset, chunk.length - offset);
      if (!bytesWritten) throw new Error('更新包写入失败');
      offset += bytesWritten;
    }
    onBytes(total);
  }
  if (total !== size) throw new Error('更新包大小校验失败，请重新下载');
}

async function assembleUpdate({ baseFile, baseUrl, update, destination, fetchAsset, signal, onProgress }) {
  const base = await fs.open(baseFile, 'r');
  try {
    const { size } = await base.stat();
    if (size < 1024 || size > MAX_DOWNLOAD) return false;
    const mapsSignal = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
    const [oldMap, newMap] = await Promise.all([
      fetchBlockMap(fetchAsset, baseUrl + '.blockmap', null, mapsSignal),
      fetchBlockMap(fetchAsset, update.url + '.blockmap', update.blockMap, mapsSignal),
    ]);
    const plan = differentialPlan(parseBlockMap(oldMap, size), parseBlockMap(newMap, update.size));
    if (plan.requestCount > 48 || plan.downloadBytes + oldMap.length + newMap.length >= update.size * 0.65) return false;
    const output = await fs.open(destination, 'w');
    try {
      let complete = 0;
      for (const step of plan.steps) {
        signal.throwIfAborted();
        const end = step.offset + step.size - 1;
        let chunks;
        if (step.remote) {
          const response = await fetchAsset(update.url, {
            signal, headers: { Range: 'bytes=' + step.offset + '-' + end },
          });
          const expected = 'bytes ' + step.offset + '-' + end + '/' + update.size;
          if (response.status !== 206 || response.headers.get('content-range') !== expected || !response.body) {
            await response.body?.cancel();
            throw new Error('Server did not return the expected update range');
          }
          chunks = response.body;
        } else {
          chunks = base.createReadStream({ start: step.offset, end, autoClose: false });
        }
        await writeChunks(output, chunks, step.size, signal, bytes => onProgress(complete + bytes));
        complete += step.size;
      }
    } finally {
      await output.close();
    }
    return true;
  } finally {
    await base.close();
  }
}

module.exports = { assembleUpdate, differentialPlan, parseBlockMap, writeChunks };
