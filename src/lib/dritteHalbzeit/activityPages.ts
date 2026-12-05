import {
  activeManagers,
  barOf,
  dealsOf,
  fieldedOf,
  lineupChangesOf,
  managerFace,
  playerFace,
  pointsLabel,
} from '@/lib/dritteHalbzeit/helpers'
import type {
  PageBuilder,
  RankRow,
  ReportInput,
  ReportManager,
} from '@/lib/dritteHalbzeit/types'
import { money, points as fmtPoints } from '@/lib/format'

/**
 * **What everybody did between the two matchdays** — as rankings, per manager.
 *
 * *Transferfieber* already counted deals, and it counted them as one number:
 * "7 Transfers". That hides the two things a league actually argues about —
 * who **sold** and who **bought**, and who tore his eleven up afterwards. So
 * the window is drawn as four tables instead of one.
 *
 * Everything here comes out of payloads the report already has:
 *
 *  - the **lineups** of `N-1` and `N`, both fetched per manager for the squad
 *    pages, so a rebuild costs no request
 *    ([`previousLineups`](./types.ts));
 *  - the **activity feed**, one request for the whole league, which is where
 *    the buys and sells come from;
 *  - `arrivedPlayerIds`, which is read off the two squads rather than off the
 *    feed and therefore catches a player who arrived any other way.
 *
 * They sit in the `fun` group, which has a floor of three slots — see
 * [`RESERVED_GROUPS`](../story/order.ts). Who spent the week rebuilding is a
 * pub question, not a table question.
 */

/** Two rows is the shortest ranking worth drawing. */
const MIN_ROWS = 2

/* -------------------------------------------------------------------------- */
/* Umbau                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * **Umbau** — how many places of the eleven changed since the previous
 * matchday.
 *
 * A swap counts once, not twice: the symmetric difference halved. A manager
 * who was not in the league a matchday ago has no previous eleven and is left
 * off the table rather than credited with eleven changes.
 */
export const umbau: PageBuilder = (input) => {
  const scored = activeManagers(input)
    .map((manager) => ({ manager, change: lineupChangesOf(input, manager) }))
    .filter(
      (
        entry,
      ): entry is {
        manager: ReportManager
        change: NonNullable<ReturnType<typeof lineupChangesOf>>
      } => entry.change !== undefined,
    )
  if (scored.length < MIN_ROWS) return null
  if (scored.every((entry) => entry.change.changes === 0)) return null

  scored.sort((left, right) => right.change.changes - left.change.changes)
  const max = scored[0]?.change.changes ?? 1
  const busiest = scored[0]

  const rows: RankRow[] = scored.map(({ manager, change }) => {
    const best = [...change.inn].sort(
      (left, right) => right.points - left.points,
    )[0]
    return {
      id: manager.id,
      face: managerFace(manager),
      value:
        change.changes === 0
          ? 'keine Änderung'
          : `${String(change.changes)} ${change.changes === 1 ? 'Wechsel' : 'Wechsel'}`,
      ...(best === undefined
        ? {}
        : {
            secondary: `neu dabei: ${best.name} · ${pointsLabel(best.points)}`,
          }),
      bar: barOf(change.changes, max),
      isViewer: manager.isViewer,
    }
  })

  return {
    id: 'umbau',
    shape: 'rank',
    scope: 'league',
    group: 'fun',
    emoji: '🔧',
    tone: 'night',
    priority: 38 + Math.min(14, max * 3) + viewerEdge(rows),
    spotlight: rows[0]?.isViewer === true,
    kicker: `Startelf vom ${String(input.day - 1)}. auf den ${String(input.day)}. Spieltag`,
    title: 'Der große Umbau',
    rows,
    note:
      busiest === undefined || busiest.change.changes === 0
        ? 'Niemand hat etwas angefasst.'
        : `${busiest.manager.name} tauschte ${String(busiest.change.changes)} Plätze — und holte ${pointsLabel(busiest.manager.points)}.`,
  }
}

