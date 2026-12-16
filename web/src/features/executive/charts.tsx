import { useRef } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Columns, NothingYet, shareOf } from '@/features/console/charts'
import { classLabel, classOf, lgaClasses } from '@/features/console/lgaScale'
import type { TrendPoint } from '@/features/dashboard/types'
import { JIGAWA_LGAS, JIGAWA_VIEWBOX } from '@/features/public/jigawaLgas'
import { ChartTooltip } from '@/features/reports/charts/ChartCard'
import { compactNaira, compactNumber, monthLong, monthShort, niceTicks } from '@/features/reports/charts/geometry'
import { useTooltip } from '@/features/reports/charts/hooks'
import type { TipRow } from '@/features/reports/charts/hooks'
import { cn } from '@/lib/utils/cn'
import { formatDay } from '@/lib/utils/datetime'
import axis from '@/features/console/charts.module.css'
import { figure, peopleShare, peopleText } from './format'
import { progress, sumOf, timeLeft, timeUsed } from './model'
import type { Area, ExecutiveModel, Programme } from './model'
import styles from './charts.module.css'

/*
 * The charts of the executive pages and the presentation. Text, bars and rows are sized by
 * the --x-* variables their surroundings set, so a chart is drawn once and reads at either
 * distance. Every mark answers pointer and keyboard focus with the same tooltip.
 */

const COLOR = {
  one: 'var(--chart-1)',
  two: 'var(--chart-2)',
  three: 'var(--chart-3)',
  four: 'var(--chart-4)',
  rest: 'var(--chart-other)',
}

/** A filled length, kept visible when the value is small but not zero. */
export const length = (part: number, whole: number): CSSProperties => ({
  width: `${whole > 0 ? Math.min(100, (part / whole) * 100) : 0}%`,
  minWidth: part > 0 ? 4 : 0,
})

function useChart() {
  const ref = useRef<HTMLDivElement>(null)
  const { tip, bind } = useTooltip(ref)
  return { ref, tip: <ChartTooltip tip={tip} />, on: (title: string, ...rows: TipRow[]) => bind({ title, rows }) }
}

function Keys({ items }: { items: [color: string, label: ReactNode][] }) {
  return (
    <div className={styles.keys}>
      {items.map(([color, label], index) => (
        <span key={index}>
          <i style={{ background: color }} aria-hidden="true" />
          {label}
        </span>
      ))}
    </div>
  )
}

/* -------------------------------------------------------------- ranked bars */

export type Tone = 'good' | 'warn' | 'bad'

export interface RankedRow {
  label: string
  sub?: string
  value: number
  /** The full length of the track; the largest row when absent. */
  whole?: number
  text: string
  tone?: Tone
}

export function Ranked({ rows, unit, size }: { rows: RankedRow[]; unit: string; size?: 'large' | 'small' }) {
  const { ref, tip, on } = useChart()
  const most = Math.max(...rows.map((row) => row.value))
  if (rows.length === 0) return <NothingYet />

  return (
    <div ref={ref} className={styles.chart}>
      <ul className={cn(styles.ranked, size && styles[size])}>
        {rows.map((row, index) => (
          <li key={index} {...on(row.label, { value: row.text, label: unit })}>
            <span className={styles.name}>
              <span>{row.label}</span>
              {row.sub && <small>{row.sub}</small>}
            </span>
            <span className={styles.track}>
              <b data-tone={row.tone} style={length(row.value, row.whole ?? most)} />
            </span>
            <em>{row.text}</em>
          </li>
        ))}
      </ul>
      {tip}
    </div>
  )
}

/* ---------------------------------------------------------------- over time */

type Height = number | string

export function Monthly({
  points,
  format,
  unit,
  height,
}: {
  points: TrendPoint[]
  format: (value: number) => string
  unit: string
  height?: Height
}) {
  return (
    <Columns
      unit={unit}
      format={format}
      height={height}
      points={points.map(({ month, value }) => ({ key: month, label: monthShort(month), title: monthLong(month), value }))}
    />
  )
}

