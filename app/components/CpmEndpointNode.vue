<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'

const props = defineProps<{ data: { kind: 'start' | 'end' } }>()

const isStart = props.data.kind === 'start'
</script>

<template>
  <div class="relative group">
    <div
      :class="[
        'absolute inset-0 rounded-full blur-md opacity-40 group-hover:opacity-60 transition-opacity',
        isStart ? 'bg-emerald-400' : 'bg-slate-600'
      ]"
    />

    <div
      :class="[
        'relative rounded-full w-24 h-24 flex flex-col items-center justify-center text-white shadow-xl border-4 transition-transform group-hover:scale-105',
        isStart
          ? 'bg-gradient-to-br from-emerald-400 to-emerald-600 border-emerald-200'
          : 'bg-gradient-to-br from-slate-600 to-slate-800 border-slate-300'
      ]"
    >
      <Handle
        v-if="!isStart"
        type="target"
        :position="Position.Left"
        class="!w-3 !h-3 !bg-white !border-slate-400"
      />

      <UIcon
        :name="isStart ? 'i-heroicons-play-circle' : 'i-heroicons-flag'"
        class="w-7 h-7"
      />
      <span class="text-xs font-bold uppercase tracking-widest mt-0.5">
        {{ isStart ? 'Inicio' : 'Fin' }}
      </span>

      <Handle
        v-if="isStart"
        type="source"
        :position="Position.Right"
        class="!w-3 !h-3 !bg-white !border-emerald-400"
      />
    </div>
  </div>
</template>
