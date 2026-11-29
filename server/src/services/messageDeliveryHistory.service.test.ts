import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../db/pool';
import { getMessageDeliveryHistory } from './messageDeliveryHistory.service';

test('message history rejects access to another wedding before loading data', async () => {
  const originalQuery = pool.query;
  const calls: unknown[][] = [];
  pool.query = (async (_sql: string, values: unknown[]) => {
    calls.push(values);
    return { rows: [] };
  }) as unknown as typeof pool.query;
  try {
    await assert.rejects(getMessageDeliveryHistory('couple-1', 42), (error: unknown) => (error as { statusCode?: number }).statusCode === 403);
    assert.deepEqual(calls, [['couple-1', 42]]);
  } finally {
    pool.query = originalQuery;
  }
});

test('message history scopes all sources and distinguishes historical estimates', async () => {
  const originalQuery = pool.query;
  const queries: string[] = [];
  pool.query = (async (sql: string, values: unknown[]) => {
    queries.push(sql);
    if (sql.includes("role = 'couple'")) return { rows: [{ '?column?': 1 }] };
    if (sql.includes('to_regclass')) return { rows: [{ group_deliveries_ready: true }] };
    assert.deepEqual(values, [42]);
    if (sql.includes('WITH candidates')) return { rows: [{ guest_id: 'g1', message_key: 'wedding_confirmation', estimated: true }] };
    if (sql.includes('FROM wedding_custom_message_requests')) return { rows: [{ id: '10' }] };
    return { rows: [{ id: 'g1' }, { id: 'g2' }] };
  }) as unknown as typeof pool.query;
  try {
    const result = await getMessageDeliveryHistory('couple-1', 42);
    assert.equal(result.guests.length, 2);
    assert.equal(result.customMessages.length, 1);
    assert.equal(result.deliveries[0].estimated, true);
    const query = queries.find((sql) => sql.includes('WITH candidates'))!;
    assert.match(query, /l\.status IN \('sent', 'delivered', 'read'\)/);
    assert.match(query, /d\.status = 'sent' AND l\.sent_at IS NULL/);
    assert.match(query, /g\.wedding_id = r\.wedding_id/);
    assert.match(query, /DISTINCT ON \(guest_id, message_key\)/);
  } finally {
    pool.query = originalQuery;
  }
});

test('message history works without the optional group deliveries table', async () => {
  const originalQuery = pool.query;
  pool.query = (async (sql: string) => {
    if (sql.includes("role = 'couple'")) return { rows: [1] };
    if (sql.includes('to_regclass')) return { rows: [{ group_deliveries_ready: false }] };
    if (sql.includes('WITH candidates')) assert.doesNotMatch(sql, /FROM wedding_whatsapp_group_deliveries/);
    return { rows: [] };
  }) as unknown as typeof pool.query;
  try {
    await getMessageDeliveryHistory('couple-1', 42);
  } finally {
    pool.query = originalQuery;
  }
});