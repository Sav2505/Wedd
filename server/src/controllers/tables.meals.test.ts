import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Request, Response } from 'express';
import { pool } from '../db/pool';
import { getTableMeals } from './tables.controller';
import tablesRouter from '../routes/tables.routes';

test('table meals are limited to the selected table in the authenticated couple wedding', async () => {
  const originalQuery = pool.query;
  const meals = [{ regular_count: 2, vegetarian_count: 1, vegan_count: 0, dish_notes: 'No nuts' }];
  let sql = '';
  let values: unknown[] = [];
  pool.query = (async (query: string, params: unknown[]) => {
    sql = query;
    values = params;
    return { rows: meals };
  }) as typeof pool.query;

  let result: unknown;
  let error: unknown;
  const request = { coupleId: 'couple-1', params: { id: 'table-1' }, query: { weddingId: '999' } } as unknown as Request;
  const response = { json: (value: unknown) => { result = value; } } as Response;
  try {
    await getTableMeals(request, response, (value?: unknown) => { error = value; });
    assert.equal(error, undefined);
    assert.deepEqual(values, ['couple-1', 'table-1']);
    assert.match(sql, /couple\.wedding_id = t\.wedding_id/);
    assert.match(sql, /couple\.role = 'couple'/);
    assert.match(sql, /g\.wedding_id = t\.wedding_id AND g\.table_number = t\.table_number/);
    assert.match(sql, /WHERE t\.id = \$2/);
    assert.deepEqual(result, { success: true, data: meals });
  } finally {
    pool.query = originalQuery;
  }
});

test('table meals route requires couple authorization', () => {
  const route = tablesRouter.stack.find(layer => layer.route?.path === '/:id/meals')?.route;
  assert.ok(route);
  assert.equal(route.stack[0].name, 'requireCouple');
});