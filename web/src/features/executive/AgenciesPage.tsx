import { Panel } from '@/components/Console'
import { ChartPanel, NothingYet, shareOf } from '@/features/console/charts'
import { compactNaira } from '@/features/reports/charts/geometry'
import { plural } from '@/lib/utils/text'
import { casesOf } from './cases'
import { Outcome, Ranked } from './charts'
import { useExecutive } from './context'
import { peopleText } from './format'
import { PageHead } from './PageHead'
import { RankedPanel } from './panels'
import { Meter, Tiles } from './pieces'
import styles from './executive.module.css'

export function AgenciesPage() {
  const { model } = useExecutive()
  const { agencies, ministries, minimum } = model
  const partners = model.funding?.partnerList ?? []
  const mostReached = Math.max(0, ...ministries.flatMap((ministry) => ministry.programmes.map((item) => item.reached)))

  return (
    <>
      <PageHead>
        {agencies.length > 0
          ? `${plural(agencies.length, 'agency is', 'agencies are')} delivering support`
          : 'No agency is delivering yet'}
      </PageHead>

      <Panel title="Budget delivered by each agency">
        {agencies.length > 0 ? (
          <ul className={styles.rows}>
            {agencies.map((agency) => (
              <li key={agency.name} className={styles.row} data-plain>
                <span className={styles.rowName}>
                  <strong>{agency.name}</strong>
                  <small>{peopleText(agency.supported, minimum)} people supported</small>
                </span>
                <Meter part={agency.value} whole={agency.budget} />
                <span className={styles.rowFigure}>
                  <b>{agency.budget > 0 ? shareOf(agency.value, agency.budget) : compactNaira(agency.value)}</b>
                  <small>{agency.budget > 0 ? `of ${compactNaira(agency.budget)}` : 'No budget set'}</small>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <NothingYet>No agency has delivered yet</NothingYet>
        )}
      </Panel>

      <div className={styles.below}>
        <Tiles
          label="Working together"
          items={[
            { value: model.activitiesRunning.toLocaleString(), label: 'Activities running' },
            { value: model.sharedProgrammes.toLocaleString(), label: 'Programmes run by more than one agency' },
            { value: peopleText(model.sharedPeople, minimum), label: 'People helped by more than one agency' },
          ]}
        />
      </div>

      <div className={styles.even}>
        <RankedPanel
          title="People supported by each agency"
          rows={agencies.map(({ name, supported }) => ({
            label: name,
            value: supported,
            text: peopleText(supported, minimum),
          }))}
          unit="people supported"
          columns={['Agency', 'People supported']}
        />
        <RankedPanel
          title="Value delivered by each agency"
          rows={[...agencies]
            .sort((a, b) => b.value - a.value)
            .map(({ name, value }) => ({ label: name, value, text: compactNaira(value) }))}
          unit="delivered"
          columns={['Agency', 'Value']}
        />
        <ChartPanel
          title="Largest programmes of the leading ministries"
          note="People supported"
          className={styles.wide}
          table={{
            columns: ['Ministry', 'Programme', 'People supported'],
            rows: ministries.flatMap(({ name, programmes }) =>
              programmes.map((programme) => [name, programme.name, peopleText(programme.reached, minimum)]),
            ),
          }}
        >
          {ministries.length > 0 ? (
            <div className={styles.ministries}>
              {ministries.map(({ name, programmes }) => (
                <div key={name}>
                  <h3>{name}</h3>
                  <Ranked
                    unit="people supported"
                    rows={programmes.map((programme) => ({
                      label: programme.name,
                      value: programme.reached,
                      whole: mostReached,
                      text: peopleText(programme.reached, minimum),
                    }))}
                  />
                </div>
              ))}
            </div>
          ) : (
            <NothingYet>No ministry has delivered yet</NothingYet>
          )}
        </ChartPanel>
        {casesOf(model).map((cases) => (
          <Panel key={cases.title} title={cases.title}>
            {cases.total > 0 ? <Outcome {...cases} /> : <NothingYet>{cases.empty}</NothingYet>}
          </Panel>
        ))}
        <Panel title="Funding partners">
          {partners.length > 0 ? (
            partners.map((partner) => (
              <div key={partner.id} className={styles.partner}>
                <p className={styles.money}>{compactNaira(partner.committed)}</p>
                <p className={styles.under}>committed by {partner.name}</p>
                <p className={styles.ends}>
                  <span>
                    <b>{partner.programmes}</b> {partner.programmes === 1 ? 'programme' : 'programmes'} funded
                  </span>
                  <span>
                    <b>{peopleText(partner.supported, minimum)}</b> people supported
                  </span>
                </p>
              </div>
            ))
          ) : (
            <NothingYet>{model.funding ? 'No funding partner yet' : 'Partners appear after the next refresh'}</NothingYet>
          )}
        </Panel>
      </div>
      <p className={styles.note}>
        {model.connectedSystems > 0
          ? `${plural(model.connectedSystems, 'other system is', 'other systems are')} connected`
          : 'No other government system is connected yet'}
      </p>
    </>
  )
}
