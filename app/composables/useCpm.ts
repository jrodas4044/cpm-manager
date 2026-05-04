import {
  pertDuration,
  NEAR_CRITICAL_THRESHOLD,
  computeTracking,
  type Task,
  type TaskDependency,
  type CpmTask,
  type CpmResult,
  type TimeUnit,
} from '~/types'

export function useCpm(
  tasks: Task[],
  dependencies: TaskDependency[],
  options?: { projectStart?: string; unit?: TimeUnit; today?: Date }
): CpmResult {
  if (tasks.length === 0) {
    return {
      tasks: [],
      criticalPath: [],
      nearCriticalIds: [],
      totalDuration: 0,
      projectVariance: 0,
      projectStdDev: 0,
    }
  }

  const taskMap = new Map(tasks.map(t => [t.id, t]))
  const durations = new Map(tasks.map(t => [t.id, pertDuration(t)]))
  const variances = new Map(tasks.map(t => [t.id, ((t.pessimistic_duration - t.optimistic_duration) / 6) ** 2]))
  const predecessors = new Map<string, string[]>(tasks.map(t => [t.id, []]))
  const successors = new Map<string, string[]>(tasks.map(t => [t.id, []]))

  for (const d of dependencies) {
    predecessors.get(d.task_id)?.push(d.depends_on_id)
    successors.get(d.depends_on_id)?.push(d.task_id)
  }

  // Kahn's topological sort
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

  // Forward pass
  const es = new Map<string, number>()
  const ef = new Map<string, number>()
  for (const id of sorted) {
    const preds = predecessors.get(id)!
    const start = preds.length === 0 ? 0 : Math.max(...preds.map(p => ef.get(p)!))
    es.set(id, start)
    ef.set(id, start + durations.get(id)!)
  }

  const totalDuration = Math.max(...tasks.map(t => ef.get(t.id)!))

  // Backward pass
  const ls = new Map<string, number>()
  const lf = new Map<string, number>()
  for (const id of [...sorted].reverse()) {
    const succs = successors.get(id)!
    const finish = succs.length === 0 ? totalDuration : Math.min(...succs.map(s => ls.get(s)!))
    lf.set(id, finish)
    ls.set(id, finish - durations.get(id)!)
  }

  // Free slack: min(ES of successors) - EF, or 0 if no successors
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

  const projectStart = options?.projectStart
  const unit: TimeUnit = options?.unit ?? 'days'
  const today = options?.today ?? new Date()

  const cpmTasks: CpmTask[] = tasks.map(t => {
    const slack = ls.get(t.id)! - es.get(t.id)!
    const variance = variances.get(t.id)!
    const isCritical = Math.abs(slack) < 1e-9
    const isNearCritical = !isCritical && slack <= NEAR_CRITICAL_THRESHOLD
    const duration = durations.get(t.id)!
    const tracking = computeTracking({
      progress: t.progress,
      status: t.status,
      actual_start: t.actual_start,
      actual_finish: t.actual_finish,
      es: es.get(t.id)!,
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
      es: es.get(t.id)!,
      ef: ef.get(t.id)!,
      ls: ls.get(t.id)!,
      lf: lf.get(t.id)!,
      slack,
      freeSlack: freeSlack.get(t.id)!,
      variance,
      stdDev: Math.sqrt(variance),
      isCritical,
      isNearCritical,
      ...tracking,
    }
  })

  const criticalPath = cpmTasks
    .filter(t => t.isCritical)
    .sort((a, b) => a.es - b.es)
    .map(t => t.id)

  const nearCriticalIds = cpmTasks.filter(t => t.isNearCritical).map(t => t.id)

  // Project variance = sum of variances of tasks on the critical path
  const projectVariance = cpmTasks
    .filter(t => t.isCritical)
    .reduce((sum, t) => sum + t.variance, 0)
  const projectStdDev = Math.sqrt(projectVariance)

  return {
    tasks: cpmTasks,
    criticalPath,
    nearCriticalIds,
    totalDuration,
    projectVariance,
    projectStdDev,
  }
}

/**
 * Returns true if adding `candidatePredecessors` as predecessors of `taskId` would create a cycle.
 */
export function detectCycle(
  taskId: string,
  candidatePredecessors: string[],
  existingDependencies: TaskDependency[]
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
