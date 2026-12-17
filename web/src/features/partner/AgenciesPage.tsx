import { Panel } from '@/components/Console'
import { NothingYet, shareOf } from '@/features/console/charts'
import { figure } from '@/features/executive/format'
import { PageHead } from '@/features/executive/PageHead'
import { RankedPanel } from '@/features/executive/panels'
import { More, Tiles } from '@/features/executive/pieces'
import { compactNaira } from '@/features/reports/charts/geometry'
import { plural } from '@/lib/utils/text'
import { MAP } from './model'
import { usePartner } from './usePartner'
import styles from '@/features/executive/executive.module.css'

export function AgenciesPage() {
  const { model } = usePartner()
  const { through, runners, funders, overlaps } = model
  const others = funders.filter((funder) => !funder.you).length

  return (
    <>
      <PageHead>
        {through.length > 0
          ? `Your funding goes through ${plural(through.length, 'agency', 'agencies')}`
          : 'No agency runs an activity you fund here'}
      </PageHead>
      <Tiles
        label="Working together"
        items={[
          { value: figure(model.deliveringAgencies), label: 'Agencies delivering your support' },
          { value: figure(runners.length), label: 'Agencies in the same programmes' },
          { value: figure(others), label: others === 1 ? 'Other funder' : 'Other funders' },
          { value: figure(overlaps.length), label: 'Places with the same programme' },
        ]}
      />

      <Panel title="Where others run the same programme">
        {overlaps.length > 0 ? (
          <ul className={styles.rows}>
            {overlaps.map((overlap) => (
              <li key={`${overlap.programme}-${overlap.place}`} className={styles.overlap}>
                <span className={styles.rowName}>
                  <strong>{overlap.place}</strong>
                  <small>{overlap.programme}</small>
                </span>
                <span>
                  {[
                    overlap.funders > 0 && plural(overlap.funders, 'other funder'),
                    overlap.agencies > 0 && plural(overlap.agencies, 'other agency', 'other agencies'),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
                {overlap.area && <More to={`${MAP}?area=${encodeURIComponent(overlap.area)}`}>See on map</More>}
              </li>
            ))}
          </ul>
        ) : (
          <NothingYet>No one else runs your programmes in the same places</NothingYet>
        )}
      </Panel>

      <div className={styles.even}>
        <RankedPanel
          title="Your funding delivered, by agency"
          rows={through.map(({ name, value, budget }) => ({
            label: name,
            sub: budget > 0 ? `${compactNaira(value)} of ${compactNaira(budget)}` : 'No budget set',
            value,
            whole: budget,
            text: budget > 0 ? shareOf(value, budget) : compactNaira(value),
          }))}
          unit="delivered"
          columns={['Agency', 'Delivered']}
        />
        <RankedPanel
          title="Your funding committed, by agency"
          rows={through
            .filter(({ budget }) => budget > 0)
            .map(({ name, budget }) => ({ label: name, value: budget, text: compactNaira(budget) }))}
          unit="committed"
          columns={['Agency', 'Committed']}
        />
        <RankedPanel
          title="Activities in the same programmes"
          rows={runners.map(({ name, partner, activities, programmes }) => ({
            label: name,
            sub: `${partner ? 'Development partner, ' : ''}${plural(programmes, 'programme')}`,
            value: activities,
            text: figure(activities),
          }))}
          unit="activities"
          columns={['Agency', 'Activities']}
        />
        <RankedPanel
          title="Who funds your programmes"
          rows={funders.map(({ name, you, programmes }) => ({
            label: you ? `${name} (you)` : name,
            value: programmes,
            whole: model.programmes.length,
            text: figure(programmes),
          }))}
          unit="of your programmes"
          columns={['Funder', 'Programmes']}
        />
      </div>
    </>
  )
}
