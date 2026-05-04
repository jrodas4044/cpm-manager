# Actual & Remaining Duration — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `actual_duration` and `remaining_duration` to tasks; run the CPM in two passes (plan vs. effective) so the Gantt and totals reflect both the original plan and the live schedule.

**Architecture:** Extract a pure `runCpmPass(tasks, deps, durationFor)` helper from `useCpm`, then call it twice — once with `pertDuration` (plan) and once with `effectiveDuration(t, today, unit)`. `CpmTask` carries both `planned*` and effective fields. UI overlays plan barra detrás de la real cuando difieren.

**Tech Stack:** Nuxt 4, Vue 3 `<script setup>`, TypeScript, Supabase (Postgres), Vitest, Tailwind.

**Spec:** `docs/superpowers/specs/2026-05-04-actual-and-remaining-duration-design.md`

---

## File Structure

**Create:**
- `supabase/migrations/2026-05-04_task_actual_and_remaining_duration.sql` — adds `actual_duration` y `remaining_duration` con CHECK.
- `tests/composables/effective-duration.test.ts` — tests para la función pura.

**Modify:**
- `app/types/index.ts` — añadir campos a `Task`, `CpmTask`, `CpmResult`; añadir `effectiveDuration(task, today, unit): number`.
- `app/composables/useCpm.ts` — refactor a `runCpmPass`, dos pases, llenar campos `planned*` y `durationDelta`.
- `app/components/TaskForm.vue` — campos `actual_duration` (con auto-fill desde fechas) y `remaining_duration` (visible solo en `in_progress`).
- `app/components/CpmGantt.vue` — barra del plan detrás cuando plan ≠ real.
- `app/components/TaskList.vue` — línea "Plan→Real" en panel expandido + tile Δ Proyecto en footer.
- `tests/composables/useCpm.test.ts` — extender con cases para AD/RD y dos pases.

---

## Task 1: SQL migration

**Files:**
- Create: `supabase/migrations/2026-05-04_task_actual_and_remaining_duration.sql`

- [ ] **Step 1: Write the migration**

Create the file with EXACTLY this content:

```sql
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
```

- [ ] **Step 2: Commit**

```bash
git add supabase/migrations/2026-05-04_task_actual_and_remaining_duration.sql
git commit -m "feat(db): add actual_duration and remaining_duration to tasks"
```

---

## Task 2: Extend `Task` type

**Files:**
- Modify: `app/types/index.ts` (the `Task` interface)

- [ ] **Step 1: Add fields to Task**

Replace the `Task` interface (currently around lines 20-34) with:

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
  actual_duration?: number
  remaining_duration?: number
  status: 'pending' | 'in_progress' | 'completed'
  progress: number
  created_at: string
}
```

- [ ] **Step 2: Verify typecheck**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx nuxt prepare && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add app/types/index.ts
git commit -m "feat(types): add actual_duration and remaining_duration to Task"
```

---

## Task 3: Pure `effectiveDuration` helper — TDD

**Files:**
- Modify: `app/types/index.ts` (add the function)
- Create: `tests/composables/effective-duration.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `/Users/jonhathan.rodas.gt/jr/CPM/tests/composables/effective-duration.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { effectiveDuration, type Task } from '~/types'

const baseTask = (overrides: Partial<Task> = {}): Task => ({
  id: 't',
  project_id: 'p',
  name: 't',
  optimistic_duration: 8,
  most_likely_duration: 10,
  pessimistic_duration: 12,
  status: 'pending',
  progress: 0,
  created_at: '',
  ...overrides,
})

const day = (s: string) => new Date(s + 'T00:00:00')

