<script setup lang="ts">
import { unitShort, offsetToDate, formatRealDate, parseISODate, unitsBetween, type CpmTask, type TimeUnit } from '~/types'

const props = defineProps<{
  tasks: CpmTask[]
  totalDuration: number
  timeUnit: TimeUnit
  startDate?: string
}>()

const u = computed(() => unitShort(props.timeUnit))

type ZoomKey = 'day' | 'week' | 'biweek' | 'month'
type GroupBy = 'week' | 'biweek' | 'month'

interface ZoomConfig {
  label: string
  pxPerDay: number
  groupBy: GroupBy | null   // null = no top banner row
  showDayLabels: boolean    // whether the bottom row shows per-day text
  dayLabel: 'full' | 'initial' | 'number' | 'none'
  gridStep: number
}

const zoomConfigs: Record<ZoomKey, ZoomConfig> = {
  day: {
    label: 'Día',
    pxPerDay: 40,
    groupBy: null,
    showDayLabels: true,
    dayLabel: 'full',
    gridStep: 1,
  },
  week: {
    label: 'Semana',
    pxPerDay: 30,
    groupBy: 'week',
    showDayLabels: true,
    dayLabel: 'initial',
    gridStep: 1,
  },
  biweek: {
    label: '2 semanas',
    pxPerDay: 15,
    groupBy: 'biweek',
    showDayLabels: true,
    dayLabel: 'number',
    gridStep: 1,
  },
  month: {
    label: 'Mes',
    pxPerDay: 6,
    groupBy: 'month',
    showDayLabels: false,
    dayLabel: 'none',
    gridStep: 7,
  },
}

const zoom = ref<ZoomKey>('day')
const cfg = computed(() => zoomConfigs[zoom.value])

// Anchor date for the visible window in week/biweek/month zooms. Defaults to
// today; previous/next navigation shifts it. Day zoom ignores this.
const windowAnchor = ref<Date>(startOfLocalDay(new Date()))

const HEADER_HEIGHT_SINGLE = 36
const HEADER_HEIGHT_DOUBLE = 56

const ROW_HEIGHT = 36
const LABEL_WIDTH = 180

// Track the scrollable container width so we can stretch a short timeline to
// fill the available horizontal space, while still allowing horizontal scroll
// for long projects (the configured `pxPerDay` acts as a minimum).
const scrollerEl = ref<HTMLElement | null>(null)
const containerWidth = ref(0)
let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  if (scrollerEl.value) {
    containerWidth.value = scrollerEl.value.clientWidth
    resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        containerWidth.value = entry.contentRect.width
      }
    })
    resizeObserver.observe(scrollerEl.value)
  }
})
onUnmounted(() => resizeObserver?.disconnect())

const pxPerDay = computed(() => {
  const base = cfg.value.pxPerDay
  if (containerWidth.value <= 0) return base
  const available = Math.max(0, containerWidth.value - LABEL_WIDTH - 32)
  if (available <= 0) return base
  // Use the visible-window day count when in zoom modes that filter to a
  // window, so the timeline always fills the available width exactly.
  let days: number
  if (zoom.value === 'day') {
    days = Math.max(1, Math.ceil(unitsToDays(props.totalDuration, props.timeUnit)))
  }
  else if (zoom.value === 'week') days = 7
  else if (zoom.value === 'biweek') days = 14
  else days = 30
  const fitted = available / days
  return Math.max(base, fitted)
})

// The Gantt axis is always rendered in calendar days regardless of the project
// `time_unit`. Tasks measured in hours occupy a fraction of a day so several
// short tasks remain visible inside the same column.
function unitsToDays(value: number, unit: TimeUnit): number {
  if (unit === 'hours') return value / 24
  if (unit === 'weeks') return value * 7
  return value
}

const totalDays = computed(() =>
  Math.max(1, Math.ceil(unitsToDays(props.totalDuration, props.timeUnit))),
)

