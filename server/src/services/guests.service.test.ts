import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../db/pool';
import { createGuest, listGuests, updateGuest } from './guests.service';

test('createGuest stores gift amount and kind', async () => {
  const originalQuery = pool.query;
  let insertSql = '';
  let insertValues: unknown[] = [];

  pool.query = (async (sql: string, values?: unknown[]) => {
    if (sql.includes('INSERT INTO guests')) {
      insertSql = sql;
      insertValues = values ?? [];
      return { rows: [{ id: 'guest-1', gift_amount: 500, gift_kind: 'מזומן' }] };
    }
    return { rows: [] };
  }) as typeof pool.query;

  try {
    const guest = await createGuest({
      wedding_id: 12,
      first_name: 'דנה',
      last_name: 'כהן',
      phone: '0501234567',
      gift_amount: 500,
      gift_kind: 'מזומן',
    });

    assert.match(insertSql, /gift_amount, gift_kind/);
    assert.deepEqual(insertValues.slice(-2), [500, 'מזומן']);
    assert.equal(guest.gift_kind, 'מזומן');
  } finally {
    pool.query = originalQuery;
  }
});

test('concurrent gift updates only write the field included in each request', async () => {
  const originalQuery = pool.query;
  const updates: Array<{ sql: string; values: unknown[] }> = [];
  const currentGuest = {
    first_name: 'דנה',
    last_name: 'כהן',
    full_name: 'דנה כהן',
    phone: '0501234567',
    side: null,
    guest_group_id: null,
    gift_amount: null,
    gift_kind: null,
  };

  pool.query = (async (sql: string, values?: unknown[]) => {
    if (sql.includes('UPDATE guests')) updates.push({ sql, values: values ?? [] });
    return { rows: [currentGuest] };
  }) as typeof pool.query;

  try {
    await Promise.all([
      updateGuest('guest-1', { gift_amount: 500 }),
      updateGuest('guest-1', { gift_kind: 'מזומן' }),
      updateGuest('guest-1', { gift_notes: 'מתנה משותפת' }),
    ]);

    assert.equal(updates.length, 3);
    const amountUpdate = updates.find(({ sql }) => sql.includes('gift_amount ='));
    const kindUpdate = updates.find(({ sql }) => sql.includes('gift_kind ='));
    const notesUpdate = updates.find(({ sql }) => sql.includes('gift_notes ='));
    assert.ok(amountUpdate);
    assert.ok(kindUpdate);
    assert.ok(notesUpdate);
    assert.doesNotMatch(amountUpdate.sql, /gift_kind\s*=/);
    assert.doesNotMatch(amountUpdate.sql, /gift_notes\s*=/);
    assert.doesNotMatch(kindUpdate.sql, /gift_amount\s*=/);
    assert.doesNotMatch(kindUpdate.sql, /gift_notes\s*=/);
    assert.doesNotMatch(notesUpdate.sql, /gift_(amount|kind)\s*=/);
    assert.deepEqual(notesUpdate.values, ['מתנה משותפת', 'guest-1']);
    assert.match(notesUpdate.sql, /RETURNING[\s\S]*gift_notes/);
  } finally {
    pool.query = originalQuery;
  }
});

test('guest list returns the second reminder timestamp for the requested wedding', async () => {
  const originalQuery = pool.query;
  const sentAt = '2027-01-02T10:00:00.000Z';
  pool.query = (async (sql: string, values?: unknown[]) => {
    assert.match(sql, /g\.second_reminder_sent_at/);
    assert.match(sql, /g\.gift_notes/);
    assert.match(sql, /g\.wedding_id = \$1/);
    assert.deepEqual(values, [12]);
    return { rows: [{ id: 'guest-1', second_reminder_sent_at: sentAt }] };
  }) as typeof pool.query;
  try {
    const guests = await listGuests(12);
    assert.equal(guests[0].second_reminder_sent_at, sentAt);
  } finally {
    pool.query = originalQuery;
  }
});