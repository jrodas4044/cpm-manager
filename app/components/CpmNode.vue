<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
import type { CpmTask } from '~/types'

defineProps<{ data: { task: CpmTask; unit: string } }>()

function fmt(n: number): string {
  return Number.isInteger(n) ? n.toString() : n.toFixed(2)
}
</script>

<template>
  <div
    :class="[
      'rounded border-2 bg-white text-xs w-48 shadow-sm',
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

    <div class="px-2 py-1 text-center text-[10px] text-gray-500 border-b border-gray-100">
      PERT (O/M/P): {{ data.task.optimistic_duration }}/{{ data.task.most_likely_duration }}/{{ data.task.pessimistic_duration }}
      → <strong class="text-gray-700">{{ fmt(data.task.duration) }}{{ data.unit }}</strong>
    </div>

    <div class="px-2 py-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-gray-600">
      <span class="text-gray-400">ES</span><span class="font-mono">{{ fmt(data.task.es) }}</span>
      <span class="text-gray-400">EF</span><span class="font-mono">{{ fmt(data.task.ef) }}</span>
      <span class="text-gray-400">LS</span><span class="font-mono">{{ fmt(data.task.ls) }}</span>
      <span class="text-gray-400">LF</span><span class="font-mono">{{ fmt(data.task.lf) }}</span>
    </div>

    <div
      :class="[
        'px-2 py-1 rounded-b border-t text-center font-medium',
        data.task.isCritical
          ? 'bg-red-50 border-red-200 text-red-600'
          : 'bg-gray-50 border-gray-200 text-gray-500'
      ]"
    >
      Holgura: {{ fmt(data.task.slack) }}{{ data.unit }}
    </div>

    <Handle type="source" :position="Position.Right" />
  </div>
</template>
