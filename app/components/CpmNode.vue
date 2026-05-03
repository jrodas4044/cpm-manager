<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
import type { CpmTask } from '~/types'

const props = defineProps<{ data: { task: CpmTask; unit: string } }>()

function fmt(n: number): string {
  return Number.isInteger(n) ? n.toString() : n.toFixed(2)
}

const statusConfig = {
  pending:     { label: 'Pendiente',   icon: 'i-heroicons-clock',          color: 'bg-gray-400' },
  in_progress: { label: 'En progreso', icon: 'i-heroicons-bolt',           color: 'bg-blue-500' },
  completed:   { label: 'Completada',  icon: 'i-heroicons-check-circle',   color: 'bg-emerald-500' },
} as const

const status = computed(() => statusConfig[props.data.task.status])
const isCritical = computed(() => props.data.task.isCritical)
</script>

<template>
  <div
    :class="[
      'rounded-xl bg-white shadow-md w-56 overflow-hidden transition-all',
      isCritical
        ? 'ring-2 ring-red-500 ring-offset-1 shadow-red-200/50'
        : 'ring-1 ring-gray-200 hover:shadow-lg'
    ]"
  >
    <Handle type="target" :position="Position.Left" class="!w-2 !h-2 !bg-gray-400 !border-white" />

    <div class="absolute left-0 top-0 bottom-0 w-1" :class="status.color" />

    <div
      :class="[
        'px-3 pt-2 pb-2 border-b',
        isCritical
          ? 'bg-gradient-to-r from-red-50 to-red-100/50 border-red-200'
          : 'bg-gradient-to-r from-gray-50 to-white border-gray-100'
      ]"
    >
      <div class="flex items-center justify-between gap-2 mb-0.5">
        <h3
          :class="[
            'font-bold text-sm truncate',
            isCritical ? 'text-red-700' : 'text-gray-800'
          ]"
        >
          {{ data.task.name }}
        </h3>
        <UIcon
          v-if="isCritical"
          name="i-heroicons-fire"
          class="w-4 h-4 text-red-500 flex-shrink-0"
          :title="'Tarea crítica'"
        />
      </div>
      <div class="flex items-center gap-1 text-[10px] text-gray-500">
        <UIcon :name="status.icon" :class="['w-3 h-3', isCritical ? 'text-red-500' : 'text-gray-400']" />
        <span class="font-medium">{{ status.label }}</span>
        <span v-if="data.task.assignee" class="ml-auto truncate">
          · {{ data.task.assignee }}
        </span>
      </div>
    </div>

    <div class="px-3 py-2 bg-amber-50/50 border-b border-amber-100/50">
      <div class="flex items-center justify-between text-[10px]">
        <span class="text-amber-700 font-semibold uppercase tracking-wider">PERT</span>
        <div class="flex items-center gap-1 font-mono text-amber-900">
          <span class="text-emerald-600">{{ data.task.optimistic_duration }}</span>
          <span class="text-gray-400">/</span>
          <span class="font-semibold">{{ data.task.most_likely_duration }}</span>
          <span class="text-gray-400">/</span>
          <span class="text-rose-600">{{ data.task.pessimistic_duration }}</span>
        </div>
      </div>
      <div class="text-center mt-0.5">
        <span class="text-xs text-gray-600">Duración: </span>
        <strong class="text-sm text-gray-900 font-mono">{{ fmt(data.task.duration) }}{{ data.unit }}</strong>
      </div>
    </div>

    <div class="px-3 py-2 grid grid-cols-2 gap-x-3 gap-y-1">
      <div class="flex items-center justify-between text-xs">
        <span class="text-gray-400 font-semibold tracking-wider">ES</span>
        <span class="font-mono font-semibold text-gray-700">{{ fmt(data.task.es) }}</span>
      </div>
      <div class="flex items-center justify-between text-xs">
        <span class="text-gray-400 font-semibold tracking-wider">EF</span>
        <span class="font-mono font-semibold text-gray-700">{{ fmt(data.task.ef) }}</span>
      </div>
      <div class="flex items-center justify-between text-xs">
        <span class="text-gray-400 font-semibold tracking-wider">LS</span>
        <span class="font-mono font-semibold text-gray-700">{{ fmt(data.task.ls) }}</span>
      </div>
      <div class="flex items-center justify-between text-xs">
        <span class="text-gray-400 font-semibold tracking-wider">LF</span>
        <span class="font-mono font-semibold text-gray-700">{{ fmt(data.task.lf) }}</span>
      </div>
    </div>

    <div
      :class="[
        'px-3 py-1.5 text-center text-xs font-semibold flex items-center justify-center gap-1',
        isCritical
          ? 'bg-red-500 text-white'
          : data.task.slack <= 1
            ? 'bg-amber-100 text-amber-800'
            : 'bg-emerald-50 text-emerald-700'
      ]"
    >
      <UIcon
        :name="isCritical ? 'i-heroicons-exclamation-triangle' : 'i-heroicons-clock'"
        class="w-3.5 h-3.5"
      />
      <span>Holgura: {{ fmt(data.task.slack) }}{{ data.unit }}</span>
    </div>

    <Handle type="source" :position="Position.Right" class="!w-2 !h-2 !bg-gray-400 !border-white" />
  </div>
</template>
