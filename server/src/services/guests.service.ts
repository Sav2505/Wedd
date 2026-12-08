import { pool } from '../db/pool';
import { createError } from '../middleware/errorHandler';
import { GuestGroup, ManagedGuest, RsvpStatus } from '../types';
import { sendRsvpNotification } from './rsvpNotification.service';

export interface GuestRsvpDetails {
  id: string;
  rsvp_status: RsvpStatus;
  number_of_guests: number;
  rsvp_updated_at: string | null;
  vegetarian_count: number;
  vegan_count: number;
  regular_count: number;
  requested_dish_type: string | null;
  dish_notes: string | null;
}

export interface GuestBlessing {
  id: string;
  full_name: string;
  blessing: string | null;
  blessing_updated_at: string | null;
}

export interface IplanGuest {
  full_name: string;
  number_of_guests: number;
  side: string | null;
  group_name: string | null;
  phone: string;
}

export async function listCoupleIplanGuests(coupleId: string): Promise<IplanGuest[]> {
  const { rows } = await pool.query<IplanGuest>(
        `SELECT g.full_name, GREATEST(COALESCE(g.number_of_guests, 1), 1) AS number_of_guests,
          g.side, gg.name AS group_name, g.phone
     FROM guests g
     JOIN guests couple ON couple.wedding_id = g.wedding_id
     LEFT JOIN guest_groups gg ON gg.id = g.guest_group_id AND gg.wedding_id = g.wedding_id
     WHERE couple.id = $1 AND couple.role = 'couple' AND g.role = 'guest'
       AND g.rsvp_status = 'COMING'
     ORDER BY gg.name NULLS LAST, g.full_name, g.id`,
    [coupleId],
  );
  return rows;
}

export async function getGuestBlessingById(guestId: string): Promise<GuestBlessing> {
  const { rows } = await pool.query<GuestBlessing>(
    `SELECT id, full_name, blessing, blessing_updated_at FROM guests WHERE id = $1 AND role = 'guest'`,
    [guestId],
  );
  if (!rows.length) throw createError('אורח לא נמצא', 404);
  return rows[0];
}

export async function saveGuestBlessing(guestId: string, blessing: string): Promise<GuestBlessing> {
  const { rows } = await pool.query<GuestBlessing>(
    `UPDATE guests SET blessing = $2, blessing_updated_at = NOW()
     WHERE id = $1 AND role = 'guest'
     RETURNING id, full_name, blessing, blessing_updated_at`,
    [guestId, blessing],
  );
  if (!rows.length) throw createError('אורח לא נמצא', 404);
  return rows[0];
}

export async function listCoupleBlessings(coupleId: string): Promise<GuestBlessing[]> {
  const { rows } = await pool.query<GuestBlessing>(
    `SELECT g.id, g.full_name, g.blessing, g.blessing_updated_at
     FROM guests g JOIN guests couple ON couple.wedding_id = g.wedding_id
     WHERE couple.id = $1 AND couple.role = 'couple' AND g.role = 'guest'
       AND NULLIF(BTRIM(g.blessing), '') IS NOT NULL
     ORDER BY g.blessing_updated_at DESC NULLS LAST, g.id`,
    [coupleId],
  );
  return rows;
}

function compactName(firstName: string, lastName: string): string {
  return `${firstName.trim()} ${lastName.trim()}`.replace(/\s+/g, ' ').trim();
}

/** Strip invisible Unicode directional/formatting characters (often pasted from WhatsApp/contacts) */
function sanitizePhone(phone: string): string {
  return phone.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim();
}

export async function listGuestGroups(
  weddingId: number,
): Promise<Array<GuestGroup & { guest_count: number }>> {

  const { rows } = await pool.query<Array<GuestGroup & { guest_count: number }>[number]>(
    `
    SELECT
      gg.id,
      gg.name,
      gg.created_at,
      COUNT(g.id)::int AS guest_count
    FROM guest_groups gg
    LEFT JOIN guests g
      ON g.guest_group_id = gg.id
      AND g.role = 'guest'
      AND g.wedding_id = $1
    WHERE gg.wedding_id = $1
    GROUP BY gg.id
    ORDER BY gg.created_at ASC
    `,
    [weddingId],
  );

  return rows;
}

export async function createGuestGroup(name: string, wedding_id: number): Promise<GuestGroup> {
  const cleanName = name.trim();
  if (!cleanName) throw createError('שם קבוצה הוא שדה חובה', 400);

  const { rows } = await pool.query<GuestGroup>(
    'INSERT INTO guest_groups (name, wedding_id) VALUES ($1, $2) RETURNING *',
    [cleanName, wedding_id],
  );

  return rows[0];
}

