import { House, PlaneTakeoff } from 'lucide-react'

import type { TeamFixture } from '@/api/models'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'

/** The home-or-away chip, as a share of the portrait — clamped to stay legible. */
function chipSize(avatar: number): number {
  return Math.min(18, Math.max(10, Math.round(avatar * 0.26)))
}

/**
 * **A portrait on the grass that also says who he plays**: the circle is cut
 * along the diagonal from its top-right to its bottom-left, the player keeps
 * the upper-left half and the opponent's crest takes the lower-right one.
 *
 * The opponent used to be a crest on the plate's second line, and only on the
 * [kick-off reading](../squad/PitchSubtitle.tsx) — so *who against* was a
 * setting away from the points it explains. Here it is on every reading
 * (Andreas, 2026-12-14), and the plate's second line is one figure and nothing
 * else.
 *
 * ## The geometry
 *
 * - **The player is nudged up and to the left, and enlarged a little.** A
 *   Kickbase portrait has the face dead centre, which is exactly where the
 *   seam runs; moved by an eighth of the circle the whole face clears it.
 * - **The crest's half is light**, whatever the theme. Crests are drawn for
 *   white paper, and a dark wedge beside a dark portrait read as one object
 *   with a line through it rather than as two halves.
 * - **The crest sits above the wedge's centre**, because the name plate rides
 *   up over the lowest 15 % of the portrait and would otherwise eat it.
 * - **Home or away is a chip on the rim at three o'clock** — the house and the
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
  const crest = Math.round(size * 0.5)
  const chip = chipSize(size)

  return (
    <span
      style={{ width: size, height: size }}
      className="relative inline-flex shrink-0 align-middle select-none"
    >
      <span
        className={cn(
          'absolute inset-0 overflow-hidden rounded-full bg-[#e9edf1]',
          className,
        )}
      >
        <span
          role="img"
          aria-label={label}
          title={label}
          style={{
            width: crest,
            height: crest,
            left: size * 0.7 - crest / 2,
            top: size * 0.61 - crest / 2,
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
        <span className="absolute inset-0 bg-surface-2 [clip-path:polygon(0_0,100%_0,0_100%)]">
          <Avatar
            src={src}
            name={name}
            size={size}
            fill
            className="h-full w-full -translate-x-[12%] -translate-y-[2%] scale-[1.15]"
          />
        </span>
        {/* The seam: a `to bottom right` gradient's midline *is* the other
            diagonal, so a hairline at 50 % lands exactly on the cut. */}
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_bottom_right,transparent_calc(50%-0.8px),rgb(255_255_255/0.9)_calc(50%-0.8px),rgb(255_255_255/0.9)_calc(50%+0.8px),transparent_calc(50%+0.8px))]"
        />
      </span>
      <span
        aria-hidden="true"
        style={{
          width: chip,
          height: chip,
          left: size * 0.97 - chip / 2,
          top: size * 0.52 - chip / 2,
        }}
        className="absolute flex items-center justify-center rounded-full bg-black/85 text-white"
      >
        <Icon size={Math.round(chip * 0.7)} className="shrink-0" />
      </span>
    </span>
  )
}
