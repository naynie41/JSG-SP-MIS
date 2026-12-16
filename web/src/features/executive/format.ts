import { compactNumber } from '@/features/reports/charts/geometry'
import { shareOf } from '@/features/console/charts'
import { countText, isHeld } from '@/features/reports/counts'

/** Whole numbers until they are too long to take in at a glance: 41,732, then 303K. */
export const figure = (value: number) => (value >= 100_000 ? compactNumber(value) : value.toLocaleString())

/** A count of people, withheld when the group is too small to publish. */
export const peopleText = (value: number, minimum: number | null) =>
  isHeld(value, minimum) ? countText(value, minimum) : figure(value)

/** A share of people. For a withheld group it gives the ceiling, never the share itself. */
export function peopleShare(part: number, whole: number, minimum: number | null): string {
  if (!isHeld(part, minimum) || minimum === null) return shareOf(part, whole)
  const ceiling = Math.min(100, Math.ceil((minimum / Math.max(1, whole)) * 100))
  return ceiling <= 1 ? '<1%' : `Under ${ceiling}%`
}
