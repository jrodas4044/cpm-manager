# Task Progress Tracking — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add per-task progress tracking that compares real `progress` against expected progress (computed from today's date and the plan/actual start), and surfaces delay severity using slack consumed (PMI float analysis) plus SPI (Earned Value).

**Architecture:** Two new optional date columns on `tasks` (`actual_start`, `actual_finish`); pure-function tracking computation added to `useCpm.ts` that augments each `CpmTask` with `expectedProgress`, `delayUnits`, `slackConsumed`, `spi`, `trackingStatus`; UI consumes those derived fields in `TaskForm`, `TaskList`, and `CpmGantt`.

**Tech Stack:** Nuxt 4, Vue 3 `<script setup>`, TypeScript, Supabase (Postgres), Vitest, Tailwind, Nuxt UI v4.

**Spec:** `docs/superpowers/specs/2026-05-04-task-progress-tracking-design.md`

---

## File Structure

**Create:**
- `supabase/migrations/2026-05-04_task_actual_dates.sql` — migration adding `actual_start`, `actual_finish` columns.
- `tests/composables/tracking.test.ts` — unit tests for tracking computation.

**Modify:**
- `app/types/index.ts` — add `actual_start`, `actual_finish` to `Task`; add `TrackingStatus` and tracking fields on `CpmTask`; export pure helper `computeTracking`.
- `app/composables/useCpm.ts` — call `computeTracking` for each task and embed result into `CpmTask`.
- `app/components/TaskForm.vue` — add `actual_start`/`actual_finish` inputs, automation on status change.
- `app/components/TaskList.vue` — render tracking badge + SPI + add "Atrasadas" filter.
- `app/components/CpmGantt.vue` — render "Hoy" vertical line, dual-layer progress bar, updated legend.

---

## Conventions for this plan

- All new types and functions live in `app/types/index.ts` unless they are computations that depend on the project graph (those go in `useCpm.ts`).
- The tracking computation is pure: it takes `(task, cpmCore, project, today)` and returns the derived fields. This makes it trivially testable without Supabase or a Vue mounting harness.
- Dates are stored as ISO `YYYY-MM-DD` strings in Supabase. In computations we convert via `offsetToDate` (already exists) and `parseISODate` helper (we will add).
- "Today" in production = `new Date()` truncated to start of day. In tests we inject it.
- `unit` of measure for `delayUnits` matches `project.time_unit` (`hours` | `days` | `weeks`).

---

## Task 1: SQL migration for `actual_start` / `actual_finish`

**Files:**
- Create: `supabase/migrations/2026-05-04_task_actual_dates.sql`

- [ ] **Step 1: Verify the migrations directory pattern**

Run: `ls supabase 2>/dev/null || ls -la /Users/jonhathan.rodas.gt/jr/CPM | grep -i supabase`
Expected: directory may not yet exist. If it does not, create it: `mkdir -p /Users/jonhathan.rodas.gt/jr/CPM/supabase/migrations`.

Note: this project uses Supabase as a remote DB. Migrations are tracked as SQL files only; they are not auto-applied. The user will run them manually in the Supabase SQL editor. The file's purpose is to document the change in version control.

- [ ] **Step 2: Write the migration**

Create `supabase/migrations/2026-05-04_task_actual_dates.sql`:

```sql
-- Adds actual start/finish dates for task progress tracking.
-- See docs/superpowers/specs/2026-05-04-task-progress-tracking-design.md
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS actual_start  date NULL,
  ADD COLUMN IF NOT EXISTS actual_finish date NULL;

-- Sanity check: actual_finish must be on or after actual_start when both exist.
ALTER TABLE tasks
  ADD CONSTRAINT IF NOT EXISTS tasks_actual_dates_order
  CHECK (actual_start IS NULL OR actual_finish IS NULL OR actual_finish >= actual_start);
```

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/2026-05-04_task_actual_dates.sql
git commit -m "feat(db): add actual_start/actual_finish columns to tasks"
```

---

## Task 2: Extend `Task` type with actual dates

**Files:**
- Modify: `app/types/index.ts:20-32`

- [ ] **Step 1: Add fields to Task interface**

In `app/types/index.ts`, replace the `Task` interface (currently ending at line 32) with:

```ts
export interface Task {
  id: string
  project_id: string
  name: string
  optimistic_duration: number
  most_likely_duration: number
  pessimistic_duration: number
  assignee?: string
  start_date?: string
  actual_start?: string
  actual_finish?: string
  status: 'pending' | 'in_progress' | 'completed'
  progress: number
  created_at: string
}
```

- [ ] **Step 2: Verify typescript compiles**

Run: `npx nuxt prepare && npx tsc --noEmit`
Expected: PASS (no new errors).

- [ ] **Step 3: Commit**

```bash
git add app/types/index.ts
git commit -m "feat(types): add actual_start/actual_finish to Task"
```

---

## Task 3: Add `TrackingStatus` and tracking fields to `CpmTask`

**Files:**
- Modify: `app/types/index.ts:44-56`

- [ ] **Step 1: Add the TrackingStatus type and extend CpmTask**

In `app/types/index.ts`, add a new exported type just before the `CpmTask` interface:

```ts
export type TrackingStatus =
  | 'not_started'
  | 'on_track'
  | 'ahead'
  | 'minor_delay'
  | 'critical_delay'
  | 'done'
