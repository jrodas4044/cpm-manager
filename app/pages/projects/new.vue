<script setup lang="ts">
const { createProject } = useProjects()
const router = useRouter()

const form = reactive({ name: '', description: '' })
const loading = ref(false)
const error = ref<string | null>(null)

async function submit() {
  if (!form.name.trim()) return
  loading.value = true
  error.value = null
  try {
    const project = await createProject(form.name.trim(), form.description.trim() || undefined)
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
