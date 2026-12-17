import { useState } from 'react'
import type { ReactNode } from 'react'
import { Download, Presentation, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { Menu } from '@/components/Menu/Menu'
import { useToast } from '@/components/Toast/ToastProvider'
import { dashboardApi } from '@/features/dashboard/api'
import type { DashboardExportFormat } from '@/features/dashboard/api'
import { useAuth } from '@/lib/auth/AuthProvider'
import { Briefing } from './Briefing'
import { useExecutive } from './context'
import { FilterDialog } from './FilterDialog'
import styles from './executive.module.css'

const FORMATS: { format: DashboardExportFormat; label: string }[] = [
  { format: 'pdf', label: 'PDF' },
  { format: 'xlsx', label: 'Excel' },
  { format: 'csv', label: 'CSV' },
]

function ExportButton() {
  const { filter } = useExecutive()
  const { error, info } = useToast()
  const [busy, setBusy] = useState(false)

  async function save(format: DashboardExportFormat) {
    setBusy(true)
    info('Preparing the file')
    try {
      await dashboardApi.export(format, filter)
    } catch {
      error('Could not export', 'Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Menu
      label="Export as"
      button={{ text: 'Export', icon: Download, variant: 'tertiary' }}
      actions={FORMATS.map(({ format, label }) => ({ label, disabled: busy, onSelect: () => void save(format) }))}
    />
  )
}

/**
 * The line above a page: one sentence on the left, what can be done on the right. The
 * Overview answers "how is the state doing now", so it offers the presentation and leaves
 * choosing a period to the pages behind it.
 */
export function PageHead({ children, home = false }: { children: ReactNode; home?: boolean }) {
  const { hasPermission } = useAuth()
  const [open, setOpen] = useState<'filter' | 'briefing' | null>(null)

  return (
    <div className={styles.head}>
      <p>{children}</p>
      <div className={styles.actions}>
        {!home && (
          <Button variant="tertiary" leftIcon={SlidersHorizontal} onClick={() => setOpen('filter')}>
            Filter
          </Button>
        )}
        {hasPermission('reporting.export') && <ExportButton />}
        {home && (
          <Button leftIcon={Presentation} onClick={() => setOpen('briefing')}>
            Present
          </Button>
        )}
      </div>
      {open === 'filter' && <FilterDialog onClose={() => setOpen(null)} />}
      {open === 'briefing' && <Briefing onClose={() => setOpen(null)} />}
    </div>
  )
}
