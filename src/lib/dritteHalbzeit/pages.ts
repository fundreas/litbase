import { POSITION_LABEL } from '@/api/models'
import {
  CATEGORY_LABEL,
  CATEGORY_SINGULAR,
  type EventCategory,
} from '@/lib/dritteHalbzeit/events'
import {
  activeManagers,
  allFielded,
  allPlayers,
  average,
  barOf,
  benchOf,
  countCategory,
  emptySlotCostOf,
  emptySlotsOf,
  fieldedOf,
  hasBreakdowns,
  isNullnummer,
  leaguePlacements,
  managerFace,
  moneyLabel,
  perMillionLabel,
  perfectEleven,
  playerFace,
  pointsFromCategory,
  pointsLabel,
  pointsPerMillion,
  previousPlacements,
  tableValueLabel,
  tableValueOf,
} from '@/lib/dritteHalbzeit/helpers'
import type {
  Face,
  PageBuilder,
  RankRow,
  ReportInput,
  ReportManager,
  ReportPlayer,
  StatLine,
  TallyGroup,
} from '@/lib/dritteHalbzeit/types'
import { haetteHaette, siegVerschenkt } from '@/lib/dritteHalbzeit/perfekteElf'
import { plansoll } from '@/lib/dritteHalbzeit/plansoll'
import { delta, moneyShort, placement, points as fmtPoints } from '@/lib/format'
import { PENALTY_PER_EMPTY_SLOT } from '@/lib/lineup'

/**
 * **One builder per page of the story.**
 *
 * Every one of them is `(input) => ReportPage | null`, pure, and returns
 * `null` the moment its data is too thin — which is the whole drop rule of the
 * feature: a page is never shown empty, it is simply not shown. What survives
 * then competes on `priority`; see [`buildReport`](./report.ts).
 *
 * The German copy lives here rather than in the components, because the words
 * and the threshold that earns them are the same decision: *Kartenkönig* is
 * only funny when somebody actually collected cards.
 *
 * ## Two rules that run through all of them
 *
 *  - **Only fielded players count towards a manager.** The bench did not play
 *    for them — see [`allFielded`](./helpers.ts).
 *  - **The viewer is worth a point of priority.** A ranking the reader is at
 *    the top or the bottom of is a better page than the same ranking with them
 *    in the middle, and this report is theirs.
 */

export type { PageBuilder } from '@/lib/dritteHalbzeit/types'

/** The closing page lives in [its own file](./siegerehrung.ts) now. */
export { siegerehrung } from '@/lib/dritteHalbzeit/siegerehrung'

/* -------------------------------------------------------------------------- */
/* 1 — Anpfiff                                                                */
/* -------------------------------------------------------------------------- */

/**
 * The viewer's own matchday: what they scored, where it put them, and how far
 * that was from the field.
 *
 * **Never dropped.** A manager who did not field anybody gets the same page
 * with the figure at nought and a line saying so — the story is about their
 * weekend, and "you sat it out" is a thing that happened to them.
 */
export const anpfiff: PageBuilder = (input) => {
  const me = input.managers.find((manager) => manager.id === input.viewerId)
  if (me === undefined) return null

  const played = activeManagers(input)
  const mean = average(played.map((manager) => manager.points))
  const best = played.reduce<ReportManager | undefined>(
    (leader, manager) =>
      leader === undefined || manager.points > leader.points ? manager : leader,
    undefined,
  )
  const didPlay = fieldedOf(input, me.id).length > 0

  const lines: StatLine[] = []
  if (me.placement > 0) {
    lines.push({
      label: 'Platz am Spieltag',
      value: `${placement(me.placement)} von ${String(played.length)}`,
    })
  }
  if (mean !== undefined) {
    const gap = me.points - mean
    lines.push({
      label: 'Gegen den Schnitt der Liga',
      value: `${delta(gap)} Pkt`,
      tone: gap >= 0 ? 'positive' : 'negative',
    })
  }
  if (best !== undefined && best.id !== me.id) {
    lines.push({
      label: `Rückstand auf ${best.name}`,
      value: pointsLabel(best.points - me.points),
    })
  }
  /* **The table line is the league's own table.** In a duel league that is
     the duel table — duel points, Kickbase points as the tie-break — because
     that is the table the reader's place is actually in. See
     [`compareTable`](../story/standings.ts). */
  const now = leaguePlacements(input).get(me.id)
  const was = previousPlacements(input).get(me.id)
  if (now !== undefined) {
    const moved = was === undefined ? 0 : was - now
    lines.push({
      label: input.isDuelMode ? 'In der Duell-Tabelle' : 'In der Tabelle',
      value:
        was === undefined || moved === 0
          ? `${placement(now)} — unverändert`
          : `${placement(was)} → ${placement(now)}`,
      tone: moved === 0 ? undefined : moved > 0 ? 'positive' : 'negative',
    })
    lines.push({
      label: input.isDuelMode ? 'Duellpunkte' : 'Saisonpunkte',
      value: tableValueLabel(input, tableValueOf(input, me)),
    })
  }

  return {
    id: 'anpfiff',
    shape: 'stat',
    scope: 'me',
    group: 'opening',
    emoji: '⚽️',
    tone: 'grass',
    priority: 100,
    kicker: `${String(input.day)}. Spieltag`,
    title: didPlay ? 'Das hast du geholt' : 'Du bist nicht angetreten',
    face: managerFace(me),
    figure: {
      value: me.points,
      format: 'points',
      caption: 'Punkte',
      animate: true,
    },
    lines,
    note: didPlay
      ? undefined
      : 'Kein Spieler aufgestellt — der Spieltag lief ohne dich.',
  }
}

/* -------------------------------------------------------------------------- */
/* 2 — Held & Depp des Spieltags                                              */
/* -------------------------------------------------------------------------- */

/** The three biggest things a player did, as one line each. */
function topActions(player: ReportPlayer, count: number): StatLine[] {
  return [...player.events]
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
    .slice(0, count)
    .map((event) => ({
      label: `${String(event.minute)}'  ${event.name}`,
      value: delta(event.points),
      tone: event.points >= 0 ? ('positive' as const) : ('negative' as const),
    }))
}

/** The viewer's best and worst starter, each with what he actually did. */
export const heldUndDepp: PageBuilder = (input) => {
  if (input.viewerId === undefined) return null
  const fielded = fieldedOf(input, input.viewerId)
  if (fielded.length < 2) return null

  const sorted = [...fielded].sort((a, b) => b.points - a.points)
  const hero = sorted[0]
  const villain = sorted[sorted.length - 1]
  if (hero === undefined || villain === undefined || hero.id === villain.id) {
    return null
  }
  // Two players on the same score is not a hero and a culprit, it is a draw.
  if (hero.points === villain.points) return null

  const spread = hero.points - villain.points

  return {
    id: 'held-und-depp',
    shape: 'duo',
    scope: 'me',
    group: 'squad',
    emoji: '🦸',
    tone: 'grass',
    priority: 86 + Math.min(10, Math.round(spread / 30)),
    kicker: 'Deine Elf',
    title: 'Held und Depp',
    left: {
      face: playerFace(hero, input, input.teams.get(hero.teamId)?.name),
      figure: { value: hero.points, format: 'points', animate: true },
      label: 'Held',
      verdict: 'win',
    },
    right: {
      face: playerFace(villain, input, input.teams.get(villain.teamId)?.name),
      figure: { value: villain.points, format: 'points', animate: true },
      label: 'Depp',
      verdict: 'loss',
    },
    middle: `${fmtPoints(spread)} Pkt auseinander`,
    lines: [...topActions(hero, 2), ...topActions(villain, 2)],
  }
}

