import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { Panel, SearchBox, Segmented } from '@/components/Console'
import { ChartPanel, NothingYet } from '@/features/console/charts'
import type { TrafficLight } from '@/features/dashboard/types'
import { compactNaira, monthLong } from '@/features/reports/charts/geometry'
import { plural } from '@/lib/utils/text'
import { Monthly } from './charts'
import { useExecutive } from './context'
import { peopleText } from './format'
import { PageHead } from './PageHead'
import { CostPanel, MoneyAndPeoplePanel, RankedPanel, SpendPanel, TimePanel } from './panels'
import { ProgrammeRows, Status, STATUS } from './pieces'
import styles from './executive.module.css'

/** The tiles double as filters; the chosen one is in the address as `?show=`. */
const SHOW: Record<string, TrafficLight> = { track: 'green', behind: 'yellow', far: 'red' }

export function ProgrammesPage() {
  const { model, href, base } = useExecutive()
  const [params] = useSearchParams()
  const [by, setBy] = useState<'people' | 'money'>('people')

  const show = params.get('show') ?? ''
  const waiting = show === 'waiting'
  const light = SHOW[show]
  const shown = light ? model.programmes.filter((programme) => programme.light === light) : model.programmes
  const { programmes, notStarted, minimum } = model
  const percent = (share: number) => Math.round(share * 100)
  const [onTrack, behind] = [percent(model.onTrack), percent(model.behind)]

  const meaning: Record<string, string> = {
    track: `Reached ${onTrack}% or more of target`,
    behind: `Reached ${behind}% to ${onTrack - 1}%`,
    far: `Reached under ${behind}%`,
  }
  // Choosing the tile that is on goes back to everything.
  const tile = (key: string) => ({
    className: styles.tile,
    to: href(show === key ? `${base}/programmes` : `${base}/programmes?show=${key}`),
    'aria-current': show === key ? ('true' as const) : undefined,
  })

  return (
    <>
      <PageHead>
        {programmes.length > 0
          ? `${plural(programmes.length, 'programme is', 'programmes are')} under way`
          : 'No programme is under way yet'}
      </PageHead>

      <nav className={styles.tiles} aria-label="Show programmes by progress" data-count={notStarted.length > 0 ? 4 : 3}>
        {Object.entries(SHOW).map(([key, value]) => (
          <Link key={key} {...tile(key)}>
            <b>{programmes.filter((programme) => programme.light === value).length}</b>
            <Status light={value} />
            <span>{meaning[key]}</span>
          </Link>
        ))}
        {notStarted.length > 0 && (
          <Link {...tile('waiting')}>
            <b>{notStarted.length}</b>
            <Badge dot>Not started</Badge>
            <span>No activity yet</span>
          </Link>
        )}
      </nav>

      {waiting ? (
        <NotStarted names={notStarted} />
      ) : (
        <>
          <Panel
            title={light ? STATUS[light].label : 'All programmes under way'}
            aside={
              <Segmented
                label="Compare by"
                options={[
                  { value: 'people', label: 'People' },
                  { value: 'money', label: 'Budget' },
                ]}
                value={by}
                onChange={setBy}
              />
            }
          >
            {shown.length > 0 ? (
              <ProgrammeRows programmes={shown} money={by === 'money'} />
            ) : (
              <NothingYet>No programmes here</NothingYet>
            )}
          </Panel>
          <div className={styles.even}>
            <MoneyAndPeoplePanel />
            <TimePanel />
            <CostPanel />
            <SpendPanel />
            <ChartPanel
              title="Value delivered by month"
              note="Last 12 months"
              table={{
                columns: ['Month', 'Value delivered'],
                rows: model.valueByMonth.map((month) => [monthLong(month.month), compactNaira(month.value)]),
              }}
            >
              <Monthly points={model.valueByMonth} format={compactNaira} unit="delivered" height={230} />
            </ChartPanel>
            <RankedPanel
              title="Benefits delivered, by type"
              rows={model.types.map((type) => ({ label: type.name, value: type.count, text: peopleText(type.count, minimum) }))}
              unit="benefits"
              columns={['Type', 'Benefits']}
            />
          </div>
        </>
      )}
    </>
  )
}

function NotStarted({ names }: { names: string[] }) {
  const [query, setQuery] = useState('')
  const found = names.filter((name) => name.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <Panel title="Not started">
      <div className={styles.search}>
        <SearchBox label="Search programmes" value={query} onChange={setQuery} />
      </div>
      {found.length > 0 ? (
        <ul className={styles.names}>
          {found.map((name, index) => (
            <li key={index}>{name}</li>
          ))}
        </ul>
      ) : (
        <NothingYet>No programme matches</NothingYet>
      )}
    </Panel>
  )
}
