import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import { Panel, Segmented } from '@/components/Console'
import { Icon } from '@/components/Icon/Icon'
import { NothingYet, shareOf } from '@/features/console/charts'
import { compactNaira } from '@/features/reports/charts/geometry'
import { cn } from '@/lib/utils/cn'
import { formatDateTime } from '@/lib/utils/datetime'
import { AreaMap, length, measureOptions } from './charts'
import type { Measure } from './charts'
import { useExecutive } from './context'
import { figure, peopleShare, peopleText } from './format'
import { BASE, supportedAreas, topPerforming } from './model'
import { PageHead } from './PageHead'
import { AgePanel, AttentionPanel, ReachPanel, SpendPanel, ValuePanel } from './panels'
import { Meter, More, ProgrammeRows } from './pieces'
import styles from './executive.module.css'

const MOST_AREAS = 7
const MOST_PROGRAMMES = 8
const TOP_PARTNERS = 5

export function OverviewPage() {
  const { model } = useExecutive()
  return (
    <>
      <PageHead home>Updated {formatDateTime(model.updated)}</PageHead>
      <Hero />
      <div className={styles.grid}>
        <AttentionPanel />
        <FundingPanel />
        <TopAgenciesPanel />
        <SocuPanel />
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

/** Who pays for the work, with the development partners behind their share on request. */
function FundingPanel() {
  const { value, budget, funding } = useExecutive().model
  const [open, setOpen] = useState(false)
  const total = funding?.total ?? budget
  const partners = funding?.partnerList ?? []
  const shown = partners.slice(0, TOP_PARTNERS)

  return (
    <Panel title="Total funding">
      <p className={styles.money}>{compactNaira(total)}</p>
      <p className={styles.under}>
        committed, of which <b>{compactNaira(value)}</b> ({shareOf(value, total)}) has been delivered
      </p>
      {funding && funding.total > 0 ? (
        <ul className={cn(styles.shares, styles.sources)}>
          <li>
            <span>Government</span>
            <Meter part={funding.government} whole={total} />
            <b>{compactNaira(funding.government)}</b>
          </li>
          <li>
            {partners.length > 0 ? (
              <button
                type="button"
                className={styles.disclose}
                aria-expanded={open}
                aria-controls="funding-partners"
                onClick={() => setOpen((was) => !was)}
              >
                Development partners
                <Icon icon={ChevronDown} size={16} />
              </button>
            ) : (
              <span>Development partners</span>
            )}
            <Meter part={funding.partners} whole={total} />
            <b>{compactNaira(funding.partners)}</b>
          </li>
          {open && (
            <li id="funding-partners" className={styles.partners}>
              <h3 className={styles.subhead}>
                {partners.length > TOP_PARTNERS ? `Top ${TOP_PARTNERS} of ${partners.length} partners` : 'Commitments by partner'}
              </h3>
              <ol>
                {shown.map((partner) => (
                  <li key={partner.name}>
                    <span>{partner.name}</span>
                    <b>{compactNaira(partner.committed)}</b>
                  </li>
                ))}
              </ol>
            </li>
          )}
          <li>
            <span>Philanthropists</span>
            <Meter part={funding.philanthropists} whole={total} />
            <b>{compactNaira(funding.philanthropists)}</b>
          </li>
          {funding.unclassified > 0 && (
            <li>
              <span>Source not recorded</span>
              <Meter part={funding.unclassified} whole={total} />
              <b>{compactNaira(funding.unclassified)}</b>
            </li>
          )}
        </ul>
      ) : (
        <NothingYet>{funding ? 'No funding recorded yet' : 'The breakdown appears after the next refresh'}</NothingYet>
      )}
    </Panel>
  )
}

/** The agencies furthest towards the people they planned to reach. */
function TopAgenciesPanel() {
  const { model } = useExecutive()
  const { minimum, onTrack, behind } = model
  const leaders = topPerforming(model.agencies)
  const tone = (share: number) => (share >= onTrack ? 'good' : share >= behind ? 'warn' : 'bad')

  return (
    <Panel title="Top performing MDAs" aside={<More to={`${BASE}/coordination`}>All agencies</More>}>
      {leaders.length > 0 ? (
        <ol className={styles.rows}>
          {leaders.map((agency, index) => (
            <li key={agency.name} className={styles.row} data-plain>
              <span className={styles.rowName}>
                <strong>
                  {index + 1}. {agency.name}
                </strong>
                <small>
                  {peopleText(agency.supported, minimum)} of {figure(agency.target)} people planned
                </small>
              </span>
              <Meter part={agency.supported} whole={agency.target} tone={tone(agency.supported / agency.target)} />
              <span className={styles.rowFigure}>
                <b>{peopleShare(agency.supported, agency.target, minimum)}</b>
                <small>of target</small>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <NothingYet>No agency has set a target yet</NothingYet>
      )}
    </Panel>
  )
}

/** The people taken from the SOCU social register, and how many have been helped. */
function SocuPanel() {
  const { socu, registered, minimum } = useExecutive().model
  return (
    <Panel title="From the SOCU register">
      {socu.registered > 0 ? (
        <>
          <p className={styles.money}>{peopleText(socu.registered, minimum)}</p>
          <p className={styles.under}>
            people registered from SOCU, {peopleShare(socu.registered, registered, minimum)} of everyone registered
          </p>
          <Meter part={socu.supported} whole={socu.registered} />
          <p className={styles.ends}>
            <span>
              <b>{peopleShare(socu.supported, socu.registered, minimum)}</b> supported
            </span>
            <span>
              <b>{peopleText(Math.max(0, socu.registered - socu.supported), minimum)}</b> not yet
            </span>
          </p>
          <dl className={styles.socuFacts}>
            <div>
              <dt>Households</dt>
              <dd>{peopleText(socu.households, minimum)}</dd>
            </div>
            <div>
              <dt>LGAs</dt>
              <dd>{socu.lgas}</dd>
            </div>
            <div>
              <dt>Value delivered</dt>
              <dd>{compactNaira(socu.value)}</dd>
            </div>
          </dl>
        </>
      ) : (
        <NothingYet>No one has been registered from SOCU yet. Mark an upload’s source as SOCU to count it here</NothingYet>
      )}
    </Panel>
  )
}
