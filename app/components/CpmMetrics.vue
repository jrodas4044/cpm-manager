<script setup lang="ts">
import { unitShort, unitPlural, formatRealDate, type CpmResult, type CpmTask, type Project, type TaskDependency } from '~/types'
import { fmtDurationLong, fmtDurationShort } from '~/lib/durationFmt'
import { useMetrics } from '~/composables/useMetrics'
import { useCharts } from '~/composables/useCharts'
import SCurveChart from '~/components/charts/SCurveChart.vue'
import SpiBarChart from '~/components/charts/SpiBarChart.vue'
import DurationDistribution from '~/components/charts/DurationDistribution.vue'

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

const charts = computed(() => useCharts(props.cpm, props.project))

function fmt(n: number): string {
  return Number.isInteger(n) ? n.toString() : n.toFixed(2)
}

const projUnit = computed(() => props.project?.time_unit ?? 'days')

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
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Fin estimado</div>
        <div :class="['font-mono text-base font-bold mt-1', deltaClass(metrics.durationDelta)]">
          {{ fmtDate(metrics.effectiveFinishDate) }}
        </div>
        <div class="text-[10px] text-slate-400 mt-1.5 leading-tight">
          <template v-if="Math.abs(metrics.durationDelta) < 0.05">
            Coincide con el plan original
          </template>
          <template v-else>
            Plan: {{ fmtDate(metrics.plannedFinishDate) }}
          </template>
        </div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Duración estimada
        </div>
        <div :class="['font-mono text-base font-bold mt-1', deltaClass(metrics.durationDelta)]">
          {{ fmtDurationLong(cpm.totalDuration, projUnit).value }}
          <span class="text-xs font-medium text-slate-500">{{ fmtDurationLong(cpm.totalDuration, projUnit).unit }}</span>
        </div>
        <div class="text-[10px] text-slate-400 mt-1.5 leading-tight">
          Plan: {{ fmtDurationShort(cpm.plannedTotalDuration, projUnit) }}
        </div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Diferencia vs plan</div>
        <div :class="['font-mono text-base font-bold mt-1', deltaClass(metrics.durationDelta)]">
          {{ metrics.durationDelta > 0 ? '+' : '' }}{{ metrics.durationDelta.toFixed(1) }}{{ u }}
        </div>
        <div class="text-[10px] text-slate-400 mt-1.5 leading-tight">+ atraso · − adelanto</div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Avance del proyecto</div>
        <div class="font-mono text-base font-bold text-slate-700 mt-1">{{ metrics.globalProgress.toFixed(0) }}%</div>
        <div class="h-1 bg-slate-100 rounded-full overflow-hidden mt-1">
          <div class="h-full bg-emerald-500" :style="{ width: `${metrics.globalProgress}%` }" />
        </div>
        <div class="text-[10px] text-slate-400 mt-1.5 leading-tight">% del trabajo completado</div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Rendimiento</div>
        <div :class="['font-mono text-base font-bold mt-1', spiClass(metrics.averageSpi)]">
          {{ metrics.averageSpi.toFixed(2) }}
          <span class="text-[10px] text-slate-400 font-normal">(SPI)</span>
        </div>
        <div class="text-[10px] text-slate-400 mt-1.5 leading-tight">1.0 = a tiempo · &lt;1 = lento · &gt;1 = rápido</div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Atrasadas</div>
        <div :class="['font-mono text-base font-bold mt-1', metrics.delayedCount > 0 ? 'text-rose-700' : 'text-slate-700']">
          {{ metrics.delayedCount }} <span class="text-[10px] text-slate-400">/ {{ metrics.totalCount }}</span>
        </div>
        <div class="text-[10px] text-slate-400 mt-1.5 leading-tight">Que deberían haber avanzado más</div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Críticas</div>
        <div :class="['font-mono text-base font-bold mt-1', metrics.criticalCount > 0 ? 'text-rose-700' : 'text-slate-700']">
          {{ metrics.criticalCount }}
        </div>
        <div class="text-[10px] text-slate-400 mt-1.5 leading-tight">Si se atrasan, atrasan el proyecto</div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 p-3">
        <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Cadena que define la duración</div>
        <div class="text-xs font-medium text-slate-700 mt-1 truncate" :title="metrics.criticalPathLabel">
          {{ metrics.criticalPathLabel }}
        </div>
      </div>
    </div>

    <section class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
        <header class="px-3 py-2 bg-slate-50 border-b border-slate-200">
          <h3 class="text-xs font-bold text-slate-700 uppercase tracking-wider">Avance del proyecto en el tiempo</h3>
          <div class="text-[10px] text-slate-500 mt-0.5">Línea azul = plan · línea gris = real · punto rojo = hoy</div>
        </header>
        <div class="p-3">
          <SCurveChart :data="charts.sCurve" :unit-short-label="u" />
        </div>
      </div>
      <div class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
        <header class="px-3 py-2 bg-slate-50 border-b border-slate-200">
          <h3 class="text-xs font-bold text-slate-700 uppercase tracking-wider">Rendimiento por tarea</h3>
          <div class="text-[10px] text-slate-500 mt-0.5">1.0 = a tiempo · barras rojas = lentas · verdes = al día</div>
        </header>
        <div class="p-3">
          <SpiBarChart :data="charts.spi" />
        </div>
      </div>
    </section>

    <section class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
      <header class="px-3 py-2 bg-slate-50 border-b border-slate-200">
        <h3 class="text-xs font-bold text-slate-700 uppercase tracking-wider">Qué tan precisas fueron tus estimaciones</h3>
        <div class="text-[10px] text-slate-500 mt-0.5">Cuántas tareas terminaron en cada rango de desviación</div>
      </header>
      <div class="p-3">
        <DurationDistribution :data="charts.distribution" />
      </div>
    </section>

    <section v-if="metrics.delayedTasks.length > 0" class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
      <header class="px-3 py-2 bg-rose-50 border-b border-rose-100">
        <div class="flex items-center gap-2">
          <UIcon name="i-heroicons-exclamation-triangle" class="w-4 h-4 text-rose-600" />
          <h3 class="text-xs font-bold text-rose-900 uppercase tracking-wider">Atención · Tareas atrasadas</h3>
          <span class="ml-auto text-[10px] text-rose-700 font-semibold">{{ metrics.delayedTasks.length }}</span>
        </div>
        <div class="text-[10px] text-rose-700/70 mt-0.5">Ordenadas por urgencia (impacto en el cronograma)</div>
      </header>
      <table class="w-full text-xs">
        <thead class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
          <tr>
            <th class="text-left px-3 py-2 font-semibold">Tarea</th>
            <th class="text-left px-2 py-2 font-semibold">Avance</th>
            <th class="text-left px-2 py-2 font-semibold">Rendimiento</th>
            <th class="text-left px-2 py-2 font-semibold">Atraso</th>
            <th class="text-left px-2 py-2 font-semibold">Margen consumido</th>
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

    <section v-if="metrics.upcomingTasks.length > 0" class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
      <header class="px-3 py-2 bg-sky-50 border-b border-sky-100">
        <div class="flex items-center gap-2">
          <UIcon name="i-heroicons-arrow-trending-up" class="w-4 h-4 text-sky-600" />
          <h3 class="text-xs font-bold text-sky-900 uppercase tracking-wider">Por arrancar pronto</h3>
          <span class="ml-auto text-[10px] text-sky-700 font-semibold">{{ metrics.upcomingTasks.length }}</span>
        </div>
        <div class="text-[10px] text-sky-700/70 mt-0.5">Las próximas que pueden empezar</div>
      </header>
      <table class="w-full text-xs">
        <thead class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
          <tr>
            <th class="text-left px-3 py-2 font-semibold">Tarea</th>
            <th class="text-left px-2 py-2 font-semibold">Inicio estimado</th>
            <th class="text-left px-2 py-2 font-semibold">Duración</th>
            <th class="text-left px-2 py-2 font-semibold">Tareas previas pendientes</th>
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

    <section v-if="metrics.deviatedClosedTasks.length > 0" class="bg-white rounded-lg ring-1 ring-slate-200 overflow-hidden">
      <header class="px-3 py-2 bg-slate-100 border-b border-slate-200">
        <div class="flex items-center gap-2">
          <UIcon name="i-heroicons-clock" class="w-4 h-4 text-slate-600" />
          <h3 class="text-xs font-bold text-slate-700 uppercase tracking-wider">Terminadas con tiempo distinto al plan</h3>
          <span class="ml-auto text-[10px] text-slate-600 font-semibold">{{ metrics.deviatedClosedTasks.length }}</span>
        </div>
        <div class="text-[10px] text-slate-500 mt-0.5">Diferencia entre el tiempo planeado y el real</div>
      </header>
      <table class="w-full text-xs">
        <thead class="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
          <tr>
            <th class="text-left px-3 py-2 font-semibold">Tarea</th>
            <th class="text-left px-2 py-2 font-semibold">Plan</th>
            <th class="text-left px-2 py-2 font-semibold">Real</th>
            <th class="text-left px-2 py-2 font-semibold">Diferencia</th>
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