/* -------------------------------------------------------------------------- */
/* 3 — Ein-Mann-Show                                                          */
/* -------------------------------------------------------------------------- */

/** Who leaned hardest on a single player. */
export const einMannShow: PageBuilder = (input) => {
  const rows: Array<RankRow & { share: number }> = []

  for (const manager of activeManagers(input)) {
    const fielded = fieldedOf(input, manager.id)
    const total = fielded.reduce((sum, player) => sum + player.points, 0)
    if (total <= 0) continue
    const best = fielded.reduce<ReportPlayer | undefined>(
      (leader, player) =>
        leader === undefined || player.points > leader.points ? player : leader,
      undefined,
    )
    if (best === undefined || best.points <= 0) continue

    const share = best.points / total
    rows.push({
      id: manager.id,
      face: managerFace(manager, `${best.name} · ${pointsLabel(best.points)}`),
      value: `${String(Math.round(share * 100))} %`,
      secondary: `von ${pointsLabel(total)}`,
      bar: Math.min(1, share),
      isViewer: manager.isViewer,
      share,
    })
  }

  if (rows.length < 2) return null
  rows.sort((a, b) => b.share - a.share)

  const leader = rows[0]
  if (leader === undefined) return null

  return {
    id: 'ein-mann-show',
    shape: 'rank',
    scope: 'league',
    group: 'squad',
    emoji: '🎪',
    tone: 'night',
    priority: 62 + Math.round(leader.share * 20) + viewerEdge(rows),
    kicker: 'Wer trug wen',
    title: 'Ein-Mann-Show',
    rows: rows.map(({ share: _share, ...row }) => row),
    note: `${leader.face.name} hätte ohne den einen Mann ${leader.value} weniger.`,
  }
}

/* -------------------------------------------------------------------------- */
/* 4 — Bankdrama                                                              */
/* -------------------------------------------------------------------------- */

/**
 * Points left on the bench, and the single worst call.
 *
 * The worst call is the benched scorer measured against the **weakest starter
 * he could have replaced** — same position, so the swap was actually legal.
 * Where positions are unknown the comparison is dropped and only the totals
 * remain, which is still the page's headline.
 */
export const bankdrama: PageBuilder = (input) => {
  const rows: Array<RankRow & { left: number }> = []
  let worst:
    | { manager: ReportManager; benched: ReportPlayer; starter: ReportPlayer }
    | undefined

  for (const manager of activeManagers(input)) {
    const bench = benchOf(input, manager.id)
    const left = bench.reduce(
      (sum, player) => sum + Math.max(0, player.points),
      0,
    )
    rows.push({
      id: manager.id,
      face: managerFace(manager),
      value: pointsLabel(left),
      secondary:
        bench.length === 0
          ? 'keine Bank'
          : `${String(bench.length)} auf der Bank`,
      isViewer: manager.isViewer,
      left,
    })

    const fielded = fieldedOf(input, manager.id)
    for (const benched of bench) {
      if (benched.position === undefined || benched.points <= 0) continue
      const replaceable = fielded.filter(
        (player) => player.position === benched.position,
      )
      const weakest = replaceable.reduce<ReportPlayer | undefined>(
        (low, player) =>
          low === undefined || player.points < low.points ? player : low,
        undefined,
      )
      if (weakest === undefined) continue
      const cost = benched.points - weakest.points
      if (cost <= 0) continue
      const standing =
        worst === undefined
          ? undefined
          : worst.benched.points - worst.starter.points
      if (standing === undefined || cost > standing) {
        worst = { manager, benched, starter: weakest }
      }
    }
  }

  const anyLeft = rows.some((row) => row.left > 0)
  if (!anyLeft) return null
  rows.sort((a, b) => b.left - a.left)

  const max = rows[0]?.left ?? 0
  const note =
    worst === undefined
      ? undefined
      : `${worst.manager.name} ließ ${worst.benched.name} (${pointsLabel(worst.benched.points)}) draußen und spielte ${worst.starter.name} (${pointsLabel(worst.starter.points)}).`

  return {
    id: 'bankdrama',
    shape: 'rank',
    scope: 'league',
    group: 'lineup',
    emoji: '🪑',
    tone: 'rust',
    priority: 58 + Math.min(20, Math.round(max / 20)) + viewerEdge(rows),
    kicker: 'Was draußen blieb',
    title: 'Bankdrama',
    rows: rows.map(({ left, ...row }) => ({ ...row, bar: barOf(left, max) })),
    note,
  }
}

/* -------------------------------------------------------------------------- */
/* 5 — Was wäre wenn                                                          */
/* -------------------------------------------------------------------------- */

/** The viewer's perfect eleven, and what it would have been worth. */
export const wasWaereWenn: PageBuilder = (input) => {
  if (input.viewerId === undefined) return null
  const me = input.managers.find((manager) => manager.id === input.viewerId)
  if (me === undefined) return null

  const squad = [...fieldedOf(input, me.id), ...benchOf(input, me.id)]
  const best = perfectEleven(squad)
  if (best === undefined) return null

  const gained = best.points - me.points
  if (gained <= 0) return null

  // Where that total would have placed them, against everyone else's real one.
  const better = activeManagers(input).filter(
    (manager) => manager.id !== me.id && manager.points > best.points,
  ).length

  return {
    id: 'was-waere-wenn',
    shape: 'stat',
    scope: 'me',
    group: 'lineup',
    emoji: '🔮',
    tone: 'grass',
    priority: 64 + Math.min(20, Math.round(gained / 15)),
    kicker: 'Die perfekte Elf aus deinem Kader',
    title: 'Was wäre wenn',
    figure: {
      value: best.points,
      format: 'points',
      caption: 'wären drin gewesen',
      animate: true,
    },
    lines: [
      {
        label: 'Verschenkt',
        value: `${fmtPoints(gained)} Pkt`,
        tone: 'negative',
      },
      {
        label: 'Das hätte gereicht für',
        value: placement(better + 1),
      },
      {
        label: 'Bester Nichtgespielter',
        value: bestUnused(squad, best.players),
      },
    ],
  }
}

function bestUnused(
  squad: readonly ReportPlayer[],
  used: readonly ReportPlayer[],
): string {
  const chosen = new Set(used.map((player) => player.id))
  const rest = squad.filter((player) => !chosen.has(player.id))
  const top = rest.reduce<ReportPlayer | undefined>(
    (leader, player) =>
      leader === undefined || player.points > leader.points ? player : leader,
    undefined,
  )
  return top === undefined ? '—' : `${top.name} · ${pointsLabel(top.points)}`
}

/* -------------------------------------------------------------------------- */
/* 6 — Lückenbüßer                                                            */
/* -------------------------------------------------------------------------- */