describe('effectiveDuration', () => {
  it('pending → PERT', () => {
    const t = baseTask()
    expect(effectiveDuration(t, day('2026-05-10'), 'days')).toBeCloseTo(10)
  })

  it('pending con AD/RD presentes → ignora y devuelve PERT', () => {
    const t = baseTask({ actual_duration: 5, remaining_duration: 7 })
    expect(effectiveDuration(t, day('2026-05-10'), 'days')).toBeCloseTo(10)
  })

  it('completed con actual_duration > 0 → AD', () => {
    const t = baseTask({ status: 'completed', actual_duration: 14 })
    expect(effectiveDuration(t, day('2026-05-10'), 'days')).toBe(14)
  })

  it('completed sin actual_duration → PERT', () => {
    const t = baseTask({ status: 'completed' })
    expect(effectiveDuration(t, day('2026-05-10'), 'days')).toBeCloseTo(10)
  })

  it('completed con actual_duration=0 → PERT (campo inválido)', () => {
    const t = baseTask({ status: 'completed', actual_duration: 0 })
    expect(effectiveDuration(t, day('2026-05-10'), 'days')).toBeCloseTo(10)
  })

  it('in_progress con actual_start + RD → elapsed + RD', () => {
    // arranco 2026-05-01, hoy 2026-05-06 → elapsed=5d, RD=4 → 9
    const t = baseTask({
      status: 'in_progress',
      actual_start: '2026-05-01',
      remaining_duration: 4,
    })
    expect(effectiveDuration(t, day('2026-05-06'), 'days')).toBeCloseTo(9)
  })

  it('in_progress con RD pero sin actual_start → PERT', () => {
    const t = baseTask({ status: 'in_progress', remaining_duration: 4 })
    expect(effectiveDuration(t, day('2026-05-06'), 'days')).toBeCloseTo(10)
  })

  it('in_progress con actual_start pero sin RD → PERT', () => {
    const t = baseTask({ status: 'in_progress', actual_start: '2026-05-01' })
    expect(effectiveDuration(t, day('2026-05-06'), 'days')).toBeCloseTo(10)
  })

  it('in_progress con today < actual_start → solo RD (elapsed se clampa a 0)', () => {
    const t = baseTask({
      status: 'in_progress',
      actual_start: '2026-05-10',
      remaining_duration: 6,
    })
    expect(effectiveDuration(t, day('2026-05-06'), 'days')).toBe(6)
  })

  it('respeta unidad: hours', () => {
    const t = baseTask({
      status: 'in_progress',
      actual_start: '2026-05-01',
      remaining_duration: 8,
      optimistic_duration: 16,
      most_likely_duration: 16,
      pessimistic_duration: 16,
    })
    // 5 días = 120h; +8 RD = 128
    expect(effectiveDuration(t, day('2026-05-06'), 'hours')).toBeCloseTo(128)
  })
})
```

- [ ] **Step 2: Add stub `effectiveDuration` to types**

In `app/types/index.ts`, after the `pertDuration` definition, add:

```ts
export function effectiveDuration(
  task: Pick<Task, 'status' | 'actual_start' | 'actual_duration' | 'remaining_duration' | 'optimistic_duration' | 'most_likely_duration' | 'pessimistic_duration'>,
  today: Date,
  unit: TimeUnit,
): number {
  // Real implementation in step 4. Stub returns PERT.
  return pertDuration(task)
}
```

- [ ] **Step 3: Run the tests; expect failures**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npm test -- tests/composables/effective-duration.test.ts`
Expected: ~6 of the 10 tests FAIL (the AD and RD branches).

- [ ] **Step 4: Implement `effectiveDuration`**

Replace the stub body with:

```ts
export function effectiveDuration(
  task: Pick<Task, 'status' | 'actual_start' | 'actual_duration' | 'remaining_duration' | 'optimistic_duration' | 'most_likely_duration' | 'pessimistic_duration'>,
  today: Date,
  unit: TimeUnit,
): number {
  if (task.status === 'completed'
      && task.actual_duration != null
      && task.actual_duration > 0) {
    return task.actual_duration
  }
  if (task.status === 'in_progress'
      && task.actual_start
      && task.remaining_duration != null
      && task.remaining_duration >= 0) {
    const start = parseISODate(task.actual_start)
    if (start) {
      const elapsed = Math.max(0, unitsBetween(today, start, unit))
      return elapsed + task.remaining_duration
    }
  }
  return pertDuration(task)
}
```

