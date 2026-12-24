import type { ReactNode } from 'react'
import { shareOf } from '@/features/console/charts'
import { compactNaira, monthLong } from '@/features/reports/charts/geometry'
import { REGISTRATION_SOURCE_LABELS } from '@/features/registry/constants'
import { isHeld } from '@/features/reports/counts'
import { plural } from '@/lib/utils/text'
import { casesOf } from './cases'
import {
  AreaMap,
  byGap,
  byRegistered,
  length,
  MoneyAndPeople,
  Monthly,
  Outcome,
  Pyramid,
  Ranked,
  Reach,
  RegisteredSoFar,
  spendParts,
  SpendSplit,
  Timeline,
  ValueSoFar,
} from './charts'
import type { RankedRow } from './charts'
import { figure, peopleShare, peopleText } from './format'
import { daysLeft, sumOf, supportedAreas, topPerforming } from './model'
import type { ExecutiveModel, Programme } from './model'
import { costRows } from './panels'
import { STATUS } from './pieces'
import styles from './briefing.module.css'

/*
 * The presentation, written from the figures: each slide states a finding, draws it, and
 * lists the numbers behind it. A slide with nothing to say is left out.
 */

export interface Slide {
  section: string
  body: ReactNode
}

type Fact = [value: string, label: string]

/** Rows that fit on a projector; a longer list says how many it left out. */
const MOST_ROWS = 8
const CHART_HEIGHT = '46vh'
const SOON = 60
const TOP_PARTNERS = 5

