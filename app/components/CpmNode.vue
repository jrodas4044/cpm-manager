<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
import type { CpmTask } from '~/types'

defineProps<{ data: { task: CpmTask } }>()
</script>

<template>
  <div
    :class="[
      'rounded border-2 bg-white text-xs w-44 shadow-sm',
      data.task.isCritical ? 'border-red-500 shadow-red-100' : 'border-gray-300'
    ]"
  >
    <Handle type="target" :position="Position.Left" />

    <div
      :class="[
        'px-2 py-1 font-semibold text-sm rounded-t border-b truncate',
        data.task.isCritical ? 'bg-red-50 border-red-200 text-red-700' : 'bg-gray-50 border-gray-200 text-gray-700'
      ]"
    >
      {{ data.task.name }}
    </div>

    <div class="px-2 py-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-gray-600">
      <span class="text-gray-400">ES</span><span class="font-mono">{{ data.task.es }}</span>
      <span class="text-gray-400">EF</span><span class="font-mono">{{ data.task.ef }}</span>
      <span class="text-gray-400">LS</span><span class="font-mono">{{ data.task.ls }}</span>
      <span class="text-gray-400">LF</span><span class="font-mono">{{ data.task.lf }}</span>
    </div>

    <div
      :class="[
        'px-2 py-1 rounded-b border-t text-center font-medium',
        data.task.isCritical
          ? 'bg-red-50 border-red-200 text-red-600'
          : 'bg-gray-50 border-gray-200 text-gray-500'
      ]"
    >
      Holgura: {{ data.task.slack }}d
    </div>

    <Handle type="source" :position="Position.Right" />
  </div>
</template>
