<script setup lang="ts">
import { unitPlural, type Task, type TaskDependency, type CpmTask, type Project } from '~/types'

const route = useRoute()
const projectId = route.params.id as string
const toast = useToast()

const { fetchProject } = useProjects()
const { fetchTasks, fetchDependencies, createTask, updateTask, deleteTask } = useTasks()

const project = ref<Project | null>(null)
const timeUnit = computed(() => project.value?.time_unit ?? 'days')
const startDate = computed(() => project.value?.start_date)
const rawTasks = ref<Task[]>([])
const dependencies = ref<TaskDependency[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const cpmResult = computed(() => useCpm(rawTasks.value, dependencies.value, {
  projectStart: project.value?.start_date,
  unit: project.value?.time_unit,
}))
const cpmTasks = computed(() => cpmResult.value.tasks)
const totalDuration = computed(() => cpmResult.value.totalDuration)
const plannedTotalDuration = computed(() => cpmResult.value.plannedTotalDuration)
const durationDelta = computed(() => cpmResult.value.durationDelta)

type ViewKey = 'tasks' | 'graph' | 'gantt' | 'metrics' | 'calendar' | 'kanban'
const viewTabs = [
  { label: 'Tareas', value: 'tasks', icon: 'i-heroicons-list-bullet' },
  { label: 'Grafo CPM', value: 'graph', icon: 'i-heroicons-share' },
  { label: 'Gantt', value: 'gantt', icon: 'i-heroicons-chart-bar' },
  { label: 'Métricas', value: 'metrics', icon: 'i-heroicons-chart-bar-square' },
  { label: 'Calendario', value: 'calendar', icon: 'i-heroicons-calendar-days' },
  { label: 'Kanban', value: 'kanban', icon: 'i-heroicons-view-columns' },
] as const

const validViews: ReadonlySet<ViewKey> = new Set(viewTabs.map(t => t.value))
const router = useRouter()

function readViewFromQuery(): ViewKey {
  const q = route.query.view
  const v = Array.isArray(q) ? q[0] : q
  return v && validViews.has(v as ViewKey) ? (v as ViewKey) : 'tasks'
}

const view = ref<ViewKey>(readViewFromQuery())

watch(view, (next) => {
  if (route.query.view === next) return
  router.replace({ query: { ...route.query, view: next } })
})

watch(() => route.query.view, () => {
  const next = readViewFromQuery()
  if (next !== view.value) view.value = next
})

const showStats = ref(false)

const taskListRef = ref<{ focusSearch: () => void } | null>(null)

async function load() {
  try {
    const [proj, tasks, deps] = await Promise.all([
      fetchProject(projectId),
      fetchTasks(projectId),
      fetchDependencies(projectId),
    ])
    project.value = proj
    rawTasks.value = tasks
    dependencies.value = deps
  } catch (e: any) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

const showForm = ref(false)
const editingTask = ref<CpmTask | undefined>()
const editingDeps = ref<string[]>([])

function openAddForm() {
  editingTask.value = undefined
  editingDeps.value = []
  showForm.value = true
}

function openEditForm(task: CpmTask) {
  editingTask.value = task
  editingDeps.value = dependencies.value
    .filter(d => d.task_id === task.id)
    .map(d => d.depends_on_id)
  showForm.value = true
}

function onGraphEdit(taskId: string) {
  const task = cpmTasks.value.find(t => t.id === taskId)
  if (task) openEditForm(task)
}

async function handleSaved(taskData: Task, deps: string[]) {
  showForm.value = false
  const isEdit = !!editingTask.value
  try {
    if (editingTask.value) {
      const updated = await updateTask(editingTask.value.id, {
        name: taskData.name,
        optimistic_duration: taskData.optimistic_duration,
        most_likely_duration: taskData.most_likely_duration,
        pessimistic_duration: taskData.pessimistic_duration,
        assignee: taskData.assignee,
        start_date: taskData.start_date,
        actual_start: taskData.actual_start,
        actual_finish: taskData.actual_finish,
        actual_duration: taskData.actual_duration,
        remaining_duration: taskData.remaining_duration,
        status: taskData.status,
        progress: taskData.progress,
      }, deps)
      rawTasks.value = rawTasks.value.map(t => t.id === updated.id ? updated : t)
    } else {
      const created = await createTask({
        project_id: projectId,
        name: taskData.name,
        optimistic_duration: taskData.optimistic_duration,
        most_likely_duration: taskData.most_likely_duration,
        pessimistic_duration: taskData.pessimistic_duration,
        assignee: taskData.assignee,
        start_date: taskData.start_date,
        actual_start: taskData.actual_start,
        actual_finish: taskData.actual_finish,
        actual_duration: taskData.actual_duration,
        remaining_duration: taskData.remaining_duration,
        status: taskData.status,
        progress: taskData.progress,
      }, deps)
      rawTasks.value = [...rawTasks.value, created]
    }
    dependencies.value = await fetchDependencies(projectId)
    toast.add({
      title: isEdit ? 'Tarea actualizada' : 'Tarea creada',
      color: 'success',
      icon: 'i-heroicons-check-circle',
    })
  } catch (e: any) {
    toast.add({
      title: 'Error al guardar',
      description: e.message,
      color: 'error',
      icon: 'i-heroicons-x-circle',
    })
  }
}

async function handleInlineUpdate(id: string, patch: Partial<Task>) {
  try {
    const updated = await updateTask(id, patch)
    rawTasks.value = rawTasks.value.map(t => t.id === id ? updated : t)
  } catch (e: any) {
    toast.add({
      title: 'Error al actualizar',
      description: e.message,
      color: 'error',
      icon: 'i-heroicons-x-circle',
    })
  }
}

async function handleDelete(id: string) {
  const task = rawTasks.value.find(t => t.id === id)
  if (!task) return

  const previousTasks = rawTasks.value
  const previousDeps = dependencies.value
  rawTasks.value = rawTasks.value.filter(t => t.id !== id)
  dependencies.value = dependencies.value.filter(d => d.task_id !== id && d.depends_on_id !== id)

  let undone = false
  toast.add({
    title: 'Tarea eliminada',
    description: `"${task.name}" se eliminará en 5 segundos.`,
    color: 'warning',
    icon: 'i-heroicons-trash',
    duration: 5000,
    actions: [{
      label: 'Deshacer',
      color: 'primary',
      variant: 'soft',
      onClick: () => {
        undone = true
        rawTasks.value = previousTasks
        dependencies.value = previousDeps
        toast.add({
          title: 'Eliminación cancelada',
          color: 'success',
          icon: 'i-heroicons-arrow-uturn-left',
        })
      },
    }],
  })

  setTimeout(async () => {
    if (undone) return
    try {
      await deleteTask(id)
    } catch (e: any) {
      rawTasks.value = previousTasks
      dependencies.value = previousDeps
      toast.add({
        title: 'Error al eliminar',
        description: e.message,
        color: 'error',
        icon: 'i-heroicons-x-circle',
      })
    }
  }, 5000)
}

function onKeydown(e: KeyboardEvent) {
  if (showForm.value) return
  const tag = (e.target as HTMLElement)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return

  if (e.key === 'n' || e.key === 'N') {
    e.preventDefault()
    openAddForm()
  } else if (e.key === '/') {
    e.preventDefault()
    taskListRef.value?.focusSearch()
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const order: ViewKey[] = ['tasks', 'graph', 'gantt', 'metrics', 'calendar', 'kanban']
    const idx = order.indexOf(view.value)
    if (idx !== -1) {
      const next = e.key === 'ArrowLeft'
        ? (idx - 1 + order.length) % order.length
        : (idx + 1) % order.length
      view.value = order[next]!
    }
  }
}

onMounted(() => {
  load()
  window.addEventListener('keydown', onKeydown)
})
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="h-[calc(100vh-120px)] flex flex-col">
    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-heroicons-arrow-path" class="animate-spin w-8 h-8 text-slate-400" />
    </div>

    <UAlert v-else-if="error" color="error" :description="error" />

    <template v-else>
      <div class="flex items-center justify-between gap-3 mb-4">
        <div class="flex items-center gap-3">
          <UButton icon="i-heroicons-arrow-left" variant="ghost" to="/" />
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h1 class="text-xl font-bold">{{ project?.name }}</h1>
              <UBadge v-if="project" color="neutral" variant="soft" size="sm">
                <UIcon name="i-heroicons-clock" class="w-3 h-3 mr-1" />
                {{ unitPlural(project.time_unit) }}
              </UBadge>
              <UBadge v-if="project?.start_date" color="primary" variant="soft" size="sm">
                <UIcon name="i-heroicons-calendar-days" class="w-3 h-3 mr-1" />
                {{ new Date(project.start_date + 'T00:00:00').toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' }) }}
              </UBadge>
              <div class="hidden md:flex items-center gap-1.5 text-[10px] text-slate-400 ml-2">
                <kbd class="px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 font-mono">N</kbd>
                <span>nueva</span>
                <kbd class="px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 font-mono">/</kbd>
                <span>buscar</span>
                <kbd class="px-1.5 py-0.5 rounded border border-slate-300 bg-slate-50 font-mono">←/→</kbd>
                <span>vista</span>
              </div>
            </div>
            <p v-if="project?.description" class="text-sm text-slate-500">{{ project.description }}</p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <UButton
            icon="i-heroicons-chart-pie"
            size="sm"
            color="neutral"
            variant="soft"
            @click="showStats = true"
          >
            Análisis
          </UButton>
          <div class="inline-flex rounded-lg border bg-white p-1 text-sm">
            <button
              v-for="tab in viewTabs"
              :key="tab.value"
              type="button"
              :class="[
                'px-3 py-1 rounded-md flex items-center gap-1 transition-colors',
                view === tab.value
                  ? 'bg-primary text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              ]"
              @click="view = tab.value as ViewKey"
            >
              <UIcon :name="tab.icon" class="w-4 h-4" />
              {{ tab.label }}
            </button>
          </div>
        </div>
      </div>

      <div class="flex flex-1 min-h-0">
        <div class="flex-1 bg-white rounded-lg border overflow-hidden">
          <div v-if="view === 'tasks'" class="h-full p-4 overflow-auto">
            <TaskList
              ref="taskListRef"
              :tasks="cpmTasks"
              :dependencies="dependencies"
              :total-duration="totalDuration"
              :planned-total-duration="plannedTotalDuration"
              :duration-delta="durationDelta"
              :time-unit="timeUnit"
              :start-date="startDate"
              @add="openAddForm"
              @edit="openEditForm"
              @delete="handleDelete"
            />
          </div>
          <CpmGraph
            v-else-if="view === 'graph'"
            :tasks="cpmTasks"
            :dependencies="dependencies"
            :time-unit="timeUnit"
            @edit-task="onGraphEdit"
          />
          <CpmGantt
            v-else-if="view === 'gantt'"
            :tasks="cpmTasks"
            :total-duration="totalDuration"
            :time-unit="timeUnit"
            :start-date="startDate"
          />
          <CpmMetrics
            v-else-if="view === 'metrics'"
            :cpm="cpmResult"
            :project="project"
            :dependencies="dependencies"
            @edit-task="openEditForm"
          />
          <CpmCalendar
            v-else-if="view === 'calendar'"
            :tasks="cpmTasks"
            :project="project"
            :time-unit="timeUnit"
            @update="handleInlineUpdate"
          />
          <CpmKanban
            v-else-if="view === 'kanban'"
            :tasks="cpmTasks"
            :dependencies="dependencies"
            :time-unit="timeUnit"
            :start-date="startDate"
            @edit="openEditForm"
            @update="handleInlineUpdate"
          />
        </div>
      </div>
    </template>

    <TaskForm
      :open="showForm"
      :project-id="projectId"
      :tasks="rawTasks"
      :dependencies="dependencies"
      :editing="editingTask"
      :current-deps="editingDeps"
      :time-unit="timeUnit"
      @close="showForm = false"
      @saved="handleSaved"
    />

    <CpmStatsModal
      v-model:open="showStats"
      :cpm="cpmResult"
      :time-unit="timeUnit"
    />
  </div>
</template>
