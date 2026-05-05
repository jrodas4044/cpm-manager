import {
  pertDuration,
  effectiveDuration,
  NEAR_CRITICAL_THRESHOLD,
  computeTracking,
  parseISODate,
  unitsBetween,
  type Task,
  type TaskDependency,
  type CpmTask,
  type CpmResult,
  type TimeUnit,
} from '~/types'

interface PassResult {
  es: Map<string, number>
  ef: Map<string, number>
  ls: Map<string, number>
  lf: Map<string, number>
  freeSlack: Map<string, number>
  totalDuration: number
  durations: Map<string, number>
}

function runCpmPass(
  tasks: Task[],
  predecessors: Map<string, string[]>,
  successors: Map<string, string[]>,
  sorted: string[],
  durationFor: (taskId: string) => number,
  earliestStartByTaskId: Map<string, number>,
): PassResult {
  const durations = new Map<string, number>(tasks.map(t => [t.id, durationFor(t.id)]))
  const es = new Map<string, number>()
  const ef = new Map<string, number>()
  for (const id of sorted) {
    const preds = predecessors.get(id)!
    const fromPreds = preds.length === 0 ? 0 : Math.max(...preds.map(p => ef.get(p)!))
    const constraint = earliestStartByTaskId.get(id) ?? 0
    const start = Math.max(fromPreds, constraint)
    es.set(id, start)
    ef.set(id, start + durations.get(id)!)
  }
  const totalDuration = Math.max(...tasks.map(t => ef.get(t.id)!))

  const ls = new Map<string, number>()
  const lf = new Map<string, number>()
  for (const id of [...sorted].reverse()) {
    const succs = successors.get(id)!
    const finish = succs.length === 0 ? totalDuration : Math.min(...succs.map(s => ls.get(s)!))
    lf.set(id, finish)
    ls.set(id, finish - durations.get(id)!)
  }

  const freeSlack = new Map<string, number>()
  for (const t of tasks) {
    const succs = successors.get(t.id)!
    if (succs.length === 0) {
      freeSlack.set(t.id, totalDuration - ef.get(t.id)!)
    } else {
      const minSuccES = Math.min(...succs.map(s => es.get(s)!))
      freeSlack.set(t.id, Math.max(0, minSuccES - ef.get(t.id)!))
    }
  }

  return { es, ef, ls, lf, freeSlack, totalDuration, durations }
}

