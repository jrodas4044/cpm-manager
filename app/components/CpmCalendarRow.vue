<script setup lang="ts">
import { unitShort, type CpmTask, type TimeUnit, type Task } from '~/types'
import type { CalendarTask, CalendarState } from '~/composables/useCalendar'

const props = defineProps<{
  ct: CalendarTask
  windowStart: Date
  windowEnd: Date
  showToday: boolean
  today: Date
  timeUnit: TimeUnit
  compact?: boolean
}>()

const emit = defineEmits<{
  update: [id: string, patch: Partial<Task>]
}>()

const u = computed(() => unitShort(props.timeUnit))
const editing = ref(false)

const stateConfig: Record<CalendarState, { label: string; dot: string; chip: string; planBar: string; realBar: string }> = {
  not_started: {
    label: 'No iniciada',
    dot: 'bg-slate-400',
    chip: 'bg-slate-100 text-slate-600 ring-slate-200',
    planBar: 'bg-slate-300',
    realBar: 'bg-slate-300',
  },
  in_progress: {
    label: 'En progreso',
    dot: 'bg-sky-500',
    chip: 'bg-sky-50 text-sky-700 ring-sky-200',
    planBar: 'bg-slate-300',
    realBar: 'bg-sky-500',
  },
  completed: {
    label: 'Completada',
    dot: 'bg-emerald-500',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    planBar: 'bg-slate-300',
    realBar: 'bg-emerald-500',
  },
  overdue: {
    label: 'Atrasada',
    dot: 'bg-rose-500',
    chip: 'bg-rose-50 text-rose-700 ring-rose-200',
    planBar: 'bg-slate-300',
    realBar: 'bg-rose-500',
  },
}

function clamp(d: Date, lo: Date, hi: Date): Date {
  if (d < lo) return lo
  if (d > hi) return hi
  return d
}

function pct(d: Date, lo: Date, hi: Date): number {
  const total = hi.getTime() - lo.getTime()
  if (total <= 0) return 0
  return ((d.getTime() - lo.getTime()) / total) * 100
}

const scale = computed(() => {
  if (props.compact) {
    // Use the externally-provided window (week view).
    return { lo: props.windowStart, hi: props.windowEnd }
  }
  // Today view: per-row scale around the task ranges.
  const ct = props.ct
  const dates: Date[] = [ct.plannedStart, ct.plannedEnd, props.today]
  if (ct.actualStart) dates.push(ct.actualStart)
  if (ct.actualEnd) dates.push(ct.actualEnd)
  const min = new Date(Math.min(...dates.map(d => d.getTime())))
  const max = new Date(Math.max(...dates.map(d => d.getTime())))
  const span = max.getTime() - min.getTime()
  const pad = span > 0 ? span * 0.05 : 1000 * 60 * 60 * 12
  return {
    lo: new Date(min.getTime() - pad),
    hi: new Date(max.getTime() + pad),
  }
})

function barStyle(start: Date, end: Date): { left: string; width: string; clipLeft: boolean; clipRight: boolean } {
  const lo = scale.value.lo
  const hi = scale.value.hi
  const clipLeft = start < lo
  const clipRight = end > hi
  const s = clamp(start, lo, hi)
  const e = clamp(end, lo, hi)
  const left = pct(s, lo, hi)
  const width = Math.max(0.5, pct(e, lo, hi) - left)
  return { left: `${left}%`, width: `${width}%`, clipLeft, clipRight }
}

const planBar = computed(() => barStyle(props.ct.plannedStart, props.ct.plannedEnd))
const realBar = computed(() => props.ct.actualStart && props.ct.actualEnd
  ? barStyle(props.ct.actualStart, props.ct.actualEnd)
  : null)

const todayPct = computed(() => {
  if (!props.showToday) return null
  const lo = scale.value.lo
  const hi = scale.value.hi
  if (props.today < lo || props.today > hi) return null
  return pct(props.today, lo, hi)
})

const cfg = computed(() => stateConfig[props.ct.state])

function fmtUnits(n: number): string {
  const abs = Math.abs(n)
  const s = abs < 10 ? abs.toFixed(1) : Math.round(abs).toString()
  return (n < 0 ? '-' : '+') + s
}

