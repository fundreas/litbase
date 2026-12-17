import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'

import {
  EXPECTED_STATUS_LABEL,
  type ExpectedLineup,
  type ExpectedPlayer,
  type MatchPlayerOwner,
  type PositionKey,
  type StartProbability,
} from '@/api/models'
import {
  useClubStartProbabilities,
  usePlayerPortraits,
} from '@/api/hooks/usePlayerPortraits'
import {
  chance,
  expectedPlayerLabel,
  expectedStatusCode,
  type ExpectedFigure,
} from '@/components/lineup/expectedLineup'
import { startProbabilityMark } from '@/components/player/cornerMarks'
import { OwnerBadge } from '@/components/matchday/OwnerBadge'
import { ownerLabel } from '@/components/matchday/ownerLabel'
import { MatchupAvatar } from '@/components/player/MatchupAvatar'
import { PitchPlate } from '@/components/squad/PitchSubtitle'
import {
  ExpectedPointsFigure,
  ProjectedPointsFigure,
} from '@/components/squad/ExpectedPointsBadge'
import {
  expectedDescription,
  expectedTextClass,
} from '@/components/squad/expectedPointsLabels'
import { Pitch } from '@/components/squad/Pitch'
import { PlayerStatusBadge } from '@/components/squad/PlayerStatusBadge'
import {
  cornerBadgeSize,
  fitPitchMetrics,
  PITCH_BAND_CLASS,
  pitchGridClass,
  ROW_ORDER,
  ROW_ORDER_MIRRORED,
  SIDE_LABEL_CLASS,
  singleTeamOrder,
  useGrownPitchHeight,
  usePitchBox,
  type PitchOrientation,
  type PlayerMetrics,
} from '@/components/squad/pitchMetrics'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import {
  projectedPointsTotal,
  type ExpectedPointsView,
} from '@/lib/expectedPoints'

/** One club on a predicted pitch: the eleven, and who to put in the corner. */
export interface ExpectedSide {
  lineup: ExpectedLineup
  /** Crest and short name for the corner plate — the club directory's. */
  name?: string
  symbol?: string
  image?: string
}

/**
 * **A predicted eleven on the grass** — one club's, or two facing each other.
 *
 * The same pitch, the same sizing search and the same bands as every other
 * lineup in the app ([`pitchMetrics`](../squad/pitchMetrics.ts)), because a
 * prediction is only useful if it can be read against the real thing. What
 * changes is what a portrait carries, and the card is the real pitch's card —
 * see {@link PitchPlayer}:
 *
 *  - the **tier** and the **start chance** in the wing behind the portrait,
 *    the tab the squad, duel and match pitches use for *will he start*;
 *  - the **expected points** on the plate, where a real sheet puts points;
 *  - the **owning manager** top-left, when the caller knows the owners, and
 *    the app's own availability cross or red card top-right.
 *
 * **The ring is the tier again, quietly**, so the eleven separates at a glance
 * into the players the run is sure of and the ones it is guessing at, without
 * anyone reading a single glyph. Each corner plate adds its eleven's expected
 * points up, the way the squad pitch adds up a lineup.
 *
 * **No portraits in the file.** It names players and does not picture them, so
 * the faces come from the **club's own squad** — one `teamprofile` response
 * per side, carrying a current `pim` for every player in it, which is the same
 * arrangement the pointcast [ranking](../../api/hooks/usePlayerPortraits.ts)
 * uses and the same cache entry the club page fills.
 *
 * Until 2026-12 this guessed the CDN's id-keyed pool instead, and that pool
 * stopped being written in 2024: the grass was full of two- and three-year-old
 * kits, and of players in the colours of clubs they had left. A player his own
 * club's squad does not list falls back to initials, which is the honest
 * answer.
 *
 * A portrait is a **link to the player**, not a dialog: there is no
 * performance behind a predicted figure to break down, and the question a
 * predicted eleven raises about a name you do not recognise is who he is.
 */
