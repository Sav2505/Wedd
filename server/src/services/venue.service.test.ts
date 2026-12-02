import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../db/pool';
import { authenticateLink, getOrCreateLink, getVenueSnapshot, revokeLink, updateCheckin } from './venue.service';
import { newVenueLinkId, signVenueLink } from './venueToken';
import venueRouter from '../routes/venue.routes';

process.env.VENUE_LINK_SECRET = 'test-secret-with-at-least-32-bytes';

test('venue link routes are limited to the couple', () => {
  const routes = venueRouter.stack.filter(layer => layer.route?.path === '/link');
  assert.equal(routes.length, 2);
  for (const layer of routes) {
    const route = layer.route;
    assert.ok(route);
    assert.equal(route.stack[0].name, 'requireCouple');
  }
});

test('link authentication validates signature and active database record', async () => {
  const original = pool.query;
  const id = newVenueLinkId();
  let queries = 0;
  pool.query = (async (_sql: string, values: unknown[]) => {
    queries++;
    assert.deepEqual(values, [id]);
    return { rows: [{ wedding_id: 7 }] };
  }) as typeof pool.query;
  try {
    assert.deepEqual(await authenticateLink(signVenueLink(id)), { weddingId: 7, linkId: id });
    await assert.rejects(authenticateLink('bad-token'));
    assert.equal(queries, 1);
  } finally { pool.query = original; }
});

test('creation and revocation derive the wedding from the couple', async () => {
  const original = pool.query;
  const id = newVenueLinkId();
  const calls: { sql: string; values: unknown[] }[] = [];
  pool.query = (async (sql: string, values: unknown[]) => {
    calls.push({ sql, values });
    return { rows: [{ link_id: id }] };
  }) as typeof pool.query;
  try {
    assert.equal(await getOrCreateLink('couple-id', false), signVenueLink(id));
    await revokeLink('couple-id');
    assert.match(calls[0].sql, /FROM guests WHERE id = \$1 AND role = 'couple'/);
    assert.equal(calls[0].values[0], 'couple-id');
    assert.match(calls[1].sql, /SELECT wedding_id FROM guests WHERE id = \$1 AND role = 'couple'/);
  } finally { pool.query = original; }
});

test('snapshot restricts every query to the event and excludes unrelated private data', async () => {
  const original = pool.query;
  const calls: { sql: string; values: unknown[] }[] = [];
  pool.query = (async (sql: string, values: unknown[]) => {
    calls.push({ sql, values });
    return { rows: sql.includes('FROM wedding_info') ? [{ bride_name: 'A' }] : [] };
  }) as typeof pool.query;
  try {
    await getVenueSnapshot(7);
    assert.equal(calls.length, 3);
    for (const call of calls) assert.deepEqual(call.values, [7]);
    const guestQuery = calls.find(call => call.sql.includes('FROM guests g'))!.sql;
    assert.match(guestQuery, /g\.wedding_id = \$1 AND g\.role = 'guest'/);
    assert.match(guestQuery, /g\.dish_notes/);
    assert.doesNotMatch(guestQuery, /g\.(phone|blessing|gift_amount)/);
  } finally { pool.query = original; }
});

test('check-in validates counts and uses event, active link and version', async () => {
  const original = pool.query;
  const calls: { sql: string; values: unknown[] }[] = [];
  pool.query = (async (sql: string, values: unknown[]) => {
    calls.push({ sql, values });
    return { rows: sql.startsWith('INSERT') ? [] : [{ arrived_count: 2, version: 3 }] };
  }) as typeof pool.query;
  try {
    await assert.rejects(updateCheckin(7, 'link', 'guest', -1, 0));
    assert.equal(calls.length, 0);
    assert.deepEqual(await updateCheckin(7, 'link', 'guest', 2, 2), { arrived_count: 2, version: 3 });
    assert.deepEqual(calls[1].values, ['guest', 7, 2, 2, 'link']);
    assert.match(calls[1].sql, /c\.version = \$4/);
    assert.match(calls[1].sql, /l\.link_id = \$5/);
    assert.doesNotMatch(calls[1].sql, /rsvp_status/);
  } finally { pool.query = original; }
});

test('stale check-in versions return a conflict', async () => {
  const original = pool.query;
  pool.query = (async (_sql: string, _values: unknown[]) => ({ rows: [] })) as typeof pool.query;
  try {
    await assert.rejects(updateCheckin(7, 'link', 'guest', 1, 3), (error: Error & { statusCode?: number }) => error.statusCode === 409);
  } finally { pool.query = original; }
});