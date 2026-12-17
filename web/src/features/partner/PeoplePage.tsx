import { shareOf } from '@/features/console/charts'
import type { RankedRow } from '@/features/executive/charts'
import { peopleShare, peopleText } from '@/features/executive/format'
import { PageHead } from '@/features/executive/PageHead'
import { AgePanel, AreaPanel, RankedPanel } from '@/features/executive/panels'
import { More, Tiles } from '@/features/executive/pieces'
import { DeliveredPanel } from './DeliveredPanel'
import { MAP } from './model'
import { usePartner } from './usePartner'
import styles from '@/features/executive/executive.module.css'

const MOST_AREAS = 6

export function PeoplePage() {
  const { model } = usePartner()
  const { minimum, supported } = model
  const counts = (rows: [label: string, value: number][]): RankedRow[] =>
    rows.filter(([, value]) => value > 0).map(([label, value]) => ({ label, value, text: peopleText(value, minimum) }))

  return (
    <>
      <PageHead>Each person is counted once</PageHead>
      <Tiles
        label="People"
        items={[
          { label: 'People supported', value: peopleText(supported, minimum) },
          { label: 'Households', value: peopleText(model.households, minimum) },
          { label: 'Are women', value: peopleShare(model.women, supported, minimum) },
          { label: 'Are under 18', value: peopleShare(model.children, supported, minimum) },
        ]}
      />
      <div className={styles.even}>
        <AgePanel title="Age and gender">
          {model.ageMissing > 0 && (
            <p className={styles.note}>Age is missing for {peopleText(model.ageMissing, minimum)} people</p>
          )}
        </AgePanel>
        <DeliveredPanel title="People helped, by type of support" rows={model.delivered} />
        <RankedPanel
          title="People helped, by programme"
          rows={counts(model.programmes.map(({ name, reached }) => [name, reached])).sort((a, b) => b.value - a.value)}
          unit="people"
          columns={['Programme', 'People']}
        />
        <AreaPanel
          title="People helped, by area"
          measure="supported"
          most={MOST_AREAS}
          note={<More to={MAP}>See map</More>}
        />
        <RankedPanel
          title="Enrolled and supported"
          rows={counts([
            ['Supported', supported],
            ['Enrolled, not yet supported', model.enrolledOnly],
          ])}
          unit="people"
          columns={['Stage', 'People']}
        />
        <RankedPanel
          title="Household size"
          rows={counts(
            Object.entries(model.householdSizes).map(([size, value]) => [
              size === '1' ? '1 person' : `${size.replace('-', '–')} people`,
              value,
            ]),
          )}
          unit="households"
          columns={['People', 'Households']}
        />
        <RankedPanel
          title="Details on record"
          rows={model.completeness.map(({ label, rate }) => ({
            label,
            value: rate ?? 0,
            whole: 1,
            text: shareOf(rate ?? 0, 1),
          }))}
          unit="of records"
          columns={['Detail', 'On record']}
        />
        <RankedPanel
          title="Record checks"
          rows={counts(model.checks.map(({ label, value }) => [label, value]))}
          unit="records"
          columns={['Result', 'Records']}
        />
      </div>
    </>
  )
}
