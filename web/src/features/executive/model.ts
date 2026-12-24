import { benefitName } from '@/features/benefits/constants'
import type { DashboardResponse, GenderAgeBand, TrafficLight, TrendPoint } from '@/features/dashboard/types'
import type { CoverageRow } from '@/features/gis/types'
import { JIGAWA_LGAS } from '@/features/public/jigawaLgas'
import { REGISTRATION_SOURCE_LABELS, titleCase } from '@/features/registry/constants'
import { monthLong } from '@/features/reports/charts/geometry'
import { drawnCount, isHeld } from '@/features/reports/counts'
import { plural } from '@/lib/utils/text'

/*
 * The executive view's reading of the dashboard and the map figures: one shape for the pages
 * and the presentation, so a figure cannot differ between them. No React here.
 *
 * Counts of people under the server's minimum group size are replaced by the smallest
 * possible one before anything is drawn, so neither a bar's length nor a shade on the map
 * gives away what the label withholds.
 */

export interface Area {
  name: string
  registered: number
  supported: number
  value: number
  /** Budgets of the activities here. One that works in several areas counts in full in each. */
  committed: number
  households: number
  programmes: number
  activities: number
  agencies: string[]
}

export interface Activity {
  id: string
  name: string
  agency: string
  status: string
  target: number
  reached: number
  light: TrafficLight
  note?: string
}

export interface Programme {
  id: string
  name: string
  agencies: string[]
  target: number
  reached: number
  budget: number
  spent: number
  light: TrafficLight
  starts: string | null
  ends: string | null
  activities: Activity[]
}

export interface Agency {
  name: string
  supported: number
  value: number
  budget: number
  /** People planned across its activities; 0 when none set a target. */
  target: number
}

export interface Funding {
  total: number
  government: number
  partners: number
  philanthropists: number
  /** Activities recorded before the funding type existed. */
  unclassified: number
  /** Development partners, largest commitment first. */
  partnerList: { id: string; name: string; committed: number; programmes: number; supported: number }[]
}

export interface Socu {
  registered: number
  households: number
  supported: number
  value: number
  lgas: number
}

export interface BenefitType {
  key: string
  name: string
  count: number
  value: number
}

export interface Attention {
  tone: 'bad' | 'warn'
  count: number
  of?: number
  label: string
  note?: string
  action: string
  /** Page and query, without the active filter. */
  to: string
}

export interface ExecutiveModel {
  updated: string
  minimum: number | null
  registered: number
  supported: number
  women: number
  men: number
  ages: GenderAgeBand[]
  ageMissing: number
  households: number
  householdSizes: Record<string, number>
  areas: Area[]
  /** People registered in areas where nobody has been supported. */
  waiting: number
  budget: number
  value: number
  /** Null when the snapshot predates the breakdown. */
  funding: Funding | null
  socu: Socu
  types: BenefitType[]
  valueByMonth: TrendPoint[]
  /** Value delivered so far at the end of each month, including what came before the first. */
  valueSoFar: TrendPoint[]
  registrations: TrendPoint[]
  registeredSoFar: TrendPoint[]
  programmes: Programme[]
  notStarted: string[]
  /** Shares of target that count as on track and as behind. */
  onTrack: number
  behind: number
  agencies: Agency[]
  ministries: { name: string; programmes: { name: string; reached: number }[] }[]
  activitiesRunning: number
  sharedProgrammes: number
  sharedPeople: number
  referrals: { total: number; completed: number; overdue: number; days: number | null }
  requests: { total: number; accepted: number; declined: number; pending: number; hours: number | null }
  complaints: { total: number; late: number; days: number | null }
  connectedSystems: number
  possibleDuplicates: number
  completeness: { label: string; rate: number | null }[]
  sources: { label: string; value: number }[]
  attention: Attention[]
}

export const BASE = '/executive'
const MOST_ATTENTION = 4

/** A name without its spelling differences: the API and the map write places their own way. */
export const flat = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '')
export const sumOf = <T>(items: T[], of: (item: T) => number) => items.reduce((total, item) => total + of(item), 0)

