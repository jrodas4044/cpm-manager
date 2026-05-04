<script setup lang="ts">
import { pertDuration, unitPlural, unitsBetween, parseISODate, type Task, type TaskDependency, type TimeUnit } from '~/types'
import { detectCycle } from '~/composables/useCpm'

const props = defineProps<{
  open: boolean
  projectId: string
  tasks: Task[]
  dependencies: TaskDependency[]
  editing?: Task
  currentDeps?: string[]
  timeUnit: TimeUnit
}>()

const unitName = computed(() => unitPlural(props.timeUnit))

const emit = defineEmits<{
  close: []
  saved: [task: Task, deps: string[]]
}>()

const form = reactive({
  name: '',
  optimistic_duration: 1,
  most_likely_duration: 1,
  pessimistic_duration: 1,
  assignee: '',
  start_date: '',
  actual_start: '',
  actual_finish: '',
  actual_duration: null as number | null,
  remaining_duration: null as number | null,
  status: 'pending' as Task['status'],
  progress: 0,
  deps: [] as string[],
})

const cycleError = ref<string | null>(null)

watch(() => props.open, (val) => {
  cycleError.value = null
  if (val) {
    if (props.editing) {
      form.name = props.editing.name
      form.optimistic_duration = props.editing.optimistic_duration
      form.most_likely_duration = props.editing.most_likely_duration
      form.pessimistic_duration = props.editing.pessimistic_duration
      form.assignee = props.editing.assignee ?? ''
      form.start_date = props.editing.start_date ?? ''
      form.actual_start = props.editing.actual_start ?? ''
      form.actual_finish = props.editing.actual_finish ?? ''
      form.actual_duration = props.editing.actual_duration ?? null
      form.remaining_duration = props.editing.remaining_duration ?? null
      form.status = props.editing.status
      form.progress = props.editing.progress ?? 0
      form.deps = props.currentDeps ?? []
    } else {
      form.name = ''
      form.optimistic_duration = 1
      form.most_likely_duration = 1
      form.pessimistic_duration = 1
      form.assignee = ''
      form.start_date = ''
      form.actual_start = ''
      form.actual_finish = ''
      form.actual_duration = null
      form.remaining_duration = null
      form.status = 'pending'
      form.progress = 0
      form.deps = []
    }
  }
})

watch(() => form.deps, () => { cycleError.value = null })

const statusOptions = [
  { label: 'Pendiente', value: 'pending' },
  { label: 'En progreso', value: 'in_progress' },
  { label: 'Completada', value: 'completed' },
]

const availablePredecessors = computed(() =>
  props.tasks.filter(t => t.id !== props.editing?.id)
)

const pertEstimate = computed(() => pertDuration({
  optimistic_duration: form.optimistic_duration,
  most_likely_duration: form.most_likely_duration,
  pessimistic_duration: form.pessimistic_duration,
}))

const durationsValid = computed(() =>
  form.optimistic_duration > 0 &&
  form.most_likely_duration > 0 &&
  form.pessimistic_duration > 0 &&
  form.optimistic_duration <= form.most_likely_duration &&
  form.most_likely_duration <= form.pessimistic_duration
)

