import { describe, it, expect } from 'vitest'
import { useCpm, detectCycle } from '~/composables/useCpm'
import type { Task, TaskDependency } from '~/types'

const task = (id: string, duration: number): Task => ({
  id,
  project_id: 'p1',
  name: id,
  optimistic_duration: duration,
  most_likely_duration: duration,
  pessimistic_duration: duration,
  status: 'pending',
  progress: 0,
  created_at: '',
})

const pertTask = (id: string, o: number, m: number, p: number): Task => ({
  id,
  project_id: 'p1',
  name: id,
  optimistic_duration: o,
  most_likely_duration: m,
  pessimistic_duration: p,
  status: 'pending',
  progress: 0,
  created_at: '',
})

const dep = (taskId: string, dependsOnId: string): TaskDependency => ({
  id: `${dependsOnId}->${taskId}`,
  task_id: taskId,
  depends_on_id: dependsOnId,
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
    expect(a.duration).toBe(5)
    expect(a.slack).toBe(0)
    expect(a.isCritical).toBe(true)
    expect(result.totalDuration).toBe(5)
    expect(result.criticalPath).toEqual(['A'])
  })

  it('PERT: aplica fórmula (O + 4M + P) / 6', () => {
    // O=2, M=5, P=8 → (2 + 20 + 8) / 6 = 5
    const result = useCpm([pertTask('A', 2, 5, 8)], [])
    expect(result.tasks[0].duration).toBe(5)
    expect(result.totalDuration).toBe(5)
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

describe('detectCycle', () => {
  it('retorna true si la tarea se referencia a sí misma', () => {
    expect(detectCycle('A', ['A'], [])).toBe(true)
  })

  it('retorna false sin dependencias', () => {
    expect(detectCycle('A', ['B'], [])).toBe(false)
  })

  it('retorna true si predecesora candidata depende transitivamente de la tarea', () => {
    // A → B → C. Si C agrega A como predecesora → ciclo (A → B → C → A)
    const deps = [dep('B', 'A'), dep('C', 'B')]
    expect(detectCycle('C', ['A'], deps)).toBe(false) // A no depende de C, OK
    expect(detectCycle('A', ['C'], deps)).toBe(true)  // C depende de A → ciclo
  })

  it('retorna true si predecesora candidata depende directamente de la tarea', () => {
    // A → B. Si A agrega B como predecesora → ciclo
    const deps = [dep('B', 'A')]
    expect(detectCycle('A', ['B'], deps)).toBe(true)
  })
})