export async function updateGuestGroup(id: string, name: string): Promise<GuestGroup> {
  const cleanName = name.trim();
  if (!cleanName) throw createError('שם קבוצה הוא שדה חובה', 400);

  const { rows } = await pool.query<GuestGroup>(
    'UPDATE guest_groups SET name = $1 WHERE id = $2 RETURNING *',
    [cleanName, id],
  );

  if (rows.length === 0) throw createError('קבוצה לא נמצאה', 404);
  return rows[0];
}

export async function deleteGuestGroup(id: string): Promise<void> {
  await pool.query('UPDATE guests SET guest_group_id = NULL WHERE guest_group_id = $1', [id]);
  await pool.query('DELETE FROM guest_groups WHERE id = $1', [id]);
}

export async function listGuests(
  weddingId: number,
  query?: string,
): Promise<ManagedGuest[]> {
  const where = query?.trim()
    ? `
    WHERE g.wedding_id = $1
      AND g.role = 'guest'
      AND (
        g.full_name ILIKE $2
        OR g.phone ILIKE $2
        OR COALESCE(gg.name, '') ILIKE $2
      )
  `
    : `
    WHERE g.wedding_id = $1
      AND g.role = 'guest'
  `;

  const params = query?.trim()
    ? [weddingId, `%${query.trim()}%`]
    : [weddingId];

  const { rows } = await pool.query<ManagedGuest>(`
  SELECT
    g.id,
    COALESCE(NULLIF(g.first_name, ''), split_part(g.full_name, ' ', 1)) AS first_name,
    COALESCE(
      NULLIF(g.last_name, ''),
      NULLIF(trim(substr(g.full_name, length(split_part(g.full_name, ' ', 1)) + 1)), ''),
      ''
    ) AS last_name,
    g.full_name,
    g.phone,
    g.side,
    g.table_number,
    g.guest_group_id,
    gg.name AS group_name,
    g.plus_count,
    g.rsvp_status,
    g.number_of_guests,
    g.rsvp_updated_at,
    g.second_reminder_sent_at,
    g.vegetarian_count,
    g.vegan_count,
    GREATEST(g.number_of_guests - g.vegetarian_count - g.vegan_count, 0)::int AS regular_count,
    g.created_at,
    g.gift_amount,
    g.gift_kind,
    g.gift_notes,
    g.requested_dish_type,
    g.dish_notes
  FROM guests g
  LEFT JOIN guest_groups gg ON gg.id = g.guest_group_id
  ${where}
  ORDER BY gg.name NULLS LAST, g.full_name ASC
`, params);

  return rows;
}

export async function createGuest(payload: {
  wedding_id: number;
  first_name: string;
  last_name: string;
  phone: string;
  side?: 'חתן' | 'כלה' | 'שניהם' | null;
  guest_group_id?: string | null;
  plus_count?: number;
  gift_amount?: number | null;
  gift_kind?: string | null;
}): Promise<ManagedGuest> {
  const firstName = payload.first_name.trim();
  const lastName = payload.last_name.trim();
  const phone = sanitizePhone(payload.phone);
  const giftAmount = payload.gift_amount ?? null;

  if (!firstName || !lastName) throw createError('שם פרטי ושם משפחה הם שדות חובה', 400);
  if (!phone) throw createError('מספר טלפון הוא שדה חובה', 400);

  // בדיקת כפילות: אותו wedding_id + טלפון + שם פרטי + שם משפחה
  const { rows: existing } = await pool.query(
    `SELECT id FROM guests
     WHERE wedding_id = $1
       AND phone = $2
       AND lower(first_name) = lower($3)
       AND lower(last_name) = lower($4)
     LIMIT 1`,
    [payload.wedding_id, phone, firstName, lastName]
  );

  if (existing.length > 0) {
    throw createError('אורח עם אותו שם וטלפון כבר קיים ברשימת האורחים', 409);
  }

  const fullName = compactName(firstName, lastName);
  const plusCount = Math.max(0, Math.floor(payload.plus_count ?? 0));

  const { rows } = await pool.query<ManagedGuest>(`
    INSERT INTO guests (
      wedding_id, full_name, first_name, last_name, phone, side, role, guest_group_id, plus_count, gift_amount, gift_kind
    )
    VALUES ($1, $2, $3, $4, $5, $6, 'guest', $7, $8, $9, $10)
    RETURNING
      id,
      first_name,
      last_name,
      full_name,
      phone,
      side,
      table_number,
      guest_group_id,
      NULL::text AS group_name,
      plus_count,
      rsvp_status,
      number_of_guests,
      rsvp_updated_at,
      second_reminder_sent_at,
      vegetarian_count,
      vegan_count,
      GREATEST(number_of_guests - vegetarian_count - vegan_count, 0)::int AS regular_count,
      created_at,
        gift_amount,
        gift_kind,
        gift_notes
      `, [payload.wedding_id, fullName, firstName, lastName, phone, payload.side ?? null, payload.guest_group_id ?? null, plusCount, giftAmount ?? null, payload.gift_kind ?? null]);

  return rows[0];
}