- [ ] **Step 5: Run tests, expect all green**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npm test -- tests/composables/effective-duration.test.ts`
Expected: 10 PASS.

Run full suite: `cd /Users/jonhathan.rodas.gt/jr/CPM && npm test`
Expected: PASS (existing tests untouched).

- [ ] **Step 6: Commit**

```bash
git add app/types/index.ts tests/composables/effective-duration.test.ts
git commit -m "feat(types): add effectiveDuration helper (PMI: AD for completed, elapsed+RD for in_progress)"
```

---

## Task 4: Extend `CpmTask` and `CpmResult` types

**Files:**
- Modify: `app/types/index.ts`

- [ ] **Step 1: Add planned* fields to CpmTask**

Replace the `CpmTask` interface (currently around lines 56-75) with:

```ts
export interface CpmTask extends Task {
  duration: number
  es: number
  ef: number
  ls: number
  lf: number
  slack: number
  freeSlack: number
  variance: number
  stdDev: number
  isCritical: boolean
  isNearCritical: boolean
  // Plan (PERT-only) shadow values, useful to compare plan vs. effective in UI.
  plannedDuration: number
  plannedEs: number
  plannedEf: number
  plannedLs: number
  plannedLf: number
  // Tracking (derived from progress + dates + today)
  expectedProgress: number
  progressDelta: number
  delayUnits: number
  slackConsumed: number
  spi: number
  trackingStatus: TrackingStatus
}
```

- [ ] **Step 2: Add planned totals to CpmResult**

Locate the `CpmResult` interface and replace it with:

```ts
export interface CpmResult {
  tasks: CpmTask[]
  criticalPath: string[]
  nearCriticalIds: string[]
  totalDuration: number
  projectVariance: number
  projectStdDev: number
  plannedTotalDuration: number
  durationDelta: number  // totalDuration - plannedTotalDuration
}
```

- [ ] **Step 3: Verify typecheck — will fail until Task 5**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit`
Expected: errors in `useCpm.ts` (missing fields). That's expected; Task 5 fixes it.

- [ ] **Step 4: Do NOT commit yet** — combine with Task 5.

---

## Task 5: Refactor `useCpm` to two passes

**Files:**
- Modify: `app/composables/useCpm.ts` (entire file)
- Modify: `tests/composables/useCpm.test.ts` (assertions on new fields)

- [ ] **Step 1: Rewrite `useCpm.ts`**

Replace the ENTIRE content of `app/composables/useCpm.ts` with:

