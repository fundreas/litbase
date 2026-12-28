import { describe, expect, it } from 'vitest'

import { isNavItemActive, NAV_ITEMS } from '@/components/layout/navigation'

const entry = (to: string) => {
  const item = NAV_ITEMS.find((candidate) => candidate.to === to)
  if (item === undefined) throw new Error(`no nav entry ${to}`)
  return item
}

const lit = (pathname: string) =>
  NAV_ITEMS.filter((item) => isNavItemActive(item, pathname, '7')).map(
    (item) => item.label,
  )

describe('Matchcenter', () => {
  it('is one entry, the same in every league', () => {
    expect(entry('matchcenter').label).toBe('Matchcenter')
  })

  it('stays lit on its views, its manager pages and the duels', () => {
    for (const path of [
      '/leagues/7/matchcenter',
      '/leagues/7/matchcenter/ranking',
      '/leagues/7/matchcenter/managers/42',
      '/leagues/7/matchcenter/managers/42/live',
      '/leagues/7/duels',
      '/leagues/7/duels/ranking',
      '/leagues/7/duels/1-2',
      '/leagues/7/duels/1-2/h2h',
    ]) {
      expect(lit(path)).toEqual(['Matchcenter'])
    }
  })

  it('leaves the full manager page to the Rangliste', () => {
    expect(lit('/leagues/7/managers/42')).toEqual(['Rangliste'])
  })
})
