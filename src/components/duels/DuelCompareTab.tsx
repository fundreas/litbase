import { useDuelHistory } from '@/api/hooks/useDuelHistory'
import { useMatchdayMatches } from '@/api/hooks/useMatchday'
import type { RosterMarketValue } from '@/api/hooks/useRosterMarketValue'
import {
  type DuelRoster,
  type MatchdayState,
  type PositionKey,
  type SeasonMatchday,
} from '@/api/models'
import {
  CompareCard,
  MirrorRow,
  SplitColumns,
} from '@/components/compare/CompareCard'
import { SideHeading } from '@/components/duels/DuelCompareCard'
import { ClubClashCard } from '@/components/duels/DuelCompareClubs'
import {
  DuelFormCard,
  DuelHistoryCard,
} from '@/components/duels/DuelCompareHistory'
import {
  BenchCard,
  DependenceCard,
  OverUnderCard,
  PerMillionCard,
  TopAndFlopCard,
} from '@/components/duels/DuelComparePlayers'
import { useExpectedPointsView } from '@/components/squad/useExpectedPointsView'
import { cn } from '@/lib/cn'
import {
  hasPoints,
  positionBattle,
  taleOfTheTape,
} from '@/lib/duelCompare/compare'
import { outstandingOf, winChance } from '@/lib/duelCompare/outstanding'
import type { Outstanding, Pair, SideIndex } from '@/lib/duelCompare/types'
import { money, points as formatPoints } from '@/lib/format'

/**
 * **Vergleich** — the duel read sideways: a dozen small answers to *who is
 * actually winning this, and why*.
 *
 * The third view of [the duel](../../pages/DuelDetailPage.tsx), beside the
 * pitch and the ranking, and deliberately the lightest of the three. Almost
 * everything on it is derived from what the page already holds — both rosters,
 * the kick-off market values, the expected points, the matchday's fixtures —
 * so opening it costs **no request at all** except the past matchdays the
 * history and the form cards read, and those are the same cache entries the
 * Matchcenter and a manager's season of duels fill.
 *
 * ## One rule: A is left, B is right
 *
 * Every card follows the header's scoreline. The mirrored bars grow out of a
 * shared centre line, the split cards are two columns, and the first manager
 * is on the left of both — because a page of twelve comparisons where the
 * sides swapped once would be a page nobody could read at a glance.
 *
 * ## It reads differently at each end of a weekend
 *
 * | State | What is on it |
 * | ----- | ------------- |
 * | Before kick-off | Forecast-led: the tape, the position battle on expected points, what is still to come, the club clash, the history and the form. The cards that need real points are **absent**, not empty |
 * | Live | Everything, on the page's own poll — this tab adds none of its own |
 * | Settled | The same, minus *Noch offen*: there is nothing left to come |
 *
 * The one thing it never does is invent a figure. A card with nothing to say
 * returns `null` rather than drawing a dash: twelve dashes under twelve
 * headings look like a page that failed to load, and one dash among real
 * figures looks like a manager who scored nothing.
 */
export function DuelCompareTab({
  rosters,
  leagueId,
  competitionId,
  day,
  state,
  matchdays,
  marketValues,
}: {
  rosters: Pair<DuelRoster>
  leagueId: string | undefined
  /** For the matchday's fixtures — the same cache entry the schedule fills. */
  competitionId: string | undefined
  day: number | undefined
  /** `undefined` while the schedule is still loading. */
  state: MatchdayState | undefined
  /** The season's matchdays, which gate the history fan-out. */
  matchdays: SeasonMatchday[] | undefined
  /** What each squad was worth at kick-off; `undefined` until it lands. */
  marketValues?: Pair<RosterMarketValue>
}) {
  /* The same figures the pitch and the ranking draw, off the same cached
     file: three views of one duel must not disagree about what a player is
     expected to bring. */
  const expected = useExpectedPointsView(day)

  /* Costs nothing — `useMatchdayMatches` is a third `select` over the very
     payload `useSeasonSchedule` already fetched for this page. It is here for
     the club crests and names, which a player's row does not carry. */
  const matches = useMatchdayMatches(competitionId, day)

  /* One request per past matchday, every one of them a shared cache entry —
     see [`useDuelHistory`](../../api/hooks/useDuelHistory.ts). It is mounted
     on this tab alone, so the other two views never pay for it. */
  const history = useDuelHistory(leagueId, matchdays, day, [
    rosters[0].manager.id,
    rosters[1].manager.id,
  ])

  const hasStarted = state === 'live' || state === 'finished'
  const isSettled = state === 'finished'
  const showPoints =
    hasStarted && (hasPoints(rosters[0]) || hasPoints(rosters[1]))

  const tape = taleOfTheTape(rosters, expected, {
    points: [
      hasStarted ? rosters[0].totalPoints : undefined,
      hasStarted ? rosters[1].totalPoints : undefined,
    ],
    lineupValue: [
      valueOf(marketValues?.[0], 'lineup'),
      valueOf(marketValues?.[1], 'lineup'),
    ],
    benchValue: [
      valueOf(marketValues?.[0], 'bench'),
      valueOf(marketValues?.[1], 'bench'),
    ],
  })

  const lines = positionBattle(rosters, expected)

  return (
    <div className="flex flex-col gap-3">
      <CompareCard
        title="Kräftevergleich"
        hint="Punkte, Marktwerte und Erwartung, Elf gegen Elf"
      >
        <div className="flex flex-col gap-2.5">
          <MirrorRow label="Punkte" values={tape.points} />
          <MirrorRow label="Elf" values={tape.lineupValue} format={money} />
          <MirrorRow label="Bank" values={tape.benchValue} format={money} />
          <MirrorRow label="Erwartet" values={tape.expected} />
        </div>
      </CompareCard>

      {!isSettled && (
        <StillToComeCard
          rosters={rosters}
          expected={expected}
          leagueId={leagueId}
          day={day}
          hasStarted={hasStarted}
        />
      )}

      <CompareCard
        title="Mannschaftsteile"
        hint={
          lines.some((line) => line.isProjected)
            ? 'Punkte, wo sie feststehen — sonst die Erwartung'
            : 'Punkte je Mannschaftsteil'
        }
      >
        <div className="flex flex-col gap-2.5">
          {lines.map((line) => (
            <MirrorRow
              key={line.position}
              label={LINE_NAME[line.position]}
              values={line.values}
              note={[
                `${String(line.counts[0])} Spieler`,
                `${String(line.counts[1])} Spieler`,
              ]}
            />
          ))}
        </div>
      </CompareCard>

      {showPoints && (
        <>
          <TopAndFlopCard rosters={rosters} leagueId={leagueId} day={day} />
          <PerMillionCard rosters={rosters} marketValues={marketValues} />
          <OverUnderCard rosters={rosters} expected={expected} />
          <DependenceCard rosters={rosters} leagueId={leagueId} />
          <BenchCard rosters={rosters} leagueId={leagueId} day={day} />
        </>
      )}

      <ClubClashCard
        rosters={rosters}
        matches={matches.data}
        leagueId={leagueId}
        day={day}
      />

      <DuelHistoryCard
        history={history}
        rosters={rosters}
        leagueId={leagueId}
      />

      <DuelFormCard
        history={history}
        rosters={rosters}
        leagueId={leagueId}
        day={day}
      />
    </div>
  )
}

