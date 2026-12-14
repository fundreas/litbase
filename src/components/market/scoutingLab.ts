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