export function useCpm(
  tasks: Task[],
  dependencies: TaskDependency[],
  options?: { projectStart?: string; unit?: TimeUnit; today?: Date },
): CpmResult {
  if (tasks.length === 0) {
    return {
      tasks: [],
      criticalPath: [],
      nearCriticalIds: [],
      totalDuration: 0,
      projectVariance: 0,
      projectStdDev: 0,
      plannedTotalDuration: 0,
      durationDelta: 0,
    }
  }

  const projectStart = options?.projectStart
  const unit: TimeUnit = options?.unit ?? 'days'
  const today = options?.today ?? new Date()

  const taskMap = new Map(tasks.map(t => [t.id, t]))
  const variances = new Map(tasks.map(t => [t.id, ((t.pessimistic_duration - t.optimistic_duration) / 6) ** 2]))
  const predecessors = new Map<string, string[]>(tasks.map(t => [t.id, []]))
  const successors = new Map<string, string[]>(tasks.map(t => [t.id, []]))

  for (const d of dependencies) {
    predecessors.get(d.task_id)?.push(d.depends_on_id)
    successors.get(d.depends_on_id)?.push(d.task_id)
  }

  // Kahn's topological sort (shared across both passes)
  const inDegree = new Map(tasks.map(t => [t.id, predecessors.get(t.id)!.length]))
  const queue = tasks.filter(t => inDegree.get(t.id) === 0).map(t => t.id)
  const sorted: string[] = []
  while (queue.length > 0) {
    const id = queue.shift()!
    sorted.push(id)
    for (const s of successors.get(id)!) {
      const deg = inDegree.get(s)! - 1
      inDegree.set(s, deg)
      if (deg === 0) queue.push(s)
    }
  }

  // Build per-task earliest-start constraints from task.start_date.
  // Ignored when project.start_date is missing or task.start_date is missing/invalid.
  const earliestStartByTaskId = new Map<string, number>()
  if (projectStart) {
    const projDate = parseISODate(projectStart)
    if (projDate) {
      for (const t of tasks) {
        if (!t.start_date) continue
        const tDate = parseISODate(t.start_date)
        if (!tDate) continue
        const offset = unitsBetween(tDate, projDate, unit)
        if (offset > 0) earliestStartByTaskId.set(t.id, offset)
      }
    }
  }

  const planPass = runCpmPass(tasks, predecessors, successors, sorted, id =>
    pertDuration(taskMap.get(id)!),
    earliestStartByTaskId,
  )
  const effPass = runCpmPass(tasks, predecessors, successors, sorted, id =>
    effectiveDuration(taskMap.get(id)!, today, unit),
    earliestStartByTaskId,
  )

  const cpmTasks: CpmTask[] = tasks.map(t => {
    const slack = effPass.ls.get(t.id)! - effPass.es.get(t.id)!
    const variance = variances.get(t.id)!
    const isCritical = Math.abs(slack) < 1e-9
    const isNearCritical = !isCritical && slack <= NEAR_CRITICAL_THRESHOLD
    const duration = effPass.durations.get(t.id)!
    const plannedDuration = planPass.durations.get(t.id)!
    const tracking = computeTracking({
      progress: t.progress,
      status: t.status,
      actual_start: t.actual_start,
      actual_finish: t.actual_finish,
      taskStartDate: t.start_date,
      es: effPass.es.get(t.id)!,
      duration,
      slack,
      isCritical,
      projectStart,
      unit,
      today,
    })
    return {
      ...t,
      duration,
      es: effPass.es.get(t.id)!,
      ef: effPass.ef.get(t.id)!,
      ls: effPass.ls.get(t.id)!,
      lf: effPass.lf.get(t.id)!,
      slack,
      freeSlack: effPass.freeSlack.get(t.id)!,
      variance,
      stdDev: Math.sqrt(variance),
      isCritical,
      isNearCritical,
      plannedDuration,
      plannedEs: planPass.es.get(t.id)!,
      plannedEf: planPass.ef.get(t.id)!,
      plannedLs: planPass.ls.get(t.id)!,
      plannedLf: planPass.lf.get(t.id)!,
      ...tracking,
    }
  })

  const criticalPath = cpmTasks
    .filter(t => t.isCritical)
    .sort((a, b) => a.es - b.es)
    .map(t => t.id)

  const nearCriticalIds = cpmTasks.filter(t => t.isNearCritical).map(t => t.id)

  const projectVariance = cpmTasks
    .filter(t => t.isCritical)
    .reduce((sum, t) => sum + t.variance, 0)
  const projectStdDev = Math.sqrt(projectVariance)

  return {
    tasks: cpmTasks,
    criticalPath,
    nearCriticalIds,
    totalDuration: effPass.totalDuration,
    projectVariance,
    projectStdDev,
    plannedTotalDuration: planPass.totalDuration,
    durationDelta: effPass.totalDuration - planPass.totalDuration,
  }
}

/**
 * Returns true if adding `candidatePredecessors` as predecessors of `taskId` would create a cycle.
 */
export function detectCycle(
  taskId: string,
  candidatePredecessors: string[],
  existingDependencies: TaskDependency[],
): boolean {
  if (candidatePredecessors.includes(taskId)) return true

  const successors = new Map<string, string[]>()
  for (const d of existingDependencies) {
    if (d.task_id === taskId) continue
    if (!successors.has(d.depends_on_id)) successors.set(d.depends_on_id, [])
    successors.get(d.depends_on_id)!.push(d.task_id)
  }
  if (!successors.has(taskId)) successors.set(taskId, [])

  for (const pred of candidatePredecessors) {
    const visited = new Set<string>()
    const stack = [taskId]
    while (stack.length > 0) {
      const node = stack.pop()!
      if (node === pred) return true
      if (visited.has(node)) continue
      visited.add(node)
      stack.push(...(successors.get(node) ?? []))
    }
  }
  return false
}
