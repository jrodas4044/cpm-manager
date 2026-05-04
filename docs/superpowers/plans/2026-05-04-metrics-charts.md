# Metrics Charts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add three Chart.js charts to the Metrics tab: cumulative S-curve (planned vs. effective), horizontal SPI bars per active task, and a paired plan-vs-actual duration histogram.

**Architecture:** Pure data-prep composable `useCharts(cpm, project)` produces all three series. Three thin chart components wrap `vue-chartjs`. Single shared `app/lib/chart.ts` registers Chart.js modules once.

**Tech Stack:** Nuxt 4, Vue 3 `<script setup>`, TypeScript, Vitest, Tailwind, `chart.js@^4`, `vue-chartjs@^5`.

**Spec:** `docs/superpowers/specs/2026-05-04-metrics-charts-design.md`

---

## File Structure

**Create:**
- `app/composables/useCharts.ts` — pure data prep for all three charts.
- `app/lib/chart.ts` — `Chart.register(...)` once, side-effect import.
- `app/components/charts/SCurveChart.vue` — Line chart for the S-curve.
- `app/components/charts/SpiBarChart.vue` — Horizontal Bar chart for SPI per task.
- `app/components/charts/DurationHistogram.vue` — Grouped Bar chart for plan vs. real.
- `tests/composables/useCharts.test.ts` — unit tests for `useCharts`.

**Modify:**
- `package.json` — add `chart.js`, `vue-chartjs` dependencies.
- `app/types/index.ts` — export `ChartsData`, `SCurveSeries`, `SpiSeries`, `HistogramSeries` interfaces.
- `app/components/CpmMetrics.vue` — render the three charts between KPIs and tables.

---

## Task 1: Install Chart.js and vue-chartjs

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install dependencies**

Run from `/Users/jonhathan.rodas.gt/jr/CPM`:

```bash
npm install chart.js vue-chartjs
```

Expected: both added to `dependencies` in `package.json`. `package-lock.json` updates.

- [ ] **Step 2: Verify install**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && node -e "require('chart.js'); require('vue-chartjs'); console.log('ok')"`
Expected: prints `ok`.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "build(deps): add chart.js and vue-chartjs"
```

---

## Task 2: Type definitions for charts data

**Files:**
- Modify: `app/types/index.ts`

- [ ] **Step 1: Add the interfaces**

In `app/types/index.ts`, after the `ProjectMetrics` interface, append:

```ts
export interface SCurveSeries {
  labels: number[]              // X axis values, in project units
  planSeries: number[]          // 0..100 cumulative plan progress at each label
  effectiveSeries: number[]     // 0..100 cumulative effective progress at each label
  todayOffset: number | null    // X coordinate of "today", null if not computable
  todayProgress: number         // 0..100 actual progress (globalProgress)
}

export interface SpiSeries {
  taskNames: string[]
  spiValues: number[]
  colors: string[]              // hex per bar (#10b981 / #f59e0b / #e11d48)
}

export interface HistogramSeries {
  taskNames: string[]
  plannedDurations: number[]
  actualDurations: number[]
  realColors: string[]          // hex per "real" bar (#e11d48 if over plan, #10b981 if under)
}

export interface ChartsData {
  sCurve: SCurveSeries
  spi: SpiSeries
  histogram: HistogramSeries
}
```

- [ ] **Step 2: Verify typecheck**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx nuxt prepare && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Do NOT commit yet** — combined with Task 3.

---

## Task 3: `useCharts` composable — TDD

**Files:**
- Create: `app/composables/useCharts.ts`
- Create: `tests/composables/useCharts.test.ts`

- [ ] **Step 1: Create the stub**

Create `/Users/jonhathan.rodas.gt/jr/CPM/app/composables/useCharts.ts`:

```ts
import {
  type CpmResult,
  type Project,
  type ChartsData,
} from '~/types'

export function useCharts(cpm: CpmResult, project: Project | null): ChartsData {
  // Stub. Real implementation in step 4.
  return {
    sCurve: {
      labels: [],
      planSeries: [],
      effectiveSeries: [],
      todayOffset: null,
      todayProgress: 0,
    },
    spi: { taskNames: [], spiValues: [], colors: [] },
    histogram: { taskNames: [], plannedDurations: [], actualDurations: [], realColors: [] },
  }
}
```

