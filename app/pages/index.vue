<script setup lang="ts">
import type { Project } from '~/types'

const { fetchProjects, deleteProject } = useProjects()
const toast = useToast()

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
  const project = projects.value.find(p => p.id === id)
  if (!project) return

  const previous = projects.value
  projects.value = projects.value.filter(p => p.id !== id)

  let undone = false
  toast.add({
    title: 'Proyecto eliminado',
    description: `"${project.name}" y todas sus tareas se eliminarán en 5 segundos.`,
    color: 'warning',
    icon: 'i-heroicons-trash',
    duration: 5000,
    actions: [{
      label: 'Deshacer',
      color: 'primary',
      variant: 'soft',
      onClick: () => {
        undone = true
        projects.value = previous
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
      await deleteProject(id)
    } catch (e: any) {
      projects.value = previous
      toast.add({
        title: 'Error al eliminar',
        description: e.message,
        color: 'error',
        icon: 'i-heroicons-x-circle',
      })
    }
  }, 5000)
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

    <UAlert v-else-if="error" color="error" :description="error" class="mb-4" />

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
