import { describe, it, expect } from 'vitest'
import { useMetrics } from '~/composables/useMetrics'
import { useCpm } from '~/composables/useCpm'
import type { Task, TaskDependency, Project } from '~/types'

const baseTask = (overrides: Partial<Task> = {}): Task => ({
  id: overrides.id ?? 't',
  project_id: 'p',
  name: overrides.name ?? overrides.id ?? 't',
  optimistic_duration: 5,
  most_likely_duration: 5,
  pessimistic_duration: 5,
  status: 'pending',
  progress: 0,
  created_at: '',
  ...overrides,
})

const dep = (taskId: string, dependsOnId: string): TaskDependency => ({
  id: `${dependsOnId}->${taskId}`, task_id: taskId, depends_on_id: dependsOnId,
})

const project = (overrides: Partial<Project> = {}): Project => ({
  id: 'p',
  name: 'P',
  time_unit: 'days',
  start_date: '2026-05-01',
  created_at: '',
  ...overrides,
})

describe('useMetrics', () => {
  it('proyecto vacío → todo en cero', () => {
    const cpm = useCpm([], [])
    const m = useMetrics(cpm, project(), [])
    expect(m.totalCount).toBe(0)
    expect(m.delayedCount).toBe(0)
    expect(m.criticalCount).toBe(0)
    expect(m.globalProgress).toBe(0)
    expect(m.averageSpi).toBe(1)
    expect(m.delayedTasks).toEqual([])
    expect(m.upcomingTasks).toEqual([])
    expect(m.deviatedClosedTasks).toEqual([])
    expect(m.criticalPathLabel).toBe('—')
    expect(m.plannedFinishDate).toBeNull()
    expect(m.effectiveFinishDate).toBeNull()
  })

  it('avance global ponderado por duration', () => {
    const tasks = [
      baseTask({ id: 'a', optimistic_duration: 10, most_likely_duration: 10, pessimistic_duration: 10, progress: 50 }),
      baseTask({ id: 'b', optimistic_duration: 2, most_likely_duration: 2, pessimistic_duration: 2, progress: 100 }),
    ]
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project(), [])
    expect(m.globalProgress).toBeCloseTo(58.333, 2)
    expect(m.totalCount).toBe(2)
  })

  it('averageSpi pondera por duration y excluye not_started/done', () => {
    const today = new Date('2026-05-06T00:00:00')
    const tasks = [
      baseTask({
        id: 'a',
        optimistic_duration: 10, most_likely_duration: 10, pessimistic_duration: 10,
        status: 'in_progress', progress: 30,
      }),
      baseTask({
        id: 'b',
        optimistic_duration: 4, most_likely_duration: 4, pessimistic_duration: 4,
        status: 'in_progress', progress: 50,
      }),
      baseTask({
        id: 'c',
        optimistic_duration: 100, most_likely_duration: 100, pessimistic_duration: 100,
        status: 'completed', progress: 100,
      }),
    ]
    const cpm = useCpm(tasks, [], { projectStart: '2026-05-01', unit: 'days', today })
    const m = useMetrics(cpm, project(), [])
    expect(m.averageSpi).toBeCloseTo(0.714, 2)
  })

  it('averageSpi=1 cuando todas son not_started o done', () => {
    const tasks = [
      baseTask({ id: 'a' }),
      baseTask({ id: 'b', status: 'completed', progress: 100 }),
    ]
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project(), [])
    expect(m.averageSpi).toBe(1)
  })

  it('delayedTasks ordenadas por slackConsumed desc, Infinity primero', () => {
    const today = new Date('2026-05-06T00:00:00')
    const tasks = [
      baseTask({ id: 'a', optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5, status: 'in_progress', progress: 10 }),
      baseTask({ id: 'b', optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5, status: 'in_progress', progress: 30 }),
    ]
    const deps = [dep('b', 'a')]
    const cpm = useCpm(tasks, deps, { projectStart: '2026-05-01', unit: 'days', today })
    const m = useMetrics(cpm, project(), deps)
    expect(m.delayedTasks.length).toBeGreaterThanOrEqual(1)
    expect(m.delayedTasks[0]!.id).toBe('a')
  })

  it('upcomingTasks: prioriza pending con todas las predecesoras completadas', () => {
    const tasks = [
      baseTask({ id: 'a', status: 'completed', progress: 100 }),
      baseTask({ id: 'b' }),
      baseTask({ id: 'c' }),
    ]
    const deps = [dep('b', 'a'), dep('c', 'b')]
    const cpm = useCpm(tasks, deps)
    const m = useMetrics(cpm, project(), deps)
    expect(m.upcomingTasks.map(t => t.id)).toEqual(['b'])
  })

  it('upcomingTasks: si nada está ready, devuelve top 5 pending por ES', () => {
    const tasks = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id =>
      baseTask({ id, optimistic_duration: 1, most_likely_duration: 1, pessimistic_duration: 1 })
    )
    const deps = [dep('b', 'a'), dep('c', 'b'), dep('d', 'c'), dep('e', 'd'), dep('f', 'e'), dep('g', 'f')]
    const cpm = useCpm(tasks, deps)
    const m = useMetrics(cpm, project(), deps)
    expect(m.upcomingTasks.map(t => t.id)).toEqual(['a'])
  })

  it('upcomingTasks: máximo 5', () => {
    const tasks = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => baseTask({ id }))
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project(), [])
    expect(m.upcomingTasks.length).toBe(5)
  })

  it('deviatedClosedTasks: solo completed con actual_duration y desviación > 0.01', () => {
    const tasks = [
      baseTask({
        id: 'a',
        optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5,
        status: 'completed', progress: 100, actual_duration: 9,
      }),
      baseTask({
        id: 'b', optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5,
        status: 'completed', progress: 100,
      }),
      baseTask({
        id: 'c', optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5,
        status: 'completed', progress: 100, actual_duration: 5.005,
      }),
      baseTask({
        id: 'd', optimistic_duration: 5, most_likely_duration: 5, pessimistic_duration: 5,
        status: 'completed', progress: 100, actual_duration: 3,
      }),
    ]
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project(), [])
    expect(m.deviatedClosedTasks.map(t => t.id)).toEqual(['a', 'd'])
  })

  it('criticalPathLabel: vacío → "—"; con tareas → A → B → C', () => {
    const tasks = [
      baseTask({ id: 'a', name: 'Alpha' }),
      baseTask({ id: 'b', name: 'Beta' }),
    ]
    const deps = [dep('b', 'a')]
    const cpm = useCpm(tasks, deps)
    const m = useMetrics(cpm, project(), deps)
    expect(m.criticalPathLabel).toBe('Alpha → Beta')
  })

  it('fechas: con start_date calcula plan y proyectada', () => {
    const tasks = [
      baseTask({ id: 'a', optimistic_duration: 3, most_likely_duration: 3, pessimistic_duration: 3 }),
    ]
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project({ start_date: '2026-05-01' }), [])
    expect(m.plannedFinishDate).toBeInstanceOf(Date)
    expect(m.effectiveFinishDate).toBeInstanceOf(Date)
    expect(m.plannedFinishDate!.getDate()).toBe(4)
  })

  it('fechas: sin start_date → null', () => {
    const tasks = [baseTask({ id: 'a' })]
    const cpm = useCpm(tasks, [])
    const m = useMetrics(cpm, project({ start_date: undefined }), [])
    expect(m.plannedFinishDate).toBeNull()
    expect(m.effectiveFinishDate).toBeNull()
  })
})
