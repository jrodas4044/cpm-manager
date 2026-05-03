<script setup lang="ts">
import type { Project } from '~/types'

const { fetchProjects, deleteProject } = useProjects()
const projects = ref<Project[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

async function load() {
  try {
    projects.value = await fetchProjects()
  } catch (e: any) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

async function handleDelete(id: string) {
  if (!confirm('¿Eliminar este proyecto y todas sus tareas?')) return
  await deleteProject(id)
  projects.value = projects.value.filter(p => p.id !== id)
}

onMounted(load)
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">Proyectos</h1>
      <UButton icon="i-heroicons-plus" to="/projects/new">Nuevo proyecto</UButton>
    </div>

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-heroicons-arrow-path" class="animate-spin w-8 h-8 text-slate-400" />
    </div>

    <UAlert v-else-if="error" color="red" :description="error" class="mb-4" />

    <p v-else-if="projects.length === 0" class="text-center text-slate-400 py-12">
      No hay proyectos aún. ¡Crea el primero!
    </p>

    <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <ProjectCard
        v-for="p in projects"
        :key="p.id"
        :project="p"
        @delete="handleDelete"
      />
    </div>
  </div>
</template>
