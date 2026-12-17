import { useParams } from 'react-router-dom'
import { ChartPanel } from '@/features/console/charts'
import { Monthly } from '@/features/executive/charts'
import { ProgrammePage as SharedProgrammePage } from '@/features/executive/ProgrammePage'
import { compactNaira, monthLong } from '@/features/reports/charts/geometry'
import { DeliveredPanel } from './DeliveredPanel'
import { usePartner } from './usePartner'
import styles from '@/features/executive/executive.module.css'

/** The programme as an executive sees it, then what this partner's money became in it. */
export function ProgrammePage() {
  const { id = '' } = useParams()
  const { model } = usePartner()
  const figures = model.perProgramme[id]

  return (
    <>
      <SharedProgrammePage />
      {figures && (
        <div className={styles.even}>
          <ChartPanel
            title="Value delivered by month"
            note="Last 12 months"
            table={{
              columns: ['Month', 'Value delivered'],
              rows: figures.months.map((month) => [monthLong(month.month), compactNaira(month.value)]),
            }}
          >
            <Monthly points={figures.months} format={compactNaira} unit="delivered" height={230} />
          </ChartPanel>
          <DeliveredPanel title="People helped, by type of support" rows={figures.delivered} />
        </div>
      )}
    </>
  )
}
