import { describe, it, expect } from 'vitest'
import { useCpm, detectCycle } from '~/composables/useCpm'
import { normalCdf, probabilityByTarget, type Task, type TaskDependency } from '~/types'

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

  it('plannedTotalDuration coincide con totalDuration cuando no hay AD/RD', () => {
    const tasks = [task('a', 5), task('b', 3)]
    const deps = [dep('b', 'a')]
    const result = useCpm(tasks, deps)
    expect(result.totalDuration).toBe(8)
    expect(result.plannedTotalDuration).toBe(8)
    expect(result.durationDelta).toBe(0)
  })

  it('actual_duration en tarea completed mueve totalDuration sin tocar plannedTotalDuration', () => {
    const a: Task = { ...task('a', 5), status: 'completed', actual_duration: 9 }
    const b = task('b', 3)
    const result = useCpm([a, b], [dep('b', 'a')])
    expect(result.plannedTotalDuration).toBe(8)
    expect(result.totalDuration).toBe(12)
    expect(result.durationDelta).toBe(4)
    const cpmA = result.tasks.find(t => t.id === 'a')!
    expect(cpmA.duration).toBe(9)
    expect(cpmA.plannedDuration).toBe(5)
    expect(cpmA.es).toBe(0)
    expect(cpmA.ef).toBe(9)
    expect(cpmA.plannedEs).toBe(0)
    expect(cpmA.plannedEf).toBe(5)
    const cpmB = result.tasks.find(t => t.id === 'b')!
    expect(cpmB.es).toBe(9)
    expect(cpmB.plannedEs).toBe(5)
  })

  it('remaining_duration en tarea in_progress refleja proyección', () => {
    const today = new Date('2026-05-06T00:00:00')
    const a: Task = {
      ...task('a', 5),
      status: 'in_progress',
      actual_start: '2026-05-01',
      remaining_duration: 6,
    }
    const b = task('b', 3)
    const result = useCpm([a, b], [dep('b', 'a')], { today, unit: 'days' })
    expect(result.tasks.find(t => t.id === 'a')!.duration).toBeCloseTo(11)
    expect(result.totalDuration).toBeCloseTo(14)
    expect(result.plannedTotalDuration).toBe(8)
    expect(result.durationDelta).toBeCloseTo(6)
  })

  it('start_date constraint: tarea con start_date futuro empuja la cadena descendente', () => {
    // Project starts 2026-05-01, unit days. Task A duration 3, no constraint.
    // Task B duration 5, depends on A, with start_date = 2026-05-10 (offset 9 days).
    // Without constraint: A at 0..3, B at 3..8 → totalDuration=8.
    // With constraint: A at 0..3, B at max(3, 9)=9..14 → totalDuration=14.
    const a: Task = { ...task('a', 3) }
    const b: Task = { ...task('b', 5), start_date: '2026-05-10' }
    const result = useCpm([a, b], [dep('b', 'a')], { projectStart: '2026-05-01', unit: 'days' })
    expect(result.totalDuration).toBe(14)
    expect(result.tasks.find(t => t.id === 'b')!.es).toBe(9)
    expect(result.tasks.find(t => t.id === 'b')!.ef).toBe(14)
  })

  it('start_date constraint: ignorada cuando project.start_date falta', () => {
    const a: Task = { ...task('a', 3) }
    const b: Task = { ...task('b', 5), start_date: '2026-05-10' }
    const result = useCpm([a, b], [dep('b', 'a')], { unit: 'days' })  // no projectStart
    expect(result.totalDuration).toBe(8)  // como antes
  })

  it('start_date constraint: predecesoras ganan si terminan después del constraint', () => {
    // A duration 10, no constraint. B duration 3, depends on A, start_date 2026-05-05 (offset 4).
    // Predecessor EF=10 > constraint=4 → ES of B is 10, EF=13.
    const a: Task = { ...task('a', 10) }
    const b: Task = { ...task('b', 3), start_date: '2026-05-05' }
    const result = useCpm([a, b], [dep('b', 'a')], { projectStart: '2026-05-01', unit: 'days' })
    expect(result.tasks.find(t => t.id === 'b')!.es).toBe(10)
    expect(result.totalDuration).toBe(13)
  })
})

