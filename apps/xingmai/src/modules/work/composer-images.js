import { createHash } from 'node:crypto';
import { record, writeRecord, fault } from './center-db.js';
import { isImage } from './rich-content.js';

const MB = 1024 * 1024;
const MAX_INLINE_BYTES = 3 * MB;
// Match work-tasks.js. The proxy limit applies to each request, so send large files in parts.
export const DAILY_IMAGE_CHUNK_BYTES = 960 * 1024;
export const DAILY_IMAGE_LIMIT = 20;

async function storeImage(id, mime, bytes) {
  // Content-addressed writes make concurrent uploads and retries idempotent.
  if (!await record(id)) {
    try { await writeRecord('compose-image', id, { mime, data: bytes.toString('base64') }); }
    catch (error) { if (error.statusCode !== 409) throw error; }
  }
}

const chunkId = (id, index) => `daily-image-chunk:${id.slice('compose-image:'.length)}:${index}`;

export async function uploadComposerImageChunk(owner, upload, index, last, mime, bytes, taskId = '') {
  if (typeof upload !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(upload) ||
      !Number.isSafeInteger(index) || index < 0) fault('图片上传编号无效，请重新粘贴');
  if (!Buffer.isBuffer(bytes) || !bytes.length) fault('图片不能为空');
  if (bytes.length > DAILY_IMAGE_CHUNK_BYTES || (!last && bytes.length !== DAILY_IMAGE_CHUNK_BYTES)) fault('图片分片大小不正确，请重新上传');
  if (index === 0 && !isImage({ mime, bytes })) fault('图片格式无效，支持 PNG、JPG、GIF、WebP、BMP');

  const size = index * DAILY_IMAGE_CHUNK_BYTES + bytes.length;
  if (taskId && size > MAX_INLINE_BYTES) fault('任务图片和附件合计最多 3 MB', 413);
  const scope = taskId ? 'task:' + taskId : 'daily';
  const id = 'compose-image:' + createHash('sha256').update(`${scope}:${owner}:${upload}`).digest('hex');
  const previous = await record(id);
  if (previous && (previous.mime !== mime || index >= previous.chunkCount || last !== (index === previous.chunkCount - 1))) {
    fault('图片分片与原上传不一致，请重新粘贴', 409);
  }
  if (index > 0 && !previous) {
    const chunk = await record(chunkId(id, index - 1));
    if (chunk?.kind !== 'daily-image-chunk' || chunk.mime !== mime || chunk.last || chunk.size !== DAILY_IMAGE_CHUNK_BYTES) {
      fault('图片分片不完整，请重新粘贴', 409);
    }
  }
  const partId = chunkId(id, index);
  const data = bytes.toString('base64');
  let existing = await record(partId);
  if (!existing) {
    try { await writeRecord('daily-image-chunk', partId, { data, mime, size: bytes.length, last }); }
    catch (error) {
      if (error.statusCode !== 409) throw error;
      existing = await record(partId);
    }
  }
  if (existing && (existing.data !== data || existing.mime !== mime || existing.last !== last)) {
    fault('图片分片与原上传不一致，请重新粘贴', 409);
  }
  if (!last) return null;
  if (previous) return id;

  const ownership = taskId ? { taskId, taskOwner: owner } : { dailyOwner: owner };
  try { await writeRecord('compose-image', id, { ...ownership, mime, size, chunkCount: index + 1 }); }
  catch (error) { if (error.statusCode !== 409) throw error; }
  return id;
}

export async function* readDailyImageChunks(image) {
  for (let index = 0; index < image.chunkCount; index++) {
    const chunk = await record(chunkId(image.id, index));
    if (chunk?.kind !== 'daily-image-chunk') throw new Error('图片分片缺失');
    yield Buffer.from(chunk.data, 'base64');
  }
}

// Immutable bytes live outside business records, so daily snapshots/history only copy small references.
// An image is served only after the caller can read a business record that references it.
export async function saveComposerImages(input, fields, previous = [], owner = '', { daily = false, taskId = '' } = {}) {
  if (input === undefined) return previous;
  const maxImages = daily ? DAILY_IMAGE_LIMIT : 3;
  if (!Array.isArray(input) || input.length > maxImages) fault(`每次提交最多添加 ${maxImages} 张图片`);
  const allowed = new Set(fields), result = [], uploads = new Map(), uploaded = new Map();
  let size = 0;
  for (const item of input) {
    if (!item || !allowed.has(item.field)) fault('图片所属输入框不合法');
    let image;
    const name = String(item.name || '图片').slice(0, 180);
    if (item.uploadId != null) {
      if ((!daily && !taskId) || typeof item.uploadId !== 'string' || !/^compose-image:[a-f0-9]{64}$/.test(item.uploadId)) fault('图片引用无效，请重新添加', 403);
      if (!uploaded.has(item.uploadId)) uploaded.set(item.uploadId, await record(item.uploadId));
      const stored = uploaded.get(item.uploadId);
      if (stored?.kind !== 'compose-image' || (daily ? stored.dailyOwner !== owner : stored.taskOwner !== owner || stored.taskId !== taskId)) fault('图片引用无效，请重新添加', 403);
      image = { id: stored.id, field: item.field, mime: stored.mime, size: stored.size, name };
    } else if (item.id && item.data == null) {
      const old = previous.find(image => image.id === item.id && image.field === item.field);
      if (!old) fault('图片引用无效，请重新添加', 403);
      image = old;
    } else {
      // Clients with the previous editor can still send inline Base64 images.
      if (typeof item.data !== 'string' || item.data.length > MAX_INLINE_BYTES * 4 / 3 || !/^[A-Za-z0-9+/]*={0,2}$/.test(item.data)) fault('图片数据不合法或超过 3 MB');
      const bytes = Buffer.from(item.data, 'base64'), mime = String(item.mime || '');
      if (!bytes.length) fault('图片不能为空');
      if (!isImage({ mime, bytes })) fault('图片格式无效，支持 PNG、JPG、GIF、WebP、BMP');
      const id = 'compose-image:' + createHash('sha256').update(owner + ':' + mime + ':').update(bytes).digest('hex');
      image = { id, field: item.field, mime, size: bytes.length, name };
      uploads.set(id, { mime, bytes });
    }
    size += image.size;
    if (!daily && size > MAX_INLINE_BYTES) fault('图片合计最多 3 MB');
    result.push(image);
  }
  for (const [id, { mime, bytes }] of uploads) {
    await storeImage(id, mime, bytes);
  }
  return result;
}

export function containsComposerImage(value, id) {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value.composerImages) && value.composerImages.some(image => image.id === id)) return true;
  return Object.entries(value).some(([key, child]) => key !== 'composerImages' && child && typeof child === 'object' && containsComposerImage(child, id));
}
