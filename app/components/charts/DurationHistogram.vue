<script setup lang="ts">
import { Bar } from 'vue-chartjs'
import type { ChartData, ChartOptions } from 'chart.js'
import type { HistogramSeries } from '~/types'
import '~/lib/chart'

const props = defineProps<{
  data: HistogramSeries
  unitShortLabel: string
}>()

const isEmpty = computed(() => props.data.taskNames.length === 0)

const chartData = computed<ChartData<'bar'>>(() => ({
  labels: props.data.taskNames,
  datasets: [
    {
      label: 'Plan',
      data: props.data.plannedDurations,
      backgroundColor: '#94a3b8',
      borderWidth: 0,
    },
    {
      label: 'Real',
      data: props.data.actualDurations,
      backgroundColor: props.data.realColors,
      borderWidth: 0,
    },
  ],
}))

const chartOptions = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  scales: {
    x: { ticks: { maxRotation: 45, autoSkip: false, font: { size: 10 } } },
    y: { title: { display: true, text: `Duración (${props.unitShortLabel})` }, beginAtZero: true },
  },
  plugins: {
    legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 10 } } },
    tooltip: {
      callbacks: {
        label: ctx => `${ctx.dataset.label}: ${(ctx.parsed.y as number).toFixed(2)} ${props.unitShortLabel}`,
      },
    },
  },
}))
</script>

<template>
  <div class="h-64">
    <div v-if="isEmpty" class="h-full flex items-center justify-center text-xs text-slate-400">
      No hay tareas cerradas con duración real registrada
    </div>
    <Bar v-else :data="chartData" :options="chartOptions" />
  </div>
</template>