export async function updateGuest(id: string, payload: {
  first_name?: string;
  last_name?: string;
  phone?: string;
  side?: 'חתן' | 'כלה' | 'שניהם' | null;
  guest_group_id?: string | null;
  plus_count?: number;
  gift_amount?: number | null;
  gift_kind?: string | null;
  gift_notes?: string | null;
}): Promise<ManagedGuest> {
  const current = await pool.query<{
    first_name: string | null;
    last_name: string | null;
    full_name: string;
    phone: string;
    side: 'חתן' | 'כלה' | 'שניהם' | null;
    guest_group_id: string | null;
    gift_amount: number | null;
    gift_kind: string | null;
  }>(
    "SELECT first_name, last_name, full_name, phone, side, guest_group_id, gift_amount, gift_kind FROM guests WHERE id = $1 AND role = 'guest'",
    [id],
  );

  if (current.rows.length === 0) throw createError('אורח לא נמצא', 404);

  const now = current.rows[0];
  const firstName = (payload.first_name ?? now.first_name ?? '').trim() || splitFirst(now.full_name);
  const lastName = (payload.last_name ?? now.last_name ?? '').trim() || splitLast(now.full_name);
  const phone = sanitizePhone(payload.phone ?? now.phone);
  const side = payload.side === undefined ? now.side : payload.side;
  const groupId = payload.guest_group_id === undefined ? now.guest_group_id : payload.guest_group_id;
  const plusCount = payload.plus_count !== undefined ? Math.max(0, Math.floor(payload.plus_count)) : undefined;

  if (!firstName || !lastName) throw createError('שם פרטי ושם משפחה הם שדות חובה', 400);
  if (!phone) throw createError('מספר טלפון הוא שדה חובה', 400);

  const fullName = compactName(firstName, lastName);
  const values: unknown[] = [];
  const assignments: string[] = [];
  const assign = (column: string, value: unknown) => {
    values.push(value);
    assignments.push(`${column} = $${values.length}`);
  };

  if (payload.first_name !== undefined) assign('first_name', firstName);
  if (payload.last_name !== undefined) assign('last_name', lastName);
  if (payload.first_name !== undefined || payload.last_name !== undefined) assign('full_name', fullName);
  if (payload.phone !== undefined) assign('phone', phone);
  if (payload.side !== undefined) assign('side', side ?? null);
  if (payload.guest_group_id !== undefined) assign('guest_group_id', groupId ?? null);
  if (plusCount !== undefined) assign('plus_count', plusCount);
  if (payload.gift_amount !== undefined) assign('gift_amount', payload.gift_amount);
  if (payload.gift_kind !== undefined) assign('gift_kind', payload.gift_kind);
  if (payload.gift_notes !== undefined) assign('gift_notes', payload.gift_notes);
  if (assignments.length === 0) assignments.push('gift_amount = gift_amount');
  values.push(id);

  const { rows } = await pool.query<ManagedGuest>(`
    UPDATE guests
    SET ${assignments.join(', ')}
    WHERE id = $${values.length} AND role = 'guest'
    RETURNING
      id,
      first_name,
      last_name,
      full_name,
      phone,
      side,
      table_number,
      guest_group_id,
      NULL::text AS group_name,
      plus_count,
      rsvp_status,
      number_of_guests,
      rsvp_updated_at,
      second_reminder_sent_at,
      vegetarian_count,
      vegan_count,
      GREATEST(number_of_guests - vegetarian_count - vegan_count, 0)::int AS regular_count,
      created_at,
      gift_amount,
      gift_kind,
      gift_notes
  `, values);

  if (rows.length === 0) throw createError('אורח לא נמצא', 404);
  return rows[0];
}