```

Then replace the `CpmTask` interface (currently lines 44-56) with:

```ts
export interface CpmTask extends Task {
  duration: number
  es: number
  ef: number
  ls: number
  lf: number
  slack: number          // total slack (LS - ES)
  freeSlack: number      // free slack (min(ES of successors) - EF)
  variance: number       // PERT variance ((P - O) / 6)^2
  stdDev: number         // sqrt(variance)
  isCritical: boolean
  isNearCritical: boolean
  // Tracking (derived from progress + dates + today)
  expectedProgress: number   // 0..100
  progressDelta: number      // expectedProgress - progress (puntos %)
  delayUnits: number         // atraso en unidades del proyecto (puede ser negativo = adelanto)
  slackConsumed: number      // delayUnits / slack; Infinity si slack=0 y hay atraso
  spi: number                // progress / expectedProgress (1 = a tiempo)
  trackingStatus: TrackingStatus
}
```

- [ ] **Step 2: Verify typescript compiles (will fail until Task 4)**

Run: `npx tsc --noEmit`
Expected: errors in `useCpm.ts` because the new fields are missing on the returned objects. That is fine; Task 4 fixes them.

- [ ] **Step 3: Do NOT commit yet** — combine with Task 4 commit so the repo never has a half-applied state.

---

## Task 4: Pure tracking computation — write the tests first

**Files:**
- Create: `tests/composables/tracking.test.ts`

- [ ] **Step 1: Add a `parseISODate` helper to types**

In `app/types/index.ts`, add (right after `formatRealDate`):

```ts
/**
 * Parses a 'YYYY-MM-DD' string as a local-time date at midnight.
 * Returns null on invalid input.
 */
export function parseISODate(s: string | undefined | null): Date | null {
  if (!s) return null
  const d = new Date(s + 'T00:00:00')
  return isNaN(d.getTime()) ? null : d
}

/**
 * Difference in project-time-unit between two dates (today - reference).
 * Negative if today is before reference.
 */
export function unitsBetween(later: Date, earlier: Date, unit: TimeUnit): number {
  const ms = later.getTime() - earlier.getTime()
  if (unit === 'hours') return ms / (1000 * 60 * 60)
  if (unit === 'weeks') return ms / (1000 * 60 * 60 * 24 * 7)
  return ms / (1000 * 60 * 60 * 24)
}
```

- [ ] **Step 2: Add `computeTracking` signature (stub returning zeros)**

Still in `app/types/index.ts`, after `unitsBetween`, add:

```ts
export interface TrackingInput {
  progress: number
  status: Task['status']
  actual_start?: string
  actual_finish?: string
  es: number
  duration: number
  slack: number
  isCritical: boolean
  projectStart?: string
  unit: TimeUnit
  today: Date
}

export interface TrackingOutput {
  expectedProgress: number
  progressDelta: number
  delayUnits: number
  slackConsumed: number
  spi: number
  trackingStatus: TrackingStatus
}

export function computeTracking(input: TrackingInput): TrackingOutput {
  // Filled in by Task 5. Return inert defaults for now.
  return {
    expectedProgress: 0,
    progressDelta: 0,
    delayUnits: 0,
    slackConsumed: 0,
    spi: 1,
    trackingStatus: 'not_started',
  }
}
```

- [ ] **Step 3: Write the failing tests**

Create `tests/composables/tracking.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { computeTracking, type TrackingInput } from '~/types'

const base: Omit<TrackingInput, 'today'> = {
  progress: 0,
  status: 'pending',
  es: 0,
  duration: 10,
  slack: 5,
  isCritical: false,
  projectStart: '2026-05-01',
  unit: 'days',
}

const day = (s: string) => new Date(s + 'T00:00:00')

