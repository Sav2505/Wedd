import { describe, expect, it } from 'vitest';
import { formatMessageDeliveryDate, normalizeGuestSearch } from './messageDeliveryHistory';

describe('message delivery history', () => {
  it('matches full names regardless of case and repeated whitespace', () => {
    const name = normalizeGuestSearch('  David   Levi  ');
    expect(name.includes(normalizeGuestSearch('VID   LEV'))).toBe(true);
    expect(name.includes(normalizeGuestSearch('other'))).toBe(false);
    expect(name.includes(normalizeGuestSearch('  '))).toBe(true);
    expect(normalizeGuestSearch('שרה   כהן').includes(normalizeGuestSearch('רה כה'))).toBe(true);
  });

  it('formats timestamps in Israel time across daylight saving', () => {
    expect(formatMessageDeliveryDate('2026-01-01T10:00:00Z')).toContain('12:00');
    expect(formatMessageDeliveryDate('2026-07-01T10:00:00Z')).toContain('13:00');
  });
});