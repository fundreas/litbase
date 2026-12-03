import { duelResultFrom, type DuelResult } from '@/api/models'
import {
  activeManagers,
  barOf,
  fieldedOf,
  managerFace,
  pointsLabel,
} from '@/lib/dritteHalbzeit/helpers'
import type { PageBuilder } from '@/lib/dritteHalbzeit/pages'
import type {
  RankRow,
  ReportInput,
  ReportManager,
  ReportPlayer,
} from '@/lib/dritteHalbzeit/types'
import { placement, points as fmtPoints } from '@/lib/format'

/**
 * **The pages a duel league gets instead of
 * [*Glückspilz & Pechvogel*](./pages.ts)**, plus the four extra ones Andreas
 * asked for.
 *
 * ## Where the data comes from, and what is unverified
 *
 * Everything here is built out of `/v4/leagues/{id}/ranking?dayNumber=N`,
 * which in a duel league carries `hhoui` (that matchday's opponent), `hhmp`
 * (the duel points it was worth) and `hhpl` (the duel table's position) — see
 * [leagues.md](../../../docs/api/leagues.md#duel-duell-mode). The app already
 * reads all three on the [Duels](../../../docs/pages/duels.md) page, so no
 * request here is new: one matchday's duels come out of the standings call the
 * report makes anyway, and the streak page re-uses the per-matchday standings
 * entries the duel form strip already caches.
 *
 * **These pages have never been seen against a live duel league.** The test
 * league plays none, and the token available while this was built had expired,
 * so the pairing logic is the app's existing, verified one
 * ([`useDuels`](../../api/hooks/useDuels.ts)) and the page shapes on top of it
 * are reasoned from the documented fields. The **result** of a duel is always
 * computed from the two `mdp` values through
 * [`duelResultFrom`](../../api/models.ts) rather than read off `hhmp`, for the
 * same reason the duels page does it: `hhmp` has one unobserved value (a draw
 * is *presumably* `1`), and a comparison of two numbers has none.
 */

/** One pairing of the matchday, resolved. */
interface DuelPair {
  a: ReportManager
  b: ReportManager
  /** `a.points - b.points`, never negative — `a` is the winner or they drew. */
  margin: number
  result: DuelResult
}

/**
 * The matchday's pairings.
 *
 * Built defensively, exactly as [`useDuels`](../../api/hooks/useDuels.ts)
 * builds them: `hhoui` is mutual in every league observed, but a manager is
 * still consumed only once and one whose opponent is missing is dropped rather
 * than paired with a hole.
 */
export function duelsOf(input: ReportInput): DuelPair[] {
  const byId = new Map(input.managers.map((manager) => [manager.id, manager]))
  const paired = new Set<string>()
  const duels: DuelPair[] = []

  for (const manager of input.managers) {
    if (paired.has(manager.id)) continue
    const opponentId = manager.duel?.opponentId
    if (opponentId === undefined || opponentId === manager.id) continue
    const opponent = byId.get(opponentId)
    if (opponent === undefined || paired.has(opponent.id)) continue

    paired.add(manager.id)
    paired.add(opponent.id)

    const [a, b] =
      manager.points >= opponent.points
        ? [manager, opponent]
        : [opponent, manager]
    duels.push({
      a,
      b,
      margin: a.points - b.points,
      result: duelResultFrom(a.points, b.points),
    })
  }

  return duels
}

/** How many of the other managers this one would have beaten on points. */
function beats(
  manager: ReportManager,
  field: readonly ReportManager[],
): number {
  return field.filter(
    (other) => other.id !== manager.id && manager.points > other.points,
  ).length
}

/* -------------------------------------------------------------------------- */
/* Klatsche des Spieltags                                                     */
/* -------------------------------------------------------------------------- */

