import { START_PROBABILITY, type StartProbability } from '@/api/models'
import { TIER_STYLE } from '@/components/player/cornerMarks'
import { cn } from '@/lib/cn'

/**
 * The lineup-probability tier as a filled circle.
 *
 * Deliberately glyph-*and*-colour rather than colour alone: five steps is more
 * than colour can carry on its own, and about 1 in 12 men cannot separate the
 * red from the green. The glyph is the signal; the colour reinforces it.
 */
export function StartProbabilityBadge({
  tier,
  size = 14,
  /** Draws a contrasting ring, for sitting on a photo or the pitch. */
  onImage = false,
  /** For the legend, where the badge sits next to the very words it means. */
  decorative = false,
  className,
}: {
  tier: StartProbability
  size?: number
  onImage?: boolean
  decorative?: boolean
  className?: string
}) {
  const { label } = START_PROBABILITY[tier]
  const { background, icon: Icon, glyph } = TIER_STYLE[tier]

  // The tooltip is the whole explanation on the squad list, where the label no
  // longer rides alongside — so it names the scale, not just the tier. "Sicher
  // dabei" on its own does not say what it is a judgement about.
  const spoken = `Startelf: ${label}`

  return (
    <span
      {...(decorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': spoken, title: spoken })}
      style={{
        width: size,
        height: size,
        background,
        // The glyph tracks the circle so one component serves a 12px row mark
        // and a 22px badge on a 96px pitch portrait.
        fontSize: Math.round(size * 0.72),
      }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full',
        'leading-none font-bold text-white',
        onImage && 'ring-2 ring-white/85',
        className,
      )}
    >
      {Icon === undefined ? (
        <span aria-hidden="true">{glyph}</span>
      ) : (
        <Icon
          size={Math.round(size * 0.62)}
          className="stroke-[3.5]"
          aria-hidden="true"
        />
      )}
    </span>
  )
}

/**
 * The badge parked in the corner of a player portrait.
 *
 * **Top-right**, the most visible corner of a round portrait against a busy
 * pitch — a badge at the bottom competes with the name plate riding up over
 * the portrait's lower edge. The availability dot, which used to sit here, has
 * moved to the top-left to make room. The wrapper must be `relative`.
 */
export function StartProbabilityCorner({
  tier,
  size,
}: {
  tier: StartProbability
  size: number
}) {
  return (
    <StartProbabilityBadge
      tier={tier}
      size={size}
      onImage
      // Pulled slightly outside the circle so it clears the portrait's own
      // curve — at the tangent a corner badge looks half-swallowed.
      className="absolute -top-0.5 -right-0.5"
    />
  )
}
