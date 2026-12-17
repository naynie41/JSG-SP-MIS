import { ChartPanel } from '@/features/console/charts'
import { Ranked } from '@/features/executive/charts'
import { peopleText } from '@/features/executive/format'
import type { Delivered } from './model'
import { usePartner } from './usePartner'

/** People helped with each type of support; the table adds how often it was given. */
export function DeliveredPanel({ title, rows }: { title: string; rows: Delivered[] }) {
  const { minimum } = usePartner().model
  const people = (value: number) => peopleText(value, minimum)
  const sorted = [...rows].sort((a, b) => b.people - a.people)

  return (
    <ChartPanel
      title={title}
      table={{
        columns: ['Type', 'Times given', 'People', 'Women', 'Children'],
        rows: sorted.map((row) => [
          row.name,
          people(row.times),
          people(row.people),
          people(row.women),
          people(row.children),
        ]),
      }}
    >
      <Ranked
        unit="people"
        rows={sorted.map((row) => ({
          label: row.name,
          sub: `${people(row.women)} women, ${people(row.children).toLowerCase()} children`,
          value: row.people,
          text: people(row.people),
        }))}
      />
    </ChartPanel>
  )
}