/** A total building up month by month, with an optional limit drawn across it. */
function RunningTotal({
  points,
  format,
  unit,
  limit = 0,
  height = 250,
}: {
  points: TrendPoint[]
  format: (value: number) => string
  unit: string
  /** The budget the total is spent from. */
  limit?: number
  height?: Height
}) {
  const { ref, tip, on } = useChart()
  const latest = points.at(-1)?.value ?? 0
  if (latest <= 0) return <NothingYet />

  const ticks = niceTicks(Math.max(latest, limit * 1.08), limit > 0 ? 4 : 2)
  const top = ticks[ticks.length - 1]
  const line = points.map((point, index) => `${index + 0.5} ${100 - (point.value / top) * 100}`).join('L')

  return (
    <div ref={ref} className={styles.chart}>
      <div className={axis.plot} style={{ height }}>
        <div aria-hidden="true">
          {[...ticks].reverse().map((tick) => (
            <span key={tick} className={axis.tick} style={{ bottom: `${(tick / top) * 100}%` }}>
              <span className={axis.tickLabel}>{tick === 0 ? '0' : format(tick)}</span>
            </span>
          ))}
        </div>
        <svg className={styles.line} viewBox={`0 0 ${points.length} 100`} preserveAspectRatio="none" aria-hidden="true">
          <path className={styles.wash} d={`M0.5 100L${line}L${points.length - 0.5} 100Z`} />
          <path className={styles.stroke} d={`M${line}`} vectorEffect="non-scaling-stroke" />
        </svg>
        {limit > 0 && (
          <div className={styles.limit} style={{ bottom: `${(limit / top) * 100}%` }}>
            <span>Budget {format(limit)}</span>
          </div>
        )}
        <div className={axis.bands}>
          {points.map((point, index) => {
            const last = index === points.length - 1
            return (
              <span
                key={point.month}
                role="img"
                className={cn(axis.band, styles.dots)}
                {...on(
                  `By the end of ${monthLong(point.month)}`,
                  { value: format(point.value), label: unit },
                  ...(limit > 0 ? [{ value: shareOf(point.value, limit), label: 'of budget' }] : []),
                )}
              >
                <b data-last={last || undefined} style={{ bottom: `${(point.value / top) * 100}%` }}>
                  {last && <em>{format(point.value)}</em>}
                </b>
              </span>
            )
          })}
        </div>
      </div>
      <div className={axis.months} aria-hidden="true">
        {points.map((point) => (
          <span key={point.month}>{monthShort(point.month)}</span>
        ))}
      </div>
      {tip}
    </div>
  )
}

export const ValueSoFar = ({ model, height }: { model: ExecutiveModel; height?: Height }) => (
  <RunningTotal points={model.valueSoFar} format={compactNaira} unit="delivered" limit={model.budget} height={height} />
)

export const RegisteredSoFar = ({ model, height }: { model: ExecutiveModel; height?: Height }) => (
  <RunningTotal points={model.registeredSoFar} format={figure} unit="people registered" height={height} />
)

/* -------------------------------------------------------- what money became */

/** Colours belong to the type, so they stay put when a filter changes the order. */
const TYPE_COLOR: Record<string, string> = { cash: COLOR.one, food: COLOR.two, health: COLOR.three, training: COLOR.four }

export function spendParts({ types }: ExecutiveModel) {
  const named = types.filter((type) => TYPE_COLOR[type.key] && type.value > 0).sort((a, b) => b.value - a.value)
  const rest = sumOf(types, (type) => type.value) - sumOf(named, (type) => type.value)
  return [
    ...named.map((type) => ({ label: type.name, value: type.value, color: TYPE_COLOR[type.key] })),
    ...(rest > 0 ? [{ label: 'Other', value: rest, color: COLOR.rest }] : []),
  ]
}

export function SpendSplit({ model }: { model: ExecutiveModel }) {
  const { ref, tip, on } = useChart()
  const parts = spendParts(model)
  const total = sumOf(parts, (part) => part.value)
  if (total === 0) return <NothingYet>Nothing delivered yet</NothingYet>

  return (
    <div ref={ref} className={styles.chart}>
      <div className={styles.whole}>
        {parts.map((part) => (
          <span
            key={part.label}
            role="img"
            style={{ flex: part.value, background: part.color }}
            {...on(part.label, { value: compactNaira(part.value), label: shareOf(part.value, total) })}
          >
            {part.value / total > 0.13 && shareOf(part.value, total)}
          </span>
        ))}
      </div>
      <ul className={styles.parts}>
        {parts.map((part) => (
          <li key={part.label}>
            <i style={{ background: part.color }} aria-hidden="true" />
            <span>{part.label}</span>
            <b>{compactNaira(part.value)}</b>
          </li>
        ))}
      </ul>
      {tip}
    </div>
  )
}

/* ------------------------------------------------- registered and supported */

export const byRegistered = (areas: Area[]) => [...areas].sort((a, b) => b.registered - a.registered)

