import {
  Armchair,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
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

/**
 * A {@link MatchPart} as a mark — the same greens, greys and reds the team
 * sheet's roles use for the same facts, and the arrows the
 * [swap mark](./statGlyphs.tsx) uses for a substitution: right for on, left
 * for off.
 */
const PART_STYLE: Record<
  MatchPart,
  { icon: NonNullable<CornerMark['icon']>; className: string }
> = {
  started: { icon: Check, className: 'bg-positive text-canvas' },
  substitutedOff: { icon: ArrowLeft, className: 'bg-negative text-white' },
  substitutedIn: { icon: ArrowRight, className: 'bg-positive text-canvas' },
  substitutedInAndOff: {
    icon: ArrowLeftRight,
    className: 'bg-warning text-canvas',
  },
  benched: { icon: Armchair, className: 'bg-muted text-canvas' },
  notInSquad: { icon: X, className: 'bg-negative text-white' },
}

export function matchPartMark(part: MatchPart): CornerMark {
  return { label: MATCH_PART_LABEL[part], ...PART_STYLE[part] }
}

/**
 * **The one mark a matchday portrait wears**, whichever of the three is the
 * best answer at that moment to *does he play*:
 *
 *  1. once his match has kicked off, **what part he took in it** — started,
 *     came on, went off, sat on the bench — as far as the match's own payload
 *     says;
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
    const part = matchPartOf(player.live, player.id)
    if (part !== undefined) return matchPartMark(part)
  }
  if (player.sheet !== undefined) return teamSheetMark(player.sheet)
  if (startProbability !== undefined && isUpcoming) {
    return startProbabilityMark(startProbability)
  }
  return undefined
}
