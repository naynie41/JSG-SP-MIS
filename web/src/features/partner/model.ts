import { benefitName } from '@/features/benefits/constants'
import type { DashboardResponse, OutputIndicator, TrendPoint } from '@/features/dashboard/types'
import { buildModel, flat, quietMonths, sumOf } from '@/features/executive/model'
import type { Attention, ExecutiveModel, Programme } from '@/features/executive/model'
import type { CoverageRow } from '@/features/gis/types'
import { titleCase } from '@/features/registry/constants'
import { compactNaira, monthLong } from '@/features/reports/charts/geometry'
import { isHeld } from '@/features/reports/counts'

/*
 * A development partner's reading of the dashboard: the executive model, which the server
 * has already held to the activities this partner funds, with what only a funder asks about.
 * Money is the recorded value of what was delivered, never treasury spending.
 */

export interface Delivered {
  key: string
  name: string
  times: number
  people: number
  women: number
  children: number
}

export interface Overlap {
  programme: string
  place: string
  /** The place's name on the map, when it is there. */
  area: string | null
  funders: number
  agencies: number
}

export interface PartnerModel extends ExecutiveModel {
  children: number
  /** Enrolled in a funded activity and not yet given anything. */
  enrolledOnly: number
  delivered: Delivered[]
  perProgramme: Record<string, { delivered: Delivered[]; months: TrendPoint[] }>
  deliveringAgencies: number
  /** Everyone running activities in the funded programmes, including for other funders. */
  runners: { name: string; partner: boolean; activities: number; programmes: number }[]
  /** This partner's own money, by the agency it goes through. */
  through: { name: string; value: number; budget: number }[]
  funders: { name: string; you: boolean; programmes: number }[]
  overlaps: Overlap[]
  checks: { label: string; value: number }[]
}

export const BASE = '/partner'
export const MAP = `${BASE}/investment`
const MOST_ATTENTION = 5

export function buildPartnerModel(data: DashboardResponse, rows: CoverageRow[]): PartnerModel {
  const base = buildModel(data, rows)
  const { minimum } = base
  const people = (value: number) => (isHeld(value, minimum) ? 1 : value)
  const fund = data.metrics.partner_funding
  const registry = fund?.registry
  const funded = fund?.programmes ?? []
  const landscape = fund?.coordination

  const toDelivered = (outputs: OutputIndicator[]): Delivered[] =>
    outputs.map((output) => ({
      key: output.benefit_type,
      name: benefitName(output.benefit_type),
      times: output.interventions,
      people: people(output.beneficiaries),
      women: people(output.women),
      children: people(output.children),
    }))

  const activities = funded.flatMap((programme) => programme.activities)
  const coFunded = new Set(activities.filter((item) => item.co_funded_by_government).map((item) => item.activity_id))
  const programmes = base.programmes.map((programme) => ({
    ...programme,
    activities: programme.activities.map((activity) =>
      coFunded.has(activity.id) ? { ...activity, note: 'Government shares the cost' } : activity,
    ),
  }))

  const through = new Map<string, { name: string; value: number; budget: number }>()
  for (const activity of activities) {
    const name = activity.mda ?? 'Unnamed agency'
    const row = through.get(name) ?? { name, value: 0, budget: 0 }
    row.value += activity.delivered_value
    row.budget += activity.allocated
    through.set(name, row)
  }

  const model: PartnerModel = {
    ...base,
    programmes,
    households: people(fund?.reach.households_reached ?? 0),
    householdSizes: Object.fromEntries(
      Object.entries(registry?.demographics.household_size.bands ?? {}).map(([band, count]) => [band, people(count)]),
    ),
    completeness: registry?.total_individuals
      ? [
          { label: 'NIN', missing: registry.quality.missing.nin },
          { label: 'Phone number', missing: registry.quality.missing.phone },
          { label: 'Date of birth', missing: registry.quality.missing.date_of_birth },
          { label: 'Gender', missing: registry.quality.missing.gender },
          { label: 'LGA', missing: registry.quality.missing.lga },
        ].map(({ label, missing }) => ({ label, rate: 1 - missing / registry.total_individuals }))
      : [],
    children: people(data.metrics.demographics?.age_bands.children ?? 0),
    enrolledOnly: people(registry ? Math.max(0, registry.funnel.registered - registry.funnel.receiving) : 0),
    delivered: toDelivered(fund?.output_indicators ?? []),
    perProgramme: Object.fromEntries(
      funded.map((programme) => [
        programme.programme_id,
        { delivered: toDelivered(programme.output_indicators), months: programme.delivery_series },
      ]),
    ),
    deliveringAgencies: landscape?.landscape.delivering_agencies ?? 0,
    runners: (landscape?.agencies ?? []).map((agency) => ({
      name: agency.name ?? 'Unnamed agency',
      partner: agency.kind === 'partner',
      activities: agency.activities,
      programmes: agency.programmes,
    })),
    through: [...through.values()].sort((a, b) => b.budget - a.budget),
    funders: (landscape?.funding_by_partner ?? []).map((funder) => ({
      name: funder.name,
      you: funder.is_self,
      programmes: (funder.is_self ? funder.funded_programmes : funder.shared_programmes) ?? 0,
    })),
    overlaps: (fund?.programme_overlap.cells ?? []).map((cell) => {
      const lga = cell.lga ?? ''
      return {
        programme:
          programmes.find((programme) => programme.id === cell.programme_id)?.name ??
          titleCase(cell.programme ?? 'Unnamed programme'),
        place: titleCase(lga || 'Unnamed area'),
        area: base.areas.find((area) => flat(area.name) === flat(lga))?.name ?? null,
        funders: cell.other_funders,
        agencies: cell.other_mdas,
      }
    }),
    checks: registry
      ? [
          { label: 'Confirmed', value: people(registry.verified) },
          { label: 'Waiting for review', value: people(registry.pending) },
          { label: 'Suspended', value: people(registry.suspended) },
          { label: 'Possible duplicates', value: people(registry.duplicate_records) },
        ]
      : [],
  }

  const anyPeriod = !data.filters?.year && !data.filters?.quarter && !data.filters?.month
  return { ...model, attention: attention(model, anyPeriod) }
}

