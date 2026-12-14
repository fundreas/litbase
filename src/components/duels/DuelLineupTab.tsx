import { Link } from 'react-router'

import { breakdownFixtureFrom } from '@/api/hooks/usePlayerMatchEvents'
import type { RosterMarketValue } from '@/api/hooks/useRosterMarketValue'
import {
  type DuelPlayer,
  type DuelRoster,
  type PositionKey,
} from '@/api/models'
import { BenchMark } from '@/components/player/BenchMark'
import { DuelMarketValueFigure } from '@/components/duels/DuelMarketValueFigure'
import { PlayerMatchEventsDialog } from '@/components/player/PlayerMatchEventsDialog'
import {
  RosterBand,
  RosterBenchRow,
  type RosterRing,
} from '@/components/roster/RosterPitch'
import { ProjectedPointsFigure } from '@/components/squad/ExpectedPointsBadge'
import { Pitch } from '@/components/squad/Pitch'
import {
  fitPitchMetrics,
  pitchHeightForWidth,
  pitchGridClass,
  ROW_ORDER,
  ROW_ORDER_MIRRORED,
  SIDE_LABEL_CLASS,
  usePitchBox,
  usePitchOrientation,
  type PitchOrientation,
} from '@/components/squad/pitchMetrics'
import { PitchSubtitleToggle } from '@/components/squad/PitchSubtitle'
import { useExpectedPointsView } from '@/components/squad/useExpectedPointsView'
import { Avatar } from '@/components/ui/Avatar'
import {
  FullscreenButton,
  FullscreenPane,
} from '@/components/ui/FullscreenPane'
import { cn } from '@/lib/cn'
import {
  isProjection,
  projectedPointsTotal,
  type ExpectedPointsView,
  type ProjectedPoints,
} from '@/lib/expectedPoints'
import { useHashModal } from '@/lib/useHashModal'
import { useMemo, type ReactNode } from 'react'

/** The grid's own `py-3`, which its `min-height` has to include. */
const GRID_PADDING_Y = 24
/**
 * What the page keeps of a screen while the pitch is on it — the bottom tab
 * bar and a sliver of the header above, so the pitch reads as part of a page
 * rather than as a second full-screen mode.
 */
const PAGE_CHROME_HEIGHT = 96

/**
 * Which half of the pitch a player belongs to, and therefore how they are
 * drawn. The top side keeps the white ring the squad's own pitches use; the
 * bottom side takes the accent, so a glance at a portrait says whose it is
 * without reading anything.
 *
 * The cards themselves are the shared
 * [roster pieces](../roster/RosterPitch.tsx), which know only about a ring —
 * "top" and "bottom" are this page's idea, and only this page's.
 */
type Side = 'top' | 'bottom'

const RING: Record<Side, RosterRing> = { top: 'light', bottom: 'accent' }

/**
 * Both elevens on **one pitch, facing each other** — the first manager's
 * keeper at the top, the second's at the bottom, strikers either side of the
 * halfway line, exactly as the fixture would be drawn.
 *
 * This replaced two stacked lists of rows. The rows carried more per player (a
 * fixture, a status word, a position) and still lost the thing a duel is
 * actually about: the shape of two teams against each other, and where the
 * points are coming from. A pitch answers "who is carrying this" in one look,
 * and the [Rangliste](./DuelRankingTab.tsx) is one tap away for the detail.
 *
 * **Eight bands, not four.** The top half runs keeper → defence → midfield →
 * attack downwards ({@link ROW_ORDER_MIRRORED}) and the bottom half runs the
 * usual way up ({@link ROW_ORDER}), so the two attacks meet in the middle. The
 * card sizing has to be told there are eight of them, or every portrait is
 * budgeted twice the height it has.
 *
 * **Portraits carry a picture and a points figure, nothing else.** At 22
 * players on a phone a name under each is unreadable and a fixture badge is
 * noise; the points are the only number that changes and the only one worth
 * reading off a pitch.
 *
 * **And there is a way to make them bigger.** The corner opens the pitch
 * [full screen](../ui/FullscreenPane.tsx), which is the answer to the one
 * complaint 22 portraits on a phone will always have: the page header steps
 * aside, the pitch measures the whole viewport, and the same sizing search
 * hands every card the extra room. The `summary` the page passes becomes the
 * bar at the top, so the two totals stay on screen — they are the reason to be
 * looking at all.
 *
 * **Full screen and on its side, the benches come with it** — manager one's
 * column, the grass, manager two's, in the order the header pairs them. There
 * is nothing underneath to scroll to on that screen, and a window with the
 * whole pitch in it has width to lend, so the half of a duel that the grass
 * cannot show comes along. Upright they stay behind: eight bands plus two
 * columns in a portrait window is the page underneath again.
 */
