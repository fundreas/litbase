import { House, PlaneTakeoff } from 'lucide-react'
import type { ComponentType } from 'react'

import type { TeamFixture } from '@/api/models'
import { cdnUrl } from '@/api/cdn'
import type { CornerMark } from '@/components/player/cornerMarks'
import { cornerBadgeSize } from '@/components/squad/pitchMetrics'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'

/**
 * **A portrait on the grass that also says who he plays**: the circle is cut
 * diagonally, top-right to bottom-left, the player keeps the larger upper-left
 * part and the opponent's crest takes the lower-right wedge.
 *
 * The opponent used to be a crest on the plate's second line, and only on the
 * [kick-off reading](../squad/PitchSubtitle.tsx) — so *who against* was a
 * setting away from the points it explains. Here it is on every reading
 * (Andreas, 2026-12-14), and the plate's second line is one figure and nothing
 * else.
 *
 * ## The geometry
 *
 * - **The cut is off-centre**: the seam runs a fifth of the circle below the
 *   true diagonal, so the player has about two thirds of it. Half and half
 *   (the first cut) took the face down to one eye and a cheek (Andreas,
 *   2026-12-14). The portrait is nudged left and enlarged a touch, which
 *   centres the face in what is his.
 * - **The wedge is the opponent's own colours**: the crest again, enlarged and
 *   blurred until it is only its palette, under a dark wash — so Leipzig's
 *   wedge glows red and Bochum's blue without the app knowing a single club
 *   colour. A flat light ground read as a sticker, and a flat dark one as the
 *   portrait with a line through it. The crest itself wears a thin light halo,
 *   because a dark crest on its own darkened colours would sink.
 * - **The crest sits high in the wedge**, because the name plate rides up over
 *   the lowest 15 % of the portrait and would otherwise eat it.
 * - **Home or away is the lower half of the corner badge.** The top-right
 *   badge repeats the portrait's own cut: the upper-left half is the player's
 *   {@link CornerMark} — will he start — and the lower-right half the house
 *   or the aeroplane, on black. It was a separate black disc on the rim beside
 *   the crest first, which read as something stuck on rather than part of the
 *   portrait (Andreas, 2026-12-14). With no mark to share the badge with, the
 *   house or aeroplane has the whole of it.
 *
 * A player whose club has no match is simply the whole portrait, with his
 * mark alone in the corner: no wedge is the bye.
 */
export function MatchupAvatar({
  src,
  name,
  size,
  fixture,
  mark,
  className,
}: {
  src?: string | null
  name?: string | null
  size: number
  /** His match on the matchday the pitch is about; `undefined` for a bye. */
  fixture: TeamFixture | undefined
  /** Will he start, or did he — the upper half of the corner badge. */
  mark?: CornerMark | undefined
  /** The ring, applied to the circle itself. */
  className?: string
}) {
  if (fixture === undefined) {
    return (
      <span className="relative inline-flex shrink-0 align-middle">
        <Avatar src={src} name={name} size={size} className={className} />
        <CornerBadge avatar={size} mark={mark} venue={undefined} />
      </span>
    )
  }

  const Icon = fixture.isHome ? House : PlaneTakeoff
  const label = `${fixture.isHome ? 'Heimspiel' : 'Auswärtsspiel'} gegen ${fixture.opponentSymbol}`
  const crest = Math.round(size * 0.36)
  const tint = cdnUrl(fixture.opponentImage)

  return (
    <span
      style={{ width: size, height: size }}
      className="relative inline-flex shrink-0 align-middle select-none"
    >
      <span
        className={cn(
          'absolute inset-0 overflow-hidden rounded-full bg-[#1a1f26]',
          className,
        )}
      >
        {tint !== undefined && (
          <img
            src={tint}
            alt=""
            aria-hidden="true"
            draggable={false}
            style={{
              left: size * 0.25,
              top: size * 0.2,
              filter: `blur(${String(size * 0.12)}px) saturate(1.7)`,
            }}
            className="absolute h-full w-full max-w-none scale-[1.6]"
          />
        )}
        <span aria-hidden="true" className="absolute inset-0 bg-black/35" />
        <span
          role="img"
          aria-label={label}
          title={label}
          style={{
            width: crest,
            height: crest,
            left: size * 0.75 - crest / 2,
            top: size * 0.66 - crest / 2,
            filter: `drop-shadow(0 0 ${String(Math.max(1, size * 0.03))}px rgb(255 255 255 / 0.9)) drop-shadow(0 1px 1px rgb(0 0 0 / 0.5))`,
          }}
          className="absolute flex"
        >
          <Avatar
            src={fixture.opponentImage}
            name={fixture.opponentSymbol}
            size={crest}
            square
            className="rounded-none bg-transparent"
          />
        </span>
        <span className="absolute inset-0 bg-surface-2 [clip-path:polygon(0_0,100%_0,100%_20%,20%_100%,0_100%)]">
          <Avatar
            src={src}
            name={name}
            size={size}
            fill
            className="h-full w-full -translate-x-[7%] scale-[1.08]"
          />
        </span>
        {/* The seam: a `to bottom right` gradient's midline *is* the other
            diagonal, so a hairline at 60 % lands exactly on the shifted cut. */}
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_bottom_right,transparent_calc(60%-0.8px),rgb(255_255_255/0.9)_calc(60%-0.8px),rgb(255_255_255/0.9)_calc(60%+0.8px),transparent_calc(60%+0.8px))]"
        />
      </span>
      <CornerBadge avatar={size} mark={mark} venue={{ icon: Icon, label }} />
    </span>
  )
}

