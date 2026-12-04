import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../db/pool';
import { createTable, swapTables, updateTable } from './tables.service';

test('swapping exchanges labels and guests in one transaction without changing table properties', async () => {
  const originalConnect = pool.connect;
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  pool.connect = (async () => ({
    query: async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      if (sql.includes('SELECT t.*')) return { rows: [
        { id: 'a', table_number: 1, wedding_id: 7, capacity: 12, label: 'A' },
        { id: 'b', table_number: 2, wedding_id: 7, capacity: 20, label: 'B' },
      ] };
      if (sql.includes('SELECT table_number')) return { rows: [{ table_number: 1, party_size: 10 }, { table_number: 2, party_size: 12 }] };
      return { rows: [] };
    },
    release: () => {},
  })) as unknown as typeof pool.connect;
  try {
    await swapTables('couple', 'a', 'b');
    assert.deepEqual(calls.map(call => call.sql.trim().split(' ')[0]), ['BEGIN', 'SELECT', 'SELECT', 'UPDATE', 'UPDATE', 'COMMIT']);
    assert.match(calls[3].sql, /SET label =/);
    assert.deepEqual(calls[3].values, ['a', ['a', 'b'], 'B', 'A']);
    assert.deepEqual(calls[4].values, [7, 1, 2, [1, 2]]);
  } finally { pool.connect = originalConnect; }
});

test('swapping rolls back when either destination is too small', async () => {
  const originalConnect = pool.connect;
  const calls: string[] = [];
  pool.connect = (async () => ({
    query: async (sql: string) => {
      calls.push(sql);
      if (sql.includes('SELECT t.*')) return { rows: [
        { id: 'a', table_number: 1, wedding_id: 7, capacity: 12 },
        { id: 'b', table_number: 2, wedding_id: 7, capacity: 20 },
      ] };
      if (sql.includes('SELECT table_number')) return { rows: [{ table_number: 2, party_size: 15 }] };
      return { rows: [] };
    },
    release: () => {},
  })) as unknown as typeof pool.connect;
  try {
    await assert.rejects(swapTables('couple', 'a', 'b'), { statusCode: 409 });
    assert.equal(calls.at(-1), 'ROLLBACK');
    assert.equal(calls.some(sql => sql.startsWith('UPDATE')), false);
  } finally { pool.connect = originalConnect; }
});

test('renumbering moves only guests from the table wedding in one transaction', async () => {
  const originalConnect = pool.connect;
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  let released = false;
  pool.connect = (async () => ({
    query: async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      if (sql.startsWith('SELECT')) return { rows: [{ table_number: 4, wedding_id: 7 }] };
      if (sql.startsWith('UPDATE tables')) return { rows: [{ id: 'table-1', table_number: 12 }] };
      return { rows: [] };
    },
    release: () => { released = true; },
  })) as unknown as typeof pool.connect;
  try {
    const updated = await updateTable('table-1', { table_number: 12 });
    assert.equal(updated.table_number, 12);
    assert.deepEqual(calls.map(call => call.sql.split(' ')[0]), ['BEGIN', 'SELECT', 'UPDATE', 'UPDATE', 'COMMIT']);
    assert.match(calls[3].sql, /wedding_id = \$3/);
    assert.deepEqual(calls[3].values, [12, 4, 7, 'guest']);
    assert.equal(released, true);
  } finally {
    pool.connect = originalConnect;
  }
});

test('duplicate number rolls back without moving guests', async () => {
  const originalConnect = pool.connect;
  const calls: string[] = [];
  pool.connect = (async () => ({
    query: async (sql: string) => {
      calls.push(sql);
      if (sql.startsWith('SELECT')) return { rows: [{ table_number: 4, wedding_id: 7 }] };
      if (sql.startsWith('UPDATE tables')) throw { code: '23505', constraint: 'uq_table_number' };
      return { rows: [] };
    },
    release: () => {},
  })) as unknown as typeof pool.connect;
  try {
    await assert.rejects(updateTable('table-1', { table_number: 12 }), { statusCode: 409 });
    assert.equal(calls.at(-1), 'ROLLBACK');
    assert.equal(calls.some(sql => sql.startsWith('UPDATE guests')), false);
  } finally {
    pool.connect = originalConnect;
  }
});

test('table creation reports duplicate numbers and rejects invalid numbers', async () => {
  const originalQuery = pool.query;
  pool.query = (async () => { throw { code: '23505', constraint: 'uq_table_number' }; }) as typeof pool.query;
  try {
    await assert.rejects(createTable(12, null, 10, 50, 50, 'round', null, 7), { statusCode: 409 });
    for (const number of [0, -1, 1.5, 2147483648]) {
      await assert.rejects(createTable(number, null, 10, 50, 50, 'round', null, 7), { statusCode: 400 });
      await assert.rejects(updateTable('table-1', { table_number: number }), { statusCode: 400 });
    }
  } finally {
    pool.query = originalQuery;
  }
});

test('swapping rejects an oversized party in the other direction', async () => {
  const originalConnect = pool.connect;
  const calls: string[] = [];
  pool.connect = (async () => ({
    query: async (sql: string) => {
      calls.push(sql);
      if (sql.includes('SELECT t.*')) return { rows: [
        { id: 'a', table_number: 1, wedding_id: 7, capacity: 20 },
        { id: 'b', table_number: 2, wedding_id: 7, capacity: 12 },
      ] };
      if (sql.includes('SELECT table_number')) return { rows: [{ table_number: 1, party_size: 15 }] };
      return { rows: [] };
    },
    release: () => {},
  })) as unknown as typeof pool.connect;
  try {
    await assert.rejects(swapTables('couple', 'a', 'b'), { statusCode: 409 });
    assert.equal(calls.at(-1), 'ROLLBACK');
    assert.equal(calls.some(sql => sql.startsWith('UPDATE')), false);
  } finally { pool.connect = originalConnect; }
});

test('swapping rejects identical or unauthorized tables', async () => {
  const originalConnect = pool.connect;
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  pool.connect = (async () => ({
    query: async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      return { rows: sql.includes('SELECT t.*') ? [{ id: 'a' }] : [] };
    },
    release: () => {},
  })) as unknown as typeof pool.connect;
  try {
    await assert.rejects(swapTables('couple', 'a', 'a'), { statusCode: 400 });
    await assert.rejects(swapTables('couple', 'a', 'b'), { statusCode: 404 });
    assert.match(calls[1].sql, /couple\.wedding_id = t\.wedding_id/);
    assert.deepEqual(calls[1].values, ['couple', ['a', 'b']]);
    assert.equal(calls.at(-1)?.sql, 'ROLLBACK');
  } finally { pool.connect = originalConnect; }
});