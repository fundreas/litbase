import { House, PlaneTakeoff } from 'lucide-react'

import type { TeamFixture } from '@/api/models'
import { cdnUrl } from '@/api/cdn'
import type { CornerMark } from '@/components/player/cornerMarks'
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
 * - **Home or away, and *will he start*, are a tab behind the portrait** —
 *   see {@link MatchupWing}.
 *
 * A player whose club has no match is simply the whole portrait: no wedge is
 * the bye.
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
  /**
   * **Will he start** — the start probability, or the club's sheet once it
   * exists. The upper tile of the {@link MatchupWing}.
   */
  mark?: CornerMark | undefined
  /** The ring, applied to the circle itself. */
  className?: string
}) {
  if (fixture === undefined) {
    if (mark === undefined) {
      return <Avatar src={src} name={name} size={size} className={className} />
    }
    return (
      <span
        style={{ width: size, height: size, marginRight: WING }}
        className="relative inline-flex shrink-0 align-middle select-none"
      >
        <MatchupWing size={size} mark={mark} fixture={undefined} />
        <Avatar
          src={src}
          name={name}
          size={size}
          className={cn('relative', className)}
        />
      </span>
    )
  }

  const label = `${fixture.isHome ? 'Heimspiel' : 'Auswärtsspiel'} gegen ${fixture.opponentSymbol}`
  const crest = Math.round(size * 0.36)
  const tint = cdnUrl(fixture.opponentImage)

  return (
    <span
      style={{ width: size, height: size, marginRight: WING }}
      className="relative inline-flex shrink-0 align-middle select-none"
    >
      <MatchupWing size={size} mark={mark} fixture={fixture} />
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
    </span>
  )
}

/**
 * How far the wing reaches past the portrait — **the card's whole side
 * padding**, both sides of it: a card is `avatar + 12` wide (see
 * `PLAYER_PADDING` in [`pitchMetrics`](../squad/pitchMetrics.ts)), so a
 * portrait pushed to the card's left edge leaves exactly this much on the
 * right. The portrait-and-wing is then centred over the plate as one object.
 */
const WING = 12

/**
 * **The tab behind the portrait**: a rounded panel one layer under the
 * circle, showing past its right rim, in two tiles — *will he start* on top in
 * the mark's own colour, *home or away* beneath on black.
 *
 * The last of five places these two marks were tried on 2026-12-14, and the
 * one that takes nothing from anything else: badges *on* the portrait covered
 * it, marks in the plate's lines crowded the figure or cut the name, and a
 * strip down the plate's edge cost every surname two characters. Behind the
 * circle the marks use grass the card already owned — its side padding — so
 * the portrait is whole and the plate has its full width back.
 *
 * Only what clears the circle is visible, which at the rim's widest point is
 * the {@link WING} itself; the glyphs sit in that sliver, against the panel's
 * right edge. With one thing to say, that one has the whole panel.
 */
function MatchupWing({
  size,
  mark,
  fixture,
}: {
  size: number
  mark: CornerMark | undefined
  fixture: TeamFixture | undefined
}) {
  const glyph = Math.min(13, Math.max(9, Math.round(size * 0.19)))
  const VenueIcon = fixture?.isHome === true ? House : PlaneTakeoff
  const MarkIcon = mark?.icon
  const venueLabel =
    fixture === undefined
      ? ''
      : `${fixture.isHome ? 'Heimspiel' : 'Auswärtsspiel'} gegen ${fixture.opponentSymbol}`
  const tile = 'flex flex-1 items-center justify-end pr-[1.5px]'

  return (
    <span
      style={{
        left: size / 2,
        // Clear of the top corner's curve, and of the name plate riding up
        // over the portrait's lowest 15 %.
        top: Math.round(size * 0.07),
        width: size / 2 + WING,
        height: Math.round(size * 0.76),
        borderRadius: `0 ${String(WING * 0.8)}px ${String(WING * 0.8)}px 0`,
      }}
      className="absolute flex flex-col overflow-hidden bg-[#0b0e12] ring-[1.5px] ring-white/55"
    >
      {mark !== undefined && (
        <span
          role="img"
          aria-label={mark.label}
          title={mark.label}
          style={{ background: mark.background, fontSize: glyph }}
          className={cn(tile, 'leading-none font-bold', mark.className)}
        >
          {mark.isDot === true ? (
            // *Live*: the app's pulsing dot, in the mark's own ink.
            <span
              aria-hidden="true"
              style={{ width: glyph * 0.7, height: glyph * 0.7 }}
              className="mr-[1.5px] animate-pulse rounded-full bg-current"
            />
          ) : MarkIcon === undefined ? (
            // A number — minutes played — is set a little smaller and
            // tighter than a single glyph, so two digits fit the sliver.
            <span
              aria-hidden="true"
              style={{
                minWidth: glyph,
                fontSize:
                  (mark.glyph?.length ?? 1) > 1
                    ? Math.max(8, Math.round(glyph * 0.85))
                    : glyph,
              }}
              className="nums text-center tracking-tighter"
            >
              {mark.glyph}
            </span>
          ) : (
            <MarkIcon size={glyph} className="shrink-0 stroke-[3.5]" />
          )}
        </span>
      )}
      {fixture !== undefined && (
        <span
          role="img"
          aria-label={venueLabel}
          title={venueLabel}
          className={cn(
            tile,
            'text-white',
            mark !== undefined && 'border-t border-white/50',
          )}
        >
          <VenueIcon size={glyph} />
        </span>
      )}
    </span>
  )
}
