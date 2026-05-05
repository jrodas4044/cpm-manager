export type TimeUnit = 'hours' | 'days' | 'weeks'

export interface Project {
  id: string
  name: string
  description?: string
  time_unit: TimeUnit
  start_date?: string
  created_at: string
}

export function unitShort(unit: TimeUnit): string {
  return { hours: 'h', days: 'd', weeks: 'sem' }[unit]
}

export function unitPlural(unit: TimeUnit): string {
  return { hours: 'horas', days: 'días', weeks: 'semanas' }[unit]
}

export interface Task {
  id: string
  project_id: string
  name: string
  optimistic_duration: number
  most_likely_duration: number
  pessimistic_duration: number
  assignee?: string
  start_date?: string
  actual_start?: string
  actual_finish?: string
  actual_duration?: number
  remaining_duration?: number
  status: 'pending' | 'in_progress' | 'completed'
  progress: number
  created_at: string
}

export function pertDuration(task: Pick<Task, 'optimistic_duration' | 'most_likely_duration' | 'pessimistic_duration'>): number {
  return (task.optimistic_duration + 4 * task.most_likely_duration + task.pessimistic_duration) / 6
}

export function effectiveDuration(
  task: Pick<Task, 'status' | 'actual_start' | 'actual_duration' | 'remaining_duration' | 'optimistic_duration' | 'most_likely_duration' | 'pessimistic_duration'>,
  today: Date,
  unit: TimeUnit,
): number {
  if (task.status === 'completed'
      && task.actual_duration != null
      && task.actual_duration > 0) {
    return task.actual_duration
  }
  if (task.status === 'in_progress'
      && task.actual_start
      && task.remaining_duration != null
      && task.remaining_duration >= 0) {
    const start = parseISODate(task.actual_start)
    if (start) {
      const elapsed = Math.max(0, unitsBetween(today, start, unit))
      return elapsed + task.remaining_duration
    }
  }
  return pertDuration(task)
}

export interface TaskDependency {
  id: string
  task_id: string
  depends_on_id: string
}

export type TrackingStatus =
  | 'not_started'
  | 'on_track'
  | 'ahead'
  | 'minor_delay'
  | 'critical_delay'
  | 'done'

export interface CpmTask extends Task {
  duration: number
  es: number
  ef: number
  ls: number
  lf: number
  slack: number          // total slack (LS - ES)
  freeSlack: number      // free slack (min(ES of successors) - EF)
  variance: number       // PERT variance ((P - O) / 6)^2
  stdDev: number         // sqrt(variance)
  isCritical: boolean
  isNearCritical: boolean
  // Plan (PERT-only) shadow values, useful to compare plan vs. effective in UI.
  plannedDuration: number
  plannedEs: number
  plannedEf: number
  plannedLs: number
  plannedLf: number
  // Tracking (derived from progress + dates + today)
  expectedProgress: number   // 0..100
  progressDelta: number      // expectedProgress - progress (puntos %)
  delayUnits: number         // atraso en unidades del proyecto (puede ser negativo = adelanto)
  slackConsumed: number      // delayUnits / slack; Infinity si slack=0 y hay atraso
  spi: number                // progress / expectedProgress (1 = a tiempo)
  trackingStatus: TrackingStatus
}

export interface CpmResult {
  tasks: CpmTask[]
  criticalPath: string[]
  nearCriticalIds: string[]
  totalDuration: number
  projectVariance: number
  projectStdDev: number
  plannedTotalDuration: number
  durationDelta: number
}

export interface ProjectMetrics {
  plannedFinishDate: Date | null
  effectiveFinishDate: Date | null
  durationDelta: number
  globalProgress: number          // 0..100, weighted by duration
  averageSpi: number              // weighted, excluding not_started/done; 1 if no active tasks
  delayedCount: number
  criticalCount: number
  totalCount: number
  delayedTasks: CpmTask[]         // sorted by slackConsumed desc
  upcomingTasks: CpmTask[]        // up to 5
  deviatedClosedTasks: CpmTask[]  // sorted by |duration - plannedDuration| desc
  criticalPathLabel: string       // "A → B → D" or "—"
}

export interface SCurveSeries {
  labels: number[]
  planSeries: number[]
  effectiveSeries: number[]
  todayOffset: number | null
  todayProgress: number
}

export interface SpiSeries {
  taskNames: string[]
  spiValues: number[]
  colors: string[]
}

export interface DistributionSeries {
  bucketLabels: string[]
  bucketCounts: number[]
  bucketColors: string[]
  totalTasks: number
}

export interface ChartsData {
  sCurve: SCurveSeries
  spi: SpiSeries
  distribution: DistributionSeries
}

export const NEAR_CRITICAL_THRESHOLD = 2

/**
 * Standard normal cumulative distribution function via Abramowitz-Stegun approximation.
 * Returns P(Z ≤ z) where Z ~ N(0,1).
 */