/** Points handed back for slots nobody filled — `−100` apiece. */
export const lueckenbuesser: PageBuilder = (input) => {
  const guilty = activeManagers(input).filter(
    (manager) => emptySlotsOf(manager) > 0,
  )
  if (guilty.length === 0) return null

  guilty.sort((a, b) => emptySlotsOf(b) - emptySlotsOf(a))
  const max = emptySlotCostOf(guilty[0] as ReportManager)
  const total = guilty.reduce(
    (sum, manager) => sum + emptySlotCostOf(manager),
    0,
  )

  return {
    id: 'lueckenbuesser',
    shape: 'rank',
    scope: 'league',
    group: 'lineup',
    emoji: '🕳️',
    tone: 'rust',
    priority: 55 + Math.min(20, guilty.length * 4) + viewerEdgeOf(guilty),
    kicker: `${String(PENALTY_PER_EMPTY_SLOT)} Punkte pro leerem Platz`,
    title: 'Lückenbüßer',
    figure: {
      value: -total,
      format: 'signed',
      caption: 'in der ganzen Liga',
      animate: true,
    },
    rows: guilty.map((manager) => ({
      id: manager.id,
      face: managerFace(
        manager,
        `${String(manager.fieldedCount)} von 11 besetzt`,
      ),
      value: `−${fmtPoints(emptySlotCostOf(manager))} Pkt`,
      secondary: `${String(emptySlotsOf(manager))} Lücken`,
      bar: barOf(emptySlotCostOf(manager), max),
      isViewer: manager.isViewer,
      tone: 'negative' as const,
    })),
  }
}

/* -------------------------------------------------------------------------- */
/* 7 — Protzkader & Sparfüchse                                                */
/* -------------------------------------------------------------------------- */

/**
 * The squad values at kick-off, with what each one returned beside them.
 *
 * `tv` on `?dayNumber=N` is the value **at that matchday's kick-off**, not
 * today's — see [leagues.md](../../../docs/api/leagues.md). So the whole page
 * costs nothing beyond the two standings requests the report makes anyway.
 */
export const protzkader: PageBuilder = (input) => {
  const played = activeManagers(input).filter(
    (manager) => manager.teamValue > 0,
  )
  if (played.length < 2) return null

  played.sort((a, b) => b.teamValue - a.teamValue)
  const max = played[0]?.teamValue ?? 0

  const thrifty = [...played].sort(
    (a, b) =>
      (pointsPerMillion(b.points, b.teamValue) ?? 0) -
      (pointsPerMillion(a.points, a.teamValue) ?? 0),
  )[0]

  return {
    id: 'protzkader',
    shape: 'rank',
    scope: 'league',
    group: 'money',
    emoji: '💎',
    tone: 'lager',
    priority: 48 + viewerEdgeOf(played),
    kicker: 'Kaderwert beim Anpfiff',
    title: 'Protzkader und Sparfüchse',
    rows: played.map((manager) => ({
      id: manager.id,
      face: managerFace(manager),
      value: moneyShort(manager.teamValue),
      secondary: perMillionLabel(
        pointsPerMillion(manager.points, manager.teamValue),
      ),
      bar: barOf(manager.teamValue, max),
      isViewer: manager.isViewer,
    })),
    /* The *Sparfuchs* line used to live here, dividing by the **whole**
       squad's value — bench included, which punished a manager for reserves
       who could not score for him. It is now its own full-league table over
       the value he actually fielded; see [`rankingPages`](./rankingPages.ts). */
    note:
      thrifty === undefined
        ? undefined
        : `Meiste Punkte je Million Kaderwert: ${thrifty.name} mit ${perMillionLabel(
            pointsPerMillion(thrifty.points, thrifty.teamValue),
          )}.`,
  }
}

/* -------------------------------------------------------------------------- */
/* 8 — Kursrakete                                                             */
/* -------------------------------------------------------------------------- */

/** What the week did to each squad's value. */
export const kursrakete: PageBuilder = (input) => {
  const moved = activeManagers(input)
    .filter(
      (manager) =>
        manager.previous !== undefined &&
        manager.previous.teamValue > 0 &&
        manager.teamValue > 0,
    )
    .map((manager) => ({
      manager,
      change: manager.teamValue - (manager.previous?.teamValue ?? 0),
    }))
  if (moved.length < 2) return null

  moved.sort((a, b) => b.change - a.change)
  const max = Math.max(...moved.map((entry) => Math.abs(entry.change)))
  const top = moved[0]
  const bottom = moved[moved.length - 1]

  return {
    id: 'kursrakete',
    shape: 'rank',
    scope: 'league',
    group: 'money',
    emoji: '🚀',
    tone: 'lager',
    priority:
      46 +
      Math.min(16, Math.round(max / 1_000_000)) +
      viewerEdgeOf(moved.map((entry) => entry.manager)),
    kicker: `Ganzer Kader, vom ${String(input.day - 1)}. auf den ${String(input.day)}. Spieltag — Transfers inklusive`,
    title: 'Kursrakete und Absturz',
    rows: moved.map(({ manager, change }) => ({
      id: manager.id,
      face: managerFace(manager, moneyShort(manager.teamValue)),
      value: `${change >= 0 ? '+' : '−'}${moneyShort(Math.abs(change))}`,
      bar: barOf(Math.abs(change), max),
      isViewer: manager.isViewer,
      tone: change >= 0 ? ('positive' as const) : ('negative' as const),
    })),
    note:
      top === undefined || bottom === undefined || top === bottom
        ? undefined
        : `${top.manager.name} gewann am meisten, ${bottom.manager.name} verlor am meisten.`,
  }
}

/**
 * **The same question for the eleven alone.**
 *
 * The squad figure above moves for two reasons at once: the players' prices
 * moved, *and* the manager bought and sold. This one holds the team still —
 * the eleven fielded on `N`, each man's value at the previous matchday's
 * kick-off against his value at this one's — so it is purely what the market
 * did to the players he chose to field. Costs nothing: the value series of
 * every fielded player is fetched for the money pages anyway.
 */