- [ ] **Step 2: Write the failing tests**

Create `/Users/jonhathan.rodas.gt/jr/CPM/tests/composables/useCharts.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { useCharts } from '~/composables/useCharts'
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

describe('useCharts', () => {
  it('proyecto vacío → todas las series vacías', () => {
    const cpm = useCpm([], [])
    const c = useCharts(cpm, project())
    expect(c.sCurve.labels).toEqual([])
    expect(c.sCurve.planSeries).toEqual([])
    expect(c.sCurve.effectiveSeries).toEqual([])
    expect(c.sCurve.todayOffset).toBeNull()
    expect(c.spi.taskNames).toEqual([])
    expect(c.histogram.taskNames).toEqual([])
  })

  it('curva S: labels tiene 31 puntos cubriendo 0..totalRange', () => {
    const tasks = [baseTask({ id: 'a' })]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project())
    expect(c.sCurve.labels).toHaveLength(31)
    expect(c.sCurve.labels[0]).toBe(0)
    expect(c.sCurve.labels[30]).toBeCloseTo(cpm.totalDuration)
  })

  it('curva S: planSeries empieza en 0 y termina en 100', () => {
    const tasks = [baseTask({ id: 'a' }), baseTask({ id: 'b' })]
    const deps = [dep('b', 'a')]
    const cpm = useCpm(tasks, deps)
    const c = useCharts(cpm, project())
    expect(c.sCurve.planSeries[0]).toBe(0)
    expect(c.sCurve.planSeries[30]).toBeCloseTo(100)
  })

  it('curva S: planSeries === effectiveSeries cuando no hay AD/RD', () => {
    const tasks = [baseTask({ id: 'a' }), baseTask({ id: 'b' })]
    const cpm = useCpm(tasks, [dep('b', 'a')])
    const c = useCharts(cpm, project())
    expect(c.sCurve.effectiveSeries).toEqual(c.sCurve.planSeries)
  })

  it('curva S: con actual_duration mayor, totalRange efectivo es mayor que planeado', () => {
    const a: Task = { ...baseTask({ id: 'a' }), status: 'completed', progress: 100, actual_duration: 8 }
    const b = baseTask({ id: 'b' })
    const cpm = useCpm([a, b], [dep('b', 'a')])
    const c = useCharts(cpm, project())
    // totalRange = max(planned 10, effective 13) = 13
    expect(c.sCurve.labels[30]).toBeCloseTo(13)
    // planSeries hits 100 before label 30; effectiveSeries hits 100 at label 30
    expect(c.sCurve.planSeries[30]).toBeCloseTo(100)
    expect(c.sCurve.effectiveSeries[30]).toBeCloseTo(100)
  })

  it('curva S: todayOffset null si no hay project.start_date', () => {
    const tasks = [baseTask({ id: 'a' })]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project({ start_date: undefined }))
    expect(c.sCurve.todayOffset).toBeNull()
  })

  it('SPI: solo tareas activas, ordenadas asc, colores correctos', () => {
    const today = new Date('2026-05-06T00:00:00')
    const tasks = [
      // a: in_progress, expected 100, progress 90 → spi 0.9 → ámbar
      baseTask({
        id: 'a',
        optimistic_duration: 4, most_likely_duration: 4, pessimistic_duration: 4,
        status: 'in_progress', progress: 90,
      }),
      // b: in_progress, expected 50, progress 30 → spi 0.6 → rojo
      baseTask({
        id: 'b',
        optimistic_duration: 10, most_likely_duration: 10, pessimistic_duration: 10,
        status: 'in_progress', progress: 30,
      }),
      // c: in_progress, expected 50, progress 50 → spi 1.0 → verde
      baseTask({
        id: 'c',
        optimistic_duration: 10, most_likely_duration: 10, pessimistic_duration: 10,
        status: 'in_progress', progress: 50,
      }),
      // d: completed → ignorado
      baseTask({ id: 'd', status: 'completed', progress: 100 }),
      // e: pending → ignorado (not_started)
      baseTask({ id: 'e' }),
    ]
    const cpm = useCpm(tasks, [], { projectStart: '2026-05-01', unit: 'days', today })
    const c = useCharts(cpm, project())
    expect(c.spi.taskNames).toEqual(['b', 'a', 'c'])  // asc
    expect(c.spi.spiValues[0]).toBeCloseTo(0.6)
    expect(c.spi.spiValues[1]).toBeCloseTo(0.9)
    expect(c.spi.spiValues[2]).toBeCloseTo(1.0)
    expect(c.spi.colors).toEqual(['#e11d48', '#f59e0b', '#10b981'])
  })

  it('SPI: bordes 0.85 y 0.95 caen en ámbar y verde respectivamente', () => {
    const today = new Date('2026-05-06T00:00:00')
    const tasks = [
      // a: expected 100, progress 85 → spi 0.85 → ámbar
      baseTask({
        id: 'a',
        optimistic_duration: 4, most_likely_duration: 4, pessimistic_duration: 4,
        status: 'in_progress', progress: 85,
      }),
      // b: expected 100, progress 95 → spi 0.95 → verde
      baseTask({
        id: 'b',
        optimistic_duration: 4, most_likely_duration: 4, pessimistic_duration: 4,
        status: 'in_progress', progress: 95,
      }),
    ]
    const cpm = useCpm(tasks, [], { projectStart: '2026-05-01', unit: 'days', today })
    const c = useCharts(cpm, project())
    // ordenadas asc → a primero (0.85), b después (0.95)
    expect(c.spi.colors).toEqual(['#f59e0b', '#10b981'])
  })

  it('Histogram: ignora completed sin actual_duration', () => {
    const tasks = [
      baseTask({ id: 'a', status: 'completed', progress: 100 }),
      baseTask({ id: 'b', status: 'completed', progress: 100, actual_duration: 8 }),
    ]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project())
    expect(c.histogram.taskNames).toEqual(['b'])
  })

  it('Histogram: ignora desviaciones < 0.01', () => {
    const tasks = [
      // delta = 0.005 → ignorada
      baseTask({ id: 'a', status: 'completed', progress: 100, actual_duration: 5.005 }),
      // delta = 1 → incluida
      baseTask({ id: 'b', status: 'completed', progress: 100, actual_duration: 6 }),
    ]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project())
    expect(c.histogram.taskNames).toEqual(['b'])
  })

  it('Histogram: ordenadas por |delta| desc', () => {
    const tasks = [
      baseTask({ id: 'a', status: 'completed', progress: 100, actual_duration: 7 }),  // |delta| = 2
      baseTask({ id: 'b', status: 'completed', progress: 100, actual_duration: 9 }),  // |delta| = 4
      baseTask({ id: 'c', status: 'completed', progress: 100, actual_duration: 4 }),  // |delta| = 1
    ]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project())
    expect(c.histogram.taskNames).toEqual(['b', 'a', 'c'])
  })

  it('Histogram: realColors rojo si real > plan, verde si <', () => {
    const tasks = [
      baseTask({ id: 'a', status: 'completed', progress: 100, actual_duration: 8 }),  // > plan 5 → rojo
      baseTask({ id: 'b', status: 'completed', progress: 100, actual_duration: 3 }),  // < plan 5 → verde
    ]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project())
    // sorted by |delta| desc: a (3), b (2)
    expect(c.histogram.realColors).toEqual(['#e11d48', '#10b981'])
    expect(c.histogram.plannedDurations).toEqual([5, 5])
    expect(c.histogram.actualDurations).toEqual([8, 3])
  })
})
```

