import { describe, expect, it } from 'vitest'
import { byLga, classLabel, classOf, lgaClasses } from './lgaScale'

const RAMP = ['c1', 'c2', 'c3', 'c4']
const text = String

describe('the LGA map scale', () => {
  it('matches an LGA however the API spells it, and fills in the rest with zero', () => {
    const values = byLga({ 'kiri-kasama': 12, unspecified: 40 })

    expect(values.size).toBe(27)
    expect([...values.values()].reduce((sum, value) => sum + value, 0)).toBe(12)
  })

  it('keeps areas with nothing in a class of their own', () => {
    const classes = lgaClasses([0, 10, 20, 30], RAMP)

    expect(classOf(0, classes).color).toBe('c1')
    expect(classOf(10, classes).color).not.toBe('c1')
    expect(classLabel(classes[0], true, text, true)).toBe('None')
  })

  it('labels classes of counts without overlapping', () => {
    const classes = lgaClasses([5, 10, 20, 30], RAMP)

    expect(classes.map((entry, index) => classLabel(entry, index === 0, text, true))).toEqual([
      'Under 10',
      '10–19',
      '20–29',
      '30 or more',
    ])
  })

  it('copes with no figures at all', () => {
    expect(lgaClasses([0, 0], RAMP)).toEqual([{ from: 0, next: null, color: 'c1' }])
  })
})
