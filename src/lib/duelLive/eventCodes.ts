import { MATCH_EVENT, type PlayerCenterEvent } from '@/api/types'

/**
 * **What a player-centre entry *is***, read off its codes and never off its
 * name.
 *
 * A `PlayerCenterEvent` carries two scales at once: `eti` on the big
 * [`/v4/live/eventtypes`](../../../docs/api/codes.md#the-other-event-scale)
 * catalogue, and — on the handful of entries that are also a *match* event —
 * `ke` on the small scale the match feed uses. Probed on 2026-12-11 against
 * five players of matchday 12 (see
 * [docs/api/players.md](../../../docs/api/players.md)), `ke` rides along on
 * far more than the structural entries it was documented for:
 *
 * | `ke` | `eti` seen | What |
 * | ---- | ---------- | ---- |
 * | `1` | `4288`, `4294`, `4291` | Goal (per position) |
 * | `2` | `4168` | Own goal |
 * | `4` | `4234` | Yellow card |
 * | `7` | `4174` | Penalty saved |
 * | `8` | `-1` | Substituted on, `p: 0` |
 * | `9` | `-2` | Substituted off, `p: 0` |
 * | `13` | `-12` | Full time, `p: 0`, **the same `ei` on every player of the match** |
 *
 * So `ke` is the primary test: it is one small, stable scale where `eti`
 * repeats every concept per position and per game mode. The `eti` sets below
 * are the fallback for the three things `ke` was not seen on — an assist and a
 * red card, both on the small scale but unobserved here, and a missed penalty
 * and a goal conceded, which have no `ke` code at all. They are every id the
 * catalogue lists under that concept, all game modes included, shoot-outs
 * excluded; the catalogue's titles are localised and move, its ids do not.
 */

/** The events that get a highlighted row. */
export type HighlightKind =
  | 'goal'
  | 'ownGoal'
  | 'assist'
  | 'secondYellow'
  | 'redCard'
  | 'penaltySaved'
  | 'penaltyMissed'

const HIGHLIGHT_BY_KE: Record<number, HighlightKind> = {
  [MATCH_EVENT.GOAL]: 'goal',
  [MATCH_EVENT.OWN_GOAL]: 'ownGoal',
  [MATCH_EVENT.ASSIST]: 'assist',
  [MATCH_EVENT.SECOND_YELLOW]: 'secondYellow',
  [MATCH_EVENT.RED_CARD]: 'redCard',
  [MATCH_EVENT.PENALTY_SAVED]: 'penaltySaved',
}

/** *Assist (GK…Striker)*, *Goal Set up (…)*, *Assist* and its mode variants. */
const ASSIST_ETI = new Set([
  177, 178, 179, 180, 181, 182, 183, 184, 186, 187, 1752, 1824, 2643, 2651,
  3435, 3436, 3437, 3438, 3444, 3858, 3910, 3945, 3952, 4297, 4300, 4303, 4306,
])

/** *Red Card*, every game mode. The *Fairplay* variants are not a dismissal. */
const RED_CARD_ETI = new Set([136, 1801, 3397, 3889, 4183])

/** *Penalty missed*, every game mode, shoot-outs excluded. */
const PENALTY_MISSED_ETI = new Set([
  88, 89, 90, 1756, 2645, 2653, 3352, 3353, 3354, 3861, 3947, 3954, 4048, 4051,
  4054,
])

/**
 * *Goal conceded*, every game mode. Observed at `−5` on a keeper and a
 * defender, at **the scorer's minute exactly** — which is what pairs it with
 * the goal into one double-edged row.
 */
const GOAL_CONCEDED_ETI = new Set([
  160, 169, 171, 1823, 1832, 1834, 2787, 3419, 3428, 3430, 3909, 3917, 3919,
  3961, 4249, 4276, 4282,
])

/** `eti` of the structural entries, for payloads that drop the `ke`. */
const ETI_SUBSTITUTED_IN = -1
const ETI_SUBSTITUTED_OFF = -2
const ETI_FULL_TIME = -12
/** `ke` 13 — the band the match-level codes sit on, see Codes. */
const KE_FULL_TIME = 13

export function highlightOf(
  event: PlayerCenterEvent,
): HighlightKind | undefined {
  if (event.ke !== undefined && HIGHLIGHT_BY_KE[event.ke] !== undefined) {
    return HIGHLIGHT_BY_KE[event.ke]
  }
  if (event.eti === undefined) return undefined
  if (ASSIST_ETI.has(event.eti)) return 'assist'
  if (RED_CARD_ETI.has(event.eti)) return 'redCard'
  if (PENALTY_MISSED_ETI.has(event.eti)) return 'penaltyMissed'
  return undefined
}

export function isGoalConceded(event: PlayerCenterEvent): boolean {
  return event.eti !== undefined && GOAL_CONCEDED_ETI.has(event.eti)
}

/** A substitution, and which way — or `undefined` for anything else. */
export function substitutionOf(
  event: PlayerCenterEvent,
): 'in' | 'out' | undefined {
  if (
    event.ke === MATCH_EVENT.SUBSTITUTED_IN ||
    event.eti === ETI_SUBSTITUTED_IN
  ) {
    return 'in'
  }
  if (
    event.ke === MATCH_EVENT.SUBSTITUTED_OFF ||
    event.eti === ETI_SUBSTITUTED_OFF
  ) {
    return 'out'
  }
  return undefined
}

export function isFullTime(event: PlayerCenterEvent): boolean {
  return event.ke === KE_FULL_TIME || event.eti === ETI_FULL_TIME
}

/**
 * **When Kickbase decided an entry** — `att` on the wire.
 *
 *  - `'action'` — credited as it happened. The overwhelming majority.
 *  - `'revised'` — decided during or after the match, about a moment *in* it.
 *  - `'fulltime'` — awarded at the whistle: the playing-time bonus, the result
 *    bonus. Its `mt` is the whistle's, not a minute of play.
 *
 * Open rather than exhaustive: an unknown value reads as an ordinary action,
 * which is wrong in a small way rather than a large one. Shared with the
 * [breakdown](../../api/hooks/usePlayerMatchEvents.ts), which partitions on it.
 */
export type EventPhase = 'action' | 'revised' | 'fulltime'

export function eventPhase(att: number | undefined): EventPhase {
  if (att === 2) return 'fulltime'
  if (att === 1 || att === 3) return 'revised'
  return 'action'
}

/** The catalogue's name, or the code it could not resolve. */
export function eventName(
  event: PlayerCenterEvent,
  names: Map<number, string> | undefined,
): string {
  if (event.eti === undefined) return 'Unbekannte Aktion'
  return names?.get(event.eti) ?? `Aktion ${String(event.eti)}`
}