- [ ] **Step 3: Run tests, expect failures**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npm test -- tests/composables/useCharts.test.ts`
Expected: most tests fail (stub).

- [ ] **Step 4: Implement `useCharts`**

Replace `app/composables/useCharts.ts` content with:

```ts
import {
  parseISODate,
  unitsBetween,
  type CpmResult,
  type CpmTask,
  type Project,
  type ChartsData,
  type SCurveSeries,
  type SpiSeries,
  type HistogramSeries,
} from '~/types'

const SPI_GREEN = '#10b981'
const SPI_AMBER = '#f59e0b'
const SPI_RED = '#e11d48'

function spiColor(spi: number): string {
  if (spi >= 0.95) return SPI_GREEN
  if (spi >= 0.85) return SPI_AMBER
  return SPI_RED
}

function cumulativeProgressAt(
  t: number,
  starts: number[],
  durations: number[],
  totalDur: number,
): number {
  if (totalDur <= 0) return 0
  let acc = 0
  for (let i = 0; i < starts.length; i++) {
    const d = durations[i]!
    if (d <= 0) continue
    const fraction = Math.max(0, Math.min(1, (t - starts[i]!) / d))
    acc += fraction * (d / totalDur)
  }
  return acc * 100
}

function buildSCurve(cpm: CpmResult, project: Project | null): SCurveSeries {
  const tasks = cpm.tasks
  if (tasks.length === 0) {
    return { labels: [], planSeries: [], effectiveSeries: [], todayOffset: null, todayProgress: 0 }
  }

  const totalRange = Math.max(cpm.plannedTotalDuration, cpm.totalDuration)
  if (totalRange <= 0) {
    return { labels: [], planSeries: [], effectiveSeries: [], todayOffset: null, todayProgress: 0 }
  }

  const TICKS = 31
  const labels: number[] = []
  for (let k = 0; k < TICKS; k++) labels.push((k / (TICKS - 1)) * totalRange)

  const plannedStarts = tasks.map(t => t.plannedEs)
  const plannedDurations = tasks.map(t => t.plannedDuration)
  const totalPlannedDur = plannedDurations.reduce((s, d) => s + d, 0)

  const effStarts = tasks.map(t => t.es)
  const effDurations = tasks.map(t => t.duration)
  const totalEffDur = effDurations.reduce((s, d) => s + d, 0)

  const planSeries = labels.map(t =>
    cumulativeProgressAt(t, plannedStarts, plannedDurations, totalPlannedDur),
  )
  const effectiveSeries = labels.map(t =>
    cumulativeProgressAt(t, effStarts, effDurations, totalEffDur),
  )

  // todayOffset
  let todayOffset: number | null = null
  if (project?.start_date) {
    const start = parseISODate(project.start_date)
    if (start) {
      const offset = unitsBetween(new Date(), start, project.time_unit)
      if (offset >= 0 && offset <= totalRange) todayOffset = offset
    }
  }

  // todayProgress: weighted by effective duration
  const todayProgress = totalEffDur > 0
    ? tasks.reduce((s, t) => s + t.progress * t.duration, 0) / totalEffDur
    : 0

  return { labels, planSeries, effectiveSeries, todayOffset, todayProgress }
}

