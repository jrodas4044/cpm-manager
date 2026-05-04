-- Adds actual_duration and remaining_duration for PMI duration model.
-- See docs/superpowers/specs/2026-05-04-actual-and-remaining-duration-design.md
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS actual_duration    numeric NULL,
  ADD COLUMN IF NOT EXISTS remaining_duration numeric NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tasks_actual_duration_positive'
  ) THEN
    ALTER TABLE tasks
      ADD CONSTRAINT tasks_actual_duration_positive
      CHECK (actual_duration IS NULL OR actual_duration > 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tasks_remaining_duration_nonneg'
  ) THEN
    ALTER TABLE tasks
      ADD CONSTRAINT tasks_remaining_duration_nonneg
      CHECK (remaining_duration IS NULL OR remaining_duration >= 0);
  END IF;
END
$$;
