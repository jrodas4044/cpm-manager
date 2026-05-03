import { describe, it, expect } from 'vitest'
import { useCpm } from '~/composables/useCpm'
import type { Task, TaskDependency } from '~/types'

const task = (id: string, duration: number): Task => ({
  id, project_id: 'p1', name: id, duration,
  status: 'pending', created_at: '',
})

const dep = (taskId: string, dependsOnId: string): TaskDependency => ({
  id: `${dependsOnId}->${taskId}`, task_id: taskId, depends_on_id: dependsOnId,
})

describe('useCpm', () => {
  it('retorna resultado vacío para proyecto sin tareas', () => {
    const result = useCpm([], [])
    expect(result.totalDuration).toBe(0)
    expect(result.criticalPath).toEqual([])
    expect(result.tasks).toEqual([])
  })

  it('una sola tarea es siempre crítica', () => {
    const result = useCpm([task('A', 5)], [])
    const a = result.tasks[0]
    expect(a.es).toBe(0)
    expect(a.ef).toBe(5)
    expect(a.ls).toBe(0)
    expect(a.lf).toBe(5)
    expect(a.slack).toBe(0)
    expect(a.isCritical).toBe(true)
    expect(result.totalDuration).toBe(5)
    expect(result.criticalPath).toEqual(['A'])
  })

  it('tareas secuenciales A(3) → B(4): duración total 7, ambas críticas', () => {
    const tasks = [task('A', 3), task('B', 4)]
    const deps = [dep('B', 'A')]
    const result = useCpm(tasks, deps)
    const a = result.tasks.find(t => t.id === 'A')!
    const b = result.tasks.find(t => t.id === 'B')!
    expect(a.es).toBe(0);  expect(a.ef).toBe(3)
    expect(b.es).toBe(3);  expect(b.ef).toBe(7)
    expect(result.totalDuration).toBe(7)
    expect(result.criticalPath).toEqual(['A', 'B'])
  })

  it('rutas paralelas: A(2)→C(5) y B(4)→C(5), ruta crítica B→C', () => {
    const tasks = [task('A', 2), task('B', 4), task('C', 5)]
    const deps = [dep('C', 'A'), dep('C', 'B')]
    const result = useCpm(tasks, deps)
    const a = result.tasks.find(t => t.id === 'A')!
    const b = result.tasks.find(t => t.id === 'B')!
    const c = result.tasks.find(t => t.id === 'C')!
    expect(result.totalDuration).toBe(9)
    expect(a.slack).toBe(2);  expect(a.isCritical).toBe(false)
    expect(b.slack).toBe(0);  expect(b.isCritical).toBe(true)
    expect(c.slack).toBe(0);  expect(c.isCritical).toBe(true)
    expect(result.criticalPath).toContain('B')
    expect(result.criticalPath).toContain('C')
    expect(result.criticalPath).not.toContain('A')
  })

  it('grafo diamante A(1)→B(3)→D(2) y A(1)→C(1)→D(2): ruta crítica A→B→D', () => {
    const tasks = [task('A', 1), task('B', 3), task('C', 1), task('D', 2)]
    const deps = [dep('B', 'A'), dep('C', 'A'), dep('D', 'B'), dep('D', 'C')]
    const result = useCpm(tasks, deps)
    expect(result.totalDuration).toBe(6)
    const ids = result.criticalPath
    expect(ids).toContain('A')
    expect(ids).toContain('B')
    expect(ids).toContain('D')
    expect(ids).not.toContain('C')
  })
})
