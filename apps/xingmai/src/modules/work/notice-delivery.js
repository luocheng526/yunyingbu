import { randomUUID } from 'node:crypto';
import { dbMode, query } from '../profile/auth.js';
import { record, writeRecord } from './center-db.js';
import { dingUserOf, sendBatchWorkNotice, sendTaskNotice } from './dingtalk.js';
import { usesDesktopReminders } from './desktop-notices.js';
const MINUTE = 60000;
const time = value => Date.parse(/Z$|[+-]\d\d:\d\d$/.test(value || '') ? value : value + '+08:00');
const MAX_DAILY_RECIPIENTS = 100;
const conflict = error => error.statusCode === 409 || ['ER_DUP_ENTRY', 'ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(error.code);

// The site notice doubles as a durable delivery record. Claim each recipient
// before sending so separate workers can process disjoint sets of notices.
async function claimNotice(item, now, resolveUser, desktop) {
  let old = await record(item.id);
  if (!old && dbMode() === 'mysql') {
    const seed = { ...item, kind: 'notice', revision: 1, deliveryStatus: 'pending', createdAt: now.toISOString(), readAt: null };
    await query('INSERT IGNORE INTO work_center_record (id,kind,revision,body) VALUES (?,?,?,?)', [item.id, 'notice', 1, JSON.stringify(seed)]);
    old = await record(item.id);
  }
  const at = now.getTime();
  if (old?.sentAt || time(old?.leaseUntil) > at) return null;
  const blocked = old?.deliveryStatus === 'blocked';
  if (!desktop && !blocked && time(old?.nextAttemptAt) > at) return null;
  const userid = desktop ? '' : resolveUser(item.personId);
  if (blocked && !userid && !desktop) return null;
  const lease = randomUUID(), iso = now.toISOString();
  try {
    const claimed = await writeRecord('notice', item.id, { ...old, ...item,
      createdAt: old?.createdAt || iso, readAt: old?.readAt || null,
      deliveryStatus: 'sending', lease, leaseUntil: new Date(at + 2 * MINUTE).toISOString(),
      attempts: (old?.attempts || 0) + (userid || desktop ? 1 : 0), lastAttemptAt: iso }, old?.revision || 0);
    return { item, userid, desktop, lease, iso, at, attempts: claimed.attempts };
  } catch (error) {
    if (conflict(error)) return null;
    throw error;
  }
}

async function finish(claim, status, { channel, receipt, errorCode = '' } = {}) {
  const { item, lease, iso, at, attempts } = claim;
  const patch = { nextAttemptAt: null, lastError: '', providerErrorCode: '' };
  if (status === 'sent') {
    patch.channel = channel;
    patch.sentAt = iso;
    if (receipt) patch.providerTaskId = String(receipt);
  } else if (status === 'blocked') {
    patch.lastError = '接收人尚未绑定有效钉钉账号';
  } else if (status === 'failed') {
    patch.lastError = '钉钉暂未受理，稍后自动重试';
    patch.providerErrorCode = errorCode;
    patch.nextAttemptAt = new Date(at + Math.min(30, 2 ** Math.min(attempts - 1, 5)) * MINUTE).toISOString();
  }
  // A user may open the site notice while DingTalk is processing it.
  for (let attempt = 0; attempt < 5; attempt++) {
    const current = await record(item.id);
    if (current?.lease !== lease) return status;
    try {
      await writeRecord('notice', item.id, { ...current, ...patch, deliveryStatus: status, leaseUntil: null, lease: null }, current.revision);
      return status;
    } catch (error) { if (!conflict(error) || attempt === 4) throw error; }
  }
}

export async function deliverNotice(item, { now = new Date(), send = sendTaskNotice, resolveUser = dingUserOf, isCurrent = async () => true } = {}) {
  if (!await isCurrent()) return 'skipped';
  const claim = await claimNotice(item, now, resolveUser, await usesDesktopReminders(item.personId));
  if (!claim) return 'skipped';
  if (claim.desktop) return finishDesktop(claim, () => isCurrent());
  if (!claim.userid) return finish(claim, 'blocked');
  let channel;
  try {
    if (!await isCurrent()) return finish(claim, 'cancelled');
    channel = await send(claim.userid, item.title, item.text, item.url, item.button, item.personName, item.card);
  } catch {
    return finish(claim, 'failed');
  }
  return channel ? finish(claim, 'sent', { channel }) : finish(claim, 'failed');
}

async function finishDesktop(claim, isCurrent) {
  if (!await isCurrent(claim.item)) return finish(claim, 'cancelled');
  return finish(claim, 'sent', { channel: 'desktop' });
}

function validRecipient(userid) {
  return typeof userid === 'string' && userid.length > 0 && !/[,\s\u0000-\u001f\u007f]/u.test(userid);
}

export async function deliverDailyNotices(items, {
  now = () => new Date(), sendBatch = sendBatchWorkNotice, resolveUser = dingUserOf, isCurrent
}) {
  const result = { sent: 0, failed: 0, blocked: 0, skipped: 0, cancelled: 0 };
  const safeUser = personId => {
    const userid = resolveUser(personId);
    return validRecipient(userid) ? userid : '';
  };
  const count = async (item, action) => {
    try { result[await action()]++; }
    catch { result.failed++; console.error('日报提醒记录失败，将在下一轮重试', item.id); }
  };
  async function deliverClaims(claims) {
    const recipients = [];
    for (const claim of claims) {
      try {
        if (await isCurrent(claim.item)) recipients.push(claim);
        else await count(claim.item, () => finish(claim, 'cancelled'));
      } catch {
        await count(claim.item, () => finish(claim, 'failed'));
      }
    }
    if (!recipients.length) return;
    let receipt, errorCode = '';
    try {
      receipt = await sendBatch([...new Set(recipients.map(claim => claim.userid))], recipients[0].item);
    } catch (error) {
      const code = String(error?.code || (error?.name === 'TimeoutError' ? 'TimeoutError' : ''));
      if (/^[a-zA-Z0-9_.-]{1,64}$/.test(code)) errorCode = code;
    }
    for (const claim of recipients) {
      await count(claim.item, () => receipt ? finish(claim, 'sent', { channel: 'work', receipt }) : finish(claim, 'failed', { errorCode }));
    }
  }

  let claims = [];
  for (const item of items) {
    try {
      const claim = await isCurrent(item) ? await claimNotice(item, now(), safeUser, await usesDesktopReminders(item.personId)) : null;
      if (!claim) result.skipped++;
      else if (claim.desktop) await count(item, () => finishDesktop(claim, isCurrent));
      else if (!claim.userid) await count(item, () => finish(claim, 'blocked'));
      else claims.push(claim);
    } catch {
      result.failed++;
      console.error('日报提醒记录失败，将在下一轮重试', item.id);
    }

    if (claims.length >= MAX_DAILY_RECIPIENTS) {
      await deliverClaims(claims);
      claims = [];
    }
  }
  await deliverClaims(claims);
  return result;
}
