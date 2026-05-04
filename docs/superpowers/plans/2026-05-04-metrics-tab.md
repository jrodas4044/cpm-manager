# Metrics Tab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a third tab "Métricas" to the project page with executive KPIs and three actionable tables (delayed, upcoming, deviated-closed tasks).

**Architecture:** Pure composable `useMetrics(cpm, project, dependencies)` produces a `ProjectMetrics` aggregate; presentation lives in a single `CpmMetrics.vue` component with KPI cards + tables. Page `[id].vue` extends the existing view switch with a `'metrics'` value.

**Tech Stack:** Nuxt 4, Vue 3 `<script setup>`, TypeScript, Vitest, Tailwind, Nuxt UI v4 (`UIcon`).

**Spec:** `docs/superpowers/specs/2026-05-04-metrics-tab-design.md`

---

## File Structure

**Create:**
- `app/composables/useMetrics.ts` — pure aggregate computation.
- `app/components/CpmMetrics.vue` — KPI grid + 3 tables.
- `tests/composables/useMetrics.test.ts` — unit tests.

**Modify:**
- `app/types/index.ts` — export the `ProjectMetrics` interface.
- `app/pages/projects/[id].vue` — extend `view` type, add tab, render `<CpmMetrics>`.

---

## Task 1: Define `ProjectMetrics` type

**Files:**
- Modify: `app/types/index.ts`

- [ ] **Step 1: Add the interface near `CpmResult`**

In `app/types/index.ts`, after the `CpmResult` interface, add:

```ts
export interface ProjectMetrics {
  plannedFinishDate: Date | null
  effectiveFinishDate: Date | null
  durationDelta: number
  globalProgress: number          // 0..100, weighted by duration
  averageSpi: number              // weighted, excluding not_started/done; 1 if no active tasks
  delayedCount: number
  criticalCount: number
  totalCount: number
  delayedTasks: CpmTask[]         // sorted by slackConsumed desc
  upcomingTasks: CpmTask[]        // up to 5
  deviatedClosedTasks: CpmTask[]  // sorted by |duration - plannedDuration| desc
  criticalPathLabel: string       // "A → B → D" or "—"
}
```

- [ ] **Step 2: Verify typecheck**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx nuxt prepare && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Do NOT commit yet** — combined with Task 2 commit.

---

## Task 2: `useMetrics` composable — TDD

**Files:**
- Create: `app/composables/useMetrics.ts`
- Create: `tests/composables/useMetrics.test.ts`

- [ ] **Step 1: Create stub composable**

Create `/Users/jonhathan.rodas.gt/jr/CPM/app/composables/useMetrics.ts`:

```ts
import {
  type CpmResult,
  type CpmTask,
  type Project,
  type TaskDependency,
  type ProjectMetrics,
} from '~/types'

export function useMetrics(
  cpm: CpmResult,
  project: Project | null,
  dependencies: TaskDependency[],
): ProjectMetrics {
  // Stub — real implementation in step 4. Returns inert defaults.
  return {
    plannedFinishDate: null,
    effectiveFinishDate: null,
    durationDelta: 0,
    globalProgress: 0,
    averageSpi: 1,
    delayedCount: 0,
    criticalCount: 0,
    totalCount: 0,
    delayedTasks: [],
    upcomingTasks: [],
    deviatedClosedTasks: [],
    criticalPathLabel: '—',
  }
}
```

- [ ] **Step 2: Write the failing tests**

