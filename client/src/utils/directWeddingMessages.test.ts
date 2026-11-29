import { describe, expect, it } from 'vitest';
import { directMessageOptions, getDirectMessageUnavailableReason, getSecondReminderStatus, getSecondReminderStatusLabel } from './directWeddingMessages';

describe('manual second reminder', () => {
  it('appears immediately after the first reminder', () => {
    const index = directMessageOptions.findIndex((option) => option.value === 'wedding_reminder');
    expect(directMessageOptions[index + 1]).toMatchObject({ value: 'second_reminder', label: 'תזכורת שנייה' });
  });

  it('allows pending guests and test sends, but rejects guests who responded', () => {
    expect(getDirectMessageUnavailableReason('second_reminder', { rsvp_status: 'PENDING' }, '2027-06-14')).toBeNull();
    for (const rsvp_status of ['COMING', 'NOT_COMING'] as const) {
      expect(getDirectMessageUnavailableReason('second_reminder', { rsvp_status }, '2027-06-14')).not.toBeNull();
      expect(getDirectMessageUnavailableReason('second_reminder', { rsvp_status }, '2027-06-14', '2027-06-01', true)).toBeNull();
    }
  });

  it('distinguishes sent, not sent, loading and unavailable status', () => {
    expect(getSecondReminderStatusLabel(getSecondReminderStatus('2027-01-02T10:00:00Z'))).toBe('נשלחה לאורח');
    expect(getSecondReminderStatusLabel(getSecondReminderStatus(null))).toBe('טרם נשלחה לאורח');
    expect(getSecondReminderStatusLabel(getSecondReminderStatus(undefined))).toBe('סטטוס השליחה אינו זמין');
    expect(getSecondReminderStatusLabel('loading')).toBe('בודק סטטוס שליחה...');
  });
});