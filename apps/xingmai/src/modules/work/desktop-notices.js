import { dbMode, query } from '../profile/auth.js';
import { ensureCenterSchema, fault, record, records, stamp, writeRecord } from './center-db.js';

const preferenceId = personId => 'desktop-reminders:' + personId;

export async function usesDesktopReminders(personId) {
  return (await record(preferenceId(personId)))?.kind === 'desktop-reminders';
}

export async function enableDesktopReminders(personId) {
  if (await usesDesktopReminders(personId)) return;
  try {
    await writeRecord('desktop-reminders', preferenceId(personId), { personId, enabledAt: stamp() });
  } catch (error) {
    if (error.statusCode !== 409 || !await usesDesktopReminders(personId)) throw error;
  }
}

export async function unreadDesktopNotices(personId, now = new Date()) {
  const cutoff = now.toISOString();
  let notices;
  if (dbMode() === 'mysql') {
    await ensureCenterSchema();
    const [rows] = await query(`SELECT body FROM work_center_record
      WHERE kind = 'notice' AND JSON_VALID(body)
        AND JSON_UNQUOTE(JSON_EXTRACT(body, '$.personId')) = ?
        AND COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(body, '$.readAt')), 'null'), '') = ''
        AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(body, '$.deliveryStatus')), '') <> 'cancelled'
        AND (JSON_EXTRACT(body, '$.expiresAt') IS NULL OR
          (JSON_UNQUOTE(JSON_EXTRACT(body, '$.expiresAt')) > ? AND
           JSON_UNQUOTE(JSON_EXTRACT(body, '$.deliveryStatus')) = 'sent'))
      ORDER BY JSON_UNQUOTE(JSON_EXTRACT(body, '$.createdAt')) DESC, id LIMIT 100`, [String(personId), cutoff]);
    notices = rows.map(row => JSON.parse(row.body));
  } else {
    notices = (await records('notice')).filter(notice =>
      String(notice.personId) === String(personId) && !notice.readAt && notice.deliveryStatus !== 'cancelled' &&
      (!notice.expiresAt || (notice.expiresAt > cutoff && notice.deliveryStatus === 'sent')))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 100);
  }
  return notices.map(({ id, title, text, url, button, reminderKind, eventKind, workDate, taskId, card }) => ({
    id, title, text, url, button, reminderKind, eventKind, workDate, taskId,
    priority: taskId && Array.isArray(card?.fields) ? card.fields.find(field => field?.label === '优先级')?.value : undefined,
    card: card ? { summary: card.summary } : undefined,
  }));
}

export async function acknowledgeNotice(personId, id, desktop = false) {
  const previous = await record(id);
  if (previous?.kind !== 'notice' || String(previous.personId) !== String(personId)) {
    fault('没有这条消息', 404);
  }
  if (previous.readAt && (!desktop || previous.desktopReadAt)) return previous;
  const now = stamp();
  const patch = desktop ? { desktopReadAt: now } : {};
  return writeRecord('notice', id, { ...previous, ...patch, readAt: previous.readAt || now }, previous.revision);
}
