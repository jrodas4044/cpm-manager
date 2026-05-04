import {
  offsetToDate,
  type CpmResult,
  type CpmTask,
  type Project,
  type TaskDependency,
  type ProjectMetrics,
} from '~/types'

export function useMetrics(
  cpm: CpmResult,
  project: Project | null,
  dependencies: TaskDependency[],
): ProjectMetrics {
  const tasks = cpm.tasks
  const totalCount = tasks.length

  if (totalCount === 0) {
    return {
      plannedFinishDate: null,
      effectiveFinishDate: null,
      durationDelta: 0,
      globalProgress: 0,
      averageSpi: 1,
      delayedCount: 0,
      criticalCount: 0,
      totalCount: 0,
      delayedTasks: [],
      upcomingTasks: [],
      deviatedClosedTasks: [],
      criticalPathLabel: '—',
    }
  }

  const unit = project?.time_unit ?? 'days'
  const startDate = project?.start_date

  const plannedFinishDate = startDate
    ? offsetToDate(startDate, cpm.plannedTotalDuration, unit)
    : null
  const effectiveFinishDate = startDate
    ? offsetToDate(startDate, cpm.totalDuration, unit)
    : null

  const totalDur = tasks.reduce((s, t) => s + t.duration, 0)
  const globalProgress = totalDur > 0
    ? tasks.reduce((s, t) => s + t.progress * t.duration, 0) / totalDur
    : 0

  const activeTasks = tasks.filter(
    t => t.trackingStatus !== 'not_started' && t.trackingStatus !== 'done',
  )
  const activeDur = activeTasks.reduce((s, t) => s + t.duration, 0)
  const averageSpi = activeDur > 0
    ? activeTasks.reduce((s, t) => {
        const taskSpi = Math.max(0, 1 - t.progressDelta / 100)
        return s + taskSpi * t.duration
      }, 0) / activeDur
    : 1

  const delayedTasks = tasks
    .filter(t => t.trackingStatus === 'minor_delay' || t.trackingStatus === 'critical_delay')
    .sort((a, b) => {
      if (a.slackConsumed === Infinity && b.slackConsumed !== Infinity) return -1
      if (b.slackConsumed === Infinity && a.slackConsumed !== Infinity) return 1
      return b.slackConsumed - a.slackConsumed
    })

  const taskById = new Map(tasks.map(t => [t.id, t]))
  const predsByTask = new Map<string, string[]>(tasks.map(t => [t.id, []]))
  for (const d of dependencies) {
    predsByTask.get(d.task_id)?.push(d.depends_on_id)
  }
  const isReady = (t: CpmTask) => {
    const preds = predsByTask.get(t.id) ?? []
    if (preds.length === 0) return true
    return preds.every(pid => taskById.get(pid)?.status === 'completed')
  }
  const pendingTasks = tasks.filter(t => t.status === 'pending')
  const ready = pendingTasks.filter(isReady).sort((a, b) => a.es - b.es)
  const upcomingTasks = (ready.length > 0
    ? ready
    : [...pendingTasks].sort((a, b) => a.es - b.es)
  ).slice(0, 5)

  const deviatedClosedTasks = tasks
    .filter(t =>
      t.status === 'completed'
      && t.actual_duration != null
      && Math.abs(t.duration - t.plannedDuration) > 0.01,
    )
    .sort((a, b) =>
      Math.abs(b.duration - b.plannedDuration) - Math.abs(a.duration - a.plannedDuration),
    )

  const criticalCount = tasks.filter(t => t.isCritical).length
  const delayedCount = delayedTasks.length

  const criticalPathLabel = cpm.criticalPath.length > 0
    ? cpm.criticalPath
        .map(id => taskById.get(id)?.name ?? '?')
        .join(' → ')
    : '—'

  return {
    plannedFinishDate,
    effectiveFinishDate,
    durationDelta: cpm.durationDelta,
    globalProgress,
    averageSpi,
    delayedCount,
    criticalCount,
    totalCount,
    delayedTasks,
    upcomingTasks,
    deviatedClosedTasks,
    criticalPathLabel,
  }
}
