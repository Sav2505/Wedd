ALTER TABLE guests
  ADD COLUMN IF NOT EXISTS second_reminder_sent_at TIMESTAMPTZ DEFAULT NULL;

ALTER TABLE wedding_message_log
  DROP CONSTRAINT IF EXISTS chk_wml_template_name,
  ADD CONSTRAINT chk_wml_template_name
    CHECK (template_name IN ('wedding_confirmation', 'wedding_reminder', 'second_reminder', 'wedding_day_before', 'wedding_post_thanks'))
    NOT VALID;