export const kursraketeElf: PageBuilder = (input) => {
  const moved = activeManagers(input)
    .map((manager) => {
      const priced = fieldedOf(input, manager.id).filter(
        (player) =>
          player.marketValue !== undefined &&
          player.previousMarketValue !== undefined,
      )
      if (priced.length === 0) return undefined
      const changeOf = (player: ReportPlayer) =>
        (player.marketValue ?? 0) - (player.previousMarketValue ?? 0)
      const sorted = [...priced].sort(
        (left, right) => changeOf(right) - changeOf(left),
      )
      return {
        manager,
        change: priced.reduce((sum, player) => sum + changeOf(player), 0),
        value: priced.reduce(
          (sum, player) => sum + (player.marketValue ?? 0),
          0,
        ),
        best: sorted[0] as ReportPlayer,
        worst: sorted.at(-1) as ReportPlayer,
        changeOf,
      }
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== undefined)
  if (moved.length < 2) return null

  moved.sort((a, b) => b.change - a.change)
  const max = Math.max(...moved.map((entry) => Math.abs(entry.change)), 1)
  const top = moved[0]
  const bottom = moved[moved.length - 1]
  if (top === undefined || bottom === undefined) return null

  // The single biggest mover in anybody's eleven, either way.
  const everyone = moved.flatMap((entry) => [
    { player: entry.best, change: entry.changeOf(entry.best), entry },
    { player: entry.worst, change: entry.changeOf(entry.worst), entry },
  ])
  const rocket = [...everyone].sort((a, b) => b.change - a.change)[0]
  const crash = [...everyone].sort((a, b) => a.change - b.change)[0]

  const signed = (value: number) =>
    `${value >= 0 ? '+' : '−'}${moneyShort(Math.abs(value))}`

  return {
    id: 'kursrakete-elf',
    shape: 'rank',
    scope: 'league',
    group: 'money',
    emoji: '📈',
    tone: 'lager',
    priority:
      47 +
      Math.min(16, Math.round(max / 1_000_000)) +
      viewerEdgeOf(moved.map((entry) => entry.manager)),
    kicker: `Marktwert der Startelf seit dem ${String(input.day - 1)}. Spieltag`,
    title: 'Kursrakete der Startelf',
    rows: moved.map((entry) => {
      const mover = entry.change >= 0 ? entry.best : entry.worst
      return {
        id: entry.manager.id,
        face: managerFace(
          entry.manager,
          `${mover.name} ${signed(entry.changeOf(mover))}`,
        ),
        value: signed(entry.change),
        secondary: `Elf: ${moneyShort(entry.value)}`,
        bar: barOf(Math.abs(entry.change), max),
        isViewer: entry.manager.isViewer,
        tone: entry.change >= 0 ? ('positive' as const) : ('negative' as const),
      }
    }),
    note:
      rocket === undefined || crash === undefined || rocket.change <= 0
        ? 'Nur die Aufgestellten, ohne Zu- und Verkäufe: reine Kursbewegung.'
        : crash.change >= 0
          ? `Rakete der Woche: ${rocket.player.name} mit ${signed(rocket.change)} bei ${rocket.entry.manager.name}.`
          : `Rakete: ${rocket.player.name} (${signed(rocket.change)}) bei ${rocket.entry.manager.name}. Absturz: ${crash.player.name} (${signed(crash.change)}) bei ${crash.entry.manager.name}.`,
  }
}

/* -------------------------------------------------------------------------- */
/* 9 — Schnäppchen & Fehlkauf                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Who was new this week, and whether he was worth it.
 *
 * **New is read off the squads, not off the feed**: in the squad on `N` and
 * not on `N-1`. That catches a player who arrived any other way, and the feed
 * is then only asked for the fee.
 */
export const schnaeppchen: PageBuilder = (input) => {
  const signings = allPlayers(input).filter((player) =>
    input.arrivedPlayerIds.has(player.id),
  )
  if (signings.length === 0) return null

  signings.sort((a, b) => b.points - a.points)
  const max = Math.max(...signings.map((player) => Math.abs(player.points)), 1)
  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const worst = signings[signings.length - 1]

  return {
    id: 'schnaeppchen',
    shape: 'rank',
    scope: 'league',
    group: 'market',
    emoji: '🏷️',
    tone: 'lager',
    priority:
      44 +
      Math.min(16, signings.length * 3) +
      (signings.some((player) => player.managerId === input.viewerId) ? 6 : 0),
    kicker: 'Neu im Kader',
    title: 'Schnäppchen und Fehlkäufe',
    rows: signings.slice(0, 8).map((player) => {
      const fee = input.fees.get(player.id)
      const owner = managerById.get(player.managerId)
      return {
        id: player.id,
        face: playerFace(player, input, owner?.name),
        value: pointsLabel(player.points),
        secondary:
          fee === undefined
            ? player.wasFielded
              ? 'aufgestellt'
              : 'auf der Bank'
            : `${moneyLabel(fee)} · ${perMillionLabel(pointsPerMillion(player.points, fee))}`,
        bar: barOf(Math.abs(player.points), max),
        isViewer: owner?.isViewer,
        tone:
          player.points >= 0 ? ('positive' as const) : ('negative' as const),
      }
    }),
    note:
      worst === undefined || worst.points > 0
        ? undefined
        : `Fehlkauf des Spieltags: ${worst.name} mit ${pointsLabel(worst.points)}.`,
  }
}

/* -------------------------------------------------------------------------- */
/* 10 — Verkauft und explodiert                                               */
/* -------------------------------------------------------------------------- */

/** Who let go of somebody and then had to watch him. */
export const verkauft: PageBuilder = (input) => {
  const scored = input.departed.filter((player) => player.points > 0)
  if (scored.length === 0) return null

  scored.sort((a, b) => b.points - a.points)
  const max = scored[0]?.points ?? 1
  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const top = scored[0]

  return {
    id: 'verkauft',
    shape: 'rank',
    scope: 'league',
    group: 'market',
    emoji: '💸',
    tone: 'rust',
    priority: 42 + Math.min(18, Math.round((top?.points ?? 0) / 20)),
    kicker: `Seit dem ${String(input.day - 1)}. Spieltag abgegeben`,
    title: 'Verkauft und explodiert',
    rows: scored.slice(0, 8).map((player) => {
      const former = managerById.get(player.managerId)
      return {
        id: player.id,
        face: playerFace(
          player,
          input,
          former === undefined ? undefined : `zuletzt bei ${former.name}`,
        ),
        value: pointsLabel(player.points),
        bar: barOf(player.points, max),
        isViewer: former?.isViewer,
      }
    }),
    note:
      top === undefined
        ? undefined
        : `${top.name} holte ${pointsLabel(top.points)} — für jemand anderen.`,
  }
}

/* -------------------------------------------------------------------------- */
/* 11 — Der, der entkam                                                       */
/* -------------------------------------------------------------------------- */

/** The best players nobody in the league owned. */
export const derEntkam: PageBuilder = (input) => {
  if (input.scorers === undefined || input.scorers.length === 0) return null

  const owned = new Set(allPlayers(input).map((player) => player.id))
  const free = input.scorers
    .filter((scorer) => !owned.has(scorer.id) && scorer.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 6)
  if (free.length === 0) return null

  const max = free[0]?.points ?? 1
  const best = free[0]

  return {
    id: 'der-entkam',
    shape: 'rank',
    scope: 'league',
    group: 'squad',
    emoji: '🎣',
    tone: 'night',
    priority: 40 + Math.min(18, Math.round((best?.points ?? 0) / 20)),
    kicker: 'Keinem in der Liga gehört',
    title: 'Die, die entkamen',
    rows: free.map((scorer) => {
      const club = input.teams.get(scorer.teamId)
      return {
        id: scorer.id,
        face: {
          name: scorer.name,
          image: club?.image,
          square: true,
          sub: `${POSITION_LABEL[scorer.position]} · ${club?.name ?? ''}`.trim(),
        } satisfies Face,
        value: pointsLabel(scorer.points),
        bar: barOf(scorer.points, max),
      }
    }),
    note: 'Alle Bundesliga-Punkte des Spieltags, abzüglich der Kader der Liga.',
  }
}

/* -------------------------------------------------------------------------- */
/* 12 — Joker                                                                 */
/* -------------------------------------------------------------------------- */

/** The cheap man who outscored the expensive one. */
export const joker: PageBuilder = (input) => {
  const valued = allFielded(input).filter(
    (player) => player.marketValue !== undefined && player.marketValue > 0,
  )
  if (valued.length < 4) return null

  const dearest = valued.reduce((high, player) =>
    (player.marketValue ?? 0) > (high.marketValue ?? 0) ? player : high,
  )
  const bargains = valued
    .filter(
      (player) =>
        (player.marketValue ?? 0) < (dearest.marketValue ?? 0) &&
        player.points > dearest.points,
    )
    .sort((a, b) => (a.marketValue ?? 0) - (b.marketValue ?? 0))
  const cheapest = bargains[0]
  if (cheapest === undefined) return null

  const bestRate = valued
    .map((player) => ({
      player,
      rate: pointsPerMillion(player.points, player.marketValue) ?? 0,
    }))
    .sort((a, b) => b.rate - a.rate)[0]

  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const owner = managerById.get(cheapest.managerId)
  const dearOwner = managerById.get(dearest.managerId)

  return {
    id: 'joker',
    shape: 'duo',
    scope: 'league',
    group: 'money',
    emoji: '🃏',
    tone: 'lager',
    priority:
      44 +
      Math.min(16, Math.round((cheapest.points - dearest.points) / 10)) +
      (owner?.isViewer === true || dearOwner?.isViewer === true ? 6 : 0),
    kicker: 'Preis gegen Ertrag',
    title: 'Joker gegen Luxus',
    left: {
      face: playerFace(cheapest, input, owner?.name),
      figure: { value: cheapest.points, format: 'points', animate: true },
      label: moneyLabel(cheapest.marketValue),
      verdict: 'win',
    },
    right: {
      face: playerFace(dearest, input, dearOwner?.name),
      figure: { value: dearest.points, format: 'points', animate: true },
      label: moneyLabel(dearest.marketValue),
      verdict: 'loss',
    },
    middle: `${moneyShort((dearest.marketValue ?? 0) - (cheapest.marketValue ?? 0))} Unterschied`,
    lines:
      bestRate === undefined
        ? []
        : [
            {
              label: 'Bestes Preis-Leistungs-Verhältnis',
              value: `${bestRate.player.name} · ${perMillionLabel(bestRate.rate)}`,
            },
          ],
  }
}

/* -------------------------------------------------------------------------- */
/* 13–16 — the event tallies                                                  */
/* -------------------------------------------------------------------------- */

/**
 * The four pages that are nothing but counts, built from one description each.
 *
 * They share a builder because they share a shape and a drop rule: if the
 * breakdowns never arrived, or nothing in the group happened, there is no
 * page. The **worst offender** is the manager with the most of whichever
 * category the group leads with.
 */
/** One tally row: a category, or several that are the same thing to a reader. */
type TallyEntry = EventCategory | readonly EventCategory[]

function partsOf(entry: TallyEntry): readonly EventCategory[] {
  return typeof entry === 'string' ? [entry] : entry
}

function countEntry(players: readonly ReportPlayer[], entry: TallyEntry) {
  return partsOf(entry).reduce(
    (sum, category) => sum + countCategory(players, category),
    0,
  )
}

function tallyPage({
  id,
  title,
  emoji,
  kicker,
  tone,
  categories,
  lead,
  priority,
  costed = false,
  punchline,
}: {
  id: string
  title: string
  emoji: string
  kicker: string
  tone: 'rust' | 'night' | 'grass'
  /**
   * A row per entry. An entry of several categories is counted together and
   * labelled by its first — *Tore* is goals from play **and** converted
   * penalties, which the catalogue files apart.
   */
  categories: TallyEntry[]
  /** Which entry decides the offender named at the foot. */
  lead: TallyEntry
  priority: number
  /** Also report what these actions cost in points. */
  costed?: boolean
  /** The line at the foot, given the league total and the offender. */
  punchline?: (
    total: number,
    worst?: { name: string; count: number },
  ) => string | undefined
}): PageBuilder {
  return (input) => {
    const fielded = allFielded(input)
    if (!hasBreakdowns(fielded)) return null

    const groups: TallyGroup[] = categories
      .map((entry) => ({
        label: CATEGORY_LABEL[partsOf(entry)[0] as EventCategory],
        count: countEntry(fielded, entry),
      }))
      .filter((group) => group.count > 0)
    if (groups.length === 0) return null

    const total = groups.reduce((sum, group) => sum + group.count, 0)

    // Who collected the most of the leading category, counting only the
    // players they actually fielded.
    let worst:
      | { manager: ReportManager; count: number; player?: ReportPlayer }
      | undefined
    for (const manager of activeManagers(input)) {
      const own = fieldedOf(input, manager.id)
      const count = countEntry(own, lead)
      if (count === 0) continue
      if (worst === undefined || count > worst.count) {
        const player = own.reduce<ReportPlayer | undefined>(
          (leader, candidate) => {
            const theirs = countEntry([candidate], lead)
            const best = leader === undefined ? 0 : countEntry([leader], lead)
            return theirs > best ? candidate : leader
          },
          undefined,
        )
        worst = { manager, count, ...(player === undefined ? {} : { player }) }
      }
    }

    const cost = costed
      ? categories.reduce(
          (sum, entry) =>
            sum +
            partsOf(entry).reduce(
              (inner, category) =>
                inner + pointsFromCategory(fielded, category),
              0,
            ),
          0,
        )
      : 0

    const joke = punchline?.(
      total,
      worst === undefined
        ? undefined
        : { name: worst.manager.name, count: worst.count },
    )
    const costLine =
      costed && cost !== 0 ? `Zusammen ${delta(cost)} Punkte.` : undefined
    const note = [joke, costLine].filter(Boolean).join(' ')

    return {
      id,
      shape: 'tally',
      scope: 'league',
      group: 'anatomy',
      emoji,
      tone,
      priority: priority + Math.min(14, Math.round(total / 8)),
      kicker,
      title,
      groups,
      ...(worst === undefined
        ? {}
        : {
            worst: {
              face: managerFace(
                worst.manager,
                worst.player === undefined ? undefined : worst.player.name,
              ),
              value: `${String(worst.count)}× ${
                CATEGORY_SINGULAR[partsOf(lead)[0] as EventCategory]
              }`,
            },
          }),
      ...(note === '' ? {} : { note }),
    }
  }
}

/** Fouls, cards, handballs, penalties given away. */
export const suenderkartei = tallyPage({
  id: 'suenderkartei',
  emoji: '🟨',
  title: 'Sünderkartei',
  kicker: 'Was die Aufgestellten sich geleistet haben',
  tone: 'rust',
  categories: [
    'foul',
    'yellow',
    'secondYellow',
    'red',
    'handBall',
    'penaltyConceded',
  ],
  lead: 'foul',
  priority: 50,
  punchline: (_total, worst) =>
    worst === undefined
      ? 'Eine Liga von Chorknaben.'
      : `${worst.name}s Elf langte ${String(worst.count)}× hin. Der Schiri kennt sie beim Vornamen.`,
})

/** Everything given away: chances, the woodwork, the ball. */
export const chancentod = tallyPage({
  id: 'chancentod',
  emoji: '🙈',
  title: 'Chancentod und Ballverlierer',
  kicker: 'Was nicht ankam',
  tone: 'rust',
  categories: [
    'bigChanceMissed',
    'post',
    'offside',
    'mistakeBeforeGoal',
    'possessionLost',
  ],
  lead: 'possessionLost',
  priority: 44,
  costed: true,
  punchline: (_total, worst) =>
    worst === undefined
      ? undefined
      : `${worst.name}s Elf schenkte den Ball ${String(worst.count)}× her.`,
})

/** The good half of the same ledger. */
export const zauberfuesse = tallyPage({
  id: 'zauberfuesse',
  emoji: '✨',
  title: 'Zauberfüße',
  kicker: 'Was die Liga zustande brachte',
  tone: 'grass',
  categories: [
    ['goal', 'penaltyScored'],
    'assist',
    'secondAssist',
    'deadlyPass',
    'bigChanceCreated',
    'longRange',
  ],
  lead: ['goal', 'penaltyScored'],
  priority: 52,
  punchline: (_total, worst) =>
    worst === undefined
      ? 'Viel Vorarbeit, kein einziges Tor. Schön anzusehen war es.'
      : worst.count === 1
        ? `Ein Tor reichte ${worst.name} für die Bestmarke der Liga.`
        : `${worst.name} ließ ${String(worst.count)}× jubeln — mehr als jeder andere.`,
})

/** The spot. */
export const elfmeterkrimi = tallyPage({
  id: 'elfmeterkrimi',
  emoji: '🎯',
  title: 'Elfmeterkrimi',
  kicker: 'Vom Punkt',
  tone: 'night',
  categories: ['penaltyScored', 'penaltyMissed', 'penaltySaved', 'penaltyWon'],
  lead: 'penaltyScored',
  priority: 46,
  punchline: (total) =>
    total === 1
      ? 'Ein einziger Elfmeter — und die halbe Liga hat hingeschaut.'
      : `${String(total)}× lag der Ball auf dem Punkt.`,
})

/* -------------------------------------------------------------------------- */
/* 17 — Die Wand                                                              */
/* -------------------------------------------------------------------------- */

/** The goalkeepers, ranked by what they kept out. */
export const dieWand: PageBuilder = (input) => {
  const keepers = allFielded(input).filter((player) => player.position === 'gk')
  if (keepers.length === 0 || !hasBreakdowns(keepers)) return null

  const rows = keepers
    .map((keeper) => ({
      keeper,
      saves:
        countCategory([keeper], 'save') +
        countCategory([keeper], 'penaltySaved'),
      conceded: countCategory([keeper], 'goalConceded'),
    }))
    .filter((entry) => entry.saves > 0 || entry.conceded > 0)
  if (rows.length === 0) return null

  rows.sort((a, b) => b.saves - a.saves || a.conceded - b.conceded)
  const max = rows[0]?.saves ?? 1
  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )

  return {
    id: 'die-wand',
    shape: 'rank',
    scope: 'league',
    group: 'anatomy',
    emoji: '🧤',
    tone: 'night',
    priority: 38 + Math.min(14, max * 2),
    kicker: 'Zwischen den Pfosten',
    title: 'Die Wand',
    rows: rows.map(({ keeper, saves, conceded }) => {
      const owner = managerById.get(keeper.managerId)
      return {
        id: keeper.id,
        face: playerFace(keeper, input, owner?.name),
        value: `${String(saves)} Paraden`,
        secondary: `${String(conceded)} Gegentore · ${pointsLabel(keeper.points)}`,
        bar: barOf(saves, max),
        isViewer: owner?.isViewer,
      }
    }),
  }
}

