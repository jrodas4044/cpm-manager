# Calendar tab — design spec

**Date:** 2026-05-04
**Status:** Approved

## Goal

Add a fourth tab "Calendario" to the project view that lets the user see project tasks for **today** and the **current week**, comparing planned vs. actual dates.

## Decisions

- **Plan vs real visualization:** show **both** ranges side-by-side per task as two stacked mini-bars (planned on top, actual on bottom).
- **Today view format:** hybrid — compact list, each row contains the two mini-bars on a per-row scale.
- **Week view format:** mini-Gantt of 7 days (Mon–Sun) with a vertical "today" line; same two-bar pattern per row.
- **Inclusion policy:** show all tasks whose planned **or** actual range intersects the visible window; overdue tasks always appear, prioritized at the top.
- **Editing:** full inline editing of `actual_start`, `actual_finish`, `actual_duration`, `remaining_duration` via a popover anchored on the actual bar. Quick-action buttons "Iniciar ahora" / "Completar" available in row when applicable.
- **Filters:** chips for `No iniciadas | En progreso | Completadas | Atrasadas`, all active by default, not persisted.

## Architecture

### New files

- `app/composables/useCalendar.ts` — derives `CalendarTask[]` from `cpmTasks + project`, plus helpers for window intersection and state classification.
- `app/components/CpmCalendar.vue` — top-level component, owns sub-toggle (Hoy/Semana), filters, week navigation.
- `app/components/CpmCalendarRow.vue` — renders the two mini-bars for a single task on a given window, with inline-edit popover and quick-action buttons.

### Page integration

- `app/pages/projects/[id].vue` adds `'calendar'` to the `view` union and a fourth tab entry. Renders `<CpmCalendar :tasks="cpmTasks" :project="project" @update-task="..." />`.

## Data model

```ts
type CalendarState = 'not_started' | 'in_progress' | 'completed' | 'overdue'

interface CalendarTask {
  task: CpmTask
  plannedStart: Date
  plannedEnd: Date
  actualStart?: Date
  actualEnd?: Date     // open-ended (= today) when in_progress without finish
  actualOpen: boolean  // true when in progress without finish — render with stripes
  state: CalendarState
  deviationUnits: number  // (actualStart - plannedStart) when started; (today - plannedEnd) when overdue
}
```

### Derivation rules

- `plannedStart`: `task.start_date` (parsed) if present, else `offsetToDate(project.start_date, task.es, project.time_unit)`.
- `plannedEnd`: `plannedStart + task.plannedDuration` projected via `offsetToDate` semantics.
- `actualStart`: parse `task.actual_start` if present.
- `actualEnd`:
  - if `actual_finish` → parse it, `actualOpen=false`.
  - else if `actual_start && remaining_duration != null` → `actual_start + (elapsed + remaining)`, but clamp to today, `actualOpen=true`.
  - else if `actual_start` only → today, `actualOpen=true`.
  - else undefined.
- `state`:
  - `completed` when `task.actual_finish` or `task.status === 'completed'`.
  - `in_progress` when `actual_start && !completed`.
  - `overdue` when not completed AND (`plannedEnd < today` OR (`plannedStart < today` && !`actual_start`)).
  - else `not_started`.

### Window intersection

- HOY: `[startOfToday, endOfToday]`. Task included if any of `[plannedStart..plannedEnd]` or `[actualStart..actualEnd]` intersects, OR `state === 'overdue'`.
- SEMANA: `[mondayOfVisibleWeek, sundayEnd]`. Same rule.

## UI

### Today view

Three vertical sections in order: **Atrasadas** (rojo), **En progreso** (azul), **Resto** (planeadas hoy + completadas hoy). Each row shows:
- Status dot + name + state chip + quick actions ("Iniciar ahora" / "Completar" / "Editar").
- Two mini-bars on a row-local scale: window = `[min(plannedStart, actualStart), max(plannedEnd, actualEnd ?? today, today)]` plus 5% padding each side. A vertical "today" line.
- Δ label in project units when there's deviation.

### Week view

- Header: `‹  Semana del {Mon} al {Sun}  ›` with "Hoy" button to jump to current week.
- 7-day grid (columns Mon–Sun). One row per task; two stacked sub-bars (plan top, real bottom) clipped to the 7-day window.
- Vertical "today" line if the visible week contains today.
- Tasks extending outside the window show `◄`/`►` chevrons at the clipped edge.
- No quick-action buttons in row (saves space). Click on the actual bar opens the same edit popover used by HOY.

### Edit popover

Fields rendered conditionally by state:
- `actual_start` (date input) — always available when not_started.
- `actual_finish` (date input) — when in_progress or completed.
- `actual_duration` (numeric, in `time_unit`) — when completed.
- `remaining_duration` (numeric) — when in_progress.

Save → calls `updateTask` from `useTasks` and emits `update-task` so the page can refresh `rawTasks` reactively.

## Edge cases

- **Project without `start_date`:** show empty-state in calendar tab with CTA to set the project start.
- **`time_unit === 'hours'`:** today view widens scale to include the hour granularity; week view still uses days.
- **`time_unit === 'weeks'`:** today view typically empty unless overdue; show hint to switch to week view.
- **Task with `actual_start` but no finish/remaining:** open-ended bar to "today" with diagonal stripes.

## Testing

Unit tests in `tests/composables/useCalendar.test.ts`:
- State derivation: 4 rules including the OR branch in `overdue`.
- `plannedStart` resolution priority (manual `start_date` > es-projected).
- `actualEnd` derivation across the four cases.
- Window intersection for HOY and SEMANA, including overdue-always-included.

No component-level Vue tests, matching repo convention.

## Out of scope

- Persisting filters or visible week.
- Drag-to-reschedule on the week Gantt.
- Notifications / reminders.