describe('computeTracking', () => {
  it('not_started: pending sin actual_start, antes de fecha planificada', () => {
    const out = computeTracking({ ...base, today: day('2026-04-30') })
    expect(out.expectedProgress).toBe(0)
    expect(out.trackingStatus).toBe('not_started')
    expect(out.delayUnits).toBe(0)
  })

  it('done: status completed → trackingStatus=done, expectedProgress=100', () => {
    const out = computeTracking({ ...base, status: 'completed', progress: 100, today: day('2026-05-15') })
    expect(out.expectedProgress).toBe(100)
    expect(out.trackingStatus).toBe('done')
  })

  it('done: progress=100 sin status=completed → done', () => {
    const out = computeTracking({ ...base, progress: 100, status: 'in_progress', today: day('2026-05-15') })
    expect(out.trackingStatus).toBe('done')
  })

  it('on_track: tarea va exactamente al ritmo esperado', () => {
    // start = 2026-05-01, dur=10d, hoy = 2026-05-06 → expected=50%
    const out = computeTracking({ ...base, status: 'in_progress', progress: 50, today: day('2026-05-06') })
    expect(out.expectedProgress).toBeCloseTo(50)
    expect(out.trackingStatus).toBe('on_track')
    expect(out.spi).toBeCloseTo(1)
  })

  it('ahead: progress mayor al esperado', () => {
    const out = computeTracking({ ...base, status: 'in_progress', progress: 80, today: day('2026-05-06') })
    expect(out.trackingStatus).toBe('ahead')
    expect(out.delayUnits).toBeLessThan(0)
    expect(out.spi).toBeGreaterThan(1)
  })

  it('minor_delay: atraso consume parte de la holgura (slack=5, atraso=2d)', () => {
    // expected=50%, progress=30% → delta=20% → delayUnits = 0.2*10 = 2 días
    // slackConsumed = 2/5 = 0.4 → minor_delay
    const out = computeTracking({ ...base, status: 'in_progress', progress: 30, today: day('2026-05-06') })
    expect(out.trackingStatus).toBe('minor_delay')
    expect(out.delayUnits).toBeCloseTo(2)
    expect(out.slackConsumed).toBeCloseTo(0.4)
  })

  it('critical_delay: atraso supera la holgura', () => {
    // expected=80%, progress=10% → delta=70% → delayUnits = 7d. slack=5 → consumed=1.4 > 1
    const out = computeTracking({ ...base, status: 'in_progress', progress: 10, today: day('2026-05-09') })
    expect(out.trackingStatus).toBe('critical_delay')
    expect(out.slackConsumed).toBeGreaterThan(1)
  })

  it('critical_delay: tarea crítica con cualquier atraso', () => {
    const out = computeTracking({ ...base, status: 'in_progress', progress: 30, slack: 0, isCritical: true, today: day('2026-05-06') })
    expect(out.trackingStatus).toBe('critical_delay')
    expect(out.slackConsumed).toBe(Infinity)
  })

  it('on_track: tarea crítica al ritmo esperado no se marca crítica', () => {
    const out = computeTracking({ ...base, status: 'in_progress', progress: 50, slack: 0, isCritical: true, today: day('2026-05-06') })
    expect(out.trackingStatus).toBe('on_track')
  })

  it('rama híbrida: actual_start sobreescribe la fecha planificada', () => {
    // Plan: ES=0 desde 2026-05-01 → expected=50% el 06-05.
    // Pero si actual_start=2026-05-04, hoy=2026-05-06 → llevan 2 días reales → expected=20%.
    const out = computeTracking({
      ...base, status: 'in_progress', progress: 20, actual_start: '2026-05-04', today: day('2026-05-06'),
    })
    expect(out.expectedProgress).toBeCloseTo(20)
    expect(out.trackingStatus).toBe('on_track')
  })

  it('proyecto sin start_date y sin actual_start → tracking inactivo', () => {
    const out = computeTracking({
      ...base, projectStart: undefined, status: 'in_progress', progress: 40, today: day('2026-05-06'),
    })
    expect(out.expectedProgress).toBe(0)
    expect(out.trackingStatus).toBe('not_started')
  })

  it('expectedProgress se topa en 100 cuando hoy supera el fin planificado', () => {
    // ES=0, dur=10, start=2026-05-01 → fin esperado 2026-05-11. Hoy 2026-05-20 → expected=100%.
    const out = computeTracking({ ...base, status: 'in_progress', progress: 60, today: day('2026-05-20') })
    expect(out.expectedProgress).toBe(100)
    expect(out.trackingStatus).toBe('critical_delay') // 40 puntos atraso, delayUnits=4, slack=5 → 0.8 → minor? Recheck.
  })
})
```

Note on the last test: `delayUnits = (100 - 60) / 100 * 10 = 4`, `slackConsumed = 4/5 = 0.8` → `minor_delay`. Correct that test before running:

Replace the last `expect(out.trackingStatus).toBe('critical_delay')` with `expect(out.trackingStatus).toBe('minor_delay')`.

- [ ] **Step 4: Run tests to verify they fail**

Run: `npm test -- tests/composables/tracking.test.ts`
Expected: All `computeTracking`-specific assertions FAIL because the stub returns zeros.

- [ ] **Step 5: Do NOT commit yet** — combine with Task 5 implementation commit.

---

## Task 5: Implement `computeTracking`

**Files:**
- Modify: `app/types/index.ts` (the `computeTracking` body added in Task 4)

- [ ] **Step 1: Replace the stub with the full implementation**

In `app/types/index.ts`, replace the body of `computeTracking` with:

```ts
export function computeTracking(input: TrackingInput): TrackingOutput {
  const {
    progress, status, actual_start, actual_finish,
    es, duration, slack, isCritical,
    projectStart, unit, today,
  } = input

  const isDone = status === 'completed' || progress >= 100 || !!actual_finish

  if (isDone) {
    return {
      expectedProgress: 100,
      progressDelta: 100 - progress,
      delayUnits: 0,
      slackConsumed: 0,
      spi: 1,
      trackingStatus: 'done',
    }
  }

  const referenceStart =
    parseISODate(actual_start) ??
    (projectStart ? offsetToDate(projectStart, es, unit) : null)

  if (!referenceStart) {
    return {
      expectedProgress: 0,
      progressDelta: -progress,
      delayUnits: 0,
      slackConsumed: 0,
      spi: 1,
      trackingStatus: 'not_started',
    }
  }

  const elapsed = unitsBetween(today, referenceStart, unit)
  const rawExpected = duration > 0 ? (elapsed / duration) * 100 : 0
  const expectedProgress = Math.max(0, Math.min(100, rawExpected))

  if (status === 'pending' && !actual_start && elapsed < 0) {
    return {
      expectedProgress: 0,
      progressDelta: -progress,
      delayUnits: 0,
      slackConsumed: 0,
      spi: 1,
      trackingStatus: 'not_started',
    }
  }

  const progressDelta = expectedProgress - progress
  const delayUnits = (progressDelta / 100) * duration
  const spi = expectedProgress > 0 ? progress / expectedProgress : 1

  const slackConsumed = slack > 0
    ? delayUnits / slack
    : (delayUnits > 0 ? Infinity : 0)

  let trackingStatus: TrackingStatus
  if (progressDelta < 0) {
    trackingStatus = 'ahead'
  } else if (progressDelta === 0) {
    trackingStatus = 'on_track'
  } else if (isCritical && delayUnits > 0) {
    trackingStatus = 'critical_delay'
  } else if (slackConsumed <= 1) {
    trackingStatus = 'minor_delay'
  } else {
    trackingStatus = 'critical_delay'
  }

  return { expectedProgress, progressDelta, delayUnits, slackConsumed, spi, trackingStatus }
}
```

- [ ] **Step 2: Run the tests**

Run: `npm test -- tests/composables/tracking.test.ts`
Expected: All tests PASS.

- [ ] **Step 3: Run the full test suite to ensure nothing else broke**

Run: `npm test`
Expected: PASS.

- [ ] **Step 4: Do NOT commit yet** — Task 6 wires `computeTracking` into `useCpm`. Commit after that, so the repo state stays consistent.

---

## Task 6: Wire tracking into `useCpm`

**Files:**
- Modify: `app/composables/useCpm.ts` (whole `useCpm` function — see below)
- Modify: `app/types/index.ts` (extend `useCpm` signature consumers — already done in Task 3)

- [ ] **Step 1: Update `useCpm` signature and call `computeTracking`**

In `app/composables/useCpm.ts`, replace the imports at top:

```ts
import {
  pertDuration,
  NEAR_CRITICAL_THRESHOLD,
  computeTracking,
  type Task,
  type TaskDependency,
  type CpmTask,
  type CpmResult,
  type TimeUnit,
} from '~/types'
```

Replace the `useCpm` function signature line:

```ts
export function useCpm(
  tasks: Task[],
  dependencies: TaskDependency[],
  options?: { projectStart?: string; unit?: TimeUnit; today?: Date }
): CpmResult {
```

Replace the `cpmTasks` mapping (currently lines 82-101) with:

```ts
  const projectStart = options?.projectStart
  const unit: TimeUnit = options?.unit ?? 'days'
  const today = options?.today ?? new Date()

  const cpmTasks: CpmTask[] = tasks.map(t => {
    const slack = ls.get(t.id)! - es.get(t.id)!
    const variance = variances.get(t.id)!
    const isCritical = Math.abs(slack) < 1e-9
    const isNearCritical = !isCritical && slack <= NEAR_CRITICAL_THRESHOLD
    const duration = durations.get(t.id)!
    const tracking = computeTracking({
      progress: t.progress,
      status: t.status,
      actual_start: t.actual_start,
      actual_finish: t.actual_finish,
      es: es.get(t.id)!,
      duration,
      slack,
      isCritical,
      projectStart,
      unit,
      today,
    })
    return {
      ...t,
      duration,
      es: es.get(t.id)!,
      ef: ef.get(t.id)!,
      ls: ls.get(t.id)!,
      lf: lf.get(t.id)!,
      slack,
      freeSlack: freeSlack.get(t.id)!,
      variance,
      stdDev: Math.sqrt(variance),
      isCritical,
      isNearCritical,
      ...tracking,
    }
  })
```

- [ ] **Step 2: Update the caller in the project page**

In `app/pages/projects/[id].vue` line 19, change:

```ts
const cpmResult = computed(() => useCpm(rawTasks.value, dependencies.value))
```

to:

```ts
const cpmResult = computed(() => useCpm(rawTasks.value, dependencies.value, {
  projectStart: project.value?.start_date,
  unit: project.value?.time_unit,
}))
```

(Confirm `project` ref name by reading the file first; if it differs, use the actual name.)

- [ ] **Step 3: Run typecheck and tests**

Run: `npx tsc --noEmit && npm test`
Expected: PASS. Existing `useCpm.test.ts` should still pass — it does not pass options, so `today` defaults to `new Date()` and tracking returns `not_started` for tasks with no `projectStart`, which does not affect the existing assertions (they only inspect CPM core fields).

- [ ] **Step 4: Commit (this commit covers Tasks 3-6)**

```bash
git add app/types/index.ts app/composables/useCpm.ts app/pages/projects/\[id\].vue tests/composables/tracking.test.ts
git commit -m "feat(cpm): compute per-task tracking (expected progress, SPI, slack consumed)"
```

---

## Task 7: TaskForm — actual_start / actual_finish fields and automation

**Files:**
- Modify: `app/components/TaskForm.vue:22-32` (form reactive object)
- Modify: `app/components/TaskForm.vue:36-61` (open watch)
- Modify: `app/components/TaskForm.vue:89-110` (submit)
- Modify: `app/components/TaskForm.vue:148-168` (template, status/progress section)

- [ ] **Step 1: Extend the reactive form**

Replace the `form` reactive declaration (lines 22-32) with:

```ts
const form = reactive({
  name: '',
  optimistic_duration: 1,
  most_likely_duration: 1,
  pessimistic_duration: 1,
  assignee: '',
  start_date: '',
  actual_start: '',
  actual_finish: '',
  status: 'pending' as Task['status'],
  progress: 0,
  deps: [] as string[],
})
```

- [ ] **Step 2: Hydrate the new fields when opening the modal**

In the `watch(() => props.open, ...)` block, replace the `if (props.editing) { ... } else { ... }` body with:

```ts
    if (props.editing) {
      form.name = props.editing.name
      form.optimistic_duration = props.editing.optimistic_duration
      form.most_likely_duration = props.editing.most_likely_duration
      form.pessimistic_duration = props.editing.pessimistic_duration
      form.assignee = props.editing.assignee ?? ''
      form.start_date = props.editing.start_date ?? ''
      form.actual_start = props.editing.actual_start ?? ''
      form.actual_finish = props.editing.actual_finish ?? ''
      form.status = props.editing.status
      form.progress = props.editing.progress ?? 0
      form.deps = props.currentDeps ?? []
    } else {
      form.name = ''
      form.optimistic_duration = 1
      form.most_likely_duration = 1
      form.pessimistic_duration = 1
      form.assignee = ''
      form.start_date = ''
      form.actual_start = ''
      form.actual_finish = ''
      form.status = 'pending'
      form.progress = 0
      form.deps = []
    }
```

- [ ] **Step 3: Add automation + validation in submit**

Above `function submit()` add a small helper:

```ts
function todayISO(): string {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}
```

Replace the body of `submit()` with:

```ts
function submit() {
  if (!form.name.trim() || !durationsValid.value) return

  if (props.editing && detectCycle(props.editing.id, form.deps, props.dependencies)) {
    cycleError.value = 'Esa selección crea un ciclo de dependencias.'
    return
  }

  if (form.actual_start && form.actual_finish && form.actual_finish < form.actual_start) {
    cycleError.value = 'La fecha real de fin no puede ser anterior a la de inicio.'
    return
  }

  let { actual_start, actual_finish, status, progress } = form

  // Automation: status → fechas reales
  if (status === 'in_progress' && !actual_start) {
    actual_start = todayISO()
  }
  if (status === 'completed') {
    if (!actual_finish) actual_finish = todayISO()
    progress = 100
  }
  // Consistency: si hay actual_finish, status pasa a completed
  if (actual_finish) {
    status = 'completed'
    progress = 100
  }

  const taskData = {
    name: form.name.trim(),
    optimistic_duration: form.optimistic_duration,
    most_likely_duration: form.most_likely_duration,
    pessimistic_duration: form.pessimistic_duration,
    assignee: form.assignee.trim() || undefined,
    start_date: form.start_date || undefined,
    actual_start: actual_start || undefined,
    actual_finish: actual_finish || undefined,
    status,
    progress,
  }
  emit('saved', { ...taskData, id: '', project_id: props.projectId, created_at: '' } as Task, form.deps)
}
```

- [ ] **Step 4: Add the date inputs to the template**

In the template, after the existing `UFormField label="Estado"` block (around line 152-154), add a two-column row:

```html
        <div class="grid grid-cols-2 gap-3">
          <UFormField label="Inicio real">
            <UInput v-model="form.actual_start" type="date" />
          </UFormField>
          <UFormField label="Fin real">
            <UInput v-model="form.actual_finish" type="date" />
          </UFormField>
        </div>
```

Place it directly after the Estado field and before the Progreso slider so the visual order is: Estado → fechas reales → Progreso.

- [ ] **Step 5: Manual smoke test**

Run: `npm run dev`
Open a project, edit a task, set status to "En progreso", save. Re-open the task — `actual_start` should be today.
Set status to "Completada", save — `actual_finish = hoy`, `progress = 100`.
Set `actual_finish` manually to a date earlier than `actual_start` and try to save — error message appears.

- [ ] **Step 6: Commit**

```bash
git add app/components/TaskForm.vue
git commit -m "feat(taskform): actual_start/actual_finish inputs with status automation"
```

---

## Task 8: TaskList — tracking badge, SPI, "Atrasadas" filter

**Files:**
- Modify: `app/components/TaskList.vue:26-53` (filter type, counts, tabs)
- Modify: `app/components/TaskList.vue:140-260` (template — task card)

- [ ] **Step 1: Add tracking config and extend the filter type**

Just below the existing `statusConfig` constant, add:

```ts
const trackingConfig: Record<import('~/types').TrackingStatus, { label: string; bg: string; text: string; ring: string }> = {
  not_started:    { label: 'Sin iniciar',     bg: 'bg-slate-100',   text: 'text-slate-600',   ring: 'ring-slate-200' },
  on_track:       { label: 'A tiempo',        bg: 'bg-emerald-50',  text: 'text-emerald-700', ring: 'ring-emerald-200' },
  ahead:          { label: 'Adelantado',      bg: 'bg-sky-50',      text: 'text-sky-700',     ring: 'ring-sky-200' },
  minor_delay:    { label: 'Atraso leve',     bg: 'bg-amber-50',    text: 'text-amber-700',   ring: 'ring-amber-200' },
  critical_delay: { label: 'Atraso crítico',  bg: 'bg-rose-50',     text: 'text-rose-700',    ring: 'ring-rose-200' },
  done:           { label: 'Completada',      bg: 'bg-emerald-50',  text: 'text-emerald-700', ring: 'ring-emerald-200' },
}

function trackingLabel(t: CpmTask): string {
  const cfg = trackingConfig[t.trackingStatus]
  if (t.trackingStatus === 'minor_delay' || t.trackingStatus === 'critical_delay') {
    return `${cfg.label} · ${fmt(Math.abs(t.delayUnits))}${u.value}`
  }
  return cfg.label
}

function spiColor(spi: number): string {
  if (spi >= 0.95) return 'text-emerald-700'
  if (spi >= 0.85) return 'text-amber-700'
  return 'text-rose-700'
}

function showSpi(t: CpmTask): boolean {
  return t.trackingStatus !== 'not_started' && t.trackingStatus !== 'done'
}
```

(Note: `fmt` is already defined in the script setup; `u` is the existing computed.)

- [ ] **Step 2: Extend the FilterKey type and filter logic**

Replace the `FilterKey` type and `filter` ref + counts + tabs (lines 26-53) with:

```ts
type FilterKey = 'all' | 'critical' | 'in_progress' | 'delayed'
const filter = ref<FilterKey>('all')
const search = ref('')
const expanded = ref<Set<string>>(new Set())

function toggleExpanded(id: string) {
  if (expanded.value.has(id)) expanded.value.delete(id)
  else expanded.value.add(id)
  expanded.value = new Set(expanded.value)
}
```

(Leave the `function toggleExpanded` block where it was if already defined — if so, just update the type and remove the duplicate.)

Then update `counts`:

```ts
const counts = computed(() => ({
  all: props.tasks.length,
  critical: props.tasks.filter(t => t.isCritical).length,
  in_progress: props.tasks.filter(t => t.status === 'in_progress').length,
  delayed: props.tasks.filter(t => t.trackingStatus === 'minor_delay' || t.trackingStatus === 'critical_delay').length,
}))

const filterTabs = computed(() => [
  { key: 'all' as FilterKey, label: 'Todas', count: counts.value.all },
  { key: 'critical' as FilterKey, label: 'Críticas', count: counts.value.critical },
  { key: 'in_progress' as FilterKey, label: 'En curso', count: counts.value.in_progress },
  { key: 'delayed' as FilterKey, label: 'Atrasadas', count: counts.value.delayed },
])
```

Update `visibleTasks` filter branch:

```ts
const visibleTasks = computed(() => {
  let list = props.tasks
  if (filter.value === 'critical') list = list.filter(t => t.isCritical)
  else if (filter.value === 'in_progress') list = list.filter(t => t.status === 'in_progress')
  else if (filter.value === 'delayed') list = list.filter(t => t.trackingStatus === 'minor_delay' || t.trackingStatus === 'critical_delay')
  const q = search.value.trim().toLowerCase()
  if (q) list = list.filter(t => t.name.toLowerCase().includes(q) || (t.assignee ?? '').toLowerCase().includes(q))
  return list
})
```

Adjust the active-tab styling for the new "delayed" key by replacing the filter-button class logic (the inline `:class` on the filter button currently special-cases `tab.key === 'critical'`):

```html
        <button
          v-for="tab in filterTabs"
          :key="tab.key"
          type="button"
          :class="[
            'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold transition flex-1 justify-center',
            filter === tab.key
              ? tab.key === 'critical'
                ? 'bg-rose-500 text-white'
                : tab.key === 'delayed'
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          ]"
          @click="filter = tab.key"
        >
