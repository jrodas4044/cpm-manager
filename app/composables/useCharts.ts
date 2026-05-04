import {
  parseISODate,
  unitsBetween,
  type CpmResult,
  type Project,
  type ChartsData,
  type SCurveSeries,
  type SpiSeries,
  type HistogramSeries,
} from '~/types'

const SPI_GREEN = '#10b981'
const SPI_AMBER = '#f59e0b'
const SPI_RED = '#e11d48'

function spiColor(spi: number): string {
  if (spi >= 0.95) return SPI_GREEN
  if (spi >= 0.85) return SPI_AMBER
  return SPI_RED
}

function cumulativeProgressAt(
  t: number,
  starts: number[],
  durations: number[],
  totalDur: number,
): number {
  if (totalDur <= 0) return 0
  let acc = 0
  for (let i = 0; i < starts.length; i++) {
    const d = durations[i]!
    if (d <= 0) continue
    const fraction = Math.max(0, Math.min(1, (t - starts[i]!) / d))
    acc += fraction * (d / totalDur)
  }
  return acc * 100
}

function buildSCurve(cpm: CpmResult, project: Project | null): SCurveSeries {
  const tasks = cpm.tasks
  if (tasks.length === 0) {
    return { labels: [], planSeries: [], effectiveSeries: [], todayOffset: null, todayProgress: 0 }
  }

  const totalRange = Math.max(cpm.plannedTotalDuration, cpm.totalDuration)
  if (totalRange <= 0) {
    return { labels: [], planSeries: [], effectiveSeries: [], todayOffset: null, todayProgress: 0 }
  }

  const TICKS = 31
  const labels: number[] = []
  for (let k = 0; k < TICKS; k++) labels.push((k / (TICKS - 1)) * totalRange)

  const plannedStarts = tasks.map(t => t.plannedEs)
  const plannedDurations = tasks.map(t => t.plannedDuration)
  const totalPlannedDur = plannedDurations.reduce((s, d) => s + d, 0)

  const effStarts = tasks.map(t => t.es)
  const effDurations = tasks.map(t => t.duration)
  const totalEffDur = effDurations.reduce((s, d) => s + d, 0)

  const planSeries = labels.map(t =>
    cumulativeProgressAt(t, plannedStarts, plannedDurations, totalPlannedDur),
  )
  const effectiveSeries = labels.map(t =>
    cumulativeProgressAt(t, effStarts, effDurations, totalEffDur),
  )

  let todayOffset: number | null = null
  if (project?.start_date) {
    const start = parseISODate(project.start_date)
    if (start) {
      const offset = unitsBetween(new Date(), start, project.time_unit)
      if (offset >= 0 && offset <= totalRange) todayOffset = offset
    }
  }

  const todayProgress = totalEffDur > 0
    ? tasks.reduce((s, t) => s + t.progress * t.duration, 0) / totalEffDur
    : 0

  return { labels, planSeries, effectiveSeries, todayOffset, todayProgress }
}

function buildSpi(cpm: CpmResult): SpiSeries {
  const active = cpm.tasks
    .filter(t => t.status === 'in_progress')
    .sort((a, b) => a.spi - b.spi)
  return {
    taskNames: active.map(t => t.name),
    spiValues: active.map(t => t.spi),
    colors: active.map(t => spiColor(t.spi)),
  }
}

function buildHistogram(cpm: CpmResult): HistogramSeries {
  const closed = cpm.tasks
    .filter(t =>
      t.status === 'completed'
      && t.actual_duration != null
      && Math.abs(t.duration - t.plannedDuration) > 0.01,
    )
    .sort((a, b) =>
      Math.abs(b.duration - b.plannedDuration) - Math.abs(a.duration - a.plannedDuration),
    )
  return {
    taskNames: closed.map(t => t.name),
    plannedDurations: closed.map(t => t.plannedDuration),
    actualDurations: closed.map(t => t.duration),
    realColors: closed.map(t => t.duration > t.plannedDuration ? SPI_RED : SPI_GREEN),
  }
}

export function useCharts(cpm: CpmResult, project: Project | null): ChartsData {
  return {
    sCurve: buildSCurve(cpm, project),
    spi: buildSpi(cpm),
    histogram: buildHistogram(cpm),
  }
}
