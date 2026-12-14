import { House, PlaneTakeoff } from 'lucide-react'

import type { TeamFixture } from '@/api/models'
import { cdnUrl } from '@/api/cdn'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'

/** The home-or-away chip, as a share of the portrait — clamped to stay legible. */
function chipSize(avatar: number): number {
  return Math.min(18, Math.max(10, Math.round(avatar * 0.26)))
}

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
 * - **Home or away is a chip on the rim where the wedge meets it** — the house and the
 *   aeroplane the [fixture badge](../squad/FixtureBadge.tsx) wears, on the
 *   same black disc as the pitch's other corner marks. Both top corners are
 *   spoken for (status, team sheet, start probability) and the bottom belongs
 *   to the plate.
 *
 * A player whose club has no match is simply the whole portrait: no wedge is
 * the bye.
 */
export function MatchupAvatar({
  src,
  name,
  size,
  fixture,
  className,
}: {
  src?: string | null
  name?: string | null
  size: number
  /** His match on the matchday the pitch is about; `undefined` for a bye. */
  fixture: TeamFixture | undefined
  /** The ring, applied to the circle itself. */
  className?: string
}) {
  if (fixture === undefined) {
    return <Avatar src={src} name={name} size={size} className={className} />
  }

  const Icon = fixture.isHome ? House : PlaneTakeoff
  const label = `${fixture.isHome ? 'Heimspiel' : 'Auswärtsspiel'} gegen ${fixture.opponentSymbol}`
  const crest = Math.round(size * 0.36)
  const tint = cdnUrl(fixture.opponentImage)
  const chip = chipSize(size)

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
      <span
        aria-hidden="true"
        style={{
          width: chip,
          height: chip,
          left: size * 0.97 - chip / 2,
          top: size * 0.56 - chip / 2,
        }}
        className="absolute flex items-center justify-center rounded-full bg-black/85 text-white"
      >
        <Icon size={Math.round(chip * 0.7)} className="shrink-0" />
      </span>
    </span>
  )
}
