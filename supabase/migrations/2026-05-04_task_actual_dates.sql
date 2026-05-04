-- Adds actual start/finish dates for task progress tracking.
-- See docs/superpowers/specs/2026-05-04-task-progress-tracking-design.md
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS actual_start  date NULL,
  ADD COLUMN IF NOT EXISTS actual_finish date NULL;

-- Sanity check: actual_finish must be on or after actual_start when both exist.
ALTER TABLE tasks
  ADD CONSTRAINT IF NOT EXISTS tasks_actual_dates_order
  CHECK (actual_start IS NULL OR actual_finish IS NULL OR actual_finish >= actual_start);
