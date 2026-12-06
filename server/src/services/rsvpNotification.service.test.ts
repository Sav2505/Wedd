import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../db/pool';
import { sendRsvpNotification } from './rsvpNotification.service';
import type { MailInput } from './email.service';

test('RSVP notification uses the saved wedding email and escapes guest names', async () => {
  const originalQuery = pool.query;
  let query = '';
  let values: unknown[] = [];
  const messages: MailInput[] = [];
  pool.query = (async (sql: string, params: unknown[]) => {
    query = sql;
    values = params;
    return { rows: [{ email: ' couple@example.com ' }] };
  }) as typeof pool.query;
  try {
    await sendRsvpNotification({ weddingId: 7, guestName: '<Guest>', status: 'COMING', guestCount: 3, previousStatus: 'COMING', previousGuestCount: 4 }, async message => {
      messages.push(message);
      return { messageId: 'message' };
    });
    assert.deepEqual(values, [7]);
    assert.match(query, /Asia\/Jerusalem/);
    assert.match(query, /wedding_date < .*\+ 4/);
    assert.equal(messages[0].to, 'couple@example.com');
    assert.match(messages[0].html, /&lt;Guest&gt;/);
    assert.match(messages[0].text, /מצב קודם: מגיעים \(4 אנשים\)/);
    assert.match(messages[0].text, /מצב חדש: מגיעים \(3 אנשים\)/);
    assert.match(messages[0].html, /מצב קודם:<\/strong> מגיעים \(4 אנשים\)/);
    assert.match(messages[0].html, /מצב חדש:<\/strong> מגיעים \(3 אנשים\)/);
  } finally { pool.query = originalQuery; }
});

test('RSVP notification sends a refusal and skips weddings outside the window or without an email', async () => {
  const originalQuery = pool.query;
  let rows: Array<{ email: string | null }> = [{ email: 'couple@example.com' }];
  const messages: MailInput[] = [];
  pool.query = (async () => ({ rows })) as unknown as typeof pool.query;
  const deliver = async (message: MailInput) => { messages.push(message); return { messageId: 'message' }; };
  const notification = { weddingId: 7, guestName: 'דנה', status: 'NOT_COMING' as const, guestCount: 1, previousStatus: 'PENDING' as const, previousGuestCount: 2 };
  try {
    await sendRsvpNotification(notification, deliver);
    assert.match(messages[0].subject, /סירוב/);
    assert.match(messages[0].text, /מצב קודם: ממתינים לתשובה/);
    assert.match(messages[0].text, /מצב חדש: לא מגיעים/);
    rows = [];
    await sendRsvpNotification(notification, deliver);
    rows = [{ email: null }];
    await sendRsvpNotification(notification, deliver);
    assert.equal(messages.length, 1);
  } finally { pool.query = originalQuery; }
});

test('RSVP notification describes a previous refusal or unknown status', async () => {
  const originalQuery = pool.query;
  const messages: MailInput[] = [];
  pool.query = (async () => ({ rows: [{ email: 'couple@example.com' }] })) as unknown as typeof pool.query;
  const deliver = async (message: MailInput) => { messages.push(message); return { messageId: 'message' }; };
  try {
    const notification = { weddingId: 7, guestName: 'דנה', status: 'COMING' as const, guestCount: 2 };
    await sendRsvpNotification({ ...notification, previousStatus: 'NOT_COMING', previousGuestCount: 4 }, deliver);
    await sendRsvpNotification({ ...notification, previousStatus: null, previousGuestCount: null }, deliver);
    await sendRsvpNotification({ ...notification, guestCount: 1, previousStatus: 'COMING', previousGuestCount: 1 }, deliver);
    assert.match(messages[0].text, /מצב קודם: לא מגיעים\nמצב חדש: מגיעים \(2 אנשים\)/);
    assert.match(messages[1].text, /מצב קודם: לא ידוע/);
    assert.match(messages[2].text, /מצב קודם: מגיעים \(1 אדם\)\nמצב חדש: מגיעים \(1 אדם\)/);
  } finally { pool.query = originalQuery; }
});