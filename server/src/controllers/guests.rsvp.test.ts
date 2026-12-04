import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Request, Response } from 'express';
import { pool } from '../db/pool';
import { updateMyRsvp } from './guests.controller';

test('RSVP meal counts are validated and retained for non-coming statuses', async () => {
  const originalQuery = pool.query;
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const row = {
    id: 'guest-1',
    rsvp_status: 'NOT_COMING',
    number_of_guests: 3,
    rsvp_updated_at: null,
    vegetarian_count: 1,
    vegan_count: 1,
    regular_count: 1,
    requested_dish_type: null,
    dish_notes: 'Please keep the dishes separate',
  };
  pool.query = (async (sql: string, values: unknown[]) => {
    calls.push({ sql, values });
    return { rows: [row] };
  }) as typeof pool.query;

  let result: unknown;
  let error: unknown;
  const response = { json: (value: unknown) => { result = value; } } as Response;
  const next = (value?: unknown) => { error = value; };
  const request = (body: unknown) => ({ body, guestId: 'guest-1' }) as unknown as Request;

  try {
    for (const body of [
      { rsvp_status: 'COMING', number_of_guests: 2, vegetarian_count: 2, vegan_count: 1 },
      { rsvp_status: 'COMING', number_of_guests: 3, vegetarian_count: -1, vegan_count: 0 },
      { rsvp_status: 'COMING', number_of_guests: 3, vegetarian_count: 1.5, vegan_count: 0 },
    ]) {
      error = undefined;
      await updateMyRsvp(request(body), response, next);
      assert.equal((error as { statusCode: number }).statusCode, 400);
    }
    assert.equal(calls.length, 0);

    error = undefined;
    await updateMyRsvp(request({
      rsvp_status: 'NOT_COMING',
      number_of_guests: 3,
      vegetarian_count: 1,
      vegan_count: 1,
      dish_notes: 'Please keep the dishes separate',
    }), response, next);

    assert.equal(error, undefined);
    assert.deepEqual(calls[0].values, [
      'NOT_COMING', 3, 'guest-1', 1, 1, null, 'Please keep the dishes separate',
    ]);
    assert.match(calls[0].sql, /number_of_guests = \$2/);
    assert.deepEqual(result, { success: true, data: row });
  } finally {
    pool.query = originalQuery;
  }
});

test('RSVP notifications are asynchronous and only follow meaningful attendance changes', async () => {
  const originalQuery = pool.query;
  const originalEnv = {
    IS_PROD: process.env.IS_PROD,
    BREVO_API_KEY: process.env.BREVO_API_KEY,
    EMAIL_ADMIN: process.env.EMAIL_ADMIN,
  };
  process.env.IS_PROD = 'true';
  process.env.BREVO_API_KEY = 'test-key';
  process.env.EMAIL_ADMIN = 'sender@example.com';
  let releaseDelivery: () => void = () => {};
  const deliveryGate = new Promise<void>(resolve => { releaseDelivery = resolve; });
  const sent: Array<{ subject: string; to: Array<{ email: string }> }> = [];
  const fetchMock = mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    sent.push(JSON.parse(init?.body as string));
    await deliveryGate;
    return new globalThis.Response(JSON.stringify({ messageId: 'message' }), { status: 201 });
  });
  let previousStatus = 'PENDING';
  let previousCount = 1;
  let notificationQueries = 0;
  pool.query = (async (sql: string, values: unknown[]) => {
    if (sql.includes('SELECT email FROM wedding_info')) {
      notificationQueries++;
      return { rows: [{ email: 'couple@example.com' }] };
    }
    assert.match(sql, /FOR UPDATE/);
    return { rows: [{
      id: 'guest-1', rsvp_status: values[0], number_of_guests: values[1], rsvp_updated_at: null,
      vegetarian_count: 0, vegan_count: 0, regular_count: values[1], requested_dish_type: 'regular', dish_notes: null,
      previous_status: previousStatus, previous_count: previousCount, wedding_id: 7, full_name: 'דנה',
    }] };
  }) as typeof pool.query;
  const next = (error?: unknown) => { if (error) throw error; };
  const result: { value?: { success: boolean; data: Record<string, unknown> } } = {};
  const response = { json: (value: typeof result.value) => { result.value = value; } } as Response;
  const update = async (status: string, count: number) => {
    await updateMyRsvp({ guestId: 'guest-1', body: { rsvp_status: status, number_of_guests: count } } as unknown as Request, response, next);
    assert.equal(result.value?.success, true);
    assert.equal('previous_status' in result.value!.data, false);
    await new Promise<void>(resolve => setImmediate(resolve));
  };

  try {
    await update('COMING', 2);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to[0].email, 'couple@example.com');
    previousStatus = 'COMING';
    previousCount = 2;
    await update('COMING', 2);
    assert.equal(sent.length, 1);
    await update('COMING', 3);
    assert.equal(sent.length, 2);
    await update('NOT_COMING', 3);
    assert.equal(sent.length, 3);
    assert.match(sent[2].subject, /סירוב/);
    previousStatus = 'NOT_COMING';
    await update('NOT_COMING', 2);
    await update('PENDING', 1);
    assert.equal(notificationQueries, 3);
    assert.equal(sent.length, 3);
  } finally {
    releaseDelivery();
    fetchMock.mock.restore();
    pool.query = originalQuery;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});