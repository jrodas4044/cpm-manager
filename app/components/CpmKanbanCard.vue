<script setup lang="ts">
import { type CpmTask, type TimeUnit, type TrackingStatus, offsetToDate, parseISODate } from '~/types'
import { fmtDurationShort } from '~/lib/durationFmt'

const props = defineProps<{
  task: CpmTask
  timeUnit: TimeUnit
  startDate?: string
}>()

const emit = defineEmits<{
  edit: [task: CpmTask]
  dragstart: [taskId: string]
  requestMove: [taskId: string]
}>()

function onMoveClick(e: MouseEvent) {
  e.stopPropagation()
  emit('requestMove', props.task.id)
}

function onCardKeydown(e: KeyboardEvent) {
  // M = open move menu (keyboard alternative to drag)
  if (e.key === 'm' || e.key === 'M') {
    e.preventDefault()
    emit('requestMove', props.task.id)
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    emit('edit', props.task)
  }
}

function initials(name: string | undefined | null): string {
  if (!name) return ''
  return name.trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase()
}

function fmtDate(d: Date | null): string {
  if (!d) return ''
  return d.toLocaleDateString('es', { day: '2-digit', month: 'short' })
}

const plannedStart = computed(() => {
  const manual = parseISODate(props.task.start_date)
  if (manual) return manual
  if (!props.startDate) return null
  return offsetToDate(props.startDate, props.task.es, props.timeUnit)
})

const plannedEnd = computed(() => {
  if (!plannedStart.value) return null
  const d = new Date(plannedStart.value)
  const offset = props.task.plannedDuration ?? props.task.duration
  if (props.timeUnit === 'hours') d.setHours(d.getHours() + offset)
  else if (props.timeUnit === 'weeks') d.setDate(d.getDate() + offset * 7)
  else d.setDate(d.getDate() + offset)
  return d
})

const actualStart = computed(() => parseISODate(props.task.actual_start))
const actualFinish = computed(() => parseISODate(props.task.actual_finish))

const isOverdue = computed(() =>
  props.task.trackingStatus === 'minor_delay' || props.task.trackingStatus === 'critical_delay',
)

const trackingChip: Record<TrackingStatus, { label: string; bg: string; text: string }> = {
  not_started:    { label: 'Sin iniciar',    bg: 'bg-slate-100',  text: 'text-slate-600' },
  on_track:       { label: 'A tiempo',       bg: 'bg-emerald-50', text: 'text-emerald-700' },
  ahead:          { label: 'Adelantada',     bg: 'bg-sky-50',     text: 'text-sky-700' },
  minor_delay:    { label: 'Atraso leve',    bg: 'bg-amber-50',   text: 'text-amber-700' },
  critical_delay: { label: 'Atraso crítico', bg: 'bg-rose-50',    text: 'text-rose-700' },
  done:           { label: 'Completada',     bg: 'bg-emerald-50', text: 'text-emerald-700' },
}

const progressColor = computed(() => {
  switch (props.task.trackingStatus) {
    case 'on_track':       return 'bg-emerald-500'
    case 'ahead':          return 'bg-sky-500'
    case 'minor_delay':    return 'bg-amber-500'
    case 'critical_delay': return 'bg-rose-500'
    case 'done':           return 'bg-emerald-500'
    default:               return 'bg-slate-300'
  }
})

const showSpi = computed(() =>
  props.task.trackingStatus !== 'not_started' && props.task.trackingStatus !== 'done',
)

const spiColor = computed(() => {
  const spi = props.task.spi
  if (spi >= 0.95) return 'text-emerald-700'
  if (spi >= 0.85) return 'text-amber-700'
  return 'text-rose-700'
})

function onDragStart(e: DragEvent) {
  if (!e.dataTransfer) return
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/plain', props.task.id)
  emit('dragstart', props.task.id)
}
</script>

<template>
  <div
    class="group bg-white border border-slate-200 rounded-lg p-3 cursor-grab active:cursor-grabbing hover:border-slate-300 hover:shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-primary/40"
    :class="[
      task.isCritical ? 'border-l-4 border-l-rose-500' : '',
      isOverdue && !task.isCritical ? 'border-l-4 border-l-amber-500' : '',
    ]"
    draggable="true"
    tabindex="0"
    role="button"
    :aria-label="`${task.name} — Enter para editar, M para mover`"
    @dragstart="onDragStart"
    @click="emit('edit', task)"
    @keydown="onCardKeydown"
  >
    <div class="flex items-start justify-between gap-2">
      <h4 class="font-medium text-sm text-slate-900 leading-tight flex-1 min-w-0">
        {{ task.name }}
      </h4>
      <div class="flex items-center gap-1 flex-shrink-0">
        <span
          v-if="task.isCritical"
          class="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 ring-1 ring-rose-200"
          title="Tarea crítica"
        >
          Crítica
        </span>
        <span
          v-if="isOverdue && !task.isCritical"
          class="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 ring-1 ring-amber-200"
        >
          Atraso
        </span>
        <button
          type="button"
          class="ml-0.5 w-6 h-6 inline-flex items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/40"
          aria-label="Mover tarea"
          title="Mover tarea (M)"
          @click="onMoveClick"
          @keydown.stop
        >
          <UIcon name="i-heroicons-arrows-right-left" class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>

    <div class="flex items-center gap-2 mt-2 text-[11px] text-slate-500">
      <span
        v-if="task.assignee"
        class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 text-slate-600 text-[9px] font-bold"
        :title="task.assignee"
      >
        {{ initials(task.assignee) }}
      </span>
      <span class="inline-flex items-center gap-0.5">
        <UIcon name="i-heroicons-clock" class="w-3 h-3" />
        {{ fmtDurationShort(task.plannedDuration ?? task.duration, timeUnit) }}
      </span>
      <span
        v-if="showSpi"
        class="ml-auto font-semibold"
        :class="spiColor"
        :title="`SPI: ${task.spi.toFixed(2)}`"
      >
        SPI {{ task.spi.toFixed(2) }}
      </span>
    </div>

    <div v-if="plannedStart" class="text-[10px] text-slate-500 mt-1.5 leading-snug">
      <div>
        <span class="text-slate-400">Plan:</span>
        {{ fmtDate(plannedStart) }} → {{ fmtDate(plannedEnd) }}
      </div>
      <div v-if="actualStart">
        <span class="text-slate-400">Real:</span>
        {{ fmtDate(actualStart) }} → {{ actualFinish ? fmtDate(actualFinish) : 'en curso' }}
      </div>
    </div>

    <div class="mt-2 flex items-center gap-2">
      <div class="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          class="h-full transition-all"
          :class="progressColor"
          :style="{ width: `${Math.max(0, Math.min(100, task.progress))}%` }"
        />
      </div>
      <span class="text-[10px] text-slate-500 font-medium w-8 text-right">
        {{ Math.round(task.progress) }}%
      </span>
    </div>
  </div>
</template>
