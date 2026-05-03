<script setup lang="ts">
import { unitShort, unitPlural, type Task, type TaskDependency, type CpmTask, type TimeUnit } from '~/types'

const props = defineProps<{
  tasks: CpmTask[]
  dependencies: TaskDependency[]
  totalDuration: number
  timeUnit: TimeUnit
}>()

const u = computed(() => unitShort(props.timeUnit))
const uPlural = computed(() => unitPlural(props.timeUnit))

defineEmits<{
  add: []
  edit: [task: CpmTask]
  delete: [id: string]
}>()

const statusColors: Record<Task['status'], 'neutral' | 'info' | 'success'> = {
  pending: 'neutral',
  in_progress: 'info',
  completed: 'success',
}

const statusLabels: Record<Task['status'], string> = {
  pending: 'Pendiente',
  in_progress: 'En progreso',
  completed: 'Completada',
}

function predecessorNames(taskId: string): string {
  const predIds = props.dependencies
    .filter(d => d.task_id === taskId)
    .map(d => d.depends_on_id)
  return predIds
    .map(id => props.tasks.find(t => t.id === id)?.name ?? id)
    .join(', ')
}
</script>

<template>
  <div class="flex flex-col h-full">
    <div class="flex items-center justify-between mb-3">
      <h2 class="font-semibold text-slate-700">Tareas ({{ tasks.length }})</h2>
      <UButton icon="i-heroicons-plus" size="xs" @click="$emit('add')">Agregar</UButton>
    </div>

    <div v-if="tasks.length === 0" class="text-sm text-slate-400 text-center py-8">
      No hay tareas. ¡Agrega la primera!
    </div>

    <div v-else class="space-y-2 overflow-y-auto flex-1">
      <div
        v-for="task in tasks"
        :key="task.id"
        :class="[
          'border rounded-lg p-3 text-sm',
          task.isCritical ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-white'
        ]"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span :class="['w-2 h-2 rounded-full flex-shrink-0', task.isCritical ? 'bg-rose-500' : 'bg-slate-300']" />
              <span class="font-medium truncate">{{ task.name }}</span>
            </div>
            <div class="mt-1 text-slate-500 space-y-0.5 pl-4">
              <div>
                PERT (O/M/P):
                <strong>{{ task.optimistic_duration }}/{{ task.most_likely_duration }}/{{ task.pessimistic_duration }}</strong>
              </div>
              <div>Duración esperada: <strong>{{ task.duration.toFixed(2) }}{{ u }}</strong></div>
              <div v-if="task.assignee">Responsable: {{ task.assignee }}</div>
              <div>
                Holgura:
                <strong :class="task.isCritical ? 'text-rose-600' : 'text-slate-600'">
                  {{ task.slack.toFixed(2) }}{{ u }}
                </strong>
              </div>
              <div v-if="predecessorNames(task.id)">
                Predecesoras: {{ predecessorNames(task.id) }}
              </div>
            </div>
          </div>
          <div class="flex flex-col items-end gap-1">
            <UBadge :color="statusColors[task.status]" size="xs">
              {{ statusLabels[task.status] }}
            </UBadge>
            <div class="flex gap-1">
              <UButton icon="i-heroicons-pencil" variant="ghost" size="xs" @click="$emit('edit', task)" />
              <UButton icon="i-heroicons-trash" color="red" variant="ghost" size="xs" @click="$emit('delete', task.id)" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="tasks.length > 0" class="mt-3 pt-3 border-t text-sm">
      <div class="flex justify-between text-slate-600">
        <span>Duración total:</span>
        <strong>{{ totalDuration.toFixed(2) }} {{ uPlural }}</strong>
      </div>
      <div class="flex justify-between text-rose-600 mt-1">
        <span>Tareas críticas:</span>
        <strong>{{ tasks.filter(t => t.isCritical).length }}</strong>
      </div>
    </div>
  </div>
</template>
