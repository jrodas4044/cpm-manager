<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'

const props = defineProps<{ data: { kind: 'start' | 'end' } }>()

const isStart = props.data.kind === 'start'
</script>

<template>
  <div class="relative group">
    <div
      :class="[
        'absolute inset-0 rounded-full blur-xl opacity-50 group-hover:opacity-70 transition-opacity',
        isStart ? 'bg-emerald-400' : 'bg-amber-400'
      ]"
    />

    <div
      :class="[
        'relative rounded-full w-24 h-24 flex flex-col items-center justify-center text-white shadow-2xl ring-4 transition-all duration-200 group-hover:scale-105',
        isStart
          ? 'bg-gradient-to-br from-emerald-400 via-emerald-500 to-emerald-700 ring-emerald-100 shadow-emerald-500/40'
          : 'bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 ring-amber-200/60 shadow-slate-900/40'
      ]"
    >
      <Handle
        v-if="!isStart"
        type="target"
        :position="Position.Left"
        class="!w-3 !h-3 !bg-white !border-2 !border-amber-400"
      />

      <UIcon
        :name="isStart ? 'i-heroicons-play-circle-solid' : 'i-heroicons-flag-solid'"
        :class="['w-8 h-8 drop-shadow-md', isStart ? 'text-white' : 'text-amber-300']"
      />
      <span class="text-[10px] font-bold uppercase tracking-[0.2em] mt-0.5 opacity-95">
        {{ isStart ? 'Inicio' : 'Fin' }}
      </span>

      <Handle
        v-if="isStart"
        type="source"
        :position="Position.Right"
        class="!w-3 !h-3 !bg-white !border-2 !border-emerald-400"
      />
    </div>
  </div>
</template>
