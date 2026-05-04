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

<template>
  <div class="w-full h-full overflow-auto bg-white">
    <div v-if="tasks.length === 0" class="flex items-center justify-center h-full text-slate-400 text-sm">
      Agrega tareas para ver el diagrama de Gantt
    </div>

    <div v-else class="relative" :style="{ width: `${LABEL_WIDTH + timelineWidth + 32}px` }">
      <div
        v-if="todayOffset !== null"
        class="absolute top-0 bottom-12 z-20 border-l-2 border-dashed border-slate-500 pointer-events-none"
        :style="{ left: `${LABEL_WIDTH + todayOffset * PX_PER_DAY}px` }"
      >
        <div class="absolute -top-0.5 -translate-x-1/2 px-1 py-0.5 rounded bg-slate-700 text-white text-[9px] font-bold">
          Hoy
        </div>
      </div>
      <div
        class="sticky top-0 z-10 flex bg-slate-50 border-b border-slate-200 text-xs text-slate-600"
        :style="{ height: `${ROW_HEIGHT}px` }"
      >
        <div
          class="flex items-center px-3 font-semibold border-r border-slate-200 bg-slate-100"
          :style="{ width: `${LABEL_WIDTH}px`, minWidth: `${LABEL_WIDTH}px` }"
        >
          Tarea
        </div>
        <div class="relative" :style="{ width: `${timelineWidth}px` }">
          <div
            v-for="d in dayMarkers"
            :key="`m-${d}`"
            class="absolute top-0 bottom-0 border-l border-slate-200 flex items-center justify-center text-[9px] text-slate-500"
            :style="{ left: `${d * PX_PER_DAY}px`, width: `${PX_PER_DAY}px` }"
          >
            <span v-if="startDate" class="text-center leading-tight px-0.5 truncate">
              {{ formatRealDate(offsetToDate(startDate, d, timeUnit), timeUnit) }}
            </span>
            <span v-else>{{ u }}{{ d }}</span>
          </div>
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
          <div
            v-for="d in dayMarkers"
            :key="`grid-${task.id}-${d}`"
            class="absolute top-0 bottom-0 border-l border-slate-100"
            :style="{ left: `${d * PX_PER_DAY}px` }"
          />

          <div
            v-if="task.slack > 0"
            class="absolute rounded border border-dashed top-1/2 -translate-y-1/2 border-slate-300 z-10"
            :style="{
              left: `${barLeft(task.es)}px`,
              width: `${barWidth(task.lf - task.es)}px`,
              height: '8px',
            }"
          />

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

          <div
            class="absolute rounded top-1/2 -translate-y-1/2 flex items-center px-2 text-[10px] font-medium text-white shadow-sm overflow-hidden z-20"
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
</template>