```

- [ ] **Step 3: Render tracking badge and SPI in the expanded card**

Inside the expanded panel (the block under `v-if="expanded.has(task.id)"`), replace the existing status row (lines ~195-208) with:

```html
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span :class="['inline-flex items-center gap-1 text-[10px] font-semibold', statusConfig[task.status].text]">
                <span :class="['w-1.5 h-1.5 rounded-full', statusConfig[task.status].dot]" />
                {{ statusConfig[task.status].label }}
              </span>
              <span :class="['inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded ring-1', trackingConfig[task.trackingStatus].bg, trackingConfig[task.trackingStatus].text, trackingConfig[task.trackingStatus].ring]">
                {{ trackingLabel(task) }}
              </span>
              <span v-if="showSpi(task)" :class="['font-mono text-[10px] font-bold tabular-nums', spiColor(task.spi)]" title="Schedule Performance Index (Earned Value)">
                SPI {{ task.spi.toFixed(2) }}
              </span>
            </div>
            <div class="flex items-center gap-0.5">
              <button type="button" class="p-1 rounded text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition" title="Editar" @click.stop="$emit('edit', task)">
                <UIcon name="i-heroicons-pencil-square" class="w-3.5 h-3.5" />
              </button>
              <button type="button" class="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Eliminar" @click.stop="$emit('delete', task.id)">
                <UIcon name="i-heroicons-trash" class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
