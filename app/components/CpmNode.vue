<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
import type { CpmTask } from '~/types'

const props = defineProps<{ data: { task: CpmTask; unit: string } }>()

function fmt(n: number): string {
  return Number.isInteger(n) ? n.toString() : n.toFixed(2)
}

const statusConfig = {
  pending:     { label: 'Pendiente',   icon: 'i-heroicons-clock',        dot: 'bg-slate-400',    text: 'text-slate-600',    pill: 'bg-slate-100 text-slate-700' },
  in_progress: { label: 'En progreso', icon: 'i-heroicons-bolt',         dot: 'bg-blue-500',    text: 'text-blue-700',    pill: 'bg-blue-100 text-blue-700' },
  completed:   { label: 'Completada',  icon: 'i-heroicons-check-circle', dot: 'bg-emerald-500', text: 'text-emerald-700', pill: 'bg-emerald-100 text-emerald-700' },
} as const

const status = computed(() => statusConfig[props.data.task.status])
const isCritical = computed(() => props.data.task.isCritical)
</script>

<template>
  <div
    :class="[
      'rounded-xl bg-white shadow-md w-56 overflow-hidden transition-all',
      isCritical
        ? 'ring-2 ring-rose-500 ring-offset-1 shadow-rose-200/50'
        : 'ring-1 ring-slate-200 hover:shadow-lg'
    ]"
  >
    <Handle type="target" :position="Position.Left" class="!w-2 !h-2 !bg-slate-400 !border-white" />

    <div
      :class="[
        'px-3 pt-2.5 pb-2 border-b',
        isCritical
          ? 'bg-gradient-to-r from-rose-50 to-rose-100/50 border-rose-200'
          : 'bg-gradient-to-r from-slate-50 to-white border-slate-100'
      ]"
    >
      <div class="flex items-center justify-between gap-2 mb-1.5">
        <h3
          :class="[
            'font-bold text-sm truncate',
            isCritical ? 'text-rose-700' : 'text-slate-800'
          ]"
        >
          {{ data.task.name }}
        </h3>
        <UIcon
          v-if="isCritical"
          name="i-heroicons-fire"
          class="w-4 h-4 text-rose-500 flex-shrink-0"
          :title="'Tarea crítica'"
        />
      </div>
      <div class="flex items-center gap-1.5 text-[10px]">
        <span
          :class="[
            'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full font-medium',
            status.pill
          ]"
        >
          <span :class="['w-1.5 h-1.5 rounded-full', status.dot]" />
          {{ status.label }}
        </span>
        <span v-if="data.task.assignee" class="ml-auto truncate text-slate-500">
          {{ data.task.assignee }}
        </span>
      </div>
    </div>

    <div class="px-3 py-2 bg-amber-50/50 border-b border-amber-100/50">
      <div class="flex items-center justify-between text-[10px]">
        <span class="text-amber-700 font-semibold uppercase tracking-wider">PERT</span>
        <div class="flex items-center gap-1 font-mono text-amber-900">
          <span class="text-emerald-600">{{ data.task.optimistic_duration }}</span>
          <span class="text-slate-400">/</span>
          <span class="font-semibold">{{ data.task.most_likely_duration }}</span>
          <span class="text-slate-400">/</span>
          <span class="text-rose-600">{{ data.task.pessimistic_duration }}</span>
        </div>
      </div>
      <div class="text-center mt-0.5">
        <span class="text-xs text-slate-600">Duración: </span>
        <strong class="text-sm text-slate-900 font-mono">{{ fmt(data.task.duration) }}{{ data.unit }}</strong>
      </div>
    </div>

    <div class="px-3 py-2 grid grid-cols-2 gap-x-3 gap-y-1">
      <div class="flex items-center justify-between text-xs">
        <span class="text-slate-400 font-semibold tracking-wider">ES</span>
        <span class="font-mono font-semibold text-slate-700">{{ fmt(data.task.es) }}</span>
      </div>
      <div class="flex items-center justify-between text-xs">
        <span class="text-slate-400 font-semibold tracking-wider">EF</span>
        <span class="font-mono font-semibold text-slate-700">{{ fmt(data.task.ef) }}</span>
      </div>
      <div class="flex items-center justify-between text-xs">
        <span class="text-slate-400 font-semibold tracking-wider">LS</span>
        <span class="font-mono font-semibold text-slate-700">{{ fmt(data.task.ls) }}</span>
      </div>
      <div class="flex items-center justify-between text-xs">
        <span class="text-slate-400 font-semibold tracking-wider">LF</span>
        <span class="font-mono font-semibold text-slate-700">{{ fmt(data.task.lf) }}</span>
      </div>
    </div>

    <div
      :class="[
        'px-3 py-1.5 text-center text-xs font-semibold flex items-center justify-center gap-1',
        isCritical
          ? 'bg-rose-500 text-white'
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

    <Handle type="source" :position="Position.Right" class="!w-2 !h-2 !bg-slate-400 !border-white" />
  </div>
</template>