// Visible window in days. Day zoom shows the whole project. Other zooms show a
// fixed window (week=7, biweek=14, month=days-in-month) anchored on
// `windowAnchor`. The window may extend before/after the project; tasks
// outside it are filtered out.
interface ViewWindow {
  // Day offset from the project start. Can be negative or > totalDays.
  startOffset: number
  days: number
  // Anchor reference date for label formatting.
  startDate: Date | null
}

const viewWindow = computed<ViewWindow>(() => {
  const total = totalDays.value
  const projStart = startDateObj.value
  if (zoom.value === 'day') {
    return {
      startOffset: 0,
      days: total,
      startDate: projStart,
    }
  }
  if (!projStart) {
    return { startOffset: 0, days: total, startDate: null }
  }

  const anchor = windowAnchor.value
  let winStart: Date
  let winDays: number

  if (zoom.value === 'week' || zoom.value === 'biweek') {
    const dow = (anchor.getDay() + 6) % 7  // 0 = Mon
    winStart = addDays(anchor, -dow)
    winDays = zoom.value === 'biweek' ? 14 : 7
  }
  else {
    // month
    winStart = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
    winDays = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()
  }

  const startOffset = Math.round(
    (winStart.getTime() - startOfLocalDay(projStart).getTime()) / 86_400_000,
  )
  return { startOffset, days: winDays, startDate: winStart }
})

const sortedTasks = computed(() => {
  const base = [...props.tasks].sort((a, b) => a.es - b.es || a.name.localeCompare(b.name))
  if (zoom.value === 'day') return base
  // Filter to tasks whose [es, ef] in days intersects the window.
  const w = viewWindow.value
  const winEnd = w.startOffset + w.days
  return base.filter(t => {
    const startDays = unitsToDays(t.es, props.timeUnit)
    const endDays = startDays + Math.max(0, unitsToDays(t.duration, props.timeUnit))
    return endDays > w.startOffset && startDays < winEnd
  })
})

const timelineWidth = computed(() => viewWindow.value.days * pxPerDay.value)

const startDateObj = computed(() => parseISODate(props.startDate))

interface DayCell {
  // Position within the visible window (0-based). Used for layout.
  windowOffset: number
  date: Date | null
  isWeekend: boolean
  isToday: boolean
}

const dayCells = computed<DayCell[]>(() => {
  const cells: DayCell[] = []
  const projStart = startDateObj.value
  const todayKey = startOfLocalDay(new Date()).getTime()
  const w = viewWindow.value
  for (let i = 0; i < w.days; i++) {
    const projOffset = w.startOffset + i
    const date = projStart ? addDays(projStart, projOffset) : null
    const dow = date ? date.getDay() : -1
    cells.push({
      windowOffset: i,
      date,
      isWeekend: dow === 0 || dow === 6,
      isToday: date ? startOfLocalDay(date).getTime() === todayKey : false,
    })
  }
  return cells
})

interface Group {
  // Position within the visible window (0-based) for layout.
  windowOffset: number
  widthDays: number
  label: string
}

const groups = computed<Group[]>(() => {
  const groupBy = cfg.value.groupBy
  if (!groupBy) return []
  const w = viewWindow.value
  if (!w.startDate) return []
  if (zoom.value === 'biweek') {
    return [
      { windowOffset: 0, widthDays: 7, label: formatGroupLabel(w.startDate, 'week', 7) },
      { windowOffset: 7, widthDays: 7, label: formatGroupLabel(addDays(w.startDate, 7), 'week', 7) },
    ]
  }
  return [
    { windowOffset: 0, widthDays: w.days, label: formatGroupLabel(w.startDate, groupBy, w.days) },
  ]
})

function formatGroupLabel(date: Date, kind: GroupBy, span: number): string {
  if (kind === 'month') {
    return date.toLocaleDateString('es', { month: 'long', year: 'numeric' })
      .replace(/^./, c => c.toUpperCase())
  }
  // week or biweek: range "4 – 10 may"
  const end = addDays(date, span - 1)
  const sameMonth = date.getMonth() === end.getMonth()
  const fmtShort = (d: Date) => d.toLocaleDateString('es', { day: '2-digit' })
  const fmtFull = (d: Date) => d.toLocaleDateString('es', { day: '2-digit', month: 'short' })
  if (sameMonth) {
    return `${fmtShort(date)} – ${fmtFull(end)}`
  }
  return `${fmtFull(date)} – ${fmtFull(end)}`
}