function buildSpi(cpm: CpmResult): SpiSeries {
  const active = cpm.tasks
    .filter(t => t.trackingStatus !== 'not_started' && t.trackingStatus !== 'done')
    .sort((a, b) => a.spi - b.spi)
  return {
    taskNames: active.map(t => t.name),
    spiValues: active.map(t => t.spi),
    colors: active.map(t => spiColor(t.spi)),
  }
}

function buildHistogram(cpm: CpmResult): HistogramSeries {
  const closed = cpm.tasks
    .filter(t =>
      t.status === 'completed'
      && t.actual_duration != null
      && Math.abs(t.duration - t.plannedDuration) > 0.01,
    )
    .sort((a, b) =>
      Math.abs(b.duration - b.plannedDuration) - Math.abs(a.duration - a.plannedDuration),
    )
  return {
    taskNames: closed.map(t => t.name),
    plannedDurations: closed.map(t => t.plannedDuration),
    actualDurations: closed.map(t => t.duration),
    realColors: closed.map(t => t.duration > t.plannedDuration ? SPI_RED : SPI_GREEN),
  }
}

export function useCharts(cpm: CpmResult, project: Project | null): ChartsData {
  return {
    sCurve: buildSCurve(cpm, project),
    spi: buildSpi(cpm),
    histogram: buildHistogram(cpm),
  }
}
```

- [ ] **Step 5: Run tests + typecheck**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npm test && npx tsc --noEmit`
Expected: ALL PASS (12 new + 56 existing = 68).

- [ ] **Step 6: Commit (covers Tasks 2 and 3)**

