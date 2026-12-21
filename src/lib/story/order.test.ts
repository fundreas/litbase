import { describe, expect, it } from 'vitest'

import { selectStory } from '@/lib/story/order'
import type { StoryPage } from '@/lib/story/types'

type Group = 'a' | 'b'

function page(
  id: string,
  priority: number,
  extra: Partial<StoryPage<Group>> = {},
): StoryPage<Group> {
  return {
    id,
    shape: 'rank',
    rows: [],
    title: id,
    tone: 'night',
    scope: 'league',
    group: 'a',
    priority,
    ...extra,
  } as StoryPage<Group>
}

describe('selectStory: a page that follows another', () => {
  it('is played straight after its lead, outside length and group cap', () => {
    const { pages, dropped } = selectStory<Group>({
      opening: null,
      closing: null,
      candidates: [
        page('lead', 50),
        page('other', 90, { group: 'b' }),
        page('follower', 1, { follows: 'lead' }),
        page('third', 40, { group: 'b' }),
      ],
      seed: 1,
      length: 2,
      groupLimit: 1,
      reserved: [],
    })
    expect(pages.map((one) => one.id)).toEqual(['lead', 'follower', 'other'])
    expect(dropped.map((one) => one.id)).toEqual(['third'])
  })

  it('goes into the dropped list right behind a dropped lead', () => {
    const { pages, dropped } = selectStory<Group>({
      opening: null,
      closing: null,
      candidates: [
        page('lead', 10),
        page('follower', 99, { follows: 'lead' }),
        page('other', 90),
      ],
      seed: 1,
      length: 1,
      reserved: [],
    })
    expect(pages.map((one) => one.id)).toEqual(['other'])
    expect(dropped.map((one) => one.id)).toEqual(['lead', 'follower'])
  })

  it('competes on its own when its lead was never built', () => {
    const { pages } = selectStory<Group>({
      opening: null,
      closing: null,
      candidates: [page('follower', 99, { follows: 'lead' })],
      seed: 1,
      length: 1,
      reserved: [],
    })
    expect(pages.map((one) => one.id)).toEqual(['follower'])
  })
})

describe('selectStory: a pinned page', () => {
  it('is always played, at its catalogue place, and costs nobody a slot', () => {
    const { pages, dropped } = selectStory<Group>({
      opening: null,
      closing: null,
      candidates: [
        page('first', 90),
        page('pinned', 1, { pinned: true }),
        page('second', 80),
        page('third', 70, { group: 'b' }),
      ],
      seed: 1,
      length: 2,
      groupLimit: 1,
      reserved: [],
    })
    expect(pages.map((one) => one.id)).toEqual(['first', 'pinned', 'third'])
    expect(dropped.map((one) => one.id)).toEqual(['second'])
  })
})
