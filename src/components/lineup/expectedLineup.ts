import { Armchair, Check, Star, X } from 'lucide-react'
import type { ComponentType } from 'react'

import {
  EXPECTED_STATUS_LABEL,
  EXPECTED_TIER,
  type ExpectedPlayer,
  type ExpectedStatus,
  type ExpectedTier,
} from '@/api/models'
import { PLAYER_AVAILABILITY } from '@/api/types'
import type { CornerMark } from '@/components/player/cornerMarks'

/**
 * The run's own status word as Kickbase's `st` code, so the predicted sheets
 * can wear the **same availability mark as every other screen**: the red cross
 * and the red card of
 * [`PlayerStatusBadge`](../squad/PlayerStatusBadge.tsx).
 *
 * `fit` and `unknown` map to nothing, which is what the badge renders for
 * `FIT` anyway — the two are different claims about why there is no mark, and
 * neither is a claim worth a glyph.
 *
 * `absent` takes the plain cross rather than a mark of its own: the file uses
 * it for "not available", without saying why, and three shades of red disc is
 * a legend nobody reads. The tooltip carries the actual word.
 */
export function expectedStatusCode(status: ExpectedStatus | undefined): number {
  switch (status) {
    case 'injured':
    case 'absent':
      return PLAYER_AVAILABILITY.INJURED
    case 'questionable':
      return PLAYER_AVAILABILITY.DOUBTFUL
    case 'rehab':
      return PLAYER_AVAILABILITY.BUILDING_UP
    case 'suspended':
      return PLAYER_AVAILABILITY.SUSPENDED
    default:
      return PLAYER_AVAILABILITY.FIT
  }
}

/**
 * **What a predicted portrait's plate carries**: how likely he is to start, or
 * what he is expected to score. The match page's predicted pitch switches
 * between the two; everywhere else draws the chance.
 */
export type ExpectedFigure = 'chance' | 'points'

/** `78 %` — German spacing, as everywhere else in the app a share is printed. */
export function chance(value: number | undefined): string {
  return value === undefined ? '–' : `${String(Math.round(value * 100))} %`
}

/**
 * The ring around a portrait, by tier.
 *
 * Quieter than the badge in the corner and saying the same thing, which is the
 * point: at a glance the eleven separates into the players the run is sure of
 * and the ones it is guessing at, without anybody reading a single glyph.
 */
export const TIER_RING_CLASS: Record<ExpectedTier, string> = {
  sure: 'ring-white/80',
  likely: 'ring-white/55',
  coin_flip: 'ring-warning/80',
  bench: 'ring-white/25',
  out: 'ring-white/15',
}

/**
 * Everything a predicted portrait shows and everything it cannot: who he is,
 * how sure the run is, what it expects of him, and why he might not play.
 *
 * The tooltip *and* the accessible name, as on the
 * [match pitch](../matchday/MatchLineupTab.tsx) — a portrait is a photograph,
 * a name and a percentage, and this is the reader who is asking for the rest.
 */
export function expectedPlayerLabel(player: ExpectedPlayer): string {
  const parts = [
    `${player.name}: ${EXPECTED_TIER[player.tier].label}`,
    `Startelf ${chance(player.startChance)}`,
  ]

  if (player.playChance !== undefined) {
    parts.push(`Einsatz ${chance(player.playChance)}`)
  }
  if (player.expected !== undefined) {
    parts.push(`${String(player.expected)} erwartete Punkte`)
  }
  if (player.status !== undefined && player.status !== 'fit') {
    parts.push(EXPECTED_STATUS_LABEL[player.status])
  }
  if (player.replaces !== undefined) {
    parts.push(`käme voraussichtlich für ${player.replaces.name}`)
  }

  return parts.join(' · ')
}

/**
 * How each tier is drawn.
 *
 * The same vocabulary as
 * [`StartProbabilityBadge`](../squad/StartProbabilityBadge.tsx) — a filled
 * circle, a glyph, a colour — because the two scales answer the same question
 * and a reader meeting both on the club page should not have to learn two
 * visual languages for it. The glyphs then differ where the claims differ:
 * `bench` gets a chair rather than Ligainsider's `!`, since "expected in the
 * squad, not in the eleven" is a *place*, not a doubt.
 *
 * Colours are literals rather than theme tokens for the reason that file gives
 * at length: this is a five-step scale, and the palette has no blue and only
 * one green.
 */
export const EXPECTED_TIER_STYLE: Record<
  ExpectedTier,
  {
    background: string
    icon?: ComponentType<{ size?: number | string; className?: string }>
    glyph?: string
  }
> = {
  sure: { background: 'oklch(0.62 0.17 255)', icon: Star },
  likely: { background: 'oklch(0.62 0.16 150)', icon: Check },
  coin_flip: { background: 'oklch(0.68 0.17 62)', glyph: '?' },
  bench: { background: 'oklch(0.58 0.20 25)', icon: Armchair },
  out: { background: 'oklch(0.28 0.012 260)', icon: X },
}

/**
 * The tier as the upper tile of the [wing](../player/MatchupAvatar.tsx) behind
 * a predicted portrait — the same colour and glyph as
 * [`ExpectedTierBadge`](./ExpectedTierBadge.tsx), so the two cannot drift.
 */
export function expectedTierMark(tier: ExpectedTier): CornerMark {
  const { background, icon, glyph } = EXPECTED_TIER_STYLE[tier]
  return {
    label: `Prognose: ${EXPECTED_TIER[tier].label}`,
    background,
    className: 'text-white',
    icon,
    glyph,
  }
}

/**
 * The start chance as the wing's lower tile — `78` with a quiet `%`, the way
 * the minutes tile writes `67′`. A dash where the file has no figure.
 */
export function startChanceMark(value: number | undefined): CornerMark {
  return value === undefined
    ? {
        label: 'Startelf-Chance unbekannt',
        className: 'bg-white/20 text-white',
        glyph: '–',
      }
    : {
        label: `Startelf ${chance(value)}`,
        className: 'bg-white/20 text-white',
        glyph: String(Math.round(value * 100)),
        suffix: '%',
      }
}
