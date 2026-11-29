import type { DirectWeddingMessageTemplate } from '../services/guests.service';
import type { ManagedGuest } from '../types/domain';

export const directMessageOptions: Array<{ value: DirectWeddingMessageTemplate; label: string; description: string }> = [
  { value: 'wedding_confirmation', label: 'הזמנה ראשונית', description: 'הזמנה אישית עם פרטי האירוע וקישור לאישור הגעה' },
  { value: 'wedding_reminder', label: 'תזכורת לאישור הגעה', description: 'מיועדת רק למי שטרם הגיב' },
  { value: 'second_reminder', label: 'תזכורת שנייה', description: 'מיועדת רק למי שטרם הגיב' },
  { value: 'wedding_day_before', label: 'הודעה לקראת האירוע', description: 'כוללת מיקום, שעות ותווית זמן שמחושבת לפי היום' },
  { value: 'wedding_post_thanks', label: 'הודעת תודה', description: 'תודה אישית לאחר האירוע' },
];

function getIsraelDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getDirectMessageUnavailableReason(
  template: DirectWeddingMessageTemplate,
  guest: Pick<ManagedGuest, 'rsvp_status'>,
  weddingDate: string | undefined,
  today = getIsraelDateKey(),
  testMode = false,
): string | null {
  const eventDate = weddingDate?.slice(0, 10);
  if (!eventDate) return 'יש להגדיר תאריך אירוע';
  if (testMode) return null;
  if ((template === 'wedding_reminder' || template === 'second_reminder') && guest.rsvp_status !== 'PENDING') return 'נשלחת רק למי שטרם הגיב';
  if ((template === 'wedding_day_before' || template === 'wedding_post_thanks') && guest.rsvp_status !== 'COMING') {
    return 'נשלחת רק למי שאישר הגעה';
  }
  if (template === 'wedding_day_before' && today > eventDate) return 'מועד האירוע כבר עבר';
  if (template === 'wedding_post_thanks' && today <= eventDate) return 'זמינה לאחר יום האירוע';
  return null;
}

export type SecondReminderStatus = 'loading' | 'unknown' | 'sent' | 'not-sent';

export function getSecondReminderStatus(sentAt: string | null | undefined): SecondReminderStatus {
  if (sentAt === undefined) return 'unknown';
  return sentAt ? 'sent' : 'not-sent';
}

export function getSecondReminderStatusLabel(status: SecondReminderStatus): string {
  if (status === 'loading') return 'בודק סטטוס שליחה...';
  if (status === 'sent') return 'נשלחה לאורח';
  if (status === 'not-sent') return 'טרם נשלחה לאורח';
  return 'סטטוס השליחה אינו זמין';
}