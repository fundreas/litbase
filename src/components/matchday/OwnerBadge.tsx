import type { MatchPlayerOwner } from '@/api/models'
import { ownerLabel } from '@/components/matchday/ownerLabel'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'

/**
 * **Who in the league owns this player** — the manager's own avatar, on the
 * player's portrait.
 *
 * This is the whole reason the [match lineup](./MatchLineupTab.tsx) is worth
 * more than the one on the Kickbase website: a Bundesliga eleven means nothing
 * to a manager until they can see which of those players are *someone's*, and
 * whose. Everything else on that screen is a fact about football; this is the
 * fact about the league.
 *
 * An avatar rather than a name or a colour. Twenty-two portraits leave no room
 * for a name, and a colour key would have to be learned — while a manager's
 * avatar is already how they are identified in the drawer, the standings and
 * every duel. The signed-in user's own players take the **accent ring**, so
 * "which of these are mine" is answered without reading anything at all.
 *
 * **Every badge is drawn at full strength**, including a manager who owned the
 * player and left him out. That case used to be faded, on the reasoning that it
 * makes a weaker claim — "mine, but not playing for me". At 16px on a busy
 * pitch the fade cost legibility of the face, which is the badge's entire job.
 *
 * It is now **struck through** instead: a manager who owned the player that
 * matchday and benched him gets a diagonal slash across their avatar. The face
 * stays at full strength and the distinction is drawn *over* it rather than
 * taken out of it — the one mark a reader already knows means "does not
 * count". It is only ever drawn where the matchday's own team sheet says so
 * ([`OwnerSource`](../../api/models.ts)); a present-tense `Gehört X` fallback knows nothing
 * about lineups and must not imply it. The claim stays worded by
 * {@link ownerLabel} either way.
 *
 * Wordless, therefore labelled: the manager's name rides along as the tooltip
 * and as screen-reader text, since a small circular photograph says nothing to
 * either — see {@link ownerLabel}, which is where the badge's claim is worded.
 */
export function OwnerBadge({
  owner,
  size = 16,
  onImage = false,
  className,
}: {
  owner: MatchPlayerOwner
  size?: number
  /** Over grass or a portrait, where the ring needs to be light. */
  onImage?: boolean
  className?: string
}) {
  const label = ownerLabel(owner)
  const benched = owner.source === 'matchdayLineup' && !owner.wasFielded

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn('relative flex shrink-0', className)}
    >
      <Avatar
        src={owner.image}
        name={owner.name}
        size={size}
        className={cn(
          'ring-2',
          owner.isViewer
            ? 'ring-accent'
            : onImage
              ? 'ring-white/80'
              : 'ring-surface',
        )}
      />
      {benched && <BenchedSlash />}
    </span>
  )
}

/**
 * The slash itself: corner to corner across the avatar, in a viewBox so it
 * scales with whatever `size` the caller passed without a single pixel value
 * here.
 *
 * **Two strokes, not one.** A single dark line disappears into dark hair and a
 * single light one into a pale shirt, and these ride on faces the app does not
 * choose. The wide light stroke underneath is the halo that guarantees the
 * narrow dark one on top is visible on any avatar — the same trick the score
 * chips use over grass.
 *
 * `aria-hidden` because the wrapper's label already says *nicht aufgestellt* in
 * words; a screen reader must not hear the mark twice.
 */
function BenchedSlash() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <line
        x1="2.5"
        y1="13.5"
        x2="13.5"
        y2="2.5"
        stroke="white"
        strokeOpacity="0.9"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <line
        x1="2.5"
        y1="13.5"
        x2="13.5"
        y2="2.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        className="text-neutral-900"
      />
    </svg>
  )
}
