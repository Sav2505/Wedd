-- Store post-event venue attendance separately from the pre-event estimate.
ALTER TABLE wedding_tasks
  ADD COLUMN IF NOT EXISTS actual_guest_count INTEGER
    CONSTRAINT chk_tasks_actual_guest_count CHECK (actual_guest_count IS NULL OR actual_guest_count >= 0),
  ADD COLUMN IF NOT EXISTS actual_child_count INTEGER
    CONSTRAINT chk_tasks_actual_child_count CHECK (actual_child_count IS NULL OR actual_child_count >= 0),
  ADD COLUMN IF NOT EXISTS price_per_child NUMERIC(10,2)
    CONSTRAINT chk_tasks_price_per_child CHECK (price_per_child IS NULL OR price_per_child >= 0);