/** Over, and some of the money was never turned into support. */
const endedWithMoneyLeft = ({ ends, budget, spent }: Programme, today: string) =>
  ends !== null && ends < today && spent < budget

function attention(model: PartnerModel, anyPeriod: boolean): Attention[] {
  const items: Attention[] = []
  const far = model.programmes.filter((programme) => programme.light === 'red').length
  const ended = model.programmes.filter((programme) => endedWithMoneyLeft(programme, model.updated.slice(0, 10)))
  const quiet = quietMonths(model.valueByMonth)

  if (far > 0) {
    items.push({
      tone: 'bad',
      count: far,
      of: model.programmes.length,
      label: far === 1 ? 'Programme is far behind target' : 'Programmes are far behind target',
      note: `Under ${Math.round(model.behind * 100)}% of the people planned have been reached`,
      action: 'See which',
      to: `${BASE}/programmes?show=far`,
    })
  }
  // A chosen period leaves out what was delivered outside it, so neither of these would hold.
  if (anyPeriod && ended.length > 0) {
    items.push({
      tone: 'warn',
      count: ended.length,
      label: ended.length === 1 ? 'Programme has ended with funding left' : 'Programmes have ended with funding left',
      note: `${compactNaira(sumOf(ended, (programme) => programme.budget - programme.spent))} was not delivered`,
      action: 'See more',
      to: ended.length === 1 ? `${BASE}/programmes/${ended[0].id}` : `${BASE}/programmes`,
    })
  }
  if (anyPeriod && quiet.count > 0 && quiet.last) {
    items.push({
      tone: 'warn',
      count: quiet.count,
      label: quiet.count === 1 ? 'Full month without any support recorded' : 'Full months without any support recorded',
      note: `The last was in ${monthLong(quiet.last)}`,
      action: 'See months',
      to: `${BASE}/programmes`,
    })
  }
  if (model.enrolledOnly > 0 && !isHeld(model.enrolledOnly, model.minimum)) {
    items.push({
      tone: 'warn',
      count: model.enrolledOnly,
      label: model.enrolledOnly === 1 ? 'Person is enrolled but not yet supported' : 'People are enrolled but not yet supported',
      action: 'See people',
      to: `${BASE}/registry`,
    })
  }
  if (model.overlaps.length > 0) {
    items.push({
      tone: 'warn',
      count: model.overlaps.length,
      label:
        model.overlaps.length === 1
          ? 'Place where others run the same programme'
          : 'Places where others run the same programme',
      note: 'Worth agreeing who helps whom',
      action: 'See where',
      to: `${BASE}/coordination`,
    })
  }
  return items.slice(0, MOST_ATTENTION)
}
