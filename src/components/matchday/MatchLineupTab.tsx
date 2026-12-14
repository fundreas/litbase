import { useMemo, type ReactNode } from 'react'

import { breakdownFixtureFrom } from '@/api/hooks/usePlayerMatchEvents'
import {
  MATCH_EVENT_LABEL,
  MATCH_ROLE_LABEL,
  type MatchdayFixture,
  type MatchLineup,
  type MatchPlayer,
  type PlayerFigure,
  type PositionKey,
} from '@/api/models'
import type { PlayerCenterEvent } from '@/api/types'
import {
  LiveEventsToggle,
  LiveEventTicker,
} from '@/components/matchday/LiveEventTicker'
import { OwnerBadge } from '@/components/matchday/OwnerBadge'
import { matchPlayerFigure } from '@/components/matchday/matchPlayerFigure'
import { ownerLabel } from '@/components/matchday/ownerLabel'
import { teamPoints } from '@/components/matchday/teamPoints'
import {
  countMsFor,
  TREND_CLASS,
  useCountUp,
} from '@/components/matchday/useCountUp'
import { useLiveEventTicker } from '@/components/matchday/useLiveEventTicker'
import {
  figureDescription,
  figureLabel,
  isScore,
} from '@/components/player/playerFigure'
import { PlayerMatchEventsDialog } from '@/components/player/PlayerMatchEventsDialog'
import {
  matchPresenceMark,
  matchRoleMark,
} from '@/components/player/cornerMarks'
import { MatchupAvatar } from '@/components/player/MatchupAvatar'
import { pitchPointsColor } from '@/components/player/pointsScale'
import { MatchRoleMark, SwapMark } from '@/components/player/statGlyphs'
import { Pitch } from '@/components/squad/Pitch'
import {
  cornerBadgeSize,
  fitPitchMetrics,
  PITCH_BAND_CLASS,
  pitchGridClass,
  pitchSpanClass,
  ROW_ORDER,
  ROW_ORDER_MIRRORED,
  SIDE_LABEL_CLASS,
  useGrownPitchHeight,
  usePitchBox,
  usePitchOrientation,
  type PitchOrientation,
  type PlayerMetrics,
} from '@/components/squad/pitchMetrics'
import { Avatar } from '@/components/ui/Avatar'
import {
  FullscreenButton,
  FullscreenPane,
} from '@/components/ui/FullscreenPane'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/cn'
import { points } from '@/lib/format'
import { useHashModal } from '@/lib/useHashModal'
import { usePreferences } from '@/preferences/usePreferences'

/** Which half of the pitch a team is drawn on. */
type Side = 'home' | 'away'

/**
 * Home keeps the white ring the app's other pitches use; away takes the
 * accent, so a portrait says which side it belongs to without being read.
 */
const RING_CLASS: Record<Side, string> = {
  home: 'ring-white/75',
  away: 'ring-accent/80',
}

/**
 * Which arrow a portrait carries, if any — and it is **one or the other,
 * never both**, because the two arrangements
 * [`useMatchLineup`](../../api/hooks/useMatchLineup.ts) picks between put
 * different men on the grass.
 *
 * While the match runs the pitch is who is *on* it, so nobody there has left
 * and the only swap a portrait can show is an arrival. Before and after, the
 * pitch is the eleven the club *named*, so the arrivals are on the bench and
 * the only swap a portrait can show is a departure — the starter who was
 * replaced, standing where his club put him with a red arrow saying when that
 * ended.
 */
function pitchSwap(player: MatchPlayer): 'in' | 'out' | undefined {
  if (player.role === undefined) return undefined
  return player.role === 'substitutedIn' ? 'in' : 'out'
}

/**
 * Everything a portrait shows and everything it cannot: the name, the score,
 * who owns him, what he did, and whether he was swapped.
 *
 * A portrait is a photograph, a number and a small second photograph — which is
 * as much as twenty-two of them can carry and less than a reader occasionally
 * wants. So the full sentence is the tooltip *and* the accessible name, which
 * is the one place the width is free. It is also where `MatchPlayer.events`
 * earns its keep: the glyphs have no room on the grass, and this is the reader
 * who is asking.
 */
function playerLabel(player: MatchPlayer, figure: PlayerFigure): string {
  const parts = [`${player.name}: ${figureDescription(figure)}`]

  // The same sentence the badge's own tooltip carries, so the two cannot say
  // different things about the same player.
  if (player.owner !== undefined) parts.push(ownerLabel(player.owner))
  for (const event of player.events ?? []) {
    parts.push(
      event.count > 1
        ? `${MATCH_EVENT_LABEL[event.kind]} ×${String(event.count)}`
        : MATCH_EVENT_LABEL[event.kind],
    )
  }
  if (player.role !== undefined) parts.push(MATCH_ROLE_LABEL[player.role])

  return parts.join(' · ')
}