export function DuelLineupTab({
  rosters,
  viewerId,
  summary,
  day,
  leagueId,
  marketValues,
}: {
  rosters: [DuelRoster, DuelRoster]
  viewerId?: string
  /** Drawn in the full-screen bar in place of the app's header. */
  summary?: ReactNode
  /** The matchday, which with the player addresses his action breakdown. */
  day: number | undefined
  leagueId: string | undefined
  /**
   * **What each side was worth when the matchday kicked off**, in the order
   * the rosters are in. The eleven's total goes on that side's name plate, the
   * whole squad's on its bench — see {@link SideLabel} and {@link BenchColumn}
   * — and the **per-player** figures behind those totals feed the plates,
   * where the chip is set to the
   * [market-value reading](../squad/PitchSubtitle.tsx).
   */
  marketValues?: [RosterMarketValue, RosterMarketValue]
}) {
  const [top, bottom] = rosters

  /**
   * **What each of these twenty-two is expected to score**, for the matches
   * that have not started — the reader's own guesses where he has entered any,
   * the [model's](../../api/hooks/usePointcast.ts) prediction everywhere else.
   *
   * The point of a duel before the weekend is *am I ahead on paper*, and until
   * now this page could only answer it after the fact. Both elevens read the
   * same figures, off one cached file: a prediction is a property of a player
   * and a matchday, not of whose team he happens to be in.
   */
  const expected = useExpectedPointsView(day)

  /*
   * **Where each eleven is heading**, not only where it stands: every real
   * score already in, plus an expected figure for every match still to come.
   * One per side, in the corner plate that names the manager — a duel read
   * before the weekend is two projections against each other, and the
   * scoreline above can only ever be two facts about the past.
   */
  const projected: [ProjectedPoints, ProjectedPoints] = [
    projectedPointsTotal(top.lineup, expected),
    projectedPointsTotal(bottom.lineup, expected),
  ]
  const { ref, box } = usePitchBox()
  /**
   * Both of this tab's modals live in the URL — `#fullscreen`, and
   * `#player:<id>` for a portrait's breakdown, stacking as
   * `#fullscreen/player:4711` when the sheet is opened from the big pitch. So
   * the back gesture peels them off one at a time in the order they went on,
   * and a refresh lands back on the pitch, full screen and all. See
   * [`useHashModal`](../../lib/useHashModal.ts).
   */
  const fullscreen = useHashModal('fullscreen')
  const breakdown = useHashModal('player')

  /**
   * Portrait on a phone, on its side from `lg` up — and full screen on a phone
   * held sideways, where the pitch is the whole glass. The two halves then sit
   * **left and right** rather than top and bottom: the arrangement the
   * scoreline in the header already uses, and the one a landscape viewport has
   * the room for.
   */
  const orientation = usePitchOrientation({ isFullscreen: fullscreen.isOpen })

  /*
   * The tapped player, found back among the 44 on the page — **the benches
   * included**. A bench player's number is exactly as unexplained as a fielded
   * one's, and "why did he score nothing" is the question a bench is on screen
   * to raise, so a row opens the same breakdown a portrait does. A hash naming
   * somebody since substituted out of the payload still opens nothing.
   */
  const openPlayer = [
    ...top.lineup,
    ...top.bench,
    ...bottom.lineup,
    ...bottom.bench,
  ].find((player) => player.id === breakdown.id)
  const openBreakdown = (player: DuelPlayer) => {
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
        ...ROW_ORDER_MIRRORED.map((position) => countAt(top.lineup, position)),
        ...ROW_ORDER.map((position) => countAt(bottom.lineup, position)),
      ),
    [top.lineup, bottom.lineup],
  )

  const metrics = useMemo(
    () =>
      fitPitchMetrics(box, busiestBand, {
        rows: ROW_ORDER.length * 2,
        plate: 'crested',
        orientation,
      }),
    [box, busiestBand, orientation],
  )

  /* **On the page, a portrait pitch grows to what its width can carry.** Eight
     bands in the old fixed 34rem left every portrait at the 30px floor on a
     phone with the grass two-thirds empty, because the height ran out long
     before the width did. The page scrolls anyway, so the pitch now asks for
     the height its widest band's cards need — up to one screen of it, less
     the room the page's own bars take, so both elevens stay in one view. Full
     screen and landscape are handed a box and keep filling it. */
  const grownHeight = useMemo(() => {
    if (orientation !== 'portrait' || fullscreen.isOpen) return undefined
    const height = pitchHeightForWidth(box.width, busiestBand, {
      rows: ROW_ORDER.length * 2,
      plate: 'crested',
      maxHeight: window.innerHeight - PAGE_CHROME_HEIGHT - GRID_PADDING_Y,
    })
    return height === undefined ? undefined : height + GRID_PADDING_Y
  }, [box.width, busiestBand, orientation, fullscreen.isOpen])

  /*
   * One pitch, drawn in whichever of the two places is showing — inline under
   * the page header, or alone on the screen. Deliberately **not** two copies:
   * a second one would measure a box nobody is looking at and size its cards
   * from it, and the whole point of the full-screen view is that the measuring
   * follows the space the pitch actually has.
   *
   * `min-h-[34rem]` is the floor that keeps eight bands legible on a phone
   * inline — below it the page scrolls instead of the cards shrinking further.
   * It grew from 30rem when the plates took their second line: 544px is
   * exactly eight floor-sized named cards plus the grid's own padding, so the
   * tightest phone gets a full pitch rather than a clipped one.
   * Full screen there is no page to scroll and nothing under the pitch to make
   * room for, so the floor comes off and the pitch takes the viewport exactly.
   */
  const pitch = (
    <Pitch
      orientation={orientation}
      className={fullscreen.isOpen ? 'min-h-0 flex-1' : 'min-h-[34rem] flex-1'}
    >
      {/* Name plates in the corners rather than a legend: the header pairs
          the managers left and right, the pitch stacks them top and bottom,
          and something has to bridge those two arrangements. */}
      <SideLabel
        roster={top}
        side="top"
        isViewer={top.manager.id === viewerId}
        leagueId={leagueId}
        day={day}
        projected={projected[0]}
        marketValue={marketValues?.[0]}
        orientation={orientation}
      />

      {/* The one corner the two name plates leave free. Gone once the pitch is
          full screen: there is nothing further to expand into, and the bar's ✗
          is the way back. */}
      {!fullscreen.isOpen && (
        <FullscreenButton
          label="Aufstellung im Vollbild"
          onClick={() => {
            fullscreen.open()
          }}
        />
      )}

      {/* What the plates say — beside the full-screen button, and in its place
          once that one is gone. Twenty-two plates is where the choice earns
          most: a pitch of crests says which of the two elevens has the easier
          weekend, which no column of numbers does. */}
      <PitchSubtitleToggle
        className={cn(
          'absolute top-1',
          fullscreen.isOpen ? 'right-1' : 'right-10',
        )}
      />

      <div
        ref={ref}
        style={{ minHeight: grownHeight }}
        className={cn(
          'grid min-h-0 min-w-0 flex-1 px-2 py-3',
          pitchGridClass(ROW_ORDER.length * 2, orientation),
        )}
      >
        {ROW_ORDER_MIRRORED.map((position) => (
          <RosterBand
            key={`top-${position}`}
            players={top.lineup.filter((p) => p.position === position)}
            metrics={metrics}
            ring={RING.top}
            onOpen={openBreakdown}
            expected={expected}
            marketValues={marketValues?.[0].byPlayerId}
            orientation={orientation}
          />
        ))}
        {ROW_ORDER.map((position) => (
          <RosterBand
            key={`bottom-${position}`}
            players={bottom.lineup.filter((p) => p.position === position)}
            metrics={metrics}
            ring={RING.bottom}
            onOpen={openBreakdown}
            expected={expected}
            marketValues={marketValues?.[1].byPlayerId}
            orientation={orientation}
          />
        ))}
      </div>

      <SideLabel
        roster={bottom}
        side="bottom"
        isViewer={bottom.manager.id === viewerId}
        leagueId={leagueId}
        day={day}
        projected={projected[1]}
        marketValue={marketValues?.[1]}
        orientation={orientation}
      />
    </Pitch>
  )

  /* Mounted in both layouts — a portrait is tappable full screen too, and the
     dialog sits above the pane at its own z-index. */
  const breakdownDialog = (
    <>
      {/* The breakdown for whichever portrait was tapped. Its header links to
          the **player**, not the match: a duel is read to find out whose
          players are carrying it, so the next question is about the man rather
          than the fixture — the opposite of the squad's live view, where you
          already know the men and want the match. */}
      {openPlayer?.fixture !== undefined && day !== undefined && (
        <PlayerMatchEventsDialog
          key={openPlayer.id}
          fixture={breakdownFixtureFrom(
            openPlayer.fixture,
            day,
            openPlayer.points,
            { match: openPlayer.live, teamId: openPlayer.teamId },
          )}
          playerId={openPlayer.id}
          playerName={openPlayer.name}
          playerImage={openPlayer.image}
          leagueId={leagueId}
          to={
            leagueId === undefined
              ? undefined
              : `/leagues/${leagueId}/players/${openPlayer.id}`
          }
          onClose={breakdown.close}
        />
      )}
    </>
  )

  if (fullscreen.isOpen) {
    return (
      <FullscreenPane
        open
        onOpenChange={fullscreen.setOpen}
        title="Aufstellung im Vollbild"
        summary={summary}
      >
        {orientation === 'landscape' ? (
          /* **Three columns: one bench, the grass, the other** — the
             arrangement the [match page](../matchday/MatchLineupTab.tsx) uses,
             for the same reasons. The columns keep the header's own order,
             manager one left and manager two right, which on a landscape pitch
             is also which half of the grass is whose.

             It is worth the width *here* and nowhere else: full screen the
             pitch has the whole window, and it is the one view with nothing
             underneath to scroll to — so the two benches, which are half of
             what decides a duel, come along rather than being left behind. */
          <div className="flex min-h-0 flex-1 items-stretch gap-2">
            <BenchColumn
              roster={top}
              side="top"
              expected={expected}
              onOpen={openBreakdown}
              marketValue={marketValues?.[0]}
              isBeside
            />
            {/* The pitch's own `flex-1` grows it *down* the column, so it needs
                a column of its own inside this row. `min-w-0` lets it give way
                to the two fixed benches rather than overflowing the window. */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">{pitch}</div>
            <BenchColumn
              roster={bottom}
              side="bottom"
              expected={expected}
              onOpen={openBreakdown}
              marketValue={marketValues?.[1]}
              isBeside
            />
          </div>
        ) : (
          /* Upright, the benches stay behind: eight bands plus two columns in a
             portrait window is the page underneath again, and this screen
             exists to make the *grass* bigger. */
          pitch
        )}
        {breakdownDialog}
      </FullscreenPane>
    )
  }

  return (
    /* `min-h-0 flex-1` so the pitch can claim whatever height the page has
       left after the benches, rather than sitting at its floor on a desktop. */
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {pitch}

      {/* Two columns underneath, laid out the way the header is: manager one on
          the left, manager two on the right. A portrait pitch has to stack them
          top and bottom to make them face each other, so the benches keep the
          left/right arrangement the scoreline established and the corner labels
          bridge the two. Full screen they move beside the grass; see above. */}
      <div className="grid grid-cols-2 gap-2">
        <BenchColumn
          roster={top}
          side="top"
          expected={expected}
          onOpen={openBreakdown}
          marketValue={marketValues?.[0]}
        />
        <BenchColumn
          roster={bottom}
          side="bottom"
          expected={expected}
          onOpen={openBreakdown}
          marketValue={marketValues?.[1]}
        />
      </div>

      {breakdownDialog}
    </div>
  )
}

