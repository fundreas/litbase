import {
  POSITION_LABEL,
  type MarketListing,
  type PositionKey,
  type ScoutedPlayer,
} from '@/api/models'

/**
 * The scout list's arithmetic, with no React in it — the ordering, the cut and
 * the join against the market, so each can be stated once and tested without a
 * tree. The view is [`ScoutedListTab`](./ScoutedListTab.tsx).
 */

/* --- The row -------------------------------------------------------------- */

/**
 * **One marked player, and his listing if he has one.**
 *
 * The scout payload says *that* a player is on the market (`iotm`) and never
 * what he costs or when it ends — so the price and the expiry are joined from
 * the market response, which the page has already fetched for its other three
 * views. That join is the whole reason the scout list can answer "what is he
 * going for and how long have I got" without a request of its own.
 */
export interface ScoutedRowModel {
  player: ScoutedPlayer
  /**
   * His listing, when the market response holds one for him.
   *
   * **Absent is not the same as {@link ScoutedPlayer.isOnMarket} being false.**
   * The two sources are fetched separately and the market's poll is the faster
   * of them, so a listing can appear or settle in between: a row flagged as
   * listed with nothing joined to it is a listing that is *there* and whose
   * terms this page has not caught up with, and it says "auf dem Markt" with
   * no figures rather than pretending to be off it.
   */
  listing?: MarketListing
}

/**
 * The rows, **in the order the API answered** — newest mark first, which is
 * the only date this list has.
 */
export function scoutedRows(
  players: readonly ScoutedPlayer[],
  listings: readonly MarketListing[] | undefined,
): ScoutedRowModel[] {
  const byPlayer = new Map((listings ?? []).map((one) => [one.id, one]))
  return players.map((player) => ({
    player,
    listing: byPlayer.get(player.id),
  }))
}

/* --- The ordering --------------------------------------------------------- */

/**
 * **How the list is ordered.**
 *
 *  - `added` — the API's own order, most recently marked first. There is no
 *    timestamp on the wire; the order *is* the timestamp, and it was verified
 *    to be newest-first before this sort was given that name. See
 *    [`useScoutedPlayers`](../../api/hooks/useScoutedPlayers.ts).
 *  - `name` — A to Z by last name, the one ordering you can navigate by
 *    rather than read: it is how you find a player you already have in mind
 *    on a list long enough that scanning it has stopped working.
 *  - `position` — keeper, defence, midfield, attack, the order a lineup is
 *    read in and the one every other list in the app uses.
 *  - `value` — most valuable first.
 */
export type ScoutSort = 'added' | 'name' | 'position' | 'value'

/** The orderings offered, in order. The first is the default. */
export const SCOUT_SORTS: { key: ScoutSort; label: string }[] = [
  { key: 'added', label: 'Zuletzt hinzugefügt' },
  { key: 'name', label: 'Name (A–Z)' },
  { key: 'position', label: 'Position' },
  { key: 'value', label: 'Marktwert' },
]

/** Keeper, defence, midfield, attack. */
const POSITION_ORDER: Record<PositionKey, number> = {
  gk: 0,
  def: 1,
  mid: 2,
  fwd: 3,
}

/**
 * The list under one ordering.
 *
 * **Every sort breaks its ties on the list's own order**, which is to say on
 * recency: two defenders sort newest-marked first, and so do two players worth
 * the same half-million floor — the figure a great many unlisted players share.
 * The alternative is an order that reshuffles itself between renders for no
 * reason the reader can see.
 */
export function sortScouted(
  rows: readonly ScoutedRowModel[],
  sort: ScoutSort,
): ScoutedRowModel[] {
  if (sort === 'added') return [...rows]

  return [...rows].sort((a, b) => {
    switch (sort) {
      case 'name':
        // German collation, not code points: *Özil* belongs under O and
        // *Ünal* under U, and `<` would file both after Z.
        return a.player.lastName.localeCompare(b.player.lastName, 'de')
      case 'position':
        return (
          POSITION_ORDER[a.player.position] - POSITION_ORDER[b.player.position]
        )
      default:
        return b.player.marketValue - a.player.marketValue
    }
  })
}

/* --- The cuts ------------------------------------------------------------- */

/**
 * **Is he for sale right now?**
 *
 * The question the list is most often opened with — *which of the players I am
 * watching can I actually buy today* — and its complement, the ones being
 * watched for later.
 */
export type ScoutFilter = 'all' | 'market' | 'off'

/** The options, in order. The first is the default. */
export const SCOUT_FILTERS: { key: ScoutFilter; label: string }[] = [
  { key: 'all', label: 'Alle' },
  { key: 'market', label: 'Auf dem Markt' },
  { key: 'off', label: 'Nicht auf dem Markt' },
]

/**
 * **Does anybody own him?**
 *
 * A different question from {@link ScoutFilter} and not a finer version of it,
 * which is why they are two controls that combine rather than one list of
 * five options. A free agent is a player you can still be first to; one in a
 * rival's squad is a player you can only have if he lets go of him — and
 * either of those can be on the market or not.
 */