```

- [ ] **Step 4: Manual smoke test**

Run: `npm run dev`. Verify:
- Each task shows a colored "tracking" badge in its expanded panel.
- Tasks in progress also show `SPI x.xx`.
- The "Atrasadas" filter appears with a count and only shows delayed tasks when active.

- [ ] **Step 5: Commit**

```bash
git add app/components/TaskList.vue
git commit -m "feat(tasklist): tracking badge, SPI metric, 'Atrasadas' filter"
```

---

## Task 9: CpmGantt — "Hoy" line and dual progress bar

**Files:**
- Modify: `app/components/CpmGantt.vue:1-37` (script)
- Modify: `app/components/CpmGantt.vue:84-141` (template — bar + legend)

- [ ] **Step 1: Compute the "today" offset in the script**

Replace the script section (lines 1-37) with:

```ts
<script setup lang="ts">
import { unitShort, offsetToDate, formatRealDate, parseISODate, unitsBetween, type CpmTask, type TimeUnit } from '~/types'

const props = defineProps<{
  tasks: CpmTask[]
  totalDuration: number
  timeUnit: TimeUnit
  startDate?: string
}>()

const u = computed(() => unitShort(props.timeUnit))

const PX_PER_DAY = 40
const ROW_HEIGHT = 36
const LABEL_WIDTH = 180

