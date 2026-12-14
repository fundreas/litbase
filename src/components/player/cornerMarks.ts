import {
  Armchair,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Shirt,
  Star,
  X,
} from 'lucide-react'
import type { ComponentType } from 'react'

import {
  isBeforeKickoff,
  MATCH_PART_LABEL,
  matchPartOf,
  START_PROBABILITY,
  TEAM_SHEET_ROLE_LABEL,
  type DuelPlayer,
  type MatchInvolvement,
  type MatchPart,
  type StartProbability,
  type TeamSheetRole,
} from '@/api/models'

/**
 * **What a portrait's top-right corner says about the player himself** — the
 * [start probability](../squad/StartProbabilityBadge.tsx) before a team sheet
 * exists, the [club's sheet](./TeamSheetMark.tsx) once it does. Colour, glyph
 * and the words for a screen reader; [`MatchupAvatar`](./MatchupAvatar.tsx) draws it.
 */
export interface CornerMark {
  label: string
  /** A CSS colour, for the marks whose ground is not a theme token. */
  background?: string
  /** Ground and ink as classes, for the ones that are. */
  className?: string
  icon?: ComponentType<{ size?: number | string; className?: string }>
  glyph?: string
  /** A unit set quietly behind the glyph — the `′` of `67′`. */
  suffix?: string
  /** Draw a pulsing dot in the ink colour instead of a glyph — *live*. */
  isDot?: boolean
}

/**
 * How each tier is drawn.
 *
 * The glyphs mirror the ones Ligainsider draws inside its own team poster, so
 * anyone who has seen the official app reads these without a legend. Two of the
 * five are text rather than icons on purpose: lucide's `HelpCircle` and
 * `AlertCircle` carry their own ring, which inside this badge's circle turns
 * into two concentric rings and mush at 12px. A bare `?` and `!` stay crisp at
 * any size.
 *
 * Colours are literals rather than theme tokens because this is a five-step
 * scale, and the palette has no blue and only one green. Tying "certain" to
 * `accent` would also make it compete with every actionable control on the
 * page, which is the opposite of what a passive indicator should do.
 */
export const TIER_STYLE: Record<
  StartProbability,
  {
    background: string
    icon?: ComponentType<{ size?: number | string; className?: string }>
    glyph?: string
  }
> = {
  1: { background: 'oklch(0.62 0.17 255)', icon: Star },
  2: { background: 'oklch(0.62 0.16 150)', icon: Check },
  3: { background: 'oklch(0.68 0.17 62)', glyph: '?' },
  4: { background: 'oklch(0.58 0.20 25)', glyph: '!' },
  // Ligainsider's is a flat black; lifted just off it so the badge still has
  // an edge against the dark surface of a squad row.
  5: { background: 'oklch(0.28 0.012 260)', icon: X },
}

/**
 * How each of the three answers is drawn.
 *
 * A glyph **and** a colour, for the reason the
 * [probability badge](../squad/StartProbabilityBadge.tsx) states: colour alone
 * cannot carry a scale, and about one man in twelve cannot separate this red
 * from this green. The glyph is the signal.
 *
 * The check is the same mark Ligainsider draws for a player who is in, the
 * armchair is the app's own bench mark, and the cross is what tier 5 of the
 * probability scale already uses for a player who is out — so all three are
 * read before they are learnt.
 */
export const ROLE_STYLE: Record<
  TeamSheetRole,
  {
    icon: ComponentType<{ size?: number | string; className?: string }>
    className: string
  }
> = {
  starting: { icon: Check, className: 'bg-positive text-canvas' },
  bench: { icon: Armchair, className: 'bg-muted text-canvas' },
  out: { icon: X, className: 'bg-negative text-white' },
}

/**
 * The start-probability tier as a {@link CornerMark} — one table behind it
 * and behind [`StartProbabilityBadge`](../squad/StartProbabilityBadge.tsx), so
 * the two cannot drift into two notations.
 */
export function startProbabilityMark(tier: StartProbability): CornerMark {
  const { background, icon, glyph } = TIER_STYLE[tier]
  return {
    label: `Startelf: ${START_PROBABILITY[tier].label}`,
    background,
    className: 'text-white',
    icon,
    glyph,
  }
}

/** The club's team-sheet role as a {@link CornerMark}, likewise. */
export function teamSheetMark(role: TeamSheetRole): CornerMark {
  const { icon, className } = ROLE_STYLE[role]
  return {
    label: `Vereinsaufstellung: ${TEAM_SHEET_ROLE_LABEL[role]}`,
    className,
    icon,
  }
}

/** The minutes tile's ground, glyph and unit — `67′`, or a dash. */
function minutesInk(minutes: number | undefined) {
  return minutes === undefined
    ? { className: 'bg-white/20 text-white', glyph: '–' }
    : {
        className: 'bg-white/20 text-white',
        glyph: String(minutes),
        suffix: '′',
      }
}

