import {
  isBeforeKickoff,
  isSettled,
  playerFigure,
  TEAM_SHEET_ROLE_LABEL,
  type DuelPlayer,
  type StartProbability,
} from '@/api/models'
import { BenchMark } from '@/components/player/BenchMark'
import {
  figureDescription,
  figureLabel,
  isScore,
} from '@/components/player/playerFigure'
import { TeamSheetMark } from '@/components/player/TeamSheetMark'
import { ExpectedPointsBadge } from '@/components/squad/ExpectedPointsBadge'
import {
  expectedDescription,
  forecastComparison,
} from '@/components/squad/expectedPointsLabels'
import {
  PITCH_BAND_CLASS,
  type PitchOrientation,
  type PlayerMetrics,
} from '@/components/squad/pitchMetrics'
import {
  startProbabilityMark,
  teamSheetMark,
} from '@/components/player/cornerMarks'
import { MatchupAvatar } from '@/components/player/MatchupAvatar'
import {
  PitchNameLine,
  PitchSubtitleLine,
} from '@/components/squad/PitchSubtitle'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import type {
  ExpectedPointsEntry,
  ExpectedPointsView,
} from '@/lib/expectedPoints'

/**
 * **What he is expected to score, where his match has not started.**
 *
 * One helper for all three pieces below, so the pitch and the bench cannot
 * disagree about when the figure appears: the view answers *which* figure —
 * the reader's own guess, else the model's prediction —
 * [`isBeforeKickoff`](../../api/models.ts) answers *whether it is still worth
 * showing*. `undefined` view is every caller that has no matchday to file a
 * figure under, and every screen that has not been given one.
 */
function expectedFor(
  player: DuelPlayer,
  expected: ExpectedPointsView | undefined,
): ExpectedPointsEntry | undefined {
  if (expected === undefined || !isBeforeKickoff(player)) return undefined
  return expected.entry(player.id)
}

/**
 * **What the model predicted for him, now that the match is over.**
 *
 * The same shape as {@link expectedFor} at the other end of the match, and the
 * same reason for existing: the pitch and the bench must agree about when the
 * figure appears. Strictly the model's own number — a guess the reader typed
 * cannot stand in for it here, because the point of the pair is marking the
 * model against a result it could not see coming.
 */
function forecastFor(
  player: DuelPlayer,
  expected: ExpectedPointsView | undefined,
): number | undefined {
  if (expected === undefined || !isSettled(player)) return undefined
  return expected.forecast(player.id)
}

/**
 * The pieces a **read-only matchday roster** is drawn from — a portrait on the
 * grass, a band of them, and a bench row.
 *
 * Extracted from [`DuelLineupTab`](../duels/DuelLineupTab.tsx) once a second
 * page drew the same thing: that one puts two elevens on one pitch facing each
 * other, the [manager page](../manager/ManagerLineupTab.tsx) puts one eleven on
 * its own. Both read a [`DuelPlayer`](../../api/models.ts) — the shape a
 * matchday roster produces, whether or not there is a duel — and both want the
 * identical card, or the same player would be a different size and a different
 * colour on two screens one tap apart.
 *
 * What is *not* here: the pitch itself, the bands' arrangement, the benches'
 * layout and every modal. Those are where the two pages genuinely differ, and
 * a shared component with a `sides` flag would have been the two of them
 * wearing one coat.
 *
 * These are read-only. The squad's own [editor](../squad/LineupTab.tsx) has its
 * own card: the same name plate, but a fixture badge on its second line and a
 * remove control over the face, and its portraits are drag handles.
 */

/**
 * How a portrait is ringed — which is how a reader tells whose it is.
 *
 * `light` is the squad's own pitches, and the top half of a duel. `accent` is
 * the bottom half, so a glance at a duel says which eleven is which without
 * reading a name.
 */
export type RosterRing = 'light' | 'accent'

const RING_CLASS: Record<RosterRing, string> = {
  light: 'ring-white/75',
  accent: 'ring-accent/80',
}

/**
 * One position's players, side by side — or stacked, on a
 * [landscape](../squad/pitchMetrics.ts) pitch, where the bands are columns.
 */
