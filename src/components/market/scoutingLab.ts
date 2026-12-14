import type {
  MarketListing,
  PointcastPrediction,
  PositionKey,
  ScheduledMatchday,
  TeamFixture,
} from '@/api/models'

/**
 * The Scouting-Lab's arithmetic, with no React in it — the join, the order and
 * the one cut, so each can be stated once and tested without a tree. The view
 * is [`ScoutingLabTab`](./ScoutingLabTab.tsx).
 */

/**
 * German collation, as on the scout list — *Özcan* files under O — built once:
 * `localeCompare` with a locale builds a collator per call, and this sort runs
 * over a few hundred rows on every tick of the page's clock.
 */
const NAMES = new Intl.Collator('de')

/* --- The row -------------------------------------------------------------- */

/**
 * **One player no manager owns, his prediction, and his listing if Kickbase
 * has one.**
 *
 * The prediction is the row: a player the pointcast says nothing about has no
 * place in a list ordered by what the pointcast says. The listing is a join,
 * and the only thing that makes a row something you can act on today.
 *
 * `name`, `position`, `teamId` and `marketValue` are resolved here once, so
 * the row and the sort read the same figure: the listing's where there is
 * one — it is Kickbase's own, and fresher than a file written last night —
 * and the prediction's otherwise.
 */
export interface LabRowModel {
  prediction: PointcastPrediction
  /**
   * **The figure the row shows and the list is sorted by**: the reader's own
   * guess for this matchday where he typed one, the pointcast's `expected`
   * everywhere else — the rule every other expected-points screen follows
   * ([`expectedPointsView`](../../lib/expectedPoints.ts)). A guess is the
   * reader correcting the model, and a list ordered by the figure he has
   * just overruled would be ordering by a number he no longer believes.
   */
  expected: number
  /** `true` when {@link expected} is the reader's guess, not the model's. */
  isGuess: boolean
  /** His Kickbase listing, when there is one. Never a manager's. */
  listing?: MarketListing
  name: string
  position: PositionKey | undefined
  teamId: string | undefined
  marketValue: number | undefined
  /**
   * **One of the viewer's own players**, let in by the *Mein Kader* toggle as
   * a yardstick: the rows around him are the free players who would score
   * more, or less, than somebody already in the squad.
   */
  isOwn?: true
}

/**
 * **The free players, best predicted first** — and, with `includeOwn`, the
 * viewer's own squad among them.
 *
 * - `predictions` — the pointcast's whole matchday.
 * - `owned` — every player some manager in the league holds, with whether
 *   that manager is the viewer. The caller must only pass it once it is
 *   *complete*: absence from a half-loaded map is not "free", and this
 *   function cannot tell the difference.
 * - `listings` — Kickbase's own live listings. A manager's listing is never
 *   joined; its player is owned, and excluded by `owned` anyway.
 *
 * Ordered by expected points — a guess where there is one — then by market value, then by name, then by id:
 * equal predictions are common at the bottom of the file, where a few hundred
 * fringe players share a handful of figures, and an order that is not total
 * reshuffles those rows between renders for no reason the reader can see.
 */
export function labRows(
  predictions: Iterable<PointcastPrediction>,
  owned: { get: (playerId: string) => { isViewer: boolean } | undefined },
  listings: readonly MarketListing[],
  {
    includeOwn = false,
    guesses = {},
  }: {
    includeOwn?: boolean
    /** The reader's own figures for the prediction's matchday, by player. */
    guesses?: Readonly<Record<string, number>>
  } = {},
): LabRowModel[] {
  const byPlayer = new Map(
    listings
      .filter((listing) => listing.seller === undefined)
      .map((listing) => [listing.id, listing]),
  )

  const rows: LabRowModel[] = []
  for (const prediction of predictions) {
    const owner = owned.get(prediction.playerId)
    const isOwn = owner?.isViewer === true
    if (owner !== undefined && !(isOwn && includeOwn)) continue
    const listing = byPlayer.get(prediction.playerId)
    const guess = guesses[prediction.playerId]
    rows.push({
      prediction,
      expected: guess ?? prediction.expected,
      isGuess: guess !== undefined,
      ...(listing === undefined ? {} : { listing }),
      name: listing?.lastName ?? prediction.name ?? prediction.playerId,
      position: listing?.position ?? prediction.position,
      teamId: listing?.teamId ?? prediction.teamId,
      marketValue: listing?.marketValue ?? prediction.marketValue,
      ...(isOwn ? { isOwn: true as const } : {}),
    })
  }

  return rows.sort(
    (a, b) =>
      b.expected - a.expected ||
      (b.marketValue ?? 0) - (a.marketValue ?? 0) ||
      NAMES.compare(a.name, b.name) ||
      a.prediction.playerId.localeCompare(b.prediction.playerId),
  )
}

