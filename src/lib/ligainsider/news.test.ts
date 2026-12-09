// @vitest-environment jsdom

import { describe, expect, it } from 'vitest'

import PLAYER_PAGE from '../../../test-data/ligainsider/player-michael-olise_37170-20261207.html?raw'
import PLAYER_MOBILE_PAGE from '../../../test-data/ligainsider/player-mobile-waldemar-anton_5837-20261209.html?raw'
import TEAM_PAGE from '../../../test-data/ligainsider/team-fc-bayern-muenchen-1-news-20261207.html?raw'
import TEAM_MOBILE_PAGE from '../../../test-data/ligainsider/team-mobile-fc-bayern-muenchen-1-news-20261209.html?raw'

import {
  articleInstant,
  parsePlayerNews,
  parseTeamNews,
  type LigainsiderArticle,
} from '@/lib/ligainsider/news'

/**
 * Unit tests for the two ligainsider parsers, against the **saved pages** in
 * `test-data/ligainsider/` — Michael Olise's player page and FC Bayern's club
 * news, both fetched 2026-12-07, and the **mobile** template of each, fetched
 * 2026-12-09 after it turned out to exist.
 *
 * The mobile pages are the fixtures that matter most, because they are the
 * ones that were missing: ligainsider redirects a phone to `/mobile/…` and
 * serves it other markup, so every reader on a phone — which is what this app
 * is built for — got an empty list and a *keine News*.
 *
 * This is the one piece of the news feature that reads somebody else's markup,
 * so it is the one piece that breaks without anybody deploying anything. The
 * fixtures are what turn that into a failing test: re-save them from the proxy
 * (`curl <base>/<path>/`) when ligainsider redesigns, and whatever these
 * expectations then say is the new shape of the page.
 *
 * `jsdom` rather than the app's own environment because the parser builds its
 * document with `DOMParser`, which Node does not have — and because jsdom
 * parses HTML to the spec, which is what a browser will do with the same
 * bytes. The pages come in through Vite's `?raw`, so they are read the way
 * the app reads anything else — no `node:fs` in a file that is typechecked
 * against the browser's libraries.
 */

/** The first article of a page, with a readable failure when there is none. */
function first(articles: LigainsiderArticle[]): LigainsiderArticle {
  const article = articles[0]
  if (article === undefined) throw new Error('no articles parsed')
  return article
}