export function RosterBand({
  players,
  metrics,
  ring,
  onOpen,
  expected,
  marketValues,
  startProbabilities,
  orientation = 'portrait',
}: {
  /** Start probabilities by player id — see {@link RosterPortrait}. */
  startProbabilities?: ReadonlyMap<string, StartProbability> | undefined
  players: DuelPlayer[]
  metrics: PlayerMetrics
  ring: RosterRing
  onOpen: (player: DuelPlayer) => void
  /** This matchday's expected points, for the matches still to come. */
  expected?: ExpectedPointsView
  /** What each of them was worth that matchday — see {@link RosterPortrait}. */
  marketValues?: ReadonlyMap<string, number>
  /** Which way the band runs — see {@link PitchOrientation}. */
  orientation?: PitchOrientation
}) {
  return (
    /* `flex-nowrap` + `overflow-hidden` for the reason the squad's pitch
       documents at length: wrapping turns pressure along the band into
       pressure across it, which feeds back into the sizing and oscillates. The
       caller's fit already guarantees the busiest band fits, so clipping is a
       backstop. */
    <div className={PITCH_BAND_CLASS[orientation]}>
      {players.map((player) => (
        <RosterPortrait
          key={player.id}
          player={player}
          metrics={metrics}
          ring={ring}
          onOpen={onOpen}
          expected={expected}
          marketValue={marketValues?.get(player.id)}
          startProbability={startProbabilities?.get(player.id)}
        />
      ))}
    </div>
  )
}

/**
 * A portrait, **his name**, and one line about him — the points, the
 * opponent's crest or the kick-off, whichever the reader has the pitch set to.
 * That line is [`PitchSubtitleLine`](../squad/PitchSubtitle.tsx), shared with
 * the squad's own two pitches; what follows is about its default, the figure.
 *
 * The figure is the points, what he is **expected** to score while his match is
 * still to come, or the kick-off time when nothing expects anything of him —
 * see [`playerFigure()`](../../api/models.ts).
 *
 * **The expected figure outranks the kick-off time**, because the plate holds
 * exactly one number and the two are answers to different questions: *when*
 * versus *what for*. Before a kick-off a pitch of eleven identical `Sa` plates
 * says almost nothing, and eleven expected figures say what the eleven is
 * worth — which is the question a lineup is looked at to answer. The time is
 * not lost: it stays in the card's tooltip, spelled out in full beside the
 * figure it gave its place to.
 *
 * It wears the **target glyph** and the two colours the chips use — accent
 * green for the reader's own guess, orange for the model's prediction — via
 * [`ExpectedPointsFigure`](../squad/ExpectedPointsBadge.tsx), so one
 * distinction has one vocabulary across the app. The glyph is what keeps the
 * plate from reading as points already scored, which is the one thing a number
 * over a portrait on a pitch is otherwise taken for.
 *
 * It is **in the plate rather than on the portrait**: the corner is the
 * [team sheet's](../player/TeamSheetMark.tsx), and that mark appears in
 * exactly this window — the hour before a kick-off — so a second corner badge
 * would have to displace the one thing that can say the striker is not in the
 * eighteen. The glyph belongs next to the figure it qualifies anyway.
 *
 * The figure is tinted **only while the player's match is running**, otherwise
 * — the one state that is going to change, and so the only one worth spotting
 * across a pitch of eleven or twenty-two. A real score is drawn at full
 * contrast and a placeholder (a kick-off day or time, a dash) stays quiet, so
 * the eye finds the numbers first. A running match and an expected figure
 * cannot coexist, which is what keeps the accent green unambiguous: it is a
 * live score before kick-off has happened to nobody, and a guess afterwards to
 * nobody either.
 *
 * The corner carries the [club's team sheet](../player/TeamSheetMark.tsx) in
 * the hour a sheet exists and the match has not started, and nothing at all
 * outside it. That is the one time a pitch of unstarted elevens has anything to
 * separate its identical `Sa` plates.
 *
 * A portrait is a **button, not a link**: the number on the plate is the one
 * thing on the page that cannot be explained by looking at it. A tap opens the
 * [breakdown](../player/PlayerMatchEventsDialog.tsx) — the actions behind that
 * figure — and the player's own page is a tap further on, from the dialog's
 * header. There is nothing to open without a fixture: a player whose club has
 * no match that matchday has no actions to break down.
 */
