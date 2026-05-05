import { describe, it, expect } from 'vitest'
import { useCharts } from '~/composables/useCharts'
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

describe('useCharts', () => {
  it('proyecto vacío → todas las series vacías', () => {
    const cpm = useCpm([], [])
    const c = useCharts(cpm, project())
    expect(c.sCurve.labels).toEqual([])
    expect(c.sCurve.planSeries).toEqual([])
    expect(c.sCurve.effectiveSeries).toEqual([])
    expect(c.sCurve.todayOffset).toBeNull()
    expect(c.spi.taskNames).toEqual([])
    expect(c.distribution.totalTasks).toBe(0)
  })

  it('curva S: labels tiene 31 puntos cubriendo 0..totalRange', () => {
    const tasks = [baseTask({ id: 'a' })]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project())
    expect(c.sCurve.labels).toHaveLength(31)
    expect(c.sCurve.labels[0]).toBe(0)
    expect(c.sCurve.labels[30]).toBeCloseTo(cpm.totalDuration)
  })

  it('curva S: planSeries empieza en 0 y termina en 100', () => {
    const tasks = [baseTask({ id: 'a' }), baseTask({ id: 'b' })]
    const deps = [dep('b', 'a')]
    const cpm = useCpm(tasks, deps)
    const c = useCharts(cpm, project())
    expect(c.sCurve.planSeries[0]).toBe(0)
    expect(c.sCurve.planSeries[30]).toBeCloseTo(100)
  })

  it('curva S: planSeries === effectiveSeries cuando no hay AD/RD', () => {
    const tasks = [baseTask({ id: 'a' }), baseTask({ id: 'b' })]
    const cpm = useCpm(tasks, [dep('b', 'a')])
    const c = useCharts(cpm, project())
    expect(c.sCurve.effectiveSeries).toEqual(c.sCurve.planSeries)
  })

  it('curva S: con actual_duration mayor, totalRange efectivo es mayor que planeado', () => {
    const a: Task = { ...baseTask({ id: 'a' }), status: 'completed', progress: 100, actual_duration: 8 }
    const b = baseTask({ id: 'b' })
    const cpm = useCpm([a, b], [dep('b', 'a')])
    const c = useCharts(cpm, project())
    expect(c.sCurve.labels[30]).toBeCloseTo(13)
    expect(c.sCurve.planSeries[30]).toBeCloseTo(100)
    expect(c.sCurve.effectiveSeries[30]).toBeCloseTo(100)
  })

  it('curva S: todayOffset null si no hay project.start_date', () => {
    const tasks = [baseTask({ id: 'a' })]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project({ start_date: undefined }))
    expect(c.sCurve.todayOffset).toBeNull()
  })

  it('SPI: solo tareas activas, ordenadas asc, colores correctos', () => {
    const today = new Date('2026-05-06T00:00:00')
    const tasks = [
      baseTask({
        id: 'a', name: 'a',
        optimistic_duration: 4, most_likely_duration: 4, pessimistic_duration: 4,
        status: 'in_progress', progress: 90,
      }),
      baseTask({
        id: 'b', name: 'b',
        optimistic_duration: 10, most_likely_duration: 10, pessimistic_duration: 10,
        status: 'in_progress', progress: 30,
      }),
      baseTask({
        id: 'c', name: 'c',
        optimistic_duration: 10, most_likely_duration: 10, pessimistic_duration: 10,
        status: 'in_progress', progress: 50,
      }),
      baseTask({ id: 'd', name: 'd', status: 'completed', progress: 100 }),
      baseTask({ id: 'e', name: 'e' }),
    ]
    const cpm = useCpm(tasks, [], { projectStart: '2026-05-01', unit: 'days', today })
    const c = useCharts(cpm, project())
    expect(c.spi.taskNames).toEqual(['b', 'a', 'c'])
    expect(c.spi.spiValues[0]).toBeCloseTo(0.6)
    expect(c.spi.spiValues[1]).toBeCloseTo(0.9)
    expect(c.spi.spiValues[2]).toBeCloseTo(1.0)
    expect(c.spi.colors).toEqual(['#e11d48', '#f59e0b', '#10b981'])
  })

  it('SPI: bordes 0.85 y 0.95 caen en ámbar y verde respectivamente', () => {
    const today = new Date('2026-05-06T00:00:00')
    const tasks = [
      baseTask({
        id: 'a', name: 'a',
        optimistic_duration: 4, most_likely_duration: 4, pessimistic_duration: 4,
        status: 'in_progress', progress: 85,
      }),
      baseTask({
        id: 'b', name: 'b',
        optimistic_duration: 4, most_likely_duration: 4, pessimistic_duration: 4,
        status: 'in_progress', progress: 95,
      }),
    ]
    const cpm = useCpm(tasks, [], { projectStart: '2026-05-01', unit: 'days', today })
    const c = useCharts(cpm, project())
    expect(c.spi.colors).toEqual(['#f59e0b', '#10b981'])
  })

  it('Distribution: proyecto vacío → totalTasks=0 y todos los buckets en 0', () => {
    const cpm = useCpm([], [])
    const c = useCharts(cpm, project())
    expect(c.distribution.totalTasks).toBe(0)
    expect(c.distribution.bucketCounts).toEqual([0, 0, 0, 0, 0, 0])
    expect(c.distribution.bucketLabels).toHaveLength(6)
    expect(c.distribution.bucketColors).toHaveLength(6)
  })

  it('Distribution: tarea con +15% cae en bucket 4 (+10..+20%)', () => {
    const tasks = [
      // plan 5, real 5.75 → +15%
      baseTask({ id: 'a', name: 'a', status: 'completed', progress: 100, actual_duration: 5.75 }),
    ]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project())
    expect(c.distribution.bucketCounts).toEqual([0, 0, 0, 0, 1, 0])
    expect(c.distribution.totalTasks).toBe(1)
  })

  it('Distribution: bordes exactos asignan al bucket "más bajo"', () => {
    // Cada tarea con su porcentaje exacto. plan=5, real ajustado.
    // -20%: real=4 → bucket 1
    // -10%: real=4.5 → bucket 2
    // +10%: real=5.5 → bucket 3
    // +20%: real=6 → bucket 4
    const tasks = [
      baseTask({ id: 'a', name: 'a', status: 'completed', progress: 100, actual_duration: 4 }),
      baseTask({ id: 'b', name: 'b', status: 'completed', progress: 100, actual_duration: 4.5 }),
      baseTask({ id: 'c', name: 'c', status: 'completed', progress: 100, actual_duration: 5.5 }),
      baseTask({ id: 'd', name: 'd', status: 'completed', progress: 100, actual_duration: 6 }),
    ]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project())
    expect(c.distribution.bucketCounts).toEqual([0, 1, 1, 1, 1, 0])
    expect(c.distribution.totalTasks).toBe(4)
  })

  it('Distribution: distribución mixta', () => {
    // Varios percentages distribuidos en distintos buckets:
    //  -25% (bucket 0): plan=10, real=7.5
    //  -15% (bucket 1): plan=10, real=8.5
    //  -5%  (bucket 2): plan=10, real=9.5
    //  +5%  (bucket 3): plan=10, real=10.5
    //  +15% (bucket 4): plan=10, real=11.5
    //  +25% (bucket 5): plan=10, real=12.5
    const t = (id: string, real: number): Task => ({
      ...baseTask({
        id, name: id,
        optimistic_duration: 10, most_likely_duration: 10, pessimistic_duration: 10,
        status: 'completed', progress: 100,
      }),
      actual_duration: real,
    })
    const tasks = [t('a', 7.5), t('b', 8.5), t('c', 9.5), t('d', 10.5), t('e', 11.5), t('f', 12.5)]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project())
    expect(c.distribution.bucketCounts).toEqual([1, 1, 1, 1, 1, 1])
    expect(c.distribution.totalTasks).toBe(6)
  })

  it('Distribution: -10.001% cae en bucket 1, -9.999% en bucket 2', () => {
    // plan=1000, real=899.99 → -10.001%
    // plan=1000, real=900.01 → -9.999%
    const tasks = [
      {
        ...baseTask({ id: 'a', name: 'a',
          optimistic_duration: 1000, most_likely_duration: 1000, pessimistic_duration: 1000,
          status: 'completed', progress: 100,
        }),
        actual_duration: 899.99,
      } as Task,
      {
        ...baseTask({ id: 'b', name: 'b',
          optimistic_duration: 1000, most_likely_duration: 1000, pessimistic_duration: 1000,
          status: 'completed', progress: 100,
        }),
        actual_duration: 900.01,
      } as Task,
    ]
    const cpm = useCpm(tasks, [])
    const c = useCharts(cpm, project())
    // bucket 1 (-20..-10) and bucket 2 (-10..0)
    expect(c.distribution.bucketCounts).toEqual([0, 1, 1, 0, 0, 0])
  })

  it('Distribution: arrays siempre tienen length 6', () => {
    const cpm = useCpm([], [])
    const c = useCharts(cpm, project())
    expect(c.distribution.bucketLabels).toHaveLength(6)
    expect(c.distribution.bucketColors).toHaveLength(6)
    expect(c.distribution.bucketCounts).toHaveLength(6)
  })
})
