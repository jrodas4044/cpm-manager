<script setup lang="ts">
import { unitPlural, type Project } from '~/types'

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
    <p v-if="project.description" class="text-sm text-slate-500">{{ project.description }}</p>
    <p v-else class="text-sm text-slate-400 italic">Sin descripción</p>
    <template #footer>
      <div class="flex items-center justify-between text-xs text-slate-400">
        <span>Creado: {{ new Date(project.created_at).toLocaleDateString('es') }}</span>
        <UBadge color="neutral" variant="soft" size="xs">
          <UIcon name="i-heroicons-clock" class="w-3 h-3 mr-1" />
          {{ unitPlural(project.time_unit) }}
        </UBadge>
      </div>
    </template>
  </UCard>
</template>