const sortedTasks = computed(() =>
  [...props.tasks].sort((a, b) => a.es - b.es || a.name.localeCompare(b.name))
)

const totalDays = computed(() => Math.max(1, Math.ceil(props.totalDuration)))
const timelineWidth = computed(() => totalDays.value * PX_PER_DAY)

const dayMarkers = computed(() => {
  const markers: number[] = []
  for (let i = 0; i <= totalDays.value; i++) markers.push(i)
  return markers
})

function barLeft(es: number): number {
  return es * PX_PER_DAY
}

function barWidth(duration: number): number {
  return Math.max(2, duration * PX_PER_DAY)
}

// "Today" offset in project units. Null if start_date missing or today outside [0, totalDuration].
const todayOffset = computed<number | null>(() => {
  const start = parseISODate(props.startDate)
  if (!start) return null
  const offset = unitsBetween(new Date(), start, props.timeUnit)
  if (offset < 0 || offset > props.totalDuration) return null
  return offset
})
</script>
```

- [ ] **Step 2: Render the "Hoy" vertical line**

Inside the timeline area, immediately AFTER the header row markers loop and BEFORE the `v-for="task in sortedTasks"` loop, the line needs to span the full table. We add it as an absolute element on the outer wrapper. Replace the outer `<div v-else class="relative" ...>` opening through to right before the legend with the markup below — the only change is adding the today line as an absolute layer:

In the existing wrapper `<div v-else class="relative" :style="...">`, add this BEFORE the header div:

```html
      <div
        v-if="todayOffset !== null"
        class="absolute top-0 bottom-12 z-20 border-l-2 border-dashed border-slate-500 pointer-events-none"
        :style="{ left: `${LABEL_WIDTH + todayOffset * PX_PER_DAY}px` }"
      >
        <div class="absolute -top-0.5 -translate-x-1/2 px-1 py-0.5 rounded bg-slate-700 text-white text-[9px] font-bold">
          Hoy
        </div>
      </div>