Create `/Users/jonhathan.rodas.gt/jr/CPM/tests/composables/useMetrics.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { useMetrics } from '~/composables/useMetrics'
import { useCpm } from '~/composables/useCpm'
import type { Task, TaskDependency, Project } from '~/types'

const baseTask = (overrides: Partial<Task> = {}): Task => ({
  id: overrides.id ?? 't',
  project_id: 'p',
  name: overrides.name ?? overrides.id ?? 't',
  optimistic_duration: 5,
  most_likely_duration: 5,
  pessimistic_duration: 5,
  status: 'pending',
  progress: 0,
  created_at: '',
  ...overrides,
})

const dep = (taskId: string, dependsOnId: string): TaskDependency => ({
  id: `${dependsOnId}->${taskId}`, task_id: taskId, depends_on_id: dependsOnId,
})

const project = (overrides: Partial<Project> = {}): Project => ({
  id: 'p',
  name: 'P',
  time_unit: 'days',
  start_date: '2026-05-01',
  created_at: '',
  ...overrides,
})

describe('useMetrics', () => {
  it('proyecto vacío → todo en cero', () => {
    const cpm = useCpm([], [])
    const m = useMetrics(cpm, project(), [])
    expect(m.totalCount).toBe(0)
    expect(m.delayedCount).toBe(0)
    expect(m.criticalCount).toBe(0)
    expect(m.globalProgress).toBe(0)
    expect(m.averageSpi).toBe(1)
    expect(m.delayedTasks).toEqual([])
    expect(m.upcomingTasks).toEqual([])
    expect(m.deviatedClosedTasks).toEqual([])
    expect(m.criticalPathLabel).toBe('—')
    expect(m.plannedFinishDate).toBeNull()
    expect(m.effectiveFinishDate).toBeNull()
  })

  it('avance global ponderado por duration', () => {
    const tasks = [
      baseTask({ id: 'a', optimistic_duration: 10, most_likely_duration: 10, pessimistic_duration: 10, progress: 50 }),
      baseTask({ id: 'b', optimistic_duration: 2, most_likely_duration: 2, pessimistic_duration: 2, progress: 100 }),
    ]
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project(), [])
    // (50*10 + 100*2) / 12 = 700/12 = 58.33
    expect(m.globalProgress).toBeCloseTo(58.333, 2)
    expect(m.totalCount).toBe(2)
  })

  it('averageSpi pondera por duration y excluye not_started/done', () => {
    const today = new Date('2026-05-06T00:00:00')
    const tasks = [
      // A: in_progress, duración 10, expected ~50%, progress 30 → SPI = 0.6
      baseTask({
        id: 'a',
        optimistic_duration: 10, most_likely_duration: 10, pessimistic_duration: 10,
        status: 'in_progress', progress: 30,
      }),
      // B: in_progress, duración 4, expected ~50%, progress 50 → SPI = 1.0
      baseTask({
        id: 'b',
        optimistic_duration: 4, most_likely_duration: 4, pessimistic_duration: 4,
        status: 'in_progress', progress: 50,
      }),
      // C: completed → ignorado
      baseTask({
        id: 'c',
        optimistic_duration: 100, most_likely_duration: 100, pessimistic_duration: 100,
        status: 'completed', progress: 100,
      }),
    ]
    const cpm = useCpm(tasks, [], { projectStart: '2026-05-01', unit: 'days', today })
    const m = useMetrics(cpm, project(), [])
    // weighted: (0.6*10 + 1.0*4) / (10 + 4) = 10/14 ≈ 0.714
    expect(m.averageSpi).toBeCloseTo(0.714, 2)
  })

  it('averageSpi=1 cuando todas son not_started o done', () => {
    const tasks = [
      baseTask({ id: 'a' }),
      baseTask({ id: 'b', status: 'completed', progress: 100 }),
    ]
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project(), [])
    expect(m.averageSpi).toBe(1)
  })

  it('delayedTasks ordenadas por slackConsumed desc, Infinity primero', () => {
    const today = new Date('2026-05-06T00:00:00')
    const tasks = [
      // a: crítica con atraso → slackConsumed = Infinity
      baseTask({ id: 'a', optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5, status: 'in_progress', progress: 10 }),
      // b: con holgura, atraso medio
      baseTask({ id: 'b', optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5, status: 'in_progress', progress: 30 }),
    ]
    const deps = [dep('b', 'a')] // a -> b makes a critical
    const cpm = useCpm(tasks, deps, { projectStart: '2026-05-01', unit: 'days', today })
    const m = useMetrics(cpm, project(), deps)
    expect(m.delayedTasks.length).toBeGreaterThanOrEqual(1)
    expect(m.delayedTasks[0]!.id).toBe('a')
  })

  it('upcomingTasks: prioriza pending con todas las predecesoras completadas', () => {
    const tasks = [
      baseTask({ id: 'a', status: 'completed', progress: 100 }),
      baseTask({ id: 'b' }), // pending, predecesora a completed → ready
      baseTask({ id: 'c' }), // pending, predecesora b pending → no ready
    ]
    const deps = [dep('b', 'a'), dep('c', 'b')]
    const cpm = useCpm(tasks, deps)
    const m = useMetrics(cpm, project(), deps)
    expect(m.upcomingTasks.map(t => t.id)).toEqual(['b'])
  })

  it('upcomingTasks: si nada está ready, devuelve top 5 pending por ES', () => {
    const tasks = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) =>
      baseTask({ id, optimistic_duration: 1, most_likely_duration: 1, pessimistic_duration: 1 })
    )
    const deps = [dep('b', 'a'), dep('c', 'b'), dep('d', 'c'), dep('e', 'd'), dep('f', 'e'), dep('g', 'f')]
    const cpm = useCpm(tasks, deps)
    const m = useMetrics(cpm, project(), deps)
    // 'a' is the only ready (no predecessors). The rest follow it.
    // ready list = ['a'] which has length >= 1, so we return that single task.
    expect(m.upcomingTasks.map(t => t.id)).toEqual(['a'])
  })

  it('upcomingTasks: máximo 5', () => {
    // Six independent pending tasks, all "ready" (no predecessors). Should return 5 sorted by ES.
    const tasks = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => baseTask({ id }))
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project(), [])
    expect(m.upcomingTasks.length).toBe(5)
  })

  it('deviatedClosedTasks: solo completed con actual_duration y desviación > 0.01', () => {
    const tasks = [
      // a: completed con desvio
      baseTask({
        id: 'a',
        optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5,
        status: 'completed', progress: 100, actual_duration: 9,
      }),
      // b: completed sin actual_duration → ignorado
      baseTask({
        id: 'b', optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5,
        status: 'completed', progress: 100,
      }),
      // c: completed con desviación menor a 0.01 → ignorado
      baseTask({
        id: 'c', optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5,
        status: 'completed', progress: 100, actual_duration: 5.005,
      }),
      // d: completed con desviación negativa
      baseTask({
        id: 'd', optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5,
        status: 'completed', progress: 100, actual_duration: 3,
      }),
    ]
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project(), [])
    // sorted by |delta| desc: a (4) then d (2)
    expect(m.deviatedClosedTasks.map(t => t.id)).toEqual(['a', 'd'])
  })

  it('criticalPathLabel: vacío → "—"; con tareas → A → B → C', () => {
    const tasks = [
      baseTask({ id: 'a', name: 'Alpha' }),
      baseTask({ id: 'b', name: 'Beta' }),
    ]
    const deps = [dep('b', 'a')]
    const cpm = useCpm(tasks, deps)
    const m = useMetrics(cpm, project(), deps)
    expect(m.criticalPathLabel).toBe('Alpha → Beta')
  })

  it('fechas: con start_date calcula plan y proyectada', () => {
    const tasks = [
      baseTask({ id: 'a', optimistic_duration: 3, most_likely_duration: 3, pessimistic_duration: 3 }),
    ]
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project({ start_date: '2026-05-01' }), [])
    expect(m.plannedFinishDate).toBeInstanceOf(Date)
    expect(m.effectiveFinishDate).toBeInstanceOf(Date)
    // 2026-05-01 + 3 days = 2026-05-04
    expect(m.plannedFinishDate!.getDate()).toBe(4)
  })

  it('fechas: sin start_date → null', () => {
    const tasks = [baseTask({ id: 'a' })]
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project({ start_date: undefined }), [])
    expect(m.plannedFinishDate).toBeNull()
    expect(m.effectiveFinishDate).toBeNull()
  })
})
```