function startOfLocalDay(d: Date): Date {
  const r = new Date(d)
  r.setHours(0, 0, 0, 0)
  return r
}

function addDays(base: Date, days: number): Date {
  const r = new Date(base)
  r.setDate(r.getDate() + days)
  return r
}

function dayLabel(cell: DayCell): string {
  const mode = cfg.value.dayLabel
  if (mode === 'none' || !cell.date) return ''
  if (mode === 'initial') {
    return ['L', 'M', 'M', 'J', 'V', 'S', 'D'][((cell.date.getDay() + 6) % 7)] ?? ''
  }
  if (mode === 'number') {
    return String(cell.date.getDate())
  }
  // full
  return cell.date.toLocaleDateString('es', { weekday: 'short', day: '2-digit' })
}

const gridMarkers = computed(() => {
  const step = cfg.value.gridStep
  const markers: number[] = []
  for (let i = 0; i <= viewWindow.value.days; i += step) markers.push(i)
  return markers
})

// Minimum visible width for any task bar so short tasks (e.g. a 4-hour task in
// an hours-based project) remain readable across all zoom levels.
const MIN_BAR_WIDTH = 28

// In zoomed-out modes (week/biweek/month) tasks snap to whole calendar days so
// a short task occupies its full day cell. In day mode they keep their exact
// hour-fraction width.
function snapToDays(start: number, span: number): { start: number; span: number } {
  if (zoom.value === 'day') return { start, span }
  const startDay = Math.floor(start)
  const endDay = Math.max(startDay + 1, Math.ceil(start + span))
  return { start: startDay, span: endDay - startDay }
}

function barLeft(es: number): number {
  const startDays = unitsToDays(es, props.timeUnit)
  const startSnapped = zoom.value === 'day' ? startDays : Math.floor(startDays)
  return (startSnapped - viewWindow.value.startOffset) * pxPerDay.value
}

function barWidth(duration: number, es?: number): number {
  if (zoom.value === 'day' || es === undefined) {
    return Math.max(MIN_BAR_WIDTH, unitsToDays(duration, props.timeUnit) * pxPerDay.value)
  }
  const startDays = unitsToDays(es, props.timeUnit)
  const durDays = unitsToDays(duration, props.timeUnit)
  const { span } = snapToDays(startDays, durDays)
  return Math.max(MIN_BAR_WIDTH, span * pxPerDay.value)
}

// "Today" offset relative to the visible window's left edge, in days.
// Null if start_date missing or today outside the window.
const todayOffset = computed<number | null>(() => {
  const start = parseISODate(props.startDate)
  if (!start) return null
  const offsetDays = unitsBetween(new Date(), start, 'days')
  const w = viewWindow.value
  if (offsetDays < w.startOffset || offsetDays > w.startOffset + w.days) return null
  return offsetDays - w.startOffset
})

const zoomKeys: ZoomKey[] = ['day', 'week', 'biweek', 'month']

function shiftWindow(direction: -1 | 1) {
  const anchor = windowAnchor.value
  if (zoom.value === 'week') {
    windowAnchor.value = addDays(anchor, 7 * direction)
  }
  else if (zoom.value === 'biweek') {
    windowAnchor.value = addDays(anchor, 14 * direction)
  }
  else if (zoom.value === 'month') {
    windowAnchor.value = new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1)
  }
}

function gotoToday() {
  windowAnchor.value = startOfLocalDay(new Date())
}

const windowLabel = computed(() => {
  const w = viewWindow.value
  if (zoom.value === 'day' || !w.startDate) return ''
  if (zoom.value === 'month') {
    return w.startDate.toLocaleDateString('es', { month: 'long', year: 'numeric' })
      .replace(/^./, c => c.toUpperCase())
  }
  const end = addDays(w.startDate, w.days - 1)
  const fmt = (d: Date) => d.toLocaleDateString('es', { day: '2-digit', month: 'short' })
  return `${fmt(w.startDate)} – ${fmt(end)}`
})
</script>

