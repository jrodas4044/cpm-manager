<script setup lang="ts">
import type { Task } from '~/types'

const props = defineProps<{
  open: boolean
  projectId: string
  tasks: Task[]
  editing?: Task
  currentDeps?: string[]
}>()

const emit = defineEmits<{
  close: []
  saved: [task: Task, deps: string[]]
}>()

const form = reactive({
  name: '',
  duration: 1,
  assignee: '',
  start_date: '',
  status: 'pending' as Task['status'],
  deps: [] as string[],
})

watch(() => props.open, (val) => {
  if (val) {
    if (props.editing) {
      form.name = props.editing.name
      form.duration = props.editing.duration
      form.assignee = props.editing.assignee ?? ''
      form.start_date = props.editing.start_date ?? ''
      form.status = props.editing.status
      form.deps = props.currentDeps ?? []
    } else {
      form.name = ''
      form.duration = 1
      form.assignee = ''
      form.start_date = ''
      form.status = 'pending'
      form.deps = []
    }
  }
})

const statusOptions = [
  { label: 'Pendiente', value: 'pending' },
  { label: 'En progreso', value: 'in_progress' },
  { label: 'Completada', value: 'completed' },
]

const availablePredecessors = computed(() =>
  props.tasks.filter(t => t.id !== props.editing?.id)
)

function submit() {
  if (!form.name.trim() || form.duration < 1) return
  const taskData = {
    name: form.name.trim(),
    duration: form.duration,
    assignee: form.assignee.trim() || undefined,
    start_date: form.start_date || undefined,
    status: form.status,
  }
  emit('saved', { ...taskData, id: '', project_id: props.projectId, created_at: '' } as Task, form.deps)
}
</script>

<template>
  <UModal :open="open" title="Tarea" @update:open="$emit('close')">
    <template #body>
      <form class="space-y-4" @submit.prevent="submit">
        <UFormField label="Nombre" required>
          <UInput v-model="form.name" placeholder="Ej: Cimentación" autofocus />
        </UFormField>

        <UFormField label="Duración (días)" required>
          <UInput v-model.number="form.duration" type="number" :min="1" />
        </UFormField>

        <UFormField label="Responsable">
          <UInput v-model="form.assignee" placeholder="Nombre del responsable" />
        </UFormField>

        <UFormField label="Fecha inicio estimada">
          <UInput v-model="form.start_date" type="date" />
        </UFormField>

        <UFormField label="Estado">
          <USelect v-model="form.status" :items="statusOptions" />
        </UFormField>

        <UFormField v-if="availablePredecessors.length > 0" label="Predecesoras">
          <div class="space-y-1">
            <label
              v-for="t in availablePredecessors"
              :key="t.id"
              class="flex items-center gap-2 cursor-pointer"
            >
              <input
                type="checkbox"
                :value="t.id"
                v-model="form.deps"
                class="rounded"
              />
              <span class="text-sm">{{ t.name }} ({{ t.duration }}d)</span>
            </label>
          </div>
        </UFormField>

        <div class="flex gap-3 justify-end pt-2">
          <UButton variant="ghost" type="button" @click="$emit('close')">Cancelar</UButton>
          <UButton type="submit" :disabled="!form.name.trim() || form.duration < 1">
            {{ editing ? 'Guardar cambios' : 'Crear tarea' }}
          </UButton>
        </div>
      </form>
    </template>
  </UModal>
</template>