/* -------------------------------------------------------------------------- */
/* 18 — Vereinsbrille                                                         */
/* -------------------------------------------------------------------------- */

/** The manager who backed one club hardest, and how that club got on. */
export const vereinsbrille: PageBuilder = (input) => {
  let best:
    | { manager: ReportManager; teamId: string; count: number; points: number }
    | undefined

  for (const manager of activeManagers(input)) {
    const byTeam = new Map<string, { count: number; points: number }>()
    for (const player of fieldedOf(input, manager.id)) {
      const entry = byTeam.get(player.teamId) ?? { count: 0, points: 0 }
      entry.count += 1
      entry.points += player.points
      byTeam.set(player.teamId, entry)
    }
    for (const [teamId, entry] of byTeam) {
      if (entry.count < 3) continue
      if (best === undefined || entry.count > best.count) {
        best = { manager, teamId, count: entry.count, points: entry.points }
      }
    }
  }

  if (best === undefined) return null

  const club = input.teams.get(best.teamId)
  const fixture = input.fixtures.find(
    (match) => match.home.id === best.teamId || match.away.id === best.teamId,
  )
  const lines: StatLine[] = [
    {
      label: 'Punkte aus diesem Verein',
      value: pointsLabel(best.points),
      tone: best.points >= 0 ? 'positive' : 'negative',
    },
  ]
  if (fixture !== undefined && fixture.goalsHome !== undefined) {
    lines.push({
      label: 'Das Spiel',
      value: `${fixture.home.name} ${String(fixture.goalsHome)}:${String(
        fixture.goalsAway ?? 0,
      )} ${fixture.away.name}`,
    })
  }

  return {
    id: 'vereinsbrille',
    shape: 'stat',
    scope: 'league',
    group: 'lineup',
    emoji: '🔭',
    tone: 'night',
    priority: 36 + best.count * 2 + (best.manager.isViewer ? 6 : 0),
    kicker: best.manager.name,
    title: 'Vereinsbrille',
    face: {
      name: club?.name ?? best.teamId,
      image: club?.image,
      square: true,
      sub: `${String(best.count)} Spieler in der Startelf`,
    },
    figure: {
      value: best.count,
      format: 'plain',
      caption: 'aus einem Verein',
      animate: true,
    },
    lines,
  }
}

