import { expect, it } from 'vitest'
import { groupBy } from './groupBy'

it('groups in the order keys first appear, keeping each group’s order', () => {
  const groups = groupBy(['pear', 'apple', 'plum', 'avocado'], (word) => word[0])

  expect([...groups]).toEqual([
    ['p', ['pear', 'plum']],
    ['a', ['apple', 'avocado']],
  ])
})
