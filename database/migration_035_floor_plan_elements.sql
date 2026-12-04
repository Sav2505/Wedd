ALTER TABLE wedding_info
  ADD COLUMN IF NOT EXISTS floor_plan_elements JSONB NOT NULL DEFAULT '[]'::jsonb;