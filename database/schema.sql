-- ============================================================
-- Wedding Management System — Database Schema
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- TABLE: guests
-- ============================================================
CREATE TABLE IF NOT EXISTS guests (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name   TEXT        NOT NULL,
  phone       TEXT        NOT NULL,
  table_number INTEGER    DEFAULT NULL,        -- for seating (future)
  side        TEXT        CHECK (side IN ('חתן', 'כלה', 'שניהם')) DEFAULT NULL,
  role        TEXT        NOT NULL DEFAULT 'guest' CONSTRAINT chk_guests_role CHECK (role IN ('guest', 'couple')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  first_name  TEXT        DEFAULT NULL,
  last_name   TEXT        DEFAULT NULL,
  guest_group_id UUID     DEFAULT NULL REFERENCES guest_groups(id) ON DELETE SET NULL,
  plus_count  INTEGER     DEFAULT 0,
  rsvp_status rsvp_status DEFAULT 'pending',
  number_of_guests INTEGER     DEFAULT 1,
  rsvp_updated_at TIMESTAMPTZ DEFAULT NULL,
  gift_amount INTEGER     DEFAULT NULL,
  wedding_id  INTEGER     NOT NULL REFERENCES wedding_info(id) ON DELETE CASCADE,
  gift_kind   TEXT        DEFAULT NULL,
  gift_notes  TEXT        DEFAULT NULL,
  requested_dish_type TEXT DEFAULT NULL,
  dish_notes TEXT DEFAULT NULL,
  vegetarian_count INTEGER NOT NULL DEFAULT 0,
  vegan_count INTEGER NOT NULL DEFAULT 0,
  is_toured BOOLEAN DEFAULT FALSE,
  CONSTRAINT uq_guests_wedding_name_phone UNIQUE (wedding_id, full_name, phone)
);

-- Index for fast login lookups (full_name + last 4 digits)
CREATE INDEX IF NOT EXISTS idx_guests_fullname ON guests (full_name);
CREATE INDEX IF NOT EXISTS idx_guests_phone    ON guests (phone);

-- ============================================================
-- TABLE: photos
-- (stored as URLs/paths; file storage handled separately)
-- ============================================================
CREATE TABLE IF NOT EXISTS photos (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  uploader_id UUID        NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  url         TEXT        NOT NULL,
  caption     TEXT        DEFAULT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_photos_uploader ON photos (uploader_id);
CREATE INDEX IF NOT EXISTS idx_photos_date     ON photos (uploaded_at DESC);

-- ============================================================
-- TABLE: wedding_info
-- (single-row configuration for the wedding details)
-- ============================================================
CREATE TABLE IF NOT EXISTS wedding_info (
  id SERIAL PRIMARY KEY,
  bride_name TEXT NOT NULL,
  groom_name TEXT NOT NULL,
  wedding_date DATE NOT NULL,
  wedding_time TIME DEFAULT NULL,
  wedding_canpoy_time TIME DEFAULT '20:30:00',
  venue_name TEXT DEFAULT NULL,
  venue_address TEXT DEFAULT NULL,
  venue_lat DECIMAL(10,7) DEFAULT NULL,
  venue_lng DECIMAL(10,7) DEFAULT NULL,
  dress_code TEXT DEFAULT NULL,
  notes TEXT DEFAULT NULL,
  message TEXT DEFAULT NULL,
  hero_image_url TEXT DEFAULT NULL,
  is_tables_published BOOLEAN NOT NULL DEFAULT FALSE,
  whatsapp_owner_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  table_scale_factor DECIMAL(4,2) NOT NULL DEFAULT 1.00,
  floor_plan_elements JSONB NOT NULL DEFAULT '[]'::jsonb,
  email TEXT DEFAULT NULL,
  bride_bit_url TEXT DEFAULT NULL,
  groom_bit_url TEXT DEFAULT NULL,
  paybox_url TEXT DEFAULT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- TABLE: wedding_requests
-- (single-row configuration for the wedding requests and statuses)
-- ============================================================
CREATE TABLE IF NOT EXISTS wedding_requests (
  id              SERIAL      PRIMARY KEY,
  bride_name      TEXT        NOT NULL DEFAULT 'הכלה',
  groom_name      TEXT        NOT NULL DEFAULT 'החתן',
  wedding_date    DATE        NOT NULL,
  status          TEXT        NOT NULL DEFAULT 'new' CONSTRAINT chk_wedding_requests_status CHECK (status IN ('new', 'confirmed', 'cancelled')),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  email           TEXT        NOT NULL,
  phone_number    TEXT        NOT NULL,
  first_contact_sent_at TIMESTAMPTZ DEFAULT NULL,
  opened_at       TIMESTAMPTZ DEFAULT NULL,
  opened_by       UUID        DEFAULT NULL REFERENCES guests(id),
  open_notes      TEXT        DEFAULT NULL
);

-- ============================================================
-- TABLE: ride_posts
-- ============================================================
CREATE TABLE IF NOT EXISTS ride_posts (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id      INTEGER     NOT NULL REFERENCES wedding_info(id) ON DELETE CASCADE,
  creator_guest_id UUID       NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  kind            TEXT        NOT NULL CHECK (kind IN ('offer', 'request')),
  display_name    VARCHAR(80) NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 80),
  contact_phone   VARCHAR(16) CHECK (contact_phone IS NULL OR contact_phone ~ '^[+][1-9][0-9]{7,14}$'),
  origin_text     VARCHAR(120) NOT NULL CHECK (char_length(btrim(origin_text)) BETWEEN 2 AND 120),
  time_from       TIME        NOT NULL,
  time_to         TIME        DEFAULT NULL,
  seats_available SMALLINT    DEFAULT NULL,
  passenger_count SMALLINT    DEFAULT NULL,
  notes           VARCHAR(500) DEFAULT NULL,
  consented_at    TIMESTAMPTZ NOT NULL,
  status          TEXT        NOT NULL DEFAULT 'active'
                              CHECK (status IN ('active', 'full', 'closed', 'expired')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at      TIMESTAMPTZ NOT NULL,
  CHECK (time_to IS NULL OR time_to >= time_from),
  CHECK (
    (kind = 'offer' AND seats_available BETWEEN 1 AND 8 AND passenger_count IS NULL)
    OR (kind = 'request' AND passenger_count BETWEEN 1 AND 8 AND seats_available IS NULL)
  ),
  CHECK (status <> 'full' OR kind = 'offer'),
  CHECK (status = 'expired' OR contact_phone IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_ride_posts_wedding_status_expiry
  ON ride_posts (wedding_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_ride_posts_owner_wedding
  ON ride_posts (creator_guest_id, wedding_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ride_posts_active_owner_kind
  ON ride_posts (creator_guest_id, kind)
  WHERE status = 'active';

-- ============================================================
-- TABLE: admin-reviewed guest WhatsApp message campaigns
-- ============================================================
CREATE TABLE IF NOT EXISTS wedding_custom_message_requests (
  id BIGSERIAL PRIMARY KEY,
  wedding_id INTEGER NOT NULL REFERENCES wedding_info(id) ON DELETE CASCADE,
  requested_by UUID REFERENCES guests(id) ON DELETE SET NULL,
  audience TEXT NOT NULL CHECK (audience IN ('COMING', 'PENDING', 'ALL')),
  message_body VARCHAR(1024) NOT NULL CHECK (char_length(btrim(message_body)) BETWEEN 1 AND 1024),
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_approval'
    CHECK (status IN ('pending_approval', 'approved', 'rejected', 'sending', 'sent', 'sent_with_errors', 'expired')),
  admin_note TEXT DEFAULT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ DEFAULT NULL,
  decided_by UUID REFERENCES guests(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wcmsg_requests_pending
  ON wedding_custom_message_requests (submitted_at DESC)
  WHERE status = 'pending_approval';

CREATE INDEX IF NOT EXISTS idx_wcmsg_requests_due
  ON wedding_custom_message_requests (scheduled_at)
  WHERE status IN ('approved', 'pending_approval');

CREATE INDEX IF NOT EXISTS idx_wcmsg_requests_wedding
  ON wedding_custom_message_requests (wedding_id, created_at DESC);

CREATE TABLE IF NOT EXISTS wedding_custom_message_deliveries (
  id BIGSERIAL PRIMARY KEY,
  request_id BIGINT NOT NULL REFERENCES wedding_custom_message_requests(id) ON DELETE CASCADE,
  guest_id UUID REFERENCES guests(id) ON DELETE SET NULL,
  guest_first_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  whatsapp_message_id VARCHAR(120) DEFAULT NULL,
  error_message TEXT DEFAULT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TIMESTAMPTZ DEFAULT NULL,
  sent_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_wcmsg_delivery_request_guest UNIQUE (request_id, guest_id)
);

CREATE INDEX IF NOT EXISTS idx_wcmsg_deliveries_request_status
  ON wedding_custom_message_deliveries (request_id, status);