const X_MARK = { icon: X, className: 'bg-negative text-white' }
const BENCH_MARK = { icon: Armchair, className: 'bg-muted text-canvas' }

/**
 * A player's part in a match as a mark — and it is drawn **two ways**,
 * because the question changes at the final whistle (Andreas, 2026-12-14).
 *
 * **While the match runs: is he on the pitch right now.** A pulsing green dot
 * for a player who is; the armchair for a substitute still waiting; a red
 * arrow out for one who has been taken off; a cross for one not in the squad.
 *
 * **Once it is over: how much of it did he play** — the minutes, written the
 * way a match report writes them, `67′`. A bare `67` under a portrait read as
 * a score or a shirt number; the prime is the one character that says
 * *minutes* to anyone who has read a line-up, and the only unit narrow
 * enough for the sliver of tile that clears the portrait.
 * The armchair stays for a substitute who was never used, and the cross for
 * one who was not there: a `0` would say less than either.
 */
export function matchPartMark(involvement: MatchInvolvement): CornerMark {
  const { part, minutes, isOver } = involvement
  const label = MATCH_PART_LABEL[part]

  if (part === 'notInSquad') return { label, ...X_MARK }
  if (part === 'benched') return { label, ...BENCH_MARK }

  if (isOver) {
    return {
      label:
        minutes === undefined
          ? label
          : `${String(minutes)} Minuten gespielt — ${label}`,
      ...minutesInk(minutes),
    }
  }

  return part === 'started' || part === 'substitutedIn'
    ? {
        label: `auf dem Platz — ${label}`,
        className: 'text-positive',
        isDot: true,
      }
    : { label, icon: ArrowLeft, className: 'bg-negative text-white' }
}

/**
 * **How he came to be in the match**, as a mark of its own — for the pitch
 * that has a tile to spare for it, the [match's](../matchday/MatchLineupTab.tsx):
 * a shirt for the starting eleven (the letters `S11` do not fit: the lower
 * tile clears the portrait by about 12px, and the `S` went under the rim),
 * the [swap mark's](./statGlyphs.tsx) arrows for a
 * substitution (right on, left off, both for both), the armchair for an
 * unused substitute and a cross for a player in neither list.
 */
const ROLE_STYLE_BY_PART: Record<
  MatchPart,
  Pick<CornerMark, 'icon' | 'glyph' | 'className'>
> = {
  started: { icon: Shirt, className: 'text-white' },
  substitutedOff: { icon: ArrowLeft, className: 'bg-negative text-white' },
  substitutedIn: { icon: ArrowRight, className: 'bg-positive text-canvas' },
  substitutedInAndOff: {
    icon: ArrowLeftRight,
    className: 'bg-warning text-canvas',
  },
  benched: BENCH_MARK,
  notInSquad: X_MARK,
}

export function matchRoleMark(part: MatchPart): CornerMark {
  return { label: MATCH_PART_LABEL[part], ...ROLE_STYLE_BY_PART[part] }
}

/**
 * **The other half, beside {@link matchRoleMark}**: while the match runs, the
 * pulsing dot for a player who is on the pitch right now; once it is over,
 * the minutes he played. `undefined` where there is nothing to add to the
 * role — a substitute who has not come on, a player already taken off while
 * the match is still running.
 */
export function matchPresenceMark(
  involvement: MatchInvolvement,
): CornerMark | undefined {
  const { part, minutes, isOver } = involvement
  if (isOver) {
    return minutes === undefined
      ? undefined
      : {
          label: `${String(minutes)} Minuten gespielt`,
          ...minutesInk(minutes),
        }
  }
  return part === 'started' || part === 'substitutedIn'
    ? { label: 'auf dem Platz', className: 'text-positive', isDot: true }
    : undefined
}

/**
 * **The one mark a matchday portrait wears**, whichever of the three is the
 * best answer at that moment to *does he play*:
 *
 *  1. once his match has kicked off, **his part in it** — on the pitch, on
 *     the bench or off while it runs, the minutes he played once it is over
 *     ({@link matchPartMark});
 *  2. before that, the **club's team sheet**, in the hour it exists;
 *  3. and before *that*, Kickbase's **start probability**.
 *
 * Each is the previous one made fact, which is why they share the tile and
 * most of the notation: a green check is *in the eleven* on the sheet and
 * still is once the match is over.
 */
export function matchdayMark(
  player: Pick<DuelPlayer, 'id' | 'points' | 'fixture' | 'live' | 'sheet'>,
  startProbability?: StartProbability,
): CornerMark | undefined {
  const isUpcoming = isBeforeKickoff(player)
  if (!isUpcoming) {
    const involvement = matchPartOf(player.live, player.id)
    if (involvement !== undefined) return matchPartMark(involvement)
  }
  if (player.sheet !== undefined) return teamSheetMark(player.sheet)
  if (startProbability !== undefined && isUpcoming) {
    return startProbabilityMark(startProbability)
  }
  return undefined
}
