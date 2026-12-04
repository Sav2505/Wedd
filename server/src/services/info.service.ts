import { pool } from '../db/pool';
import { createError } from '../middleware/errorHandler';
import { WeddingInfo } from '../types';

const MIN_TABLE_SCALE_FACTOR = 0.5;
const MAX_TABLE_SCALE_FACTOR = 1.3;

function clampTableScaleFactor(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(MIN_TABLE_SCALE_FACTOR, Math.min(MAX_TABLE_SCALE_FACTOR, parsed));
}

export async function getWeddingInfoByGuestId(
  guestId: string,
): Promise<WeddingInfo> {

  const { rows } = await pool.query<WeddingInfo>(
    `
    SELECT wi.*
    FROM guests g
    JOIN wedding_info wi
      ON wi.id = g.wedding_id
    WHERE g.id = $1
    LIMIT 1
    `,
    [guestId],
  );

  if (rows.length === 0) {
    throw createError('פרטי החתונה לא נמצאו', 404);
  }

  return rows[0];
}

export async function getWeddingInfoByWeddingId(
  weddingId: number,
): Promise<WeddingInfo> {

  const { rows } = await pool.query<WeddingInfo>(
    `
    SELECT * FROM wedding_info WHERE id = $1;
    `,
    [weddingId],
  );

  if (rows.length === 0) {
    throw createError('פרטי החתונה לא נמצאו', 404);
  }

  return rows[0];
}

export type WeddingInfoUpdate = Partial<
  Pick<
    WeddingInfo,
    | 'bride_name'
    | 'groom_name'
    | 'wedding_date'
    | 'wedding_time'
    | 'wedding_canpoy_time'
    | 'venue_name'
    | 'venue_address'
    | 'venue_lat'
    | 'venue_lng'
    | 'dress_code'
    | 'notes'
    | 'message'
    | 'stage_label'
    | 'entrance_position'
    | 'is_tables_published'
    | 'whatsapp_owner_confirmed'
    | 'table_scale_factor'
    | 'floor_plan_elements'
    | 'bride_bit_url'
    | 'groom_bit_url'
    | 'bride_paybox_url'
    | 'groom_paybox_url'
  >
>;

/**
 * IMPORTANT: weddingId is now a REQUIRED parameter, not hardcoded.
 * Previously this always wrote to `WHERE id = 1`, meaning every couple
 * in the system - regardless of which wedding they were editing - had
 * their changes silently written to wedding #1, overwriting each other.
 */
export async function updateWeddingInfo(
  data: WeddingInfoUpdate,
  weddingId: number,
  coupleId?: string,
): Promise<WeddingInfo> {
  if ('floor_plan_elements' in data && !coupleId) throw createError('אין הרשאה לעדכון מפת ההושבה', 403);
  const allowed = [
    'bride_name', 'groom_name', 'wedding_date', 'wedding_time', 'wedding_canpoy_time',
    'venue_name', 'venue_address', 'venue_lat', 'venue_lng',
    'dress_code', 'notes', 'message', 'stage_label', 'entrance_position', 'is_tables_published', 'whatsapp_owner_confirmed', 'table_scale_factor', 'floor_plan_elements',
    'bride_bit_url', 'groom_bit_url',
    'bride_paybox_url', 'groom_paybox_url',
  ] as const;

  const sets: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  for (const key of allowed) {
    if (key in data && data[key] !== undefined) {
      let value = data[key];

      if (
        (key === 'wedding_time' || key === 'wedding_canpoy_time') &&
        value === ''
      ) {
        value = null;
      }

      if (
        (key === 'bride_bit_url' || key === 'groom_bit_url' || key === 'bride_paybox_url' || key === 'groom_paybox_url') &&
        typeof value === 'string' &&
        value.trim() === ''
      ) {
        value = null;
      }

      if ((key === 'bride_paybox_url' || key === 'groom_paybox_url') && value != null) {
        if (typeof value !== 'string') throw createError('קישור PayBox אינו תקין', 400);
        const trimmed = value.trim();
        try {
          const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
          if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Invalid protocol');
          value = url.toString();
        } catch {
          throw createError('קישור PayBox אינו תקין', 400);
        }
      }

      if (key === 'table_scale_factor') {
        value = clampTableScaleFactor(value);
      }

      if (key === 'floor_plan_elements') {
        if (!Array.isArray(value) || value.length > 100 || value.some(element =>
          !element || typeof element !== 'object'
          || typeof element.id !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(element.id)
          || typeof element.name !== 'string' || !element.name.trim() || element.name.length > 40
          || (element.shape !== 'square' && element.shape !== 'rect')
          || typeof element.angle !== 'number' || !Number.isFinite(element.angle) || element.angle < 0 || element.angle >= 360
          || typeof element.pos_x !== 'number' || !Number.isFinite(element.pos_x) || element.pos_x < -15 || element.pos_x > 100
          || typeof element.pos_y !== 'number' || !Number.isFinite(element.pos_y) || element.pos_y < 0 || element.pos_y > 105
        ) || new Set(value.map(element => element.id)).size !== value.length) {
          throw createError('פרטי האלמנטים במפת ההושבה אינם תקינים', 400);
        }
        values.push(JSON.stringify(value.map(({ id, name, shape, angle, pos_x, pos_y }) => ({ id, name: name.trim(), shape, angle, pos_x, pos_y }))));
        sets.push(`${key} = $${idx++}::jsonb`);
        continue;
      }

      sets.push(`${key} = $${idx++}`);
      values.push(value);
    }
  }

  if (sets.length === 0) throw new Error('אין שדות לעדכון');

  sets.push(`updated_at = NOW()`);
  values.push(weddingId); // WHERE id = $N — now the REAL wedding id, not a constant

  const coupleScope = 'floor_plan_elements' in data
    ? ` AND EXISTS (SELECT 1 FROM guests couple WHERE couple.id = $${idx + 1} AND couple.role = 'couple' AND couple.wedding_id = wedding_info.id)`
    : '';
  if (coupleScope) values.push(coupleId);

  const { rows } = await pool.query<WeddingInfo>(
    `UPDATE wedding_info SET ${sets.join(', ')} WHERE id = $${idx}${coupleScope} RETURNING *`,
    values,
  );

  if (rows.length === 0) {
    throw createError('פרטי החתונה לא נמצאו', 404);
  }

  return rows[0];
}

/**
 * IMPORTANT: weddingId is now a REQUIRED parameter, not hardcoded to `id = 1`.
 */
export async function updateHeroImage(filename: string, weddingId: number): Promise<WeddingInfo> {
  const heroUrl = `/uploads/${filename}`;
  const { rows } = await pool.query<WeddingInfo>(
    `UPDATE wedding_info SET hero_image_url = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
    [heroUrl, weddingId],
  );

  if (rows.length === 0) {
    throw createError('פרטי החתונה לא נמצאו', 404);
  }

  return rows[0];
}

export async function updatePublishTables(toPublishTables: boolean, weddingId: number): Promise<WeddingInfo> {
  const { rows } = await pool.query<WeddingInfo>(
    `UPDATE wedding_info SET is_tables_published = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
    [toPublishTables, weddingId],
  );

  if (rows.length === 0) {
    throw createError('פרטי החתונה לא נמצאו', 404);
  }

  return rows[0];
}