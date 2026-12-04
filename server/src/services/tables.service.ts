import { pool } from '../db/pool';
import { Guest, WeddingTable, WeddingTableWithGuests } from '../types';
import { createError } from '../middleware/errorHandler';

function validateTableNumber(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 2147483647) {
    throw createError('מספר השולחן חייב להיות מספר שלם וחיובי', 400);
  }
}

function handleTableNumberConflict(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
    && 'constraint' in error && error.constraint === 'uq_table_number') {
    throw createError('מספר שולחן זה כבר קיים. בחר מספר אחר.', 409);
  }
  throw error;
}

// ─── Get all tables (with assigned guests) ───────────────────

export async function getAllTablesAll(): Promise<WeddingTableWithGuests[]> {
  const { rows } = await pool.query(`SELECT * from tables`);
  return rows;
}
export async function getAllTables(weddingId: number): Promise<WeddingTableWithGuests[]> {
  const { rows } = await pool.query<WeddingTableWithGuests>(
    `
    SELECT
      t.id,
      t.table_number,
      t.label,
      t.capacity,
      t.pos_x,
      t.pos_y,
      t.shape,
      t.orientation,
      t.is_closed,
      t.created_at,

      COALESCE(
        json_agg(
          json_build_object(
            'id', g.id,
            'full_name', g.full_name,
            'side', g.side,
            'plus_count', COALESCE(g.plus_count, 0),
            'rsvp_status', COALESCE(g.rsvp_status, 'PENDING'),
            'number_of_guests', GREATEST(COALESCE(g.number_of_guests, 1), 1),
            'effective_party_size',
            CASE
              WHEN g.rsvp_status = 'COMING'
                THEN GREATEST(COALESCE(g.number_of_guests, 1), 1)

              WHEN g.rsvp_status = 'NOT_COMING'
                THEN 0

              ELSE 1 + COALESCE(g.plus_count, 0)
            END,

            'effective_plus_count',
            GREATEST(
              CASE
                WHEN g.rsvp_status = 'COMING'
                  THEN GREATEST(COALESCE(g.number_of_guests, 1), 1)

                WHEN g.rsvp_status = 'NOT_COMING'
                  THEN 0

                ELSE 1 + COALESCE(g.plus_count, 0)
              END - 1,
              0
            )
          )
          ORDER BY g.full_name
        )
        FILTER (WHERE g.id IS NOT NULL),
        '[]'
      ) AS guests

    FROM tables t

    LEFT JOIN guests g
      ON g.table_number = t.table_number
      AND g.role = 'guest'
      AND g.wedding_id = t.wedding_id

    WHERE t.wedding_id = $1

    GROUP BY t.id

    ORDER BY t.table_number
    `,
    [weddingId]
  );

  return rows;
}

export async function getCoupleTableMeals(coupleId: string, tableId: string) {
  const { rows } = await pool.query(
    `SELECT GREATEST(g.number_of_guests - g.vegetarian_count - g.vegan_count, 0)::int AS regular_count,
            g.vegetarian_count, g.vegan_count, g.dish_notes
     FROM tables t
     JOIN guests couple ON couple.wedding_id = t.wedding_id AND couple.id = $1 AND couple.role = 'couple'
     JOIN guests g ON g.wedding_id = t.wedding_id AND g.table_number = t.table_number AND g.role = 'guest'
     WHERE t.id = $2
     ORDER BY g.id`,
    [coupleId, tableId],
  );
  return rows;
}

