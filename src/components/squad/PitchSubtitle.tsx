import { Coins, House, PlaneTakeoff } from 'lucide-react'
import type { ReactNode } from 'react'

import type { PlayerFigure, TeamFixture } from '@/api/models'
import type { CornerMark } from '@/components/player/cornerMarks'
import {
  figureDescription,
  figureLabel,
  isScore,
} from '@/components/player/playerFigure'
import { ExpectedPointsFigure } from '@/components/squad/ExpectedPointsBadge'
import {
  expectedTextClass,
  forecastComparison,
} from '@/components/squad/expectedPointsLabels'
import type { PlayerMetrics } from '@/components/squad/pitchMetrics'
import {
  nextPitchSubtitle,
  PITCH_SUBTITLE,
} from '@/components/squad/pitchSubtitles'
import { nowMs } from '@/lib/clock'
import { cn } from '@/lib/cn'
import { kickoff, kickoffShort, money, moneyPlate, points } from '@/lib/format'
import type { ExpectedPointsEntry } from '@/lib/expectedPoints'
import { usePreferences } from '@/preferences/usePreferences'

/**
 * **The second line of a player card on the grass**: one figure — see
 * [`PitchSubtitle`](../../preferences/preferences.ts).
 *
 * One component for every pitch that has the choice, because the alternative
 * is three plates drifting apart: the same player must be the same two lines
 * on his own squad, on a rival's, and on both halves of a duel, or a reader
 * comparing two screens is comparing two vocabularies.
 *
 * ## No crest on this line
 *
 * The opponent's crest held the left of the line on every reading, then (from
 * 2026-12-13) only on the kick-off one. Since 2026-12-14 it is **in the
 * portrait** — see [`MatchupAvatar`](../player/MatchupAvatar.tsx) — so *who
 * against* is on every reading and this line is one figure. It is a plain
 * text line now, which is what the card's height is solved for.
 *
 * ## Points: what he scored, or what he is expected to
 *
 * Once his match has kicked off — a score, a running match, or a kick-off in
 * the past — the plate shows **what he has scored**, and `0` where nothing has
 * arrived yet (a substitute still on the club's bench, a starter who has not
 * scored, a figure still in flight) rather than a blank. Before kick-off it
 * shows **only the [pointcast](../../api/hooks/usePointcast.ts) prediction**,
 * or a quiet dash where there is none.
 *
 * ## What rides beside it
 *
 * **`points`** is what the pitches have always drawn and the default: the
 * score, the running figure, or what he is
 * [expected](./ExpectedPointsBadge.tsx) to make of a match still to come, in
 * the target glyph and the two colours that distinction has everywhere else.
 *
 * **`kickoff`** is the time today and the weekday before that — the half of an
 * instant that fits, through the same
 * [`kickoffShort`](../../lib/format.ts) every list in the app uses. It is the
 * Friday-evening reading: who is already done, who plays Sunday.
 *
 * **`marketValue`** is what he was worth on the matchday on screen — or what
 * he is worth today, where that matchday has not been played yet. The reading
 * that is not about the match at all: *what is this eleven made of*, player by
 * player, which is otherwise a trip to a list for every one of them. It is
 * abbreviated hard — [`moneyPlate`](../../lib/format.ts), `12,3 M` — and
 * carries the coin glyph for the same reason an expected figure carries a
 * target: a bare number under a portrait reads as points.
 *
 * **It neither overrules nor is overruled.** Unlike the kick-off it stands
 * whether the whistle has gone or not, because the question it answers is as
 * live on a settled matchday as on a coming one. And where the value is not
 * known — a player whose year of history does not reach the matchday, a pitch
 * whose figures are still arriving — the line is empty rather than a
 * silent fall back to points, which would be the chip saying one thing and the
 * plates another.
 *
 * **A real score overrules `kickoff`.** A player who has points has already
 * kicked off, so printing the whistle he has been through would spend the line
 * on the one fact that no longer matters about him. The setting is really
 * about the matches still to come, and on a half-played matchday the plates
 * sort themselves: the finished men show their points, the rest show when they
 * start.
 *
 * Only the running figure is tinted, as before. A real score is drawn at full
 * contrast and anything standing in for one — a time, a weekday, a dash —
 * stays quiet, so the eye finds the numbers first on the pitch that has them.
 *
 * ## Once the match is over, the model is marked
 *
 * A settled player's plate carries **both numbers**: what he scored, and what
 * the [pointcast](../../api/hooks/usePointcast.ts) predicted he would — `141·118`,
 * the score in white and the prediction in the orange the model has
 * everywhere else. A prediction is a claim, and a claim nobody ever checks is
 * decoration; this is the one moment in a player's week where the check costs
 * a glance rather than a trip to another screen.
 *
 * **Strictly the model's own figure**, never the reader's guess standing in
 * for it — see [`forecast`](../../lib/expectedPoints.ts). The whole value of
 * the pair is that one half of it was written down before kick-off by
 * something that cannot change its mind afterwards.
 *
 * **Only between the final whistle and the score**, which is what
 * [`isSettled`](../../api/models.ts) decides: a running match would be
 * comparing a half-finished tally against a ninety-minute prediction.
 *
 * It costs width, and the tightest plate in the app — a phone's eight-band
 * duel pitch, 42 pixels — cannot hold all of it. That is why the pair is
 * drawn bare: no target glyph, a hairline `·` between, and the **prediction**
 * is the half that truncates, because it is the half the reader can live
 * without. The tooltip and the label spell the comparison out in full,
 * deviation included.
 *
 * **It is also the one reading that can simply be missing**, where the model
 * has no file for the matchday on screen — the run publishes the coming
 * matchday and drops the ones behind it, so an old matchday is a plate of
 * plain scores again. Nothing says so, because nothing is wrong: this is a
 * second figure on a line that was complete without it.
 */
