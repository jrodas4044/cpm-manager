# Kanban tab — design spec

**Date:** 2026-05-04
**Status:** Approved

## Goal

Add a fifth tab "Kanban" with a 3-column drag-and-drop board mapped to `task.status`.

## Decisions

- **Columns:** Pendiente / En progreso / Completada — direct mapping to `status`.
- **Card content (standard):** name, assignee initials, planned duration, critical / overdue badges, progress bar, plan vs real dates, SPI when applicable. Click opens `TaskForm`.
- **Drop side-effects:** every cross-column drop opens a small confirm modal that previews the patch and lets the user adjust the date before saving.
  - To **En progreso:** suggests `actual_start = today`, sets `status = 'in_progress'`.
  - To **Completada:** suggests `actual_finish = today`, sets `status = 'completed'`, `progress = 100`, fills `actual_start` if missing.
  - To **Pendiente:** warns that `actual_start`/`actual_finish`/`progress` will be cleared. Confirmation required.
- **Drag library:** none — uses native HTML5 drag-and-drop.

## Architecture

### New files

- `app/components/CpmKanban.vue` — board container with 3 columns, drag-drop wiring, drop-confirm modal.
- `app/components/CpmKanbanCard.vue` — single card (draggable).

### Page integration

- `app/pages/projects/[id].vue` adds `'kanban'` to the `view` union and a fifth tab. Reuses existing `handleInlineUpdate` and `openEditForm`.

## Data flow

1. User drags card from column X to column Y.
2. `dragend`/`drop` triggers a draft patch derivation.
3. Confirm modal opens with editable date(s) and the diff summary.
4. On confirm → emits `update(id, patch)` to the page, which calls `updateTask`.

## Drop patch rules

```ts
function buildDropPatch(task: Task, target: 'pending' | 'in_progress' | 'completed', today: string): Patch {
  if (target === 'in_progress') {
    return {
      status: 'in_progress',
      actual_start: task.actual_start ?? today,
      actual_finish: undefined, // clear if previously completed
    }
  }
  if (target === 'completed') {
    return {
      status: 'completed',
      actual_start: task.actual_start ?? today,
      actual_finish: task.actual_finish ?? today,
      progress: 100,
    }
  }
  // pending
  return {
    status: 'pending',
    actual_start: undefined,
    actual_finish: undefined,
    progress: 0,
  }
}
```

## Card visuals

- **Critical badge:** when `task.isCritical`.
- **Overdue badge:** when `trackingStatus === 'minor_delay' || 'critical_delay'`.
- **Progress bar:** at the bottom of the card (gray track, color per `trackingStatus`).
- **Dates:** compact line "Plan: 04 may → 09 may" / "Real: 05 may → en curso" if applicable.
- **SPI:** chip on the right of dates, hidden when `not_started` or `done`.

## Edge cases

- Dropping on the same column → no-op.
- Project without `start_date` → board still works; planned dates simply not shown on cards.
- Empty columns show a dashed placeholder.

## Out of scope

- Reordering within a column (no priority field exists).
- WIP limits.
- Bulk actions.