/** The hairline along a badge's own diagonal — the portrait's seam, in small. */
const BADGE_SEAM =
  'bg-[linear-gradient(to_bottom_right,transparent_calc(50%-0.6px),rgb(255_255_255/0.9)_calc(50%-0.6px),rgb(255_255_255/0.9)_calc(50%+0.6px),transparent_calc(50%+0.6px))]'

function MarkGlyph({ mark, size }: { mark: CornerMark; size: number }) {
  const Icon = mark.icon
  return Icon === undefined ? (
    <span
      aria-hidden="true"
      style={{ fontSize: Math.round(size * 1.15) }}
      className="leading-none font-bold"
    >
      {mark.glyph}
    </span>
  ) : (
    <Icon size={size} className="shrink-0 stroke-[3.5]" />
  )
}

/**
 * The top-right badge: the player's mark, the venue, or — cut along the same
 * diagonal as the portrait — both. Pulled slightly outside the circle so it
 * clears the portrait's own curve. Nothing at all where there is neither.
 */
function CornerBadge({
  avatar,
  mark,
  venue,
}: {
  avatar: number
  mark: CornerMark | undefined
  venue:
    | { icon: ComponentType<{ size?: number | string }>; label: string }
    | undefined
}) {
  if (mark === undefined && venue === undefined) return null

  const base = cornerBadgeSize(avatar)
  const label = [mark?.label, venue?.label].filter(Boolean).join(' · ')
  const shell =
    'absolute flex items-center justify-center overflow-hidden rounded-full ring-2 ring-white/85'

  if (mark === undefined || venue === undefined) {
    const VenueIcon = venue?.icon
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        style={{ width: base, height: base, background: mark?.background }}
        className={cn(
          shell,
          '-top-0.5 -right-0.5',
          mark === undefined ? 'bg-[#0b0e12] text-white' : mark.className,
        )}
      >
        {mark !== undefined ? (
          <MarkGlyph mark={mark} size={Math.round(base * 0.62)} />
        ) : (
          VenueIcon !== undefined && (
            <VenueIcon size={Math.round(base * 0.62)} />
          )
        )}
      </span>
    )
  }

  /* Two glyphs need more room than one, so the shared badge is a third
     larger — each half then holds its glyph at about the size a 13px badge
     gives a single one. */
  const size = Math.round(base * 1.35)
  const glyph = Math.round(size * 0.4)
  const inset = Math.round(size * 0.11)
  const VenueIcon = venue.icon

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      style={{ width: size, height: size }}
      className={cn(shell, '-top-1 -right-1 bg-[#0b0e12] text-white')}
    >
      <span
        style={{ background: mark.background }}
        className={cn(
          'absolute inset-0 [clip-path:polygon(0_0,100%_0,0_100%)]',
          mark.className,
        )}
      >
        <span
          style={{ left: inset, top: inset, width: glyph, height: glyph }}
          className="absolute flex items-center justify-center"
        >
          <MarkGlyph mark={mark} size={glyph} />
        </span>
      </span>
      <span
        style={{ right: inset, bottom: inset, width: glyph, height: glyph }}
        className="absolute flex items-center justify-center"
      >
        <VenueIcon size={glyph} />
      </span>
      <span aria-hidden="true" className={cn('absolute inset-0', BADGE_SEAM)} />
    </span>
  )
}
