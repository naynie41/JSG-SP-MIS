import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, SearchX } from 'lucide-react'
import { BlankPanel, Panel } from '@/components/Console'
import { Icon } from '@/components/Icon/Icon'
import { shareOf } from '@/features/console/charts'
import { compactNaira } from '@/features/reports/charts/geometry'
import { isHeld } from '@/features/reports/counts'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { useExecutive } from './context'
import { figure, peopleShare, peopleText } from './format'
import { costPerPerson, timeLeft, timeUsed } from './model'
import { Meter, Status, STATUS } from './pieces'
import styles from './executive.module.css'

/** What an activity's state means to someone who does not run it. Active needs no words. */
const ACTIVITY_STATE: Record<string, string> = { active: '', draft: 'Not started', completed: 'Finished' }

export function ProgrammePage() {
  const { model, href, base } = useExecutive()
  const { hasPermission } = useAuth()
  const { id } = useParams()
  const programme = model.programmes.find((item) => item.id === id)

  const back = (
    <Link className={styles.back} to={href(`${base}/programmes`)}>
      <Icon icon={ArrowLeft} size={16} />
      Programmes
    </Link>
  )
  if (!programme) {
    return (
      <>
        {back}
        <BlankPanel icon={SearchX} title="No figures for this programme">
          It has no activity yet, or the filter leaves it out
        </BlankPanel>
      </>
    )
  }

  const { minimum } = model
  const { name, target, reached, budget, spent, light, starts, ends, agencies, activities } = programme
  const now = Date.parse(model.updated)
  const used = timeUsed(programme, now)
  const cost = costPerPerson(programme, minimum)
  const dates = starts && ends ? `${formatDay(starts)} to ${formatDay(ends)}` : 'Dates not set'

  return (
    <>
      {back}
      <header className={styles.title}>
        <h1>{name}</h1>
        <Status light={light} />
        <p>{[agencies.join(', '), dates].filter(Boolean).join(' · ')}</p>
      </header>

      <div className={styles.three}>
        <Panel title="People reached">
          <p className={styles.money}>{peopleText(reached, minimum)}</p>
          <p className={styles.under}>{target > 0 ? `of ${target.toLocaleString()} planned` : 'No target set'}</p>
          {target > 0 && (
            <>
              <Meter part={reached} whole={target} tone={STATUS[light].tone} />
              <p className={styles.ends}>
                <span>
                  <b>{peopleShare(reached, target, minimum)}</b> reached
                </span>
                {!isHeld(reached, minimum) && (
                  <span>
                    <b>{figure(Math.max(0, target - reached))}</b> to go
                  </span>
                )}
              </p>
            </>
          )}
        </Panel>
        <Panel title="Budget">
          <p className={styles.money}>{compactNaira(spent)}</p>
          <p className={styles.under}>{budget > 0 ? `delivered of ${compactNaira(budget)}` : 'No budget set'}</p>
          {budget > 0 && <Meter part={spent} whole={budget} />}
          <p className={styles.ends}>
            {budget > 0 && (
              <span>
                <b>{shareOf(spent, budget)}</b> delivered
              </span>
            )}
            {cost !== null && (
              <span>
                <b>{compactNaira(cost)}</b> per person
              </span>
            )}
          </p>
        </Panel>
        <Panel title="Time">
          <p className={styles.money}>{timeLeft(programme, now)}</p>
          <p className={styles.under}>{dates}</p>
          {used !== null && (
            <>
              <Meter part={used} whole={1} />
              <p className={styles.ends}>
                <span>
                  <b>{shareOf(used, 1)}</b> of the time used
                </span>
              </p>
            </>
          )}
        </Panel>
      </div>

      {hasPermission('activity.view') && (
        <Panel title="Activities" className={styles.below}>
          <ul className={styles.rows}>
            {activities.map((activity) => (
              <li key={activity.id} className={styles.row} data-plain>
                <span className={styles.rowName}>
                  <strong>{activity.name}</strong>
                  <small>
                    {[activity.agency, ACTIVITY_STATE[activity.status] ?? sentence(activity.status), activity.note]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </span>
                <Meter part={activity.reached} whole={activity.target} tone={STATUS[activity.light].tone} />
                <span className={styles.rowFigure}>
                  <b>
                    {activity.target > 0
                      ? peopleShare(activity.reached, activity.target, minimum)
                      : peopleText(activity.reached, minimum)}
                  </b>
                  <small>
                    {activity.target > 0
                      ? `${peopleText(activity.reached, minimum)} of ${figure(activity.target)}`
                      : 'No target set'}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  )
}