function countAt(lineup: DuelPlayer[], position: PositionKey): number {
  return lineup.filter((player) => player.position === position).length
}

/**
 * Whose half this is, in the corner of the pitch — **and the way to them.**
 *
 * Absolutely positioned so it costs the bands no height: the pitch is the
 * scarcest space on the page and eight bands are already tight. Which corner
 * follows the orientation — see
 * [`SIDE_LABEL_CLASS`](../squad/pitchMetrics.ts).
 *
 * A plate is small for a tap target, and it is the only thing on this pitch
 * naming a manager — the portraits are the players' and belong to the
 * breakdown. So it links to [their page](../../pages/ManagerDetailPage.tsx),
 * with the matchday riding along, which is where the same eleven is drawn at
 * twice the size with a bench you can read.
 *
 * **And what this eleven cost.** The market value of the fielded players as it
 * stood at kick-off sits on the plate, **on a line of its own under the name**,
 * because *what he put on the grass* is a fact about the grass — a strip above
 * the pitch saying the same thing made the reader look away from the thing it
 * was about. The whole squad's total is on that manager's
 * [bench](#BenchColumn), which is where the rest of the players are.
 *
 * It rode beside the projection for a while and the row was simply too long:
 * a name, a four-digit projection and `12,346 M €` is more than the corner of
 * a pitch can hold on a phone, and the half that gave way was the manager's
 * name — truncated to `max-w-20`, which on a pitch whose whole job is telling
 * two managers apart is the wrong thing to spend. Stacked, the top line is the
 * pair that is read together (*who, and where is he heading*) and the money
 * sits under it, dimmer: it does not move, and it is there to be found rather
 * than watched.
 */
