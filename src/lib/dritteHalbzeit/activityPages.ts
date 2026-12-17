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
import { moneyShort, points as fmtPoints } from '@/lib/format'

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
      ...(amount > 0 ? { secondary: moneyShort(amount) } : {}),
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
      : `${name} holte ${String(count)} Spieler für ${moneyShort(amount)}.`,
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
      : `${name} trennte sich von ${String(count)} Spielern und nahm ${moneyShort(amount)} ein.`,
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
      ...(fee === undefined ? {} : { secondary: moneyShort(fee) }),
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

/* -------------------------------------------------------------------------- */
/* Transferbilanz                                                             */
/* -------------------------------------------------------------------------- */

/**
 * **Transferbilanz** — what the window's sales made or lost, per manager.
 *
 * Realised money only: every player sold between the two matchdays, his sale
 * price against what *that manager* once paid for him. A squad that merely
 * rose in value has made nothing yet, and *Kursrakete* is the page for that.
 *
 * It is built on each manager's own transfer log rather than on the league's
 * feed, because the purchase a sale closes can be months old — see
 * [`useDritteHalbzeit`](../../api/hooks/useDritteHalbzeit.ts). A player dealt
 * out at league start was never bought, so his sale cannot be priced; those
 * are counted in the footnote rather than booked as pure profit.
 */
export const transferbilanz: PageBuilder = (input) => {
  const sales = input.sales
  if (sales === undefined || sales.length === 0) return null

  const signed = (value: number) =>
    `${value >= 0 ? '+' : '−'}${moneyShort(Math.abs(value))}`

  const scored = activeManagers(input)
    .map((manager) => {
      const own = sales.filter((sale) => sale.managerId === manager.id)
      const sorted = [...own].sort((left, right) => right.profit - left.profit)
      return {
        manager,
        deals: own.length,
        profit: own.reduce((sum, sale) => sum + sale.profit, 0),
        best: sorted[0],
        worst: sorted.at(-1),
      }
    })
    .filter((entry) => entry.deals > 0)
    .sort((left, right) => right.profit - left.profit)
  const top = scored[0]
  const bottom = scored.at(-1)
  if (top === undefined || bottom === undefined) return null

  const max = Math.max(...scored.map((entry) => Math.abs(entry.profit)), 1)
  const league = scored.reduce((sum, entry) => sum + entry.profit, 0)
  const idle = activeManagers(input).length - scored.length

  const rows: RankRow[] = scored.map((entry) => {
    // The one deal that explains the row: the best for a winner, the worst
    // for a loser.
    const telling = entry.profit >= 0 ? entry.best : entry.worst
    return {
      id: entry.manager.id,
      face: managerFace(
        entry.manager,
        telling === undefined
          ? undefined
          : `${telling.playerName} ${signed(telling.profit)}`,
      ),
      value: signed(entry.profit),
      secondary: `${String(entry.deals)} ${entry.deals === 1 ? 'Verkauf' : 'Verkäufe'}`,
      bar: barOf(Math.abs(entry.profit), max),
      isViewer: entry.manager.isViewer,
      tone: entry.profit >= 0 ? ('positive' as const) : ('negative' as const),
    }
  })

  const allSales = [...sales].sort((left, right) => right.profit - left.profit)
  const coup = allSales[0]
  const blunder = allSales.at(-1)
  const nameOf = (managerId: string) =>
    input.managers.find((manager) => manager.id === managerId)?.name ?? '—'

  const parts = [
    coup !== undefined && coup.profit > 0
      ? `Coup der Woche: ${nameOf(coup.managerId)} mit ${coup.playerName} (${signed(coup.profit)}).`
      : undefined,
    blunder !== undefined && blunder.profit < 0 && blunder !== coup
      ? `Lehrgeld: ${nameOf(blunder.managerId)} mit ${blunder.playerName} (${signed(blunder.profit)}).`
      : undefined,
    idle > 0
      ? `${String(idle)} ${idle === 1 ? 'Manager verkaufte' : 'Manager verkauften'} nichts.`
      : undefined,
    (input.salesWithoutPrice ?? 0) > 0
      ? `${String(input.salesWithoutPrice)} ${input.salesWithoutPrice === 1 ? 'Verkauf' : 'Verkäufe'} ohne bekannten Kaufpreis nicht mitgezählt.`
      : undefined,
  ].filter((part): part is string => part !== undefined)

  return {
    id: 'transferbilanz',
    shape: 'rank',
    scope: 'league',
    group: 'market',
    emoji: '💰',
    tone: 'lager',
    priority: 54 + Math.min(16, Math.round(max / 1_000_000)) + viewerEdge(rows),
    spotlight: top.manager.isViewer || bottom.manager.isViewer,
    kicker: `Transfergewinn seit dem ${String(input.day - 1)}. Spieltag`,
    title: 'Transferbilanz',
    figure: {
      value: league,
      format: 'moneyDelta',
      caption: 'Gewinn und Verlust der ganzen Liga',
      animate: true,
    },
    rows,
    ...(parts.length === 0 ? {} : { note: parts.join(' ') }),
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
  transferbilanz,
  einkaufswagen,
  abverkauf,
  direkteinsteiger,
]
