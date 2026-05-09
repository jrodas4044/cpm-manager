<script setup lang="ts">
import { type CpmTask, type Task, type TaskDependency, type TimeUnit } from '~/types'
import { fmtDurationShort } from '~/lib/durationFmt'

type Status = 'pending' | 'in_progress' | 'completed'

const props = defineProps<{
  tasks: CpmTask[]
  dependencies: TaskDependency[]
  timeUnit: TimeUnit
  startDate?: string
}>()

const emit = defineEmits<{
  edit: [task: CpmTask]
  update: [id: string, patch: Partial<Task>]
}>()

const search = ref('')
const onlyCritical = ref(false)
const onlyDelayed = ref(false)
const assigneeFilter = ref<string>('')

const assignees = computed(() => {
  const set = new Set<string>()
  for (const t of props.tasks) if (t.assignee) set.add(t.assignee)
  return Array.from(set).sort()
})

const filteredTasks = computed(() => {
  let list = props.tasks
  const q = search.value.trim().toLowerCase()
  if (q) {
    list = list.filter(t =>
      t.name.toLowerCase().includes(q)
      || (t.assignee ?? '').toLowerCase().includes(q),
    )
  }
  if (onlyCritical.value) list = list.filter(t => t.isCritical)
  if (onlyDelayed.value) {
    list = list.filter(t =>
      t.trackingStatus === 'minor_delay' || t.trackingStatus === 'critical_delay',
    )
  }
  if (assigneeFilter.value) list = list.filter(t => t.assignee === assigneeFilter.value)
  return list
})


const columns: { key: Status; label: string; tone: string; icon: string }[] = [
  { key: 'pending',     label: 'Pendiente',    tone: 'border-slate-300',   icon: 'i-heroicons-pause-circle' },
  { key: 'in_progress', label: 'En progreso',  tone: 'border-sky-300',     icon: 'i-heroicons-bolt' },
  { key: 'completed',   label: 'Completada',   tone: 'border-emerald-300', icon: 'i-heroicons-check-circle' },
]

const tasksByStatus = computed<Record<Status, CpmTask[]>>(() => ({
  pending: filteredTasks.value.filter(t => t.status === 'pending'),
  in_progress: filteredTasks.value.filter(t => t.status === 'in_progress'),
  completed: filteredTasks.value.filter(t => t.status === 'completed'),
}))

const durationByStatus = computed<Record<Status, number>>(() => {
  const sum = (arr: CpmTask[]) => arr.reduce((s, t) => s + (t.plannedDuration ?? t.duration), 0)
  return {
    pending: sum(tasksByStatus.value.pending),
    in_progress: sum(tasksByStatus.value.in_progress),
    completed: sum(tasksByStatus.value.completed),
  }
})

const tasksById = computed<Record<string, CpmTask>>(() => {
  const map: Record<string, CpmTask> = {}
  for (const t of props.tasks) map[t.id] = t
  return map
})

function predecessorsOf(taskId: string): CpmTask[] {
  return props.dependencies
    .filter(d => d.task_id === taskId)
    .map(d => tasksById.value[d.depends_on_id])
    .filter((t): t is CpmTask => !!t)
}

function pendingPredecessors(taskId: string): CpmTask[] {
  return predecessorsOf(taskId).filter(p => p.status !== 'completed')
}

const draggingId = ref<string | null>(null)
const dragOverColumn = ref<Status | null>(null)

function onDragStart(taskId: string) {
  draggingId.value = taskId
}

function onDragEnter(col: Status) {
  dragOverColumn.value = col
}

function onDragLeave(col: Status) {
  if (dragOverColumn.value === col) dragOverColumn.value = null
}

function onDragOver(e: DragEvent) {
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
}

// Confirm modal state
const confirmOpen = ref(false)
const pendingMove = ref<{
  task: CpmTask
  target: Status
  actualStart: string
  actualFinish: string
} | null>(null)

function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function openMoveModal(task: CpmTask, target: Status) {
  if (task.status === target) return
  const today = todayIso()
  pendingMove.value = {
    task,
    target,
    actualStart: task.actual_start ?? today,
    actualFinish: task.actual_finish ?? today,
  }
  confirmOpen.value = true
}

function onDrop(e: DragEvent, target: Status) {
  e.preventDefault()
  dragOverColumn.value = null
  const id = e.dataTransfer?.getData('text/plain') || draggingId.value
  draggingId.value = null
  if (!id) return
  const task = props.tasks.find(t => t.id === id)
  if (!task) return
  openMoveModal(task, target)
}

function onRequestMove(taskId: string) {
  const task = props.tasks.find(t => t.id === taskId)
  if (!task) return
  // Default target = first column that isn't the current status. The user
  // changes it via the dropdown inside the modal.
  const target = columns.find(c => c.key !== task.status)?.key ?? 'in_progress'
  openMoveModal(task, target)
}