/* -------------------------------------------------------------------------- */
/* 19 — Spiel des Spieltags                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The real fixture that paid the league the most.
 *
 * Summed over `mi` on the squad entries — every fielded player carries the
 * match he played — so it costs nothing beyond the squads already in hand.
 */
export const spielDesSpieltags: PageBuilder = (input) => {
  const byMatch = new Map<string, { points: number; players: number }>()
  for (const player of allFielded(input)) {
    if (player.matchId === undefined) continue
    const entry = byMatch.get(player.matchId) ?? { points: 0, players: 0 }
    entry.points += player.points
    entry.players += 1
    byMatch.set(player.matchId, entry)
  }
  if (byMatch.size === 0) return null

  const ranked = [...byMatch.entries()].sort(
    (a, b) => b[1].points - a[1].points,
  )
  const top = ranked[0]
  if (top === undefined || top[1].points <= 0) return null

  const fixture = input.fixtures.find((match) => match.matchId === top[0])
  if (fixture === undefined) return null

  return {
    id: 'spiel-des-spieltags',
    shape: 'stat',
    scope: 'league',
    group: 'fixtures',
    emoji: '🏟️',
    tone: 'night',
    priority: 34 + Math.min(16, Math.round(top[1].points / 60)),
    kicker: 'Das Spiel, das der Liga am meisten brachte',
    title: `${fixture.home.name} gegen ${fixture.away.name}`,
    face: {
      name: `${fixture.home.name} — ${fixture.away.name}`,
      image: fixture.home.image,
      square: true,
      sub:
        fixture.goalsHome === undefined
          ? undefined
          : `${String(fixture.goalsHome)}:${String(fixture.goalsAway ?? 0)}`,
    },
    figure: {
      value: top[1].points,
      format: 'points',
      caption: 'an die Liga',
      animate: true,
    },
    lines: [
      { label: 'Aufgestellte Spieler', value: String(top[1].players) },
      ...(ranked[1] === undefined
        ? []
        : [
            {
              label: 'Dahinter',
              value: pointsLabel(ranked[1][1].points),
            },
          ]),
    ],
  }
}