/* -------------------------------------------------------------------------- */
/* Einkauf und Abverkauf                                                      */
/* -------------------------------------------------------------------------- */

function dealPage({
  id,
  emoji,
  title,
  kicker,
  direction,
  note,
}: {
  id: string
  emoji: string
  title: string
  kicker: string
  direction: 'bought' | 'sold'
  note: (name: string, count: number, amount: number) => string
}): PageBuilder {
  return (input) => {
    if (input.transfers.length === 0) return null

    const scored = activeManagers(input).map((manager) => {
      const deals = dealsOf(input, manager)
      return {
        manager,
        count: direction === 'bought' ? deals.bought : deals.sold,
        amount: direction === 'bought' ? deals.spent : deals.earned,
      }
    })
    if (scored.length < MIN_ROWS) return null
    if (scored.every((entry) => entry.count === 0)) return null

    scored.sort(
      (left, right) => right.count - left.count || right.amount - left.amount,
    )
    const leader = scored[0]
    if (leader === undefined) return null
    const max = leader.count

    const rows: RankRow[] = scored.map(({ manager, count, amount }) => ({
      id: manager.id,
      face: managerFace(manager),
      value: `${String(count)} ${count === 1 ? 'Spieler' : 'Spieler'}`,
      ...(amount > 0 ? { secondary: money(amount) } : {}),
      bar: barOf(count, max),
      isViewer: manager.isViewer,
      tone:
        direction === 'bought' ? ('negative' as const) : ('positive' as const),
    }))

    return {
      id,
      shape: 'rank',
      scope: 'league',
      group: 'fun',
      emoji,
      tone: 'lager',
      priority: 36 + Math.min(14, max * 3) + viewerEdge(rows),
      spotlight: rows[0]?.isViewer === true,
      kicker,
      title,
      rows,
      note: note(leader.manager.name, leader.count, leader.amount),
    }
  }
}

/** **Der Einkaufswagen** — who bought the most, and what it cost. */
export const einkaufswagen = dealPage({
  id: 'einkaufswagen',
  emoji: '🛒',
  title: 'Der Einkaufswagen',
  kicker: 'Zugänge seit dem letzten Spieltag',
  direction: 'bought',
  note: (name, count, amount) =>
    count === 0
      ? 'Die Liga hat diese Woche nichts gekauft.'
      : `${name} holte ${String(count)} Spieler für ${money(amount)}.`,
})

/** **Der Abverkauf** — who sold the most, and what it brought in. */
export const abverkauf = dealPage({
  id: 'abverkauf',
  emoji: '🏷️',
  title: 'Der Abverkauf',
  kicker: 'Abgänge seit dem letzten Spieltag',
  direction: 'sold',
  note: (name, count, amount) =>
    count === 0
      ? 'Niemand hat sich von jemandem getrennt.'
      : `${name} trennte sich von ${String(count)} Spielern und nahm ${money(amount)} ein.`,
})

/* -------------------------------------------------------------------------- */
/* Direkteinsteiger                                                           */
/* -------------------------------------------------------------------------- */

/**
 * **Direkteinsteiger** — the signings that went straight into the eleven, and
 * what they scored there.
 *
 * The page about nerve: a player bought on the Friday and fielded on the
 * Saturday is a decision, and this is the column that says whether it paid.
 * Ranked by points, so the best and the worst are the two ends of the same
 * table.
 */
