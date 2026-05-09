import { describe, it, expect } from 'vitest'
import {
  deriveCalendarTask,
  intersectsWindow,
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
} from '~/composables/useCalendar'
import type { CpmTask } from '~/types'

const day = (s: string) => new Date(s + 'T00:00:00')

const baseCpm = (overrides: Partial<CpmTask> = {}): CpmTask => ({
  id: 't1',
  project_id: 'p',
  name: 'Task',
  optimistic_duration: 4,
  most_likely_duration: 5,
  pessimistic_duration: 6,
  status: 'pending',
  progress: 0,
  created_at: '',
  duration: 5,
  es: 0,
  ef: 5,
  ls: 0,
  lf: 5,
  slack: 0,
  freeSlack: 0,
  variance: 0.111,
  stdDev: 0.333,
  isCritical: true,
  isNearCritical: true,
  plannedDuration: 5,
  plannedEs: 0,
  plannedEf: 5,
  plannedLs: 0,
  plannedLf: 5,
  expectedProgress: 0,
  progressDelta: 0,
  delayUnits: 0,
  slackConsumed: 0,
  spi: 1,
  trackingStatus: 'not_started',
  ...overrides,
})

const project = { start_date: '2026-05-01', time_unit: 'days' as const }

describe('deriveCalendarTask — state derivation', () => {
  it('completed when status=completed', () => {
    const ct = deriveCalendarTask(baseCpm({ status: 'completed', actual_finish: '2026-05-04' }), project, day('2026-05-05'))!
    expect(ct.state).toBe('completed')
  })

  it('in_progress when actual_start and not completed', () => {
    const ct = deriveCalendarTask(baseCpm({ actual_start: '2026-05-02', status: 'in_progress' }), project, day('2026-05-04'))!
    expect(ct.state).toBe('in_progress')
  })

  it('overdue when plannedEnd < today and not completed', () => {
    const ct = deriveCalendarTask(baseCpm(), project, day('2026-05-20'))!
    expect(ct.state).toBe('overdue')
  })

  it('overdue when plannedStart < today and no actual_start', () => {
    const ct = deriveCalendarTask(baseCpm({ es: 0, plannedDuration: 30 }), project, day('2026-05-10'))!
    expect(ct.state).toBe('overdue')
  })

  it('not_started when planned in future', () => {
    const ct = deriveCalendarTask(baseCpm({ es: 10 }), project, day('2026-05-02'))!
    expect(ct.state).toBe('not_started')
  })
})

describe('plannedStart resolution priority', () => {
  it('uses manual start_date over es-projected', () => {
    const ct = deriveCalendarTask(baseCpm({ start_date: '2026-06-15', es: 0 }), project, day('2026-05-10'))!
    expect(ct.plannedStart.toISOString().slice(0, 10)).toBe('2026-06-15')
  })

  it('falls back to es-projected from project start', () => {
    const ct = deriveCalendarTask(baseCpm({ es: 3 }), project, day('2026-05-10'))!
    expect(ct.plannedStart.toISOString().slice(0, 10)).toBe('2026-05-04')
  })

  it('returns null when no project start and no manual start_date', () => {
    const ct = deriveCalendarTask(baseCpm(), { start_date: undefined, time_unit: 'days' }, day('2026-05-10'))
    expect(ct).toBeNull()
  })
})