export type ScoutOwnership = 'all' | 'free' | 'owned'

/** The options, in order. The first is the default. */
export const SCOUT_OWNERSHIPS: { key: ScoutOwnership; label: string }[] = [
  { key: 'all', label: 'Alle' },
  { key: 'free', label: 'Ohne Besitzer' },
  { key: 'owned', label: 'Einem Manager gehörend' },
]

/** Both cuts, as the view holds them. */
export interface ScoutCuts {
  market: ScoutFilter
  ownership: ScoutOwnership
}

/** Nothing cut — what the list shows until something is chosen. */
export const NO_CUTS: ScoutCuts = { market: 'all', ownership: 'all' }

/** How many of the cuts are actually narrowing the list. */
export function activeCutCount(cuts: ScoutCuts): number {
  return (cuts.market === 'all' ? 0 : 1) + (cuts.ownership === 'all' ? 0 : 1)
}

/**
 * The list under both cuts.
 *
 * They **intersect**: *auf dem Markt* and *ohne Besitzer* together are the
 * free agents Kickbase has listed, which is a perfectly ordinary thing to go
 * looking for and would need two passes through the list otherwise.
 */
export function filterScouted(
  rows: readonly ScoutedRowModel[],
  cuts: ScoutCuts,
): ScoutedRowModel[] {
  return rows.filter((row) => {
    if (cuts.market === 'market' && !row.player.isOnMarket) return false
    if (cuts.market === 'off' && row.player.isOnMarket) return false
    if (cuts.ownership === 'free' && row.player.ownerName !== undefined) {
      return false
    }
    if (cuts.ownership === 'owned' && row.player.ownerName === undefined) {
      return false
    }
    return true
  })
}

/**
 * **What the filter button says it is showing**, when it is showing less than
 * everything — the labels of the cuts in force, joined.
 *
 * `undefined` when nothing is cut, which is what lets the button fall back to
 * the plain word *Filter* rather than announcing that no filter is on.
 */
export function cutSummary(cuts: ScoutCuts): string | undefined {
  const parts: string[] = []
  if (cuts.market !== 'all') {
    const label = SCOUT_FILTERS.find((one) => one.key === cuts.market)?.label
    if (label !== undefined) parts.push(label)
  }
  if (cuts.ownership !== 'all') {
    const label = SCOUT_OWNERSHIPS.find(
      (one) => one.key === cuts.ownership,
    )?.label
    if (label !== undefined) parts.push(label)
  }

  return parts.length === 0 ? undefined : parts.join(' · ')
}

/* --- The badge ------------------------------------------------------------ */

/**
 * **Marked players who have turned up on the market since the list was last
 * opened** — the count the tab wears.
 *
 * `seen` is the set of ids that were listed the last time the list was looked
 * at, remembered per league in local storage
 * ([`useScoutedSeen`](./useScoutedSeen.ts)). Everything listed now and not in
 * it is news; everything listed now **and** then is not, even if it has been
 * relisted in between, because the reader has already been told about that
 * player once and a badge that counts him again is a badge that never clears.
 *
 * A reader with no stored set — a first visit, blocked storage — gets **no**
 * badge rather than one counting their whole list: "all of this is new" is
 * true and useless, and it would greet every new reader with a number they
 * cannot clear by looking.
 */
export function newlyOnMarket(
  rows: readonly ScoutedRowModel[],
  seen: ReadonlySet<string> | undefined,
): string[] {
  if (seen === undefined) return []
  return rows
    .filter((row) => row.player.isOnMarket && !seen.has(row.player.id))
    .map((row) => row.player.id)
}

/** Everyone on the list who is on the market, which is what gets remembered. */
export function onMarketIds(rows: readonly ScoutedRowModel[]): string[] {
  return rows.filter((row) => row.player.isOnMarket).map((row) => row.player.id)
}

/* --- Wording -------------------------------------------------------------- */

/**
 * **Who has him**, in the words the row prints under his name.
 *
 * Three states and three sentences, because they are three different things to
 * a buyer: nobody owns him, a manager owns him, or he is for sale — and the
 * last is the one that can be acted on, so it is the one that names a price
 * elsewhere on the row rather than here.
 */
export function ownerLine(player: ScoutedPlayer): string {
  if (player.ownerName === undefined) {
    return player.isOnMarket ? 'Von Kickbase angeboten' : 'Niemandem gehörend'
  }
  return player.isOnMarket
    ? `${player.ownerName} bietet ihn an`
    : `Gehört ${player.ownerName}`
}

/** The spoken label for a row, so a screen reader gets the row's whole point. */
export function rowLabel(row: ScoutedRowModel): string {
  const { player } = row
  return `${player.lastName}, ${POSITION_LABEL[player.position]} — ${ownerLine(player)}`
}
