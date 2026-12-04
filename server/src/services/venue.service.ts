import { pool } from '../db/pool';
import { createError } from '../middleware/errorHandler';
import { newVenueLinkId, signVenueLink, verifyVenueLink } from './venueToken';

export async function getOrCreateLink(coupleId: string, replace: boolean): Promise<string> {
  const linkId = newVenueLinkId();
  signVenueLink(linkId);
  const { rows } = await pool.query<{ link_id: string }>(
    `INSERT INTO venue_links (wedding_id, link_id)
     SELECT wedding_id, $2 FROM guests WHERE id = $1 AND role = 'couple'
     ON CONFLICT (wedding_id) DO UPDATE SET
       link_id = CASE WHEN $3 THEN EXCLUDED.link_id ELSE venue_links.link_id END,
       created_at = CASE WHEN $3 THEN NOW() ELSE venue_links.created_at END
     RETURNING link_id`, [coupleId, linkId, replace],
  );
  if (!rows.length) throw createError('האירוע לא נמצא', 404);
  return signVenueLink(rows[0].link_id);
}

export async function revokeLink(coupleId: string): Promise<void> {
  await pool.query(`DELETE FROM venue_links WHERE wedding_id IN
    (SELECT wedding_id FROM guests WHERE id = $1 AND role = 'couple')`, [coupleId]);
}

export async function authenticateLink(token: string): Promise<{ weddingId: number; linkId: string }> {
  const linkId = verifyVenueLink(token);
  if (!linkId) throw createError('הקישור אינו תקין או בוטל', 401);
  const { rows } = await pool.query<{ wedding_id: number }>(
    'SELECT wedding_id FROM venue_links WHERE link_id = $1', [linkId],
  );
  if (!rows.length) throw createError('הקישור אינו תקין או בוטל', 401);
  return { weddingId: rows[0].wedding_id, linkId };
}

export async function getVenueSnapshot(weddingId: number) {
  const [info, tables, guests] = await Promise.all([
    pool.query(`SELECT bride_name, groom_name, wedding_date, venue_name, stage_label,
      COALESCE(entrance_position, 'bottom') AS entrance_position, table_scale_factor, floor_plan_elements
      FROM wedding_info WHERE id = $1`, [weddingId]),
    pool.query(`SELECT id, table_number, label, capacity, pos_x, pos_y, shape, orientation, is_closed
      FROM tables WHERE wedding_id = $1 ORDER BY table_number`, [weddingId]),
    pool.query(`SELECT g.id, g.full_name, g.table_number, g.side, g.plus_count,
      COALESCE(g.rsvp_status::text, 'PENDING') AS rsvp_status,
      GREATEST(COALESCE(g.number_of_guests, 1), 1)::int AS number_of_guests,
      COALESCE(g.vegetarian_count, 0)::int AS vegetarian_count,
      COALESCE(g.vegan_count, 0)::int AS vegan_count, g.dish_notes,
      gg.name AS group_name, COALESCE(c.arrived_count, 0)::int AS arrived_count,
      COALESCE(c.version, 0)::int AS version
      FROM guests g LEFT JOIN guest_groups gg ON gg.id = g.guest_group_id AND gg.wedding_id = g.wedding_id
      LEFT JOIN venue_checkins c ON c.guest_id = g.id AND c.wedding_id = g.wedding_id
      WHERE g.wedding_id = $1 AND g.role = 'guest' ORDER BY g.full_name`, [weddingId]),
  ]);
  if (!info.rows.length) throw createError('האירוע לא נמצא', 404);
  return { info: info.rows[0], tables: tables.rows, guests: guests.rows };
}

export async function updateCheckin(weddingId: number, linkId: string, guestId: string, count: number, version: number) {
  if (!Number.isInteger(count) || count < 0 || count > 100 || !Number.isInteger(version) || version < 0) {
    throw createError('כמות ההגעה או גרסת העדכון אינן תקינות', 400);
  }
  const { rows } = await pool.query(
    `INSERT INTO venue_checkins (guest_id, wedding_id, arrived_count, version)
     SELECT g.id, g.wedding_id, $3, 1 FROM guests g
     JOIN venue_links l ON l.wedding_id = g.wedding_id AND l.link_id = $5
     WHERE g.id = $1 AND g.wedding_id = $2 AND g.role = 'guest' AND $4 = 0
     ON CONFLICT (guest_id) DO UPDATE SET arrived_count = $3,
       version = venue_checkins.version + 1, updated_at = NOW()
     WHERE venue_checkins.wedding_id = $2 AND venue_checkins.version = $4
     RETURNING arrived_count, version`, [guestId, weddingId, count, version, linkId],
  );
  if (rows.length) return rows[0];
  if (version > 0) {
    const updated = await pool.query(
      `UPDATE venue_checkins c SET arrived_count = $3, version = c.version + 1, updated_at = NOW()
       FROM guests g, venue_links l WHERE c.guest_id = $1 AND c.wedding_id = $2
       AND c.version = $4 AND g.id = c.guest_id AND g.wedding_id = c.wedding_id
       AND g.role = 'guest' AND l.wedding_id = c.wedding_id AND l.link_id = $5
       RETURNING c.arrived_count, c.version`, [guestId, weddingId, count, version, linkId],
    );
    if (updated.rows.length) return updated.rows[0];
  }
  throw createError('הנתונים השתנו או שהמוזמן אינו זמין. יש לרענן ולנסות שוב', 409);
}