export function RosterPortrait({
  player,
  metrics,
  ring,
  onOpen,
  expected,
  marketValue,
  startProbability,
}: {
  player: DuelPlayer
  metrics: PlayerMetrics
  ring: RosterRing
  onOpen: (player: DuelPlayer) => void
  /** Will he start, as Kickbase rates it — drawn until a team sheet exists. */
  startProbability?: StartProbability | undefined
  /** This matchday's expected points, for the matches still to come. */
  expected?: ExpectedPointsView
  /**
   * What he was worth when this matchday kicked off, in € — the plate's
   * [market-value reading](../squad/PitchSubtitle.tsx), where the page has
   * fetched the figures and the chip is set to it. `undefined` is simply a
   * crest with nothing beside it.
   */
  marketValue?: number
}) {
  const isRunning = player.status === 'playing'
  const figure = playerFigure(player)
  const entry = expectedFor(player, expected)
  const forecast = forecastFor(player, expected)
  const canOpen = player.fixture !== undefined
  /* **The club's sheet outranks the prediction**: both answer *will he start*,
     and once the sheet exists one of them is known. Before it, and only while
     his match is still to come, the corner carries the start probability —
     the same badge the squad's own lineup editor draws. */
  const mark =
    player.sheet !== undefined
      ? teamSheetMark(player.sheet)
      : startProbability !== undefined && isBeforeKickoff(player)
        ? startProbabilityMark(startProbability)
        : undefined

  const Shell = canOpen ? 'button' : 'span'

  /* Both halves when the expected figure has taken the plate: what it is, and
     the kick-off it displaced. A tooltip is the one place on a pitch with room
     to say both — and the one place with room to spell the settled player's
     pair out as a comparison rather than two numbers and a dot. */
  const title =
    entry !== undefined
      ? `${player.name}: ${expectedDescription(entry)} · ${figureDescription(figure)}`
      : forecast !== undefined && figure.kind === 'points'
        ? `${player.name}: ${forecastComparison(figure.points, forecast)}`
        : `${player.name}: ${figureDescription(figure)}`

  return (
    <Shell
      {...(canOpen
        ? {
            type: 'button' as const,
            onClick: () => {
              onOpen(player)
            },
          }
        : {})}
      title={title}
      style={{ width: metrics.width }}
      className={cn(
        'flex shrink-0 flex-col items-center rounded-lg p-1',
        canOpen &&
          'transition-colors hover:bg-black/20 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
      )}
    >
      <span className="relative">
        <MatchupAvatar
          src={player.image}
          name={player.name}
          size={metrics.avatar}
          fixture={player.fixture}
          className={cn('ring-2', RING_CLASS[ring])}
        />
      </span>
      {/* Two lines: **who he is**, then his one figure.

          The name went on for the reason a pitch of portraits exists at all —
          to be read across, not tapped one by one. Twenty-two faces at 30px
          are twenty-two strangers otherwise, and the figure alone answers
          *how many* without ever answering *who*. It is the same plate the
          squad's own pitches have always drawn, so one vocabulary covers
          every pitch in the app.

          `px-0.5` rather than `px-1`: on a phone's eight-band pitch the plate
          is about 42px, and those four pixels of padding are two characters
          of surname. */}
      <span
        style={{
          width: metrics.plateWidth,
          marginTop: -metrics.plateOverlap,
          fontSize: metrics.nameFontSize,
        }}
        className="relative flex flex-col items-center rounded bg-black/70 px-0.5 py-0.5 leading-tight"
      >
        <PitchNameLine
          name={player.name}
          fixture={player.fixture}
          metrics={metrics}
        />
        {/* Whichever reading the pitch is set to. The opponent is in the
            portrait above — see
            [`MatchupAvatar`](../player/MatchupAvatar.tsx). Shared with the
            squad's own two pitches, so one player is the same two lines
            everywhere. */}
        <PitchSubtitleLine
          figure={figure}
          fixture={player.fixture}
          expected={entry}
          forecast={forecast}
          marketValue={marketValue}
          mark={mark}
          metrics={metrics}
          isRunning={isRunning}
        />
      </span>
    </Shell>
  )
}

