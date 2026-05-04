-- Adds actual start/finish dates for task progress tracking.
-- See docs/superpowers/specs/2026-05-04-task-progress-tracking-design.md
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS actual_start  date NULL,
  ADD COLUMN IF NOT EXISTS actual_finish date NULL;

-- Sanity check: actual_finish must be on or after actual_start when both exist.
-- Idempotent: only adds the constraint if it does not already exist.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'tasks_actual_dates_order'
  ) THEN
    ALTER TABLE tasks
      ADD CONSTRAINT tasks_actual_dates_order
      CHECK (actual_start IS NULL OR actual_finish IS NULL OR actual_finish >= actual_start);
  END IF;
END
$$;
