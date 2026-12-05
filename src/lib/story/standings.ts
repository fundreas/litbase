/**
 * **What "the table" means**, in one place, for both stories.
 *
 * A duel ("Duell") league does not rank by Kickbase points. It ranks by
 * **duel points** — three for winning your pairing — and Kickbase points are
 * only the tie-break between two managers level on them. Several pages of both
 * stories used to rank by Kickbase points regardless, which meant a story
 * could put a manager "second" on a page while the
 * [Tabelle](../../../docs/pages/ranking.md) in the same app put them fifth.
 *
 * That is the whole reason this file exists: the rule is stated **once**, and
 * it is the rule the standings themselves are sorted by —
 * [`useRanking`](../../api/hooks/useRanking.ts) sorts on `hhpl` with `hhsp` as
 * the tie-break, and [`RankingPage`](../../pages/RankingPage.tsx) falls back to
 * `hhsp` then `sp` wherever it has to re-sort. `hhpl` is the server's own
 * placement over exactly those two numbers, so a story that sorts by
 * `(duelPoints, seasonPoints)` and the table can never disagree.
 *
 * **What is *not* in here**: anything about scoring. Points per million, the
 * best player, bench points and the nonsense tallies are measured in Kickbase
 * points in every league, because they are questions about scoring rather than
 * about the competition. Each page's docs row says which measure it uses.
 */

/** The two numbers that decide a league's table, whichever kind it is. */
export interface TableManager {
  id: string
  /** The season's Kickbase points — `sp`. */
  seasonPoints: number
  /**
   * The season's duel points — `hhsp`. Absent in a classic league, and
   * absent for a manager the standings have not placed yet.
   */
  duelPoints?: number
}

/**
 * **The comparison**: duel points first, then Kickbase points; in a classic
 * league, Kickbase points alone. Best first, so it sorts a table top-down.
 */
export function compareTable(isDuelMode: boolean) {
  return (left: TableManager, right: TableManager): number => {
    if (isDuelMode) {
      const byDuel = (right.duelPoints ?? 0) - (left.duelPoints ?? 0)
      if (byDuel !== 0) return byDuel
    }
    return right.seasonPoints - left.seasonPoints
  }
}

/** The league, in table order. A copy — the caller's array is left alone. */
export function sortedTable<T extends TableManager>(
  managers: readonly T[],
  isDuelMode: boolean,
): T[] {
  return [...managers].sort(compareTable(isDuelMode))
}

/**
 * **Where everybody stands**, with ties sharing a place: two managers level on
 * duel points *and* on Kickbase points are both fourth, and nobody is fifth.
 *
 * Derived rather than read off `hhpl`/`spl` so that a story's own arithmetic —
 * "where would this score have placed them" — uses the same rule as the table
 * it is describing.
 */
export function tablePlacements(
  managers: readonly TableManager[],
  isDuelMode: boolean,
): Map<string, number> {
  const order = sortedTable(managers, isDuelMode)
  const compare = compareTable(isDuelMode)
  const places = new Map<string, number>()
  let place = 0
  let previous: TableManager | undefined
  order.forEach((manager, index) => {
    if (previous === undefined || compare(previous, manager) !== 0) {
      place = index + 1
      previous = manager
    }
    places.set(manager.id, place)
  })
  return places
}

/** The number this manager's place is bought with. */
export function tablePoints(
  manager: TableManager,
  isDuelMode: boolean,
): number {
  return isDuelMode ? (manager.duelPoints ?? 0) : manager.seasonPoints
}

/** What that number is called, in the stories' German. */
export function tableUnit(isDuelMode: boolean): string {
  return isDuelMode ? 'Duellpunkte' : 'Punkte'
}

/** `3 Duellpunkte` / `1.204 Pkt`, for a line under a face. */
export function tablePointsLabel(value: number, isDuelMode: boolean): string {
  const spelled = Math.round(value).toLocaleString('de-DE')
  return isDuelMode
    ? `${spelled} ${Math.abs(value) === 1 ? 'Duellpunkt' : 'Duellpunkte'}`
    : `${spelled} Pkt`
}