/** The heaviest defeat of the weekend. */
export const klatsche: PageBuilder = (input) => {
  const duels = duelsOf(input).filter((duel) => duel.result === 'won')
  if (duels.length === 0) return null

  const worst = duels.reduce((high, duel) =>
    duel.margin > high.margin ? duel : high,
  )
  if (worst.margin <= 0) return null

  return {
    id: 'duell-klatsche',
    shape: 'duo',
    scope: 'league',
    tone: 'rust',
    priority:
      70 +
      Math.min(16, Math.round(worst.margin / 40)) +
      (worst.a.isViewer || worst.b.isViewer ? 8 : 0),
    kicker: 'Das deutlichste Duell',
    title: 'Klatsche des Spieltags',
    left: {
      face: managerFace(worst.a),
      figure: { value: worst.a.points, format: 'points', animate: true },
      label: 'Sieger',
      verdict: 'win',
    },
    right: {
      face: managerFace(worst.b),
      figure: { value: worst.b.points, format: 'points', animate: true },
      label: 'Verlierer',
      verdict: 'loss',
    },
    middle: `${fmtPoints(worst.margin)} Pkt Unterschied`,
    lines: [],
  }
}

/* -------------------------------------------------------------------------- */
/* Dominator                                                                  */
/* -------------------------------------------------------------------------- */

/** The manager this matchday's whole field would have lost to. */
export const dominator: PageBuilder = (input) => {
  const field = activeManagers(input)
  if (field.length < 3) return null

  const ranked = [...field].sort(
    (a, b) => beats(b, field) - beats(a, field) || b.points - a.points,
  )
  const top = ranked[0]
  if (top === undefined) return null

  const beaten = beats(top, field)
  if (beaten === 0) return null

  const opponent = input.managers.find(
    (manager) => manager.id === top.duel?.opponentId,
  )
  const sweeps = beaten === field.length - 1

  return {
    id: 'duell-dominator',
    shape: 'stat',
    scope: 'league',
    tone: 'night',
    priority: 64 + (sweeps ? 10 : 0) + (top.isViewer ? 8 : 0),
    kicker: sweeps ? 'Hätte jeden geschlagen' : 'Hätte die meisten geschlagen',
    title: 'Dominator',
    face: managerFace(top, pointsLabel(top.points)),
    figure: {
      value: beaten,
      format: 'plain',
      caption: `von ${String(field.length - 1)} Gegnern geschlagen`,
      animate: true,
    },
    lines:
      opponent === undefined
        ? []
        : [
            {
              label: `Gegen ${opponent.name}`,
              value: `${fmtPoints(top.points - opponent.points)} Pkt Vorsprung`,
              tone: top.points >= opponent.points ? 'positive' : 'negative',
            },
          ],
  }
}

/* -------------------------------------------------------------------------- */
/* Krimi                                                                      */
/* -------------------------------------------------------------------------- */

/** How close is close enough to be a thriller. */
const THRILLER_MARGIN = 25

/**
 * The tightest duel, and the one player who covered the gap.
 *
 * "Decided it" is read as: the winner's **cheapest sufficient** starter — the
 * lowest-scoring player of his eleven whose points still exceed the margin.
 * Taking the highest scorer instead would name the obvious man on every page;
 * this names the one whose absence would actually have flipped the result.
 */