/** The whole bar is who is registered, the filled part who has been supported. */
export function Reach({
  areas,
  minimum,
  columns,
  link,
}: {
  areas: Area[]
  minimum: number | null
  columns?: 2 | 3
  link?: (area: string) => string
}) {
  const { ref, tip, on } = useChart()
  const most = Math.max(0, ...areas.map((area) => area.registered))
  if (most === 0) return <NothingYet>Nobody is registered yet</NothingYet>

  return (
    <div ref={ref} className={styles.chart}>
      <ul className={styles.reach} data-columns={columns}>
        {areas.map((area) => (
          <li
            key={area.name}
            {...on(
              area.name,
              { value: peopleText(area.supported, minimum), label: 'supported' },
              { value: peopleText(area.registered, minimum), label: 'registered' },
            )}
          >
            {link ? <Link to={link(area.name)}>{area.name}</Link> : <span>{area.name}</span>}
            <span>
              <i style={length(area.registered, most)}>
                <b style={length(area.supported, area.registered)} />
              </i>
            </span>
            <em>{peopleShare(area.supported, area.registered, minimum)}</em>
          </li>
        ))}
      </ul>
      <Keys
        items={[
          ['var(--chart-main)', 'Supported'],
          ['var(--chart-pale)', 'Registered, not yet supported'],
        ]}
      />
      {tip}
    </div>
  )
}

/* --------------------------------------------------------------- programmes */

const budgetUsed = ({ spent, budget }: Programme) => (budget > 0 ? spent / budget : 0)

/** How far money has run ahead of people, the widest gap first. */
export const byGap = (programmes: Programme[]) =>
  programmes
    .filter((programme) => programme.target > 0 && programme.budget > 0)
    .map((programme) => ({ programme, ahead: budgetUsed(programme) - progress(programme) }))
    .sort((a, b) => b.ahead - a.ahead)

/** Two shares on one 0–100% scale: is money moving faster than people are reached? */
export function MoneyAndPeople({ programmes, minimum }: { programmes: Programme[]; minimum: number | null }) {
  const { ref, tip, on } = useChart()
  const rows = byGap(programmes)
  if (rows.length === 0) return <NothingYet>No programme is under way yet</NothingYet>

  return (
    <div ref={ref} className={styles.chart}>
      <div className={cn(styles.spanRow, styles.spanHead)} aria-hidden="true">
        <span />
        <div>
          {[0, 25, 50, 75, 100].map((tick) => (
            <em key={tick} style={{ left: `${tick}%` }}>
              {tick}%
            </em>
          ))}
        </div>
      </div>
      <ul className={styles.pairs}>
        {rows.map(({ programme }) => {
          const money = Math.min(100, budgetUsed(programme) * 100)
          const people = Math.min(100, progress(programme) * 100)
          return (
            <li
              key={programme.id}
              className={styles.spanRow}
              {...on(
                programme.name,
                { value: shareOf(programme.spent, programme.budget), label: 'of budget delivered', color: COLOR.two },
                { value: peopleShare(programme.reached, programme.target, minimum), label: 'of people reached', color: COLOR.one },
              )}
            >
              <span className={styles.name}>
                <span>{programme.name}</span>
              </span>
              <div>
                <u style={{ left: `${Math.min(money, people)}%`, width: `${Math.abs(money - people)}%` }} />
                <i style={{ left: `${money}%`, background: COLOR.two }} />
                <i style={{ left: `${people}%`, background: COLOR.one }} />
              </div>
            </li>
          )
        })}
      </ul>
      <Keys
        items={[
          [COLOR.two, 'Budget delivered'],
          [COLOR.one, 'People reached'],
        ]}
      />
      {tip}
    </div>
  )
}

/** Programmes with both dates, the first to end first. */
export const byEnd = (programmes: Programme[]) =>
  programmes.filter((programme) => programme.starts && programme.ends).sort((a, b) => a.ends!.localeCompare(b.ends!))