function SideLabel({
  roster,
  side,
  isViewer,
  leagueId,
  day,
  projected,
  marketValue,
  orientation,
}: {
  roster: DuelRoster
  side: Side
  isViewer: boolean
  leagueId: string | undefined
  day: number | undefined
  /** Where this eleven is heading, when any of it is still ahead. */
  projected: ProjectedPoints
  /** What the eleven was worth at kick-off; absent until the lookups land. */
  marketValue?: RosterMarketValue
  /** Which way the pitch is drawn, which decides the corner. */
  orientation: PitchOrientation
}) {
  const body = (
    <>
      <Avatar src={roster.manager.image} name={roster.manager.name} size={16} />
      {/* The two lines, as one column beside the face — so the money lines up
          under the name rather than under the avatar. */}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-1.5">
          {/* `max-w-28` again, now that the money has a line of its own: the
              name only gives up width to the projection beside it. */}
          <span className="max-w-28 truncate text-[0.625rem] font-semibold text-white">
            {roster.manager.name}
            {isViewer && <span className="ml-1 text-accent">du</span>}
          </span>
          {/* Gone once every match is settled: the scoreline in the header is
              then the whole story. */}
          {isProjection(projected) && (
            <ProjectedPointsFigure
              projected={projected}
              iconSize={8}
              className="text-[0.625rem]"
            />
          )}
        </span>
        {/* **What the eleven was worth at kick-off**, under the pair above and
            dimmer than either — it does not move, and nothing else on the
            plate waits on it. Draws nothing at all until the lookups land, and
            the plate is simply one line until then. */}
        <DuelMarketValueFigure
          value={marketValue}
          kind="lineup"
          iconSize={8}
          className="text-[0.625rem] text-white/70"
        />
      </span>
    </>
  )

  /* `rounded-lg`, not the pill it was: a two-line plate in a full round is a
     lozenge with air in both corners, and this is the same shape the manager
     page's own [total plate](../manager/ManagerLineupTab.tsx) wears. */
  const className = cn(
    'absolute z-10 flex items-center gap-1.5 rounded-lg bg-black/45 px-1.5 py-0.5 backdrop-blur-sm',
    SIDE_LABEL_CLASS[orientation][side === 'top' ? 0 : 1],
  )

  if (leagueId === undefined) {
    return <span className={className}>{body}</span>
  }

  return (
    <Link
      to={`/leagues/${leagueId}/managers/${roster.manager.id}?day=${String(day ?? '')}`}
      title={`${roster.manager.name} ansehen`}
      className={cn(className, 'transition-colors hover:bg-black/65')}
    >
      {body}
    </Link>
  )
}

