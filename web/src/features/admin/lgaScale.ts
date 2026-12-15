import { JIGAWA_LGAS } from '@/features/public/jigawaLgas'

/** 'kiri_kasama', 'Kiri Kasama' and 'Kiri-Kasama' are one place. */
const key = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '')

/** Figures keyed by whatever spelling the API uses, re-keyed to the 27 map outlines. */
export function byLga(values: Record<string, number>): Map<string, number> {
  const known = new Map(Object.entries(values).map(([name, value]) => [key(name), value]))
  return new Map(JIGAWA_LGAS.map((lga) => [lga.name, known.get(key(lga.name)) ?? 0]))
}

export interface LgaClass {
  from: number
  /** The first value of the next class; null for the top one. */
  next: number | null
  color: string
}

/**
 * Shade classes holding roughly equal numbers of LGAs, so the map separates them however
 * the figures are spread. Areas with nothing get a class of their own, the palest one.
 */
export function lgaClasses(values: number[], ramp: string[]): LgaClass[] {
  const positive = values.filter((value) => value > 0).sort((a, b) => a - b)
  if (positive.length === 0) return [{ from: 0, next: null, color: ramp[0] }]

  const starts = values.some((value) => value === 0) ? [0] : []
  const slots = ramp.length - starts.length
  for (let i = 0; i < slots; i++) starts.push(positive[Math.floor((i * positive.length) / slots)])

  const unique = [...new Set(starts)]
  return unique.map((from, i) => ({
    from,
    next: unique[i + 1] ?? null,
    color: ramp[unique.length === 1 ? ramp.length - 1 : Math.round((i * (ramp.length - 1)) / (unique.length - 1))],
  }))
}

export function classOf(value: number, classes: LgaClass[]): LgaClass {
  return classes.findLast((entry) => value >= entry.from) ?? classes[0]
}

/** 'None', 'Under 25', '25–34', '45 or more'. `whole` says the figures are counts, not money. */
export function classLabel(entry: LgaClass, first: boolean, format: (value: number) => string, whole: boolean): string {
  if (entry.from === 0) return 'None'
  if (entry.next === null) return `${format(entry.from)} or more`
  if (first) return `Under ${format(entry.next)}`
  if (whole && entry.next - 1 === entry.from) return format(entry.from)
  return `${format(entry.from)}–${format(whole ? entry.next - 1 : entry.next)}`
}