export const krimi: PageBuilder = (input) => {
  const duels = duelsOf(input)
  if (duels.length === 0) return null

  const closest = duels.reduce((low, duel) =>
    duel.margin < low.margin ? duel : low,
  )
  if (closest.margin > THRILLER_MARGIN) return null

  const decider =
    closest.result === 'drawn'
      ? undefined
      : [...fieldedOf(input, closest.a.id)]
          .filter((player) => player.points > closest.margin)
          .sort((left, right) => left.points - right.points)[0]

  return {
    id: 'duell-krimi',
    shape: 'duo',
    scope: 'league',
    tone: 'grass',
    priority:
      66 +
      Math.max(0, THRILLER_MARGIN - closest.margin) / 2 +
      (closest.a.isViewer || closest.b.isViewer ? 8 : 0),
    kicker: 'Das knappste Duell',
    title: closest.result === 'drawn' ? 'Unentschieden' : 'Krimi',
    left: {
      face: managerFace(closest.a),
      figure: { value: closest.a.points, format: 'points', animate: true },
      verdict: closest.result === 'drawn' ? 'draw' : 'win',
    },
    right: {
      face: managerFace(closest.b),
      figure: { value: closest.b.points, format: 'points', animate: true },
      verdict: closest.result === 'drawn' ? 'draw' : 'loss',
    },
    middle:
      closest.margin === 0 ? 'punktgleich' : `${fmtPoints(closest.margin)} Pkt`,
    lines: decidedBy(decider, closest.margin),
  }
}

function decidedBy(player: ReportPlayer | undefined, margin: number) {
  if (player === undefined) return []
  return [
    {
      label: 'Ohne ihn wäre es anders ausgegangen',
      value: `${player.name} · ${pointsLabel(player.points)}`,
    },
    { label: 'Vorsprung', value: `${fmtPoints(margin)} Pkt` },
  ]
}

/* -------------------------------------------------------------------------- */
/* Losglück & Lospech                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Who was carried by the draw, and who was robbed by it.
 *
 * *Losglück* is a win with a score most of the field outscored; *Lospech* a
 * defeat with a score that beat most of the field. Both are measured against
 * **every other manager**, not against the other duels, because the question
 * the phrase asks is "would this score have held up against a different
 * draw" — and the field is the set of opponents that could have been drawn.
 *
 * "Most" is strictly more than half the rest of the field, so a four-manager
 * league needs two and a six-manager league three. Below that the pairing did
 * not decide anything and there is no page.
 */
export const losglueck: PageBuilder = (input) => {
  const duels = duelsOf(input)
  if (duels.length < 2) return null

  const field = activeManagers(input)
  const rows: RankRow[] = []

  for (const duel of duels) {
    if (duel.result === 'drawn') continue
    const luckyCount = field.filter(
      (other) => other.id !== duel.a.id && other.points > duel.a.points,
    ).length
    // A winner more than half the field outscored: the pairing did the work.
    if (luckyCount * 2 > field.length - 1) {
      rows.push({
        id: `lucky-${duel.a.id}`,
        face: managerFace(duel.a, `schlug ${duel.b.name}`),
        value: pointsLabel(duel.a.points),
        secondary: `${String(luckyCount)} Manager waren besser`,
        tone: 'positive',
        isViewer: duel.a.isViewer,
      })
    }
    const unluckyCount = field.filter(
      (other) => other.id !== duel.b.id && duel.b.points > other.points,
    ).length
    if (unluckyCount * 2 > field.length - 1) {
      rows.push({
        id: `unlucky-${duel.b.id}`,
        face: managerFace(duel.b, `verlor gegen ${duel.a.name}`),
        value: pointsLabel(duel.b.points),
        secondary: `hätte ${String(unluckyCount)} geschlagen`,
        tone: 'negative',
        isViewer: duel.b.isViewer,
      })
    }
  }

  if (rows.length === 0) return null

  return {
    id: 'duell-losglueck',
    shape: 'rank',
    scope: 'league',
    tone: 'night',
    priority:
      56 +
      Math.min(12, rows.length * 4) +
      (rows.some((row) => row.isViewer === true) ? 8 : 0),
    kicker: 'Wen die Auslosung gerettet hat',
    title: 'Losglück und Lospech',
    rows,
  }
}

/* -------------------------------------------------------------------------- */
/* Serie                                                                      */
/* -------------------------------------------------------------------------- */

