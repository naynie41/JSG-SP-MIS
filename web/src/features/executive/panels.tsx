import type { ReactNode } from 'react'
import { Panel } from '@/components/Console'
import { ChartPanel, NothingYet, shareOf } from '@/features/console/charts'
import { compactNaira, monthLong } from '@/features/reports/charts/geometry'
import { formatDay } from '@/lib/utils/datetime'
import {
  byEnd,
  byGap,
  byRegistered,
  MEASURES,
  measureText,
  MoneyAndPeople,
  Pyramid,
  Ranked,
  Reach,
  RegisteredSoFar,
  spendParts,
  SpendSplit,
  Timeline,
  ValueSoFar,
} from './charts'
import type { Measure, RankedRow } from './charts'
import { useExecutive } from './context'
import { figure, peopleShare, peopleText } from './format'
import { costPerPerson, sumOf, timeLeft } from './model'
import type { ExecutiveModel } from './model'
import { More } from './pieces'
import styles from './executive.module.css'

/** Charts that stand on more than one page, each with its figures as a table. */

const YEAR = 'Last 12 months'

/** A ranked list whose table is the list itself. */
export function RankedPanel({
  title,
  rows,
  unit,
  columns,
  note,
  className,
}: {
  title: string
  rows: RankedRow[]
  unit: string
  columns: [string, string]
  note?: ReactNode
  className?: string
}) {
  return (
    <ChartPanel
      title={title}
      note={note}
      className={className}
      table={{ columns, rows: rows.map((row) => [row.label, row.text]) }}
    >
      <Ranked rows={rows} unit={unit} />
    </ChartPanel>
  )
}

export function ValuePanel() {
  const { model } = useExecutive()
  return (
    <ChartPanel
      title="Value delivered against budget"
      note={YEAR}
      table={{
        columns: ['Month', 'Delivered so far', 'Share of budget'],
        rows: model.valueSoFar.map((month) => [
          monthLong(month.month),
          compactNaira(month.value),
          shareOf(month.value, model.budget),
        ]),
      }}
    >
      <ValueSoFar model={model} />
    </ChartPanel>
  )
}

export function RegisteredPanel() {
  const { model } = useExecutive()
  return (
    <ChartPanel
      title="Total people registered"
      note={YEAR}
      table={{
        columns: ['Month', 'Registered so far'],
        rows: model.registeredSoFar.map((month) => [monthLong(month.month), month.value.toLocaleString()]),
      }}
    >
      <RegisteredSoFar model={model} />
    </ChartPanel>
  )
}

export function SpendPanel() {
  const { model } = useExecutive()
  const parts = spendParts(model)
  const total = sumOf(parts, (part) => part.value)
  return (
    <ChartPanel
      title="Value delivered, by type of support"
      table={{
        columns: ['Type', 'Value', 'Share'],
        rows: parts.map((part) => [part.label, compactNaira(part.value), shareOf(part.value, total)]),
      }}
    >
      <SpendSplit model={model} />
    </ChartPanel>
  )
}

/** Every area, or the `most` with the largest registers. */
export function ReachPanel({ title, most, note, className }: { title: string; most?: number; note?: ReactNode; className?: string }) {
  const { model, href, map } = useExecutive()
  const { minimum } = model
  const areas = byRegistered(model.areas).slice(0, most)
  return (
    <ChartPanel
      title={title}
      note={note}
      className={className}
      table={{
        columns: ['Area', 'Registered', 'Supported', 'Share'],
        rows: areas.map((area) => [
          area.name,
          peopleText(area.registered, minimum),
          peopleText(area.supported, minimum),
          peopleShare(area.supported, area.registered, minimum),
        ]),
      }}
    >
      <Reach
        areas={areas}
        minimum={minimum}
        columns={most ? undefined : 2}
        link={(area) => href(`${map}?area=${encodeURIComponent(area)}`)}
      />
    </ChartPanel>
  )
}

export function AgePanel({ title, children }: { title: string; children?: ReactNode }) {
  const { model } = useExecutive()
  return (
    <ChartPanel
      title={title}
      table={{
        columns: ['Age', 'Women', 'Men'],
        rows: model.ages.map((band) => [
          band.band,
          peopleText(band.female, model.minimum),
          peopleText(band.male, model.minimum),
        ]),
      }}
    >
      <Pyramid model={model} />
      {children}
    </ChartPanel>
  )
}

export function MoneyAndPeoplePanel() {
  const {
    model: { programmes, minimum },
  } = useExecutive()
  return (
    <ChartPanel
      title="Budget delivered and people reached"
      table={{
        columns: ['Programme', 'Budget delivered', 'People reached'],
        rows: byGap(programmes).map(({ programme }) => [
          programme.name,
          shareOf(programme.spent, programme.budget),
          peopleShare(programme.reached, programme.target, minimum),
        ]),
      }}
    >
      <MoneyAndPeople programmes={programmes} minimum={minimum} />
    </ChartPanel>
  )
}

export function TimePanel() {
  const { model } = useExecutive()
  const now = Date.parse(model.updated)
  return (
    <ChartPanel
      title="Time left"
      table={{
        columns: ['Programme', 'Starts', 'Ends', 'Time left'],
        rows: byEnd(model.programmes).map((programme) => [
          programme.name,
          formatDay(programme.starts),
          formatDay(programme.ends),
          timeLeft(programme, now),
        ]),
      }}
    >
      <Timeline programmes={model.programmes} now={now} />
    </ChartPanel>
  )
}

/** Cost per person, dearest first. Programmes with too few people to publish are left out. */
export const costRows = ({ programmes, minimum }: ExecutiveModel): RankedRow[] =>
  programmes
    .map((programme) => ({ programme, cost: costPerPerson(programme, minimum) ?? 0 }))
    .filter(({ cost }) => cost > 0)
    .sort((a, b) => b.cost - a.cost)
    .map(({ programme, cost }) => ({
      label: programme.name,
      sub: `${figure(programme.reached)} people reached`,
      value: cost,
      text: compactNaira(cost),
    }))

export function CostPanel() {
  const { model } = useExecutive()
  return (
    <RankedPanel
      title="Cost per person reached"
      rows={costRows(model)}
      unit="per person"
      columns={['Programme', 'Cost per person']}
    />
  )
}

export function AttentionPanel() {
  const { model } = useExecutive()
  return (
    <Panel title="Needs attention">
      {model.attention.length === 0 ? (
        <NothingYet>{model.registered > 0 ? 'Nothing needs attention' : 'Nothing to show yet'}</NothingYet>
      ) : (
        <ul className={styles.attention}>
          {model.attention.map((item) => (
            <li key={item.label} data-tone={item.tone}>
              <b>
                {item.count.toLocaleString()}
                {item.of !== undefined && <small> of {item.of.toLocaleString()}</small>}
              </b>
              <span>
                <strong>{item.label}</strong>
                {item.note && <small>{item.note}</small>}
              </span>
              <More to={item.to}>{item.action}</More>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

/** The areas with the most of one measure, as a ranked list. */
export function AreaPanel({ title, measure, most, note }: { title: string; measure: Measure; most?: number; note?: ReactNode }) {
  const { areas, minimum } = useExecutive().model
  const rows = areas
    .filter((area) => area[measure] > 0)
    .sort((a, b) => b[measure] - a[measure])
    .slice(0, most)
    .map((area) => ({ label: area.name, value: area[measure], text: measureText(area, measure, minimum) }))
  return (
    <RankedPanel title={title} note={note} rows={rows} unit={MEASURES[measure].unit} columns={['Area', MEASURES[measure].label]} />
  )
}
