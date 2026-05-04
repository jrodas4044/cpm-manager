import { describe, it, expect } from 'vitest'
import { effectiveDuration, type Task } from '~/types'

const baseTask = (overrides: Partial<Task> = {}): Task => ({
  id: 't',
  project_id: 'p',
  name: 't',
  optimistic_duration: 8,
  most_likely_duration: 10,
  pessimistic_duration: 12,
  status: 'pending',
  progress: 0,
  created_at: '',
  ...overrides,
})

const day = (s: string) => new Date(s + 'T00:00:00')

describe('effectiveDuration', () => {
  it('pending → PERT', () => {
    const t = baseTask()
    expect(effectiveDuration(t, day('2026-05-10'), 'days')).toBeCloseTo(10)
  })

  it('pending con AD/RD presentes → ignora y devuelve PERT', () => {
    const t = baseTask({ actual_duration: 5, remaining_duration: 7 })
    expect(effectiveDuration(t, day('2026-05-10'), 'days')).toBeCloseTo(10)
  })

  it('completed con actual_duration > 0 → AD', () => {
    const t = baseTask({ status: 'completed', actual_duration: 14 })
    expect(effectiveDuration(t, day('2026-05-10'), 'days')).toBe(14)
  })

  it('completed sin actual_duration → PERT', () => {
    const t = baseTask({ status: 'completed' })
    expect(effectiveDuration(t, day('2026-05-10'), 'days')).toBeCloseTo(10)
  })

  it('completed con actual_duration=0 → PERT (campo inválido)', () => {
    const t = baseTask({ status: 'completed', actual_duration: 0 })
    expect(effectiveDuration(t, day('2026-05-10'), 'days')).toBeCloseTo(10)
  })

  it('in_progress con actual_start + RD → elapsed + RD', () => {
    const t = baseTask({
      status: 'in_progress',
      actual_start: '2026-05-01',
      remaining_duration: 4,
    })
    expect(effectiveDuration(t, day('2026-05-06'), 'days')).toBeCloseTo(9)
  })

  it('in_progress con RD pero sin actual_start → PERT', () => {
    const t = baseTask({ status: 'in_progress', remaining_duration: 4 })
    expect(effectiveDuration(t, day('2026-05-06'), 'days')).toBeCloseTo(10)
  })

  it('in_progress con actual_start pero sin RD → PERT', () => {
    const t = baseTask({ status: 'in_progress', actual_start: '2026-05-01' })
    expect(effectiveDuration(t, day('2026-05-06'), 'days')).toBeCloseTo(10)
  })

  it('in_progress con today < actual_start → solo RD (elapsed se clampa a 0)', () => {
    const t = baseTask({
      status: 'in_progress',
      actual_start: '2026-05-10',
      remaining_duration: 6,
    })
    expect(effectiveDuration(t, day('2026-05-06'), 'days')).toBe(6)
  })

  it('respeta unidad: hours', () => {
    const t = baseTask({
      status: 'in_progress',
      actual_start: '2026-05-01',
      remaining_duration: 8,
      optimistic_duration: 16,
      most_likely_duration: 16,
      pessimistic_duration: 16,
    })
    expect(effectiveDuration(t, day('2026-05-06'), 'hours')).toBeCloseTo(128)
  })
})
