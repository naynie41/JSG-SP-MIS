import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Table2 } from 'lucide-react'
import { Panel } from '@/components/Console'
import { Icon } from '@/components/Icon/Icon'
import { JIGAWA_LGAS, JIGAWA_VIEWBOX } from '@/features/public/jigawaLgas'
import { ChartTooltip } from '@/features/reports/charts/ChartCard'
import { niceTicks } from '@/features/reports/charts/geometry'
import { useTooltip } from '@/features/reports/charts/hooks'
import { byLga, classLabel, classOf, lgaClasses } from './lgaScale'
import styles from './charts.module.css'

/*
 * The console's charts. Each one prints its values, answers pointer and keyboard focus
 * with the same tooltip, and sits in a panel that can show the figures as a table.
 */

export const COLOR = {
  main: 'var(--chart-1)',
  second: 'var(--chart-2)',
  attention: 'var(--chart-3)',
  rest: 'var(--chart-rest)',
  danger: 'var(--danger)',
} as const

const count = (value: number) => value.toLocaleString()

/** '58%', or '<1%' for a share too small to round up to one. */
export function shareOf(part: number, whole: number): string {
  if (whole <= 0) return '0%'
  const ratio = (part / whole) * 100
  return part > 0 && ratio < 1 ? '<1%' : `${Math.round(ratio)}%`
}

interface ChartPanelProps {
  title: string
  note?: ReactNode
  className?: string
  /** The chart's figures; the first column is the label. */
  table: { columns: string[]; rows: string[][] }
  children: ReactNode
}

