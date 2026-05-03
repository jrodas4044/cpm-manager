<script setup lang="ts">
import type { TimeUnit } from '~/types'

const { createProject } = useProjects()
const router = useRouter()

const form = reactive({
  name: '',
  description: '',
  time_unit: 'days' as TimeUnit,
  start_date: '',
})
const loading = ref(false)
const error = ref<string | null>(null)

const unitOptions = [
  { label: 'Horas', value: 'hours' },
  { label: 'Días', value: 'days' },
  { label: 'Semanas', value: 'weeks' },
]

async function submit() {
  if (!form.name.trim()) return
  loading.value = true
  error.value = null
  try {
    const project = await createProject(
      form.name.trim(),
      form.description.trim() || undefined,
      form.time_unit,
      form.start_date || undefined,
    )
    router.push(`/projects/${project.id}`)
  } catch (e: any) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="max-w-lg mx-auto">
    <div class="flex items-center gap-3 mb-6">
      <UButton icon="i-heroicons-arrow-left" variant="ghost" to="/" />
      <h1 class="text-2xl font-bold">Nuevo proyecto</h1>
    </div>

    <UCard>
      <UAlert v-if="error" color="red" :description="error" class="mb-4" />
      <form class="space-y-4" @submit.prevent="submit">
        <UFormField label="Nombre" required>
          <UInput v-model="form.name" placeholder="Ej: Construcción Edificio A" autofocus />
        </UFormField>
        <UFormField label="Descripción">
          <UTextarea v-model="form.description" placeholder="Descripción opcional..." />
        </UFormField>
        <UFormField label="Unidad de tiempo" required>
          <USelect v-model="form.time_unit" :items="unitOptions" />
          <template #help>
            <span class="text-xs text-slate-500">
              Define cómo se interpretan las duraciones de las tareas. No se puede cambiar después.
            </span>
          </template>
        </UFormField>
        <UFormField label="Fecha de inicio">
          <UInput v-model="form.start_date" type="date" />
          <template #help>
            <span class="text-xs text-slate-500">
              Opcional. Si la defines, las tareas mostrarán fechas reales en lugar de offsets.
            </span>
          </template>
        </UFormField>
        <div class="flex gap-3 justify-end">
          <UButton variant="ghost" to="/">Cancelar</UButton>
          <UButton type="submit" :loading="loading" :disabled="!form.name.trim()">
            Crear proyecto
          </UButton>
        </div>
      </form>
    </UCard>
  </div>
</template>
