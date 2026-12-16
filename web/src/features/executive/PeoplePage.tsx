import { Panel } from '@/components/Console'
import { ChartPanel, NothingYet, shareOf } from '@/features/console/charts'
import { monthLong } from '@/features/reports/charts/geometry'
import { Monthly, Ranked } from './charts'
import type { RankedRow } from './charts'
import { useExecutive } from './context'
import { figure, peopleShare, peopleText } from './format'
import { BASE } from './model'
import type { Area } from './model'
import { PageHead } from './PageHead'
import { AgePanel, RankedPanel, RegisteredPanel } from './panels'
import { More, Tiles } from './pieces'
import styles from './executive.module.css'

const MOST_AREAS = 6

export function PeoplePage() {
  const { model } = useExecutive()
  const { minimum, registered } = model

  const count = (label: string, value: number): RankedRow => ({ label, value, text: peopleText(value, minimum) })
  const leading = (of: 'registered' | 'supported') =>
    model.areas
      .filter((area: Area) => area[of] > 0)
      .sort((a, b) => b[of] - a[of])
      .slice(0, MOST_AREAS)
      .map((area) => count(area.name, area[of]))

  return (
    <>
      <PageHead>Each person is counted once</PageHead>
      <Tiles
        label="People"
        items={[
          { label: 'People registered', value: figure(registered) },
          { label: 'People supported', value: peopleText(model.supported, minimum) },
          { label: 'Households', value: figure(model.households) },
          { label: 'Are women', value: peopleShare(model.women, registered, minimum) },
        ]}
      />
      <div className={styles.even}>
        <AgePanel title="Age and gender">
          {model.ageMissing > 0 && (
            <p className={styles.note}>Age is missing for {peopleText(model.ageMissing, minimum)} people</p>
          )}
        </AgePanel>
        <RegisteredPanel />
        <ChartPanel
          title="New people registered"
          note="Last 12 months"
          table={{
            columns: ['Month', 'New people'],
            rows: model.registrations.map((month) => [monthLong(month.month), month.value.toLocaleString()]),
          }}
        >
          <Monthly points={model.registrations} format={figure} unit="people" height={230} />
        </ChartPanel>
        <RankedPanel
          title="Household size"
          rows={Object.entries(model.householdSizes).map(([size, value]) =>
            count(size === '1' ? '1 person' : `${size.replace('-', '–')} people`, value),
          )}
          unit="households"
          columns={['People', 'Households']}
        />
        <Panel title="How complete the records are">
          {registered > 0 ? (
            <>
              <Ranked
                unit="of records"
                rows={model.completeness.map(({ label, rate }) => ({
                  label,
                  value: rate ?? 0,
                  whole: 1,
                  text: rate === null ? 'None' : shareOf(rate, 1),
                }))}
              />
              <h3 className={styles.subhead}>Possible duplicates found in uploads</h3>
              <p className={styles.money}>{model.possibleDuplicates.toLocaleString()}</p>
            </>
          ) : (
            <NothingYet>Nobody is registered yet</NothingYet>
          )}
        </Panel>
        <RankedPanel
          title="Most people registered"
          note={<More to={`${BASE}/coverage?measure=registered`}>See map</More>}
          rows={leading('registered')}
          unit="people registered"
          columns={['Area', 'Registered']}
        />
        <RankedPanel
          title="Most people supported"
          note={<More to={`${BASE}/coverage`}>See map</More>}
          rows={leading('supported')}
          unit="people supported"
          columns={['Area', 'Supported']}
        />
        <RankedPanel
          title="How people were registered"
          rows={model.sources.map((source) => count(source.label, source.value))}
          unit="people"
          columns={['Source', 'People']}
        />
      </div>
    </>
  )
}
