import { describe, expect, it } from 'vitest'
import { countText, drawnCount } from './counts'

describe('small groups', () => {
  it('draws a withheld count as one, so the length of a bar never gives it away', () => {
    for (const count of [1, 2, 4]) {
      expect(drawnCount(count, 5)).toBe(1)
      expect(countText(count, 5)).toBe('Under 5')
    }
  })

  it('draws nobody, a large enough group and an unrestricted count as they are', () => {
    expect(drawnCount(0, 5)).toBe(0)
    expect(drawnCount(5, 5)).toBe(5)
    expect(drawnCount(3, null)).toBe(3)
  })
})
