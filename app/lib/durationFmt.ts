import { unitShort, unitPlural, type TimeUnit } from '~/types'

/**
 * When the project unit is `hours` and the value is large enough to make
 * reading-in-days more useful (>= 24), render in days. Otherwise render in
 * the project's native unit.
 *
 * Returns the value and the long-form unit label separately so callers can
 * style them independently.
 */
export function fmtDurationLong(
  value: number,
  unit: TimeUnit,
): { value: string; unit: string } {
  if (unit === 'hours' && value >= 24) {
    return { value: (value / 24).toFixed(1), unit: 'días' }
  }
  return { value: value.toFixed(1), unit: unitPlural(unit) }
}

/** Compact form: "12.8d" or "12.8h". */
export function fmtDurationShort(value: number, unit: TimeUnit): string {
  if (unit === 'hours' && value >= 24) {
    return `${(value / 24).toFixed(1)}d`
  }
  return `${value.toFixed(1)}${unitShort(unit)}`
}

/** Used for slider labels and similar — full word, e.g. "12.8 días". */
export function fmtDurationVerbose(value: number, unit: TimeUnit): string {
  if (unit === 'hours' && value >= 24) {
    return `${(value / 24).toFixed(1)} días`
  }
  return `${value.toFixed(2)} ${unitPlural(unit)}`
}

/** "13.1d (314.8h)" — primary in days with hours in parentheses for precision. */
export function fmtDurationWithHours(value: number, unit: TimeUnit): string {
  if (unit === 'hours' && value >= 24) {
    return `${(value / 24).toFixed(1)}d (${value.toFixed(1)}h)`
  }
  return `${value.toFixed(2)}${unitShort(unit)}`
}
