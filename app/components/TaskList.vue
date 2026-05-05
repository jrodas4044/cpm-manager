<script setup lang="ts">
import { unitShort, unitPlural, offsetToDate, formatRealDate, type Task, type TaskDependency, type CpmTask, type TimeUnit, type TrackingStatus } from '~/types'

const props = defineProps<{
  tasks: CpmTask[]
  dependencies: TaskDependency[]
  totalDuration: number
  plannedTotalDuration?: number
  durationDelta?: number
  timeUnit: TimeUnit
  startDate?: string
}>()

const searchInput = ref<HTMLInputElement | null>(null)
defineExpose({
  focusSearch: () => searchInput.value?.focus(),
})

defineEmits<{
  add: []
  edit: [task: CpmTask]
  delete: [id: string]
}>()

const u = computed(() => unitShort(props.timeUnit))
const uPlural = computed(() => unitPlural(props.timeUnit))

type FilterKey = 'all' | 'critical' | 'in_progress' | 'delayed' | 'completed'
const filter = ref<FilterKey>('all')
const search = ref('')
const expanded = ref<Set<string>>(new Set())

function toggleExpanded(id: string) {
  if (expanded.value.has(id)) expanded.value.delete(id)
  else expanded.value.add(id)
  expanded.value = new Set(expanded.value)
}

const statusConfig: Record<Task['status'], { label: string; dot: string; stripe: string; text: string }> = {
  pending:     { label: 'Pendiente',   dot: 'bg-slate-400',   stripe: 'bg-slate-300',   text: 'text-slate-500' },
  in_progress: { label: 'En progreso', dot: 'bg-sky-500',     stripe: 'bg-sky-500',     text: 'text-sky-700' },
  completed:   { label: 'Completada',  dot: 'bg-emerald-500', stripe: 'bg-emerald-500', text: 'text-emerald-700' },
}

const trackingConfig: Record<TrackingStatus, { label: string; bg: string; text: string; ring: string }> = {
  not_started:    { label: 'Sin iniciar',     bg: 'bg-slate-100',   text: 'text-slate-600',   ring: 'ring-slate-200' },
  on_track:       { label: 'A tiempo',        bg: 'bg-emerald-50',  text: 'text-emerald-700', ring: 'ring-emerald-200' },
  ahead:          { label: 'Adelantado',      bg: 'bg-sky-50',      text: 'text-sky-700',     ring: 'ring-sky-200' },
  minor_delay:    { label: 'Atraso leve',     bg: 'bg-amber-50',    text: 'text-amber-700',   ring: 'ring-amber-200' },
  critical_delay: { label: 'Atraso crítico',  bg: 'bg-rose-50',     text: 'text-rose-700',    ring: 'ring-rose-200' },
  done:           { label: 'Completada',      bg: 'bg-emerald-50',  text: 'text-emerald-700', ring: 'ring-emerald-200' },
}

const counts = computed(() => ({
  all: props.tasks.length,
  critical: props.tasks.filter(t => t.isCritical).length,
  in_progress: props.tasks.filter(t => t.status === 'in_progress').length,
  delayed: props.tasks.filter(t => t.trackingStatus === 'minor_delay' || t.trackingStatus === 'critical_delay').length,
  completed: props.tasks.filter(t => t.status === 'completed').length,
}))

const filterTabs = computed(() => [
  { key: 'all' as FilterKey, label: 'Todas', count: counts.value.all },
  { key: 'critical' as FilterKey, label: 'Críticas', count: counts.value.critical },
  { key: 'in_progress' as FilterKey, label: 'En curso', count: counts.value.in_progress },
  { key: 'delayed' as FilterKey, label: 'Atrasadas', count: counts.value.delayed },
  { key: 'completed' as FilterKey, label: 'Completadas', count: counts.value.completed },
])

const visibleTasks = computed(() => {
  let list = props.tasks
  if (filter.value === 'critical') list = list.filter(t => t.isCritical)
  else if (filter.value === 'in_progress') list = list.filter(t => t.status === 'in_progress')
  else if (filter.value === 'delayed') list = list.filter(t => t.trackingStatus === 'minor_delay' || t.trackingStatus === 'critical_delay')
  else if (filter.value === 'completed') list = list.filter(t => t.status === 'completed')
  const q = search.value.trim().toLowerCase()
  if (q) list = list.filter(t => t.name.toLowerCase().includes(q) || (t.assignee ?? '').toLowerCase().includes(q))
  return list
})

function predecessorNames(taskId: string): string[] {
  return props.dependencies
    .filter(d => d.task_id === taskId)
    .map(d => props.tasks.find(t => t.id === d.depends_on_id)?.name ?? '?')
}

