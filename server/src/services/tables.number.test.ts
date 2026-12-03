import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../db/pool';
import { createTable, updateTable } from './tables.service';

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