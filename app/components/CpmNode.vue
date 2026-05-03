<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
import type { CpmTask } from '~/types'

const props = defineProps<{ data: { task: CpmTask; unit: string } }>()

function fmt(n: number): string {
  return Number.isInteger(n) ? n.toString() : n.toFixed(2)
}

const statusConfig = {
  pending: {
    label: 'Pendiente',
    icon: 'i-heroicons-clock',
    dot: 'bg-slate-400',
    pill: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
  },
  in_progress: {
    label: 'En progreso',
    icon: 'i-heroicons-bolt',
    dot: 'bg-sky-500',
    pill: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
  },
  completed: {
    label: 'Completada',
    icon: 'i-heroicons-check-circle',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  },
} as const

const status = computed(() => statusConfig[props.data.task.status])
const isCritical = computed(() => props.data.task.isCritical)
const isNearCritical = computed(() => props.data.task.isNearCritical)
const slack = computed(() => props.data.task.slack)
</script>

<template>
  <div
    :class="[
      'rounded-2xl w-60 overflow-hidden transition-all',
      isCritical
        ? 'bg-white shadow-xl shadow-rose-500/20 ring-2 ring-rose-500'
        : isNearCritical
          ? 'bg-white shadow-lg shadow-amber-500/15 ring-2 ring-amber-400'
          : 'bg-white shadow-md shadow-slate-900/5 ring-1 ring-slate-200 hover:shadow-lg hover:shadow-slate-900/10 hover:ring-slate-300'
    ]"
  >
    <Handle
      type="target"
      :position="Position.Left"
      :class="[
        '!w-2.5 !h-2.5 !border-2 !border-white',
        isCritical ? '!bg-rose-500' : isNearCritical ? '!bg-amber-500' : '!bg-slate-400'
      ]"
    />

    <div
      :class="[
        'px-3.5 pt-2.5 pb-2.5 border-b',
        isCritical
          ? 'bg-gradient-to-br from-rose-50 via-rose-50/70 to-amber-50/40 border-rose-200/70'
          : isNearCritical
            ? 'bg-gradient-to-br from-amber-50 to-amber-50/40 border-amber-200/70'
            : 'bg-gradient-to-br from-slate-50 to-white border-slate-100'
      ]"
    >
      <div class="flex items-start justify-between gap-2 mb-1.5">
        <h3
          :class="[
            'font-bold text-[15px] leading-tight tracking-tight truncate',
            isCritical ? 'text-rose-900' : isNearCritical ? 'text-amber-900' : 'text-slate-900'
          ]"
        >
          {{ data.task.name }}
        </h3>
        <div
          v-if="isCritical"
          class="flex-shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-lg bg-rose-500 shadow-sm shadow-rose-500/40"
          title="Tarea crítica (holgura = 0)"
        >
          <UIcon name="i-heroicons-fire" class="w-3.5 h-3.5 text-white" />
        </div>
        <div
          v-else-if="isNearCritical"
          class="flex-shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-500 shadow-sm shadow-amber-500/40"
          :title="`Casi crítica (holgura ≤ ${slack.toFixed(1)}${data.unit})`"
        >
          <UIcon name="i-heroicons-exclamation-circle" class="w-3.5 h-3.5 text-white" />
        </div>
      </div>
      <div class="flex items-center gap-1.5 text-[10px]">
        <span :class="['inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full font-semibold', status.pill]">
          <span :class="['w-1.5 h-1.5 rounded-full', status.dot]" />
          {{ status.label }}
        </span>
        <span v-if="data.task.assignee" class="ml-auto truncate text-slate-500 font-medium">
          {{ data.task.assignee }}
        </span>
      </div>
    </div>

    <div class="px-3.5 py-2.5 bg-gradient-to-b from-amber-50/50 to-amber-50/20 border-b border-amber-100/60">
      <div class="flex items-center justify-between mb-1">
        <span class="text-[9px] text-amber-800/80 font-bold uppercase tracking-[0.12em]">
          Estimación PERT
        </span>
        <div class="flex items-center gap-1 font-mono text-[11px] tabular-nums">
          <span class="text-emerald-600 font-semibold" title="Optimista">{{ data.task.optimistic_duration }}</span>
          <span class="text-slate-300">·</span>
          <span class="text-slate-900 font-bold" title="Más probable">{{ data.task.most_likely_duration }}</span>
          <span class="text-slate-300">·</span>
          <span class="text-rose-600 font-semibold" title="Pesimista">{{ data.task.pessimistic_duration }}</span>
        </div>
      </div>
      <div class="flex items-baseline justify-center gap-1.5">
        <span class="text-[10px] text-slate-500 uppercase tracking-wider">Duración</span>
        <strong class="text-base text-slate-900 font-bold font-mono tabular-nums">
          {{ fmt(data.task.duration) }}<span class="text-xs text-slate-400 font-normal ml-0.5">{{ data.unit }}</span>
        </strong>
      </div>
    </div>

    <div class="px-3.5 py-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 bg-slate-50/50">
      <div class="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-white ring-1 ring-slate-200/60">
        <span class="text-[10px] text-slate-400 font-bold tracking-wider">ES</span>
        <span class="font-mono font-bold text-sm text-slate-800 tabular-nums">{{ fmt(data.task.es) }}</span>
      </div>
      <div class="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-white ring-1 ring-slate-200/60">
        <span class="text-[10px] text-slate-400 font-bold tracking-wider">EF</span>
        <span class="font-mono font-bold text-sm text-slate-800 tabular-nums">{{ fmt(data.task.ef) }}</span>
      </div>
      <div class="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-white ring-1 ring-slate-200/60">
        <span class="text-[10px] text-slate-400 font-bold tracking-wider">LS</span>
        <span class="font-mono font-bold text-sm text-slate-800 tabular-nums">{{ fmt(data.task.ls) }}</span>
      </div>
      <div class="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-white ring-1 ring-slate-200/60">
        <span class="text-[10px] text-slate-400 font-bold tracking-wider">LF</span>
        <span class="font-mono font-bold text-sm text-slate-800 tabular-nums">{{ fmt(data.task.lf) }}</span>
      </div>
    </div>

    <div
      :class="[
        'px-3 py-2 text-xs font-bold flex items-center justify-between gap-1.5 tracking-tight',
        isCritical
          ? 'bg-gradient-to-r from-rose-500 to-rose-600 text-white shadow-inner'
          : isNearCritical
            ? 'bg-gradient-to-r from-amber-100 to-amber-200/80 text-amber-900 ring-1 ring-amber-300'
            : 'bg-gradient-to-r from-emerald-50 to-emerald-100/60 text-emerald-800 ring-1 ring-emerald-200'
      ]"
      :title="`Holgura total: ${fmt(slack)}${data.unit} · Holgura libre: ${fmt(data.task.freeSlack)}${data.unit}`"
    >
      <span class="flex items-center gap-1">
        <UIcon
          :name="isCritical ? 'i-heroicons-exclamation-triangle-solid' : isNearCritical ? 'i-heroicons-exclamation-circle' : 'i-heroicons-clock'"
          class="w-3.5 h-3.5"
        />
        <span>Holgura</span>
      </span>
      <span class="font-mono tabular-nums">
        {{ fmt(slack) }}<span class="opacity-60">/</span><span class="opacity-70">{{ fmt(data.task.freeSlack) }}</span>{{ data.unit }}
      </span>
    </div>

    <div
      v-if="data.task.stdDev > 0"
      class="px-3 py-1 text-[9px] font-mono text-slate-500 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between"
      title="Desviación estándar PERT (incertidumbre de la duración)"
    >
      <span class="uppercase tracking-wider">σ PERT</span>
      <span class="font-bold text-slate-700">±{{ data.task.stdDev.toFixed(2) }}{{ data.unit }}</span>
    </div>

    <div v-if="data.task.progress > 0" class="h-1.5 bg-slate-100 relative overflow-hidden" :title="`Progreso: ${data.task.progress}%`">
      <div
        class="absolute inset-y-0 left-0 bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all"
        :style="{ width: `${data.task.progress}%` }"
      />
    </div>

    <Handle
      type="source"
      :position="Position.Right"
      :class="[
        '!w-2.5 !h-2.5 !border-2 !border-white',
        isCritical ? '!bg-rose-500' : isNearCritical ? '!bg-amber-500' : '!bg-slate-400'
      ]"
    />
  </div>
</template>