```bash
git add app/types/index.ts app/composables/useCharts.ts tests/composables/useCharts.test.ts
git commit -m "feat(charts): useCharts composable with S-curve, SPI bars, duration histogram data"
```

---

## Task 4: Shared Chart.js registration

**Files:**
- Create: `app/lib/chart.ts`

- [ ] **Step 1: Create the registration module**

Create `/Users/jonhathan.rodas.gt/jr/CPM/app/lib/chart.ts`:

```ts
import {
  Chart,
  LineController,
  LineElement,
  BarController,
  BarElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js'

Chart.register(
  LineController,
  LineElement,
  BarController,
  BarElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  Filler,
)
```

- [ ] **Step 2: Verify import does not error**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Do NOT commit yet** — combined with Task 5 first chart commit.

---

## Task 5: `SCurveChart.vue`

**Files:**
- Create: `app/components/charts/SCurveChart.vue`

- [ ] **Step 1: Create the component**

Create `/Users/jonhathan.rodas.gt/jr/CPM/app/components/charts/SCurveChart.vue`:

```vue
<script setup lang="ts">
import { Line } from 'vue-chartjs'
import type { ChartData, ChartOptions } from 'chart.js'
import type { SCurveSeries } from '~/types'
import '~/lib/chart'

const props = defineProps<{
  data: SCurveSeries
  unitShortLabel: string
}>()

const isEmpty = computed(() => props.data.labels.length === 0)

const chartData = computed<ChartData<'line'>>(() => {
  const datasets: ChartData<'line'>['datasets'] = [
    {
      label: 'Plan',
      data: props.data.planSeries,
      borderColor: '#0ea5e9',
      backgroundColor: 'rgba(14, 165, 233, 0.1)',
      tension: 0.2,
      borderWidth: 2,
      pointRadius: 0,
      fill: false,
    },
    {
      label: 'Efectivo',
      data: props.data.effectiveSeries,
      borderColor: '#94a3b8',
      borderDash: [6, 4],
      backgroundColor: 'transparent',
      tension: 0.2,
      borderWidth: 2,
      pointRadius: 0,
      fill: false,
    },
  ]

  if (props.data.todayOffset != null) {
    datasets.push({
      label: 'Hoy',
      data: [{ x: props.data.todayOffset, y: props.data.todayProgress }] as any,
      borderColor: '#e11d48',
      backgroundColor: '#e11d48',
      pointRadius: 6,
      pointHoverRadius: 8,
      showLine: false,
    })
  }

  return { labels: props.data.labels.map(n => n.toFixed(1)), datasets }
})

const chartOptions = computed<ChartOptions<'line'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  parsing: false as any,
  scales: {
    x: {
      type: 'linear',
      title: { display: true, text: `Tiempo (${props.unitShortLabel})` },
      min: props.data.labels[0] ?? 0,
      max: props.data.labels[props.data.labels.length - 1] ?? 1,
    },
    y: {
      title: { display: true, text: 'Avance acumulado (%)' },
      min: 0,
      max: 100,
    },
  },
  plugins: {
    legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 10 } } },
    tooltip: {
      callbacks: {
        label: ctx => `${ctx.dataset.label}: ${(ctx.parsed.y as number).toFixed(1)}%`,
      },
    },
  },
}))

// vue-chartjs Line + parsing:false expects {x,y} arrays. Repack for plan/effective:
const chartDataXY = computed<ChartData<'line'>>(() => ({
  datasets: chartData.value.datasets.map((ds, idx) => {
    if (ds.showLine === false) return ds  // already xy
    return {
      ...ds,
      data: props.data.labels.map((x, i) => ({ x, y: (ds.data as number[])[i]! })) as any,
    }
  }),
}))
</script>

<template>
  <div class="h-64">
    <div v-if="isEmpty" class="h-full flex items-center justify-center text-xs text-slate-400">
      Sin tareas para graficar
    </div>
    <Line v-else :data="chartDataXY" :options="chartOptions" />
  </div>
</template>
```

- [ ] **Step 2: Verify typecheck**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit (covers Tasks 4 and 5)**

```bash
git add app/lib/chart.ts app/components/charts/SCurveChart.vue
git commit -m "feat(charts): SCurveChart component with plan/effective lines and today marker"
```