describe('parsePlayerNews', () => {
  const page = parsePlayerNews(PLAYER_PAGE)

  it('reads every row of the news list', () => {
    expect(page.articles).toHaveLength(9)
  })

  it('reads a row whole', () => {
    expect(first(page.articles)).toEqual({
      path: '/michael-olise_37170/olise-fit-und-bereit-fuer-naechsten-startelfeinsatz-421579/',
      title: 'Olise fit und bereit für nächsten Startelfeinsatz',
      time: '03.12.2026 - 10:48',
      tag: 'Sonstiges / Interview / Persönliches',
      playerName: undefined,
      image: undefined,
      commentCount: 41,
    })
  })

  it('strips the soft hyphens out of every title', () => {
    for (const article of page.articles) {
      expect(article.title).not.toMatch(/\u00AD/)
      expect(article.title).not.toBe('')
    }
  })

  it('trims the category the icon carries', () => {
    // `alt="Schwerer angeschlagen "` on the page — one trailing space.
    expect(page.articles.map((article) => article.tag)).toContain(
      'Schwerer angeschlagen',
    )
  })

  it('follows the pagination to the next page, without the fragment', () => {
    expect(page.nextPath).toBe('/michael-olise_37170/2/')
  })

  it('keeps an article that is filed under another player', () => {
    // The last row of this page is a Luis Díaz article mentioning Olise. The
    // path is the article's, not the page's, so the link lands on the piece.
    expect(page.articles.at(-1)?.path).toMatch(/^\/luis-diaz_22566\//)
  })
})

describe('parseTeamNews', () => {
  const page = parseTeamNews(TEAM_PAGE)

  it('reads every card and drops the empty ones', () => {
    // Sixteen `.feature_column`s on the page; one of them is the advertising
    // slot, which has no link in it.
    expect(page.articles).toHaveLength(15)
  })

  it('reads a card whole', () => {
    expect(first(page.articles)).toEqual({
      path: '/jonas-urbig_26101/champions-league-urbig-fehlt-im-abschlusstraining-421799/',
      title: 'Champions League: Urbig fehlt im Abschlusstraining',
      time: 'Vor 3 Std.',
      tag: 'Angeschlagen',
      playerName: 'Jonas Urbig',
      image:
        'https://cdn.ligainsider.de/images/player/team/minor/jonas-urbig-bayern-2627.jpg',
      commentCount: 4,
    })
  })

  it('names the player on every card', () => {
    for (const article of page.articles) {
      expect(article.playerName).toBeDefined()
      expect(article.time).toBeDefined()
    }
  })

  it('reads the relative time as the page writes it', () => {
    expect(page.articles.map((article) => article.time)).toEqual(
      expect.arrayContaining(['Vor 3 Std.', 'Gestern', 'Vor 2 Tagen']),
    )
  })

  it('follows the pagination to the next page', () => {
    expect(page.nextPath).toBe('/fc-bayern-muenchen/1/verein/news/2/')
  })
})

describe('markup that no longer matches', () => {
  it('reads nothing out of an empty string', () => {
    expect(parsePlayerNews('')).toEqual({ articles: [], nextPath: undefined })
    expect(parseTeamNews('')).toEqual({ articles: [], nextPath: undefined })
  })

  it('reads nothing out of a page with other classes on it', () => {
    const html =
      '<html><body><div class="news"><h3>Titel</h3></div></body></html>'
    expect(parsePlayerNews(html).articles).toEqual([])
    expect(parseTeamNews(html).articles).toEqual([])
  })

  it('reads nothing out of a page that is not HTML at all', () => {
    expect(parsePlayerNews('{"error":"gone"}').articles).toEqual([])
  })

  it('drops a row whose link has gone', () => {
    const html = `
      <div class="news_container">
        <div class="news_row">
          <div class="news_column_left"><h3>Kein Link mehr</h3></div>
          <div class="news_column_mid"><span>03.12.2026 - 10:48</span></div>
        </div>
      </div>`
    expect(parsePlayerNews(html).articles).toEqual([])
  })

  it('refuses a link that leaves ligainsider', () => {
    const html = `
      <div class="news_container">
        <div class="news_row">
          <div class="news_column_left">
            <h3><a href="https://example.com/boese/">Woanders</a></h3>
          </div>
        </div>
        <div class="news_row">
          <div class="news_column_left">
            <h3><a href="javascript:alert(1)">Skript</a></h3>
          </div>
        </div>
        <div class="news_row">
          <div class="news_column_left">
            <h3><a href="//example.com/auch-boese/">Protokollrelativ</a></h3>
          </div>
        </div>
      </div>`
    expect(parsePlayerNews(html).articles).toEqual([])
  })

  it('takes a link written out in full as the path it is', () => {
    const html = `
      <div class="news_container">
        <div class="news_row">
          <div class="news_column_left">
            <h3><a href="https://www.ligainsider.de/x_1/y-2/">Titel</a></h3>
          </div>
        </div>
      </div>`
    expect(parsePlayerNews(html).articles[0]?.path).toBe('/x_1/y-2/')
  })

  it('ends the list where the pagination is spent', () => {
    const html = `
      <div class="news_container"></div>
      <div class="news_pagination">
        <div class="news_pagination_right inactive">
          <a href="javascript:void(0);"> Weiter &gt;</a>
          <a href="javascript:void(0);">Ende &raquo;</a>
        </div>
      </div>`
    expect(parsePlayerNews(html).nextPath).toBeUndefined()
  })
})

/**
 * {@link articleInstant} is the one piece of the news feature that does
 * arithmetic nobody can check by looking at it: the player page writes German
 * wall-clock time with no zone, and the feed sorts news against transfers that
 * arrive as UTC. An hour's error would not look like an error — it would look
 * like an article that landed before the transfer it is about.
 *
 * Written as UTC instants rather than `new Date(...)`, because the test runner
 * is not necessarily in Berlin either.
 */
describe('articleInstant', () => {
  it('reads a winter stamp as CET', () => {
    // 03.12.2026 10:48 +01:00
    expect(articleInstant('03.12.2026 - 10:48')).toBe(
      Date.UTC(2026, 11, 3, 9, 48),
    )
  })

  it('reads a summer stamp as CEST', () => {
    // 15.07.2026 10:48 +02:00
    expect(articleInstant('15.07.2026 - 10:48')).toBe(
      Date.UTC(2026, 6, 15, 8, 48),
    )
  })

  it('switches to summer time on the last Sunday in March', () => {
    // The change is at 01:00 UTC, so 01:30 is still CET and 10:00 is CEST.
    expect(articleInstant('29.03.2026 - 01:30')).toBe(
      Date.UTC(2026, 2, 29, 0, 30),
    )
    expect(articleInstant('29.03.2026 - 10:00')).toBe(
      Date.UTC(2026, 2, 29, 8, 0),
    )
  })

  it('shifts the hour that does not exist forward rather than inventing one', () => {
    // 02:30 is skipped by the change; it comes out as 03:30 CEST.
    expect(articleInstant('29.03.2026 - 02:30')).toBe(
      Date.UTC(2026, 2, 29, 1, 30),
    )
  })

  it('switches back on the last Sunday in October', () => {
    // 00:30 is still CEST; 10:00 is CET again.
    expect(articleInstant('25.10.2026 - 00:30')).toBe(
      Date.UTC(2026, 9, 24, 22, 30),
    )
    expect(articleInstant('25.10.2026 - 10:00')).toBe(
      Date.UTC(2026, 9, 25, 9, 0),
    )
  })

  it('takes the second reading of the hour that happens twice', () => {
    // 02:30 runs through once as CEST (00:30 UTC) and again as CET (01:30
    // UTC). The later one is the one still on the clock when a page is
    // written, so that is the one taken.
    expect(articleInstant('25.10.2026 - 02:30')).toBe(
      Date.UTC(2026, 9, 25, 1, 30),
    )
  })

  it('refuses anything that is not that exact shape', () => {
    expect(articleInstant(undefined)).toBeUndefined()
    expect(articleInstant('')).toBeUndefined()
    // A club page's time, which is relative to a fetch and not to a clock.
    expect(articleInstant('Vor 3 Std.')).toBeUndefined()
    expect(articleInstant('03.12.2026')).toBeUndefined()
    expect(articleInstant('2026-12-03T10:48:00Z')).toBeUndefined()
    // Seconds have never been seen on either template; a stamp that carried
    // them would still be read, to the minute.
    expect(articleInstant('03.12.2026 - 10:48:21')).toBe(
      Date.UTC(2026, 11, 3, 9, 48),
    )
  })

  it('refuses a date the calendar does not have', () => {
    // `Date.UTC` would roll these into the following month, silently.
    expect(articleInstant('31.02.2026 - 10:00')).toBeUndefined()
    expect(articleInstant('03.13.2026 - 10:00')).toBeUndefined()
    expect(articleInstant('03.12.2026 - 25:00')).toBeUndefined()
    expect(articleInstant('03.12.2026 - 10:61')).toBeUndefined()
  })
})

/**
 * The **mobile** player page — `/mobile/waldemar-anton_5837/`, which is where
 * ligainsider sends a phone and what every reader of this app on one actually
 * gets. Different rows, a different title element, a different time and no
 * comment count at all.
 */
describe('parsePlayerNews — the mobile template', () => {
  const page = parsePlayerNews(PLAYER_MOBILE_PAGE)

  it('reads every row of the news list', () => {
    expect(page.articles).toHaveLength(9)
  })

  it('reads a row whole', () => {
    expect(first(page.articles)).toEqual({
      // `/mobile/` is taken off: it is a rendering variant, not an identity.
      path: '/waldemar-anton_5837/kova-hofft-auf-kurzfristige-anton-rueckkehr-421833/',
      title: 'Kovač hofft auf kurzfristige Anton-Rückkehr',
      time: 'Gestern | 08.12.2026 15:17',
      tag: 'Angeschlagen',
      playerName: undefined,
      image: undefined,
      // The mobile row prints none, where the desktop row does.
      commentCount: undefined,
    })
  })

  it('strips the soft hyphens out of every title', () => {
    for (const article of page.articles) {
      expect(article.title).not.toContain('­')
    }
  })

  it('carries no /mobile/ prefix into any path', () => {
    for (const article of page.articles) {
      expect(article.path.startsWith('/mobile/')).toBe(false)
      expect(article.path.startsWith('/')).toBe(true)
    }
  })

  it('reads the category off every row', () => {
    expect(new Set(page.articles.map((article) => article.tag))).toEqual(
      new Set(['Angeschlagen', 'Fit', 'Sonstiges / Interview / Persönliches']),
    )
  })

  it('follows the pagination, fragment and prefix removed', () => {
    expect(page.nextPath).toBe('/waldemar-anton_5837/2/')
  })

  it('reads an instant out of every row', () => {
    for (const article of page.articles) {
      expect(articleInstant(article.time)).toEqual(expect.any(Number))
    }
    expect(articleInstant(first(page.articles).time)).toBe(
      // 08.12.2026 15:17 Berlin, which is CET in December.
      Date.UTC(2026, 11, 8, 14, 17),
    )
  })
})

/**
 * The **mobile** club page. The cell is still `.feature_column`, and
 * everything inside it moved: the title into a `strong`, the player into the
 * `span` above it, the status icon into `.plus_icon`, the comment count into
 * `.feature_social_right` — and the portrait into `data-original`, because
 * the mobile template lazy-loads its pictures.
 */
describe('parseTeamNews — the mobile template', () => {
  const page = parseTeamNews(TEAM_MOBILE_PAGE)

  it('reads every card of the grid', () => {
    // Fifteen cells, fifteen articles — this snapshot carries none of the
    // empty advertising cells the desktop grid has. A cell without a link in
    // it is still dropped; see the next test.
    expect(page.articles).toHaveLength(15)
  })

  it('drops a cell with no article in it', () => {
    const html = `
      <div class="feature_column"></div>
      <div class="feature_column">
        <div class="feature_column_info"><strong>Kein Link</strong></div>
      </div>`
    expect(parseTeamNews(html).articles).toEqual([])
  })

  it('reads a row whole', () => {
    expect(first(page.articles)).toEqual({
      path: '/fc-bayern-muenchen/1/jurasek-ueberragt-bayern-blamiert-sich-gegen-prag-421869/',
      title: 'Jurásek überragt: Bayern blamiert sich gegen Prag',
      time: 'Gestern',
      tag: 'Sonstiges / Interview / Persönliches',
      // The club's own news, so the "player" is the club — the source's
      // arrangement on both templates.
      playerName: 'FC Bayern München',
      image:
        'https://cdn.ligainsider.de/images/teams/minor/fc-bayern-muenchen-wappen.jpg',
      commentCount: 245,
    })
  })

  it('reads the lazy-loaded portrait of every card that has one', () => {
    const withImage = page.articles.filter(
      (article) => article.image !== undefined,
    )
    expect(withImage.length).toBeGreaterThan(0)
    for (const article of withImage) {
      expect(article.image).toMatch(/^https:\/\//)
    }
  })

  it('carries no /mobile/ prefix into any path', () => {
    for (const article of page.articles) {
      expect(article.path.startsWith('/mobile/')).toBe(false)
    }
  })

  it('follows the pagination', () => {
    expect(page.nextPath).toBe('/fc-bayern-muenchen/1/verein/news/2/')
  })
})
