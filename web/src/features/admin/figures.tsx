import { useState } from 'react'
import { Segmented } from '@/components/Console'
import { REGISTRATION_SOURCE_LABELS, titleCase } from '@/features/registry/constants'
import { AreaTrendChart } from '@/features/reports/charts/AreaTrendChart'
import { compactNaira, compactNumber, monthLong, monthShort } from '@/features/reports/charts/geometry'
import { PyramidChart } from '@/features/reports/charts/PyramidChart'
import { countText } from '@/features/reports/counts'
import type { DashboardMetrics, TrendPoint } from '@/features/dashboard/types'
import { BarPanel, ChartNote, ChartPanel, COLOR, Columns, LgaMap, NothingYet, Split } from './charts'

/* Charts that more than one console page shows, so a figure always looks the same. */

const count = (value: number) => value.toLocaleString()

const lastYear = (points: TrendPoint[] | undefined) => (points ?? []).slice(-12)

export function GrowthPanel({ points }: { points: TrendPoint[] | undefined }) {
  const months = lastYear(points)
  return (
    <ChartPanel
      title="Total registered"
      note="Last 12 months"
      table={{ columns: ['Month', 'People'], rows: months.map((point) => [monthLong(point.month), count(point.value)]) }}
    >
      <AreaTrendChart label="People registered" points={months} format={count} axisFormat={compactNumber} />
    </ChartPanel>
  )
}

export function MonthlyPanel({
  title,
  points,
  unit,
  format = count,
}: {
  title: string
  points: TrendPoint[] | undefined
  unit: string
  format?: (value: number) => string
}) {
  const months = lastYear(points)
  return (
    <ChartPanel
      title={title}
      note="Last 12 months"
      table={{ columns: ['Month', title], rows: months.map((point) => [monthLong(point.month), format(point.value)]) }}
    >
      <Columns
        unit={unit}
        format={format}
        points={months.map((point) => ({
          key: point.month,
          label: monthShort(point.month),
          title: monthLong(point.month),
          value: point.value,
        }))}
      />
    </ChartPanel>
  )
}

export function ValuePanel({ points }: { points: TrendPoint[] | undefined }) {
  return <MonthlyPanel title="Value delivered" points={points} unit="delivered" format={compactNaira} />
}

export function AgePanel({ metrics, minimum }: { metrics: DashboardMetrics; minimum: number | null }) {
  const bands = metrics.demographics?.gender_by_age ?? []
  const unknown = metrics.demographics?.age_bands.unknown ?? 0

  return (
    <ChartPanel
      title="Age and gender"
      table={{
        columns: ['Age', 'Women', 'Men'],
        rows: bands.map((band) => [band.band, countText(band.female, minimum), countText(band.male, minimum)]),
      }}
    >
      <PyramidChart
        label="People by age and gender"
        bands={bands}
        femaleColor={COLOR.main}
        maleColor={COLOR.second}
        minimum={minimum}
        emptyText="No one has both an age and a gender recorded yet"
      />
      {unknown > 0 && <ChartNote>Age is missing for {countText(unknown, minimum)} people</ChartNote>}
    </ChartPanel>
  )
}

export function GenderSplit({ metrics, minimum }: { metrics: DashboardMetrics; minimum: number | null }) {
  const byGender = metrics.demographics?.by_gender ?? {}
  const total = metrics.demographics?.total ?? 0
  const women = byGender.female ?? 0
  const men = byGender.male ?? 0
  const rest = Math.max(0, total - women - men)

  if (total === 0) return <NothingYet />

  return (
    <Split
      title="People"
      total={total}
      parts={[
        { label: 'women', value: women, color: COLOR.main, text: countText(women, minimum) },
        { label: 'men', value: men, color: COLOR.second, text: countText(men, minimum) },
        ...(rest > 0
          ? [{ label: 'other or not recorded', value: rest, color: COLOR.rest, text: countText(rest, minimum) }]
          : []),
      ]}
    />
  )
}

const SOURCE_COLORS = [COLOR.main, COLOR.second, COLOR.attention]

/** The three largest sources by name; the remainder as one. */
export function SourceSplit({ bySource, total }: { bySource: Record<string, number>; total: number }) {
  const rows = Object.entries(bySource)
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
  const other = rows.slice(3).reduce((sum, [, value]) => sum + value, 0)

  if (rows.length === 0) return <NothingYet />

  return (
    <Split
      title="Records"
      total={total}
      parts={[
        ...rows.slice(0, 3).map(([key, value], index) => ({
          label: key === 'manual' ? 'Typed in' : (REGISTRATION_SOURCE_LABELS[key] ?? key),
          value,
          color: SOURCE_COLORS[index],
        })),
        ...(other > 0 ? [{ label: 'Other', value: other, color: COLOR.rest }] : []),
      ]}
    />
  )
}

const HOUSEHOLD_BANDS = [
  ['1', '1 person'],
  ['2-3', '2–3 people'],
  ['4-6', '4–6 people'],
  ['7+', '7 or more'],
]

export function HouseholdPanel({ metrics, minimum }: { metrics: DashboardMetrics; minimum: number | null }) {
  const bands = metrics.household_size?.bands ?? {}
  const rows = HOUSEHOLD_BANDS.map(([key, label]) => ({
    label,
    value: bands[key] ?? 0,
    text: countText(bands[key] ?? 0, minimum),
  }))
  const any = rows.some((row) => row.value > 0)

  return <BarPanel title="Household size" unit="households" rows={any ? rows : []} />
}

type Measure = 'people' | 'benefits' | 'value'

/** Where people are, and where benefits went, on one map. */
export function LgaPanel({ metrics, minimum }: { metrics: DashboardMetrics; minimum: number | null }) {
  const [measure, setMeasure] = useState<Measure>('people')
  const coverage = metrics.coverage
  const of = (value: (row: (typeof coverage)[number]) => number) =>
    Object.fromEntries(coverage.map((row) => [row.lga, value(row)]))
  const people = (value: number) => countText(value, minimum)
  const shown = {
    people: { values: metrics.registry.beneficiaries.by_lga, unit: 'people', format: people },
    benefits: { values: of((row) => row.benefit_count), unit: 'benefits', format: count },
    value: { values: of((row) => row.benefit_value), unit: 'delivered', format: compactNaira },
  }[measure]

  const benefits = new Map(coverage.map((row) => [row.lga, row]))
  const lgas = new Set([...Object.keys(metrics.registry.beneficiaries.by_lga), ...benefits.keys()])
  const rows = [...lgas]
    .map((lga) => ({ lga, total: metrics.registry.beneficiaries.by_lga[lga] ?? 0, row: benefits.get(lga) }))
    .sort((a, b) => b.total - a.total)

  return (
    <ChartPanel
      title="By LGA"
      table={{
        columns: ['LGA', 'People', 'Benefits', 'Value'],
        rows: rows.map(({ lga, total, row }) => [
          lga === 'unspecified' ? 'Not recorded' : titleCase(lga),
          people(total),
          count(row?.benefit_count ?? 0),
          compactNaira(row?.benefit_value ?? 0),
        ]),
      }}
    >
      <Segmented
        label="Show on the map"
        value={measure}
        onChange={setMeasure}
        options={[
          { value: 'people', label: 'People' },
          { value: 'benefits', label: 'Benefits' },
          { value: 'value', label: 'Value' },
        ]}
      />
      <LgaMap
        label={`Map of ${shown.unit} by LGA`}
        values={shown.values}
        unit={shown.unit}
        format={shown.format}
        whole={measure !== 'value'}
      />
    </ChartPanel>
  )
}