export function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1
  const x = Math.abs(z) / Math.sqrt(2)
  const t = 1 / (1 + 0.3275911 * x)
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x)
  return 0.5 * (1 + sign * y)
}

/**
 * Probability that the project finishes by `targetDuration`, given mean and stdDev.
 * Uses normal approximation per central limit theorem.
 */
export function probabilityByTarget(targetDuration: number, mean: number, stdDev: number): number {
  if (stdDev <= 0) return targetDuration >= mean ? 1 : 0
  return normalCdf((targetDuration - mean) / stdDev)
}

export function offsetToDate(startDate: string | undefined, offset: number, unit: TimeUnit): Date | null {
  if (!startDate) return null
  const base = new Date(startDate + 'T00:00:00')
  if (isNaN(base.getTime())) return null
  const result = new Date(base)
  if (unit === 'hours') {
    result.setHours(result.getHours() + offset)
  } else if (unit === 'weeks') {
    result.setDate(result.getDate() + offset * 7)
  } else {
    result.setDate(result.getDate() + offset)
  }
  return result
}

export function formatRealDate(date: Date | null, unit: TimeUnit): string {
  if (!date) return ''
  if (unit === 'hours') {
    return date.toLocaleString('es', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString('es', { day: '2-digit', month: 'short' })
}

/**
 * Parses a 'YYYY-MM-DD' string as a local-time date at midnight.
 * Returns null on invalid input.
 */
export function parseISODate(s: string | undefined | null): Date | null {
  if (!s) return null
  const d = new Date(s + 'T00:00:00')
  return isNaN(d.getTime()) ? null : d
}

/**
 * Difference in project-time-unit between two dates (later - earlier).
 * Negative if `later` is before `earlier`.
 */
export function unitsBetween(later: Date, earlier: Date, unit: TimeUnit): number {
  const ms = later.getTime() - earlier.getTime()
  if (unit === 'hours') return ms / (1000 * 60 * 60)
  if (unit === 'weeks') return ms / (1000 * 60 * 60 * 24 * 7)
  return ms / (1000 * 60 * 60 * 24)
}

export interface TrackingInput {
  progress: number
  status: Task['status']
  actual_start?: string
  actual_finish?: string
  taskStartDate?: string
  es: number
  duration: number
  slack: number
  isCritical: boolean
  projectStart?: string
  unit: TimeUnit
  today: Date
}

export interface TrackingOutput {
  expectedProgress: number
  progressDelta: number
  delayUnits: number
  slackConsumed: number
  spi: number
  trackingStatus: TrackingStatus
}

export function computeTracking(input: TrackingInput): TrackingOutput {
  const {
    progress, status, actual_start, actual_finish, taskStartDate,
    es, duration, slack, isCritical,
    projectStart, unit, today,
  } = input

  const isDone = status === 'completed' || progress >= 100 || !!actual_finish

  if (isDone) {
    return {
      expectedProgress: 100,
      progressDelta: 100 - progress,
      delayUnits: 0,
      slackConsumed: 0,
      spi: 1,
      trackingStatus: 'done',
    }
  }

  const referenceStart =
    parseISODate(actual_start) ??
    parseISODate(taskStartDate) ??
    (projectStart ? offsetToDate(projectStart, es, unit) : null)

  if (!referenceStart) {
    return {
      expectedProgress: 0,
      progressDelta: -progress,
      delayUnits: 0,
      slackConsumed: 0,
      spi: 1,
      trackingStatus: 'not_started',
    }
  }

  const elapsed = unitsBetween(today, referenceStart, unit)

  if (elapsed < 0) {
    return {
      expectedProgress: 0,
      progressDelta: -progress,
      delayUnits: 0,
      slackConsumed: 0,
      spi: 1,
      trackingStatus: 'not_started',
    }
  }

  const rawExpected = duration > 0 ? (elapsed / duration) * 100 : 0
  const expectedProgress = Math.max(0, Math.min(100, rawExpected))

  const progressDelta = expectedProgress - progress
  const delayUnits = (progressDelta / 100) * duration
  const spi = expectedProgress > 0 ? progress / expectedProgress : 1

  const slackConsumed = slack > 0
    ? delayUnits / slack
    : (delayUnits > 0 ? Infinity : 0)

  let trackingStatus: TrackingStatus
  if (progressDelta < 0) {
    trackingStatus = 'ahead'
  } else if (progressDelta === 0) {
    trackingStatus = 'on_track'
  } else if (isCritical && delayUnits > 0) {
    trackingStatus = 'critical_delay'
  } else if (slackConsumed <= 1) {
    trackingStatus = 'minor_delay'
  } else {
    trackingStatus = 'critical_delay'
  }

  return { expectedProgress, progressDelta, delayUnits, slackConsumed, spi, trackingStatus }
}