```ts
import {
  pertDuration,
  effectiveDuration,
  NEAR_CRITICAL_THRESHOLD,
  computeTracking,
  type Task,
  type TaskDependency,
  type CpmTask,
  type CpmResult,
  type TimeUnit,
} from '~/types'

interface PassResult {
  es: Map<string, number>
  ef: Map<string, number>
  ls: Map<string, number>
  lf: Map<string, number>
  freeSlack: Map<string, number>
  totalDuration: number
  durations: Map<string, number>
}

function runCpmPass(
  tasks: Task[],
  predecessors: Map<string, string[]>,
  successors: Map<string, string[]>,
  sorted: string[],
  durationFor: (taskId: string) => number,
): PassResult {
  const durations = new Map<string, number>(tasks.map(t => [t.id, durationFor(t.id)]))
  const es = new Map<string, number>()
  const ef = new Map<string, number>()
  for (const id of sorted) {
    const preds = predecessors.get(id)!
    const start = preds.length === 0 ? 0 : Math.max(...preds.map(p => ef.get(p)!))
    es.set(id, start)
    ef.set(id, start + durations.get(id)!)
  }
  const totalDuration = Math.max(...tasks.map(t => ef.get(t.id)!))

  const ls = new Map<string, number>()
  const lf = new Map<string, number>()
  for (const id of [...sorted].reverse()) {
    const succs = successors.get(id)!
    const finish = succs.length === 0 ? totalDuration : Math.min(...succs.map(s => ls.get(s)!))
    lf.set(id, finish)
    ls.set(id, finish - durations.get(id)!)
  }

  const freeSlack = new Map<string, number>()
  for (const t of tasks) {
    const succs = successors.get(t.id)!
    if (succs.length === 0) {
      freeSlack.set(t.id, totalDuration - ef.get(t.id)!)
    } else {
      const minSuccES = Math.min(...succs.map(s => es.get(s)!))
      freeSlack.set(t.id, Math.max(0, minSuccES - ef.get(t.id)!))
    }
  }

  return { es, ef, ls, lf, freeSlack, totalDuration, durations }
}

export function useCpm(
  tasks: Task[],
  dependencies: TaskDependency[],
  options?: { projectStart?: string; unit?: TimeUnit; today?: Date },
): CpmResult {
  if (tasks.length === 0) {
    return {
      tasks: [],
      criticalPath: [],
      nearCriticalIds: [],
      totalDuration: 0,
      projectVariance: 0,
      projectStdDev: 0,
      plannedTotalDuration: 0,
      durationDelta: 0,
    }
  }

  const projectStart = options?.projectStart
  const unit: TimeUnit = options?.unit ?? 'days'
  const today = options?.today ?? new Date()

  const taskMap = new Map(tasks.map(t => [t.id, t]))
  const variances = new Map(tasks.map(t => [t.id, ((t.pessimistic_duration - t.optimistic_duration) / 6) ** 2]))
  const predecessors = new Map<string, string[]>(tasks.map(t => [t.id, []]))
  const successors = new Map<string, string[]>(tasks.map(t => [t.id, []]))

  for (const d of dependencies) {
    predecessors.get(d.task_id)?.push(d.depends_on_id)
    successors.get(d.depends_on_id)?.push(d.task_id)
  }

  // Kahn's topological sort (shared by both passes)
  const inDegree = new Map(tasks.map(t => [t.id, predecessors.get(t.id)!.length]))
  const queue = tasks.filter(t => inDegree.get(t.id) === 0).map(t => t.id)
  const sorted: string[] = []
  while (queue.length > 0) {
    const id = queue.shift()!
    sorted.push(id)
    for (const s of successors.get(id)!) {
      const deg = inDegree.get(s)! - 1
      inDegree.set(s, deg)
      if (deg === 0) queue.push(s)
    }
  }

  const planPass = runCpmPass(tasks, predecessors, successors, sorted, id =>
    pertDuration(taskMap.get(id)!),
  )
  const effPass = runCpmPass(tasks, predecessors, successors, sorted, id =>
    effectiveDuration(taskMap.get(id)!, today, unit),
  )

  const cpmTasks: CpmTask[] = tasks.map(t => {
    const slack = effPass.ls.get(t.id)! - effPass.es.get(t.id)!
    const variance = variances.get(t.id)!
    const isCritical = Math.abs(slack) < 1e-9
    const isNearCritical = !isCritical && slack <= NEAR_CRITICAL_THRESHOLD
    const duration = effPass.durations.get(t.id)!
    const plannedDuration = planPass.durations.get(t.id)!
    const tracking = computeTracking({
      progress: t.progress,
      status: t.status,
      actual_start: t.actual_start,
      actual_finish: t.actual_finish,
      es: effPass.es.get(t.id)!,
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
      es: effPass.es.get(t.id)!,
      ef: effPass.ef.get(t.id)!,
      ls: effPass.ls.get(t.id)!,
      lf: effPass.lf.get(t.id)!,
      slack,
      freeSlack: effPass.freeSlack.get(t.id)!,
      variance,
      stdDev: Math.sqrt(variance),
      isCritical,
      isNearCritical,
      plannedDuration,
      plannedEs: planPass.es.get(t.id)!,
      plannedEf: planPass.ef.get(t.id)!,
      plannedLs: planPass.ls.get(t.id)!,
      plannedLf: planPass.lf.get(t.id)!,
      ...tracking,
    }
  })

  const criticalPath = cpmTasks
    .filter(t => t.isCritical)
    .sort((a, b) => a.es - b.es)
    .map(t => t.id)

  const nearCriticalIds = cpmTasks.filter(t => t.isNearCritical).map(t => t.id)

  const projectVariance = cpmTasks
    .filter(t => t.isCritical)
    .reduce((sum, t) => sum + t.variance, 0)
  const projectStdDev = Math.sqrt(projectVariance)

  return {
    tasks: cpmTasks,
    criticalPath,
    nearCriticalIds,
    totalDuration: effPass.totalDuration,
    projectVariance,
    projectStdDev,
    plannedTotalDuration: planPass.totalDuration,
    durationDelta: effPass.totalDuration - planPass.totalDuration,
  }
}

/**
 * Returns true if adding `candidatePredecessors` as predecessors of `taskId` would create a cycle.
 */
export function detectCycle(
  taskId: string,
  candidatePredecessors: string[],
  existingDependencies: TaskDependency[],
): boolean {
  if (candidatePredecessors.includes(taskId)) return true

  const successors = new Map<string, string[]>()
  for (const d of existingDependencies) {
    if (d.task_id === taskId) continue
    if (!successors.has(d.depends_on_id)) successors.set(d.depends_on_id, [])
    successors.get(d.depends_on_id)!.push(d.task_id)
  }
  if (!successors.has(taskId)) successors.set(taskId, [])

  for (const pred of candidatePredecessors) {
    const visited = new Set<string>()
    const stack = [taskId]
    while (stack.length > 0) {
      const node = stack.pop()!
      if (node === pred) return true
      if (visited.has(node)) continue
      visited.add(node)
      stack.push(...(successors.get(node) ?? []))
    }
  }
  return false
}
```