/* -------------------------------------------------------------------------- */
/* 20 — Glückspilz & Pechvogel                                                */
/* -------------------------------------------------------------------------- */

/** The tightest gap in the matchday table. In a duel league the duel pages
 * take this one's place — see [`buildReport`](./report.ts). */
export const glueckspilz: PageBuilder = (input) => {
  const played = activeManagers(input)
  if (played.length < 3) return null

  const ranked = [...played].sort((a, b) => b.points - a.points)
  let tightest:
    { above: ReportManager; below: ReportManager; gap: number } | undefined
  for (let index = 1; index < ranked.length; index += 1) {
    const above = ranked[index - 1]
    const below = ranked[index]
    if (above === undefined || below === undefined) continue
    const gap = above.points - below.points
    if (tightest === undefined || gap < tightest.gap) {
      tightest = { above, below, gap }
    }
  }
  if (tightest === undefined) return null

  return {
    id: 'glueckspilz',
    shape: 'duo',
    scope: 'league',
    group: 'standings',
    emoji: '🍀',
    tone: 'night',
    priority:
      38 +
      Math.max(0, 14 - tightest.gap) +
      (tightest.above.isViewer || tightest.below.isViewer ? 6 : 0),
    kicker: 'Der knappste Abstand der Tabelle',
    title: 'Glückspilz und Pechvogel',
    left: {
      face: managerFace(tightest.above),
      figure: { value: tightest.above.points, format: 'points', animate: true },
      label: placement(tightest.above.placement),
      verdict: 'win',
    },
    right: {
      face: managerFace(tightest.below),
      figure: { value: tightest.below.points, format: 'points', animate: true },
      label: placement(tightest.below.placement),
      verdict: 'loss',
    },
    middle:
      tightest.gap === 0
        ? 'punktgleich'
        : `${fmtPoints(tightest.gap)} Pkt dazwischen`,
    lines: [],
  }
}

/* -------------------------------------------------------------------------- */
/* 21 — Form-Kurve                                                            */
/* -------------------------------------------------------------------------- */

/** This matchday against the viewer's own season. */
export const formkurve: PageBuilder = (input) => {
  if (input.day < 3) return null
  const me = input.managers.find((manager) => manager.id === input.viewerId)
  if (me === undefined) return null

  const history = (input.viewerMatchdays ?? []).filter(
    (entry) => entry.day <= input.day,
  )
  if (history.length < 3) return null

  const mean = average(history.map((entry) => entry.points))
  if (mean === undefined) return null

  const best = history.reduce((high, entry) =>
    entry.points > high.points ? entry : high,
  )
  const worst = history.reduce((low, entry) =>
    entry.points < low.points ? entry : low,
  )
  const gap = me.points - mean

  return {
    id: 'formkurve',
    shape: 'stat',
    scope: 'me',
    group: 'season',
    emoji: '📈',
    tone: 'grass',
    priority: 52 + Math.min(16, Math.round(Math.abs(gap) / 20)),
    kicker: 'Dein Spieltag gegen deine Saison',
    title:
      gap > 0
        ? 'Über deinem Schnitt'
        : gap < 0
          ? 'Unter deinem Schnitt'
          : 'Genau dein Schnitt',
    figure: {
      value: gap,
      format: 'signed',
      caption: 'gegen den eigenen Schnitt',
      animate: true,
    },
    lines: [
      { label: 'Dein Schnitt', value: pointsLabel(mean) },
      {
        label: 'Bester Spieltag',
        value: `${String(best.day)}. Spieltag · ${pointsLabel(best.points)}`,
      },
      {
        label: 'Schwächster Spieltag',
        value: `${String(worst.day)}. Spieltag · ${pointsLabel(worst.points)}`,
      },
      /* **Form in a duel league is a record, not an average.** The points
         above are still the reader's own scoring, which is what the page is
         about — but a manager on 7-3 in duels and under their average this
         weekend has a story the average alone tells backwards. */
      ...duelRecordLine(input, me.id),
    ],
  }
}

/**
 * The reader's duel record so far this season, as one line — wins, draws and
 * defeats out of [`duelHistory`](./types.ts), each resolved by comparing the
 * two `mdp` values.
 *
 * Empty in a classic league, and empty before three played duels, where a
 * record is a list of results.
 */
function duelRecordLine(input: ReportInput, managerId: string): StatLine[] {
  if (!input.isDuelMode || input.duelHistory === undefined) return []

  let won = 0
  let drawn = 0
  let lost = 0
  for (const day of input.duelHistory) {
    const own = day.byManagerId.get(managerId)
    if (own?.opponentId === undefined) continue
    const opponent = day.byManagerId.get(own.opponentId)
    if (opponent === undefined) continue
    if (own.points > opponent.points) won += 1
    else if (own.points < opponent.points) lost += 1
    else drawn += 1
  }
  if (won + drawn + lost < 3) return []

  return [
    {
      label: 'Deine Duellbilanz',
      value: `${String(won)}S ${String(drawn)}U ${String(lost)}N · ${String(
        won * 3 + drawn,
      )} Duellpunkte`,
      tone: won >= lost ? 'positive' : 'negative',
    },
  ]
}

/* -------------------------------------------------------------------------- */
/* 22 — König und Kellerkind                                                  */
/* -------------------------------------------------------------------------- */

/**
 * **The best and the worst fielded player in the whole league**, face to face
 * — *Held und Depp* for everybody, with the two managers who picked them.
 */
