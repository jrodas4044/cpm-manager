import {
  offsetToDate,
  parseISODate,
  unitsBetween,
  type CpmTask,
  type Project,
  type TimeUnit,
} from '~/types'

export type CalendarState = 'not_started' | 'in_progress' | 'completed' | 'overdue'

export interface CalendarTask {
  task: CpmTask
  plannedStart: Date
  plannedEnd: Date
  actualStart?: Date
  actualEnd?: Date
  actualOpen: boolean
  state: CalendarState
  deviationUnits: number
}

function addUnits(base: Date, offset: number, unit: TimeUnit): Date {
  if (unit === 'hours') {
    return new Date(base.getTime() + offset * 3_600_000)
  }
  const r = new Date(base)
  if (unit === 'weeks') r.setDate(r.getDate() + offset * 7)
  else r.setDate(r.getDate() + offset)
  return r
}

export function startOfDay(d: Date): Date {
  const r = new Date(d)
  r.setHours(0, 0, 0, 0)
  return r
}

export function endOfDay(d: Date): Date {
  const r = new Date(d)
  r.setHours(23, 59, 59, 999)
  return r
}

export function startOfWeek(d: Date): Date {
  const r = startOfDay(d)
  const dow = r.getDay()
  const daysFromMonday = (dow + 6) % 7
  r.setDate(r.getDate() - daysFromMonday)
  return r
}

export function endOfWeek(d: Date): Date {
  const start = startOfWeek(d)
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  return endOfDay(end)
}

export function deriveCalendarTask(
  task: CpmTask,
  project: Pick<Project, 'start_date' | 'time_unit'>,
  today: Date,
): CalendarTask | null {
  const unit = project.time_unit
  const projStart = project.start_date

  const manualStart = parseISODate(task.start_date) ?? undefined
  const esStart = projStart ? offsetToDate(projStart, task.es, unit) ?? undefined : undefined
  const plannedStart: Date | undefined = manualStart ?? esStart
  if (!plannedStart) return null

  const plannedDuration = task.plannedDuration ?? task.duration
  const plannedEnd = addUnits(plannedStart, plannedDuration, unit)

  const actualStart = parseISODate(task.actual_start) ?? undefined
  const actualFinish = parseISODate(task.actual_finish) ?? undefined

  let actualEnd: Date | undefined
  let actualOpen = false
  if (actualFinish) {
    actualEnd = actualFinish
  }
  else if (actualStart) {
    if (task.remaining_duration != null && task.remaining_duration >= 0) {
      const elapsed = Math.max(0, unitsBetween(today, actualStart, unit))
      actualEnd = addUnits(actualStart, elapsed + task.remaining_duration, unit)
      if (actualEnd < today) actualEnd = today
      actualOpen = true
    }
    else {
      actualEnd = today
      actualOpen = true
    }
  }

  const isCompleted = task.status === 'completed' || !!actualFinish
  let state: CalendarState
  if (isCompleted) state = 'completed'
  else if (actualStart) state = 'in_progress'
  else if (plannedEnd < today || (plannedStart < today && !actualStart)) state = 'overdue'
  else state = 'not_started'

  let deviationUnits = 0
  if (actualStart) {
    deviationUnits = unitsBetween(actualStart, plannedStart, unit)
  }
  else if (state === 'overdue') {
    deviationUnits = unitsBetween(today, plannedEnd, unit)
  }

  return {
    task,
    plannedStart,
    plannedEnd,
    actualStart,
    actualEnd,
    actualOpen,
    state,
    deviationUnits,
  }
}

export function intersectsWindow(
  ct: CalendarTask,
  windowStart: Date,
  windowEnd: Date,
): boolean {
  if (ct.state === 'overdue') return true
  if (ct.plannedStart <= windowEnd && ct.plannedEnd >= windowStart) return true
  if (ct.actualStart && ct.actualEnd
      && ct.actualStart <= windowEnd && ct.actualEnd >= windowStart) return true
  return false
}

export function deriveCalendar(
  tasks: CpmTask[],
  project: Pick<Project, 'start_date' | 'time_unit'>,
  today: Date,
): CalendarTask[] {
  return tasks
    .map(t => deriveCalendarTask(t, project, today))
    .filter((x): x is CalendarTask => x !== null)
}