- [ ] **Step 2: Add tests for the two-pass behavior**

Append to `tests/composables/useCpm.test.ts` (inside the existing `describe('useCpm', ...)` block):

```ts
  it('plannedTotalDuration coincide con totalDuration cuando no hay AD/RD', () => {
    const tasks = [task('a', 5), task('b', 3)]
    const deps = [dep('b', 'a')]
    const result = useCpm(tasks, deps)
    expect(result.totalDuration).toBe(8)
    expect(result.plannedTotalDuration).toBe(8)
    expect(result.durationDelta).toBe(0)
  })

  it('actual_duration en tarea completed mueve totalDuration sin tocar plannedTotalDuration', () => {
    const a: Task = { ...task('a', 5), status: 'completed', actual_duration: 9 }
    const b = task('b', 3)
    const result = useCpm([a, b], [dep('b', 'a')])
    expect(result.plannedTotalDuration).toBe(8)
    expect(result.totalDuration).toBe(12)
    expect(result.durationDelta).toBe(4)
    const cpmA = result.tasks.find(t => t.id === 'a')!
    expect(cpmA.duration).toBe(9)
    expect(cpmA.plannedDuration).toBe(5)
    expect(cpmA.es).toBe(0)
    expect(cpmA.ef).toBe(9)
    expect(cpmA.plannedEs).toBe(0)
    expect(cpmA.plannedEf).toBe(5)
    const cpmB = result.tasks.find(t => t.id === 'b')!
    expect(cpmB.es).toBe(9)
    expect(cpmB.plannedEs).toBe(5)
  })

  it('remaining_duration en tarea in_progress refleja proyección', () => {
    const today = new Date('2026-05-06T00:00:00')
    const a: Task = {
      ...task('a', 5),
      status: 'in_progress',
      actual_start: '2026-05-01',
      remaining_duration: 6,
    }
    const b = task('b', 3)
    const result = useCpm([a, b], [dep('b', 'a')], { today, unit: 'days' })
    // a: elapsed=5d + RD=6 = 11
    expect(result.tasks.find(t => t.id === 'a')!.duration).toBeCloseTo(11)
    expect(result.totalDuration).toBeCloseTo(14)
    expect(result.plannedTotalDuration).toBe(8)
    expect(result.durationDelta).toBeCloseTo(6)
  })
```