/* --- The cut -------------------------------------------------------------- */

/**
 * `?on=market` → only the rows Kickbase has listed right now. The same
 * parameter and value the scout list's *Auf dem Markt* uses, because it is the
 * same question asked of a different list.
 */
export const LISTED_PARAM = 'on'
export const LISTED_VALUE = 'market'

/**
 * `?own=mine` → the viewer's own players are let into the list. The scout
 * list's ownership parameter, with a value of its own: it is the same
 * question — whose is he — answered with "mine".
 */
export const OWN_PARAM = 'own'
export const OWN_VALUE = 'mine'

/**
 * The rows under the filter. Off returns them all.
 *
 * **The viewer's own players survive it.** They are in the list only because
 * he asked to compare against them, and *Auf dem Markt* together with *Mein
 * Kader* is exactly that comparison: what is for sale today, against what he
 * already has. Cutting them away would make the two toggles cancel out.
 */
export function filterLab(
  rows: readonly LabRowModel[],
  onlyListed: boolean,
): LabRowModel[] {
  return onlyListed
    ? rows.filter((row) => row.listing !== undefined || row.isOwn === true)
    : [...rows]
}

/* --- The batches ---------------------------------------------------------- */

/**
 * **How many rows are drawn at once.**
 *
 * The list is every free player with a prediction — three hundred and more —
 * and a row carries a portrait, which costs a club request the first time a
 * club appears. Twenty-five is a little over three phone screens: enough that
 * the first scroll does not hit the end, few enough that opening the view
 * asks for a handful of clubs rather than all eighteen.
 */
export const LAB_BATCH = 25

/**
 * The clubs of the given rows, once each and in first-seen order — what the
 * club-squad fan-out is asked for. Only the rows on screen go in, so scrolling
 * is what pulls the next clubs in.
 *
 * Every row's club, listed or not: the squad is where the pointcast's rows get
 * a **portrait** (the file pictures nobody) and where every row gets
 * Kickbase's **lineup-probability tier**, which the market payload only
 * sometimes carries.
 */
export function rowTeamIds(rows: readonly LabRowModel[]): string[] {
  const ids = new Set<string>()
  for (const row of rows) {
    if (row.teamId !== undefined && row.teamId !== '') ids.add(row.teamId)
  }
  return [...ids]
}

/**
 * **His club's fixture on the matchday the prediction is for** — the
 * opponent and home-or-away the row draws beside the figure. Out of the
 * season schedule, which carries the opponent's symbol and crest; `undefined`
 * while it loads, and for a club without a match that matchday, which the
 * badge draws as a dash.
 */
export function labFixture(
  matchdays: readonly ScheduledMatchday[] | undefined,
  day: number,
  teamId: string | undefined,
): TeamFixture | undefined {
  if (teamId === undefined) return undefined
  return matchdays
    ?.find((matchday) => matchday.day === day)
    ?.fixtureByTeamId.get(teamId)
}

/* --- The look back -------------------------------------------------------- */

/**
 * **How far back the Lab reads the market's history**: six weeks.
 *
 * A look back, not a forecast. Kickbase publishes no rule for when a player is
 * listed again, and this window is what is fetched and what the "not listed"
 * line can vouch for — nothing about the weeks before it, and nothing about
 * the ones ahead.
 */
export const MARKET_HISTORY_DAYS = 42

/**
 * One entry of the league feed that says something about a player's way
 * through the market: listed (type `3`), bought by a manager (type `15`,
 * `t: 1`) or sold back to Kickbase (type `15`, `t: 2`).
 */
export interface MarketHistoryEntry {
  playerId: string
  /** Epoch ms. */
  at: number
  kind: 'listed' | 'bought' | 'returned'
}

/** The feed as the Lab holds it. */
export interface MarketHistory {
  /** Newest first, as the feed answers. */
  entries: MarketHistoryEntry[]
  /**
   * **From when on the entries are complete**, epoch ms — six weeks back when
   * the feed reached that far, the oldest entry when it ended sooner (a young
   * league), `undefined` when it held nothing at all. Absence from the
   * entries only means "not listed" from here on.
   */
  coveredFrom: number | undefined
}

/**
 * **What the row says about a player's last time on the market** — or
 * `undefined` for nothing at all.
 *
 *  - `since` — his newest entry, whichever kind: a listing (he is free today,
 *    so it ran out unsold) or a manager selling him back. Either way he has
 *    been Kickbase's, and unlisted, since `at` — one fact, so one verdict:
 *    two wordings for it read to the reader as the same thing said twice.
 *  - `none` — no entry inside the window; `days` is how far the window reaches.
 */
