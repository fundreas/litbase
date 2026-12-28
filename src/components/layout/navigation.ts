import {
  Beer,
  CalendarDays,
  Newspaper,
  Radio,
  Shield,
  Store,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react'

/**
 * **Where a bug or a wish goes** — the project's issue tracker on GitHub.
 *
 * The app has no feedback form and no backend to receive one, and the repo is
 * public, so the tracker *is* the feedback channel. It is offered in two
 * places, which are the two places the reader already goes for something that
 * is about the app rather than about the league: the foot of the
 * [navigation](./NavContent.tsx), under the league's pages and above the way
 * out, and the [account menu](./UserMenu.tsx) behind the avatar.
 *
 * The URL is the **list**, not `/issues/new`: landing on the list means a
 * reader sees whether the thing is already filed before writing it up again,
 * and the button to open a new one is the first thing on that page.
 *
 * One constant rather than two spellings of the same link — an app with the
 * same entry in two menus should not be able to point them at different
 * places.
 */
export const ISSUE_TRACKER = {
  url: 'https://github.com/fundreas/litbase/issues',
  label: 'Ticket erstellen',
  /** Spells out what the label only implies, and that it leaves the app. */
  title: 'Fehler melden oder etwas wünschen — öffnet GitHub in einem neuen Tab',
} as const

/**
 * **Where a thank-you goes** — the author's Buy Me a Coffee page.
 *
 * The app is free and costs its author a proxy and their evenings; this is the
 * one place a reader can put something back. It sits directly under the
 * [issue tracker](#ISSUE_TRACKER) in both of that link's homes, because the two
 * are the same kind of thing: not a page of the league but something one does
 * *for the app*.
 *
 * Rendered as **their yellow button**, the one the site hands out — Andreas
 * wanted the original, recognisable at a glance, over a row that looked like
 * the app's own. It is a link around an image rather than the widget script:
 * the script would pull third-party JavaScript into an app that otherwise
 * loads none, and the image does the same job. The PNG is served from
 * `public/` rather than their CDN, so opening the drawer does not phone a
 * third party; it is the unmodified `default-yellow` button.
 *
 * Buy Me a Coffee has no per-project tag — one page is one pot. The
 * `utm_source` says which app the reader came from, which is all the link
 * can do; the supporter's own message is the other place it shows.
 */
export const DONATION = {
  /**
   * Whether the button is shown at all. It was off until the Buy Me a Coffee
   * page had a payout method and was verified: before that the page showed
   * no way to give, and a button that lands on a bare profile is a broken
   * promise. Flip to `false` and both entries go away again.
   */
  enabled: true,
  url: 'https://buymeacoffee.com/fundreas?utm_source=litbase',
  /**
   * The button image. Under `BASE_URL` because on Pages the app lives at
   * `/litbase/`, same as [`ligainsider.json`](../../api/hooks/useLigainsider.ts).
   */
  image: `${import.meta.env.BASE_URL}buymeacoffee.png`,
  /** The image's text, for readers who do not see it. */
  label: 'Buy me a coffee',
  /** Spells out what the button only implies, and that it leaves the app. */
  title:
    'Gefällt dir litbase? Spendier dem Autor einen Kaffee — öffnet Buy Me a Coffee in einem neuen Tab',
} as const

export interface NavItem {
  /** Path segment appended to `/leagues/:leagueId`. */
  to: string
  label: string
  icon: LucideIcon
  /**
   * Sibling segments that are part of the same page.
   *
   * "Mannschaft" points at `/squad` but the team page also lives at `/lineup`,
   * reached by its tabs. Without this the drawer would highlight nothing while
   * the lineup tab is open.
   */
  alsoMatches?: string[]
}

/**
 * Is this entry the active one for the current path?
 *
 * A page's **detail routes count as the page**: `/matchcenter/ranking` and a
 * manager's matchday under `/matchcenter/managers/…` all keep *Matchcenter*
 * lit, because a drawer that highlights
 * nothing once you tap into a row reads as "you have navigated away from the
 * app". Hence the prefix test alongside the exact one — it is general, so any
 * future detail route inherits it without a per-item flag.
 */
export function isNavItemActive(
  item: NavItem,
  pathname: string,
  leagueId: string,
): boolean {
  return [item.to, ...(item.alsoMatches ?? [])].some((segment) => {
    const base = `/leagues/${leagueId}/${segment}`
    return pathname === base || pathname.startsWith(`${base}/`)
  })
}

/**
 * The app's navigation. Add a page here and it appears in the drawer —
 * nothing else to wire up.
 *
 * "Mannschaft" is the only entry for the team page even though the pitch has
 * its own route: the bottom bar on that page is the natural way between the
 * two views, and a second drawer entry for a sibling view is noise. Since the
 * pitch moved to `/squad/lineup`, the prefix test below covers it anyway.
 *
 * There is no *global* bottom tab bar: it duplicated the drawer, ate a row of
 * screen height on exactly the small screens where the pitch needs it, and
 * forced a second, coarser notion of "which entry is active". The drawer is
 * the single navigation surface between pages. The squad and player pages do
 * dock a `BottomTabBar` of their own, but that switches between views of one
 * page rather than between pages, and never leaves it.
 *
 * **Only built pages are listed.** `players` (Alle Spieler) is still a
 * `PagePlaceholder` stub, and offering it in the drawer promises a screen that
 * is not there. Its route is untouched, so a direct URL still opens the stub —
 * add the entry back here when the page exists and it reappears. `table` was
 * the other one; it is now the table view of the *Saison* page below, and
 * `/table` redirects onto it.
 */
export const NAV_ITEMS: NavItem[] = [
  // The league's landing page. `dashboard` is the pre-rename URL and still
  // resolves — kept in the match list so the redirect flashes this entry on
  // its way through rather than lighting nothing.
  {
    to: 'events',
    label: 'Aktivitäten',
    icon: Newspaper,
    alsoMatches: ['dashboard'],
  },
  {
    to: 'squad',
    label: 'Mannschaft',
    icon: Users,
    // The pitch lives at `/squad/lineup`, which the prefix test in
    // `isNavItemActive` already covers — no entry needed for it.
    //
    // `players` covers the player detail page, which is reached by tapping a
    // squad row and has no drawer entry of its own. It also covers the
    // unlisted `/players` stub — harmless while that stub is not offered
    // anywhere, and the line to revisit if "Alle Spieler" ever becomes its
    // own entry. `lineup` is the pre-move URL, kept so the redirect flashes
    // the right entry on its way through.
    //
    // `compare` covers the [comparison](../../pages/PlayerComparePage.tsx),
    // which is always opened from a player — his header, or a bid dialog —
    // and has no entry of its own either. It lives beside `/players` rather
    // than under it, because it is about **two** of them and neither is the
    // subject the path would nest it under, so the prefix test alone would
    // light nothing while it is open.
    alsoMatches: ['players', 'lineup', 'compare'],
  },
  // `whatif` covers the [what-if page](../../pages/WhatIfPage.tsx), which is
  // reached from a bid dialog on this page and has no entry of its own. It
  // lives beside `/market` rather than under it — the scenario is about one
  // player, not about the market's list — so the prefix test alone would light
  // nothing while it is open.
  {
    to: 'market',
    label: 'Transfermarkt',
    icon: Store,
    alsoMatches: ['whatif'],
  },
  // `managers` covers the manager detail page, which is reached by tapping a
  // name — a standings row, a duel's scoreline, a player's owner — and has no
  // drawer entry of its own. The Rangliste is the list every one of those
  // managers came out of, so it is the entry that should stay lit; the prefix
  // test alone would not do it, because the page lives beside `/ranking`
  // rather than under it.
  {
    to: 'ranking',
    label: 'Rangliste',
    icon: Trophy,
    alsoMatches: ['managers'],
  },
  // The competition's fixtures. `isNavItemActive`'s prefix test already covers
  // the match detail page at `/matchday/:matchId`, so it needs no
  // `alsoMatches` — tapping into a match keeps *Spieltag* lit.
  { to: 'matchday', label: 'Spieltag', icon: CalendarDays },
  // The season as a whole: the league table, and the season's best players.
  // Still `/teams` — the club page lives under it, and moving the parent for
  // the sake of a word in this list would orphan `/teams/:teamId`. The prefix
  // test covers that child for free, so tapping a row keeps *Saison* lit, and
  // so does arriving at a club from a crest on some other page.
  { to: 'teams', label: 'Saison', icon: Shield },
  // One matchday of the league: the duels and the matchday's ranking in a duel
  // league, the ranking alone everywhere else — so the entry is in every
  // league, under the same name, and the menu does not change when you switch
  // between the two kinds. It used to be *Duelle*, at `/duels`, and existed in
  // duel leagues only.
  //
  // `duels` covers the [duel detail](../../pages/DuelDetailPage.tsx), which
  // stayed at `/duels/:duelId` when the list moved — every duel link and
  // bookmark kept working that way — and the two old list URLs, which redirect
  // here and light this entry on their way through.
  {
    to: 'matchcenter',
    label: 'Matchcenter',
    icon: Radio,
    alsoMatches: ['duels'],
  },
  // The matchday's report, as a story. Last in the list because it is the
  // thing you reach for *after* the weekend rather than during it — and
  // because the companion row in the activity feed is how most readers will
  // arrive, with the matchday already chosen.
  // `alsoMatches` carries the Vorglühen, which has no entry of its own: its
  // card is on this page, the two are the same weekend from opposite sides,
  // and a second entry would have made two features out of one gesture.
  {
    to: 'dritte-halbzeit',
    label: 'Dritte Halbzeit',
    icon: Beer,
    alsoMatches: ['vorgluehen'],
  },
]