export function PitchSubtitleLine({
  figure,
  fixture,
  expected,
  forecast,
  marketValue,
  metrics,
  isRunning,
}: {
  /** The player's one figure, from [`playerFigure`](../../api/models.ts). */
  figure: PlayerFigure
  /** His match this matchday; `undefined` where his club has none. */
  fixture: TeamFixture | undefined
  /** What he is expected to score, where that applies. */
  expected: ExpectedPointsEntry | undefined
  /**
   * What the **model** predicted, for a player whose match is settled — the
   * other half of the pair above. `undefined` everywhere else, which is every
   * match still to come and every matchday the run no longer publishes.
   */
  forecast?: number | undefined
  /**
   * **What he was worth on this matchday**, in €, for the `marketValue`
   * reading — the current figure on a matchday still to come. `undefined`
   * where the caller has no value for him, which is every pitch that does not
   * fetch them and every player the lookups could not reach back far enough
   * for.
   */
  marketValue?: number | undefined
  metrics: PlayerMetrics
  /** Is his match being played right now? Tints the figure. */
  isRunning: boolean
}) {
  const { preferences } = usePreferences()
  const mode = preferences.pitchSubtitle

  /* **Has his match begun?** A score says so, a running match says so, and
     otherwise the clock does — a kick-off in the past is a match that is on or
     over. From then on the plate is about what he *has* scored, and a player
     with nothing on the board yet — still on the club's bench, or simply not
     scored — reads `0` rather than a blank (Andreas, 2026-12-13). */
  const hasStarted =
    isScore(figure) ||
    isRunning ||
    (fixture !== undefined && Date.parse(fixture.kickoff) <= nowMs())
  const scored: PlayerFigure | undefined = hasStarted
    ? isScore(figure)
      ? figure
      : { kind: 'points', points: 0 }
    : undefined

  /* The marked model — only ever beside a real score, and only where the
     caller found one (every caller asks `isSettled` first). */
  const marked =
    forecast !== undefined && figure.kind === 'points'
      ? { scored: figure.points, forecast }
      : undefined

  let content: ReactNode = null
  if (mode === 'marketValue') {
    content =
      marketValue === undefined ? null : (
        <span
          title={`Marktwert: ${money(marketValue)}`}
          className="nums flex min-w-0 items-center gap-0.5 font-bold text-white/75"
        >
          <Coins
            size={Math.max(7, Math.round(metrics.nameFontSize * 0.8))}
            aria-hidden="true"
            className="shrink-0"
          />
          <span className="min-w-0 truncate">{moneyPlate(marketValue)}</span>
        </span>
      )
  } else if (scored !== undefined) {
    // Begun: what he has scored, on either reading — the whistle he has been
    // through is no longer the news.
    content = (
      <ScoreFigure figure={scored} marked={marked} isRunning={isRunning} />
    )
  } else if (mode === 'kickoff') {
    content =
      fixture === undefined ? null : (
        <span
          title={`Anpfiff ${kickoff(fixture.kickoff)}`}
          className="nums min-w-0 truncate font-bold text-white/70"
        >
          {kickoffShort(fixture.kickoff)}
        </span>
      )
  } else {
    // Points, before kick-off: the prediction and nothing else.
    content =
      expected === undefined || fixture === undefined ? (
        <span
          title={fixture === undefined ? 'Kein Spiel' : 'Keine Prognose'}
          className="font-bold text-white/55"
        >
          –
        </span>
      ) : (
        <span
          title={figureDescription(figure)}
          className={cn(
            'nums flex min-w-0 items-center gap-0.5 font-bold',
            expectedTextClass(expected),
          )}
        >
          <ExpectedPointsFigure
            value={expected.value}
            fontSize={metrics.nameFontSize}
          />
        </span>
      )
  }

  return (
    <span
      // A full text line even where there is nothing to print, so the card
      // the sizing search measured keeps its shape on every reading.
      style={{ fontSize: metrics.nameFontSize, minHeight: '1.25em' }}
      className="flex max-w-full items-center justify-center gap-0.5 leading-tight"
    >
      {content}
    </span>
  )
}