- [ ] **Step 3: Run tests, expect failures**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npm test -- tests/composables/useMetrics.test.ts`
Expected: most tests fail (the stub returns inert values).

- [ ] **Step 4: Implement `useMetrics`**

Replace the body of `app/composables/useMetrics.ts` with:

```ts
import {
  offsetToDate,
  type CpmResult,
  type CpmTask,
  type Project,
  type TaskDependency,
  type ProjectMetrics,
} from '~/types'

export function useMetrics(
  cpm: CpmResult,
  project: Project | null,
  dependencies: TaskDependency[],
): ProjectMetrics {
  const tasks = cpm.tasks
  const totalCount = tasks.length

  if (totalCount === 0) {
    return {
      plannedFinishDate: null,
      effectiveFinishDate: null,
      durationDelta: 0,
      globalProgress: 0,
      averageSpi: 1,
      delayedCount: 0,
      criticalCount: 0,
      totalCount: 0,
      delayedTasks: [],
      upcomingTasks: [],
      deviatedClosedTasks: [],
      criticalPathLabel: '—',
    }
  }

  const unit = project?.time_unit ?? 'days'
  const startDate = project?.start_date

  const plannedFinishDate = startDate
    ? offsetToDate(startDate, cpm.plannedTotalDuration, unit)
    : null
  const effectiveFinishDate = startDate
    ? offsetToDate(startDate, cpm.totalDuration, unit)
    : null

  // Global progress: weighted by duration
  const totalDur = tasks.reduce((s, t) => s + t.duration, 0)
  const globalProgress = totalDur > 0
    ? tasks.reduce((s, t) => s + t.progress * t.duration, 0) / totalDur
    : 0

  // Average SPI: weighted by duration, only active tasks (not not_started, not done)
  const activeTasks = tasks.filter(
    t => t.trackingStatus !== 'not_started' && t.trackingStatus !== 'done',
  )
  const activeDur = activeTasks.reduce((s, t) => s + t.duration, 0)
  const averageSpi = activeDur > 0
    ? activeTasks.reduce((s, t) => s + t.spi * t.duration, 0) / activeDur
    : 1

  // Delayed tasks: minor + critical, sorted by slackConsumed desc (Infinity first)
  const delayedTasks = tasks
    .filter(t => t.trackingStatus === 'minor_delay' || t.trackingStatus === 'critical_delay')
    .sort((a, b) => {
      if (a.slackConsumed === Infinity && b.slackConsumed !== Infinity) return -1
      if (b.slackConsumed === Infinity && a.slackConsumed !== Infinity) return 1
      return b.slackConsumed - a.slackConsumed
    })

  // Upcoming: pending with all predecessors completed; fallback to top-5 pending by ES.
  const taskById = new Map(tasks.map(t => [t.id, t]))
  const predsByTask = new Map<string, string[]>(tasks.map(t => [t.id, []]))
  for (const d of dependencies) {
    predsByTask.get(d.task_id)?.push(d.depends_on_id)
  }
  const isReady = (t: CpmTask) => {
    const preds = predsByTask.get(t.id) ?? []
    if (preds.length === 0) return true
    return preds.every(pid => taskById.get(pid)?.status === 'completed')
  }
  const pendingTasks = tasks.filter(t => t.status === 'pending')
  const ready = pendingTasks.filter(isReady).sort((a, b) => a.es - b.es)
  const upcomingTasks = (ready.length > 0
    ? ready
    : [...pendingTasks].sort((a, b) => a.es - b.es)
  ).slice(0, 5)

  // Deviated closed
  const deviatedClosedTasks = tasks
    .filter(t =>
      t.status === 'completed'
      && t.actual_duration != null
      && Math.abs(t.duration - t.plannedDuration) > 0.01,
    )
    .sort((a, b) =>
      Math.abs(b.duration - b.plannedDuration) - Math.abs(a.duration - a.plannedDuration),
    )

  const criticalCount = tasks.filter(t => t.isCritical).length
  const delayedCount = delayedTasks.length

  const criticalPathLabel = cpm.criticalPath.length > 0
    ? cpm.criticalPath
        .map(id => taskById.get(id)?.name ?? '?')
        .join(' → ')
    : '—'

  return {
    plannedFinishDate,
    effectiveFinishDate,
    durationDelta: cpm.durationDelta,
    globalProgress,
    averageSpi,
    delayedCount,
    criticalCount,
    totalCount,
    delayedTasks,
    upcomingTasks,
    deviatedClosedTasks,
    criticalPathLabel,
  }
}
```

- [ ] **Step 5: Run tests, expect all pass**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npm test -- tests/composables/useMetrics.test.ts`
Expected: ALL PASS.