export function ChartPanel({ title, note, className, table, children }: ChartPanelProps) {
  const [asTable, setAsTable] = useState(false)

  return (
    <Panel
      title={title}
      className={className}
      aside={
        <>
          {note}
          <button
            type="button"
            className={styles.toggle}
            aria-pressed={asTable}
            aria-label={`Show ${title} as a table`}
            onClick={() => setAsTable((current) => !current)}
          >
            <Icon icon={Table2} size={18} />
          </button>
        </>
      }
    >
      {asTable ? (
        <div className={styles.tableBox} tabIndex={0} role="region" aria-label={`${title}, table`}>
          <table className={styles.table}>
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                {table.columns.map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </Panel>
  )
}

export function NothingYet({ children = 'Nothing recorded yet' }: { children?: string }) {
  return <p className={styles.empty}>{children}</p>
}

export function ChartNote({ children }: { children: ReactNode }) {
  return <p className={styles.note}>{children}</p>
}

/* ---------------------------------------------------------------------- bars */

export interface Bar {
  label: string
  value: number
  /** Printed instead of the plain count, e.g. money or a withheld figure. */
  text?: string
}

export function Bars({ rows, unit }: { rows: Bar[]; unit: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const { tip, bind } = useTooltip(ref)
  const max = Math.max(1, ...rows.map((row) => row.value))

  if (rows.length === 0) return <NothingYet />

  return (
    <div ref={ref} className={styles.chart}>
      <ul className={styles.list}>
        {rows.map((row, index) => (
          <li
            key={`${row.label}-${index}`}
            className={styles.row}
            {...bind({ title: row.label, rows: [{ value: row.text ?? count(row.value), label: unit }] })}
          >
            <span className={styles.rowLabel}>{row.label}</span>
            <span className={styles.track}>
              {row.value > 0 && (
                <span className={styles.fill} style={{ width: `${Math.max(1, (row.value / max) * 100)}%` }} />
              )}
            </span>
            <span className={styles.rowValue}>{row.text ?? count(row.value)}</span>
          </li>
        ))}
      </ul>
      <ChartTooltip tip={tip} />
    </div>
  )
}

/** Bars in a panel with their table: the shape most of the console's counts take. */
export function BarPanel({ title, rows, unit, className }: { title: string; rows: Bar[]; unit: string; className?: string }) {
  return (
    <ChartPanel
      title={title}
      className={className}
      table={{
        columns: ['Name', unit.charAt(0).toUpperCase() + unit.slice(1)],
        rows: rows.map((row) => [row.label, row.text ?? count(row.value)]),
      }}
    >
      <Bars rows={rows} unit={unit} />
    </ChartPanel>
  )
}

/* ------------------------------------------------------------------- columns */

export interface ColumnPoint {
  key: string
  /** Under the column. */
  label: string
  /** In the tooltip, e.g. 'September 2026'. */
  title: string
  value: number
}

export function Columns({
  points,
  unit,
  format = count,
  height = 200,
}: {
  points: ColumnPoint[]
  unit: string
  format?: (value: number) => string
  height?: number | string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { tip, bind } = useTooltip(ref)
  const max = Math.max(0, ...points.map((point) => point.value))

  if (max === 0) return <NothingYet />

  const ticks = niceTicks(max, 2)
  const top = ticks[ticks.length - 1]
  const peak = points.findIndex((point) => point.value === max)

  return (
    <div ref={ref} className={styles.chart}>
      <div className={styles.plot} style={{ height }}>
        <div aria-hidden="true">
          {[...ticks].reverse().map((tick) => (
            <span key={tick} className={styles.tick} style={{ bottom: `${(tick / top) * 100}%` }}>
              <span className={styles.tickLabel}>{tick === 0 ? '0' : format(tick)}</span>
            </span>
          ))}
        </div>
        <div className={styles.bands} role="group" aria-label={unit}>
          {points.map((point, index) => (
            <span
              key={point.key}
              role="img"
              className={styles.band}
              {...bind({ title: point.title, rows: [{ value: format(point.value), label: unit }] })}
            >
              {point.value > 0 && (
                <span className={styles.column} style={{ height: `${(point.value / top) * 100}%` }}>
                  {index === peak && <span className={styles.peak}>{format(max)}</span>}
                </span>
              )}
            </span>
          ))}
        </div>
      </div>
      <div className={styles.months} aria-hidden="true">
        {points.map((point) => (
          <span key={point.key}>{point.label}</span>
        ))}
      </div>
      <ChartTooltip tip={tip} />
    </div>
  )
}

/* ------------------------------------------------------------------- stacked */

export interface Series {
  label: string
  color: string
}

export interface StackRow {
  label: string
  parts: number[]
  /** Printed at the end of the row; the row's total when absent. */
  end?: string
}

/**
 * One row per item with its parts laid end to end. Rows share a scale, so lengths compare
 * between them; `whole` stretches every row to full width to compare shares instead.
 */
export function Stacked({
  rows,
  series,
  format = count,
  whole = false,
}: {
  rows: StackRow[]
  series: Series[]
  format?: (value: number) => string
  whole?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { tip, bind } = useTooltip(ref)
  const total = (row: StackRow) => row.parts.reduce((sum, part) => sum + part, 0)
  const max = Math.max(1, ...rows.map(total))

  if (rows.length === 0) return <NothingYet />

  return (
    <div ref={ref} className={styles.chart}>
      <ul className={styles.list}>
        {rows.map((row, index) => (
          <li
            key={`${row.label}-${index}`}
            className={styles.row}
            {...bind({
              title: row.label,
              rows: series.map((entry, part) => ({
                value: format(row.parts[part]),
                label: entry.label.toLowerCase(),
                color: entry.color,
              })),
            })}
          >
            <span className={styles.rowLabel}>{row.label}</span>
            <span>
              <span className={styles.parts} style={{ width: whole ? '100%' : `${(total(row) / max) * 100}%` }}>
                {row.parts.map(
                  (part, partIndex) =>
                    part > 0 && (
                      <span
                        key={series[partIndex].label}
                        className={styles.part}
                        style={{ flex: part, background: series[partIndex].color }}
                      />
                    ),
                )}
              </span>
            </span>
            <span className={styles.rowValue}>{row.end ?? format(total(row))}</span>
          </li>
        ))}
      </ul>
      <Keys series={series} />
      <ChartTooltip tip={tip} />
    </div>
  )
}

function Keys({ series }: { series: Series[] }) {
  return (
    <div className={styles.keys}>
      {series.map((entry) => (
        <span key={entry.label} className={styles.key}>
          <span className={styles.swatch} style={{ background: entry.color }} aria-hidden="true" />
          {entry.label}
        </span>
      ))}
    </div>
  )
}

/* --------------------------------------------------------------------- split */

export interface SplitPart {
  label: string
  value: number
  color: string
  text?: string
}

/** One total and what it is made of. Every part is printed, so it needs no tooltip. */
export function Split({
  title,
  total,
  parts,
  format = count,
}: {
  title: string
  total: number
  parts: SplitPart[]
  format?: (value: number) => string
}) {
  return (
    <div className={styles.split}>
      <p className={styles.splitHead}>
        <span>{title}</span>
        <strong>{format(total)}</strong>
      </p>
      <div className={styles.splitTrack} aria-hidden="true">
        {parts.map((part) => part.value > 0 && <span key={part.label} style={{ flex: part.value, background: part.color }} />)}
      </div>
      <div className={styles.keys}>
        {parts.map((part) => (
          <span key={part.label} className={styles.key}>
            <span className={styles.swatch} style={{ background: part.color }} aria-hidden="true" />
            {part.text ?? format(part.value)} {part.label}
          </span>
        ))}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------- meters */

/** Shares of a whole, each against its own full track. A null rate has no data behind it. */
export function Meters({ rows }: { rows: { label: string; rate: number | null | undefined }[] }) {
  return (
    <ul className={styles.list}>
      {rows.map(({ label, rate }, index) => (
        // Two programmes may share a name, so a label alone is not a key.
        <li key={`${label}-${index}`} className={styles.row}>
          <span className={styles.rowLabel}>{label}</span>
          <span className={styles.track}>
            {!!rate && <span className={styles.fill} style={{ width: `${rate * 100}%` }} />}
          </span>
          <span className={styles.rowValue}>{rate === null || rate === undefined ? 'None' : shareOf(rate, 1)}</span>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------- LGA map */

const RAMP = ['var(--ramp-1)', 'var(--ramp-2)', 'var(--ramp-3)', 'var(--ramp-4)', 'var(--ramp-5)']

export function LgaMap({
  label,
  values,
  unit,
  format = count,
  whole = true,
}: {
  label: string
  values: Record<string, number>
  unit: string
  format?: (value: number) => string
  /** False for money, where a range ends on the next class's first value. */
  whole?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { tip, bind } = useTooltip(ref)
  const figures = byLga(values)
  const classes = lgaClasses([...figures.values()], RAMP)

  return (
    <div ref={ref} className={`${styles.chart} ${styles.map}`}>
      <svg viewBox={JIGAWA_VIEWBOX} role="group" aria-label={label}>
        {JIGAWA_LGAS.map((lga) => {
          const value = figures.get(lga.name) ?? 0
          return (
            <path
              key={lga.name}
              d={lga.d}
              role="img"
              style={{ fill: classOf(value, classes).color }}
              {...bind({ title: lga.name, rows: [{ value: format(value), label: unit }] })}
            />
          )
        })}
      </svg>
      <div className={styles.keys}>
        {classes.map((entry, index) => (
          <span key={entry.from} className={styles.key}>
            <span className={styles.swatch} style={{ background: entry.color }} aria-hidden="true" />
            {classLabel(entry, index === 0, format, whole)}
          </span>
        ))}
      </div>
      <ChartTooltip tip={tip} />
    </div>
  )
}