/**
 * One unfielded player, as a row.
 *
 * A bench player scored what they scored and it did not count — which is
 * exactly why they are shown: a bench outscoring the eleven is the most
 * interesting thing a matchday can tell you. A row has the width to spell the
 * name out where a plate on the grass truncates it, and to put the expected
 * figure *beside* the points rather than in their place.
 *
 * Dimmed as a set by whoever lists them rather than tagged one by one — the
 * heading above says what they are, and repeating "Bank" down every row is
 * noise.
 *
 * **The expected chip sits beside the figure here rather than replacing it**,
 * because a row has the width a plate does not. On the bench that figure is
 * the interesting one: an expected 240 next to the armchair is the question
 * *why is he not on the pitch*, and it is exactly the question a bench is on
 * screen to raise.
 */
export function RosterBenchRow({
  player,
  ring,
  onOpen,
  expected,
}: {
  player: DuelPlayer
  ring: RosterRing
  /**
   * Opens the player's breakdown, where the row has one to open.
   *
   * Both pages that draw these rows now pass it: a benched player's points are
   * exactly as unexplained as a fielded one's, and *why did he score nothing*
   * is the question a bench is on screen to raise. Still optional, for a
   * caller with no matchday behind the row to open — a row with no fixture
   * stays inert either way, since a player whose club did not play has no
   * actions to break down.
   */
  onOpen?: (player: DuelPlayer) => void
  /** This matchday's expected points, for the matches still to come. */
  expected?: ExpectedPointsView
}) {
  const figure = playerFigure(player)
  const entry = expectedFor(player, expected)
  const canOpen = onOpen !== undefined && player.fixture !== undefined

  const title = `${player.name}: ${
    entry === undefined ? '' : `${expectedDescription(entry)} · `
  }${figureDescription(figure)}${
    player.sheet === undefined
      ? ''
      : ` · ${TEAM_SHEET_ROLE_LABEL[player.sheet]}`
  }`

  const body = (
    <>
      <Avatar
        src={player.image}
        name={player.name}
        size={24}
        className={cn('ring-1', RING_CLASS[ring])}
      />
      <span className="min-w-0 flex-1 truncate text-left text-[0.6875rem] font-medium text-ink">
        {player.name}
      </span>
      {/* Inline rather than in the corner of a 24px portrait, where a badge
          would cover a third of the face. A bench player's club sheet still
          matters: he is who you would have fielded instead, and next week you
          might. */}
      {player.sheet !== undefined && (
        <TeamSheetMark role={player.sheet} size={12} />
      )}
      {/* Decorative: the row's `title` already reads the figure and its source
          out in words, and a second label on a chip inside it would say the
          same thing twice. */}
      {entry !== undefined && (
        <ExpectedPointsBadge
          value={entry.value}
          isForecast={!entry.isOwn}
          decorative
        />
      )}
      {figure.kind === 'bench' ? (
        <BenchMark size={12} className="text-faint" />
      ) : (
        <span
          className={cn(
            'nums shrink-0 text-[0.6875rem] font-semibold',
            isScore(figure) ? 'text-ink' : 'text-faint',
          )}
        >
          {figureLabel(figure)}
        </span>
      )}
    </>
  )

  const shell =
    'flex w-full items-center gap-1.5 rounded-lg border border-line bg-surface px-1.5 py-1'

  return (
    <li title={title}>
      {canOpen ? (
        <button
          type="button"
          onClick={() => {
            onOpen(player)
          }}
          className={cn(
            shell,
            'transition-colors hover:border-accent/40 hover:bg-surface-2',
            'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
          )}
        >
          {body}
        </button>
      ) : (
        <span className={shell}>{body}</span>
      )}
    </li>
  )
}