Run full suite: `cd /Users/jonhathan.rodas.gt/jr/CPM && npm test && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 6: Commit (covers Tasks 1 and 2)**

```bash
git add app/types/index.ts app/composables/useMetrics.ts tests/composables/useMetrics.test.ts
git commit -m "feat(metrics): useMetrics composable with KPIs and actionable task lists"
```

---

## Task 3: `CpmMetrics.vue` component

**Files:**
- Create: `app/components/CpmMetrics.vue`

- [ ] **Step 1: Create the component**

Create `/Users/jonhathan.rodas.gt/jr/CPM/app/components/CpmMetrics.vue` with the full content:

```vue
<script setup lang="ts">
import { unitShort, unitPlural, formatRealDate, type CpmResult, type CpmTask, type Project, type TaskDependency } from '~/types'
import { useMetrics } from '~/composables/useMetrics'

const props = defineProps<{
  cpm: CpmResult
  project: Project | null
  dependencies: TaskDependency[]
}>()

defineEmits<{
  editTask: [task: CpmTask]
}>()

const u = computed(() => unitShort(props.project?.time_unit ?? 'days'))
const uPlural = computed(() => unitPlural(props.project?.time_unit ?? 'days'))

const metrics = computed(() =>
  useMetrics(props.cpm, props.project, props.dependencies),
)