/** The register of programmes can hold the same name twice; the second is told apart by a number. */
function namer() {
  const seen = new Map<string, number>()
  return (raw: string | null) => {
    const name = titleCase(raw?.trim() || 'Unnamed programme')
    const count = (seen.get(name) ?? 0) + 1
    seen.set(name, count)
    return count === 1 ? name : `${name} (${count})`
  }
}

export function buildModel(data: DashboardResponse, rows: CoverageRow[]): ExecutiveModel {
  const { metrics } = data
  const minimum = data.min_cell_size ?? null
  const people = (value: number) => drawnCount(value, minimum)
  const { population, demographics, coordination, registry_quality: quality, trends } = metrics
  const budget = metrics.benefits.budget

  const byName = new Map(rows.map((row) => [flat(row.name), row]))
  const places = JIGAWA_LGAS.map((lga) => ({ name: lga.name, row: byName.get(flat(lga.name)) }))
  const areas = places.map<Area>(({ name, row }) => ({
    name,
    registered: people(row?.beneficiary_count ?? 0),
    supported: people(row?.served ?? 0),
    value: row?.benefit_value ?? 0,
    committed: row?.funding_allocated ?? 0,
    households: people(row?.households ?? 0),
    programmes: row?.active_programmes ?? 0,
    activities: row?.active_activities ?? 0,
    agencies: row?.mdas ?? [],
  }))

  const name = namer()
  const all = metrics.programme_performance ?? []
  const programmes = all
    .filter((programme) => programme.activities.length > 0)
    .map<Programme>((programme) => ({
      id: programme.programme_id,
      name: name(programme.name),
      agencies: programme.mdas.flatMap((mda) => mda.name ?? []),
      target: programme.target,
      reached: people(programme.reached),
      budget: programme.budget.allocated,
      spent: programme.budget.spent,
      light: programme.traffic_light,
      starts: programme.start_date,
      ends: programme.end_date,
      activities: programme.activities.map((activity, index) => ({
        id: activity.activity_id,
        name: activity.name ?? `Activity ${index + 1}`,
        agency: activity.mda ?? '',
        status: activity.status,
        target: activity.target,
        reached: people(activity.reached),
        light: activity.traffic_light,
      })),
    }))
    .sort((a, b) => progress(b) - progress(a))

  const valueByMonth = (trends?.disbursement ?? []).slice(-12)
  let running = budget.utilized_value - sumOf(valueByMonth, (month) => month.value)
  const valueSoFar = valueByMonth.map((month) => ({ month: month.month, value: (running += month.value) }))

  const onTrack = metrics.programme_scoring?.green_min ?? 0.8
  const behind = metrics.programme_scoring?.yellow_min ?? 0.5

  const model: Omit<ExecutiveModel, 'attention'> = {
    updated: data.computed_at,
    minimum,
    registered: population?.total_individuals ?? metrics.registry.beneficiaries.total,
    supported: population?.net_unique_served ?? 0,
    women: people(demographics?.by_gender.female ?? 0),
    men: people(demographics?.by_gender.male ?? 0),
    ages: (demographics?.gender_by_age ?? []).map((band) => ({
      ...band,
      female: people(band.female),
      male: people(band.male),
    })),
    ageMissing: people(demographics?.age_bands.unknown ?? 0),
    households: population?.total_households ?? 0,
    householdSizes: Object.fromEntries(
      Object.entries(metrics.household_size?.bands ?? {}).map(([band, count]) => [band, people(count)]),
    ),
    areas,
    waiting: sumOf(places, ({ row }) => (row && row.served === 0 ? row.beneficiary_count : 0)),
    budget: budget.allocated,
    value: budget.utilized_value,
    funding: metrics.funding
      ? {
          total: metrics.funding.total,
          government: metrics.funding.by_type.government,
          partners: metrics.funding.by_type.partner,
          philanthropists: metrics.funding.by_type.individual,
          unclassified: metrics.funding.by_type.unclassified,
          partnerList: metrics.funding.partners.map((partner) => ({
            id: partner.partner_id,
            name: partner.name,
            committed: partner.committed,
            // An older snapshot carried neither count.
            programmes: partner.funded_programmes ?? 0,
            supported: people(partner.beneficiaries_served ?? 0),
          })),
        }
      : null,
    socu: {
      registered: people(metrics.socu?.registered ?? 0),
      households: people(metrics.socu?.households ?? 0),
      supported: people(metrics.socu?.supported ?? 0),
      value: metrics.socu?.value ?? 0,
      lgas: metrics.socu?.lgas ?? 0,
    },
    types: metrics.benefits.by_type
      .map((type) => ({
        key: type.key ?? 'other',
        name: type.key ? benefitName(type.key) : 'Not set',
        // Nearly one a person, so a small count would give the people away.
        count: people(type.benefit_count),
        value: type.total_value,
      }))
      .filter((type) => type.count > 0)
      .sort((a, b) => b.count - a.count),
    valueByMonth,
    valueSoFar,
    registrations: (trends?.registrations ?? []).slice(-12),
    registeredSoFar: (trends?.beneficiaries_cumulative ?? []).slice(-12),
    programmes,
    notStarted: all
      .filter((programme) => programme.activities.length === 0)
      .map((programme) => titleCase(programme.name?.trim() || 'Unnamed programme'))
      .sort((a, b) => a.localeCompare(b)),
    onTrack,
    behind,
    agencies: (metrics.mda_delivery ?? [])
      .map((row) => ({
        name: row.mda ?? 'Unnamed agency',
        supported: people(row.reached),
        value: row.delivered_value,
        budget: row.allocated,
        target: row.target ?? 0,
      }))
      .filter((row) => row.supported > 0 || row.value > 0)
      .sort((a, b) => b.supported - a.supported),
    ministries: (metrics.ministry_brief ?? [])
      .filter((ministry) => ministry.programmes.length > 0)
      .map((ministry) => ({
        name: ministry.mda,
        programmes: ministry.programmes.map((programme) => ({
          name: titleCase(programme.name),
          reached: people(programme.reached),
        })),
      })),
    activitiesRunning: metrics.programmes.activities_active ?? 0,
    sharedProgrammes: coordination?.joint_programmes ?? 0,
    sharedPeople: people(coordination?.cross_mda_beneficiaries ?? 0),
    referrals: {
      total: metrics.referrals?.total ?? 0,
      completed: metrics.referrals?.completed ?? 0,
      overdue: metrics.referrals?.overdue ?? 0,
      days: metrics.referrals?.avg_completion_days ?? null,
    },
    requests: {
      total: coordination?.request_to_serve.raised ?? 0,
      accepted: coordination?.request_to_serve.accepted ?? 0,
      declined: coordination?.request_to_serve.declined ?? 0,
      pending: coordination?.request_to_serve.pending ?? 0,
      hours: coordination?.request_to_serve.avg_turnaround_hours ?? null,
    },
    complaints: {
      total: metrics.grievances?.total ?? 0,
      late: metrics.grievances?.sla_breaches ?? 0,
      days: metrics.grievances?.avg_resolution_days ?? null,
    },
    connectedSystems: coordination?.sync_health.connectors ?? 0,
    possibleDuplicates: quality?.duplicates_detected ?? 0,
    completeness: [
      { label: 'NIN recorded', rate: quality?.nin_completeness ?? null },
      { label: 'Phone number recorded', rate: quality?.phone_completeness ?? null },
      { label: 'All fields, on average', rate: quality?.data_completeness ?? null },
    ],
    sources: Object.entries(metrics.registry.beneficiaries.by_source)
      .map(([key, count]) => ({ label: REGISTRATION_SOURCE_LABELS[key] ?? titleCase(key), value: people(count) }))
      .filter((source) => source.value > 0)
      .sort((a, b) => b.value - a.value),
  }

  // A chosen period empties the months outside it, which is not a break in support.
  const anyPeriod = !data.filters?.year && !data.filters?.quarter && !data.filters?.month
  return { ...model, attention: attention(model, anyPeriod) }
}