describe('actualEnd derivation', () => {
  it('uses actual_finish when present', () => {
    const ct = deriveCalendarTask(baseCpm({ actual_start: '2026-05-02', actual_finish: '2026-05-07' }), project, day('2026-05-10'))!
    expect(ct.actualEnd!.toISOString().slice(0, 10)).toBe('2026-05-07')
    expect(ct.actualOpen).toBe(false)
  })

  it('extends from remaining_duration when in progress', () => {
    const ct = deriveCalendarTask(
      baseCpm({ actual_start: '2026-05-02', remaining_duration: 3, status: 'in_progress' }),
      project,
      day('2026-05-04'),
    )!
    expect(ct.actualOpen).toBe(true)
    // elapsed=2, remaining=3 → end = 2026-05-02 + 5 days = 2026-05-07
    expect(ct.actualEnd!.toISOString().slice(0, 10)).toBe('2026-05-07')
  })

  it('falls back to today when only actual_start present', () => {
    const ct = deriveCalendarTask(baseCpm({ actual_start: '2026-05-02', status: 'in_progress' }), project, day('2026-05-04'))!
    expect(ct.actualOpen).toBe(true)
    expect(ct.actualEnd!.toISOString().slice(0, 10)).toBe('2026-05-04')
  })

  it('undefined when no actual_start', () => {
    const ct = deriveCalendarTask(baseCpm(), project, day('2026-05-02'))!
    expect(ct.actualEnd).toBeUndefined()
  })
})

describe('intersectsWindow', () => {
  const today = day('2026-05-04')
  const winStart = startOfDay(today)
  const winEnd = endOfDay(today)

  it('includes overdue tasks always', () => {
    const ct = deriveCalendarTask(baseCpm({ plannedDuration: 1 }), project, day('2026-05-20'))!
    // window in May 20; planned ended way before, but we check intersect with a far-future window
    const farStart = day('2026-12-01')
    const farEnd = day('2026-12-07')
    expect(ct.state).toBe('overdue')
    expect(intersectsWindow(ct, farStart, farEnd)).toBe(true)
  })

  it('includes tasks whose planned range covers today', () => {
    const ct = deriveCalendarTask(baseCpm({ es: 3, plannedDuration: 5 }), project, today)!
    expect(intersectsWindow(ct, winStart, winEnd)).toBe(true)
  })

  it('excludes tasks fully in the future', () => {
    const ct = deriveCalendarTask(baseCpm({ es: 30, plannedDuration: 1 }), project, today)!
    expect(intersectsWindow(ct, winStart, winEnd)).toBe(false)
  })

  it('includes tasks whose actual range covers the window', () => {
    const ct = deriveCalendarTask(
      baseCpm({ es: 30, actual_start: '2026-05-03', actual_finish: '2026-05-05', status: 'completed' }),
      project,
      today,
    )!
    expect(intersectsWindow(ct, winStart, winEnd)).toBe(true)
  })
})

describe('week helpers', () => {
  it('startOfWeek returns Monday', () => {
    // 2026-05-04 is a Monday
    expect(startOfWeek(day('2026-05-04')).toISOString().slice(0, 10)).toBe('2026-05-04')
    // 2026-05-07 is a Thursday
    expect(startOfWeek(day('2026-05-07')).toISOString().slice(0, 10)).toBe('2026-05-04')
    // 2026-05-10 is a Sunday → previous Monday is 05-04
    expect(startOfWeek(day('2026-05-10')).toISOString().slice(0, 10)).toBe('2026-05-04')
  })

  it('endOfWeek is Sunday end-of-day', () => {
    const e = endOfWeek(day('2026-05-04'))
    expect(e.getDate()).toBe(10)
    expect(e.getMonth()).toBe(4)
    expect(e.getHours()).toBe(23)
  })
})

describe('deviationUnits', () => {
  it('positive when actual_start is later than planned', () => {
    const ct = deriveCalendarTask(
      baseCpm({ es: 0, actual_start: '2026-05-04' }),
      project,
      day('2026-05-05'),
    )!
    // planned start = 2026-05-01 (es=0), actual = 05-04 → +3 days
    expect(ct.deviationUnits).toBeCloseTo(3)
  })

  it('positive when overdue (today - plannedEnd)', () => {
    const ct = deriveCalendarTask(baseCpm({ es: 0, plannedDuration: 5 }), project, day('2026-05-10'))!
    // plannedEnd = 05-06; today = 05-10 → +4 days
    expect(ct.deviationUnits).toBeCloseTo(4)
  })
})