```

(`bottom-12` keeps the line above the legend; adjust if visual tests show it overlapping.)

- [ ] **Step 3: Replace the bar contents with the dual-layer progress**

Replace the inner bar block (currently lines ~102-120, the `<div class="absolute rounded ... text-white">` containing the dark progress overlay) with:

```html
          <div
            class="absolute rounded top-1/2 -translate-y-1/2 flex items-center px-2 text-[10px] font-medium text-white shadow-sm overflow-hidden"
            :class="task.isCritical ? 'bg-rose-500' : task.isNearCritical ? 'bg-amber-500' : 'bg-sky-500'"
            :style="{
              left: `${barLeft(task.es)}px`,
              width: `${barWidth(task.duration)}px`,
              height: '20px',
            }"
            :title="`${task.name}: ${task.duration.toFixed(2)}${u} · esperado ${task.expectedProgress.toFixed(0)}% · real ${task.progress}%`"
          >
            <div
              v-if="task.expectedProgress > 0"
              class="absolute inset-y-0 left-0 bg-white/30"
              :style="{ width: `${task.expectedProgress}%` }"
            />
            <div
              v-if="task.progress > 0"
              class="absolute inset-y-0 left-0 bg-emerald-500/80"
              :style="{ width: `${task.progress}%` }"
            />
            <span class="relative z-10 truncate">
              {{ task.duration.toFixed(1) }}{{ u }}<span v-if="task.progress > 0"> · {{ task.progress }}%</span>
            </span>
          </div>
