import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Panel, Segmented } from '@/components/Console'
import { NothingYet, shareOf } from '@/features/console/charts'
import { compactNaira } from '@/features/reports/charts/geometry'
import { cn } from '@/lib/utils/cn'
import { formatDateTime } from '@/lib/utils/datetime'
import { AreaMap, length, measureOptions } from './charts'
import type { Measure } from './charts'
import { useExecutive } from './context'
import { figure, peopleShare, peopleText } from './format'
import { BASE, supportedAreas } from './model'
import { PageHead } from './PageHead'
import { AgePanel, AttentionPanel, ReachPanel, SpendPanel, ValuePanel } from './panels'
import { Meter, More, ProgrammeRows } from './pieces'
import styles from './executive.module.css'

const MOST_AREAS = 7
const MOST_PROGRAMMES = 8

export function OverviewPage() {
  const { model } = useExecutive()
  return (
    <>
      <PageHead home>Updated {formatDateTime(model.updated)}</PageHead>
      <Hero />
      <div className={styles.grid}>
        <AttentionPanel />
        <BudgetPanel />
        <ValuePanel />
        <SpendPanel />
        <ReachPanel
          title="Registered and supported"
          most={MOST_AREAS}
          note={<More to={`${BASE}/coverage`}>All areas</More>}
        />
        <AgePanel title="Who is registered" />
        <Panel
          title="Programmes against target"
          className={styles.wide}
          aside={<More to={`${BASE}/programmes`}>All programmes</More>}
        >
          {model.programmes.length > 0 ? (
            <ProgrammeRows programmes={model.programmes.slice(0, MOST_PROGRAMMES)} />
          ) : (
            <NothingYet>No programme is under way yet</NothingYet>
          )}
        </Panel>
      </div>
    </>
  )
}

function Hero() {
  const { model, filtered, href, measures } = useExecutive()
  const navigate = useNavigate()
  const [measure, setMeasure] = useState<Measure>('supported')
  const { registered, supported, minimum } = model

  return (
    <section className={styles.hero} aria-labelledby="people-supported">
      <div className={styles.lead}>
        <h2 id="people-supported">People supported</h2>
        <p className={cn(styles.big, supported >= 1000 && styles.bigLong)}>{peopleText(supported, minimum)}</p>
        <p className={styles.say}>
          {registered > 0 ? (
            <>
              That is <em>{peopleShare(supported, registered, minimum)}</em> of the {registered.toLocaleString()} people
              registered in Jigawa
            </>
          ) : filtered ? (
            'No one matches this filter'
          ) : (
            'Figures appear here once agencies register people'
          )}
        </p>
        <div className={styles.share} aria-hidden="true">
          <b style={length(supported, registered)} />
        </div>
        <dl className={styles.figures}>
          <div>
            <dt>Value delivered</dt>
            <dd>{compactNaira(model.value)}</dd>
          </div>
          <div>
            <dt>LGAs with support</dt>
            <dd>
              {supportedAreas(model.areas).length} of {model.areas.length}
            </dd>
          </div>
          <div>
            <dt>Agencies delivering</dt>
            <dd>{figure(model.agencies.length)}</dd>
          </div>
        </dl>
      </div>
      <div className={styles.heroMap}>
        <Segmented label="Show on the map" options={measureOptions(measures)} value={measure} onChange={setMeasure} />
        <AreaMap
          dark
          names={12}
          areas={model.areas}
          measure={measure}
          minimum={minimum}
          onPick={(area) => navigate(href(`${BASE}/coverage?area=${encodeURIComponent(area)}&measure=${measure}`))}
        />
      </div>
    </section>
  )
}

function BudgetPanel() {
  const { value, budget, agencies } = useExecutive().model
  const funded = agencies.filter((agency) => agency.budget > 0)
  return (
    <Panel title="Budget">
      <p className={styles.money}>{compactNaira(value)}</p>
      <p className={styles.under}>delivered of {compactNaira(budget)}</p>
      <Meter part={value} whole={budget} />
      <p className={styles.ends}>
        <span>
          <b>{shareOf(value, budget)}</b> delivered
        </span>
        <span>
          <b>{compactNaira(Math.max(0, budget - value))}</b> left
        </span>
      </p>
      {funded.length > 0 && (
        <>
          <h3 className={styles.subhead}>Share of budget delivered, by agency</h3>
          <ul className={styles.shares}>
            {funded.slice(0, 5).map((agency) => (
              <li key={agency.name}>
                <span>{agency.name}</span>
                <Meter part={agency.value} whole={agency.budget} />
                <b>{shareOf(agency.value, agency.budget)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  )
}