/** Each programme's dates on one calendar, with today marked. */
export function Timeline({ programmes, now }: { programmes: Programme[]; now: number }) {
  const { ref, tip, on } = useChart()
  const rows = byEnd(programmes)
  if (rows.length === 0) return <NothingYet>No programme is under way yet</NothingYet>

  const first = new Date(Math.min(now, ...rows.map((row) => Date.parse(row.starts!))))
  const last = new Date(Math.max(now, ...rows.map((row) => Date.parse(row.ends!))))
  const from = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1)
  const to = Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 1)
  const at = (time: number) => ((time - from) / (to - from)) * 100

  // About five labels, however long the programmes run.
  const months = (to - from) / (86_400_000 * 30.4)
  const step = [1, 3, 6, 12, 24, 60].find((size) => months / size <= 5) ?? 120
  const ticks: { left: number; label: string }[] = []
  for (const day = new Date(from); +day < to; day.setUTCMonth(day.getUTCMonth() + step)) {
    ticks.push({
      left: at(+day),
      label: day.toLocaleDateString('en-GB', { month: 'short', ...(step >= 6 && { year: 'numeric' }), timeZone: 'UTC' }),
    })
  }

  return (
    <div ref={ref} className={styles.chart}>
      <div className={cn(styles.spanRow, styles.spanHead, styles.calendar)} aria-hidden="true">
        <span />
        <div>
          {ticks.map((tick) => (
            <em key={tick.left} style={{ left: `${tick.left}%` }}>
              {tick.label}
            </em>
          ))}
          <strong style={{ left: `${at(now)}%` }}>Today</strong>
        </div>
      </div>
      <ul className={styles.timeline}>
        {rows.map((programme) => {
          const start = at(Date.parse(programme.starts!))
          return (
            <li
              key={programme.id}
              className={styles.spanRow}
              {...on(programme.name, {
                value: timeLeft(programme, now),
                label: `${formatDay(programme.starts)} to ${formatDay(programme.ends)}`,
              })}
            >
              <span className={styles.name}>
                <span>{programme.name}</span>
                <small>{timeLeft(programme, now)}</small>
              </span>
              <div>
                <s style={{ left: `${at(now)}%` }} />
                <i style={{ left: `${start}%`, width: `${Math.max(1, at(Date.parse(programme.ends!)) - start)}%` }}>
                  <b style={{ width: `${(timeUsed(programme, now) ?? 0) * 100}%` }} />
                </i>
              </div>
            </li>
          )
        })}
      </ul>
      <Keys
        items={[
          ['var(--chart-main)', 'Time used'],
          ['var(--chart-pale)', 'Time left'],
        ]}
      />
      {tip}
    </div>
  )
}

/* ----------------------------------------------------------- age and gender */

/** The widest bar leaves room for its own figure. */
const WIDEST = 62

export function Pyramid({ model: { ages, minimum } }: { model: ExecutiveModel }) {
  const { ref, tip, on } = useChart()
  const most = Math.max(0, ...ages.flatMap((band) => [band.female, band.male]))
  if (most === 0) return <NothingYet>No one has both an age and a gender recorded yet</NothingYet>

  const wing = (value: number, color: string) => (
    <i style={{ width: `${(value / most) * WIDEST}%`, minWidth: value > 0 ? 3 : 0, background: color }} />
  )
  return (
    <div ref={ref} className={styles.chart}>
      <div className={cn(styles.wings, styles.wingsHead)}>
        <span>Women</span>
        <span />
        <span>Men</span>
      </div>
      {ages.map((band) => (
        <div
          key={band.key}
          role="img"
          className={styles.wings}
          {...on(
            `Age ${band.band}`,
            { value: peopleText(band.female, minimum), label: 'women', color: COLOR.one },
            { value: peopleText(band.male, minimum), label: 'men', color: COLOR.two },
          )}
        >
          <span>
            <em>{peopleText(band.female, minimum)}</em>
            {wing(band.female, COLOR.one)}
          </span>
          <span>{band.band}</span>
          <span>
            {wing(band.male, COLOR.two)}
            <em>{peopleText(band.male, minimum)}</em>
          </span>
        </div>
      ))}
      {tip}
    </div>
  )
}

/* ----------------------------------------------------------------- outcomes */

export interface OutcomePart {
  label: string
  value: number
  tone: 'good' | 'bad' | 'open'
}

/** One total and how its cases ended. */
export function Outcome({ total, parts, note }: { total: number; parts: OutcomePart[]; note?: string }) {
  const { ref, tip, on } = useChart()
  return (
    <div ref={ref} className={cn(styles.chart, styles.outcome)}>
      <p className={styles.total}>{total.toLocaleString()}</p>
      <p>in total</p>
      <div className={styles.outcomeBar}>
        {parts.map(
          (part) =>
            part.value > 0 && (
              <span
                key={part.label}
                role="img"
                style={{ flex: part.value, background: `var(--tone-${part.tone})` }}
                {...on(part.label, { value: part.value.toLocaleString(), label: `of ${total.toLocaleString()}` })}
              />
            ),
        )}
      </div>
      <Keys
        items={parts.map((part) => [
          `var(--tone-${part.tone})`,
          <>
            <b>{part.value.toLocaleString()}</b> {part.label.toLowerCase()}
          </>,
        ])}
      />
      {note && <p>{note}</p>}
      {tip}
    </div>
  )
}

