import { useState } from 'react'
import { Link } from 'react-router-dom'
import { NoAccess, Panel } from '@/components/Console'
import { ListPage } from '@/features/console/Detail'
import { useAuth } from '@/lib/auth/AuthProvider'
import { DeliveryForm } from './DeliveryForm'
import type { Benefit } from './types'
import styles from '@/features/console/console.module.css'

export function RecordBenefitPage() {
  const { hasPermission } = useAuth()
  const [saved, setSaved] = useState<Benefit | null>(null)

  if (!hasPermission('benefit.create')) return <NoAccess>You do not have permission to record deliveries</NoAccess>

  return (
    <ListPage title="Record delivery">
      <Panel title="Delivery">
        <div className={styles.form}>
          {saved && (
            <p role="status">
              Delivery saved.{' '}
              <Link to={`/beneficiaries/${saved.beneficiary_id}`} className={styles.link}>
                Open the person
              </Link>
            </p>
          )}
          <DeliveryForm key={saved?.id ?? 'first'} onSaved={setSaved} />
        </div>
      </Panel>
    </ListPage>
  )
}
