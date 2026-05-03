<script setup lang="ts">
import type { Task, TaskDependency, CpmTask } from '~/types'

const route = useRoute()
const projectId = route.params.id as string

const { fetchProject } = useProjects()
const { fetchTasks, fetchDependencies, createTask, updateTask, deleteTask } = useTasks()

const project = ref<{ name: string; description?: string } | null>(null)
const rawTasks = ref<Task[]>([])
const dependencies = ref<TaskDependency[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const cpmResult = computed(() => useCpm(rawTasks.value, dependencies.value))
const cpmTasks = computed(() => cpmResult.value.tasks)
const totalDuration = computed(() => cpmResult.value.totalDuration)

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

async function handleSaved(taskData: Task, deps: string[]) {
  showForm.value = false
  try {
    if (editingTask.value) {
      const updated = await updateTask(editingTask.value.id, {
        name: taskData.name,
        duration: taskData.duration,
        assignee: taskData.assignee,
        start_date: taskData.start_date,
        status: taskData.status,
      }, deps)
      rawTasks.value = rawTasks.value.map(t => t.id === updated.id ? updated : t)
    } else {
      const created = await createTask({
        project_id: projectId,
        name: taskData.name,
        duration: taskData.duration,
        assignee: taskData.assignee,
        start_date: taskData.start_date,
        status: taskData.status,
      }, deps)
      rawTasks.value = [...rawTasks.value, created]
    }
    dependencies.value = await fetchDependencies(projectId)
  } catch (e: any) {
    error.value = e.message
  }
}

async function handleDelete(id: string) {
  if (!confirm('¿Eliminar esta tarea?')) return
  await deleteTask(id)
  rawTasks.value = rawTasks.value.filter(t => t.id !== id)
  dependencies.value = dependencies.value.filter(d => d.task_id !== id && d.depends_on_id !== id)
}

onMounted(load)
</script>

<template>
  <div class="h-[calc(100vh-120px)] flex flex-col">
    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-heroicons-arrow-path" class="animate-spin w-8 h-8 text-gray-400" />
    </div>

    <UAlert v-else-if="error" color="red" :description="error" />

    <template v-else>
      <div class="flex items-center gap-3 mb-4">
        <UButton icon="i-heroicons-arrow-left" variant="ghost" to="/" />
        <div>
          <h1 class="text-xl font-bold">{{ project?.name }}</h1>
          <p v-if="project?.description" class="text-sm text-gray-500">{{ project.description }}</p>
        </div>
      </div>

      <div class="flex gap-4 flex-1 min-h-0">
        <div class="w-72 flex-shrink-0 bg-white rounded-lg border p-4 flex flex-col">
          <TaskList
            :tasks="cpmTasks"
            :dependencies="dependencies"
            :total-duration="totalDuration"
            @add="openAddForm"
            @edit="openEditForm"
            @delete="handleDelete"
          />
        </div>

        <div class="flex-1 bg-white rounded-lg border overflow-hidden">
          <CpmGraph :tasks="cpmTasks" :dependencies="dependencies" />
        </div>
      </div>
    </template>

    <TaskForm
      :open="showForm"
      :project-id="projectId"
      :tasks="rawTasks"
      :editing="editingTask"
      :current-deps="editingDeps"
      @close="showForm = false"
      @saved="handleSaved"
    />
  </div>
</template>