describe('PERT statistics', () => {
  it('calcula varianza y desviación estándar por tarea', () => {
    // O=2, P=8 → variance = ((8-2)/6)^2 = 1, stdDev = 1
    const result = useCpm([pertTask('A', 2, 5, 8)], [])
    expect(result.tasks[0].variance).toBeCloseTo(1, 5)
    expect(result.tasks[0].stdDev).toBeCloseTo(1, 5)
  })

  it('varianza del proyecto es la suma de varianzas en la ruta crítica', () => {
    // A(o=1,m=2,p=7) → B(o=4,m=4,p=4)
    // A: variance = ((7-1)/6)^2 = 1, B: variance = 0. Both critical.
    // projectVariance = 1
    const tasks = [pertTask('A', 1, 2, 7), pertTask('B', 4, 4, 4)]
    const deps = [dep('B', 'A')]
    const result = useCpm(tasks, deps)
    expect(result.projectVariance).toBeCloseTo(1, 5)
    expect(result.projectStdDev).toBeCloseTo(1, 5)
  })

  it('normalCdf(0) ≈ 0.5 y normalCdf(1.96) ≈ 0.975', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 3)
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 2)
    expect(normalCdf(-1.96)).toBeCloseTo(0.025, 2)
  })

  it('probabilityByTarget devuelve 50% en la media exacta', () => {
    expect(probabilityByTarget(10, 10, 2)).toBeCloseTo(0.5, 3)
  })
})

describe('Free slack', () => {
  it('tarea final tiene free slack = totalDuration - EF', () => {
    // A(2) → B(3). B no tiene sucesores: freeSlack = 5 - 5 = 0 (también es crítica)
    const tasks = [task('A', 2), task('B', 3)]
    const deps = [dep('B', 'A')]
    const result = useCpm(tasks, deps)
    const b = result.tasks.find(t => t.id === 'B')!
    expect(b.freeSlack).toBe(0)
  })

  it('free slack distinto de total slack en rutas paralelas', () => {
    // A(2)→C, B(4)→C. A tiene total slack=2 pero free slack también=2 (puede retrasarse 2 sin afectar a C)
    const tasks = [task('A', 2), task('B', 4), task('C', 5)]
    const deps = [dep('C', 'A'), dep('C', 'B')]
    const result = useCpm(tasks, deps)
    const a = result.tasks.find(t => t.id === 'A')!
    expect(a.slack).toBe(2)
    expect(a.freeSlack).toBe(2)
  })
})

describe('Near-critical tasks', () => {
  it('marca como casi-crítica una tarea con holgura ≤ 2', () => {
    // A(2)→C(5), B(4)→C(5): A tiene slack=2, debe ser near-critical
    const tasks = [task('A', 2), task('B', 4), task('C', 5)]
    const deps = [dep('C', 'A'), dep('C', 'B')]
    const result = useCpm(tasks, deps)
    const a = result.tasks.find(t => t.id === 'A')!
    expect(a.isCritical).toBe(false)
    expect(a.isNearCritical).toBe(true)
    expect(result.nearCriticalIds).toContain('A')
  })

  it('no marca como casi-crítica una tarea con holgura > 2', () => {
    // A(1)→C(10), B(4)→C(10): A tiene slack=3
    const tasks = [task('A', 1), task('B', 4), task('C', 10)]
    const deps = [dep('C', 'A'), dep('C', 'B')]
    const result = useCpm(tasks, deps)
    const a = result.tasks.find(t => t.id === 'A')!
    expect(a.slack).toBe(3)
    expect(a.isNearCritical).toBe(false)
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
