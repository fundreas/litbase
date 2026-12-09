import { describe, expect, it } from 'vitest'

import {
  newArticles,
  type NewsFetch,
  type SeenArticles,
} from '@/lib/ligainsider/newArticles'

/**
 * Unit tests for {@link newArticles} — the squad-news toast's whole judgement.
 *
 * Every case here is a failure that would be invisible in review and loud in
 * use: nine toasts on a cold start, nine more after the proxy blinked, or
 * silence where an article did arrive.
 */

interface Article {
  path: string
}

function article(path: string): Article {
  return { path }
}

function ok(source: string, ...paths: string[]): NewsFetch<Article> {
  return { source, isSuccess: true, articles: paths.map(article) }
}

function failed(source: string): NewsFetch<Article> {
  return { source, isSuccess: false, articles: [] }
}

/** The set as it stands after a run, in a form a test can state. */
function paths(seen: SeenArticles, source: string): string[] {
  return Array.from(seen.get(source) ?? []).sort()
}

const OLISE = '/michael-olise_37170/'
const KANE = '/harry-kane_12345/'

describe('newArticles', () => {
  it('takes the first successful result as the baseline and says nothing', () => {
    const run = newArticles(new Map(), [ok(OLISE, '/a/', '/b/')])

    expect(run.fresh).toEqual([])
    expect(paths(run.seen, OLISE)).toEqual(['/a/', '/b/'])
  })

  it('reports only what was not in the baseline', () => {
    const first = newArticles(new Map(), [ok(OLISE, '/a/', '/b/')])
    const second = newArticles(first.seen, [ok(OLISE, '/c/', '/a/', '/b/')])

    expect(second.fresh).toEqual([article('/c/')])
    expect(paths(second.seen, OLISE)).toEqual(['/a/', '/b/', '/c/'])
  })

  it('reports an article once, however often it comes back', () => {
    const first = newArticles(new Map(), [ok(OLISE, '/a/')])
    const second = newArticles(first.seen, [ok(OLISE, '/b/', '/a/')])
    const third = newArticles(second.seen, [ok(OLISE, '/b/', '/a/')])

    expect(second.fresh).toEqual([article('/b/')])
    expect(third.fresh).toEqual([])
  })

  it('does not report an article again that scrolled off and came back', () => {
    const first = newArticles(new Map(), [ok(OLISE, '/a/', '/b/')])
    // `/a/` pushed off the first page by two newer items…
    const second = newArticles(first.seen, [ok(OLISE, '/c/', '/d/', '/b/')])
    // …and back on it, because ligainsider pages a list still being written.
    const third = newArticles(second.seen, [ok(OLISE, '/c/', '/a/', '/b/')])

    expect(second.fresh).toEqual([article('/c/'), article('/d/')])
    expect(third.fresh).toEqual([])
  })

  it('gives a player who arrives mid-session his own silent baseline', () => {
    const first = newArticles(new Map(), [ok(OLISE, '/a/')])
    // Kane bought between the two polls: his whole first page is not news.
    const second = newArticles(first.seen, [
      ok(OLISE, '/a/'),
      ok(KANE, '/k1/', '/k2/'),
    ])

    expect(second.fresh).toEqual([])
    expect(paths(second.seen, KANE)).toEqual(['/k1/', '/k2/'])
  })

  it('treats a failed fetch as nothing at all', () => {
    const first = newArticles(new Map(), [ok(OLISE, '/a/')])
    const blinked = newArticles(first.seen, [failed(OLISE)])
    const recovered = newArticles(blinked.seen, [ok(OLISE, '/b/', '/a/')])

    expect(blinked.fresh).toEqual([])
    // The baseline survived the failure, so only `/b/` is new.
    expect(paths(blinked.seen, OLISE)).toEqual(['/a/'])
    expect(recovered.fresh).toEqual([article('/b/')])
  })

  it('does not take a failure as a baseline either', () => {
    const blinked = newArticles(new Map(), [failed(OLISE)])
    const landed = newArticles(blinked.seen, [ok(OLISE, '/a/', '/b/')])

    expect(blinked.seen.has(OLISE)).toBe(false)
    // The first *successful* result is the baseline, however late it is.
    expect(landed.fresh).toEqual([])
  })

  it('does not let a page that parsed to nothing reset the baseline', () => {
    const first = newArticles(new Map(), [ok(OLISE, '/a/')])
    const redesigned = newArticles(first.seen, [ok(OLISE)])
    const recovered = newArticles(redesigned.seen, [ok(OLISE, '/b/', '/a/')])

    expect(redesigned.fresh).toEqual([])
    expect(paths(redesigned.seen, OLISE)).toEqual(['/a/'])
    expect(recovered.fresh).toEqual([article('/b/')])
  })

  it('does not take an empty page as a baseline either', () => {
    const empty = newArticles(new Map(), [ok(OLISE)])
    const landed = newArticles(empty.seen, [ok(OLISE, '/a/', '/b/')])

    expect(empty.seen.has(OLISE)).toBe(false)
    expect(landed.fresh).toEqual([])
  })

  it('keeps one player apart from another', () => {
    const first = newArticles(new Map(), [ok(OLISE, '/a/'), ok(KANE, '/a/')])
    // The same path under both players — contrived, but the two sets must not
    // be one.
    const second = newArticles(first.seen, [ok(OLISE, '/b/', '/a/')])

    expect(second.fresh).toEqual([article('/b/')])
    expect(paths(second.seen, KANE)).toEqual(['/a/'])
  })

  it('leaves what it was handed alone', () => {
    const seen: SeenArticles = new Map([[OLISE, new Set(['/a/'])]])
    newArticles(seen, [ok(OLISE, '/b/', '/a/')])

    expect(paths(seen, OLISE)).toEqual(['/a/'])
  })

  it('answers an empty run with an empty set', () => {
    const run = newArticles(new Map(), [])

    expect(run.fresh).toEqual([])
    expect(run.seen.size).toBe(0)
  })
})