(Reuses the existing `task`, `pertTask`, `dep` helpers at the top of the file.)

- [ ] **Step 3: Run tests and typecheck**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit && npm test`
Expected: PASS. The new tests pass; existing tests still pass; the empty-result branch now also returns `plannedTotalDuration: 0` and `durationDelta: 0`.

- [ ] **Step 4: Commit (covers Tasks 4 & 5)**

```bash
git add app/types/index.ts app/composables/useCpm.ts tests/composables/useCpm.test.ts
git commit -m "feat(cpm): two-pass CPM with planned vs. effective durations"
```

---

## Task 6: TaskForm — `actual_duration` and `remaining_duration` inputs

**Files:**
- Modify: `app/components/TaskForm.vue`

- [ ] **Step 1: Extend the reactive form**

Find the `form = reactive({ ... })` block and replace with:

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
  actual_duration: null as number | null,
  remaining_duration: null as number | null,
  status: 'pending' as Task['status'],
  progress: 0,
  deps: [] as string[],
})
```

- [ ] **Step 2: Hydrate the new fields when opening the modal**

Inside the `watch(() => props.open, (val) => { if (val) { ... } })` block, in the `if (props.editing)` branch add (after the `form.actual_finish = ...` line):

```ts
      form.actual_duration = props.editing.actual_duration ?? null
      form.remaining_duration = props.editing.remaining_duration ?? null
```

In the `else` branch (new task), after `form.actual_finish = ''`:

```ts
      form.actual_duration = null
      form.remaining_duration = null
```

- [ ] **Step 3: Add unit-helper imports and a computed unit label**

At the top of the script setup, the existing import line includes `unitPlural`. Update the import (if not already) to include both `unitPlural` and `unitsBetween`:

```ts
import { pertDuration, unitPlural, unitsBetween, parseISODate, type Task, type TaskDependency, type TimeUnit } from '~/types'
```

Below the existing `const unitName = computed(...)` declaration, the `unitName` is already a label in plural (e.g., "días"). We'll reuse it for the new field labels.

- [ ] **Step 4: Compute auto-fill for actual_duration**

Above `function submit()`, add:

```ts
function autoFillActualDurationIfNeeded() {
  if (form.actual_duration != null) return
  if (!form.actual_start || !form.actual_finish) return
  const start = parseISODate(form.actual_start)
  const end = parseISODate(form.actual_finish)
  if (!start || !end) return
  const diff = unitsBetween(end, start, props.timeUnit)
  if (diff > 0) form.actual_duration = Math.round(diff * 100) / 100
}
```

- [ ] **Step 5: Wire validation + auto-fill into submit**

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
  if (form.actual_duration != null && form.actual_duration <= 0) {
    cycleError.value = 'La duración real debe ser mayor a 0.'
    return
  }
  if (form.remaining_duration != null && form.remaining_duration < 0) {
    cycleError.value = 'La duración restante no puede ser negativa.'
    return
  }

  autoFillActualDurationIfNeeded()

  let { actual_start, actual_finish, actual_duration, remaining_duration, status, progress } = form

  if (status === 'in_progress' && !actual_start) {
    actual_start = todayISO()
  }
  if (status === 'completed') {
    if (!actual_finish) actual_finish = todayISO()
    progress = 100
  }
  if (actual_finish) {
    status = 'completed'
    progress = 100
  }
  // remaining_duration solo aplica a in_progress
  if (status !== 'in_progress') {
    remaining_duration = null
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
    actual_duration: actual_duration ?? undefined,
    remaining_duration: remaining_duration ?? undefined,
    status,
    progress,
  }
  emit('saved', { ...taskData, id: '', project_id: props.projectId, created_at: '' } as Task, form.deps)
}
```

(Preserves the existing `todayISO()` helper that was added in the previous feature.)

- [ ] **Step 6: Add the inputs in the template**

Right AFTER the existing two-column block of `Inicio real` / `Fin real` (added in the previous feature), insert:

```html
        <UFormField :label="`Duración real (${unitName})`">
          <UInput
            v-model.number="form.actual_duration"
            type="number"
            :step="0.01"
            :min="0"
            placeholder="Auto desde fechas si vacío"
          />
        </UFormField>

        <UFormField
          v-if="form.status === 'in_progress'"
          :label="`Duración restante (${unitName})`"
        >
          <UInput
            v-model.number="form.remaining_duration"
            type="number"
            :step="0.01"
            :min="0"
            placeholder="Re-estimación de lo que falta"
          />
        </UFormField>