```

- [ ] **Step 4: Update the legend**

Replace the legend block (currently lines ~124-141, `<div class="flex items-center gap-4 mt-3 ...">`) with:

```html
      <div class="flex items-center gap-4 mt-3 px-3 py-2 text-xs text-slate-600 border-t bg-slate-50 sticky bottom-0 flex-wrap">
        <div class="flex items-center gap-1">
          <span class="w-3 h-3 rounded bg-rose-500 inline-block" />
          <span>Crítica</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="w-3 h-3 rounded bg-amber-500 inline-block" />
          <span>Casi crítica</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="w-3 h-3 rounded bg-sky-500 inline-block" />
          <span>Con holgura</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="w-3 border border-dashed border-slate-400 inline-block" />
          <span>Margen (LF − ES)</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="w-3 h-3 rounded bg-white/30 inline-block ring-1 ring-slate-300" />
          <span>Avance esperado</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="w-3 h-3 rounded bg-emerald-500/80 inline-block" />
          <span>Avance real</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="w-3 border-l-2 border-dashed border-slate-500 inline-block h-3" />
          <span>Hoy</span>
        </div>
      </div>
```

- [ ] **Step 5: Manual smoke test**

Run: `npm run dev`. Open a project that has `start_date` set and is in progress. Verify:
- A vertical dashed "Hoy" line appears at the right offset.
- Each bar shows a translucent grey "expected" overlay and a green "real" overlay.
- When a task is behind, grey peeks past green; when ahead, green rebases past grey.
- Legend shows the new entries.

- [ ] **Step 6: Commit**

```bash
git add app/components/CpmGantt.vue
git commit -m "feat(gantt): 'Hoy' line and dual-layer progress bars (expected vs. real)"
```

---

## Task 10: End-to-end manual verification

- [ ] **Step 1: Run the full test suite**

Run: `npm test`
Expected: PASS, including the new `tracking.test.ts`.

- [ ] **Step 2: Apply the SQL migration in Supabase**

Open the Supabase SQL editor, paste the contents of `supabase/migrations/2026-05-04_task_actual_dates.sql`, run.

Expected: two new columns visible in the `tasks` table.

- [ ] **Step 3: Manual flow in the running app**

Run: `npm run dev`. Walk through:
1. Create a project with `start_date` = today minus 5 days, `time_unit` = days.
2. Create three tasks: A (in progress, progress=30, slack=2), B (in progress, progress=70), C (critical, progress=10).
3. In TaskList: confirm A shows `Atraso leve` or `Atraso crítico` depending on slack; B shows `A tiempo` or `Adelantado`; C shows `Atraso crítico`.
4. In Gantt: confirm the Hoy line is visible and dual progress bars render correctly.
5. Edit task A and set status to "Completada" — verify `actual_finish` is auto-filled with today and progress jumps to 100.
6. Activate the "Atrasadas" filter — confirm only delayed tasks show.

- [ ] **Step 4: Final commit if anything was tweaked during smoke testing**

```bash
git status
# If any edits were needed:
git add -A
git commit -m "fix: tracking ui adjustments after manual verification"
```

---

## Out of scope (YAGNI — not in this plan)

- Earned Value with costs (CPI / AC).
- Baseline / snapshots.
- Notifications.
- Locking tasks or cascading reassignment.