/* ---------------------------------------------------------------------- map */

export type Measure = 'supported' | 'registered' | 'value' | 'committed'

export const MEASURES: Record<Measure, { label: string; unit: string; none: string }> = {
  supported: { label: 'Supported', unit: 'people supported', none: 'No support yet' },
  registered: { label: 'Registered', unit: 'people registered', none: 'Nobody registered' },
  value: { label: 'Value', unit: 'delivered', none: 'Nothing delivered' },
  committed: { label: 'Committed', unit: 'committed', none: 'No funding' },
}

export const measureOptions = (measures: Measure[]) => measures.map((value) => ({ value, label: MEASURES[value].label }))

const isMoney = (measure: Measure) => measure === 'value' || measure === 'committed'

/** The first shade is for areas with nothing; when there are none, the palest green takes its place. */
const RAMPS = {
  light: ['var(--hover-wash)', 'var(--ramp-2)', 'var(--ramp-3)', 'var(--ramp-5)'],
  dark: ['var(--ramp-dark-1)', 'var(--ramp-dark-2)', 'var(--ramp-dark-3)', 'var(--ramp-dark-4)'],
}

export const measureText = (area: Area, measure: Measure, minimum: number | null) =>
  isMoney(measure) ? compactNaira(area[measure]) : peopleText(area[measure], minimum)

/** Names for the leading areas, leaving out any that would sit on one already placed. */
function placeNames(areas: Area[], measure: Measure, most: number) {
  const placed: { name: string; x: number; y: number; half: number }[] = []
  const leading = areas.filter((area) => area[measure] > 0).sort((a, b) => b[measure] - a[measure])
  for (const { name } of leading.slice(0, most)) {
    const [x, y] = JIGAWA_LGAS.find((lga) => lga.name === name)!.label
    const half = name.length * 3.6
    if (placed.some((other) => Math.abs(other.y - y) < 15 && Math.abs(other.x - x) < half + other.half + 4)) continue
    placed.push({ name, x: Math.max(38, Math.min(602, x)), y, half })
  }
  return placed
}

interface AreaMapProps {
  areas: Area[]
  measure: Measure
  minimum: number | null
  dark?: boolean
  /** How many of the leading areas are named on the map. */
  names?: number
  legend?: boolean
  selected?: string
  onPick?: (area: string) => void
}

export function AreaMap({
  areas,
  measure,
  minimum,
  dark = false,
  names = areas.length,
  legend = true,
  selected,
  onPick,
}: AreaMapProps) {
  const { ref, tip, on } = useChart()
  const ramp = dark ? RAMPS.dark : RAMPS.light
  const someEmpty = areas.some((area) => area[measure] === 0)
  const classes = lgaClasses(
    areas.map((area) => area[measure]),
    dark || someEmpty ? ramp : ['var(--ramp-1)', ...ramp.slice(1)],
  )
  const byName = new Map(areas.map((area) => [area.name, area]))
  const { label, unit, none } = MEASURES[measure]
  const money = isMoney(measure)

  const action = (name: string) =>
    onPick && {
      role: 'button',
      onClick: () => onPick(name),
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onPick(name)
      },
    }

  return (
    <div ref={ref} className={cn(styles.chart, styles.map, dark && styles.mapDark)}>
      <svg viewBox={JIGAWA_VIEWBOX} role="group" aria-label={`${label} by local government area`}>
        {JIGAWA_LGAS.map((lga) => {
          const area = byName.get(lga.name)!
          const value = area[measure]
          return (
            <path
              key={lga.name}
              d={lga.d}
              role="img"
              data-picked={lga.name === selected || undefined}
              style={{ fill: classOf(value, classes).color }}
              {...on(lga.name, value > 0 ? { value: measureText(area, measure, minimum), label: unit } : { value: none, label: '' })}
              {...action(lga.name)}
            />
          )
        })}
        <g aria-hidden="true">
          {placeNames(areas, measure, names).map((place) => (
            <text key={place.name} x={place.x} y={place.y + 4}>
              {place.name}
            </text>
          ))}
        </g>
      </svg>
      {legend && (
        <Keys
          items={classes.map((entry) => [
            entry.color,
            entry.from === 0 ? none : classLabel(entry, false, money ? compactNaira : compactNumber, !money),
          ])}
        />
      )}
      {tip}
    </div>
  )
}
