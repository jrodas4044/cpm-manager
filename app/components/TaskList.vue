<script setup lang="ts">
import { unitShort, unitPlural, type Task, type TaskDependency, type CpmTask, type TimeUnit } from '~/types'

const props = defineProps<{
  tasks: CpmTask[]
  dependencies: TaskDependency[]
  totalDuration: number
  timeUnit: TimeUnit
}>()

defineEmits<{
  add: []
  edit: [task: CpmTask]
  delete: [id: string]
}>()

const u = computed(() => unitShort(props.timeUnit))
const uPlural = computed(() => unitPlural(props.timeUnit))

type FilterKey = 'all' | 'critical' | 'pending' | 'in_progress' | 'completed'
const filter = ref<FilterKey>('all')
const search = ref('')

const statusConfig: Record<Task['status'], { label: string; pill: string; dot: string; stripe: string }> = {
  pending: {
    label: 'Pendiente',
    pill: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    dot: 'bg-slate-400',
    stripe: 'bg-slate-300',
  },
  in_progress: {
    label: 'En progreso',
    pill: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
    dot: 'bg-sky-500',
    stripe: 'bg-sky-500',
  },
  completed: {
    label: 'Completada',
    pill: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    dot: 'bg-emerald-500',
    stripe: 'bg-emerald-500',
  },
}

const counts = computed(() => ({
  all: props.tasks.length,
  critical: props.tasks.filter(t => t.isCritical).length,
  pending: props.tasks.filter(t => t.status === 'pending').length,
  in_progress: props.tasks.filter(t => t.status === 'in_progress').length,
  completed: props.tasks.filter(t => t.status === 'completed').length,
}))

const filterTabs = computed(() => [
  { key: 'all' as FilterKey, label: 'Todas', count: counts.value.all },
  { key: 'critical' as FilterKey, label: 'Críticas', count: counts.value.critical },
  { key: 'in_progress' as FilterKey, label: 'En curso', count: counts.value.in_progress },
])