function Facts({ facts }: { facts: Fact[] }) {
  return (
    <dl className={styles.facts}>
      {facts.map(([value, label]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const shortList = (total: number, which: string) =>
  total > MOST_ROWS && (
    <p className={styles.left}>
      The {MOST_ROWS} {which}, of {total}
    </p>
  )

export function buildSlides(model: ExecutiveModel): Slide[] {
  const { minimum, areas, programmes, agencies, registered, supported, budget, value } = model
  if (registered === 0) {
    return [{ section: 'Summary', body: <Finding title="No people are registered yet" /> }]
  }

  const slides: Slide[] = []
  const add = (section: string, title: ReactNode, chart: ReactNode, facts: (Fact | false)[] = []) => {
    const shown = facts.filter((fact) => fact !== false)
    slides.push({
      section,
      body: (
        <Finding title={title}>
          <div className={styles.evidence} data-alone={shown.length === 0 || undefined}>
            <div className={styles.chart}>{chart}</div>
            {shown.length > 0 && <Facts facts={shown} />}
          </div>
        </Finding>
      ),
    })
  }

  const reachedAreas = supportedAreas(areas).sort((a, b) => b.supported - a.supported)
  const reach = `${reachedAreas.length} of ${areas.length}`

  /* ---- Summary */
  slides.push({
    section: 'Summary',
    body: (
      <div className={styles.split}>
        <div>
          <h2>People supported in Jigawa</h2>
          <p className={styles.huge} data-long={supported >= 1000 || undefined}>
            {peopleText(supported, minimum)}
          </p>
          <p>
            {peopleShare(supported, registered, minimum)} of the {registered.toLocaleString()} people registered
          </p>
          <div className={styles.row}>
            <Facts
              facts={[
                [compactNaira(value), 'Value delivered'],
                [reach, 'Areas with support'],
                [figure(programmes.length), 'Programmes under way'],
                [figure(agencies.length), 'Agencies delivering'],
              ]}
            />
          </div>
        </div>
        <AreaMap dark areas={areas} measure="supported" minimum={minimum} names={0} legend={false} />
      </div>
    ),
  })

  /* ---- Places */
  const leading = reachedAreas.slice(0, 3)
  slides.push({
    section: 'Places',
    body: (
      <div className={styles.split} data-wide-map>
        <div>
          <h2>
            Support has reached <em>{reach}</em> local government areas
          </h2>
          {reachedAreas.length > 0 && (
            <div className={styles.under}>
              <Ranked
                size="small"
                unit="people supported"
                rows={reachedAreas
                  .slice(0, 7)
                  .map((area) => ({ label: area.name, value: area.supported, text: peopleText(area.supported, minimum) }))}
              />
            </div>
          )}
          {reachedAreas.length > 3 && !leading.some((area) => isHeld(area.supported, minimum)) && (
            <p>
              {leading[0].name}, {leading[1].name} and {leading[2].name} have{' '}
              {shareOf(
                sumOf(leading, (area) => area.supported),
                sumOf(reachedAreas, (area) => area.supported),
              )}{' '}
              of the people supported
            </p>
          )}
        </div>
        <AreaMap dark areas={areas} measure="supported" minimum={minimum} names={12} />
      </div>
    ),
  })
  add(
    'Places',
    reachedAreas.length === areas.length ? (
      'Every area has had some support'
    ) : (
      <>
        <em>{peopleText(model.waiting, minimum)}</em> registered people live in areas with no support yet
      </>
    ),
    <Reach areas={byRegistered(areas)} minimum={minimum} columns={3} />,
  )

  /* ---- Money */
  const { funding } = model
  const committed = funding?.partners ?? 0
  if (funding && funding.total > 0) {
    const sources = (
      [
        ['Government', funding.government],
        ['Development partners', funding.partners],
        ['Philanthropists', funding.philanthropists],
        ['Source not recorded', funding.unclassified],
      ] as const
    )
      .filter(([, amount]) => amount > 0)
      .map(([label, amount]) => ({ label, value: amount, whole: funding.total, text: compactNaira(amount) }))
    const lead = sources.reduce((most, source) => (source.value > most.value ? source : most))
    add(
      'Money',
      <>
        <em>{shareOf(lead.value, funding.total)}</em> of the {compactNaira(funding.total)} funding comes from{' '}
        {lead.label === 'Source not recorded' ? 'sources not recorded' : lead.label.toLowerCase()}
      </>,
      <Ranked size="large" unit="committed" rows={sources} />,
      sources.map<Fact>((source) => [shareOf(source.value, funding.total), source.label.toLowerCase()]),
    )
  }
  if (funding && funding.partnerList.length > 0) {
    const partners = funding.partnerList
    add(
      'Money',
      <>
        Development partners have committed <em>{compactNaira(funding.partners)}</em>
      </>,
      <>
        <Ranked
          size={partners.length < 4 ? 'large' : undefined}
          unit="committed"
          rows={partners.slice(0, TOP_PARTNERS).map((partner) => ({
            label: partner.name,
            value: partner.committed,
            text: compactNaira(partner.committed),
          }))}
        />
        {partners.length > TOP_PARTNERS && (
          <p className={styles.left}>
            The {TOP_PARTNERS} largest, of {partners.length} partners
          </p>
        )}
      </>,
    )
  }
  if (budget > 0 && value > 0) {
    add(
      'Money',
      <>
        <em>{compactNaira(value)}</em> delivered of a {compactNaira(budget)} budget
      </>,
      <ValueSoFar model={model} height={CHART_HEIGHT} />,
      [
        [shareOf(value, budget), 'of the budget delivered'],
        value < budget && [compactNaira(budget - value), 'still to deliver'],
        committed > 0 && [compactNaira(committed), 'committed by development partners'],
      ],
    )
  }
  const active = model.valueByMonth.filter((month) => month.value > 0)
  if (active.length > 0) {
    const best = active.reduce((most, month) => (month.value > most.value ? month : most))
    const year = sumOf(active, (month) => month.value)
    add(
      'Money',
      active.length > 1 && best.value / year > 0.25 ? (
        <>
          <em>{shareOf(best.value, year)}</em> of the last 12 months’ support came in {monthLong(best.month)}
        </>
      ) : (
        'Support delivered in the last 12 months'
      ),
      <Monthly points={model.valueByMonth} format={compactNaira} unit="delivered" height={CHART_HEIGHT} />,
      [
        [compactNaira(best.value), `delivered in ${monthLong(best.month)}, the highest month`],
        [`${active.length} of ${model.valueByMonth.length}`, 'months had any support'],
        [monthLong(active[active.length - 1].month), 'was the last month with support'],
      ],
    )
  }
  const parts = spendParts(model)
  if (parts.length > 0) {
    const most = parts.reduce((a, b) => (b.value > a.value ? b : a))
    add(
      'Money',
      <>
        <em>{shareOf(most.value, sumOf(parts, (part) => part.value))}</em> of the value delivered was{' '}
        {most.label === 'Other' ? 'other support' : most.label.toLowerCase()}
      </>,
      <div className={styles.tall}>
        <SpendSplit model={model} />
      </div>,
      model.types.slice(0, 3).map((type) => [peopleText(type.count, model.minimum), `${type.name.toLowerCase()} benefits given`]),
    )
  }
  const funded = agencies.filter((agency) => agency.budget > 0).sort((a, b) => b.value / b.budget - a.value / a.budget)
  if (funded.length > 0) {
    add(
      'Money',
      funded.length === 1
        ? `${funded[0].name} has used ${shareOf(funded[0].value, funded[0].budget)} of its budget`
        : `${funded[0].name} has used the largest share of its budget`,
      <>
        <Ranked
          size={funded.length < 5 ? 'large' : undefined}
          unit="of budget delivered"
          rows={funded.slice(0, MOST_ROWS).map((agency) => ({
            label: agency.name,
            sub: `${compactNaira(agency.value)} of ${compactNaira(agency.budget)}`,
            value: agency.value,
            whole: agency.budget,
            text: shareOf(agency.value, agency.budget),
          }))}
        />
        {shortList(funded.length, 'furthest ahead')}
      </>,
    )
  }

  /* ---- Programmes */
  if (programmes.length > 0) programmeSlides(model, add)

  /* ---- People */
  const band = (start: string) => model.ages.find((age) => age.band.startsWith(start))
  const inBand = (start: string, label: string): Fact | false => {
    const age = band(start)
    if (!age || isHeld(age.female, minimum) || isHeld(age.male, minimum)) return false
    return [figure(age.female + age.male), label]
  }
  if (model.women + model.men > 0) {
    const tenths = Math.round((model.women / (model.women + model.men)) * 10)
    add(
      'People',
      isHeld(model.women, minimum) || tenths === 0 || tenths === 10 ? (
        'Who is registered'
      ) : (
        <>
          About <em>{tenths} in 10</em> people registered are women
        </>
      ),
      <Pyramid model={model} />,
      [
        [peopleText(model.women, minimum), 'women registered'],
        [peopleText(model.men, minimum), 'men registered'],
        inBand('60', 'aged 60 or over'),
        inBand('0', 'under 18'),
        model.ageMissing > 0 && [peopleText(model.ageMissing, minimum), 'have no age recorded and are not in the chart'],
      ],
    )
  }
  const added = sumOf(model.registrations, (month) => month.value)
  if (added > 0 && (model.registeredSoFar.at(-1)?.value ?? 0) > 0) {
    const best = model.registrations.reduce((most, month) => (month.value > most.value ? month : most))
    const nin = model.completeness[0].rate
    add(
      'People',
      best.value / registered > 0.25 && !isHeld(best.value, minimum) ? (
        <>
          <em>{shareOf(best.value, registered)}</em> of people were registered in {monthLong(best.month)}
        </>
      ) : (
        <>
          <em>{figure(registered)}</em> people are now registered
        </>
      ),
      <RegisteredSoFar model={model} height={CHART_HEIGHT} />,
      [
        ...model.sources
          .slice(0, 2)
          .map<Fact>((source) => [peopleText(source.value, minimum), source.label === REGISTRATION_SOURCE_LABELS.manual ? 'typed in by hand' : `added from ${source.label}`]),
        [figure(model.households), 'households'],
        nin !== null && [shareOf(nin, 1), 'have a NIN recorded'],
      ],
    )
  }

  const { socu } = model
  if (socu.registered > 0) {
    const waiting = Math.max(0, socu.registered - socu.supported)
    add(
      'People',
      isHeld(socu.supported, minimum) ? (
        <>
          <em>{peopleText(socu.registered, minimum)}</em> people came from the SOCU register
        </>
      ) : (
        <>
          <em>{peopleShare(socu.supported, socu.registered, minimum)}</em> of the people from the SOCU register have been
          supported
        </>
      ),
      <Ranked
        size="large"
        unit="people from SOCU"
        rows={[
          { label: 'Supported', value: socu.supported, whole: socu.registered, text: peopleText(socu.supported, minimum), tone: 'good' },
          { label: 'Not yet supported', value: waiting, whole: socu.registered, text: peopleText(waiting, minimum) },
        ]}
      />,
      [
        [peopleText(socu.registered, minimum), `registered from SOCU, ${peopleShare(socu.registered, registered, minimum)} of everyone`],
        socu.households > 0 && [peopleText(socu.households, minimum), 'households from SOCU'],
        [String(socu.lgas), socu.lgas === 1 ? 'local government area' : 'local government areas'],
        socu.value > 0 && [compactNaira(socu.value), 'delivered to them'],
      ],
    )
  }

  /* ---- Agencies */
  const leaders = topPerforming(agencies)
  if (leaders.length > 0) {
    const tone = (share: number) => (share >= model.onTrack ? 'good' : share >= model.behind ? 'warn' : 'bad')
    const best = leaders[0]
    add(
      'Agencies',
      leaders.length === 1 ? (
        `${best.name} has reached ${peopleShare(best.supported, best.target, minimum)} of its target`
      ) : (
        <>
          Top performing MDAs: <em>{best.name}</em> leads at {peopleShare(best.supported, best.target, minimum)} of its target
        </>
      ),
      <Ranked
        size={leaders.length < 4 ? 'large' : undefined}
        unit="of target reached"
        rows={leaders.map((agency, index) => ({
          label: `${index + 1}. ${agency.name}`,
          sub: `${peopleText(agency.supported, minimum)} of ${figure(agency.target)} people planned`,
          value: agency.supported,
          whole: agency.target,
          text: peopleShare(agency.supported, agency.target, minimum),
          tone: tone(agency.supported / agency.target),
        }))}
      />,
    )
  }
  if (agencies.length > 0) {
    const ministries = model.ministries.slice(0, 2)
    const most = Math.max(0, ...ministries.flatMap((ministry) => ministry.programmes.map((item) => item.reached)))
    const block = (title: string, unit: string, rows: RankedRow[]) => (
      <section key={title}>
        <h3>{title}</h3>
        <Ranked size="small" unit={unit} rows={rows.slice(0, 4)} />
      </section>
    )
    add(
      'Agencies',
      agencies.length === 1 ? `${agencies[0].name} is delivering support` : `${agencies[0].name} has supported the most people`,
      <div className={styles.four}>
        {block(
          'People supported',
          'people supported',
          agencies.map((agency) => ({
            label: agency.name,
            value: agency.supported,
            text: peopleText(agency.supported, minimum),
          })),
        )}
        {block(
          'Value delivered',
          'delivered',
          [...agencies]
            .sort((a, b) => b.value - a.value)
            .map((agency) => ({ label: agency.name, value: agency.value, text: compactNaira(agency.value) })),
        )}
        {ministries.map((ministry) =>
          block(
            `${ministry.name}, people by programme`,
            'people supported',
            ministry.programmes.map((programme) => ({
              label: programme.name,
              value: programme.reached,
              whole: most,
              text: peopleText(programme.reached, minimum),
            })),
          ),
        )}
      </div>,
    )
  }
  const cases = casesOf(model).filter((item) => item.total > 0)
  if (cases.length > 0) {
    const { total, overdue } = model.referrals
    add(
      'Agencies',
      overdue > 0 ? (
        <>
          <em>
            {overdue.toLocaleString()} of {total.toLocaleString()}
          </em>{' '}
          referrals between agencies are overdue
        </>
      ) : (
        'Agencies working together'
      ),
      <>
        <div className={styles.cases}>
          {cases.map((item) => (
            <section key={item.short}>
              <h3>{item.short}</h3>
              <Outcome {...item} />
            </section>
          ))}
        </div>
        <p className={styles.together}>
          {plural(model.sharedProgrammes, 'programme is', 'programmes are')} run by more than one agency, and{' '}
          {peopleText(model.sharedPeople, minimum).toLowerCase()} people have been helped by more than one
        </p>
      </>,
    )
  }

  /* ---- Attention */
  if (model.attention.length > 0) {
    add(
      'Attention',
      'What needs attention',
      <ul className={styles.attention}>
        {model.attention.map((item) => (
          <li key={item.label}>
            <b>
              {item.count.toLocaleString()}
              {item.of !== undefined && <small> of {item.of.toLocaleString()}</small>}
            </b>
            <span>
              {item.label}
              {item.note && <small>{item.note}</small>}
            </span>
            {item.of !== undefined && (
              <i aria-hidden="true">
                <u style={length(item.count, item.of)} />
              </i>
            )}
          </li>
        ))}
      </ul>,
    )
  }
  return slides
}

type Add = (section: string, title: ReactNode, chart: ReactNode, facts?: (Fact | false)[]) => void

function programmeSlides(model: ExecutiveModel, add: Add) {
  const { programmes, minimum } = model
  const total = programmes.length
  const now = Date.parse(model.updated)
  const at = (light: Programme['light']) => programmes.filter((programme) => programme.light === light).length
  const percent = (share: number) => Math.round(share * 100)
  const onTrack = percent(model.onTrack)
  const behind = percent(model.behind)

  // When they do not all fit, the ones that need a decision are the ones to show.
  add(
    'Programmes',
    <>
      <em>
        {at('green')} of {total}
      </em>{' '}
      programmes under way are on track
    </>,
    <>
      <Ranked
        unit="of people reached"
        rows={programmes.slice(-MOST_ROWS).map((programme) => ({
          label: programme.name,
          sub:
            programme.target > 0
              ? `${peopleText(programme.reached, minimum)} of ${figure(programme.target)} people`
              : 'No target set',
          value: programme.target > 0 ? programme.reached : 0,
          whole: programme.target,
          text: programme.target > 0 ? peopleShare(programme.reached, programme.target, minimum) : 'None',
          tone: STATUS[programme.light].tone,
        }))}
      />
      {shortList(total, 'furthest behind')}
    </>,
    [
      [String(at('green')), `on track, at ${onTrack}% or more of target`],
      [String(at('yellow')), `behind, at ${behind}% to ${onTrack - 1}%`],
      [String(at('red')), `far behind, under ${behind}%`],
      model.notStarted.length > 0 && [figure(model.notStarted.length), 'not started'],
    ],
  )

  const gaps = byGap(programmes)
  if (gaps.length > 0) {
    const ahead = gaps.filter((gap) => gap.ahead > 0).length
    const { programme } = ahead > 0 ? gaps[0] : gaps[gaps.length - 1]
    const money: Fact = [shareOf(programme.spent, programme.budget), `of the ${programme.name} budget delivered`]
    const people: Fact = [
      peopleShare(programme.reached, programme.target, minimum),
      ahead > 0 ? 'of its people reached, the widest gap' : 'of its people reached',
    ]
    add(
      'Programmes',
      ahead > 0 ? (
        <>
          In{' '}
          <em>
            {ahead} of {gaps.length}
          </em>{' '}
          programmes, money is moving faster than people are reached
        </>
      ) : (
        'In every programme, people are reached at least as fast as money is spent'
      ),
      <>
        <MoneyAndPeople programmes={gaps.slice(0, MOST_ROWS).map((gap) => gap.programme)} minimum={minimum} />
        {shortList(gaps.length, 'widest gaps')}
      </>,
      [money, people],
    )
  }

  const timed = programmes.filter((programme) => programme.starts && programme.ends)
  if (timed.length > 0) {
    const days = (programme: Programme) => daysLeft(programme, now) ?? 0
    const ending = timed.filter((programme) => days(programme) >= 0 && days(programme) <= SOON)
    const finished = timed.filter((programme) => days(programme) < 0)
    const running = timed.filter((programme) => days(programme) >= 0).sort((a, b) => days(a) - days(b))
    // Finished programmes give way first when the list is too long for the slide.
    const shown = [...running, ...finished].slice(0, MOST_ROWS)
    add(
      'Programmes',
      ending.length > 0 ? (
        <>
          <em>
            {ending.length} of {total}
          </em>{' '}
          {ending.length === 1 ? 'programmes ends' : 'programmes end'} within {SOON} days
        </>
      ) : (
        'Time left in each programme'
      ),
      <>
        <Timeline programmes={shown} now={now} />
        {shortList(timed.length, 'ending soonest')}
      </>,
      [
        ending.length > 0 && [
          String(ending.filter((programme) => programme.light === 'yellow' || programme.light === 'red').length),
          'of those ending soon are behind target',
        ],
        ending.length > 0 && [
          compactNaira(sumOf(ending, (programme) => Math.max(0, programme.budget - programme.spent))),
          'of their budget is not yet delivered',
        ],
        finished.length > 0 && [
          String(finished.length),
          finished.length === 1 ? 'programme has finished' : 'programmes have finished',
        ],
      ],
    )
  }

  const costs = costRows(model)
  if (costs.length > 0 && model.supported > 0 && !isHeld(model.supported, minimum)) {
    const dearest = costs[0]
    const cheapest = costs[costs.length - 1]
    add(
      'Programmes',
      <>
        Support has cost <em>{compactNaira(model.value / model.supported)}</em> a person on average
      </>,
      <>
        <Ranked unit="per person" rows={costs.slice(0, MOST_ROWS)} />
        {shortList(costs.length, 'highest')}
      </>,
      costs.length > 1
        ? [
            [dearest.text, `${dearest.label}, the highest`],
            [cheapest.text, `${cheapest.label}, the lowest`],
          ]
        : [],
    )
  }
}

function Finding({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className={styles.finding}>
      <h2>{title}</h2>
      {children}
    </div>
  )
}