```

- [ ] **Step 7: Verify typecheck**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add app/components/TaskForm.vue
git commit -m "feat(taskform): actual_duration with auto-fill + remaining_duration for in_progress"
```

---

## Task 7: CpmGantt — plan bar overlay

**Files:**
- Modify: `app/components/CpmGantt.vue`

- [ ] **Step 1: Add the plan bar layer**

Inside the row template, the existing structure is: dashed margin (`v-if="task.slack > 0"`) → effective bar with progress overlays. Insert a NEW div BETWEEN the dashed margin and the effective bar, conditional on plan ≠ effective:

```html
          <div
            v-if="task.plannedDuration !== task.duration || task.plannedEs !== task.es"
            class="absolute rounded top-1/2 -translate-y-1/2 border border-dashed border-slate-400 bg-slate-300/60"
            :style="{
              left: `${barLeft(task.plannedEs)}px`,
              width: `${barWidth(task.plannedDuration)}px`,
              height: '20px',
            }"
            :title="`Plan: ${task.plannedDuration.toFixed(2)}${u} (ES ${task.plannedEs.toFixed(1)})`"
          />
```

(Place it BEFORE the existing `<div class="absolute rounded top-1/2 -translate-y-1/2 flex items-center px-2 ...">` so the effective bar — the colored one — sits on top.)

- [ ] **Step 2: Update the legend**

In the legend block, add a new entry next to the existing items (anywhere, e.g., after "Margen"):

```html
        <div class="flex items-center gap-1">
          <span class="w-3 h-3 rounded inline-block bg-slate-300/60 border border-dashed border-slate-400" />
          <span>Plan original</span>
        </div>
```

- [ ] **Step 3: Verify**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit && npm test`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add app/components/CpmGantt.vue
git commit -m "feat(gantt): plan bar overlay when actual/remaining duration shifts the schedule"
```

---

## Task 8: TaskList — Plan→Real comparison and Δ Proyecto tile

**Files:**
- Modify: `app/components/TaskList.vue`

- [ ] **Step 1: Accept new prop and propagate from page**

In `TaskList.vue` props, add `durationDelta`:

```ts
const props = defineProps<{
  tasks: CpmTask[]
  dependencies: TaskDependency[]
  totalDuration: number
  plannedTotalDuration: number
  durationDelta: number
  timeUnit: TimeUnit
  startDate?: string
}>()
```

- [ ] **Step 2: Update the page passing the new prop**

In `app/pages/projects/[id].vue`, locate the `<TaskList ... />` usage and add the new bindings (next to `:total-duration="totalDuration"`):

```html
            :planned-total-duration="cpmResult.plannedTotalDuration"
            :duration-delta="cpmResult.durationDelta"
```

(If the page also exposes a `totalDuration` computed, add `plannedTotalDuration` and `durationDelta` computeds parallel to it for clarity. Read the file first to decide.)

- [ ] **Step 3: Add the Plan→Real line in the expanded panel**

Inside the expanded card panel, AFTER the existing tracking-badge row and BEFORE the PERT estimate row (`<span class="font-mono text-amber-700 ...">`), add:

```html
          <div
            v-if="task.plannedDuration !== task.duration"
            class="text-[10px] text-slate-600"
          >
            <span class="text-slate-400 uppercase tracking-wider font-semibold mr-1">Plan</span>
            <span class="font-mono">{{ fmt(task.plannedDuration) }}{{ u }}</span>
            <span class="mx-1 text-slate-300">→</span>
            <span class="text-slate-400 uppercase tracking-wider font-semibold mr-1">Real</span>
            <span class="font-mono">{{ fmt(task.duration) }}{{ u }}</span>
            <span
              :class="['ml-1 font-mono font-bold', task.duration > task.plannedDuration ? 'text-rose-700' : 'text-emerald-700']"
            >
              (Δ {{ task.duration > task.plannedDuration ? '+' : '' }}{{ fmt(task.duration - task.plannedDuration) }}{{ u }})
            </span>
          </div>
```

- [ ] **Step 4: Add the Δ Proyecto tile in the footer**

In the footer of TaskList (the row with "Total" and "Críticas" tiles), add a third tile to the right (only shown when delta ≠ 0):

```html
      <div
        v-if="durationDelta !== 0"
        :class="['flex-1 rounded-md ring-1 px-2 py-1 flex items-center justify-between', durationDelta > 0 ? 'bg-rose-50 ring-rose-200' : 'bg-emerald-50 ring-emerald-200']"
      >
        <span :class="['text-[9px] font-semibold uppercase tracking-wider', durationDelta > 0 ? 'text-rose-600' : 'text-emerald-600']">
          Δ Proyecto
        </span>
        <span :class="['font-mono font-bold text-xs tabular-nums', durationDelta > 0 ? 'text-rose-700' : 'text-emerald-700']">
          {{ durationDelta > 0 ? '+' : '' }}{{ durationDelta.toFixed(1) }}<span class="text-[9px] opacity-60 ml-0.5">{{ u }}</span>
        </span>
      </div>
```

- [ ] **Step 5: Verify**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit && npm test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/components/TaskList.vue 'app/pages/projects/[id].vue'
git commit -m "feat(tasklist): plan→real comparison per task and Δ Proyecto tile"
```

---

## Task 9: End-to-end manual verification

- [ ] **Step 1: Run full test suite**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npm test`
Expected: PASS (all old + new tests).

- [ ] **Step 2: Apply the SQL migration in Supabase**

Open the Supabase SQL editor, paste the contents of `supabase/migrations/2026-05-04_task_actual_and_remaining_duration.sql`, run.

Expected: two new columns on `tasks`, two CHECK constraints active.

- [ ] **Step 3: Manual flow**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npm run dev`. Walk through:

1. Create a project with `time_unit=days` and a `start_date` 5 days ago.
2. Create tasks A → B → C with PERT 5/3/2.
3. Open A, set status=`completed`, leave `actual_finish` empty (auto-fill kicks in), enter `actual_duration=8`. Save.
4. Confirm:
   - In Gantt, A's bar is wider, with a gray dashed plan bar behind it; B and C shift right.
   - In TaskList, A's expanded panel shows "Plan 5d → Real 8d (Δ +3d)".
   - The footer shows "Δ Proyecto +3d" in red.
5. Open B, set status=`in_progress`, enter `actual_start=hoy-1d`, `remaining_duration=5`. Save.
6. Confirm:
   - B's bar reflects elapsed (1d) + RD (5d) = 6d.
   - "Δ Proyecto" updates accordingly.
7. Set A's `actual_duration=4` (under plan). Confirm Δ Proyecto turns green.

- [ ] **Step 4: Final commit if anything was tweaked**

```bash
git status
# If only doc/spec adjustments are needed:
git add -A
git commit -m "fix: minor UI tweaks after manual verification"
```

---

## Out of scope (YAGNI)

- Auto-decremento de `remaining_duration` cuando avanza el `progress`.
- Histórico/auditoría de cambios de RD.
- Costos (CPI, AC) y EVM completo.
- Validación cruzada AD vs. fechas reales.