function todayISO(): string {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function autoFillActualDurationIfNeeded() {
  if (form.actual_duration != null) return
  if (!form.actual_start || !form.actual_finish) return
  const start = parseISODate(form.actual_start)
  const end = parseISODate(form.actual_finish)
  if (!start || !end) return
  const diff = unitsBetween(end, start, props.timeUnit)
  if (diff > 0) form.actual_duration = Math.round(diff * 100) / 100
}

function submit() {
  if (!form.name.trim() || !durationsValid.value) return

  if (typeof form.actual_duration === 'number' && Number.isNaN(form.actual_duration)) {
    form.actual_duration = null
  }
  if (typeof form.remaining_duration === 'number' && Number.isNaN(form.remaining_duration)) {
    form.remaining_duration = null
  }

  if (props.editing && detectCycle(props.editing.id, form.deps, props.dependencies)) {
    cycleError.value = 'Esa selección crea un ciclo de dependencias.'
    return
  }

  if (form.actual_start && form.actual_finish && form.actual_finish < form.actual_start) {
    cycleError.value = 'La fecha real de fin no puede ser anterior a la de inicio.'
    return
  }
  if (form.actual_duration != null && form.actual_duration <= 0) {
    cycleError.value = 'La duración real debe ser mayor a 0.'
    return
  }
  if (form.remaining_duration != null && form.remaining_duration < 0) {
    cycleError.value = 'La duración restante no puede ser negativa.'
    return
  }

  autoFillActualDurationIfNeeded()

  let { actual_start, actual_finish, actual_duration, remaining_duration, status, progress } = form

  if (status === 'in_progress' && !actual_start) {
    actual_start = todayISO()
  }
  if (status === 'completed') {
    if (!actual_finish) actual_finish = todayISO()
    progress = 100
  }
  if (actual_finish) {
    status = 'completed'
    progress = 100
  }
  // remaining_duration solo aplica a in_progress
  if (status !== 'in_progress') {
    remaining_duration = null
  }

  const taskData = {
    name: form.name.trim(),
    optimistic_duration: form.optimistic_duration,
    most_likely_duration: form.most_likely_duration,
    pessimistic_duration: form.pessimistic_duration,
    assignee: form.assignee.trim() || undefined,
    start_date: form.start_date || undefined,
    actual_start: actual_start || undefined,
    actual_finish: actual_finish || undefined,
    actual_duration: actual_duration ?? undefined,
    remaining_duration: remaining_duration ?? undefined,
    status,
    progress,
  }
  emit('saved', { ...taskData, id: '', project_id: props.projectId, created_at: '' } as Task, form.deps)
}
</script>

<template>
  <UModal :open="open" :title="editing ? 'Editar tarea' : 'Nueva tarea'" @update:open="$emit('close')">
    <template #body>
      <form class="space-y-4" @submit.prevent="submit">
        <UFormField label="Nombre" required>
          <UInput v-model="form.name" placeholder="Ej: Cimentación" autofocus />
        </UFormField>

        <div>
          <p class="text-sm font-medium text-slate-700 mb-2">Estimaciones PERT ({{ unitName }}) <span class="text-rose-500">*</span></p>
          <div class="grid grid-cols-3 gap-3">
            <UFormField label="Optimista">
              <UInput v-model.number="form.optimistic_duration" type="number" :min="1" />
            </UFormField>
            <UFormField label="Más probable">
              <UInput v-model.number="form.most_likely_duration" type="number" :min="1" />
            </UFormField>
            <UFormField label="Pesimista">
              <UInput v-model.number="form.pessimistic_duration" type="number" :min="1" />
            </UFormField>
          </div>
          <p class="mt-1 text-xs" :class="durationsValid ? 'text-slate-500' : 'text-rose-500'">
            <template v-if="durationsValid">
              Estimación esperada: <strong>{{ pertEstimate.toFixed(2) }} {{ unitName }}</strong> (fórmula: (O + 4M + P) / 6)
            </template>
            <template v-else>
              Debe cumplirse: optimista ≤ más probable ≤ pesimista, y todos &gt; 0.
            </template>
          </p>
        </div>

        <UFormField label="Responsable">
          <UInput v-model="form.assignee" placeholder="Nombre del responsable" />
        </UFormField>

        <UFormField label="Fecha inicio estimada">
          <UInput v-model="form.start_date" type="date" />
        </UFormField>

        <UFormField label="Estado">
          <USelect v-model="form.status" :items="statusOptions" />
        </UFormField>

        <div class="grid grid-cols-2 gap-3">
          <UFormField label="Inicio real">
            <UInput v-model="form.actual_start" type="date" />
          </UFormField>
          <UFormField label="Fin real">
            <UInput v-model="form.actual_finish" type="date" />
          </UFormField>
        </div>

        <UFormField :label="`Duración real (${unitName})`">
          <UInput
            v-model.number="form.actual_duration"
            type="number"
            :step="0.01"
            :min="0"
            placeholder="Auto desde fechas si vacío"
          />
        </UFormField>

        <UFormField
          v-if="form.status === 'in_progress'"
          :label="`Duración restante (${unitName})`"
        >
          <UInput
            v-model.number="form.remaining_duration"
            type="number"
            :step="0.01"
            :min="0"
            placeholder="Re-estimación de lo que falta"
          />
        </UFormField>

        <UFormField :label="`Progreso: ${form.progress}%`">
          <input
            v-model.number="form.progress"
            type="range"
            min="0"
            max="100"
            step="5"
            class="w-full accent-emerald-500"
          />
          <div class="flex justify-between text-[10px] text-slate-400 mt-0.5">
            <span>0%</span><span>50%</span><span>100%</span>
          </div>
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
              <span class="text-sm">{{ t.name }}</span>
            </label>
          </div>
        </UFormField>

        <UAlert v-if="cycleError" color="red" :description="cycleError" />

        <div class="flex gap-3 justify-end pt-2">
          <UButton variant="ghost" type="button" @click="$emit('close')">Cancelar</UButton>
          <UButton type="submit" :disabled="!form.name.trim() || !durationsValid">
            {{ editing ? 'Guardar cambios' : 'Crear tarea' }}
          </UButton>
        </div>
      </form>
    </template>
  </UModal>
</template>
