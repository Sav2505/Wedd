import { pool } from '../db/pool';
import { createError } from '../middleware/errorHandler';

export async function getMessageDeliveryHistory(coupleId: string, weddingId: number) {
  const access = await pool.query(
    `SELECT 1 FROM guests WHERE id = $1 AND wedding_id = $2 AND role = 'couple'`,
    [coupleId, weddingId],
  );
  if (!access.rows.length) throw createError('אין הרשאה לחתונה המבוקשת', 403);

  const schema = await pool.query<{ group_deliveries_ready: boolean }>(
    `SELECT to_regclass('wedding_whatsapp_group_deliveries') IS NOT NULL AS group_deliveries_ready`,
  );
  const groupCandidates = schema.rows[0]?.group_deliveries_ready ? `
         UNION ALL
         SELECT d.guest_id, d.template_name, d.updated_at, true
         FROM wedding_whatsapp_group_deliveries d
         JOIN guests g ON g.id = d.guest_id AND g.wedding_id = d.wedding_id AND g.role = 'guest'
         LEFT JOIN wedding_message_log l ON l.wedding_id = d.wedding_id AND l.guest_id = d.guest_id AND l.template_name = d.template_name
         WHERE d.wedding_id = $1 AND d.status = 'sent' AND l.sent_at IS NULL` : '';

  const [guests, customMessages, deliveries] = await Promise.all([
    pool.query(
      `SELECT id, full_name FROM guests
       WHERE wedding_id = $1 AND role = 'guest' ORDER BY full_name, id`,
      [weddingId],
    ),
    pool.query(
      `SELECT r.id::text, r.message_body, r.scheduled_at
       FROM wedding_custom_message_requests r
       WHERE r.wedding_id = $1 AND EXISTS (
         SELECT 1 FROM wedding_custom_message_deliveries d
         JOIN guests g ON g.id = d.guest_id AND g.wedding_id = r.wedding_id AND g.role = 'guest'
         WHERE d.request_id = r.id AND d.status = 'sent' AND d.sent_at IS NOT NULL
       )
       ORDER BY r.scheduled_at, r.id`,
      [weddingId],
    ),
    pool.query(
      `WITH candidates AS (
         SELECT l.guest_id, l.template_name AS message_key,
           COALESCE(l.sent_at, CASE WHEN l.status IN ('sent', 'delivered', 'read') THEN l.last_attempt_at END) AS sent_at,
           l.sent_at IS NULL AS estimated
         FROM wedding_message_log l
         JOIN guests g ON g.id = l.guest_id AND g.wedding_id = l.wedding_id AND g.role = 'guest'
         WHERE l.wedding_id = $1
         ${groupCandidates}
         UNION ALL
         SELECT g.id, 'second_reminder', g.second_reminder_sent_at, false
         FROM guests g WHERE g.wedding_id = $1 AND g.role = 'guest' AND g.second_reminder_sent_at IS NOT NULL
         UNION ALL
         SELECT d.guest_id, 'custom:' || r.id::text, d.sent_at, false
         FROM wedding_custom_message_deliveries d
         JOIN wedding_custom_message_requests r ON r.id = d.request_id
         JOIN guests g ON g.id = d.guest_id AND g.wedding_id = r.wedding_id AND g.role = 'guest'
         WHERE r.wedding_id = $1 AND d.status = 'sent' AND d.sent_at IS NOT NULL
       )
       SELECT DISTINCT ON (guest_id, message_key) guest_id, message_key, sent_at, estimated
       FROM candidates WHERE sent_at IS NOT NULL
       ORDER BY guest_id, message_key, sent_at DESC, estimated ASC`,
      [weddingId],
    ),
  ]);
  return { guests: guests.rows, customMessages: customMessages.rows, deliveries: deliveries.rows };
}