---

## Task 6: `SpiBarChart.vue`

**Files:**
- Create: `app/components/charts/SpiBarChart.vue`

- [ ] **Step 1: Create the component**

Create `/Users/jonhathan.rodas.gt/jr/CPM/app/components/charts/SpiBarChart.vue`:

```vue
<script setup lang="ts">
import { Bar } from 'vue-chartjs'
import type { ChartData, ChartOptions, Plugin } from 'chart.js'
import type { SpiSeries } from '~/types'
import '~/lib/chart'

const props = defineProps<{
  data: SpiSeries
}>()

const isEmpty = computed(() => props.data.taskNames.length === 0)

const chartData = computed<ChartData<'bar'>>(() => ({
  labels: props.data.taskNames,
  datasets: [
    {
      label: 'SPI',
      data: props.data.spiValues,
      backgroundColor: props.data.colors,
      borderWidth: 0,
    },
  ],
}))

const maxX = computed(() => {
  const observed = props.data.spiValues.length > 0 ? Math.max(...props.data.spiValues) : 1
  return Math.max(1.2, observed * 1.1)
})

// Plugin to draw a vertical reference line at SPI=1
const referenceLinePlugin: Plugin<'bar'> = {
  id: 'spi-reference-line',
  afterDatasetsDraw(chart) {
    const x = chart.scales.x
    const y = chart.scales.y
    const xPos = x.getPixelForValue(1)
    const ctx = chart.ctx
    ctx.save()
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.moveTo(xPos, y.top)
    ctx.lineTo(xPos, y.bottom)
    ctx.stroke()
    ctx.restore()
  },
}

const chartOptions = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  indexAxis: 'y',
  scales: {
    x: { min: 0, max: maxX.value, title: { display: true, text: 'SPI' } },
    y: { ticks: { font: { size: 10 } } },
  },
  plugins: {
    legend: { display: false },
    tooltip: {
      callbacks: {
        label: ctx => `SPI: ${(ctx.parsed.x as number).toFixed(2)}`,
      },
    },
  },
}))
</script>

<template>
  <div class="h-64">
    <div v-if="isEmpty" class="h-full flex items-center justify-center text-xs text-slate-400">
      No hay tareas en progreso para evaluar SPI
    </div>
    <Bar v-else :data="chartData" :options="chartOptions" :plugins="[referenceLinePlugin]" />
  </div>
</template>
```

- [ ] **Step 2: Verify typecheck**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add app/components/charts/SpiBarChart.vue
git commit -m "feat(charts): SpiBarChart with horizontal bars and SPI=1 reference line"
```

---

## Task 7: `DurationHistogram.vue`

**Files:**
- Create: `app/components/charts/DurationHistogram.vue`

- [ ] **Step 1: Create the component**

Create `/Users/jonhathan.rodas.gt/jr/CPM/app/components/charts/DurationHistogram.vue`:

```vue
<script setup lang="ts">
import { Bar } from 'vue-chartjs'
import type { ChartData, ChartOptions } from 'chart.js'
import type { HistogramSeries } from '~/types'
import '~/lib/chart'

const props = defineProps<{
  data: HistogramSeries
  unitShortLabel: string
}>()

const isEmpty = computed(() => props.data.taskNames.length === 0)

const chartData = computed<ChartData<'bar'>>(() => ({
  labels: props.data.taskNames,
  datasets: [
    {
      label: 'Plan',
      data: props.data.plannedDurations,
      backgroundColor: '#94a3b8',
      borderWidth: 0,
    },
    {
      label: 'Real',
      data: props.data.actualDurations,
      backgroundColor: props.data.realColors,
      borderWidth: 0,
    },
  ],
}))

const chartOptions = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  scales: {
    x: { ticks: { maxRotation: 45, autoSkip: false, font: { size: 10 } } },
    y: { title: { display: true, text: `Duración (${props.unitShortLabel})` }, beginAtZero: true },
  },
  plugins: {
    legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 10 } } },
    tooltip: {
      callbacks: {
        label: ctx => `${ctx.dataset.label}: ${(ctx.parsed.y as number).toFixed(2)} ${props.unitShortLabel}`,
      },
    },
  },
}))
</script>