const visibleTasks = computed(() => {
  let list = props.tasks
  if (filter.value === 'critical') list = list.filter(t => t.isCritical)
  else if (filter.value !== 'all') list = list.filter(t => t.status === filter.value)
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
</script>

<template>
  <div class="flex flex-col h-full -mx-1 -my-1">
    <div class="px-1 pt-1 pb-3 border-b border-slate-200/70">
      <div class="flex items-center justify-between mb-3">
        <div class="flex items-center gap-2">
          <h2 class="font-bold text-slate-900 tracking-tight">Tareas</h2>
          <span class="inline-flex items-center justify-center min-w-[1.5rem] h-5 px-1.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
            {{ tasks.length }}
          </span>
        </div>
        <UButton
          icon="i-heroicons-plus"
          size="xs"
          color="primary"
          @click="$emit('add')"
        >
          Nueva
        </UButton>
      </div>

      <div class="relative mb-2">
        <UIcon name="i-heroicons-magnifying-glass" class="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
        <input
          v-model="search"
          type="text"
          placeholder="Buscar tarea o responsable…"
          class="w-full pl-8 pr-2 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 transition"
        />
      </div>

      <div class="flex items-center gap-1 flex-wrap">
        <button
          v-for="tab in filterTabs"
          :key="tab.key"
          type="button"
          :class="[
            'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold transition',
            filter === tab.key
              ? tab.key === 'critical'
                ? 'bg-rose-500 text-white shadow-sm shadow-rose-500/30'
                : 'bg-slate-900 text-white shadow-sm'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          ]"
          @click="filter = tab.key"
        >
          {{ tab.label }}
          <span
            :class="[
              'inline-flex items-center justify-center min-w-[1rem] h-3.5 px-1 rounded-full text-[9px] font-bold',
              filter === tab.key ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
            ]"
          >{{ tab.count }}</span>
        </button>
      </div>
    </div>

    <div v-if="tasks.length === 0" class="flex-1 flex flex-col items-center justify-center text-center px-4 py-8">
      <div class="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-3">
        <UIcon name="i-heroicons-rectangle-stack" class="w-6 h-6 text-slate-400" />
      </div>
      <p class="text-sm font-medium text-slate-700 mb-1">Sin tareas aún</p>
      <p class="text-xs text-slate-500 mb-3">Comienza agregando la primera tarea del proyecto.</p>
      <UButton icon="i-heroicons-plus" size="xs" @click="$emit('add')">
        Agregar tarea
      </UButton>
    </div>

    <div v-else-if="visibleTasks.length === 0" class="flex-1 flex items-center justify-center text-xs text-slate-400 px-4 py-8 text-center">
      Ninguna tarea coincide con los filtros.
    </div>

    <div v-else class="space-y-2 overflow-y-auto flex-1 py-2 px-0.5 -mx-0.5">
      <div
        v-for="task in visibleTasks"
        :key="task.id"
        :class="[
          'group relative rounded-xl bg-white overflow-hidden transition-all',
          task.isCritical
            ? 'ring-1 ring-rose-200 shadow-sm shadow-rose-500/10 hover:ring-rose-300 hover:shadow-rose-500/20'
            : 'ring-1 ring-slate-200 shadow-sm hover:ring-slate-300 hover:shadow-md'
        ]"
      >
        <div :class="['absolute left-0 top-0 bottom-0 w-1', task.isCritical ? 'bg-rose-500' : statusConfig[task.status].stripe]" />

        <div class="pl-3 pr-2.5 pt-2.5 pb-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 mb-1">
                <h3 :class="['font-semibold text-sm leading-tight truncate', task.isCritical ? 'text-rose-900' : 'text-slate-900']">
                  {{ task.name }}
                </h3>
                <UIcon v-if="task.isCritical" name="i-heroicons-fire" class="w-3.5 h-3.5 text-rose-500 flex-shrink-0" />
              </div>
              <span :class="['inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold', statusConfig[task.status].pill]">
                <span :class="['w-1.5 h-1.5 rounded-full', statusConfig[task.status].dot]" />
                {{ statusConfig[task.status].label }}
              </span>
            </div>

            <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                type="button"
                class="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition"
                title="Editar"
                @click="$emit('edit', task)"
              >
                <UIcon name="i-heroicons-pencil-square" class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                class="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                title="Eliminar"
                @click="$emit('delete', task.id)"
              >
                <UIcon name="i-heroicons-trash" class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div class="mt-2.5 grid grid-cols-2 gap-1.5">
            <div class="flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-50 ring-1 ring-slate-100">
              <UIcon name="i-heroicons-clock" class="w-3 h-3 text-slate-400 flex-shrink-0" />
              <div class="min-w-0">
                <div class="text-[9px] text-slate-400 font-semibold uppercase tracking-wider leading-none">Duración</div>
                <div class="font-mono font-bold text-xs text-slate-800 tabular-nums">{{ fmt(task.duration) }}{{ u }}</div>
              </div>
            </div>
            <div :class="['flex items-center gap-1.5 px-2 py-1 rounded-md ring-1', task.isCritical ? 'bg-rose-50 ring-rose-100' : task.slack <= 1 ? 'bg-amber-50 ring-amber-100' : 'bg-emerald-50 ring-emerald-100']">
              <UIcon :name="task.isCritical ? 'i-heroicons-exclamation-triangle' : 'i-heroicons-arrow-trending-down'" :class="['w-3 h-3 flex-shrink-0', task.isCritical ? 'text-rose-500' : task.slack <= 1 ? 'text-amber-600' : 'text-emerald-600']" />
              <div class="min-w-0">
                <div :class="['text-[9px] font-semibold uppercase tracking-wider leading-none', task.isCritical ? 'text-rose-500' : task.slack <= 1 ? 'text-amber-600' : 'text-emerald-600']">Holgura</div>
                <div :class="['font-mono font-bold text-xs tabular-nums', task.isCritical ? 'text-rose-700' : task.slack <= 1 ? 'text-amber-800' : 'text-emerald-800']">
                  {{ fmt(task.slack) }}{{ u }}
                </div>
              </div>
            </div>
          </div>

          <div class="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="font-mono text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded ring-1 ring-amber-100">
                <span class="text-emerald-600">{{ task.optimistic_duration }}</span>
                <span class="text-slate-300">·</span>
                <span class="font-bold">{{ task.most_likely_duration }}</span>
                <span class="text-slate-300">·</span>
                <span class="text-rose-600">{{ task.pessimistic_duration }}</span>
              </span>
            </div>
            <div v-if="task.assignee" class="flex items-center gap-1 min-w-0" :title="task.assignee">
              <span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white text-[9px] font-bold ring-1 ring-emerald-200 flex-shrink-0">
                {{ initials(task.assignee) }}
              </span>
              <span class="truncate text-slate-600">{{ task.assignee }}</span>
            </div>
          </div>

          <div v-if="predecessorNames(task.id).length > 0" class="mt-2 pt-2 border-t border-slate-100 flex items-start gap-1.5 text-[11px]">
            <UIcon name="i-heroicons-link" class="w-3 h-3 text-slate-400 mt-0.5 flex-shrink-0" />
            <div class="flex flex-wrap gap-1 min-w-0">
              <span
                v-for="name in predecessorNames(task.id)"
                :key="name"
                class="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium"
              >
                {{ name }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="tasks.length > 0" class="mt-2 pt-3 border-t border-slate-200/70 grid grid-cols-2 gap-2">
      <div class="rounded-lg bg-gradient-to-br from-slate-50 to-white ring-1 ring-slate-200 p-2.5">
        <div class="flex items-center gap-1.5 text-[10px] text-slate-500 font-semibold uppercase tracking-wider mb-1">
          <UIcon name="i-heroicons-clock" class="w-3 h-3" />
          Total
        </div>
        <div class="font-mono font-bold text-base text-slate-900 tabular-nums leading-tight">
          {{ totalDuration.toFixed(1) }}<span class="text-xs text-slate-400 font-medium ml-0.5">{{ uPlural }}</span>
        </div>
      </div>
      <div :class="['rounded-lg ring-1 p-2.5', counts.critical > 0 ? 'bg-gradient-to-br from-rose-50 to-rose-100/50 ring-rose-200' : 'bg-gradient-to-br from-slate-50 to-white ring-slate-200']">
        <div :class="['flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider mb-1', counts.critical > 0 ? 'text-rose-600' : 'text-slate-500']">
          <UIcon name="i-heroicons-fire" class="w-3 h-3" />
          Críticas
        </div>
        <div :class="['font-mono font-bold text-base tabular-nums leading-tight', counts.critical > 0 ? 'text-rose-700' : 'text-slate-900']">
          {{ counts.critical }}<span class="text-xs font-medium ml-0.5 opacity-60">/ {{ counts.all }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