const deviationLabel = computed(() => {
  const d = props.ct.deviationUnits
  if (Math.abs(d) < 0.05) return null
  return `Δ ${fmtUnits(d)}${u.value}`
})

function fmtDate(d: Date | undefined): string {
  if (!d) return '—'
  return d.toLocaleDateString('es', { day: '2-digit', month: 'short' })
}

function toIsoDate(d: Date | undefined): string {
  if (!d) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const editForm = reactive({
  actual_start: '',
  actual_finish: '',
  actual_duration: '' as string,
  remaining_duration: '' as string,
})

function syncForm() {
  const t = props.ct.task
  editForm.actual_start = t.actual_start ?? ''
  editForm.actual_finish = t.actual_finish ?? ''
  editForm.actual_duration = t.actual_duration != null ? String(t.actual_duration) : ''
  editForm.remaining_duration = t.remaining_duration != null ? String(t.remaining_duration) : ''
}

function openEdit() {
  syncForm()
  editing.value = true
}

function cancelEdit() {
  editing.value = false
}

function saveEdit() {
  const patch: Partial<Task> = {
    actual_start: editForm.actual_start || undefined,
    actual_finish: editForm.actual_finish || undefined,
    actual_duration: editForm.actual_duration === '' ? undefined : Number(editForm.actual_duration),
    remaining_duration: editForm.remaining_duration === '' ? undefined : Number(editForm.remaining_duration),
  }
  if (patch.actual_finish) {
    patch.status = 'completed'
    patch.progress = 100
  }
  else if (patch.actual_start) {
    if (props.ct.task.status === 'pending') patch.status = 'in_progress'
  }
  emit('update', props.ct.task.id, patch)
  editing.value = false
}

function startNow() {
  const iso = toIsoDate(new Date())
  emit('update', props.ct.task.id, {
    actual_start: iso,
    status: 'in_progress',
  })
}

function completeNow() {
  const iso = toIsoDate(new Date())
  const patch: Partial<Task> = {
    actual_finish: iso,
    status: 'completed',
    progress: 100,
  }
  if (!props.ct.task.actual_start) patch.actual_start = iso
  emit('update', props.ct.task.id, patch)
}
</script>

<template>
  <div class="border border-slate-200 rounded-lg bg-white overflow-hidden">
    <div class="flex items-center gap-3 px-3 py-2">
      <span class="w-2 h-2 rounded-full flex-shrink-0" :class="cfg.dot" />
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2">
          <span class="font-medium text-sm text-slate-900 truncate">{{ ct.task.name }}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded-full ring-1 font-medium" :class="cfg.chip">
            {{ cfg.label }}
          </span>
          <span v-if="deviationLabel" class="text-[11px] font-medium text-slate-500">{{ deviationLabel }}</span>
        </div>
        <div class="text-[11px] text-slate-500 mt-0.5 flex gap-3 flex-wrap">
          <span>Plan: {{ fmtDate(ct.plannedStart) }} → {{ fmtDate(ct.plannedEnd) }}</span>
          <span v-if="ct.actualStart">Real: {{ fmtDate(ct.actualStart) }} → {{ ct.actualOpen ? 'en curso' : fmtDate(ct.actualEnd) }}</span>
        </div>
      </div>

      <div class="flex items-center gap-1 flex-shrink-0">
        <UButton
          v-if="ct.state === 'not_started' || ct.state === 'overdue'"
          size="xs"
          color="primary"
          variant="soft"
          icon="i-heroicons-play"
          @click="startNow"
        >
          Iniciar
        </UButton>
        <UButton
          v-if="ct.state === 'in_progress'"
          size="xs"
          color="success"
          variant="soft"
          icon="i-heroicons-check"
          @click="completeNow"
        >
          Completar
        </UButton>
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-heroicons-pencil-square"
          @click="openEdit"
        />
      </div>
    </div>

    <div class="px-3 pb-2 space-y-1">
      <div class="relative h-3 bg-slate-50 rounded">
        <div
          class="absolute top-0.5 bottom-0.5"
          :class="[
            cfg.planBar,
            planBar.clipLeft ? '' : 'rounded-l',
            planBar.clipRight ? '' : 'rounded-r',
          ]"
          :style="{ left: planBar.left, width: planBar.width }"
          :title="`Plan: ${fmtDate(ct.plannedStart)} → ${fmtDate(ct.plannedEnd)}`"
        />
        <span
          v-if="planBar.clipLeft"
          class="absolute top-0 bottom-0 left-0 flex items-center text-[9px] text-slate-400 leading-none px-0.5"
          aria-hidden="true"
        >◄</span>
        <span
          v-if="planBar.clipRight"
          class="absolute top-0 bottom-0 right-0 flex items-center text-[9px] text-slate-400 leading-none px-0.5"
          aria-hidden="true"
        >►</span>
        <div
          v-if="todayPct !== null"
          class="absolute top-0 bottom-0 w-px bg-rose-400/70"
          :style="{ left: `${todayPct}%` }"
        />
      </div>
      <div class="relative h-3 bg-slate-50 rounded cursor-pointer" @click="openEdit">
        <div
          v-if="realBar"
          class="absolute top-0.5 bottom-0.5"
          :class="[
            cfg.realBar,
            ct.actualOpen ? 'opacity-80 bg-stripes' : '',
            realBar.clipLeft ? '' : 'rounded-l',
            realBar.clipRight ? '' : 'rounded-r',
          ]"
          :style="{ left: realBar.left, width: realBar.width }"
          :title="ct.actualStart ? `Real: ${fmtDate(ct.actualStart)} → ${ct.actualOpen ? 'en curso' : fmtDate(ct.actualEnd)}` : ''"
        />
        <span
          v-if="realBar?.clipLeft"
          class="absolute top-0 bottom-0 left-0 flex items-center text-[9px] text-slate-400 leading-none px-0.5 pointer-events-none"
          aria-hidden="true"
        >◄</span>
        <span
          v-if="realBar?.clipRight"
          class="absolute top-0 bottom-0 right-0 flex items-center text-[9px] text-slate-400 leading-none px-0.5 pointer-events-none"
          aria-hidden="true"
        >►</span>
        <div
          v-else
          class="absolute inset-0 flex items-center justify-center text-[10px] text-slate-400 italic"
        >
          sin fechas reales (clic para registrar)
        </div>
        <div
          v-if="todayPct !== null"
          class="absolute top-0 bottom-0 w-px bg-rose-400/70 pointer-events-none"
          :style="{ left: `${todayPct}%` }"
        />
      </div>
    </div>

    <div v-if="editing" class="border-t border-slate-200 bg-slate-50 px-3 py-3 space-y-2">
      <div class="grid grid-cols-2 gap-2">
        <label class="block">
          <span class="text-[11px] text-slate-600">Inicio real</span>
          <input
            v-model="editForm.actual_start"
            type="date"
            class="mt-0.5 w-full text-sm border border-slate-200 rounded px-2 py-1 bg-white"
          >
        </label>
        <label class="block">
          <span class="text-[11px] text-slate-600">Fin real</span>
          <input
            v-model="editForm.actual_finish"
            type="date"
            class="mt-0.5 w-full text-sm border border-slate-200 rounded px-2 py-1 bg-white"
          >
        </label>
        <label class="block">
          <span class="text-[11px] text-slate-600">Duración real ({{ u }})</span>
          <input
            v-model="editForm.actual_duration"
            type="number"
            min="0"
            step="0.5"
            class="mt-0.5 w-full text-sm border border-slate-200 rounded px-2 py-1 bg-white"
          >
        </label>
        <label class="block">
          <span class="text-[11px] text-slate-600">Restante ({{ u }})</span>
          <input
            v-model="editForm.remaining_duration"
            type="number"
            min="0"
            step="0.5"
            class="mt-0.5 w-full text-sm border border-slate-200 rounded px-2 py-1 bg-white"
          >
        </label>
      </div>
      <div class="flex justify-end gap-2 pt-1">
        <UButton size="xs" color="neutral" variant="ghost" @click="cancelEdit">Cancelar</UButton>
        <UButton size="xs" color="primary" @click="saveEdit">Guardar</UButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bg-stripes {
  background-image: repeating-linear-gradient(
    45deg,
    transparent,
    transparent 4px,
    rgba(255, 255, 255, 0.4) 4px,
    rgba(255, 255, 255, 0.4) 8px
  );
}
</style>