<template>
  <div class="h-64">
    <div v-if="isEmpty" class="h-full flex items-center justify-center text-xs text-slate-400">
      No hay tareas cerradas con duración real registrada
    </div>
    <Bar v-else :data="chartData" :options="chartOptions" />
  </div>
</template>
```

- [ ] **Step 2: Verify typecheck**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add app/components/charts/DurationHistogram.vue
git commit -m "feat(charts): DurationHistogram with paired plan/real bars per closed task"
```

---

## Task 8: Integrate the three charts into `CpmMetrics.vue`

**Files:**
- Modify: `app/components/CpmMetrics.vue`

- [ ] **Step 1: Update the script section**

Read the file first. The current script imports include `useMetrics` and types. Add new imports at the top of the script setup block:

```ts
import { useCharts } from '~/composables/useCharts'
import SCurveChart from '~/components/charts/SCurveChart.vue'
import SpiBarChart from '~/components/charts/SpiBarChart.vue'
import DurationHistogram from '~/components/charts/DurationHistogram.vue'
```

Then add a new computed below the existing `metrics` computed:

```ts
const charts = computed(() => useCharts(props.cpm, props.project))
```

- [ ] **Step 2: Insert the charts grid in the template**

In the template, between the KPI grid div and the first `<section v-if="metrics.delayedTasks.length > 0">`, insert:

```html
    <section class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
        <header class="px-3 py-2 bg-slate-50 border-b border-slate-200">
          <h3 class="text-xs font-bold text-slate-700 uppercase tracking-wider">Curva S · Avance acumulado</h3>
        </header>
        <div class="p-3">
          <SCurveChart :data="charts.sCurve" :unit-short-label="u" />
        </div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
        <header class="px-3 py-2 bg-slate-50 border-b border-slate-200">
          <h3 class="text-xs font-bold text-slate-700 uppercase tracking-wider">SPI por tarea</h3>
        </header>
        <div class="p-3">
          <SpiBarChart :data="charts.spi" />
        </div>
      </div>
    </section>

    <section class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
      <header class="px-3 py-2 bg-slate-50 border-b border-slate-200">
        <h3 class="text-xs font-bold text-slate-700 uppercase tracking-wider">Plan vs. Real · Tareas cerradas</h3>
      </header>
      <div class="p-3">
        <DurationHistogram :data="charts.histogram" :unit-short-label="u" />
      </div>
    </section>
```

- [ ] **Step 3: Verify**

Run: `cd /Users/jonhathan.rodas.gt/jr/CPM && npx tsc --noEmit && npm test`
Expected: PASS (68 tests).

- [ ] **Step 4: Commit**

```bash
git add app/components/CpmMetrics.vue
git commit -m "feat(metrics): render S-curve, SPI bars, and duration histogram in metrics tab"
```

---

## Task 9: Manual verification

- [ ] **Step 1: Run dev server**

```bash
cd /Users/jonhathan.rodas.gt/jr/CPM && npm run dev
```

- [ ] **Step 2: Walk through the metrics tab**

1. Open a project with mixed task statuses (some completed with `actual_duration`, some `in_progress` with `progress`).
2. Click "Métricas".
3. Verify the three charts render below the KPIs:
   - S-curve: smooth plan line in blue, effective line in dashed gray, red dot at "today".
   - SPI bars: horizontal, sorted worst-first, colors per threshold, vertical line at SPI=1.
   - Histogram: pairs of plan/real bars per closed task, real bar red if over plan / green if under.
4. Verify empty states render when no data (open an empty project; charts should show "Sin tareas para graficar" / "No hay tareas en progreso para evaluar SPI" / "No hay tareas cerradas con duración real registrada").

- [ ] **Step 3: Run full test suite**

```bash
cd /Users/jonhathan.rodas.gt/jr/CPM && npm test
```

Expected: 68/68 PASS.

---

## Out of scope (YAGNI)

- Custom tooltips beyond Chart.js defaults.
- Click-to-drill-down on chart elements.
- PNG/PDF export.
- S-curve with real historical data (would require snapshots).
- Filters (per assignee, per time range).