/**
 * Both team sheets on **one pitch, facing each other** — the arrangement the
 * [duel](../duels/DuelLineupTab.tsx) uses, for the same reason: two elevens
 * stacked as lists lose the shape of a fixture, and the shape is most of what a
 * lineup is for.
 *
 * **Eight bands, not four.** The home half runs keeper → defence → midfield →
 * attack downwards ({@link ROW_ORDER_MIRRORED}) and the away half runs the
 * usual way up ({@link ROW_ORDER}), so the two attacks meet at the halfway
 * line. The card sizing has to be told there are eight of them or every
 * portrait is budgeted twice the height it has.
 *
 * Each portrait carries three things and no more:
 *
 *  - the **points** the player has scored this matchday, on the plate — the one
 *    number that changes, and `–` rather than `0` while it is unknown, because
 *    a match that has not kicked off is not a blank performance;
 *  - the **owning manager**, as an [`OwnerBadge`](./OwnerBadge.tsx) in the
 *    corner — the whole reason this screen exists rather than a link to
 *    kicker.de;
 *  - a **swap arrow** in the other corner, green or red, when the match's event
 *    feed says he was substituted — see {@link pitchSwap}.
 *
 * **While the match is running, the pitch follows the substitutions.** A player
 * taken off drops to the bottom of his club's bench and the man who replaced
 * him takes a place in the band his position calls for — so the eleven drawn on
 * the grass is the eleven currently on it, which is the question a live lineup
 * is opened to answer.
 *
 * **Before and after, it does not.** A settled match is a record of the team
 * sheet the club named, and rearranging that is not a fresher answer but a
 * wrong one — nobody ever picked the eleven a rearranged pitch would draw. So
 * the grass keeps the named eleven, the substitutes who came on move to the
 * **top of the bench in the order they came on**, and the two ends of each
 * substitution are visible in the place each belongs: the man replaced on the
 * pitch with a red arrow, the man who replaced him at the head of the column.
 *
 * Either way the arranging happens once, in
 * [`useMatchLineup`](../../api/hooks/useMatchLineup.ts), so the bench columns
 * and the [ranking](./MatchRankingTab.tsx) cannot disagree with the pitch.
 *
 * No names, and **no event badges**. At twenty-two portraits on a phone a name
 * under each is unreadable and a row of badges beside a 30px avatar is worse;
 * the tooltip and accessible label carry the name, the points and what the
 * player did, and the [timeline](./MatchTimelineTab.tsx) is the tab where an
 * event gets a full row. The **substitutes** underneath do get names, because a
 * row has the width for one.
 *
 * A portrait opens that player's
 * [action breakdown](../player/PlayerMatchEventsDialog.tsx) — the actions the
 * number on his plate is made of — with his own page one tap further on, in the
 * dialog's header. The players the pitch cannot place — no `pos` on the match payload and
 * no detail response yet — are counted under it rather than dropped silently or
 * defaulted into midfield.
 *
 * **The corner opens the pitch [full screen](../ui/FullscreenPane.tsx)**, which
 * is what twenty-two portraits on a phone have always wanted: the scoreline and
 * the tab bar step aside, the pitch measures the whole viewport, and the sizing
 * search hands every card the room. The `summary` the page passes becomes the
 * bar, so the score and the minute stay on screen.
 *
 * **Full screen, a running match gets an [event stream](./LiveEventTicker.tsx)**
 * under the bar: one action at a time — the pass, the shot, the foul, the
 * assist, the goal — out of the player-centre payloads this tab is already
 * polling for the numbers on the portraits, so it costs no request. The bell in
 * the bar switches it off and the choice is remembered. Only full screen, and
 * only while the match runs: inline, the strip would be taking height from a
 * pitch that is already sharing the page, and a match that is over has nothing
 * to announce.
 *
 * **And the numbers move with it.** A portrait's figure, and the club total in
 * the corner, land **at the moment the action that caused them is named** —
 * counting green or red, never jumping ahead of the sentence that explains
 * them. That is what {@link replayed} is for, and the reason this tab overlays
 * its own figures rather than drawing the ones
 * [`useMatchLineup`](../../api/hooks/useMatchLineup.ts) hands it: the trailing
 * number belongs to *this view while the stream is on*, and the
 * [ranking tab](./MatchRankingTab.tsx) sharing that hook must go on showing the
 * plain truth. The bell off, the match settled, or the pitch inline, and so
 * does this one.
 *
 * **Full screen and on its side, the benches come with it** — home's column,
 * the grass, away's column, in the order the scoreline names them. There is
 * nothing underneath to scroll to on that screen, and a window with the whole
 * pitch in it has width to lend: the eleven who are on and the ones who are
 * not, at once. Upright they stay behind, because eight bands and two columns
 * in a portrait window is the page underneath again.
 */
