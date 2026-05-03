<script setup lang="ts">
import type { Project } from '~/types'

defineProps<{ project: Project }>()
defineEmits<{ delete: [id: string] }>()
</script>

<template>
  <UCard class="hover:shadow-md transition-shadow cursor-pointer">
    <template #header>
      <div class="flex items-center justify-between">
        <NuxtLink :to="`/projects/${project.id}`" class="font-semibold text-lg hover:text-primary">
          {{ project.name }}
        </NuxtLink>
        <UButton
          icon="i-heroicons-trash"
          color="red"
          variant="ghost"
          size="xs"
          @click.prevent="$emit('delete', project.id)"
        />
      </div>
    </template>
    <p v-if="project.description" class="text-sm text-gray-500">{{ project.description }}</p>
    <p v-else class="text-sm text-gray-400 italic">Sin descripción</p>
    <template #footer>
      <span class="text-xs text-gray-400">
        Creado: {{ new Date(project.created_at).toLocaleDateString('es') }}
      </span>
    </template>
  </UCard>
</template>