function fmt(n: number): string {
  return Number.isInteger(n) ? n.toString() : n.toFixed(2)
}

function fmtDate(d: Date | null): string {
  if (!d) return '—'
  return formatRealDate(d, props.project?.time_unit ?? 'days')
}

function deltaClass(delta: number): string {
  if (delta > 0) return 'text-rose-700'
  if (delta < 0) return 'text-emerald-700'
  return 'text-slate-700'
}

function spiClass(spi: number): string {
  if (spi >= 0.95) return 'text-emerald-700'
  if (spi >= 0.85) return 'text-amber-700'
  return 'text-rose-700'
}

function initials(name: string | undefined | null): string {
  if (!name) return ''
  return name.trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase()
}

function predecessorNames(taskId: string): string {
  const pendingPreds = props.dependencies
    .filter(d => d.task_id === taskId)
    .map(d => props.cpm.tasks.find(t => t.id === d.depends_on_id))
    .filter((t): t is CpmTask => !!t && t.status !== 'completed')
    .map(t => t.name)
  return pendingPreds.length > 0 ? pendingPreds.join(' · ') : '—'
}

function startLabel(task: CpmTask): string {
  const start = props.project?.start_date
  const unit = props.project?.time_unit ?? 'days'
  if (start) {
    const d = new Date(start + 'T00:00:00')
    if (!isNaN(d.getTime())) {
      const offsetDays =
        unit === 'hours' ? task.es / 24
        : unit === 'weeks' ? task.es * 7
        : task.es
      const finishDate = new Date(d)
      finishDate.setDate(finishDate.getDate() + Math.round(offsetDays))
      return finishDate.toLocaleDateString('es', { day: '2-digit', month: 'short' })
    }
  }
  return `ES ${fmt(task.es)}${u.value}`
}
</script>