/**
 * **The plate under a portrait on the grass**: his name over one figure, and
 * — as a narrow strip down its right edge — two tiles about the match:
 * *will he start* on top, *home or away* beneath.
 *
 * ## Why a strip
 *
 * Those two marks were tried everywhere else first, all on 2026-12-14: as
 * badges on the portrait (a disc on the rim, a split circle, a capsule), which
 * read as things stuck onto a picture that was finally clean; flanking the
 * figure, which crowded the one number the plate is for; and one on each
 * line, which cost the name its last characters. The strip leaves both lines
 * exactly what they were and gives each mark a tile of its own, at the
 * plate's edge where a glance can skip it.
 *
 * **The upper tile is the mark's own colour, edge to edge** — blue star,
 * green check, orange question mark — so a pitch of them reads as a column of
 * traffic lights down the right of every plate. **The lower is the house or
 * the aeroplane** on a faint wash. With only one of the two to show, that one
 * has the whole strip.
 *
 * It is cut out of the plate's own width, because the card has no other: the
 * busiest band is packed gap to gap. That costs the name about two
 * characters, so a plate under 50px goes without the strip entirely — there
 * the name is four characters already, and the tooltip still says both.
 */
export function PitchPlate({
  name,
  fixture,
  mark,
  metrics,
  isDecorative = false,
  children,
}: {
  name: string
  /** His match on the matchday the pitch is about; `undefined` for a bye. */
  fixture: TeamFixture | undefined
  /**
   * **Will he start** — the start probability, or the club's sheet once it
   * exists. See [`CornerMark`](../player/cornerMarks.ts).
   */
  mark?: CornerMark | undefined
  metrics: PlayerMetrics
  /** The card around it already speaks for the plate — hide it from AT. */
  isDecorative?: boolean
  /** The second line — a {@link PitchSubtitleLine}. */
  children: ReactNode
}) {
  const hasRoom = metrics.plateWidth >= 50
  const showsMark = hasRoom && mark !== undefined
  const showsVenue = hasRoom && fixture !== undefined
  const strip = Math.round(metrics.nameFontSize * 1.35)
  const glyph = Math.round(metrics.nameFontSize * 0.85)
  const VenueIcon = fixture?.isHome === true ? House : PlaneTakeoff
  const MarkIcon = mark?.icon
  const venueLabel =
    fixture === undefined
      ? ''
      : `${fixture.isHome ? 'Heimspiel' : 'Auswärtsspiel'} gegen ${fixture.opponentSymbol}`

  return (
    <span
      {...(isDecorative ? { 'aria-hidden': true } : {})}
      style={{ width: metrics.plateWidth, marginTop: -metrics.plateOverlap }}
      className="relative flex overflow-hidden rounded-md bg-black/70 leading-tight"
    >
      {/* `px-0.5` rather than `px-1`: on a phone's narrowest plate those four
          pixels of padding are two characters of surname, or the last digit
          of the figure. */}
      <span className="flex min-w-0 flex-1 flex-col items-center px-0.5 py-0.5">
        {/* **The name is set a fifth smaller than the figure**, and a touch
            tighter (Andreas, 2026-12-14): the strip took two characters of
            every surname, and a name is read once where the figure is read
            every visit. The line keeps the figure's height, so the card the
            sizing search solved is unchanged. */}
        <span
          style={{
            fontSize: Math.max(9, Math.round(metrics.nameFontSize * 0.8)),
            lineHeight: `${String(Math.round(metrics.nameFontSize * 1.25))}px`,
          }}
          className="max-w-full truncate font-semibold tracking-tight text-white"
        >
          {name}
        </span>
        {children}
      </span>
      {(showsMark || showsVenue) && (
        <span
          style={{ width: strip }}
          className="flex shrink-0 flex-col border-l border-white/15"
        >
          {showsMark && (
            <span
              role="img"
              aria-label={mark.label}
              title={mark.label}
              style={{
                background: mark.background,
                fontSize: Math.round(glyph * 1.05),
              }}
              className={cn(
                'flex flex-1 items-center justify-center leading-none font-bold',
                mark.className,
              )}
            >
              {MarkIcon === undefined ? (
                <span aria-hidden="true">{mark.glyph}</span>
              ) : (
                <MarkIcon size={glyph} className="shrink-0 stroke-[3.5]" />
              )}
            </span>
          )}
          {showsVenue && (
            <span
              role="img"
              aria-label={venueLabel}
              title={venueLabel}
              className="flex flex-1 items-center justify-center bg-white/10 text-white/85"
            >
              <VenueIcon size={glyph} />
            </span>
          )}
        </span>
      )}
    </span>
  )
}