<template>
  <div class="w-full h-full flex flex-col bg-white">
    <div class="flex items-center justify-between gap-2 px-3 py-2 border-b bg-slate-50/70 sticky top-0 z-30 flex-shrink-0 flex-wrap">
      <div v-if="zoom !== 'day'" class="flex items-center gap-1">
        <UButton size="xs" color="neutral" variant="ghost" icon="i-heroicons-chevron-left" @click="shiftWindow(-1)" />
        <span class="text-sm text-slate-700 font-medium min-w-[8rem] text-center">{{ windowLabel }}</span>
        <UButton size="xs" color="neutral" variant="ghost" icon="i-heroicons-chevron-right" @click="shiftWindow(1)" />
        <UButton size="xs" color="neutral" variant="soft" @click="gotoToday">Hoy</UButton>
      </div>
      <div v-else />

      <div class="flex items-center gap-2 ml-auto">
      <span class="text-[11px] text-slate-500 font-medium">Vista</span>
      <div class="inline-flex rounded-lg border bg-white p-0.5 text-xs">
        <button
          v-for="z in zoomKeys"
          :key="z"
          type="button"
          :aria-pressed="zoom === z"
          :class="[
            'px-2.5 py-1 rounded-md transition-colors',
            zoom === z ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-100',
          ]"
          @click="zoom = z"
        >
          {{ zoomConfigs[z].label }}
        </button>
      </div>
      </div>
    </div>

    <div ref="scrollerEl" class="flex-1 overflow-auto">
    <div v-if="tasks.length === 0" class="flex items-center justify-center h-full text-slate-400 text-sm">
      Agrega tareas para ver el diagrama de Gantt
    </div>

    <div v-else class="relative" :style="{ width: `${LABEL_WIDTH + timelineWidth + 32}px` }">
      <div
        v-if="todayOffset !== null"
        class="absolute z-20 border-l-2 border-dashed border-slate-500 pointer-events-none"
        :style="{
          left: `${LABEL_WIDTH + todayOffset * pxPerDay}px`,
          top: `${groups.length > 0 ? HEADER_HEIGHT_DOUBLE : HEADER_HEIGHT_SINGLE}px`,
          bottom: '48px',
        }"
      />
      <div
        class="sticky top-0 z-10 flex bg-slate-50 border-b border-slate-200 text-xs text-slate-600"
        :style="{ height: `${groups.length > 0 ? HEADER_HEIGHT_DOUBLE : HEADER_HEIGHT_SINGLE}px` }"
      >
        <div
          class="flex items-center px-3 font-semibold border-r border-slate-200 bg-slate-100"
          :style="{ width: `${LABEL_WIDTH}px`, minWidth: `${LABEL_WIDTH}px` }"
        >
          Tarea
        </div>
        <div class="relative" :style="{ width: `${timelineWidth}px` }">
          <!-- Group banner row -->
          <template v-if="groups.length > 0">
            <div
              v-for="g in groups"
              :key="`g-${g.windowOffset}`"
              class="absolute top-0 flex items-center justify-center text-[10px] font-semibold text-slate-700 bg-slate-100/70 border-r border-slate-200 truncate px-1"
              :style="{
                left: `${g.windowOffset * pxPerDay}px`,
                width: `${g.widthDays * pxPerDay}px`,
                height: `${HEADER_HEIGHT_DOUBLE - HEADER_HEIGHT_SINGLE + 4}px`,
              }"
            >
              {{ g.label }}
            </div>
          </template>

          <!-- Day labels row (or single row if no groups) -->
          <template v-if="cfg.showDayLabels">
            <div
              v-for="cell in dayCells"
              :key="`d-${cell.windowOffset}`"
              class="absolute flex items-center justify-center text-[10px] border-l border-slate-200"
              :class="[
                cell.isWeekend ? 'bg-slate-100/60 text-slate-400' : 'text-slate-600',
                cell.isToday ? 'bg-rose-50 text-rose-700 font-bold' : '',
              ]"
              :style="{
                left: `${cell.windowOffset * pxPerDay}px`,
                width: `${pxPerDay}px`,
                top: `${groups.length > 0 ? HEADER_HEIGHT_DOUBLE - HEADER_HEIGHT_SINGLE + 4 : 0}px`,
                bottom: 0,
              }"
            >
              <span class="truncate px-0.5 leading-none">{{ dayLabel(cell) }}</span>
            </div>
          </template>
          <template v-else>
            <!-- Month zoom: subtle week ticks at the bottom -->
            <div
              v-for="d in gridMarkers"
              :key="`tick-${d}`"
              class="absolute top-1/2 bottom-0 border-l border-slate-200"
              :style="{ left: `${d * pxPerDay}px` }"
            />
          </template>
        </div>
      </div>

      <div
        v-for="task in sortedTasks"
        :key="task.id"
        class="flex border-b border-slate-100 hover:bg-slate-50"
        :style="{ height: `${ROW_HEIGHT}px` }"
      >
        <div
          class="flex items-center px-3 text-sm border-r border-slate-200 truncate"
          :style="{ width: `${LABEL_WIDTH}px`, minWidth: `${LABEL_WIDTH}px` }"
        >
          <span :class="['w-2 h-2 rounded-full mr-2 flex-shrink-0', task.isCritical ? 'bg-rose-500' : task.isNearCritical ? 'bg-amber-500' : 'bg-slate-300']" />
          <span class="truncate">{{ task.name }}</span>
        </div>
        <div class="relative" :style="{ width: `${timelineWidth}px` }">
          <template v-if="cfg.showDayLabels">
            <div
              v-for="cell in dayCells"
              :key="`bg-${task.id}-${cell.windowOffset}`"
              class="absolute top-0 bottom-0 border-l border-slate-100"
              :class="cell.isWeekend ? 'bg-slate-50/70' : ''"
              :style="{ left: `${cell.windowOffset * pxPerDay}px`, width: `${pxPerDay}px` }"
            />
          </template>
          <template v-else>
            <div
              v-for="d in gridMarkers"
              :key="`grid-${task.id}-${d}`"
              class="absolute top-0 bottom-0 border-l border-slate-100"
              :style="{ left: `${d * pxPerDay}px` }"
            />
          </template>

          <div
            v-if="task.slack > 0"
            class="absolute rounded border border-dashed top-1/2 -translate-y-1/2 border-slate-300 z-10"
            :style="{
              left: `${barLeft(task.es)}px`,
              width: `${barWidth(task.lf - task.es, task.es)}px`,
              height: '8px',
            }"
          />

          <div
            v-if="task.plannedDuration !== task.duration || task.plannedEs !== task.es"
            class="absolute rounded top-1/2 -translate-y-1/2 border border-dashed border-slate-400 bg-slate-300/60"
            :style="{
              left: `${barLeft(task.plannedEs)}px`,
              width: `${barWidth(task.plannedDuration, task.plannedEs)}px`,
              height: '20px',
            }"
            :title="`Plan: ${task.plannedDuration.toFixed(2)}${u} (ES ${task.plannedEs.toFixed(1)})`"
          />

          <div
            class="absolute rounded top-1/2 -translate-y-1/2 flex items-center px-2 text-[10px] font-medium text-white shadow-sm overflow-hidden z-20"
            :class="task.isCritical ? 'bg-rose-500' : task.isNearCritical ? 'bg-amber-500' : 'bg-sky-500'"
            :style="{
              left: `${barLeft(task.es)}px`,
              width: `${barWidth(task.duration, task.es)}px`,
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
        </div>
      </div>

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
          <span class="w-3 h-3 rounded inline-block bg-slate-300/60 border border-dashed border-slate-400" />
          <span>Plan original</span>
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
    </div>
    </div>
  </div>
</template>