/** What a line of the pitch is called, as a heading rather than as a player. */
const LINE_NAME: Record<PositionKey, string> = {
  gk: 'Tor',
  def: 'Abwehr',
  mid: 'Mittelfeld',
  fwd: 'Angriff',
}

/**
 * The eleven's or the bench's value, or `undefined` while it cannot be said.
 *
 * A total of nought is the state before the per-player lookups land as well as
 * a squad none of them could reach, and both deserve a dash rather than a
 * figure — the same rule the pitch's own plates follow.
 */
function valueOf(
  value: RosterMarketValue | undefined,
  kind: 'lineup' | 'bench',
): number | undefined {
  if (value === undefined || value.isPending) return undefined
  const total = kind === 'lineup' ? value.lineup : value.squad - value.lineup
  return total > 0 ? total : undefined
}

/**
 * **Noch offen** — how much football each side has left, what it is expected
 * to be worth, and what that says about who takes the duel.
 *
 * The header already counts `n laufend · n offen`; this is the next question.
 * Forty behind with four matches to play is winning, and the one number that
 * says so is the expected points still outstanding.
 *
 * **The probability is a rough model and says so on the card.** It is the
 * projected margin over a spread that grows with the matches still open, run
 * through a logistic curve — see
 * [`winChance`](../../lib/duelCompare/outstanding.ts) for the formula and for
 * why every part of it is deliberately crude. It is there to say *tight* or
 * *decided*, not to be bet on.
 *
 * It is gone once the matchday is settled: nothing is outstanding, and the
 * scoreline is the whole answer.
 */
function StillToComeCard({
  rosters,
  expected,
  leagueId,
  day,
  hasStarted,
}: {
  rosters: Pair<DuelRoster>
  expected: ReturnType<typeof useExpectedPointsView>
  leagueId: string | undefined
  day: number | undefined
  hasStarted: boolean
}) {
  const outstanding: Pair<Outstanding> = [
    outstandingOf(rosters[0], expected),
    outstandingOf(rosters[1], expected),
  ]

  const chance = winChance(
    [
      hasStarted ? rosters[0].totalPoints : 0,
      hasStarted ? rosters[1].totalPoints : 0,
    ],
    outstanding,
  )

  const percent = Math.round(chance.probability * 100)

  const column = (side: SideIndex) => {
    const own = outstanding[side]
    return (
      <>
        <SideHeading
          roster={rosters[side]}
          leagueId={leagueId}
          day={day}
          align={side === 1 ? 'right' : 'left'}
        />
        <span
          className={cn(
            'nums text-[0.6875rem] text-muted',
            side === 1 && 'text-right',
          )}
        >
          {own.finished} beendet · {own.playing} laufend · {own.open} offen
        </span>
      </>
    )
  }

  return (
    <CompareCard
      title="Noch offen"
      hint="Erwartete Punkte, die noch kommen — und was das für den Ausgang heißt"
    >
      <MirrorRow
        label="Ausstehend"
        values={[outstanding[0].points, outstanding[1].points]}
      />
      <SplitColumns className="mt-2" left={column(0)} right={column(1)} />

      <div className="mt-3 flex flex-col gap-1">
        <div
          aria-hidden="true"
          className="flex h-1.5 overflow-hidden rounded-full bg-surface-2"
        >
          <span
            style={{ width: `${String(percent)}%` }}
            className="h-full bg-accent transition-[width]"
          />
        </div>
        <p className="nums text-center text-[0.6875rem] text-muted">
          Siegchance <span className="font-semibold text-ink">{percent} %</span>{' '}
          : <span className="font-semibold text-ink">{100 - percent} %</span>
          <span className="text-faint">
            {' '}
            · Projektion {formatPoints(Math.round(chance.margin))}
          </span>
        </p>
        <p className="text-center text-[0.625rem] text-faint">
          Grobes Modell aus Vorsprung und offenen Spielen — keine Wettquote.
        </p>
      </div>
    </CompareCard>
  )
}
