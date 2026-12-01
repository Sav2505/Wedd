import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Request, Response } from 'express';
import { pool } from '../db/pool';
import { getIplanGuests } from './guests.controller';

test('IPLAN export is scoped to the authenticated couple and confirmed guests', async () => {
  const originalQuery = pool.query;
  const guests = [{ full_name: 'Guest', number_of_guests: 2, side: null, group_name: null, phone: '0501234567' }];
  let sql = '';
  let values: unknown[] = [];
  pool.query = (async (query: string, params: unknown[]) => {
    sql = query;
    values = params;
    return { rows: guests };
  }) as typeof pool.query;

  let result: unknown;
  let error: unknown;
  const request = { coupleId: 'couple-1', query: { wedding_id: '999' } } as unknown as Request;
  const response = { json: (value: unknown) => { result = value; } } as Response;
  try {
    await getIplanGuests(request, response, (value?: unknown) => { error = value; });
    assert.equal(error, undefined);
    assert.deepEqual(values, ['couple-1']);
    assert.match(sql, /couple\.wedding_id = g\.wedding_id/);
    assert.match(sql, /couple\.role = 'couple'/);
    assert.match(sql, /g\.role = 'guest'/);
    assert.match(sql, /g\.rsvp_status = 'COMING'/);
    assert.match(sql, /GREATEST\(COALESCE\(g\.number_of_guests, 1\), 1\)/);
    assert.deepEqual(result, { success: true, data: guests });
  } finally {
    pool.query = originalQuery;
  }
});