export function ExpectedLineupPitch({
  sides,
  leagueId,
  orientation,
  expected,
  owners,
  className,
  isGrown = false,
  figure = 'points',
  children,
}: {
  /** One club, or two — the second is drawn facing the first. */
  sides: ExpectedSide[]
  leagueId: string
  orientation: PitchOrientation
  /** What the plate's second line carries — see {@link ExpectedFigure}. */
  figure?: ExpectedFigure
  /** Guesses and predictions for the matchday — the plates' figure. */
  expected?: ExpectedPointsView
  /** Player id → the league manager who owns him, for the corner badge. */
  owners?: ReadonlyMap<string, MatchPlayerOwner>
  className?: string
  /**
   * Let a portrait pitch grow **down** to what its width can carry, as the
   * live [match pitch](../matchday/MatchLineupTab.tsx) and the
   * [duel's](../duels/DuelLineupTab.tsx) do. Without it eight bands are
   * squeezed into the `min-h` floor and every card shrinks to the band's
   * height — unreadable on a phone. Off full screen only, where the pitch
   * takes the viewport exactly.
   */
  isGrown?: boolean
  /** Drawn over the grass: the full-screen corner button, a banner. */
  children?: ReactNode
}) {
  const { ref, box } = usePitchBox()

  /*
   * One club, or both halves of a fixture. Rebuilt per render like every other
   * `useQueries` input in this app — the fan-out compares by key, so a memo
   * would buy nothing.
   */
  const teamIds = sides
    .map((side) => side.lineup.teamId)
    .filter((teamId) => teamId !== '')
  const portraits = usePlayerPortraits(leagueId, teamIds)
  /* Kickbase's own `prob` tier for the wing, off the same club squads — no
     extra request. The model's tier is *not* drawn: the indicator on every
     pitch in the app is Kickbase's, and two notations for one question on
     one screen is one too many. */
  const startProbabilities = useClubStartProbabilities(leagueId, teamIds)

  const points = expected

  const isHeadToHead = sides.length > 1
  const rows = isHeadToHead ? ROW_ORDER.length * 2 : ROW_ORDER.length

  /**
   * The busiest band across **both** halves — five defenders on either side
   * constrains the whole pitch, since every card is drawn at one size.
   */
  const busiestBand = useMemo(
    () =>
      Math.max(
        1,
        ...sides.flatMap((side) =>
          ROW_ORDER.map((position) => countAt(side.lineup.starters, position)),
        ),
      ),
    [sides],
  )
  const metrics = useMemo(
    () =>
      fitPitchMetrics(box, busiestBand, {
        rows,
        plate: 'named',
        orientation,
      }),
    [box, busiestBand, rows, orientation],
  )
  const grownHeight = useGrownPitchHeight(box.width, busiestBand, {
    rows,
    plate: 'named',
    isEnabled: isGrown && orientation === 'portrait',
  })

  /*
   * Head to head, the two halves face each other: the first club runs keeper →
   * defence → midfield → attack downwards and the second runs the usual way
   * up, so the two attacks meet at the halfway line. A lone eleven takes
   * `singleTeamOrder`, which keeps the keeper at the bottom on a phone and at
   * the far left on a wide screen — the way a formation is written down.
   */
  const bands = isHeadToHead
    ? [
        { side: sides[0] as ExpectedSide, order: ROW_ORDER_MIRRORED, key: 'a' },
        { side: sides[1] as ExpectedSide, order: ROW_ORDER, key: 'b' },
      ]
    : [
        {
          side: sides[0] as ExpectedSide,
          order: singleTeamOrder(orientation),
          key: 'a',
        },
      ]

  return (
    <Pitch
      orientation={orientation}
      className={cn(isHeadToHead ? 'min-h-[34rem]' : 'min-h-80', className)}
    >
      {sides.map((side, index) => (
        <SideLabel
          key={side.lineup.teamId}
          side={side}
          expected={points}
          /* A lone eleven keeps the first corner; two share the pair the
             orientation lays out. */
          className={SIDE_LABEL_CLASS[orientation][index === 0 ? 0 : 1]}
        />
      ))}

      {children}

      <div
        ref={ref}
        style={{ minHeight: grownHeight }}
        className={cn(
          'grid min-h-0 min-w-0 flex-1 px-2 py-3',
          pitchGridClass(rows, orientation),
        )}
      >
        {bands.flatMap(({ side, order, key }) =>
          order.map((position) => (
            <PitchBand
              key={`${key}-${position}`}
              players={side.lineup.starters.filter(
                (player) => player.position === position,
              )}
              metrics={metrics}
              leagueId={leagueId}
              orientation={orientation}
              portraits={portraits}
              startProbabilities={startProbabilities}
              expected={points}
              figure={figure}
              owners={owners}
            />
          )),
        )}
      </div>
    </Pitch>
  )
}

