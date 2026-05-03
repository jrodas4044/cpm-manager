import type { Task, TaskDependency, CpmTask, CpmResult } from '~/types'

export function useCpm(tasks: Task[], dependencies: TaskDependency[]): CpmResult {
  if (tasks.length === 0) {
    return { tasks: [], criticalPath: [], totalDuration: 0 }
  }

  const taskMap = new Map(tasks.map(t => [t.id, t]))
  const predecessors = new Map<string, string[]>(tasks.map(t => [t.id, []]))
  const successors = new Map<string, string[]>(tasks.map(t => [t.id, []]))

  for (const d of dependencies) {
    predecessors.get(d.task_id)!.push(d.depends_on_id)
    successors.get(d.depends_on_id)!.push(d.task_id)
  }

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

  const es = new Map<string, number>()
  const ef = new Map<string, number>()
  for (const id of sorted) {
    const preds = predecessors.get(id)!
    const start = preds.length === 0 ? 0 : Math.max(...preds.map(p => ef.get(p)!))
    es.set(id, start)
    ef.set(id, start + taskMap.get(id)!.duration)
  }

  const totalDuration = Math.max(...tasks.map(t => ef.get(t.id)!))

  const ls = new Map<string, number>()
  const lf = new Map<string, number>()
  for (const id of [...sorted].reverse()) {
    const succs = successors.get(id)!
    const finish = succs.length === 0 ? totalDuration : Math.min(...succs.map(s => ls.get(s)!))
    lf.set(id, finish)
    ls.set(id, finish - taskMap.get(id)!.duration)
  }

  const cpmTasks: CpmTask[] = tasks.map(t => ({
    ...t,
    es: es.get(t.id)!,
    ef: ef.get(t.id)!,
    ls: ls.get(t.id)!,
    lf: lf.get(t.id)!,
    slack: ls.get(t.id)! - es.get(t.id)!,
    isCritical: ls.get(t.id)! - es.get(t.id)! === 0,
  }))

  const criticalPath = cpmTasks
    .filter(t => t.isCritical)
    .sort((a, b) => a.es - b.es)
    .map(t => t.id)

  return { tasks: cpmTasks, criticalPath, totalDuration }
}
