<script setup lang="ts">
import type { CpmTask, Project, Task, TimeUnit } from '~/types'
import {
  deriveCalendar,
  intersectsWindow,
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  type CalendarTask,
  type CalendarState,
} from '~/composables/useCalendar'

const props = defineProps<{
  tasks: CpmTask[]
  project: Project | null
  timeUnit: TimeUnit
}>()

const emit = defineEmits<{
  update: [id: string, patch: Partial<Task>]
}>()

const mode = ref<'today' | 'week'>('today')
const today = ref(new Date())
const weekAnchor = ref(startOfWeek(new Date()))

let todayTimer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  todayTimer = setInterval(() => { today.value = new Date() }, 60_000)
})
onUnmounted(() => {
  if (todayTimer) clearInterval(todayTimer)
})

type FilterKey = CalendarState
const activeFilters = ref<Set<FilterKey>>(new Set<FilterKey>(['not_started', 'in_progress', 'completed', 'overdue']))

function toggleFilter(k: FilterKey) {
  const next = new Set(activeFilters.value)
  if (next.has(k)) next.delete(k)
  else next.add(k)
  if (next.size === 0) return
  activeFilters.value = next
}

const allCalendar = computed<CalendarTask[]>(() => {
  if (!props.project) return []
  return deriveCalendar(props.tasks, props.project, today.value)
})

const todayWindow = computed(() => ({
  start: startOfDay(today.value),
  end: endOfDay(today.value),
}))

const weekWindow = computed(() => ({
  start: startOfWeek(weekAnchor.value),
  end: endOfWeek(weekAnchor.value),
}))

const visibleWindow = computed(() => mode.value === 'today' ? todayWindow.value : weekWindow.value)

const visibleCalendar = computed(() => {
  const w = visibleWindow.value
  return allCalendar.value
    .filter(ct => intersectsWindow(ct, w.start, w.end))
    .filter(ct => activeFilters.value.has(ct.state))
})

const todayGroups = computed(() => {
  const overdue = visibleCalendar.value.filter(ct => ct.state === 'overdue')
  const inProgress = visibleCalendar.value.filter(ct => ct.state === 'in_progress')
  const rest = visibleCalendar.value.filter(ct => ct.state === 'not_started' || ct.state === 'completed')
  return { overdue, inProgress, rest }
})

const weekDays = computed(() => {
  const start = weekWindow.value.start
  const out: Date[] = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(start)
    d.setDate(d.getDate() + i)
    out.push(d)
  }
  return out
})

function shiftWeek(weeks: number) {
  const next = new Date(weekAnchor.value)
  next.setDate(next.getDate() + weeks * 7)
  weekAnchor.value = startOfWeek(next)
}

function gotoThisWeek() {
  weekAnchor.value = startOfWeek(new Date())
}

function fmtWeekRange(): string {
  const s = weekWindow.value.start
  const e = new Date(s)
  e.setDate(e.getDate() + 6)
  const fmt = (d: Date) => d.toLocaleDateString('es', { day: '2-digit', month: 'short' })
  return `${fmt(s)} – ${fmt(e)}`
}

function fmtDayHeader(d: Date): string {
  return d.toLocaleDateString('es', { weekday: 'short', day: '2-digit' })
}

function isWeekendCol(d: Date): boolean {
  const dow = d.getDay()
  return dow === 0 || dow === 6
}

const todayInWeek = computed(() => {
  const w = weekWindow.value
  return today.value >= w.start && today.value <= w.end
})

const counts = computed(() => {
  const all = allCalendar.value
  return {
    not_started: all.filter(c => c.state === 'not_started').length,
    in_progress: all.filter(c => c.state === 'in_progress').length,
    completed: all.filter(c => c.state === 'completed').length,
    overdue: all.filter(c => c.state === 'overdue').length,
  }
})

const filterChips: { key: FilterKey; label: string; tone: string }[] = [
  { key: 'not_started', label: 'No iniciadas', tone: 'bg-slate-100 text-slate-700 ring-slate-200' },
  { key: 'in_progress', label: 'En progreso', tone: 'bg-sky-100 text-sky-700 ring-sky-200' },
  { key: 'completed', label: 'Completadas', tone: 'bg-emerald-100 text-emerald-700 ring-emerald-200' },
  { key: 'overdue', label: 'Atrasadas', tone: 'bg-rose-100 text-rose-700 ring-rose-200' },
]

function chipClasses(key: FilterKey, tone: string): string {
  const active = activeFilters.value.has(key)
  if (active) return `${tone} ring-1`
  return 'bg-white text-slate-400 ring-slate-200 ring-1 line-through'
}

function fmtTodayHeader(): string {
  return today.value.toLocaleDateString('es', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
  })
}

function relayUpdate(id: string, patch: Partial<Task>) {
  emit('update', id, patch)
}
</script>

