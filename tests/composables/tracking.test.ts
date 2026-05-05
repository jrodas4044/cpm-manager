import { describe, it, expect } from 'vitest'
import { computeTracking, type TrackingInput } from '~/types'

const base: Omit<TrackingInput, 'today'> = {
  progress: 0,
  status: 'pending',
  es: 0,
  duration: 10,
  slack: 5,
  isCritical: false,
  projectStart: '2026-05-01',
  unit: 'days',
}

const day = (s: string) => new Date(s + 'T00:00:00')

describe('computeTracking', () => {
  it('not_started: pending sin actual_start, antes de fecha planificada', () => {
    const out = computeTracking({ ...base, today: day('2026-04-30') })
    expect(out.expectedProgress).toBe(0)
    expect(out.trackingStatus).toBe('not_started')
    expect(out.delayUnits).toBe(0)
  })

  it('done: status completed → trackingStatus=done, expectedProgress=100', () => {
    const out = computeTracking({ ...base, status: 'completed', progress: 100, today: day('2026-05-15') })
    expect(out.expectedProgress).toBe(100)
    expect(out.trackingStatus).toBe('done')
  })

  it('done: progress=100 sin status=completed → done', () => {
    const out = computeTracking({ ...base, progress: 100, status: 'in_progress', today: day('2026-05-15') })
    expect(out.trackingStatus).toBe('done')
  })

  it('on_track: tarea va exactamente al ritmo esperado', () => {
    const out = computeTracking({ ...base, status: 'in_progress', progress: 50, today: day('2026-05-06') })
    expect(out.expectedProgress).toBeCloseTo(50)
    expect(out.trackingStatus).toBe('on_track')
    expect(out.spi).toBeCloseTo(1)
  })

  it('ahead: progress mayor al esperado', () => {
    const out = computeTracking({ ...base, status: 'in_progress', progress: 80, today: day('2026-05-06') })
    expect(out.trackingStatus).toBe('ahead')
    expect(out.delayUnits).toBeLessThan(0)
    expect(out.spi).toBeGreaterThan(1)
  })

  it('minor_delay: atraso consume parte de la holgura (slack=5, atraso=2d)', () => {
    const out = computeTracking({ ...base, status: 'in_progress', progress: 30, today: day('2026-05-06') })
    expect(out.trackingStatus).toBe('minor_delay')
    expect(out.delayUnits).toBeCloseTo(2)
    expect(out.slackConsumed).toBeCloseTo(0.4)
  })

  it('critical_delay: atraso supera la holgura', () => {
    const out = computeTracking({ ...base, status: 'in_progress', progress: 10, today: day('2026-05-09') })
    expect(out.trackingStatus).toBe('critical_delay')
    expect(out.slackConsumed).toBeGreaterThan(1)
  })

  it('boundary: slackConsumed = 1.0 → minor_delay (no critical)', () => {
    // expected=50%, progress=0% → delta=50% → delayUnits = 5d. slack=5 → consumed=1.0 → minor_delay.
    const out = computeTracking({ ...base, status: 'in_progress', progress: 0, today: day('2026-05-06') })
    expect(out.slackConsumed).toBeCloseTo(1)
    expect(out.trackingStatus).toBe('minor_delay')
  })

  it('critical_delay: tarea crítica con cualquier atraso', () => {
    const out = computeTracking({ ...base, status: 'in_progress', progress: 30, slack: 0, isCritical: true, today: day('2026-05-06') })
    expect(out.trackingStatus).toBe('critical_delay')
    expect(out.slackConsumed).toBe(Infinity)
  })

  it('on_track: tarea crítica al ritmo esperado no se marca crítica', () => {
    const out = computeTracking({ ...base, status: 'in_progress', progress: 50, slack: 0, isCritical: true, today: day('2026-05-06') })
    expect(out.trackingStatus).toBe('on_track')
  })

  it('rama híbrida: actual_start sobreescribe la fecha planificada', () => {
    const out = computeTracking({
      ...base, status: 'in_progress', progress: 20, actual_start: '2026-05-04', today: day('2026-05-06'),
    })
    expect(out.expectedProgress).toBeCloseTo(20)
    expect(out.trackingStatus).toBe('on_track')
  })

  it('proyecto sin start_date y sin actual_start → tracking inactivo', () => {
    const out = computeTracking({
      ...base, projectStart: undefined, status: 'in_progress', progress: 40, today: day('2026-05-06'),
    })
    expect(out.expectedProgress).toBe(0)
    expect(out.trackingStatus).toBe('not_started')
  })

  it('expectedProgress se topa en 100 cuando hoy supera el fin planificado', () => {
    // ES=0, dur=10, start=2026-05-01 → fin esperado 2026-05-11. Hoy 2026-05-20 → expected=100%.
    // delayUnits = (100-60)/100 * 10 = 4. slack=5 → consumed=0.8 → minor_delay.
    const out = computeTracking({ ...base, status: 'in_progress', progress: 60, today: day('2026-05-20') })
    expect(out.expectedProgress).toBe(100)
    expect(out.trackingStatus).toBe('minor_delay')
  })

  it('not_started: actual_start futuro (reagendada para después)', () => {
    // hoy = 2026-05-06, actual_start = 2026-05-13 (futuro)
    // antes este caso devolvía on_track o ahead; ahora debe ser not_started
    const out = computeTracking({
      ...base,
      status: 'in_progress',
      progress: 30,
      actual_start: '2026-05-13',
      today: day('2026-05-06'),
    })
    expect(out.trackingStatus).toBe('not_started')
    expect(out.expectedProgress).toBe(0)
    expect(out.delayUnits).toBe(0)
  })

  it('not_started: pending con actual_start futuro (reagendada para después)', () => {
    const out = computeTracking({
      ...base,
      status: 'pending',
      progress: 0,
      actual_start: '2026-05-13',
      today: day('2026-05-06'),
    })
    expect(out.trackingStatus).toBe('not_started')
  })

  it('not_started: task.start_date futuro tiene prioridad sobre el plan CPM', () => {
    // Sin actual_start, sin actual_finish. CPM diría que debió arrancar 2026-05-01
    // pero el usuario reagendó la tarea para 2026-05-13 vía task.start_date.
    const out = computeTracking({
      ...base,
      status: 'pending',
      progress: 0,
      taskStartDate: '2026-05-13',
      today: day('2026-05-06'),
    })
    expect(out.trackingStatus).toBe('not_started')
    expect(out.expectedProgress).toBe(0)
  })

  it('actual_start gana sobre task.start_date cuando ambos existen', () => {
    // actual_start dice que ya arrancó hace 5 días; task.start_date dice "próxima semana".
    // actual_start tiene prioridad porque refleja realidad.
    const out = computeTracking({
      ...base,
      status: 'in_progress',
      progress: 50,
      actual_start: '2026-05-01',
      taskStartDate: '2026-05-13',
      today: day('2026-05-06'),
    })
    // referenceStart = 2026-05-01, elapsed=5d, expected=50%, on_track
    expect(out.trackingStatus).toBe('on_track')
    expect(out.expectedProgress).toBeCloseTo(50)
  })

  it('task.start_date pasado funciona como referencia normal', () => {
    // Sin actual_start. task.start_date está en el pasado, hace 3 días. duration=10.
    // Expected = 30%. progress=10 → atrasada.
    const out = computeTracking({
      ...base,
      status: 'in_progress',
      progress: 10,
      taskStartDate: '2026-05-03',
      today: day('2026-05-06'),
    })
    expect(out.expectedProgress).toBeCloseTo(30)
    expect(['minor_delay', 'critical_delay']).toContain(out.trackingStatus)
  })
})