export function MatchLineupTab({
  home,
  away,
  leagueId,
  isPointsPending,
  summary,
  day,
  fixtures,
  liveEvents,
  isLive,
}: {
  home: MatchLineup
  away: MatchLineup
  leagueId: string
  /** Points or owners still arriving; the pitch renders without them. */
  isPointsPending: boolean
  /** Drawn in the full-screen bar in place of the app's header. */
  summary?: ReactNode
  /** The matchday, which with the player addresses his action breakdown. */
  day: number
  /**
   * The matchday's fixtures by club id — the same map the points fan-out
   * measures against, passed down so a portrait's breakdown can be addressed.
   *
   * The match payload names two clubs and their goals; this names *the
   * opponent* and *goals for* per club, which is the side of it a player's
   * dialog header shows. The page already holds it either way.
   */
  fixtures: Map<string, MatchdayFixture> | undefined
  /**
   * Every scoring action so far, per player id — what the
   * [ticker](./LiveEventTicker.tsx) streams. Empty unless the matchday is
   * live; see [`useMatchdayPoints`](../../api/hooks/useMatchdayPoints.ts).
   */
  liveEvents: Map<string, PlayerCenterEvent[]>
  /** The match is under way, from the fixture — the only state with a stream. */
  isLive: boolean
}) {
  const { ref, box } = usePitchBox()
  /**
   * Both of this tab's modals live in the URL — `#fullscreen`, and
   * `#player:<id>` for a portrait's breakdown, stacking as
   * `#fullscreen/player:4711` when the sheet is opened from the big pitch, as
   * on the [duel pitch](../duels/DuelLineupTab.tsx). The back gesture peels
   * them off one at a time, and a refresh lands back where the reader was. See
   * [`useHashModal`](../../lib/useHashModal.ts).
   */
  const fullscreen = useHashModal('fullscreen')
  const breakdown = useHashModal('player')

  /**
   * Portrait on a phone, on its side from `lg` up — and full screen on a phone
   * held sideways, where the pitch is the whole glass. The two halves then sit
   * **home left, away right**, which is how the scoreline above already reads
   * and how the benches under the pitch are already arranged.
   */
  const orientation = usePitchOrientation({ isFullscreen: fullscreen.isOpen })

  /*
   * The stream, and the bell that silences it. Both exist only on the
   * full-screen pitch of a **running** match: the hook is handed `enabled`
   * rather than being called conditionally, so the ids of everything that
   * happens while it is off are still recorded — which is what makes switching
   * it back on show the next action rather than the backlog.
   */
  const { preferences, setPreference } = usePreferences()
  const isStreaming = isLive && fullscreen.isOpen
  const isReplaying = isStreaming && preferences.liveEventStream
  const {
    event: liveEvent,
    pointsBehind,
    slotMs,
  } = useLiveEventTicker({
    home,
    away,
    events: liveEvents,
    enabled: isReplaying,
  })

  /*
   * **The two sheets as the replay is telling them**, which is not always the
   * two sheets as the poll last left them — see
   * [`pointsBehind`](./useLiveEventTicker.ts).
   *
   * Applied *here* and not in
   * [`useMatchLineup`](../../api/hooks/useMatchLineup.ts), which is where
   * `points` is attached to a `MatchPlayer` and would be the obvious place.
   * That hook is shared with the [ranking tab](./MatchRankingTab.tsx) and with
   * this tab's own inline pitch, neither of which is replaying anything: a
   * trailing figure there would have the two tabs quoting different numbers
   * for the same player in the same match, and the ranking animating rows
   * nobody had been told about. The trailing figure is a property of *this
   * view while the stream is on*, so it is overlaid at the point of drawing.
   *
   * `replayed` returns the sheet unchanged when nothing is held back, which is
   * every render of a quiet window and every render outside the replay — so
   * the portraits keep their identity and React re-reconciles nothing.
   */
  const homeShown = replayed(home, pointsBehind)
  const awayShown = replayed(away, pointsBehind)
  const countMs = countMsFor(slotMs)

  /*
   * The tapped player, found back among everyone this screen draws — **the
   * benches included**. A substitute's figure is exactly as unexplained as a
   * starter's, and on this page it is often the more interesting of the two:
   * a number against a man who came on in the 70th minute is the whole story
   * of his afternoon. So a bench row opens the same breakdown a portrait does,
   * from the same `#player:<id>` hash.
   */
  const openPlayer = [
    ...home.starters,
    ...home.substitutes,
    ...away.starters,
    ...away.substitutes,
  ].find((player) => player.id === breakdown.id)
  const openBreakdown = (player: MatchPlayer) => {
    breakdown.open(player.id)
  }

  /**
   * The busiest band across **both** halves — five defenders on either side
   * constrains the whole pitch, since every card is drawn at one size.
   */
  const busiestBand = useMemo(
    () =>
      Math.max(
        1,
        ...ROW_ORDER_MIRRORED.map((position) =>
          countAt(home.starters, position),
        ),
        ...ROW_ORDER.map((position) => countAt(away.starters, position)),
      ),
    [home.starters, away.starters],
  )
  const metrics = useMemo(
    () =>
      fitPitchMetrics(box, busiestBand, {
        rows: ROW_ORDER.length * 2,
        plate: 'named',
        orientation,
      }),
    [box, busiestBand, orientation],
  )
  /* On the page the portrait pitch grows to what its width can carry, exactly
     as the [duel's](../duels/DuelLineupTab.tsx) does — 34rem is only the
     floor. See [`useGrownPitchHeight`](../squad/pitchMetrics.ts). */
  const grownHeight = useGrownPitchHeight(box.width, busiestBand, {
    rows: ROW_ORDER.length * 2,
    plate: 'named',
    isEnabled: orientation === 'portrait' && !fullscreen.isOpen,
  })

  const unplaced = [...home.starters, ...away.starters].filter(
    (player) => player.position === undefined,
  ).length

  const hasLineups = home.starters.length > 0 || away.starters.length > 0

  /*
   * One pitch, drawn in whichever of the two places is showing. Not two
   * copies — see the duel pitch, which does the same thing for the same
   * reason: a second one would size its cards from a box nobody is looking at.
   *
   * `min-h-[34rem]` is the floor that keeps eight bands legible on a phone
   * inline — 544px, which is exactly eight floor-sized named cards plus the
   * grid's padding, and 4rem more than the plates needed before they carried
   * names. Full screen there is nothing under the pitch to leave room for, so
   * it comes off and the pitch takes the viewport exactly.
   */
  const pitch = (
    <Pitch
      orientation={orientation}
      className={fullscreen.isOpen ? 'min-h-0 flex-1' : 'min-h-[34rem] flex-1'}
    >
      <SideLabel
        lineup={homeShown}
        side="home"
        orientation={orientation}
        animate={isReplaying}
        countMs={countMs}
      />

      {/* The corner the two side labels leave free. Gone once full screen:
          there is nothing further to expand into, and the bar's ✗ is the way
          back. */}
      {!fullscreen.isOpen && (
        <FullscreenButton
          label="Aufstellung im Vollbild"
          onClick={() => {
            fullscreen.open()
          }}
        />
      )}

      <div
        ref={ref}
        style={{ minHeight: grownHeight }}
        className={cn(
          'grid min-h-0 min-w-0 flex-1 px-2 py-3',
          pitchGridClass(ROW_ORDER.length * 2, orientation),
        )}
      >
        {hasLineups ? (
          <>
            {ROW_ORDER_MIRRORED.map((position) => (
              <PitchBand
                key={`home-${position}`}
                players={homeShown.starters.filter(
                  (p) => p.position === position,
                )}
                metrics={metrics}
                side="home"
                onOpen={openBreakdown}
                orientation={orientation}
                animate={isReplaying}
                countMs={countMs}
              />
            ))}
            {ROW_ORDER.map((position) => (
              <PitchBand
                key={`away-${position}`}
                players={awayShown.starters.filter(
                  (p) => p.position === position,
                )}
                metrics={metrics}
                side="away"
                onOpen={openBreakdown}
                orientation={orientation}
                animate={isReplaying}
                countMs={countMs}
              />
            ))}
          </>
        ) : (
          /* Kickbase publishes the team sheets around an hour before
             kick-off. Until then the payload's lineup arrays are simply
             empty — not an error, and not a team of nobody. */
          <p
            className={cn(
              'flex items-center justify-center px-6 text-center text-sm font-medium text-white/80',
              pitchSpanClass(ROW_ORDER.length * 2, orientation),
            )}
          >
            Die Aufstellungen sind noch nicht veröffentlicht.
          </p>
        )}
      </div>

      <SideLabel
        lineup={awayShown}
        side="away"
        orientation={orientation}
        animate={isReplaying}
        countMs={countMs}
      />
    </Pitch>
  )

  /* The breakdown for whichever portrait was tapped, mounted in both layouts —
     a portrait is tappable full screen too. Its header links to the **player**,
     because this screen is already the match: the question a match page leaves
     open is who the man is, not which fixture it was. */
  const openFixture =
    openPlayer === undefined ? undefined : fixtures?.get(openPlayer.teamId)

  const breakdownDialog =
    openPlayer === undefined || openFixture === undefined ? null : (
      <PlayerMatchEventsDialog
        key={openPlayer.id}
        fixture={breakdownFixtureFrom(openFixture, day, openPlayer.points)}
        playerId={openPlayer.id}
        playerName={openPlayer.name}
        playerImage={openPlayer.image}
        leagueId={leagueId}
        to={`/leagues/${leagueId}/players/${openPlayer.id}`}
        onClose={breakdown.close}
      />
    )

  if (fullscreen.isOpen) {
    return (
      <FullscreenPane
        open
        onOpenChange={fullscreen.setOpen}
        title="Aufstellung im Vollbild"
        summary={summary}
        actions={
          isLive ? (
            <LiveEventsToggle
              enabled={preferences.liveEventStream}
              onToggle={() => {
                setPreference('liveEventStream', !preferences.liveEventStream)
              }}
            />
          ) : undefined
        }
        /* Mounted while the stream is on — including between events, when it
           draws its own idle mark. A strip that came and went with each action
           would resize the pitch under it every two seconds. */
        banner={
          isStreaming && preferences.liveEventStream ? (
            <LiveEventTicker event={liveEvent} />
          ) : undefined
        }
      >
        {orientation === 'landscape' ? (
          /* **Three columns: home's bench, the grass, away's bench** — which
             is where a substitute actually stands, and the order the scoreline
             in the bar above names them.

             It is worth the grass's width *here* and nowhere else. Full screen
             the pitch has the whole window, so a column either side costs it
             little; inline it would be taking width from a pitch that is
             already sharing the page with everything else. And full screen is
             the one view with nothing underneath to scroll to, which is what
             makes the benches worth carrying along: who is on and who is not,
             on one screen. */
          <div className="flex min-h-0 flex-1 items-stretch gap-2">
            <BenchColumn
              lineup={homeShown}
              side="home"
              onOpen={openBreakdown}
              animate={isReplaying}
              countMs={countMs}
              isBeside
            />
            {/* The pitch's own `flex-1` grows it *down* the column, so it needs
                a column of its own inside this row. `min-w-0` lets it give way
                to the two fixed benches rather than overflowing the window. */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">{pitch}</div>
            <BenchColumn
              lineup={awayShown}
              side="away"
              onOpen={openBreakdown}
              animate={isReplaying}
              countMs={countMs}
              isBeside
            />
          </div>
        ) : (
          /* Upright, the benches stay behind: eight bands and two columns in a
             portrait window is the page underneath again, and this screen
             exists to make the grass bigger. */
          pitch
        )}
        {breakdownDialog}
      </FullscreenPane>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* `min-h-0 flex-1` so the pitch claims whatever height the page has
          left after the benches rather than sitting at its floor on a
          desktop. */}
      {pitch}

      {(isPointsPending || unplaced > 0) && (
        <p className="flex items-center gap-2 px-0.5 text-xs text-muted">
          {isPointsPending && <Spinner size={12} />}
          {isPointsPending && <span>Punkte werden geladen …</span>}
          {unplaced > 0 && (
            <span>
              {unplaced === 1
                ? '1 Spieler ohne Position wird nicht auf dem Feld gezeigt'
                : `${String(unplaced)} Spieler ohne Position werden nicht auf dem Feld gezeigt`}
            </span>
          )}
        </p>
      )}

      {/* Two columns, home left and away right — the arrangement the header's
          scoreline establishes. The pitch has to stack the teams to make them
          face each other, and the corner labels bridge the two. Full screen
          they move beside the grass instead; see below. */}
      <div className="grid grid-cols-2 gap-2">
        <BenchColumn lineup={homeShown} side="home" onOpen={openBreakdown} />
        <BenchColumn lineup={awayShown} side="away" onOpen={openBreakdown} />
      </div>

      {breakdownDialog}
    </div>
  )
}

function countAt(players: MatchPlayer[], position: PositionKey): number {
  return players.filter((player) => player.position === position).length
}

/**
 * One team sheet with every figure wound back to **what the strip has actually
 * announced** — the authoritative points minus whatever is still queued.
 *
 * Returned **unchanged** when nothing is held back, which matters more than it
 * looks: that is every render outside the replay and every render of a quiet
 * window, and a fresh array of fresh objects on each of them would give the
 * pitch twenty-two new portraits to reconcile ten times a minute, for nothing.
 * Players with no points behind them keep their identity for the same reason.
 *
 * A player whose points are `undefined` is left alone rather than being given a
 * figure: he has not scored *not yet*, and `undefined − 0` is not `0` here — it
 * is the dash that says the number is unknown. See
 * [`matchPlayerFigure`](./matchPlayerFigure.ts).
 */
function replayed(
  lineup: MatchLineup,
  pointsBehind: Map<string, number>,
): MatchLineup {
  if (pointsBehind.size === 0) return lineup

  const wind = (player: MatchPlayer): MatchPlayer => {
    const held = pointsBehind.get(player.id)
    if (held === undefined || player.points === undefined) return player
    return { ...player, points: player.points - held }
  }

  return {
    ...lineup,
    starters: lineup.starters.map(wind),
    substitutes: lineup.substitutes.map(wind),
  }
}

/** One position's players, side by side — or stacked, on a landscape pitch. */
function PitchBand({
  players,
  metrics,
  side,
  onOpen,
  orientation,
  animate,
  countMs,
}: {
  players: MatchPlayer[]
  metrics: PlayerMetrics
  side: Side
  onOpen: (player: MatchPlayer) => void
  /** Which way the band runs — see {@link PitchOrientation}. */
  orientation: PitchOrientation
  /** Count the figures rather than cutting to them — see {@link useCountUp}. */
  animate: boolean
  /** How long a count may take, from the replay's slot. */
  countMs: number
}) {
  return (
    /* `flex-nowrap` + `overflow-hidden` for the reason the squad's pitch
       documents at length: wrapping turns pressure along the band into pressure
       across it, which feeds back into the sizing and oscillates. The fit
       already guarantees the busiest band fits, so clipping is a backstop. */
    <div className={PITCH_BAND_CLASS[orientation]}>
      {players.map((player) => (
        <PitchPlayer
          key={player.id}
          player={player}
          metrics={metrics}
          side={side}
          onOpen={onOpen}
          animate={animate}
          countMs={countMs}
        />
      ))}
    </div>
  )
}

/**
 * A portrait, its name-and-points plate, and the badge saying who owns him.
 *
 * The owner badge takes the **top-left** corner, which is where the squad
 * page's pitch puts its availability mark — the corner that reads most easily
 * against the grass, and the one the eye sweeps first down a band.
 *
 * **A button now, where it used to be a link to the player's page.** The
 * plate's number was the one thing on this screen nothing explained, and a tap
 * opens the [breakdown](../player/PlayerMatchEventsDialog.tsx) behind it — the
 * actions that add up to it. The player's page has not gone anywhere: it is the
 * dialog's header, one tap on. On a screen opened to read a *match*, the
 * actions come before the profile.
 */
function PitchPlayer({
  player,
  metrics,
  side,
  onOpen,
  animate,
  countMs,
}: {
  player: MatchPlayer
  metrics: PlayerMetrics
  side: Side
  onOpen: (player: MatchPlayer) => void
  animate: boolean
  countMs: number
}) {
  const figure = matchPlayerFigure(player)
  const owned = player.owner
  const label = playerLabel(player, figure)
  const swap = pitchSwap(player)
  /* Two tiles, because this pitch has no opponent to spend one on: on top
     *is he on the pitch* (running) or *how long did he play* (over), beneath
     it *how he came to be in the match* — a shirt for the eleven, on,
     off, bench. */
  const mark =
    player.involvement === undefined
      ? undefined
      : matchPresenceMark(player.involvement)
  const roleMark =
    player.involvement === undefined
      ? undefined
      : matchRoleMark(player.involvement.part)

  /*
   * The plate's number, mid-count. Only the figure moves: the plate keeps its
   * `plateWidth`, its padding and its font size throughout, because the pitch
   * measures its own box with a `ResizeObserver` and re-runs the whole sizing
   * search whenever it changes ([`usePitchBox`](../squad/pitchMetrics.ts)). An
   * animation that grew a plate by a pixel would resize twenty-two portraits
   * on every action of the afternoon. Colour and digits, nothing else.
   *
   * The accessible name deliberately keeps the **settled** figure: a screen
   * reader should be told what the player has scored, not be handed four
   * intermediate values on the way to it.
   */
  /* The card's outline is his points band, once the match has given him a
     figure — the settled one, so a count-up does not strobe the border. */
  const outline =
    figure.kind === 'points' ? pitchPointsColor(figure.points) : undefined

  const { shown, trend } = useCountUp(player.points, {
    animate,
    durationMs: countMs,
  })

  return (
    <button
      type="button"
      onClick={() => {
        onOpen(player)
      }}
      title={label}
      aria-label={label}
      style={{ width: metrics.width }}
      className={cn(
        'flex shrink-0 flex-col items-center rounded-lg p-1 transition-colors',
        'hover:bg-black/20 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
      )}
    >
      <span className="relative">
        {/* No opponent to split the portrait with — every player here has the
            same one — but the tab behind it is the same one the rosters
            wear: on the pitch, on the bench or off while the match runs, the
            minutes he played once it is over. */}
        <MatchupAvatar
          src={player.image}
          name={player.name}
          size={metrics.avatar}
          fixture={undefined}
          mark={mark}
          lowerMark={roleMark}
          outline={outline}
          className={cn('ring-2', RING_CLASS[side])}
        />
        {owned !== undefined && (
          <OwnerBadge
            owner={owned}
            size={cornerBadgeSize(metrics.avatar)}
            onImage
            className="absolute -top-0.5 -left-0.5"
          />
        )}
        {/* Top-*right*, the corner the owner badge left free. Either way it
            qualifies his number: green, he came on, so it was scored in part of
            a match and is still climbing; red, he was taken off, so it stopped
            climbing when he walked. The mark is the app's shared `SwapMark`, so
            an arrow means the same here as on a bench row. */}
        {/* Only where the tab has nothing to say — it says the same thing,
            and says when. */}
        {swap !== undefined && roleMark === undefined && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 flex items-center justify-center rounded-full bg-black/75 p-0.5"
          >
            <SwapMark
              direction={swap}
              size={Math.round(cornerBadgeSize(metrics.avatar) * 0.7)}
            />
          </span>
        )}
      </span>

      {/* Two lines: **who he is**, then what he scored.

          The name is the half the plate was missing. Twenty-two portraits at
          the size eight bands leave are twenty-two strangers — the owner badge
          says whether he is *somebody's*, and the number says how many, but
          neither says which player you are looking at, on the one screen where
          half the faces belong to the club you do not follow.

          `px-0.5` rather than `px-1`: on a phone this plate is about 42px, and
          those four pixels are two characters of surname. */}
      <span
        aria-hidden="true"
        style={{
          width: metrics.plateWidth,
          marginTop: -metrics.plateOverlap,
          fontSize: metrics.nameFontSize,
          boxShadow:
            outline === undefined ? undefined : `inset 0 0 0 1.5px ${outline}`,
        }}
        className="relative flex flex-col items-center rounded bg-black/70 px-0.5 py-0.5 leading-tight"
      >
        <span className="max-w-full truncate font-semibold text-white">
          {player.name}
        </span>
        <span
          className={cn(
            // `nums` — tabular figures, so a count through 9 → 10 changes the
            // digit and not the width of everything beside it.
            'nums max-w-full truncate font-bold transition-colors',
            isScore(figure) ? 'text-white' : 'text-white/55',
            // Transient: green while it climbs, red while it falls, and the
            // plate's own white a beat later. A permanently green plate would
            // be describing the player rather than the moment.
            trend !== undefined && TREND_CLASS[trend],
          )}
        >
          {shown === undefined ? figureLabel(figure) : points(shown)}
        </span>
      </span>
    </button>
  )
}

