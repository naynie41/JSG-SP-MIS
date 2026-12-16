import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Panel, Segmented } from '@/components/Console'
import { NothingYet, shareOf } from '@/features/console/charts'
import { AreaMap, length, measureOptions } from '@/features/executive/charts'
import type { Measure } from '@/features/executive/charts'
import { figure, peopleText } from '@/features/executive/format'
import { supportedAreas } from '@/features/executive/model'
import { PageHead } from '@/features/executive/PageHead'
import { AgePanel, AreaPanel, AttentionPanel, RankedPanel, SpendPanel, ValuePanel } from '@/features/executive/panels'
import { More, ProgrammeRows } from '@/features/executive/pieces'
import { compactNaira } from '@/features/reports/charts/geometry'
import { cn } from '@/lib/utils/cn'
import { formatDateTime } from '@/lib/utils/datetime'
import { BASE, MAP } from './model'
import { usePartner } from './usePartner'
import styles from '@/features/executive/executive.module.css'

const MOST_AREAS = 7
const MOST_PROGRAMMES = 8

export function OverviewPage() {
  const { model } = usePartner()
  const budgeted = model.programmes.filter((programme) => programme.budget > 0).sort((a, b) => b.budget - a.budget)

  return (
    <>
      <PageHead>Updated {formatDateTime(model.updated)}</PageHead>
      <Hero />
      <div className={styles.grid}>
        <AttentionPanel />
        <RankedPanel
          title="Funding delivered, by programme"
          rows={budgeted.slice(0, MOST_PROGRAMMES).map(({ name, spent, budget }) => ({
            label: name,
            sub: `${compactNaira(spent)} of ${compactNaira(budget)}`,
            value: spent,
            whole: budget,
            text: shareOf(spent, budget),
          }))}
          unit="of funding delivered"
          columns={['Programme', 'Delivered']}
        />
        <ValuePanel />
        <SpendPanel />
        <AreaPanel
          title="People supported, by area"
          measure="supported"
          most={MOST_AREAS}
          note={<More to={MAP}>See map</More>}
        />
        <AgePanel title="Who was supported" />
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
      <p className={styles.note}>
        Value is what agencies recorded as delivered to people, not a record of payments. Results such as higher income or
        better school attendance need a separate study.
      </p>
    </>
  )
}

function Hero() {
  const { model, href, measures } = usePartner()
  const navigate = useNavigate()
  const [measure, setMeasure] = useState<Measure>('supported')
  const { value, budget, minimum } = model

  return (
    <section className={styles.hero} aria-labelledby="value-delivered">
      <div className={styles.lead}>
        <h2 id="value-delivered">Support delivered with your funding</h2>
        <p className={cn(styles.big, styles.bigLong)}>{compactNaira(value)}</p>
        <p className={styles.say}>
          {budget > 0 ? (
            <>
              That is <em>{shareOf(value, budget)}</em> of the {compactNaira(budget)} you committed
            </>
          ) : (
            'No budget is set for these activities'
          )}
        </p>
        <div className={styles.share} aria-hidden="true">
          <b style={length(value, budget)} />
        </div>
        <dl className={styles.figures}>
          <div>
            <dt>People supported</dt>
            <dd>{peopleText(model.supported, minimum)}</dd>
          </div>
          <div>
            <dt>LGAs with support</dt>
            <dd>
              {supportedAreas(model.areas).length} of {model.areas.length}
            </dd>
          </div>
          <div>
            <dt>Agencies delivering</dt>
            <dd>{figure(model.deliveringAgencies)}</dd>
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
          onPick={(area) => navigate(href(`${MAP}?area=${encodeURIComponent(area)}&measure=${measure}`))}
        />
      </div>
    </section>
  )
}
