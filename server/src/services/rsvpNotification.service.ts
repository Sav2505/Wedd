import { pool } from '../db/pool';
import { sendMail } from './email.service';

export interface RsvpNotification {
  weddingId: number;
  guestName: string;
  status: 'COMING' | 'NOT_COMING';
  guestCount: number;
}

export async function sendRsvpNotification(
  notification: RsvpNotification,
  deliver: typeof sendMail = sendMail,
): Promise<void> {
  const { rows } = await pool.query<{ email: string | null }>(
    `SELECT email FROM wedding_info
     WHERE id = $1
       AND wedding_date >= (NOW() AT TIME ZONE 'Asia/Jerusalem')::date
       AND wedding_date < (NOW() AT TIME ZONE 'Asia/Jerusalem')::date + 4`,
    [notification.weddingId],
  );
  const email = rows[0]?.email?.trim();
  if (!email) return;

  const guestName = notification.guestName.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
  const coming = notification.status === 'COMING';
  const subject = coming ? 'אישור הגעה חדש או מעודכן' : 'עדכון סירוב הגעה';
  const text = coming
    ? `${notification.guestName} אישר/ה הגעה עבור ${notification.guestCount} אנשים.`
    : `${notification.guestName} הודיע/ה שלא יגיע/תגיע.`;
  const html = coming
    ? `<div dir="rtl"><p><strong>${guestName}</strong> אישר/ה הגעה עבור ${notification.guestCount} אנשים.</p></div>`
    : `<div dir="rtl"><p><strong>${guestName}</strong> הודיע/ה שלא יגיע/תגיע.</p></div>`;
  await deliver({ to: email, subject, text, html });
}