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
  slack: number
  isCritical: boolean
}

export interface CpmResult {
  tasks: CpmTask[]
  criticalPath: string[]
  totalDuration: number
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
