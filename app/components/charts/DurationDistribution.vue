<script setup lang="ts">
import { Bar } from 'vue-chartjs'
import type { ChartData, ChartOptions } from 'chart.js'
import type { DistributionSeries } from '~/types'
import '~/lib/chart'

const props = defineProps<{
  data: DistributionSeries
}>()

const isEmpty = computed(() => props.data.totalTasks === 0)

const chartData = computed<ChartData<'bar'>>(() => ({
  labels: props.data.bucketLabels,
  datasets: [
    {
      label: 'Tareas',
      data: props.data.bucketCounts,
      backgroundColor: props.data.bucketColors,
      borderWidth: 0,
    },
  ],
}))

const chartOptions = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  scales: {
    x: { ticks: { font: { size: 10 } }, title: { display: true, text: 'Desviación (% del plan)' } },
    y: {
      title: { display: true, text: '# de tareas' },
      beginAtZero: true,
      ticks: { stepSize: 1, precision: 0 },
    },
  },
  plugins: {
    legend: { display: false },
    tooltip: {
      callbacks: {
        label: ctx => `${ctx.parsed.y} tarea${ctx.parsed.y === 1 ? '' : 's'}`,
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