/**
 * Whose half this is, in the corner of the pitch — crest, symbol, and **what
 * the club's players scored in this match**.
 *
 * The total is the sum of every known figure in that team sheet, substitutes
 * included: a player who came on and scored did so for this club, and one who
 * never left the bench contributes nothing because his points are `undefined`
 * rather than `0`. So it climbs as the fan-out lands and settles at the club's
 * real Kickbase yield for the match — which is the number that says *where the
 * points in this fixture were*, and the reason to open a match at all rather
 * than read the score off the list.
 *
 * The corner used to carry what was taken for the **formation** (`ts1`/`ts2`).
 * That went because it reads as a date at 10px — which it turned out to be: the
 * two fields are each club's team-sheet publication time. The shape of the
 * bands underneath answers the formation question roughly anyway, while nothing
 * else on the screen added up the two teams.
 *
 * Absolutely positioned so it costs the bands no height: the pitch is the
 * scarcest space on the page and eight bands are already tight.
 */
function SideLabel({
  lineup,
  side,
  orientation,
  animate,
  countMs,
}: {
  lineup: MatchLineup
  side: Side
  /** Which way the pitch is drawn, which decides the corner. */
  orientation: PitchOrientation
  /** Count the total rather than cutting to it — see {@link useCountUp}. */
  animate: boolean
  /** How long a count may take, from the replay's slot. */
  countMs: number
}) {
  /*
   * **The total moves with the same action the portrait does**, and it does so
   * without being told anything: it is the sum over a sheet whose figures have
   * already been wound back by {@link replayed}, so one player's points landing
   * *is* the club's total climbing by the same delta. Two counters, one cause.
   */
  const total = teamPoints(lineup)
  const { shown, trend } = useCountUp(total, { animate, durationMs: countMs })
  const name = lineup.team.name ?? lineup.team.symbol
  const label =
    total === undefined
      ? `${name}: noch keine Punkte`
      : `${name}: ${points(total)} Punkte in diesem Spiel`

  return (
    <span
      title={label}
      className={cn(
        'absolute z-10 flex items-center gap-1.5 rounded-full bg-black/45 px-1.5 py-0.5 backdrop-blur-sm',
        SIDE_LABEL_CLASS[orientation][side === 'home' ? 0 : 1],
      )}
    >
      <Avatar
        src={lineup.team.image}
        name={lineup.team.symbol}
        size={16}
        square
        className="bg-transparent"
      />
      <span
        aria-hidden="true"
        className="max-w-32 truncate text-[0.625rem] font-semibold text-white"
      >
        {lineup.team.symbol}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'nums shrink-0 text-[0.6875rem] font-bold transition-colors',
          total === undefined ? 'text-white/55' : 'text-white',
          trend !== undefined && TREND_CLASS[trend],
        )}
      >
        {points(shown)}
      </span>
      <span className="sr-only">{label}</span>
    </span>
  )
}

