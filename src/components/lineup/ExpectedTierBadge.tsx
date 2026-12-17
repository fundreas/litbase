import { EXPECTED_TIER, type ExpectedTier } from '@/api/models'
import { EXPECTED_TIER_STYLE as TIER_STYLE } from '@/components/lineup/expectedLineup'
import { cn } from '@/lib/cn'

/**
 * The run's confidence in one player, as a filled circle.
 *
 * Glyph *and* colour rather than colour alone: five steps is more than colour
 * can carry on its own, and about 1 in 12 men cannot separate the red from the
 * green.
 *
 * The tooltip names the scale rather than the step — "Gesetzt" on its own does
 * not say what it is a judgement about, and on these screens it is a judgement
 * made by a model rather than by a journalist, which is the part a reader is
 * entitled to know.
 */
export function ExpectedTierBadge({
  tier,
  size = 14,
  /** Draws a contrasting ring, for sitting on a photo or the pitch. */
  onImage = false,
  /** For the legend, where the badge sits next to the very words it means. */
  decorative = false,
  className,
}: {
  tier: ExpectedTier
  size?: number
  onImage?: boolean
  decorative?: boolean
  className?: string
}) {
  const { background, icon: Icon, glyph } = TIER_STYLE[tier]
  const spoken = `Prognose: ${EXPECTED_TIER[tier].label}`

  return (
    <span
      {...(decorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': spoken, title: spoken })}
      style={{
        width: size,
        height: size,
        background,
        // The glyph tracks the circle, so one component serves a 12px row mark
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
          className="stroke-[3]"
          aria-hidden="true"
        />
      )}
    </span>
  )
}