export type LastOnMarket =
  { kind: 'since'; at: number } | { kind: 'none'; days: number }

/**
 * Each player's entries, **newest first** — the feed's own order, grouped.
 * Built once per history, read once per row. A whole list rather than the
 * newest alone, because a listed player's newest entry is the listing still
 * running, and the line has to look past it.
 */
export function entriesByPlayer(
  entries: readonly MarketHistoryEntry[],
): Map<string, MarketHistoryEntry[]> {
  const byPlayer = new Map<string, MarketHistoryEntry[]>()
  for (const entry of entries) {
    const list = byPlayer.get(entry.playerId)
    if (list === undefined) byPlayer.set(entry.playerId, [entry])
    else list.push(entry)
  }
  return byPlayer
}

const DAY_MS = 24 * 60 * 60_000

/**
 * The verdict for one player.
 *
 * **A listed player is counted from before his listing.** His running listing
 * says nothing about how long he has been with Kickbase — the question is
 * whether he is freshly back or has gone unsold before — so every entry from
 * `listedAt` on is ignored and the next older one decides. By time, not by
 * position: the feed is cached for an hour, so a listing that went up minutes
 * ago may not be in it yet, and "skip the newest" would then skip the wrong
 * one. The market's `dt` and the feed's equal each other to the second
 * (probed 2026-12-14), so the cut is exact.
 *
 * Says **nothing** — rather than something wrong — in three cases:
 *
 *  - **His deciding entry is a purchase.** He is in the Lab, so nobody owns
 *    him; a feed that says a manager bought him and never let go contradicts
 *    the squads, and the squads are the authority. Saying nothing is the
 *    honest reading of two sources that disagree.
 *  - **He is listed and the listing carries no start**, so there is nothing
 *    to cut at.
 *  - **The window is under a day**, or unknown: "über 0 Tagen" is no
 *    information.
 */
export function lastOnMarket(
  byPlayer: ReadonlyMap<string, readonly MarketHistoryEntry[]>,
  coveredFrom: number | undefined,
  playerId: string,
  {
    now,
    isListedNow,
    listedAt,
  }: {
    now: number
    isListedNow: boolean
    /** When his running listing went up, epoch ms. */
    listedAt?: number
  },
): LastOnMarket | undefined {
  if (isListedNow && listedAt === undefined) return undefined
  const entry = (byPlayer.get(playerId) ?? []).find(
    (one) => listedAt === undefined || one.at < listedAt,
  )
  if (entry === undefined) {
    if (coveredFrom === undefined) return undefined
    const days = Math.min(
      MARKET_HISTORY_DAYS,
      Math.floor((now - coveredFrom) / DAY_MS),
    )
    return days < 1 ? undefined : { kind: 'none', days }
  }
  if (entry.kind === 'bought') return undefined
  return { kind: 'since', at: entry.at }
}

/**
 * Whole calendar days between two instants, in local time — "gestern" is the
 * day before today on the reader's wall, not 24 hours ago. Rounded, so the
 * 23- and 25-hour days of a clock change still count as one.
 */
export function calendarDaysBetween(from: number, to: number): number {
  const start = new Date(from)
  start.setHours(0, 0, 0, 0)
  const end = new Date(to)
  end.setHours(0, 0, 0, 0)
  return Math.round((end.getTime() - start.getTime()) / DAY_MS)
}

/** "1 Tag", "12 Tagen" — the dative the line's "seit" asks for. */
function days(count: number): string {
  return count === 1 ? '1 Tag' : `${String(count)} Tagen`
}

/**
 * The line itself, in German: **„Bei Kickbase seit: …"**.
 *
 * Counted from the newest entry — the day a listing went up, or the day a
 * manager sold him back. Today is *heute*: "seit 0 Tagen" is arithmetic, not
 * German. No entry is the window itself, *über 6 Wochen*, or the shorter span
 * a young league's feed actually covers — the most it can vouch for.
 */
export function lastOnMarketLabel(verdict: LastOnMarket, now: number): string {
  if (verdict.kind === 'none') {
    return verdict.days >= MARKET_HISTORY_DAYS
      ? 'Bei Kickbase seit: über 6 Wochen'
      : `Bei Kickbase seit: über ${days(verdict.days)}`
  }
  const count = calendarDaysBetween(verdict.at, now)
  return count <= 0
    ? 'Bei Kickbase seit: heute'
    : `Bei Kickbase seit: ${days(count)}`
}
