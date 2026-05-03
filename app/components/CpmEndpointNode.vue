<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'

const props = defineProps<{ data: { kind: 'start' | 'end' } }>()

const isStart = props.data.kind === 'start'
</script>

<template>
  <div
    class="rounded-full w-20 h-20 flex flex-col items-center justify-center shadow-md border-4 text-white font-bold text-sm"
    :class="isStart ? 'bg-emerald-500 border-emerald-300' : 'bg-slate-700 border-slate-400'"
  >
    <Handle v-if="!isStart" type="target" :position="Position.Left" />
    <span class="uppercase tracking-wide text-xs opacity-80">{{ isStart ? 'Inicio' : 'Fin' }}</span>
    <span class="text-2xl leading-none mt-0.5">{{ isStart ? '▶' : '■' }}</span>
    <Handle v-if="isStart" type="source" :position="Position.Right" />
  </div>
</template>