/**
 * A score on the plate — the running figure in the accent, a settled one in
 * white with the model's prediction beside it where it was marked.
 */
function ScoreFigure({
  figure,
  marked,
  isRunning,
}: {
  figure: PlayerFigure
  marked: { scored: number; forecast: number } | undefined
  isRunning: boolean
}) {
  return (
    <span
      title={
        marked === undefined
          ? figureDescription(figure)
          : forecastComparison(marked.scored, marked.forecast)
      }
      className={cn(
        'nums flex min-w-0 items-center gap-0.5 font-bold',
        isRunning ? 'text-accent' : 'text-white',
      )}
    >
      {/* The score never gives way: `shrink-0` on the half that is a fact, so
          a narrow plate eats the prediction from the right rather than
          clipping the number the reader came for. */}
      <span
        className={cn('min-w-0 truncate', marked !== undefined && 'shrink-0')}
      >
        {figureLabel(figure)}
      </span>
      {/* Separator and prediction as **one** shrinking unit, so the pair costs
          a single gap rather than two — four pixels of a 42px plate are a
          whole digit. The model's orange, and no target glyph: after the match
          the score beside it already says which is which. */}
      {marked !== undefined && (
        <span className="min-w-0 truncate text-warning">
          <span aria-hidden="true" className="text-white/35">
            ·
          </span>
          {points(marked.forecast)}
        </span>
      )}
    </span>
  )
}

/**
 * **The switch, as one labelled chip on the grass.**
 *
 * In the pitch's top-right corner, drawn as the same smoked disc the
 * [full-screen button](../ui/FullscreenPane.tsx) and the duel's side labels
 * use, so it reads as furniture belonging to the pitch rather than a control
 * floating over it. The corner is where it has to be: the question it answers
 * is asked *while looking at the eleven*, and a setting buried on the
 * preferences page would be found by nobody and changed by nobody.
 *
 * It **names its own state** — *Punkte* or *Anpfiff* — rather than showing two
 * glyphs with one lit, for the reason [`ValueModeButton`](./ValueMode.tsx)
 * does: neither glyph *is* the thing on the plate, so a row of them would say
 * nothing about what the pitch is currently showing. A tap moves to the other
 * reading and the label moves with it.
 *
 * The choice is a [preference](../../preferences/preferences.ts), so every
 * pitch in the app changes at once and the setting outlives the visit.
 *
 * Only drawn on the pitches whose players come from **different clubs** — see
 * the [squad page](../../../docs/pages/squad.md#was-unter-dem-namen-steht).
 */
export function PitchSubtitleToggle({ className }: { className?: string }) {
  const { preferences, setPreference } = usePreferences()
  const current = preferences.pitchSubtitle
  const next = nextPitchSubtitle(current)
  const Icon = PITCH_SUBTITLE[current].icon

  return (
    <button
      type="button"
      onClick={() => {
        setPreference('pitchSubtitle', next)
      }}
      title={`Unter dem Namen: ${PITCH_SUBTITLE[current].title} · tippen für: ${PITCH_SUBTITLE[next].label}`}
      aria-label={`Unter dem Namen: ${PITCH_SUBTITLE[current].title}. Wechseln zu: ${PITCH_SUBTITLE[next].title}`}
      className={cn(
        'z-10 flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5',
        'bg-black/45 text-[0.6875rem] font-semibold text-white/85 backdrop-blur-sm',
        'transition-colors hover:bg-black/65 hover:text-white',
        'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
        className,
      )}
    >
      <Icon size={13} aria-hidden="true" className="shrink-0" />
      {PITCH_SUBTITLE[current].label}
    </button>
  )
}
