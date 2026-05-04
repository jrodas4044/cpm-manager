<script setup lang="ts">
import { Bar } from 'vue-chartjs'
import type { ChartData, ChartOptions, Plugin } from 'chart.js'
import type { SpiSeries } from '~/types'
import '~/lib/chart'

const props = defineProps<{
  data: SpiSeries
}>()

const isEmpty = computed(() => props.data.taskNames.length === 0)

const chartData = computed<ChartData<'bar'>>(() => ({
  labels: props.data.taskNames,
  datasets: [
    {
      label: 'SPI',
      data: props.data.spiValues,
      backgroundColor: props.data.colors,
      borderWidth: 0,
    },
  ],
}))

const maxX = computed(() => {
  const observed = props.data.spiValues.length > 0 ? Math.max(...props.data.spiValues) : 1
  return Math.max(1.2, observed * 1.1)
})

const referenceLinePlugin: Plugin<'bar'> = {
  id: 'spi-reference-line',
  afterDatasetsDraw(chart) {
    const x = chart.scales.x
    const y = chart.scales.y
    const xPos = x.getPixelForValue(1)
    const ctx = chart.ctx
    ctx.save()
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.moveTo(xPos, y.top)
    ctx.lineTo(xPos, y.bottom)
    ctx.stroke()
    ctx.restore()
  },
}

const chartOptions = computed<ChartOptions<'bar'>>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  indexAxis: 'y',
  scales: {
    x: { min: 0, max: maxX.value, title: { display: true, text: 'SPI' } },
    y: { ticks: { font: { size: 10 } } },
  },
  plugins: {
    legend: { display: false },
    tooltip: {
      callbacks: {
        label: ctx => `SPI: ${(ctx.parsed.x as number).toFixed(2)}`,
      },
    },
  },
}))
</script>

<template>
  <div class="h-64">
    <div v-if="isEmpty" class="h-full flex items-center justify-center text-xs text-slate-400">
      No hay tareas en progreso para evaluar SPI
    </div>
    <Bar v-else :data="chartData" :options="chartOptions" :plugins="[referenceLinePlugin]" />
  </div>
</template>
