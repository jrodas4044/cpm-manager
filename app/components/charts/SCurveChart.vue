<script setup lang="ts">
import { Line } from 'vue-chartjs'
import type { ChartData, ChartOptions } from 'chart.js'
import type { SCurveSeries } from '~/types'
import '~/lib/chart'

const props = defineProps<{
  data: SCurveSeries
  unitShortLabel: string
}>()

const isEmpty = computed(() => props.data.labels.length === 0)

const xScaleFactor = computed(() => {
  const last = props.data.labels[props.data.labels.length - 1] ?? 0
  return (props.unitShortLabel === 'h' && last > 24) ? 1 / 24 : 1
})

const xUnitLabel = computed(() => {
  return xScaleFactor.value === 1 / 24 ? 'd' : props.unitShortLabel
})

const chartData = computed<ChartData<'line'>>(() => {
  const factor = xScaleFactor.value
  const datasets: ChartData<'line'>['datasets'] = [
    {
      label: 'Plan',
      data: props.data.labels.map((x, i) => ({ x: x * factor, y: props.data.planSeries[i]! })) as any,
      borderColor: '#0ea5e9',
      backgroundColor: 'rgba(14, 165, 233, 0.1)',
      tension: 0.2,
      borderWidth: 2,
      pointRadius: 0,
      fill: false,
    },
    {
      label: 'Efectivo',
      data: props.data.labels.map((x, i) => ({ x: x * factor, y: props.data.effectiveSeries[i]! })) as any,
      borderColor: '#94a3b8',
      borderDash: [6, 4],
      backgroundColor: 'transparent',
      tension: 0.2,
      borderWidth: 2,
      pointRadius: 0,
      fill: false,
    },
  ]

  if (props.data.todayOffset != null) {
    datasets.push({
      label: 'Hoy',
      data: [{ x: props.data.todayOffset * factor, y: props.data.todayProgress }] as any,
      borderColor: '#e11d48',
      backgroundColor: '#e11d48',
      pointRadius: 6,
      pointHoverRadius: 8,
      showLine: false,
    })
  }

  return { datasets }
})

const chartOptions = computed<ChartOptions<'line'>>(() => {
  const factor = xScaleFactor.value
  const firstLabel = props.data.labels[0] ?? 0
  const lastLabel = props.data.labels[props.data.labels.length - 1] ?? 1
  return {
    responsive: true,
    maintainAspectRatio: false,
    parsing: false as any,
    scales: {
      x: {
        type: 'linear',
        title: { display: true, text: `Tiempo (${xUnitLabel.value})` },
        min: firstLabel * factor,
        max: lastLabel * factor,
      },
      y: {
        title: { display: true, text: 'Avance acumulado (%)' },
        min: 0,
        max: 100,
      },
    },
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 10 } } },
      tooltip: {
        callbacks: {
          label: ctx => `${ctx.dataset.label}: ${(ctx.parsed.y as number).toFixed(1)}%`,
        },
      },
    },
  }
})
</script>

<template>
  <div class="h-64">
    <div v-if="isEmpty" class="h-full flex items-center justify-center text-xs text-slate-400">
      Sin tareas para graficar
    </div>
    <Line v-else :data="chartData" :options="chartOptions" />
  </div>
</template>
