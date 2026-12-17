import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Icon } from '@/components/Icon/Icon'
import { LoadError, Loading, Segmented } from '@/components/Console'
import { NothingYet } from '@/features/console/charts'
import { titleCase } from '@/features/registry/constants'
import { compactNaira } from '@/features/reports/charts/geometry'
import { isHeld } from '@/features/reports/counts'
import { AreaMap, measureOptions, measureText } from './charts'
import type { Measure } from './charts'
import { useExecutive } from './context'
import { figure, peopleShare, peopleText } from './format'
import { useAreas } from './hooks'
import type { Area } from './model'
import { PageHead } from './PageHead'
import { AreaPanel, ReachPanel } from './panels'
import { Meter } from './pieces'
import styles from './executive.module.css'

const MOST_WARDS = 40

export function MapPage() {
  const { model, measures } = useExecutive()
  const [params, setParams] = useSearchParams()
  const { areas, minimum } = model
  const showsRegistered = measures.includes('registered')

  const asked = params.get('measure') ?? ''
  const measure: Measure = measures.find((item) => item === asked) ?? measures[0]
  const area = areas.find((item) => item.name === params.get('area'))

  const choose = (key: 'measure' | 'area', value: string | null) =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (value === null) next.delete(key)
      else next.set(key, value)
      return next
    })

  const places = `${areas.filter((item) => item[measure] > 0).length} of ${areas.length} local government areas`
  const finding: Record<Measure, string> = {
    supported: `Support has reached ${places}`,
    registered: `People are registered in ${places}`,
    value: `${compactNaira(model.value)} delivered across ${places}`,
    committed: `${compactNaira(model.budget)} committed across ${places}`,
  }

  return (
    <>
      <PageHead>
        <strong className={styles.finding}>{finding[measure]}</strong>
      </PageHead>
      <div className={styles.mapGrid}>
        <section className={styles.card} aria-label="Map">
          <Segmented
            label="Show on the map"
            options={measureOptions(measures)}
            value={measure}
            onChange={(next) => choose('measure', next)}
          />
          <AreaMap
            areas={areas}
            measure={measure}
            minimum={minimum}
            selected={area?.name}
            onPick={(name) => choose('area', name)}
          />
          {measure === 'committed' && (
            <p className={styles.note}>An activity that works in several areas counts its full budget in each</p>
          )}
        </section>
        <section className={styles.side} aria-label={area ? area.name : 'All areas'}>
          {area ? (
            <AreaDetail area={area} onBack={() => choose('area', null)} />
          ) : (
            <Places measure={measure} onPick={(name) => choose('area', name)} />
          )}
        </section>
      </div>
      {showsRegistered ? (
        <ReachPanel title="Registered and supported in every area" className={styles.below} />
      ) : (
        <div className={styles.even}>
          <AreaPanel title="People supported, by area" measure="supported" />
          <AreaPanel title="Value delivered, by area" measure="value" />
        </div>
      )}
    </>
  )
}

function AreaDetail({ area, onBack }: { area: Area; onBack: () => void }) {
  const {
    measures,
    model: { minimum },
  } = useExecutive()
  const showsRegistered = measures.includes('registered')
  const facts: [string, string][] = [
    showsRegistered
      ? ['People registered', peopleText(area.registered, minimum)]
      : ['Committed', compactNaira(area.committed)],
    ['People supported', peopleText(area.supported, minimum)],
    ['Value delivered', compactNaira(area.value)],
    ['Households', peopleText(area.households, minimum)],
    ['Programmes', figure(area.programmes)],
    ['Activities', figure(area.activities)],
  ]
  return (
    <>
      <button type="button" className={styles.back} onClick={onBack}>
        <Icon icon={ArrowLeft} size={16} />
        All areas
      </button>
      <h2>{area.name}</h2>
      <dl className={styles.facts}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {showsRegistered && (
        <>
          <h3 className={styles.subhead}>Share of registered people supported</h3>
          <Meter part={area.supported} whole={area.registered} />
          <p className={styles.ends}>
            <b>{peopleShare(area.supported, area.registered, minimum)}</b>
          </p>
        </>
      )}
      <h3 className={styles.subhead}>Agencies working here</h3>
      {area.agencies.length > 0 ? (
        <ul className={styles.plain}>
          {area.agencies.map((agency) => (
            <li key={agency}>{agency}</li>
          ))}
        </ul>
      ) : (
        <p>None yet</p>
      )}
    </>
  )
}

function Places({ measure, onPick }: { measure: Measure; onPick: (area: string) => void }) {
  const { areas, minimum } = useExecutive().model
  const [level, setLevel] = useState<'lga' | 'ward'>('lga')
  const ranked = [...areas].sort((a, b) => b[measure] - a[measure] || a.name.localeCompare(b.name))

  return (
    <>
      <Segmented
        label="List"
        options={[
          { value: 'lga', label: 'LGAs' },
          { value: 'ward', label: 'Wards' },
        ]}
        value={level}
        onChange={setLevel}
      />
      {level === 'ward' ? (
        <Wards />
      ) : (
        <ul className={styles.places}>
          {ranked.map((area) => (
            <li key={area.name}>
              <button type="button" onClick={() => onPick(area.name)}>
                <span>{area.name}</span>
                {area[measure] > 0 ? <b>{measureText(area, measure, minimum)}</b> : <small>None</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** Wards come from their own request, made only once someone asks for them. */
function Wards() {
  const { model, filter, measures } = useExecutive()
  const { minimum } = model
  const wards = useAreas('ward', filter, true)

  if (wards.isError && !wards.data) return <LoadError what="wards" onRetry={() => void wards.refetch()} />
  if (!wards.data) return <Loading label="Loading wards" />

  // Wards too small to print are kept in name order, so the order says nothing about them.
  const rank = (count: number) => (isHeld(count, minimum) ? 1 : count)
  const rows = wards.data.rows
    .filter((ward) => ward.beneficiary_count > 0)
    .sort((a, b) => rank(b.beneficiary_count) - rank(a.beneficiary_count) || a.name.localeCompare(b.name))
  if (rows.length === 0) return <NothingYet>No wards yet</NothingYet>

  return (
    <>
      <p className={styles.note}>
        People {measures.includes('registered') ? 'registered' : 'supported'}
        {rows.length > MOST_WARDS && `, ${MOST_WARDS} largest of ${rows.length}`}
      </p>
      <ul className={styles.places}>
        {rows.slice(0, MOST_WARDS).map((ward) => (
          <li key={ward.key}>
            <span>{titleCase(ward.name)}</span>
            <b>{peopleText(ward.beneficiary_count, minimum)}</b>
          </li>
        ))}
      </ul>
    </>
  )
}
