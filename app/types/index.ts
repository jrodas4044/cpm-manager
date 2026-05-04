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
  status: 'pending' | 'in_progress' | 'completed'
  progress: number
  created_at: string
}

export function pertDuration(task: Pick<Task, 'optimistic_duration' | 'most_likely_duration' | 'pessimistic_duration'>): number {
  return (task.optimistic_duration + 4 * task.most_likely_duration + task.pessimistic_duration) / 6
}

export interface TaskDependency {
  id: string
  task_id: string
  depends_on_id: string
}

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
}

export interface CpmResult {
  tasks: CpmTask[]
  criticalPath: string[]
  nearCriticalIds: string[]
  totalDuration: number
  projectVariance: number  // sum of variances on critical path
  projectStdDev: number    // sqrt(projectVariance)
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