<template>
  <div class="h-full flex flex-col">
    <div class="flex items-center justify-between px-4 py-3 border-b bg-slate-50/60">
      <div class="flex items-center gap-3">
        <div class="inline-flex rounded-lg border bg-white p-1 text-sm">
          <button
            type="button"
            :class="[
              'px-3 py-1 rounded-md flex items-center gap-1 transition-colors',
              mode === 'today' ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-100'
            ]"
            @click="mode = 'today'"
          >
            <UIcon name="i-heroicons-sun" class="w-4 h-4" />
            Hoy
          </button>
          <button
            type="button"
            :class="[
              'px-3 py-1 rounded-md flex items-center gap-1 transition-colors',
              mode === 'week' ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-100'
            ]"
            @click="mode = 'week'"
          >
            <UIcon name="i-heroicons-calendar-days" class="w-4 h-4" />
            Semana
          </button>
        </div>

        <div v-if="mode === 'today'" class="text-sm text-slate-600 capitalize">
          {{ fmtTodayHeader() }}
        </div>
        <div v-else class="flex items-center gap-1">
          <UButton size="xs" color="neutral" variant="ghost" icon="i-heroicons-chevron-left" @click="shiftWeek(-1)" />
          <span class="text-sm text-slate-700 font-medium min-w-[8rem] text-center">{{ fmtWeekRange() }}</span>
          <UButton size="xs" color="neutral" variant="ghost" icon="i-heroicons-chevron-right" @click="shiftWeek(1)" />
          <UButton size="xs" color="neutral" variant="soft" @click="gotoThisWeek">Hoy</UButton>
        </div>
      </div>

      <div class="flex items-center gap-1.5 flex-wrap">
        <button
          v-for="chip in filterChips"
          :key="chip.key"
          type="button"
          class="text-[11px] px-2 py-0.5 rounded-full font-medium transition-opacity"
          :class="chipClasses(chip.key, chip.tone)"
          :aria-pressed="activeFilters.has(chip.key)"
          @click="toggleFilter(chip.key)"
        >
          {{ chip.label }} · {{ counts[chip.key] }}
        </button>
      </div>
    </div>

    <div v-if="!project?.start_date" class="flex-1 flex items-center justify-center p-8">
      <div class="text-center max-w-sm">
        <UIcon name="i-heroicons-calendar" class="w-10 h-10 text-slate-300 mx-auto mb-2" />
        <p class="text-sm text-slate-600">
          Configura una fecha de inicio en el proyecto para ver el calendario.
        </p>
      </div>
    </div>

    <div v-else-if="visibleCalendar.length === 0" class="flex-1 flex items-center justify-center p-8">
      <p class="text-sm text-slate-500">
        No hay tareas en {{ mode === 'today' ? 'el día de hoy' : 'esta semana' }} con los filtros activos.
      </p>
    </div>

    <div v-else-if="mode === 'today'" class="flex-1 overflow-auto p-4 space-y-4">
      <section v-if="todayGroups.overdue.length > 0">
        <h3 class="text-xs font-bold uppercase tracking-wider text-rose-700 mb-2 flex items-center gap-1">
          <UIcon name="i-heroicons-exclamation-triangle" class="w-3.5 h-3.5" />
          Atrasadas · {{ todayGroups.overdue.length }}
        </h3>
        <div class="space-y-2">
          <CpmCalendarRow
            v-for="ct in todayGroups.overdue"
            :key="ct.task.id"
            :ct="ct"
            :window-start="todayWindow.start"
            :window-end="todayWindow.end"
            :show-today="true"
            :today="today"
            :time-unit="timeUnit"
            @update="relayUpdate"
          />
        </div>
      </section>

      <section v-if="todayGroups.inProgress.length > 0">
        <h3 class="text-xs font-bold uppercase tracking-wider text-sky-700 mb-2 flex items-center gap-1">
          <UIcon name="i-heroicons-bolt" class="w-3.5 h-3.5" />
          En progreso · {{ todayGroups.inProgress.length }}
        </h3>
        <div class="space-y-2">
          <CpmCalendarRow
            v-for="ct in todayGroups.inProgress"
            :key="ct.task.id"
            :ct="ct"
            :window-start="todayWindow.start"
            :window-end="todayWindow.end"
            :show-today="true"
            :today="today"
            :time-unit="timeUnit"
            @update="relayUpdate"
          />
        </div>
      </section>

      <section v-if="todayGroups.rest.length > 0">
        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2 flex items-center gap-1">
          <UIcon name="i-heroicons-flag" class="w-3.5 h-3.5" />
          Hoy · {{ todayGroups.rest.length }}
        </h3>
        <div class="space-y-2">
          <CpmCalendarRow
            v-for="ct in todayGroups.rest"
            :key="ct.task.id"
            :ct="ct"
            :window-start="todayWindow.start"
            :window-end="todayWindow.end"
            :show-today="true"
            :today="today"
            :time-unit="timeUnit"
            @update="relayUpdate"
          />
        </div>
      </section>
    </div>

    <div v-else class="flex-1 overflow-auto p-4">
      <div class="grid grid-cols-7 gap-px bg-slate-200 border border-slate-200 rounded-t-lg overflow-hidden mb-1">
        <div
          v-for="d in weekDays"
          :key="d.toISOString()"
          class="bg-white px-2 py-1.5 text-center"
          :class="[
            isWeekendCol(d) ? 'bg-slate-50' : '',
          ]"
        >
          <div class="text-[10px] uppercase tracking-wider text-slate-500 font-medium">
            {{ fmtDayHeader(d) }}
          </div>
          <div
            v-if="todayInWeek && d.toDateString() === today.toDateString()"
            class="text-[10px] text-rose-600 font-bold mt-0.5"
          >
            HOY
          </div>
        </div>
      </div>

      <div class="space-y-2">
        <CpmCalendarRow
          v-for="ct in visibleCalendar"
          :key="ct.task.id"
          :ct="ct"
          :window-start="weekWindow.start"
          :window-end="weekWindow.end"
          :show-today="todayInWeek"
          :today="today"
          :time-unit="timeUnit"
          :compact="true"
          @update="relayUpdate"
        />
      </div>
    </div>
  </div>
</template>