function initials(name: string): string {
  return name.trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase()
}

function fmt(n: number): string {
  return Number.isInteger(n) ? n.toString() : n.toFixed(2)
}

/**
 * Format a slack/duration value with a unit-aware rendering:
 * when the project unit is 'hours' and the value exceeds 24h, display as
 * calendar days (e.g., 286.67h → "11.9d") for readability. Otherwise use
 * the project's unit verbatim.
 */
function fmtSlack(value: number): string {
  if (props.timeUnit === 'hours' && Math.abs(value) >= 24) {
    return `${(value / 24).toFixed(1)}d`
  }
  return `${fmt(value)}${u.value}`
}

/**
 * Long-form for tooltip: "286.67h ≈ 11.9d" when conversion applies.
 */
function fmtSlackLong(value: number): string {
  if (props.timeUnit === 'hours' && Math.abs(value) >= 24) {
    return `${fmt(value)}${u.value} ≈ ${(value / 24).toFixed(1)}d`
  }
  return `${fmt(value)}${u.value}`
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
</script>

<template>
  <div class="flex flex-col h-full -mx-1 -my-1">
    <div class="px-1 pt-1 pb-2 border-b border-slate-200/70">
      <div class="flex items-center justify-between mb-2">
        <div class="flex items-center gap-1.5">
          <h2 class="font-bold text-slate-900 tracking-tight text-sm">Tareas</h2>
          <span class="inline-flex items-center justify-center min-w-[1.25rem] h-4 px-1 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
            {{ tasks.length }}
          </span>
        </div>
        <UButton icon="i-heroicons-plus" size="xs" color="primary" @click="$emit('add')">
          Nueva
        </UButton>
      </div>

      <div class="relative mb-1.5">
        <UIcon name="i-heroicons-magnifying-glass" class="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
        <input
          ref="searchInput"
          v-model="search"
          type="text"
          placeholder="Buscar…"
          class="w-full pl-7 pr-2 py-1 text-xs rounded-md bg-slate-50 border border-slate-200 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-emerald-400 focus:ring-1 focus:ring-emerald-100 transition"
        />
      </div>


      <div class="flex items-center gap-1">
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
                  : tab.key === 'completed'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-900 text-white'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          ]"
          @click="filter = tab.key"
        >
          {{ tab.label }}
          <span :class="['inline-flex items-center justify-center min-w-[0.875rem] h-3 px-0.5 rounded text-[9px] font-bold', filter === tab.key ? 'bg-white/20 text-white' : 'bg-white text-slate-500']">{{ tab.count }}</span>
        </button>
      </div>
    </div>

    <div v-if="tasks.length === 0" class="flex-1 flex flex-col items-center justify-center text-center px-4 py-8">
      <div class="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mb-2">
        <UIcon name="i-heroicons-rectangle-stack" class="w-5 h-5 text-slate-400" />
      </div>
      <p class="text-xs font-medium text-slate-700 mb-2">Sin tareas</p>
      <UButton icon="i-heroicons-plus" size="xs" @click="$emit('add')">
        Agregar
      </UButton>
    </div>

    <div v-else-if="visibleTasks.length === 0" class="flex-1 flex items-center justify-center text-[11px] text-slate-400 px-4 text-center">
      Sin coincidencias
    </div>

    <div v-else class="flex flex-col flex-1 min-h-0">
      <div class="flex items-center justify-end pr-1.5 pb-1 mb-0.5 border-b border-slate-200/70">
        <div class="grid grid-cols-2 gap-1 w-[150px] text-[9px] uppercase tracking-wider font-semibold text-slate-400">
          <div class="flex items-center justify-center gap-1">
            <UIcon name="i-heroicons-clock" class="w-2.5 h-2.5" />
            Trabajo
          </div>
          <div class="flex items-center justify-center gap-1">
            <UIcon name="i-heroicons-arrows-pointing-out" class="w-2.5 h-2.5" />
            Margen
          </div>
        </div>
      </div>

      <div class="space-y-1 overflow-y-auto flex-1 py-1.5 px-0.5 -mx-0.5">
      <div
        v-for="task in visibleTasks"
        :key="task.id"
        :class="[
          'group relative rounded-lg bg-white overflow-hidden transition-all',
          task.isCritical
            ? 'ring-1 ring-rose-200 hover:ring-rose-300'
            : task.isNearCritical
              ? 'ring-1 ring-amber-200 hover:ring-amber-300'
              : 'ring-1 ring-slate-200 hover:ring-slate-300 hover:shadow-sm'
        ]"
      >
        <div :class="['absolute left-0 top-0 bottom-0 w-0.5', task.isCritical ? 'bg-rose-500' : task.isNearCritical ? 'bg-amber-500' : statusConfig[task.status].stripe]" />

        <button
          type="button"
          class="w-full text-left pl-2.5 pr-1.5 py-1.5 flex items-center gap-1.5"
          @click="toggleExpanded(task.id)"
        >
          <span :class="['w-1.5 h-1.5 rounded-full flex-shrink-0', task.isCritical ? 'bg-rose-500' : statusConfig[task.status].dot]" />

          <span :class="['font-semibold text-xs truncate flex-1 min-w-0', task.isCritical ? 'text-rose-900' : 'text-slate-800']">
            {{ task.name }}
          </span>

          <span class="w-3 flex-shrink-0 inline-flex justify-center">
            <UIcon v-if="task.isCritical" name="i-heroicons-fire" class="w-3 h-3 text-rose-500" />
          </span>

          <div class="grid grid-cols-2 gap-1 flex-shrink-0 w-[150px]">
            <div
              class="flex items-center justify-center gap-1 px-1.5 py-1 rounded bg-slate-50 ring-1 ring-slate-100"
              :title="`Tiempo de trabajo: ${fmt(task.duration)}${u}`"
            >
              <UIcon name="i-heroicons-clock" class="w-2.5 h-2.5 text-slate-400 flex-shrink-0" />
              <span class="font-mono text-[11px] font-bold text-slate-700 tabular-nums leading-none">
                {{ fmt(task.duration) }}{{ u }}
              </span>
            </div>
            <div
              :class="[
                'flex items-center justify-center gap-1 px-1.5 py-1 rounded ring-1',
                task.isCritical ? 'bg-rose-50 ring-rose-200'
                  : task.isNearCritical ? 'bg-amber-50 ring-amber-200'
                  : 'bg-emerald-50 ring-emerald-200'
              ]"
              :title="`Margen disponible: ${fmtSlackLong(task.slack)} (sin afectar el cronograma) · Margen libre: ${fmtSlackLong(task.freeSlack)} (sin afectar la siguiente tarea)`"
            >
              <UIcon
                name="i-heroicons-arrows-pointing-out"
                :class="['w-2.5 h-2.5 flex-shrink-0', task.isCritical ? 'text-rose-500' : task.isNearCritical ? 'text-amber-600' : 'text-emerald-600']"
              />
              <span :class="['font-mono text-[11px] font-bold tabular-nums leading-none', task.isCritical ? 'text-rose-700' : task.isNearCritical ? 'text-amber-700' : 'text-emerald-700']">
                {{ fmtSlack(task.slack) }}
              </span>
            </div>
          </div>

          <UIcon
            :name="expanded.has(task.id) ? 'i-heroicons-chevron-up' : 'i-heroicons-chevron-down'"
            class="w-3 h-3 text-slate-400 flex-shrink-0"
          />
        </button>

        <div v-if="task.progress > 0" class="h-0.5 bg-slate-100 relative overflow-hidden mx-2.5">
          <div class="absolute inset-y-0 left-0 bg-emerald-500" :style="{ width: `${task.progress}%` }" />
        </div>

        <div v-if="expanded.has(task.id)" class="pl-2.5 pr-2 pb-2 border-t border-slate-100 pt-1.5 space-y-1.5">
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

          <div class="flex items-center gap-2 text-[10px] text-slate-500">
            <span class="font-mono text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
              <span class="text-emerald-600">{{ task.optimistic_duration }}</span>·<span class="font-bold">{{ task.most_likely_duration }}</span>·<span class="text-rose-600">{{ task.pessimistic_duration }}</span>
            </span>
            <div v-if="task.assignee" class="flex items-center gap-1 min-w-0 flex-1">
              <span class="inline-flex items-center justify-center w-4 h-4 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white text-[8px] font-bold flex-shrink-0">
                {{ initials(task.assignee) }}
              </span>
              <span class="truncate">{{ task.assignee }}</span>
            </div>
          </div>

          <div v-if="task.progress > 0" class="flex items-center gap-1.5 text-[10px]">
            <span class="text-slate-400 uppercase tracking-wider font-semibold w-12">Progreso</span>
            <div class="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full bg-gradient-to-r from-emerald-400 to-emerald-600" :style="{ width: `${task.progress}%` }" />
            </div>
            <span class="font-mono font-bold text-emerald-700 tabular-nums w-9 text-right">{{ task.progress }}%</span>
          </div>

          <div v-if="startDate" class="flex items-center gap-1.5 text-[10px] text-slate-500">
            <UIcon name="i-heroicons-calendar-days" class="w-2.5 h-2.5 text-slate-400 flex-shrink-0" />
            <span class="font-mono">
              {{ formatRealDate(offsetToDate(startDate, task.es, timeUnit), timeUnit) }}
              <span class="text-slate-300 mx-0.5">→</span>
              {{ formatRealDate(offsetToDate(startDate, task.ef, timeUnit), timeUnit) }}
            </span>
          </div>

          <div class="grid grid-cols-2 gap-1.5 text-[10px]">
            <div class="px-1.5 py-1 rounded bg-slate-50 ring-1 ring-slate-100" title="Holgura libre: cuánto puede retrasarse sin afectar a las tareas siguientes">
              <div class="text-[9px] text-slate-400 font-semibold uppercase tracking-wider">Holg. libre</div>
              <div class="font-mono font-bold text-slate-700 tabular-nums">{{ fmtSlack(task.freeSlack) }}</div>
            </div>
            <div v-if="task.stdDev > 0" class="px-1.5 py-1 rounded bg-slate-50 ring-1 ring-slate-100" title="Desviación estándar PERT (incertidumbre)">
              <div class="text-[9px] text-slate-400 font-semibold uppercase tracking-wider">σ PERT</div>
              <div class="font-mono font-bold text-slate-700 tabular-nums">±{{ task.stdDev.toFixed(2) }}{{ u }}</div>
            </div>
          </div>

          <div v-if="predecessorNames(task.id).length > 0" class="flex items-start gap-1 text-[10px]">
            <UIcon name="i-heroicons-link" class="w-2.5 h-2.5 text-slate-400 mt-0.5 flex-shrink-0" />
            <div class="flex flex-wrap gap-0.5 min-w-0">
              <span v-for="name in predecessorNames(task.id)" :key="name" class="inline-flex items-center px-1 py-0 rounded bg-slate-100 text-slate-600 font-medium text-[10px]">
                {{ name }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>

    <div v-if="tasks.length > 0" class="mt-1.5 pt-2 border-t border-slate-200/70 flex items-center gap-2">
      <div class="flex-1 rounded-md bg-slate-50 ring-1 ring-slate-200 px-2 py-1 flex items-center justify-between">
        <span class="text-[9px] text-slate-500 font-semibold uppercase tracking-wider">Total</span>
        <span class="font-mono font-bold text-xs text-slate-900 tabular-nums" :title="`${totalDuration.toFixed(1)} ${uPlural}`">
          <template v-if="timeUnit === 'hours' && totalDuration >= 24">
            {{ (totalDuration / 24).toFixed(1) }}<span class="text-[9px] text-slate-400 ml-0.5">días</span>
          </template>
          <template v-else>
            {{ totalDuration.toFixed(1) }}<span class="text-[9px] text-slate-400 ml-0.5">{{ uPlural }}</span>
          </template>
        </span>
      </div>
      <div :class="['flex-1 rounded-md ring-1 px-2 py-1 flex items-center justify-between', counts.critical > 0 ? 'bg-rose-50 ring-rose-200' : 'bg-slate-50 ring-slate-200']">
        <span :class="['text-[9px] font-semibold uppercase tracking-wider flex items-center gap-1', counts.critical > 0 ? 'text-rose-600' : 'text-slate-500']">
          <UIcon name="i-heroicons-fire" class="w-2.5 h-2.5" />
          Críticas
        </span>
        <span :class="['font-mono font-bold text-xs tabular-nums', counts.critical > 0 ? 'text-rose-700' : 'text-slate-900']">
          {{ counts.critical }}<span class="text-[9px] opacity-60 ml-0.5">/{{ counts.all }}</span>
        </span>
      </div>
      <div
        v-if="(durationDelta ?? 0) !== 0"
        :class="['flex-1 rounded-md ring-1 px-2 py-1 flex items-center justify-between', (durationDelta ?? 0) > 0 ? 'bg-rose-50 ring-rose-200' : 'bg-emerald-50 ring-emerald-200']"
      >
        <span :class="['text-[9px] font-semibold uppercase tracking-wider', (durationDelta ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-600']">
          Δ Proyecto
        </span>
        <span :class="['font-mono font-bold text-xs tabular-nums', (durationDelta ?? 0) > 0 ? 'text-rose-700' : 'text-emerald-700']">
          {{ (durationDelta ?? 0) > 0 ? '+' : '' }}{{ (durationDelta ?? 0).toFixed(1) }}<span class="text-[9px] opacity-60 ml-0.5">{{ u }}</span>
        </span>
      </div>
    </div>
  </div>
</template>