/** Share of target reached; a programme without a target sorts last. */
export const progress = ({ reached, target }: { reached: number; target: number }) =>
  target > 0 ? reached / target : -1

export const supportedAreas = (areas: Area[]) => areas.filter((area) => area.supported > 0)

export const TOP_AGENCIES = 5

/**
 * The agencies furthest towards the people they planned to reach, best first. An agency
 * without a target cannot be ranked on it and is left out; a tie goes to the one that
 * reached more people.
 */
export const topPerforming = (agencies: Agency[], most = TOP_AGENCIES): Agency[] =>
  agencies
    .filter((agency) => agency.target > 0)
    .sort((a, b) => progress({ reached: b.supported, target: b.target }) - progress({ reached: a.supported, target: a.target }) || b.supported - a.supported)
    .slice(0, most)

/** Whole months since the last delivery, leaving out the month under way. */
export function quietMonths(months: TrendPoint[]): { count: number; last: string | null } {
  const last = months.findLastIndex((month) => month.value > 0)
  return last < 0 ? { count: 0, last: null } : { count: Math.max(0, months.length - 2 - last), last: months[last].month }
}

function attention(model: Omit<ExecutiveModel, 'attention'>, anyPeriod: boolean): Attention[] {
  if (model.registered === 0) return []
  const items: Attention[] = []
  const missed = model.areas.filter((area) => area.supported === 0)
  const far = model.programmes.filter((programme) => programme.light === 'red').length
  const quiet = quietMonths(model.valueByMonth)

  if (missed.length > 0) {
    items.push({
      tone: 'bad',
      count: missed.length,
      of: model.areas.length,
      label: missed.length === 1 ? 'Local government area has had no support yet' : 'Local government areas have had no support yet',
      note: missed.every((area) => area.registered > 0) ? 'People are registered in all of them' : undefined,
      action: 'See where',
      to: `${BASE}/coverage`,
    })
  }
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
  if (model.referrals.overdue > 0) {
    items.push({
      tone: 'warn',
      count: model.referrals.overdue,
      of: model.referrals.total,
      label: model.referrals.overdue === 1 ? 'Referral between agencies is overdue' : 'Referrals between agencies are overdue',
      note: 'Each one is a person waiting for help',
      action: 'See more',
      to: `${BASE}/coordination`,
    })
  }
  if (model.complaints.late > 0) {
    items.push({
      tone: 'warn',
      count: model.complaints.late,
      of: model.complaints.total,
      label: model.complaints.late === 1 ? 'Complaint took longer than allowed' : 'Complaints took longer than allowed',
      note: model.complaints.days === null ? undefined : `The average answer took ${plural(model.complaints.days, 'day')}`,
      action: 'See more',
      to: `${BASE}/coordination`,
    })
  }
  return items.slice(0, MOST_ATTENTION)
}

/* -------------------------------------------------------------------- dates */

const DAY = 86_400_000

/** How far through its dates a programme is, 0 to 1. Null when a date is missing. */
export function timeUsed({ starts, ends }: Programme, now: number): number | null {
  if (!starts || !ends) return null
  const from = Date.parse(starts)
  const to = Date.parse(ends)
  return to > from ? Math.max(0, Math.min(1, (now - from) / (to - from))) : now >= to ? 1 : 0
}

export function daysLeft({ ends }: Programme, now: number): number | null {
  return ends ? Math.ceil((Date.parse(ends) - now) / DAY) : null
}

export function timeLeft(programme: Programme, now: number): string {
  const days = daysLeft(programme, now)
  if (days === null) return 'No end date'
  if (days < 0) return 'Finished'
  if (days === 0) return 'Ends today'
  return days > 60 ? `${Math.round(days / 30.4)} months left` : `${plural(days, 'day')} left`
}

/* ------------------------------------------------------------------- figures */

/** A person's cost, unless the group is so small that it would give the count away. */
export function costPerPerson({ spent, reached }: Programme, minimum: number | null): number | null {
  return reached > 0 && !isHeld(reached, minimum) ? spent / reached : null
}
