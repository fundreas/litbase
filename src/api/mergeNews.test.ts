import { describe, expect, it } from 'vitest'

import {
  mergeNews,
  toFeedNews,
  type FeedRow,
  type LeagueActivity,
  type SquadNewsItem,
} from '@/api/models'

/**
 * Unit tests for {@link toFeedNews} and {@link mergeNews} — the two pure
 * pieces of squad news in the feed.
 *
 * What they can get wrong is **order**, which is the one property of a feed
 * nobody checks and everybody relies on: an article shown below the transfer
 * it is about reads as the app being behind, and one that sits at the bottom
 * and then jumps six rows up when the next page lands reads as a bug in the
 * scroll.
 */

const DAY = '2026-11-20'

function at(time: string, day = DAY): string {
  return `${day}T${time}:00.000Z`
}

let nextId = 0

/** A feed entry — the kind does not matter here, only the timestamp. */
function entry(time: string): LeagueActivity {
  nextId += 1
  return {
    id: `a${String(nextId)}`,
    at: time,
    commentCount: 0,
    kind: 'founded',
    leagueName: 'JSG Königslutter',
  }
}

function item(
  path: string,
  time: string | undefined,
  overrides: Partial<SquadNewsItem> = {},
): SquadNewsItem {
  return {
    playerId: 'p1',
    playerName: 'Michael Olise',
    path,
    title: `Artikel ${path}`,
    atMs: time === undefined ? undefined : Date.parse(time),
    ...overrides,
  }
}

/** The rows' times, which is what every assertion here is about. */
function times(rows: FeedRow[]): string[] {
  return rows.map((row) => row.at)
}

describe('toFeedNews', () => {
  it('orders the articles newest first', () => {
    const rows = toFeedNews([
      item('/b/', at('09:00')),
      item('/c/', at('15:00')),
      item('/a/', at('12:00')),
    ])

    expect(rows.map((row) => row.path)).toEqual(['/c/', '/a/', '/b/'])
  })

  it('leaves out an article whose stamp did not parse', () => {
    const rows = toFeedNews([item('/a/', at('09:00')), item('/b/', undefined)])

    expect(rows.map((row) => row.path)).toEqual(['/a/'])
  })

  it('shows one article once, however many squad players it is on', () => {
    // A player's page carries other players' articles where he is mentioned
    // in them, so one transfer story can be on two squad pages.
    const rows = toFeedNews([
      item('/a/', at('09:00'), { playerId: 'p1' }),
      item('/a/', at('09:00'), { playerId: 'p2', playerName: 'Harry Kane' }),
    ])

    expect(rows).toHaveLength(1)
    expect(rows[0]?.playerId).toBe('p1')
  })

  it('keys a row by its path and carries the article whole', () => {
    const rows = toFeedNews([
      item('/michael-olise_37170/olise-fit-421579/', at('10:48'), {
        tag: 'Fit',
        playerImage: 'https://example.invalid/olise.png',
      }),
    ])

    expect(rows[0]).toEqual({
      kind: 'news',
      id: 'news:/michael-olise_37170/olise-fit-421579/',
      at: new Date(Date.parse(at('10:48'))).toISOString(),
      commentCount: 0,
      playerId: 'p1',
      playerName: 'Michael Olise',
      playerImage: 'https://example.invalid/olise.png',
      title: 'Artikel /michael-olise_37170/olise-fit-421579/',
      tag: 'Fit',
      path: '/michael-olise_37170/olise-fit-421579/',
    })
  })
})

describe('mergeNews', () => {
  const feed = [entry(at('15:00')), entry(at('12:00')), entry(at('09:00'))]

  it('puts each article between the entries it belongs between', () => {
    const news = toFeedNews([item('/a/', at('13:00'))])

    expect(times(mergeNews(feed, news, true))).toEqual([
      at('15:00'),
      at('13:00'),
      at('12:00'),
      at('09:00'),
    ])
  })

  it('puts an article newer than everything at the head', () => {
    const news = toFeedNews([item('/a/', at('18:00'))])

    expect(times(mergeNews(feed, news, true))[0]).toBe(at('18:00'))
  })

  it('hides news older than the oldest entry while the feed has more pages', () => {
    const news = toFeedNews([
      item('/a/', at('08:00')),
      item('/b/', at('13:00')),
    ])

    // `/a/` would sit at the foot of the list and then jump up as soon as the
    // next page arrived with the entries that belong above it.
    expect(times(mergeNews(feed, news, false))).toEqual([
      at('15:00'),
      at('13:00'),
      at('12:00'),
      at('09:00'),
    ])
  })

  it('shows the rest of the news once the feed is exhausted', () => {
    const news = toFeedNews([
      item('/a/', at('08:00')),
      item('/b/', at('13:00')),
    ])

    expect(times(mergeNews(feed, news, true))).toEqual([
      at('15:00'),
      at('13:00'),
      at('12:00'),
      at('09:00'),
      at('08:00'),
    ])
  })

  it('leaves the feed exactly as it arrived', () => {
    // Kickbase's own order, which is not re-sorted here even where it is odd.
    const outOfOrder = [entry(at('09:00')), entry(at('15:00'))]
    const news = toFeedNews([item('/a/', at('18:00'))])

    expect(times(mergeNews(outOfOrder, news, true))).toEqual([
      at('18:00'),
      at('09:00'),
      at('15:00'),
    ])
  })

  it('hands back the feed untouched when there is no news', () => {
    expect(mergeNews(feed, [], true)).toEqual(feed)
    expect(mergeNews(feed, [], false)).toEqual(feed)
  })

  it('shows nothing but news when the feed is empty and still paging', () => {
    const news = toFeedNews([item('/a/', at('13:00'))])

    expect(mergeNews([], news, false)).toEqual([])
    expect(times(mergeNews([], news, true))).toEqual([at('13:00')])
  })

  it('sorts news ahead of an entry whose timestamp is not one', () => {
    const broken = [entry('nicht datierbar')]
    const news = toFeedNews([item('/a/', at('13:00'))])

    expect(times(mergeNews(broken, news, true))).toEqual([
      at('13:00'),
      'nicht datierbar',
    ])
  })
})