function countAt(players: ExpectedPlayer[], position: PositionKey): number {
  return players.filter((player) => player.position === position).length
}

/** One position's players, side by side — or stacked, on a landscape pitch. */
function PitchBand({
  players,
  metrics,
  leagueId,
  orientation,
  portraits,
  startProbabilities,
  expected,
  figure,
  owners,
}: {
  players: ExpectedPlayer[]
  metrics: PlayerMetrics
  leagueId: string
  orientation: PitchOrientation
  /** Player id → current portrait, from the club's squad. */
  portraits: Map<string, string>
  /** Player id → Kickbase's `prob` tier, from the club's squad. */
  startProbabilities: Map<string, StartProbability>
  expected: ExpectedPointsView | undefined
  figure: ExpectedFigure
  owners: ReadonlyMap<string, MatchPlayerOwner> | undefined
}) {
  return (
    <div className={PITCH_BAND_CLASS[orientation]}>
      {players.map((player) => (
        <PitchPlayer
          key={player.id}
          player={player}
          metrics={metrics}
          leagueId={leagueId}
          image={portraits.get(player.id)}
          startProbability={startProbabilities.get(player.id)}
          expected={expected}
          figure={figure}
          owner={owners?.get(player.id)}
        />
      ))}
    </div>
  )
}

/**
 * **The same card as the real match pitch**, with a prediction's figures in it.
 *
 * The [wing](../player/MatchupAvatar.tsx) behind the portrait carries *will he
 * start* as **Kickbase's** `prob` tier — the same glyph as on every other
 * pitch in the app — and nothing else: a start chance squeezed in under it was
 * cut to `7%` in the sliver the portrait leaves. No opponent wedge — on a
 * match page every player's opponent is the other half of the pitch.
 *
 * The plate's second line is what the {@link ExpectedFigure} switch says: the
 * **expected points** (the reader's own guess in green, the model's in orange,
 * behind the target glyph, so it never reads as a score) or the **start
 * chance** as a full `78 %`, where the plate has the width for it. The owner
 * sits top-left as on the real pitch, the availability mark top-right.
 */
