export type TimeUnit = 'hours' | 'days' | 'weeks'

export interface Project {
  id: string
  name: string
  description?: string
  time_unit: TimeUnit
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