export const koenigUndKellerkind: PageBuilder = (input) => {
  const fielded = allFielded(input)
  if (fielded.length < 4) return null

  const sorted = [...fielded].sort((a, b) => b.points - a.points)
  const king = sorted[0]
  const dud = sorted.at(-1)
  if (king === undefined || dud === undefined || king.points === dud.points) {
    return null
  }

  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const kingOwner = managerById.get(king.managerId)
  const dudOwner = managerById.get(dud.managerId)
  const sameOwner = kingOwner !== undefined && kingOwner.id === dudOwner?.id

  return {
    id: 'koenig-und-kellerkind',
    shape: 'duo',
    scope: 'league',
    group: 'squad',
    emoji: '👑',
    tone: 'night',
    priority:
      56 +
      Math.min(14, Math.round((king.points - dud.points) / 30)) +
      (kingOwner?.isViewer === true || dudOwner?.isViewer === true ? 8 : 0),
    spotlight: kingOwner?.isViewer === true || dudOwner?.isViewer === true,
    kicker: 'Bester und schwächster Aufgestellter der Liga',
    title: 'König und Kellerkind',
    left: {
      face: playerFace(king, input, kingOwner?.name),
      figure: { value: king.points, format: 'points', animate: true },
      label: 'König',
      verdict: 'win',
    },
    right: {
      face: playerFace(dud, input, dudOwner?.name),
      figure: { value: dud.points, format: 'points', animate: true },
      label: 'Kellerkind',
      verdict: 'loss',
    },
    middle: `${fmtPoints(king.points - dud.points)} Pkt auseinander`,
    lines: [...topActions(king, 2), ...topActions(dud, 2)],
    note: sameOwner
      ? `Beide standen in derselben Elf. ${kingOwner.name} hat Geschmack — und Pech.`
      : dud.points < 0
        ? `${dud.name} hätte ${dudOwner?.name ?? 'seinem Manager'} mehr gebracht, wäre er zu Hause geblieben.`
        : undefined,
  }
}

/* -------------------------------------------------------------------------- */
/* 23 — Nullnummern                                                           */
/* -------------------------------------------------------------------------- */

/**
 * **Starters who played and came home with nothing** — nought points or
 * fewer. Those their club never used are *Tribünengäste*, not these.
 */
export const nullnummern: PageBuilder = (input) => {
  const rows = activeManagers(input)
    .map((manager) => {
      const zeros = fieldedOf(input, manager.id)
        .filter(isNullnummer)
        .sort((a, b) => a.points - b.points)
      return {
        manager,
        zeros,
        cost: zeros.reduce((sum, player) => sum + player.points, 0),
      }
    })
    .filter((entry) => entry.zeros.length > 0)
    .sort((a, b) => b.zeros.length - a.zeros.length || a.cost - b.cost)
  const worst = rows[0]
  if (worst === undefined) return null

  const total = rows.reduce((sum, entry) => sum + entry.zeros.length, 0)
  if (total < 2) return null
  const max = worst.zeros.length
  const clean = activeManagers(input).length - rows.length

  return {
    id: 'nullnummern',
    shape: 'rank',
    scope: 'league',
    group: 'lineup',
    emoji: '🥚',
    tone: 'rust',
    priority:
      46 + Math.min(14, total * 2) + viewerEdgeOf(rows.map((r) => r.manager)),
    spotlight: worst.manager.isViewer,
    kicker: 'Gespielt — und trotzdem keinen einzigen Punkt geholt',
    title: 'Nullnummern',
    figure: {
      value: total,
      format: 'plain',
      caption: 'Spieler auf dem Platz mit null Punkten oder weniger',
      animate: true,
    },
    rows: rows.map((entry) => ({
      id: entry.manager.id,
      face: managerFace(
        entry.manager,
        entry.zeros.map((player) => player.name).join(', '),
      ),
      value: `${String(entry.zeros.length)}×`,
      ...(entry.cost < 0 ? { secondary: `${fmtPoints(entry.cost)} Pkt` } : {}),
      bar: barOf(entry.zeros.length, max),
      isViewer: entry.manager.isViewer,
      tone: 'negative' as const,
    })),
    note:
      clean > 0
        ? `${String(clean)} ${clean === 1 ? 'Manager kam' : 'Manager kamen'} ohne Nullnummer durch.`
        : 'Jeder hatte mindestens einen dabei. Geteiltes Leid.',
  }
}

/* -------------------------------------------------------------------------- */
/* 24 — Hunderter-Klub                                                        */
/* -------------------------------------------------------------------------- */

/** What it takes to be let in. */
const CLUB_ENTRY = 100

/** **Every fielded player who cleared a hundred**, and whose he was. */
export const hunderterKlub: PageBuilder = (input) => {
  const members = allFielded(input)
    .filter((player) => player.points >= CLUB_ENTRY)
    .sort((a, b) => b.points - a.points)
  if (members.length < 2) return null

  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const max = members[0]?.points ?? CLUB_ENTRY

  const counts = new Map<string, number>()
  for (const player of members) {
    counts.set(player.managerId, (counts.get(player.managerId) ?? 0) + 1)
  }
  const sortedCounts = [...counts.entries()].sort((a, b) => b[1] - a[1])
  const host = sortedCounts[0]
  const hostManager = host === undefined ? undefined : managerById.get(host[0])
  const outside = activeManagers(input).filter(
    (manager) => !counts.has(manager.id),
  )

  return {
    id: 'hunderter-klub',
    shape: 'rank',
    scope: 'league',
    group: 'squad',
    emoji: '💯',
    tone: 'grass',
    priority:
      48 +
      Math.min(12, members.length * 2) +
      (members.some((p) => managerById.get(p.managerId)?.isViewer) ? 6 : 0),
    spotlight: managerById.get(members[0]?.managerId ?? '')?.isViewer === true,
    kicker: `Aufgestellte mit ${String(CLUB_ENTRY)} Punkten oder mehr`,
    title: 'Der Hunderter-Klub',
    figure: {
      value: members.length,
      format: 'plain',
      caption: 'Mitglieder an diesem Spieltag',
      animate: true,
    },
    rows: members.slice(0, 12).map((player) => {
      const owner = managerById.get(player.managerId)
      return {
        id: player.id,
        face: playerFace(player, input, owner?.name),
        value: pointsLabel(player.points),
        bar: barOf(player.points, max),
        isViewer: owner?.isViewer,
        tone: 'positive' as const,
      }
    }),
    note:
      outside.length === 1 && outside[0] !== undefined
        ? `Nur ${outside[0].name} musste draußen bleiben.`
        : host !== undefined && hostManager !== undefined && host[1] >= 2
          ? `${hostManager.name} stellt allein ${String(host[1])} Mitglieder.`
          : outside.length > 0
            ? `${String(outside.length)} Manager mussten draußen bleiben.`
            : undefined,
  }
}

/* -------------------------------------------------------------------------- */

/** A ranking the viewer tops or props up is worth showing them. */
function viewerEdge(rows: readonly { isViewer?: boolean }[]): number {
  const first = rows[0]?.isViewer === true
  const last = rows[rows.length - 1]?.isViewer === true
  if (first || last) return 10
  return rows.some((row) => row.isViewer === true) ? 4 : 0
}

function viewerEdgeOf(managers: readonly ReportManager[]): number {
  return viewerEdge(managers.map((manager) => ({ isViewer: manager.isViewer })))
}

/** Every builder of the ordinary (non-duel) catalogue, in storyline order. */
export const PAGE_BUILDERS: readonly PageBuilder[] = [
  heldUndDepp,
  koenigUndKellerkind,
  hunderterKlub,
  einMannShow,
  bankdrama,
  wasWaereWenn,
  haetteHaette,
  siegVerschenkt,
  plansoll,
  nullnummern,
  lueckenbuesser,
  protzkader,
  kursrakete,
  kursraketeElf,
  schnaeppchen,
  verkauft,
  derEntkam,
  joker,
  suenderkartei,
  chancentod,
  zauberfuesse,
  elfmeterkrimi,
  dieWand,
  vereinsbrille,
  spielDesSpieltags,
  formkurve,
]