function changeMoveTarget(target: Status) {
  if (!pendingMove.value) return
  pendingMove.value.target = target
}

function cancelConfirm() {
  confirmOpen.value = false
  pendingMove.value = null
}

function applyConfirm() {
  if (!pendingMove.value) return
  const { task, target, actualStart, actualFinish } = pendingMove.value
  const patch: Partial<Task> = { status: target }
  if (target === 'in_progress') {
    patch.actual_start = actualStart || undefined
    patch.actual_finish = undefined
  }
  else if (target === 'completed') {
    patch.actual_start = actualStart || undefined
    patch.actual_finish = actualFinish || undefined
    patch.progress = 100
  }
  else {
    patch.actual_start = undefined
    patch.actual_finish = undefined
    patch.progress = 0
  }
  emit('update', task.id, patch)
  confirmOpen.value = false
  pendingMove.value = null
}

const pendingPredecessorWarning = computed(() => {
  if (!pendingMove.value) return null
  // Warn when moving forward (in_progress or completed) with incomplete predecessors.
  if (pendingMove.value.target === 'pending') return null
  const incomplete = pendingPredecessors(pendingMove.value.task.id)
  if (incomplete.length === 0) return null
  return incomplete
})
</script>

<template>
  <div class="h-full flex flex-col">
    <div class="flex items-center gap-2 px-4 py-2.5 border-b bg-slate-50/60 flex-wrap">
      <div class="relative flex-1 min-w-[14rem] max-w-md">
        <UIcon name="i-heroicons-magnifying-glass" class="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
        <input
          v-model="search"
          type="text"
          placeholder="Buscar por nombre o asignado…"
          class="w-full text-sm pl-7 pr-2 py-1.5 border border-slate-200 rounded bg-white"
        >
      </div>

      <button
        type="button"
        class="text-[11px] px-2 py-1 rounded-full font-medium ring-1 transition-colors"
        :class="onlyCritical
          ? 'bg-rose-100 text-rose-700 ring-rose-200'
          : 'bg-white text-slate-500 ring-slate-200 hover:bg-slate-50'"
        @click="onlyCritical = !onlyCritical"
      >
        Solo críticas
      </button>
      <button
        type="button"
        class="text-[11px] px-2 py-1 rounded-full font-medium ring-1 transition-colors"
        :class="onlyDelayed
          ? 'bg-amber-100 text-amber-700 ring-amber-200'
          : 'bg-white text-slate-500 ring-slate-200 hover:bg-slate-50'"
        @click="onlyDelayed = !onlyDelayed"
      >
        Solo atrasadas
      </button>

      <select
        v-if="assignees.length > 0"
        v-model="assigneeFilter"
        class="text-xs px-2 py-1 border border-slate-200 rounded bg-white"
      >
        <option value="">Todos los asignados</option>
        <option v-for="a in assignees" :key="a" :value="a">{{ a }}</option>
      </select>

      <button
        v-if="search || onlyCritical || onlyDelayed || assigneeFilter"
        type="button"
        class="text-[11px] text-slate-500 hover:text-slate-700 underline ml-auto"
        @click="search = ''; onlyCritical = false; onlyDelayed = false; assigneeFilter = ''"
      >
        Limpiar filtros
      </button>
    </div>

    <div class="grid grid-cols-3 gap-4 flex-1 min-h-0 p-4">
      <div
        v-for="col in columns"
        :key="col.key"
        class="flex flex-col bg-slate-50 rounded-lg border-t-4 transition-colors min-h-0 overflow-hidden"
        :class="[
          col.tone,
          dragOverColumn === col.key ? 'ring-2 ring-primary/40 bg-primary/5' : '',
        ]"
        @dragenter="onDragEnter(col.key)"
        @dragleave="onDragLeave(col.key)"
        @dragover="onDragOver"
        @drop="onDrop($event, col.key)"
      >
        <div class="flex items-center justify-between px-3 py-2 border-b border-slate-200/70">
          <div class="flex items-center gap-1.5">
            <UIcon :name="col.icon" class="w-4 h-4 text-slate-500" />
            <h3 class="font-bold text-sm text-slate-700">{{ col.label }}</h3>
          </div>
          <div class="flex items-center gap-1">
            <span class="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full bg-white border border-slate-200 text-slate-600 text-[10px] font-bold">
              {{ tasksByStatus[col.key].length }}
            </span>
            <span
              v-if="durationByStatus[col.key] > 0"
              class="inline-flex items-center gap-0.5 h-5 px-1.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-medium"
              :title="`Duración planeada total en esta columna`"
            >
              <UIcon name="i-heroicons-clock" class="w-3 h-3" />
              {{ fmtDurationShort(durationByStatus[col.key], timeUnit) }}
            </span>
          </div>
        </div>

        <div class="flex-1 overflow-auto p-2 space-y-2">
          <CpmKanbanCard
            v-for="task in tasksByStatus[col.key]"
            :key="task.id"
            :task="task"
            :time-unit="timeUnit"
            :start-date="startDate"
            @edit="emit('edit', $event)"
            @dragstart="onDragStart"
            @request-move="onRequestMove"
          />
          <div
            v-if="tasksByStatus[col.key].length === 0"
            class="text-center text-[11px] text-slate-400 italic py-6 border-2 border-dashed border-slate-200 rounded-lg"
          >
            Suelta aquí para mover
          </div>
        </div>
      </div>
    </div>

    <UModal
      :open="confirmOpen"
      :ui="{ content: 'sm:max-w-md bg-white' }"
      @update:open="$event ? null : cancelConfirm()"
    >
      <template #content>
        <div class="p-5">
          <h3 class="text-base font-semibold text-slate-900 mb-1">
            Mover tarea
          </h3>
          <p class="text-sm text-slate-600 mb-3">
            <span class="font-medium">{{ pendingMove?.task.name }}</span>
          </p>

          <div class="mb-4">
            <span class="text-xs text-slate-600 block mb-1">Destino</span>
            <div class="inline-flex rounded-lg border bg-slate-50 p-1 text-sm w-full">
              <button
                v-for="col in columns"
                :key="col.key"
                type="button"
                :disabled="pendingMove?.task.status === col.key"
                :class="[
                  'flex-1 px-2 py-1 rounded-md flex items-center justify-center gap-1 transition-colors text-xs',
                  pendingMove?.target === col.key
                    ? 'bg-primary text-white'
                    : pendingMove?.task.status === col.key
                      ? 'text-slate-400 cursor-not-allowed'
                      : 'text-slate-600 hover:bg-white',
                ]"
                @click="changeMoveTarget(col.key)"
              >
                <UIcon :name="col.icon" class="w-3.5 h-3.5" />
                {{ col.label }}
              </button>
            </div>
          </div>

          <div
            v-if="pendingPredecessorWarning"
            class="bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded px-3 py-2 mb-3"
          >
            <div class="flex items-start gap-1.5">
              <UIcon name="i-heroicons-exclamation-triangle" class="w-4 h-4 flex-shrink-0 mt-0.5" />
              <div>
                <div class="font-semibold mb-0.5">
                  {{ pendingPredecessorWarning.length === 1
                    ? 'Predecesor sin completar'
                    : `${pendingPredecessorWarning.length} predecesores sin completar` }}
                </div>
                <ul class="list-disc list-inside space-y-0.5">
                  <li v-for="p in pendingPredecessorWarning" :key="p.id" class="truncate">
                    {{ p.name }}
                  </li>
                </ul>
                <div class="mt-1 text-[11px] text-amber-700">
                  Puedes continuar de todos modos.
                </div>
              </div>
            </div>
          </div>

          <div v-if="pendingMove?.target === 'in_progress'" class="space-y-3">
            <label class="block">
              <span class="text-xs text-slate-600">Fecha de inicio real</span>
              <input
                v-model="pending.actualStart"
                type="date"
                class="mt-1 w-full text-sm border border-slate-200 rounded px-2 py-1.5"
              >
            </label>
            <p class="text-[11px] text-slate-500">
              Si la tarea estaba completada, se limpiará la fecha de fin.
            </p>
          </div>

          <div v-else-if="pendingMove?.target === 'completed'" class="space-y-3">
            <label class="block">
              <span class="text-xs text-slate-600">Fecha de inicio real</span>
              <input
                v-model="pending.actualStart"
                type="date"
                class="mt-1 w-full text-sm border border-slate-200 rounded px-2 py-1.5"
              >
            </label>
            <label class="block">
              <span class="text-xs text-slate-600">Fecha de fin real</span>
              <input
                v-model="pending.actualFinish"
                type="date"
                class="mt-1 w-full text-sm border border-slate-200 rounded px-2 py-1.5"
              >
            </label>
            <p class="text-[11px] text-slate-500">El progreso quedará en 100%.</p>
          </div>

          <div v-else class="space-y-2">
            <div class="bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded px-3 py-2">
              <UIcon name="i-heroicons-exclamation-triangle" class="w-4 h-4 inline -mt-0.5" />
              Se borrarán las fechas reales y el progreso volverá a 0%.
            </div>
          </div>

          <div class="flex justify-end gap-2 mt-5">
            <UButton size="sm" color="neutral" variant="ghost" @click="cancelConfirm">Cancelar</UButton>
            <UButton size="sm" color="primary" @click="applyConfirm">Confirmar</UButton>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
