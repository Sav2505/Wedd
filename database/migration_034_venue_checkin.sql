ALTER TABLE wedding_info ADD COLUMN IF NOT EXISTS entrance_position TEXT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_wedding_entrance_position') THEN
    ALTER TABLE wedding_info ADD CONSTRAINT chk_wedding_entrance_position
      CHECK (entrance_position IS NULL OR entrance_position IN ('left', 'right', 'bottom'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS venue_links (
  wedding_id INTEGER PRIMARY KEY REFERENCES wedding_info(id) ON DELETE CASCADE,
  link_id TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS venue_checkins (
  guest_id UUID PRIMARY KEY REFERENCES guests(id) ON DELETE CASCADE,
  wedding_id INTEGER NOT NULL REFERENCES wedding_info(id) ON DELETE CASCADE,
  arrived_count INTEGER NOT NULL DEFAULT 0 CHECK (arrived_count BETWEEN 0 AND 100),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_venue_checkins_wedding ON venue_checkins(wedding_id);