export async function deleteGuest(id: string): Promise<void> {
  const { rowCount } = await pool.query(
    "DELETE FROM guests WHERE id = $1 AND role = 'guest'",
    [id],
  );

  if (!rowCount) throw createError('אורח לא נמצא', 404);
}

export async function getGuestByGuestId(guestId: number): Promise<ManagedGuest> {
  const { rows } = await pool.query<ManagedGuest>(
    `
      SELECT *,
        GREATEST(number_of_guests - vegetarian_count - vegan_count, 0)::int AS regular_count
      FROM guests
      WHERE id = $1
        AND role = 'guest'
      LIMIT 1
    `,
    [guestId],
  );

  if (rows.length === 0) throw createError('אורח לא נמצא', 404);
  return rows[0];
}

export async function getGuestRsvpById(guestId: string): Promise<GuestRsvpDetails> {
  const { rows } = await pool.query<GuestRsvpDetails>(
    `
      SELECT
        id,
        rsvp_status,
        number_of_guests,
        rsvp_updated_at,
        vegetarian_count,
        vegan_count,
        GREATEST(number_of_guests - vegetarian_count - vegan_count, 0)::int AS regular_count,
        requested_dish_type,
        dish_notes
      FROM guests
      WHERE id = $1
        AND role = 'guest'
      LIMIT 1
    `,
    [guestId],
  );

  if (rows.length === 0) throw createError('אורח לא נמצא', 404);
  return rows[0];
}

export async function updateGuestRsvpById(
  guestId: string,
  payload: {
    rsvp_status: RsvpStatus;
    number_of_guests: number;
    vegetarian_count: number;
    vegan_count: number;
    dish_notes?: string | null;
  },
): Promise<GuestRsvpDetails> {
  const legacyDishType = payload.vegetarian_count === payload.number_of_guests && payload.vegan_count === 0
    ? 'vegetarian'
    : payload.vegan_count === payload.number_of_guests && payload.vegetarian_count === 0
      ? 'vegan'
      : payload.vegetarian_count === 0 && payload.vegan_count === 0 ? 'regular' : null;

  const { rows } = await pool.query<GuestRsvpDetails & {
    previous_status: RsvpStatus | null;
    previous_count: number | null;
    wedding_id: number;
    full_name: string;
  }>(
    `
      WITH previous AS (
        SELECT id, rsvp_status, number_of_guests, wedding_id, full_name
        FROM guests WHERE id = $3 AND role = 'guest' FOR UPDATE
      )
      UPDATE guests AS g
      SET
        rsvp_status = $1,
        number_of_guests = $2,
        vegetarian_count = $4,
        vegan_count = $5,
        requested_dish_type = $6,
        dish_notes = $7,
        rsvp_updated_at = NOW()
      FROM previous
      WHERE g.id = previous.id
      RETURNING g.id, g.rsvp_status, g.number_of_guests, g.rsvp_updated_at,
        g.vegetarian_count, g.vegan_count,
        GREATEST(g.number_of_guests - g.vegetarian_count - g.vegan_count, 0)::int AS regular_count,
        g.requested_dish_type, g.dish_notes,
        previous.rsvp_status AS previous_status, previous.number_of_guests AS previous_count,
        previous.wedding_id, previous.full_name
    `,
    [payload.rsvp_status, payload.number_of_guests, guestId, payload.vegetarian_count, payload.vegan_count,
      legacyDishType, payload.dish_notes ?? null],
  );

  if (rows.length === 0) throw createError('אורח לא נמצא', 404);
  const { previous_status, previous_count, wedding_id, full_name, ...updated } = rows[0];
  if (
    wedding_id != null && full_name != null
    && (updated.rsvp_status === 'COMING' || updated.rsvp_status === 'NOT_COMING')
    && (previous_status !== updated.rsvp_status
      || (updated.rsvp_status === 'COMING' && previous_count !== updated.number_of_guests))
  ) {
    const notification = {
      weddingId: wedding_id,
      guestName: full_name,
      status: updated.rsvp_status,
      guestCount: updated.number_of_guests,
      previousStatus: previous_status,
      previousGuestCount: previous_count,
    };
    setImmediate(() => {
      void sendRsvpNotification(notification).catch(error => {
        console.error('[RSVP notification] Failed to send notification:', error);
      });
    });
  }
  return updated;
}

function splitFirst(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? '';
}

function splitLast(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ') : '';
}