/**
 * One club's substitutes, as a **column** beside the other's.
 *
 * The real bench, not a Kickbase one — the players the club named in its squad
 * rather than in its eleven. **What the order says depends on the match.**
 * While it runs the column is who is *not on the pitch*: the ones who never
 * came on, and at the bottom the ones who have been taken off. Once it is over
 * — or before it starts — the column is the club's own bench with the players
 * who came on lifted to the **top, earliest first**, so it reads down the
 * afternoon.
 *
 * Either way it is worth the space: a manager's own player among these rows is
 * the answer to "why did he score nothing", and a row with an arrow carries a
 * figure that means something other than a full match.
 *
 * Rows rather than portraits, so each gets a name — and stacked rather than a
 * sideways-scrolling strip, because two benches side by side are meant to be
 * compared: rows at matching heights read against each other and nothing hides
 * off the edge waiting to be swiped into view.
 *
 * A row carries the **owning manager too**, and as its own inline avatar rather
 * than a badge stuck on a 24px portrait: an owned substitute is one of the more
 * interesting things on this screen, and at that size a corner badge is 12px of
 * unreadable mush.
 */
function BenchColumn({
  lineup,
  side,
  onOpen,
  animate = false,
  countMs = 0,
  isBeside = false,
}: {
  lineup: MatchLineup
  side: Side
  /**
   * Opens a row's [breakdown](../player/PlayerMatchEventsDialog.tsx) — the same
   * dialog a portrait on the grass opens, from the same hash.
   */
  onOpen: (player: MatchPlayer) => void
  /**
   * Count a row's figure rather than cutting to it — see {@link useCountUp}.
   *
   * Defaulted off, because the bench is drawn in two places and only one of
   * them replays: beside the landscape full-screen pitch, where a substitute
   * who came on and is scoring is one of the more interesting things on the
   * screen, and under the inline pitch, which is not streaming anything.
   */
  animate?: boolean
  /** How long a count may take, from the replay's slot. */
  countMs?: number
  /**
   * Drawn as a touchline beside the [full-screen](../ui/FullscreenPane.tsx)
   * landscape pitch rather than as a block under the page's own.
   *
   * Two things change and nothing else: the column takes a fixed width — wider
   * where the window has room for it, since the grass should keep every pixel
   * it can — and the rows scroll inside it. A club may name twelve
   * substitutes, and letting those set the height would squeeze the pitch,
   * which is the opposite of what full screen is for.
   */
  isBeside?: boolean
}) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col gap-1.5',
        isBeside && 'min-h-0 w-36 shrink-0 lg:w-48',
      )}
    >
      <h3 className="flex min-w-0 shrink-0 items-center gap-1.5 px-0.5 text-[0.625rem] font-semibold tracking-wider text-faint uppercase">
        <Avatar
          src={lineup.team.image}
          name={lineup.team.symbol}
          size={14}
          square
          className="bg-transparent"
        />
        <span className="truncate">Bank</span>
      </h3>

      {lineup.substitutes.length === 0 ? (
        <p className="rounded-card border border-line bg-surface px-2 py-3 text-center text-[0.6875rem] text-muted">
          Keine Ersatzspieler gemeldet
        </p>
      ) : (
        <ul
          className={cn(
            'flex flex-col gap-1',
            isBeside && 'min-h-0 flex-1 overflow-y-auto pr-0.5',
          )}
        >
          {lineup.substitutes.map((player) => (
            <BenchRow
              key={player.id}
              player={player}
              side={side}
              onOpen={onOpen}
              animate={animate}
              countMs={countMs}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * One substitute, as a row — and **a button, like the portraits on the grass**.
 *
 * It used to be a link to the player's page, which is the one question this
 * screen has *not* been opened to answer. A tap now opens the
 * [breakdown](../player/PlayerMatchEventsDialog.tsx) behind the figure at the
 * end of the row: for a man who came on that is the story of his twenty
 * minutes, and for one who never left the bench it is the answer to "why
 * nothing". The player's page is still one tap on, from the dialog's header —
 * the same trade the pitch's portraits made, and the reason the two now behave
 * alike.
 */
function BenchRow({
  player,
  side,
  onOpen,
  animate,
  countMs,
}: {
  player: MatchPlayer
  side: Side
  onOpen: (player: MatchPlayer) => void
  animate: boolean
  countMs: number
}) {
  const figure = matchPlayerFigure(player)
  const { shown, trend } = useCountUp(player.points, {
    animate,
    durationMs: countMs,
  })

  return (
    <li>
      <button
        type="button"
        onClick={() => {
          onOpen(player)
        }}
        title={playerLabel(player, figure)}
        className={cn(
          'flex w-full items-center gap-1.5 rounded-lg border border-line bg-surface px-1.5 py-1 text-left',
          'transition-colors hover:bg-surface-2',
          'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
          // Dimmed as a set: the heading says what they are, and a player who
          // actually came on has an arrow that should not be dimmed with them.
          player.role === undefined && 'opacity-75',
        )}
      >
        <Avatar
          src={player.image}
          name={player.name}
          size={24}
          className={cn('shrink-0 ring-1', RING_CLASS[side])}
        />

        <span className="min-w-0 flex-1 truncate text-[0.6875rem] font-medium text-ink">
          {player.name}
        </span>

        {/* The owner **inline**, not as a corner badge on the portrait. On the
            grass a badge is the only option and 26px of it is legible; on a
            24px bench avatar the same badge is 12px of mush — which is exactly
            how the lineup-probability icon failed on the squad pitch. A row
            has room for a second avatar of its own, so it gets one. */}
        {player.owner !== undefined && (
          <OwnerBadge owner={player.owner} size={16} />
        )}

        {player.role !== undefined && <MatchRoleMark role={player.role} />}

        <span
          className={cn(
            'nums shrink-0 text-[0.6875rem] font-semibold transition-colors',
            isScore(figure) ? 'text-ink' : 'text-faint',
            trend !== undefined && TREND_CLASS[trend],
          )}
        >
          {shown === undefined ? figureLabel(figure) : points(shown)}
        </span>
      </button>
    </li>
  )
}