/** The longest runs in the league, as they stand after this matchday. */
export const serie: PageBuilder = (input) => {
  const history = input.duelHistory
  if (history === undefined || history.length < 3) return null

  const ordered = [...history].sort((left, right) => right.day - left.day)
  const rows: Array<RankRow & { length: number }> = []

  for (const manager of input.managers) {
    let kind: DuelResult | undefined
    let run = 0
    for (const day of ordered) {
      const own = day.byManagerId.get(manager.id)
      if (own?.opponentId === undefined) break
      const opponent = day.byManagerId.get(own.opponentId)
      if (opponent === undefined) break
      const result = duelResultFrom(own.points, opponent.points)
      if (kind === undefined) kind = result
      if (result !== kind) break
      run += 1
    }
    if (kind === undefined || kind === 'drawn' || run < 2) continue
    rows.push({
      id: manager.id,
      face: managerFace(manager),
      value: `${String(run)} ${kind === 'won' ? 'Siege' : 'Niederlagen'} in Folge`,
      tone: kind === 'won' ? 'positive' : 'negative',
      isViewer: manager.isViewer,
      length: run,
    })
  }

  if (rows.length === 0) return null
  rows.sort((left, right) => right.length - left.length)
  const max = rows[0]?.length ?? 1

  return {
    id: 'duell-serie',
    shape: 'rank',
    scope: 'league',
    tone: 'grass',
    priority:
      50 +
      Math.min(16, max * 3) +
      (rows.some((row) => row.isViewer === true) ? 6 : 0),
    kicker: `Stand nach dem ${String(input.day)}. Spieltag`,
    title: 'Serien',
    rows: rows.map(({ length, ...row }) => ({
      ...row,
      bar: barOf(length, max),
    })),
  }
}

/* -------------------------------------------------------------------------- */
/* Duell-Tabelle                                                              */
/* -------------------------------------------------------------------------- */

/** What the matchday did to the duel table. */
export const duellTabelle: PageBuilder = (input) => {
  const moved = input.managers.filter(
    (manager) =>
      manager.duel?.placement !== undefined &&
      manager.duel.previousPlacement !== undefined,
  )
  if (moved.length < 2) return null

  moved.sort(
    (left, right) => (left.duel?.placement ?? 0) - (right.duel?.placement ?? 0),
  )
  const biggest = moved.reduce((best, manager) => {
    const change = Math.abs(
      (manager.duel?.previousPlacement ?? 0) - (manager.duel?.placement ?? 0),
    )
    const standing = Math.abs(
      (best.duel?.previousPlacement ?? 0) - (best.duel?.placement ?? 0),
    )
    return change > standing ? manager : best
  })

  return {
    id: 'duell-tabelle',
    shape: 'rank',
    scope: 'league',
    tone: 'lager',
    priority: 48 + (moved.some((manager) => manager.isViewer) ? 6 : 0),
    kicker: 'Duell-Tabelle',
    title: 'Was sich bewegt hat',
    rows: moved.map((manager) => {
      const now = manager.duel?.placement ?? 0
      const before = manager.duel?.previousPlacement ?? now
      const change = before - now
      return {
        id: manager.id,
        face: managerFace(
          manager,
          `${String(manager.duel?.duelPoints ?? 0)} Duellpunkte`,
        ),
        value: placement(now),
        secondary:
          change === 0
            ? 'unverändert'
            : `${placement(before)} → ${placement(now)}`,
        tone:
          change === 0
            ? undefined
            : change > 0
              ? ('positive' as const)
              : ('negative' as const),
        isViewer: manager.isViewer,
      }
    }),
    note:
      biggest.duel?.placement === biggest.duel?.previousPlacement
        ? 'Niemand hat den Platz gewechselt.'
        : `Größter Sprung: ${biggest.name}.`,
  }
}

/** The duel catalogue, in storyline order. */
export const DUEL_PAGE_BUILDERS: readonly PageBuilder[] = [
  klatsche,
  krimi,
  dominator,
  losglueck,
  serie,
  duellTabelle,
]