<template>
  <div class="w-full h-full overflow-auto bg-slate-50 p-4 space-y-4">
    <!-- KPI Grid -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Fecha fin (plan)</div>
        <div class="font-mono text-base font-bold text-slate-700 mt-1">{{ fmtDate(metrics.plannedFinishDate) }}</div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Fecha fin (proyectada)</div>
        <div :class="['font-mono text-base font-bold mt-1', deltaClass(metrics.durationDelta)]">
          {{ fmtDate(metrics.effectiveFinishDate) }}
        </div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Δ Proyecto</div>
        <div :class="['font-mono text-base font-bold mt-1', deltaClass(metrics.durationDelta)]">
          {{ metrics.durationDelta > 0 ? '+' : '' }}{{ metrics.durationDelta.toFixed(1) }}{{ u }}
        </div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Avance global</div>
        <div class="font-mono text-base font-bold text-slate-700 mt-1">{{ metrics.globalProgress.toFixed(0) }}%</div>
        <div class="h-1 bg-slate-100 rounded-full overflow-hidden mt-1">
          <div class="h-full bg-emerald-500" :style="{ width: `${metrics.globalProgress}%` }" />
        </div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">SPI promedio</div>
        <div :class="['font-mono text-base font-bold mt-1', spiClass(metrics.averageSpi)]">
          {{ metrics.averageSpi.toFixed(2) }}
        </div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Tareas atrasadas</div>
        <div :class="['font-mono text-base font-bold mt-1', metrics.delayedCount > 0 ? 'text-rose-700' : 'text-slate-700']">
          {{ metrics.delayedCount }} <span class="text-[10px] text-slate-400">/ {{ metrics.totalCount }}</span>
        </div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Tareas críticas</div>
        <div :class="['font-mono text-base font-bold mt-1', metrics.criticalCount > 0 ? 'text-rose-700' : 'text-slate-700']">
          {{ metrics.criticalCount }}
        </div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Ruta crítica</div>
        <div class="text-xs font-medium text-slate-700 mt-1 truncate" :title="metrics.criticalPathLabel">
          {{ metrics.criticalPathLabel }}
        </div>
      </div>
    </div>

    <!-- Acción urgente -->
    <section v-if="metrics.delayedTasks.length > 0" class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
      <header class="px-3 py-2 bg-rose-50 border-b border-rose-100 flex items-center gap-2">
        <UIcon name="i-heroicons-exclamation-triangle" class="w-4 h-4 text-rose-600" />
        <h3 class="text-xs font-bold text-rose-900 uppercase tracking-wider">Acción urgente · Atrasadas</h3>
        <span class="ml-auto text-[10px] text-rose-700 font-semibold">{{ metrics.delayedTasks.length }}</span>
      </header>
      <table class="w-full text-xs">
        <thead class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
          <tr>
            <th class="text-left px-3 py-2 font-semibold">Tarea</th>
            <th class="text-left px-2 py-2 font-semibold">Avance</th>
            <th class="text-left px-2 py-2 font-semibold">SPI</th>
            <th class="text-left px-2 py-2 font-semibold">Atraso</th>
            <th class="text-left px-2 py-2 font-semibold">Slack consumido</th>
            <th class="text-left px-2 py-2 font-semibold">Responsable</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="task in metrics.delayedTasks"
            :key="task.id"
            class="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
            @click="$emit('editTask', task)"
          >
            <td class="px-3 py-2 font-medium text-slate-800">
              <span v-if="task.isCritical" class="inline-block w-1.5 h-1.5 rounded-full bg-rose-500 mr-1.5 align-middle" />
              {{ task.name }}
            </td>
            <td class="px-2 py-2 font-mono">{{ task.progress }}%</td>
            <td :class="['px-2 py-2 font-mono font-bold', spiClass(task.spi)]">{{ task.spi.toFixed(2) }}</td>
            <td class="px-2 py-2 font-mono text-rose-700">+{{ fmt(task.delayUnits) }}{{ u }}</td>
            <td class="px-2 py-2 font-mono">
              {{ task.slackConsumed === Infinity ? '∞' : `${(task.slackConsumed * 100).toFixed(0)}%` }}
            </td>
            <td class="px-2 py-2 text-slate-600">
              <span v-if="task.assignee" class="inline-flex items-center gap-1">
                <span class="inline-flex items-center justify-center w-4 h-4 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white text-[8px] font-bold">{{ initials(task.assignee) }}</span>
                {{ task.assignee }}
              </span>
              <span v-else class="text-slate-300">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- Próximas a iniciar -->
    <section v-if="metrics.upcomingTasks.length > 0" class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
      <header class="px-3 py-2 bg-sky-50 border-b border-sky-100 flex items-center gap-2">
        <UIcon name="i-heroicons-arrow-trending-up" class="w-4 h-4 text-sky-600" />
        <h3 class="text-xs font-bold text-sky-900 uppercase tracking-wider">Próximas a iniciar</h3>
        <span class="ml-auto text-[10px] text-sky-700 font-semibold">{{ metrics.upcomingTasks.length }}</span>
      </header>
      <table class="w-full text-xs">
        <thead class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
          <tr>
            <th class="text-left px-3 py-2 font-semibold">Tarea</th>
            <th class="text-left px-2 py-2 font-semibold">Inicio estimado</th>
            <th class="text-left px-2 py-2 font-semibold">Duración</th>
            <th class="text-left px-2 py-2 font-semibold">Predecesoras pendientes</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="task in metrics.upcomingTasks"
            :key="task.id"
            class="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
            @click="$emit('editTask', task)"
          >
            <td class="px-3 py-2 font-medium text-slate-800">{{ task.name }}</td>
            <td class="px-2 py-2 font-mono text-slate-600">{{ startLabel(task) }}</td>
            <td class="px-2 py-2 font-mono">{{ fmt(task.plannedDuration) }}{{ u }}</td>
            <td class="px-2 py-2 text-slate-600 text-[11px]">{{ predecessorNames(task.id) }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- Cerradas con desviación -->
    <section v-if="metrics.deviatedClosedTasks.length > 0" class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
      <header class="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center gap-2">
        <UIcon name="i-heroicons-clock" class="w-4 h-4 text-slate-600" />
        <h3 class="text-xs font-bold text-slate-700 uppercase tracking-wider">Cerradas con desviación</h3>
        <span class="ml-auto text-[10px] text-slate-600 font-semibold">{{ metrics.deviatedClosedTasks.length }}</span>
      </header>
      <table class="w-full text-xs">
        <thead class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
          <tr>
            <th class="text-left px-3 py-2 font-semibold">Tarea</th>
            <th class="text-left px-2 py-2 font-semibold">Plan</th>
            <th class="text-left px-2 py-2 font-semibold">Real</th>
            <th class="text-left px-2 py-2 font-semibold">Δ</th>
            <th class="text-left px-2 py-2 font-semibold">Responsable</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="task in metrics.deviatedClosedTasks"
            :key="task.id"
            class="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
            @click="$emit('editTask', task)"
          >
            <td class="px-3 py-2 font-medium text-slate-800">{{ task.name }}</td>
            <td class="px-2 py-2 font-mono">{{ fmt(task.plannedDuration) }}{{ u }}</td>
            <td class="px-2 py-2 font-mono">{{ fmt(task.duration) }}{{ u }}</td>
            <td :class="['px-2 py-2 font-mono font-bold', task.duration > task.plannedDuration ? 'text-rose-700' : 'text-emerald-700']">
              {{ task.duration > task.plannedDuration ? '+' : '' }}{{ fmt(task.duration - task.plannedDuration) }}{{ u }}
            </td>
            <td class="px-2 py-2 text-slate-600">
              <span v-if="task.assignee" class="inline-flex items-center gap-1">
                <span class="inline-flex items-center justify-center w-4 h-4 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white text-[8px] font-bold">{{ initials(task.assignee) }}</span>
                {{ task.assignee }}
              </span>
              <span v-else class="text-slate-300">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
```

- [ ] **Step 2: Verify the component compiles**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add app/components/CpmMetrics.vue
git commit -m "feat(metrics): CpmMetrics component with KPI cards and three actionable tables"
```

---

## Task 4: Integrate the new tab in `[id].vue`

**Files:**
- Modify: `app/pages/projects/[id].vue`

- [ ] **Step 1: Extend the `view` ref and `viewTabs` array**

In `app/pages/projects/[id].vue`, replace the current `view` and `viewTabs` declarations (around lines 28-32) with:

```ts
const view = ref<'graph' | 'gantt' | 'metrics'>('graph')
const viewTabs = [
  { label: 'Grafo CPM', value: 'graph', icon: 'i-heroicons-share' },
  { label: 'Gantt', value: 'gantt', icon: 'i-heroicons-chart-bar' },
  { label: 'Métricas', value: 'metrics', icon: 'i-heroicons-chart-bar-square' },
]
```

- [ ] **Step 2: Cast in click handler**

The tabs button click handler does `view.value = tab.value as 'graph' | 'gantt'`. Replace that cast with:

```ts
view.value = tab.value as 'graph' | 'gantt' | 'metrics'
```

(Use Edit on the existing line; there's exactly one occurrence around line 264.)

- [ ] **Step 3: Add a handler for the metrics edit event**

Locate `onGraphEdit(task)` and add an analogous handler immediately after it. If `onGraphEdit` is `function onGraphEdit(task: CpmTask) { openEditForm(task) }`, the new one is:

```ts
function onMetricsEdit(task: CpmTask) {
  openEditForm(task)
}
```

If `onGraphEdit` doesn't exist as a named function in the file, just inline `@edit-task="openEditForm"` in the template (next step).

- [ ] **Step 4: Render `<CpmMetrics>` in the template**

Find the template block (around lines 290-305) that renders `<CpmGraph v-if="view === 'graph'" .../>` and `<CpmGantt v-else .../>`. Replace those two elements with:

```html
          <CpmGraph
            v-if="view === 'graph'"
            :tasks="cpmTasks"
            :dependencies="dependencies"
            :time-unit="timeUnit"
            @edit-task="onGraphEdit"
          />
          <CpmGantt
            v-else-if="view === 'gantt'"
            :tasks="cpmTasks"
            :total-duration="totalDuration"
            :time-unit="timeUnit"
            :start-date="startDate"
          />
          <CpmMetrics
            v-else
            :cpm="cpmResult"
            :project="project"
            :dependencies="dependencies"
            @edit-task="openEditForm"
          />
```

(`<CpmGantt>` becomes `v-else-if="view === 'gantt'"` so the `v-else` cleanly catches `'metrics'`.)

- [ ] **Step 5: Verify**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit && npm test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add 'app/pages/projects/[id].vue'
git commit -m "feat(page): wire metrics tab into project view switch"
```

---

## Task 5: Manual verification

- [ ] **Step 1: Run dev server**

```
cd /Users/jonhathan.rodas.gt/jr/CPM && npm run dev
```

- [ ] **Step 2: Walk through the metrics view**

1. Open a project that already has tasks (mix of completed, in_progress, pending; some atrasadas).
2. Click the "Métricas" tab.
3. Verify the 8 KPI cards render (or "—" for date cards if no `start_date`).
4. Verify "Acción urgente" lists the delayed tasks with `slackConsumed=∞` first.
5. Verify "Próximas a iniciar" shows pending tasks (max 5).
6. Verify "Cerradas con desviación" only appears when there's at least one completed task with `actual_duration` ≠ plan.
7. Click a row in any table → opens `TaskForm` for that task.
8. After editing a task and saving, the metrics auto-refresh.

- [ ] **Step 3: Run full test suite once more**

```
cd /Users/jonhathan.rodas.gt/jr/CPM && npm test
```

Expected: ALL PASS.

---

## Out of scope (YAGNI)

- Charts (S-curve, histograms).
- PDF/Excel export.
- Filters by assignee or tag.
- Historical metric snapshots.
- Custom drill-down modals — `TaskForm` is reused.
