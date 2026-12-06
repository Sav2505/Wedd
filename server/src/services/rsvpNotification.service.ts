import { pool } from '../db/pool';
import type { RsvpStatus } from '../types';
import { sendMail } from './email.service';

export interface RsvpNotification {
  weddingId: number;
  guestName: string;
  status: 'COMING' | 'NOT_COMING';
  guestCount: number;
  previousStatus: RsvpStatus | null;
  previousGuestCount: number | null;
}

function describeStatus(status: RsvpStatus | null, guestCount: number | null): string {
  if (status === 'COMING') {
    return guestCount == null ? 'מגיעים (מספר אנשים לא ידוע)' : `מגיעים (${guestCount} ${guestCount === 1 ? 'אדם' : 'אנשים'})`;
  }
  if (status === 'NOT_COMING') return 'לא מגיעים';
  if (status === 'PENDING') return 'ממתינים לתשובה';
  return 'לא ידוע';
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
  const previous = describeStatus(notification.previousStatus, notification.previousGuestCount);
  const current = describeStatus(notification.status, notification.guestCount);
  const text = `${notification.guestName} עדכן/ה את אישור ההגעה.\nמצב קודם: ${previous}\nמצב חדש: ${current}`;
  const html = `<div dir="rtl"><p><strong>${guestName}</strong> עדכן/ה את אישור ההגעה.</p><p><strong>מצב קודם:</strong> ${previous}<br><strong>מצב חדש:</strong> ${current}</p></div>`;
  await deliver({ to: email, subject, text, html });
}