export async function swapTables(coupleId: string, firstId: string, secondId: string): Promise<void> {
  if (!firstId || !secondId || firstId === secondId) {
    throw createError('יש לבחור שני שולחנות שונים', 400);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: tables } = await client.query<WeddingTable & { wedding_id: number }>(
      `SELECT t.* FROM tables t
       JOIN guests couple ON couple.wedding_id = t.wedding_id AND couple.id = $1 AND couple.role = 'couple'
       WHERE t.id = ANY($2::uuid[]) ORDER BY t.id FOR UPDATE OF t`,
      [coupleId, [firstId, secondId]],
    );
    if (tables.length !== 2) throw createError('שולחן לא נמצא', 404);
    const first = tables.find(table => table.id === firstId)!;
    const second = tables.find(table => table.id === secondId)!;
    const { rows: guests } = await client.query<{ table_number: number; party_size: number }>(
      `SELECT table_number, CASE
         WHEN rsvp_status = 'COMING' THEN GREATEST(COALESCE(number_of_guests, 1), 1)
         WHEN rsvp_status = 'NOT_COMING' THEN 0
         ELSE 1 + COALESCE(plus_count, 0)
       END AS party_size
       FROM guests WHERE wedding_id = $1 AND role = 'guest' AND table_number = ANY($2::int[])
       ORDER BY id FOR UPDATE`,
      [first.wedding_id, [first.table_number, second.table_number]],
    );
    const count = (tableNumber: number) => guests.reduce(
      (total, guest) => total + (guest.table_number === tableNumber ? guest.party_size : 0), 0,
    );
    if (count(first.table_number) > second.capacity || count(second.table_number) > first.capacity) {
      throw createError('לא ניתן להחליף שולחנות: מספר האורחים עולה על קיבולת שולחן היעד', 409);
    }
    await client.query(
      `UPDATE tables SET label = CASE WHEN id = $1 THEN $3 ELSE $4 END WHERE id = ANY($2::uuid[])`,
      [first.id, [first.id, second.id], second.label, first.label],
    );
    await client.query(
      `UPDATE guests SET table_number = CASE WHEN table_number = $2 THEN $3 ELSE $2 END
       WHERE wedding_id = $1 AND role = 'guest' AND table_number = ANY($4::int[])`,
      [first.wedding_id, first.table_number, second.table_number, [first.table_number, second.table_number]],
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
// ─── Create table ────────────────────────────────────────────

export async function createTable(
  tableNumber: number,
  label: string | null,
  capacity: number,
  posX: number,
  posY: number,
  shape: 'round' | 'square' | 'rect' | 'joined' = 'round',
  orientation: 'h' | 'v' | null = null,
  weddingId: number,
): Promise<WeddingTableWithGuests> {
  validateTableNumber(tableNumber);
  try {
    const { rows } = await pool.query<WeddingTable>(`
      INSERT INTO tables (table_number, label, capacity, pos_x, pos_y, shape, orientation, wedding_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [tableNumber, label, capacity, posX, posY, shape, orientation, weddingId]);
    return { ...rows[0], guests: [] };
  } catch (error) {
    return handleTableNumberConflict(error);
  }
}

// ─── Update table metadata ───────────────────────────────────

export async function updateTable(
  id: string,
  data: {
    label?: string | null;
    capacity?: number;
    table_number?: number;
    pos_x?: number;
    pos_y?: number;
    shape?: 'round' | 'square' | 'rect' | 'joined';
    orientation?: 'h' | 'v' | null;
    is_closed?: boolean;
  },
): Promise<WeddingTable> {
  const allowed = ['label', 'capacity', 'table_number', 'pos_x', 'pos_y', 'shape', 'orientation', 'is_closed'] as const;
  const sets: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (data.table_number !== undefined) validateTableNumber(data.table_number);

  for (const key of allowed) {
    if (key in data && data[key] !== undefined) {
      sets.push(`${key} = $${idx++}`);
      values.push(data[key]);
    }
  }

  if (sets.length === 0) throw new Error('אין שדות לעדכון');
  values.push(id);

  if (data.table_number === undefined) {
    const { rows } = await pool.query<WeddingTable>(
      `UPDATE tables SET ${sets.join(', ')} WHERE id = $${idx} RETURNING *`, values,
    );
    if (rows.length === 0) throw createError('שולחן לא נמצא', 404);
    return rows[0];
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: old } = await client.query<{ table_number: number; wedding_id: number }>(
      'SELECT table_number, wedding_id FROM tables WHERE id = $1 FOR UPDATE', [id],
    );
    if (old.length === 0) throw createError('שולחן לא נמצא', 404);
    const { rows } = await client.query<WeddingTable>(
      `UPDATE tables SET ${sets.join(', ')} WHERE id = $${idx} RETURNING *`, values,
    );
    if (old[0].table_number !== data.table_number) {
      await client.query(
        'UPDATE guests SET table_number = $1 WHERE table_number = $2 AND wedding_id = $3 AND role = $4',
        [data.table_number, old[0].table_number, old[0].wedding_id, 'guest'],
      );
    }
    await client.query('COMMIT');
    return rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    return handleTableNumberConflict(error);
  } finally {
    client.release();
  }
}

// ─── Delete table ─────────────────────────────────────────────

export async function deleteTable(id: string): Promise<void> {
  const { rows } = await pool.query<{ table_number: number }>(
    'SELECT table_number FROM tables WHERE id = $1', [id],
  );
  if (rows.length > 0) {
    await pool.query(
      'UPDATE guests SET table_number = NULL WHERE table_number = $1 AND role = $2',
      [rows[0].table_number, 'guest'],
    );
  }
  await pool.query('DELETE FROM tables WHERE id = $1', [id]);
}

// ─── Assign / unassign guests ────────────────────────────────

export async function assignGuest(guestId: string, tableNumber: number): Promise<void> {
  // Verify guest exists
  const { rows } = await pool.query<{ id: string }>(
    "SELECT id FROM guests WHERE id = $1 AND role = 'guest'", [guestId],
  );
  if (rows.length === 0) throw createError('אורח לא נמצא', 404);
  await pool.query('UPDATE guests SET table_number = $1 WHERE id = $2', [tableNumber, guestId]);
}

export async function unassignGuest(guestId: string): Promise<void> {
  await pool.query('UPDATE guests SET table_number = NULL WHERE id = $1', [guestId]);
}

// ─── Unassigned guests list ────────────────────────────────────

export async function getUnassignedGuests(
  wedding_id: number
): Promise<Array<Pick<Guest, 'id' | 'full_name' | 'side'> & {
  guest_group_id: string | null;
  group_name: string | null;
  plus_count: number;
  rsvp_status: Guest['rsvp_status'];
  number_of_guests: number;
  effective_plus_count: number;
  effective_party_size: number;
}>> {
  const { rows } = await pool.query<
    Pick<Guest, 'id' | 'full_name' | 'side'> & {
      guest_group_id: string | null;
      group_name: string | null;
      plus_count: number;
      rsvp_status: Guest['rsvp_status'];
      number_of_guests: number;
      effective_plus_count: number;
      effective_party_size: number;
    }
  >(
    `
    SELECT
      id,
      full_name,
      side,
      guest_group_id,
      (SELECT name FROM guest_groups WHERE guest_groups.id = guests.guest_group_id) AS group_name,
      COALESCE(plus_count, 0) AS plus_count,
      COALESCE(rsvp_status, 'PENDING') AS rsvp_status,
      GREATEST(COALESCE(number_of_guests, 1), 1) AS number_of_guests,

      CASE
        WHEN rsvp_status = 'COMING' THEN GREATEST(COALESCE(number_of_guests, 1), 1)
        WHEN rsvp_status = 'NOT_COMING' THEN 0
        ELSE 1 + COALESCE(plus_count, 0)
      END AS effective_party_size,

      GREATEST(
        CASE
          WHEN rsvp_status = 'COMING' THEN GREATEST(COALESCE(number_of_guests, 1), 1)
          WHEN rsvp_status = 'NOT_COMING' THEN 0
          ELSE 1 + COALESCE(plus_count, 0)
        END - 1,
        0
      ) AS effective_plus_count

    FROM guests
    WHERE wedding_id = $1
      AND table_number IS NULL
      AND role = 'guest'

    ORDER BY full_name
    `,
    [wedding_id]);
  return rows;
}