export const direkteinsteiger: PageBuilder = (input) => {
  const byManager = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const straightIn = activeManagers(input).flatMap((manager) =>
    fieldedOf(input, manager.id)
      .filter((player) => input.arrivedPlayerIds.has(player.id))
      .map((player) => ({ manager, player })),
  )
  if (straightIn.length === 0) return null

  straightIn.sort((left, right) => right.player.points - left.player.points)
  const max = Math.max(
    ...straightIn.map((entry) => Math.abs(entry.player.points)),
    1,
  )
  const best = straightIn[0]
  const worst = straightIn.at(-1)

  const rows: RankRow[] = straightIn.map(({ manager, player }) => {
    const fee = input.fees.get(player.id)
    return {
      id: player.id,
      face: playerFace(player, input, manager.name),
      value: pointsLabel(player.points),
      ...(fee === undefined ? {} : { secondary: money(fee) }),
      bar: barOf(Math.abs(player.points), max),
      isViewer: manager.isViewer,
      tone: player.points >= 0 ? ('positive' as const) : ('negative' as const),
    }
  })

  // Who fielded the most of them — the line the page ends on.
  const counts = new Map<string, number>()
  for (const { manager } of straightIn) {
    counts.set(manager.id, (counts.get(manager.id) ?? 0) + 1)
  }
  const boldest = [...counts.entries()].sort(
    (left, right) => right[1] - left[1],
  )[0]
  const boldestManager =
    boldest === undefined ? undefined : byManager.get(boldest[0])

  return {
    id: 'direkteinsteiger',
    shape: 'rank',
    scope: 'league',
    group: 'fun',
    emoji: '🎰',
    tone: 'grass',
    priority: 40 + Math.min(14, straightIn.length * 3) + viewerEdge(rows),
    spotlight: rows[0]?.isViewer === true,
    kicker: 'Neu gekauft und sofort aufgestellt',
    title: 'Direkteinsteiger',
    rows,
    note:
      boldestManager === undefined || boldest === undefined
        ? undefined
        : `${boldestManager.name} warf ${String(boldest[1])} Neuzugänge direkt ins Feuer${
            best === undefined || worst === undefined || best === worst
              ? '.'
              : ` — zwischen ${fmtPoints(best.player.points)} und ${fmtPoints(worst.player.points)} Punkten lag alles dabei.`
          }`,
  }
}

function viewerEdge(rows: readonly RankRow[]): number {
  if (rows[0]?.isViewer === true || rows.at(-1)?.isViewer === true) return 10
  return rows.some((row) => row.isViewer === true) ? 4 : 0
}

/**
 * **The activity honours**, for the closing page — the busiest buyer, the
 * busiest seller and the biggest rebuilder.
 */
export function activityHonours(
  input: ReportInput,
): Array<{ managerId: string; title: string; detail: string }> {
  const honours: Array<{ managerId: string; title: string; detail: string }> =
    []

  const bought = topBy(input, (manager) => dealsOf(input, manager).bought)
  if (bought !== undefined) {
    honours.push({
      managerId: bought.manager.id,
      title: 'Shoppingkönig',
      detail: `${String(bought.value)} Zugänge`,
    })
  }
  const sold = topBy(input, (manager) => dealsOf(input, manager).sold)
  if (sold !== undefined) {
    honours.push({
      managerId: sold.manager.id,
      title: 'Ausmister',
      detail: `${String(sold.value)} Abgänge`,
    })
  }
  const rebuilt = topBy(
    input,
    (manager) => lineupChangesOf(input, manager)?.changes ?? 0,
  )
  if (rebuilt !== undefined) {
    honours.push({
      managerId: rebuilt.manager.id,
      title: 'Umbauleiter',
      detail: `${String(rebuilt.value)} Wechsel in der Elf`,
    })
  }

  return honours
}

/** The single leader of a figure, or nothing where it is a tie or a zero. */
function topBy(
  input: ReportInput,
  value: (manager: ReportManager) => number,
): { manager: ReportManager; value: number } | undefined {
  const scored = activeManagers(input)
    .map((manager) => ({ manager, value: value(manager) }))
    .sort((left, right) => right.value - left.value)
  const leader = scored[0]
  if (leader === undefined || leader.value === 0) return undefined
  if (scored[1] !== undefined && scored[1].value === leader.value) {
    return undefined
  }
  return leader
}

/** The window's tables, in catalogue order. */
export const ACTIVITY_PAGE_BUILDERS: readonly PageBuilder[] = [
  umbau,
  einkaufswagen,
  abverkauf,
  direkteinsteiger,
]