function PitchPlayer({
  player,
  metrics,
  leagueId,
  image,
  startProbability,
  expected,
  figure,
  owner,
}: {
  player: ExpectedPlayer
  metrics: PlayerMetrics
  leagueId: string
  /** `undefined` for a player his club's squad does not list — initials. */
  image?: string
  /** Kickbase's tier; `undefined` draws no wing. */
  startProbability: StartProbability | undefined
  expected: ExpectedPointsView | undefined
  figure: ExpectedFigure
  owner: MatchPlayerOwner | undefined
}) {
  const entry = expected?.entry(player.id)
  const parts = [expectedPlayerLabel(player)]
  if (entry !== undefined) parts.push(expectedDescription(entry))
  if (owner !== undefined) parts.push(ownerLabel(owner))
  const label = parts.join(' · ')
  const status = expectedStatusCode(player.status)
  const badge = cornerBadgeSize(metrics.avatar)

  return (
    <Link
      to={`/leagues/${leagueId}/players/${player.id}`}
      title={label}
      aria-label={label}
      style={{ width: metrics.width }}
      className={cn(
        'flex shrink-0 flex-col items-center rounded-lg p-1 transition-colors',
        'hover:bg-black/20 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
      )}
    >
      <span className="relative">
        <MatchupAvatar
          src={image}
          name={player.name}
          size={metrics.avatar}
          fixture={undefined}
          mark={
            startProbability === undefined
              ? undefined
              : startProbabilityMark(startProbability)
          }
          className="ring-2 ring-white/75"
        />

        {owner !== undefined && (
          <OwnerBadge
            owner={owner}
            size={badge}
            onImage
            className="absolute -top-0.5 -left-0.5"
          />
        )}

        {/* Top-right: the corner the tier left when it moved into the wing.
            Nothing at all for a fit player. */}
        <PlayerStatusBadge
          status={status}
          reason={
            player.status === undefined
              ? undefined
              : EXPECTED_STATUS_LABEL[player.status]
          }
          size={badge}
          onImage
          className="absolute -top-0.5 -right-0.5"
        />
      </span>

      <PitchPlate name={player.name} metrics={metrics} isDecorative>
        <span
          style={{ fontSize: metrics.nameFontSize }}
          className={cn(
            'nums flex max-w-full items-center justify-center gap-0.5 font-bold',
            figure === 'chance'
              ? player.startChance === undefined
                ? 'text-white/50'
                : 'text-white'
              : entry === undefined
                ? 'text-white/50'
                : expectedTextClass(entry),
          )}
        >
          {figure === 'chance' ? (
            chance(player.startChance)
          ) : entry === undefined ? (
            '–'
          ) : (
            <ExpectedPointsFigure
              value={entry.value}
              fontSize={metrics.nameFontSize}
            />
          )}
        </span>
      </PitchPlate>
    </Link>
  )
}

/**
 * Whose half this is, in the corner — crest, short name and the **formation**
 * the run drew.
 *
 * The formation is the one figure that belongs to the eleven as a whole rather
 * than to anyone in it, and on a head-to-head pitch it is what the two corners
 * are being compared on. The real [match pitch](../matchday/MatchLineupTab.tsx)
 * puts the club's points here; a predicted sheet has no points, and a shape is
 * what it does have to say.
 */
function SideLabel({
  side,
  expected,
  className,
}: {
  side: ExpectedSide
  /** Set when the pitch shows expected points: the eleven's sum joins in. */
  expected: ExpectedPointsView | undefined
  className: string
}) {
  const projected =
    expected === undefined
      ? undefined
      : projectedPointsTotal(side.lineup.starters, expected)
  const name = side.name ?? side.lineup.teamName ?? side.symbol ?? '—'
  const short = side.symbol ?? side.lineup.teamName ?? name
  const label =
    side.lineup.formation === ''
      ? `${name}: voraussichtliche Aufstellung`
      : `${name}: voraussichtlich ${side.lineup.formation}`

  return (
    <span
      title={label}
      className={cn(
        'absolute z-10 flex items-center gap-1.5 rounded-full bg-black/45 px-1.5 py-0.5 backdrop-blur-sm',
        className,
      )}
    >
      <Avatar
        src={side.image}
        name={short}
        size={16}
        square
        className="bg-transparent"
      />
      <span
        aria-hidden="true"
        className="max-w-32 truncate text-[0.625rem] font-semibold text-white"
      >
        {short}
      </span>
      {side.lineup.formation !== '' && (
        <span
          aria-hidden="true"
          className="nums shrink-0 text-[0.6875rem] font-bold text-white/80"
        >
          {side.lineup.formation}
        </span>
      )}
      {projected !== undefined &&
        projected.missing < side.lineup.starters.length && (
          <ProjectedPointsFigure
            projected={projected}
            className="text-[0.6875rem]"
          />
        )}
      <span className="sr-only">{label}</span>
    </span>
  )
}