/**
 * One manager's unfielded players, as a **column** beside the other's.
 *
 * They scored what they scored and it did not count — which is exactly why
 * they are shown: a bench outscoring the eleven is the most interesting thing
 * a duel can tell you, and the [Rangliste](./DuelRankingTab.tsx) ranks the two
 * together.
 *
 * Stacked rather than a sideways-scrolling strip, because two benches side by
 * side are meant to be *compared*: rows at matching heights read against each
 * other, and nothing is hidden off the edge waiting to be swiped into view.
 * A row spells the name out where a plate on the grass truncates it.
 *
 * **A row opens the same breakdown a portrait does.** See {@link BenchColumn}'s
 * `onOpen`.
 *
 * Dimmed as a set rather than tagged one by one — the heading says what they
 * are, and repeating "Bank" down every row is noise.
 *
 * **The heading carries the whole squad's market value at kick-off**, pushed
 * to the right end of the row. It belongs here rather than on the grass
 * because the bench is the half of the squad the pitch cannot show, and a
 * total that counted twenty-two players while sitting over eleven of them read
 * as the eleven's. The two headings are a grid row apart, so the two figures
 * are at the same height and can be read against each other — the same reason
 * the rows below them are stacked rather than scrolled.
 */
function BenchColumn({
  roster,
  side,
  expected,
  onOpen,
  marketValue,
  isBeside = false,
}: {
  roster: DuelRoster
  side: Side
  /** This matchday's expected points, for the matches still to come. */
  expected: ExpectedPointsView
  /**
   * Opens a row's [breakdown](../player/PlayerMatchEventsDialog.tsx) — the same
   * dialog a portrait on the grass opens, from the same hash.
   */
  onOpen: (player: DuelPlayer) => void
  /** What the whole squad was worth at kick-off — see above. */
  marketValue?: RosterMarketValue
  /**
   * Drawn as a touchline beside the [full-screen](../ui/FullscreenPane.tsx)
   * landscape pitch rather than as a block under the page's own.
   *
   * Two things change and nothing else: the column takes a fixed width — wider
   * where the window has room for it, since the grass should keep every pixel
   * it can — and the rows scroll inside it. A bench is seven or more rows
   * deep, and letting those set the height would squeeze the pitch, which is
   * the opposite of what full screen is for.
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
      {/* The armchair is what says "bench" here — the column is otherwise just
          a manager's name over some players, and the word would eat width a
          truncated name needs. */}
      <h3 className="flex min-w-0 shrink-0 items-center gap-1.5 px-0.5 text-[0.625rem] font-semibold tracking-wider text-faint uppercase">
        <Avatar
          src={roster.manager.image}
          name={roster.manager.name}
          size={14}
        />
        <span className="truncate">{roster.manager.name}</span>
        <BenchMark size={12} />
        {/* `ml-auto` rather than a `justify-between` row: the name is what
            gives way when the column is narrow, and the figure keeps the right
            edge so the two columns' totals line up. */}
        <DuelMarketValueFigure
          value={marketValue}
          kind="squad"
          iconSize={10}
          className="ml-auto text-[0.625rem] font-semibold tracking-normal text-muted normal-case"
        />
      </h3>

      {roster.bench.length === 0 ? (
        <p className="rounded-card border border-line bg-surface px-2 py-3 text-center text-[0.6875rem] text-muted">
          Alle Spieler aufgestellt
        </p>
      ) : (
        /* Dimmed as a set, on the list rather than per row: the heading says
           what these are. The rows are the shared
           [bench row](../roster/RosterPitch.tsx), and they open the **same
           breakdown** a portrait does: a substitute's figure is exactly as
           unexplained as a starter's, and a bench row that answered nothing
           when tapped was the one card on this page that did not. */
        <ul
          className={cn(
            'flex flex-col gap-1 opacity-75',
            isBeside && 'min-h-0 flex-1 overflow-y-auto pr-0.5',
          )}
        >
          {roster.bench.map((player) => (
            <RosterBenchRow
              key={player.id}
              player={player}
              ring={RING[side]}
              onOpen={onOpen}
              expected={expected}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
