import { expect, it } from 'vitest'
import { browse } from './collection'

it('filters and sorts the catalog', () => {
  expect([browse('All', 'Name').length, browse('Standard', 'Name').length, browse('Special', 'Name').length]).toEqual([16, 6, 10])
  expect(browse('Mythical', 'Name')).toEqual([])
  expect(browse('Legendary', 'Name').map((p) => p.id)).toEqual(['dragon', 'iceHorse', 'shadowHorse'])
  expect(browse('All', 'Name')[0].name).toBe('Bishop')
  expect(browse('All', 'Rarity').at(-1)?.id).toBe('shadowHorse')
  expect(browse('All', 'Class')[0].id).toBe('king')
})
