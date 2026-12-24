import { describe, expect, it } from 'vitest'
import { EMPTY_FILTER } from '@/features/dashboard/types'
import { peopleShare, peopleText } from './format'
import { describeFilter, isFiltered, readFilter, writeFilter } from './filter'
import { buildModel, costPerPerson, quietMonths, timeLeft, timeUsed, topPerforming } from './model'
import type { Programme } from './model'
import { makeCoverage, makeExecutivePayload } from './testData'

const payload = (change?: (data: ReturnType<typeof makeExecutivePayload>) => void) => {
  const data = makeExecutivePayload()
  change?.(data)
  return data
}
const build = (change?: Parameters<typeof payload>[0], served?: Record<string, number>) =>
  buildModel(payload(change), makeCoverage(served).rows)

describe('buildModel', () => {
  it('counts people once, never deliveries', () => {
    expect(build().supported).toBe(8420)
  })

  it('reads the funding by who pays, and leaves it out of a snapshot that predates it', () => {
    expect(build().funding).toMatchObject({ total: 180_000_000, government: 100_000_000, partners: 66_000_000, philanthropists: 10_000_000 })
    expect(build((data) => delete data.metrics.funding).funding).toBeNull()
  })

  it('ranks agencies by share of target, best first, without the ones that set none', () => {
    const model = build()
    expect(topPerforming(model.agencies).map((agency) => agency.name)).toEqual([
      'Ministry of Humanitarian Affairs',
      'Ministry of Youth',
      'Ministry of Education',
    ])
    expect(topPerforming(model.agencies, 1)).toHaveLength(1)
  })

  it('withholds a small SOCU group like any other', () => {
    const { socu } = build((data) => {
      data.min_cell_size = 5
      data.metrics.socu = { registered: 3, households: 1, supported: 2, value: 10, lgas: 1 }
    })
    // Drawn as the smallest count there is, so nothing drawn gives the real one away.
    expect(socu).toMatchObject({ registered: 1, households: 1, supported: 1 })
    expect(peopleText(socu.registered, 5)).toBe('Under 5')
  })

  it('matches the API’s spelling of places to the 27 on the map', () => {
    const { areas } = build(undefined, { 'Kiri Kasama': 40 })
    expect(areas).toHaveLength(27)
    expect(areas.filter((area) => area.supported > 0).map((area) => area.name)).toEqual(['Kiri Kasama'])
  })

  it('orders programmes by progress, sets the unstarted apart and numbers a repeated name', () => {
    const model = build((data) => {
      data.metrics.programme_performance![1].name = 'cash_transfer'
    })
    expect(model.programmes.map((programme) => programme.name)).toEqual([
      'Cash Transfer',
      'Skills Training',
      'Cash Transfer (2)',
    ])
    expect(model.notStarted).toEqual(['Conditional Grants'])
  })

  it('starts the running value from what was delivered before the first month shown', () => {
    const model = build((data) => {
      data.metrics.benefits.budget.utilized_value = 200_000_000
    })
    expect(model.valueSoFar).toHaveLength(12)
    expect(model.valueSoFar.at(-1)!.value).toBe(200_000_000)
    expect(model.valueSoFar[0].value).toBeGreaterThan(model.valueByMonth[0].value)
  })

  it('replaces a small group’s count before anything can draw it', () => {
    const small = (count: number) =>
      build(
        (data) => {
          data.min_cell_size = 5
          data.metrics.programme_performance![0].reached = count
        },
        { Dutse: count },
      )
    const [two, four] = [small(2), small(4)]
    expect(two.areas).toEqual(four.areas.map((area) => ({ ...area, value: two.areas.find((a) => a.name === area.name)!.value })))
    const programme = (model: typeof two) => model.programmes.find((item) => item.id === 'p-a')!
    expect(programme(two).reached).toBe(programme(four).reached)
    expect(costPerPerson(programme(four), 5)).toBeNull()
  })

  it('lists at most four things that need attention, the worst first', () => {
    const { attention } = build()
    expect(attention).toHaveLength(4)
    expect(attention[0]).toMatchObject({ tone: 'bad', count: 24, of: 27, to: '/executive/coverage' })
    expect(attention[1]).toMatchObject({ count: 1, of: 3, to: '/executive/programmes?show=far' })
  })

  it('does not call the months outside a chosen period a break in support', () => {
    const stop = (data: ReturnType<typeof makeExecutivePayload>) =>
      data.metrics.trends!.disbursement.forEach((month, index) => index > 5 && (month.value = 0))
    const quiet = (model: ReturnType<typeof build>) => model.attention.some((item) => /months without/.test(item.label))
    expect(quiet(build(stop))).toBe(true)
    expect(
      quiet(
        build((data) => {
          stop(data)
          data.filters = { ...EMPTY_FILTER, year: 2026, quarter: 1 }
        }),
      ),
    ).toBe(false)
  })
})

describe('withheld figures', () => {
  it('says only that a group is small, and gives the ceiling of its share', () => {
    expect(peopleText(1, 5)).toBe('Under 5')
    expect(peopleText(0, 5)).toBe('0')
    expect(peopleShare(1, 20, 5)).toBe('Under 25%')
    expect(peopleShare(1, 10_000, 5)).toBe('<1%')
    expect(peopleShare(10, 20, 5)).toBe('50%')
  })
})

describe('dates', () => {
  const programme = { starts: '2026-01-01', ends: '2026-12-31' } as Programme
  it('says how long is left in words', () => {
    expect(timeLeft(programme, Date.parse('2026-12-21'))).toBe('10 days left')
    expect(timeLeft(programme, Date.parse('2026-07-01'))).toBe('6 months left')
    expect(timeLeft(programme, Date.parse('2027-01-05'))).toBe('Finished')
    expect(timeLeft({ ...programme, ends: null }, 0)).toBe('No end date')
  })
  it('keeps time used between nothing and all of it', () => {
    expect(timeUsed(programme, Date.parse('2025-06-01'))).toBe(0)
    expect(timeUsed(programme, Date.parse('2027-06-01'))).toBe(1)
  })
  it('leaves the month under way out of the quiet months', () => {
    const months = [5, 0, 0, 0].map((value, index) => ({ month: `2026-0${index + 1}`, value }))
    expect(quietMonths(months)).toEqual({ count: 2, last: '2026-01' })
    expect(quietMonths(months.slice(0, 1)).count).toBe(0)
  })
})

describe('the filter in the address', () => {
  it('round-trips, ignores nonsense and leaves the page’s own parameters alone', () => {
    const filter = readFilter(new URLSearchParams('year=2026&quarter=two&lga=dutse'))
    expect(filter).toEqual({ ...EMPTY_FILTER, year: 2026, lga: 'dutse' })
    const params = writeFilter(new URLSearchParams('show=far&month=3'), filter)
    expect(params.toString()).toBe('show=far&year=2026&lga=dutse')
    expect(isFiltered(EMPTY_FILTER)).toBe(false)
  })
  it('reads as a sentence', () => {
    const filter = { ...EMPTY_FILTER, year: 2026, quarter: 2, mda_id: 'mda-2' }
    expect(describeFilter(filter, makeExecutivePayload().filter_options!)).toBe(
      'April to June, 2026, Ministry of Education',
    )
  })
})
