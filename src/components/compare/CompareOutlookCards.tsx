import { House, PlaneTakeoff } from 'lucide-react'

import type { TeamSummary } from '@/api/hooks/useCompetition'
import {
  availabilityLabel,
  EXPECTED_STATUS_LABEL,
  START_PROBABILITY,
  type PlayerDetail,
  type PlayerFixture,
  type PointcastPrediction,
  type PositionKey,
} from '@/api/models'
import {
  CompareCard,
  MirrorRow,
  SplitColumns,
} from '@/components/compare/CompareCard'
import { SIDE_COLOR } from '@/components/compare/sides'
import { StartProbabilityBadge } from '@/components/squad/StartProbabilityBadge'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import { kickoffShort, points as formatPoints } from '@/lib/format'
import type { Pair, SeasonSummary, VenueSplit } from '@/lib/playerCompare/types'

/**
 * **The three cards about what is coming and what he does on the pitch** — the
 * next matchday, the goals and the cards, and the home/away split.
 *
 * The first reads [pointcast](../../../docs/pointcast.md), one shared file for
 * the whole competition and therefore one request for both players; the other
 * two are counters off each player's profile and his season.
 */

/* -------------------------------------------------------------------------- */
/* Nächster Spieltag                                                          */
/* -------------------------------------------------------------------------- */

/**
 * **What the coming weekend is expected to bring.**
 *
 * `xP` is already `P(plays) × E[points | plays]` — the model discounts a
 * doubtful starter before publishing — so it is drawn as it comes and
 * **never** multiplied by `pPlay` a second time. The `p20…p80` band under it
 * is the honest width of that guess: a striker's 120 with a band from 0 to 300
 * is a different proposition from a defender's 110 between 80 and 140, and the
 * expected figure alone cannot say so.
 *
 * Beside the model sit Kickbase's own two readings — the lineup-probability
 * tier and the availability text — because they are what the rest of the app
 * shows and a page that quietly disagreed with the squad screen would be the
 * one at fault. The tier is served for the reader's **own** players and for
 * nobody else's, so one side is often blank; that is the payload, not an
 * error, and the slot simply stays empty.
 *
 * **A player missing from the pointcast file is normal.** The run publishes
 * the coming matchday for the Bundesliga and nothing else, so a 2. Bundesliga
 * league, a matchday the run has not reached, and a player who joined this
 * week all land here with no prediction at all. The card still has the
 * fixtures to show, and drops to those alone.
 */
export function NextMatchdayCard({
  players,
  predictions,
  teams,
}: {
  players: Pair<PlayerDetail>
  predictions: Pair<PointcastPrediction | undefined>
  teams: Map<string, TeamSummary> | undefined
}) {
  const hasPrediction =
    predictions[0] !== undefined || predictions[1] !== undefined

  const fixtures = players.map((player) =>
    player.fixtures.filter((fixture) => !fixture.isFinished).slice(0, 3),
  ) as Pair<PlayerFixture[]>

  if (!hasPrediction && fixtures[0].length === 0 && fixtures[1].length === 0) {
    return null
  }

  return (
    <CompareCard
      title="Nächster Spieltag"
      hint={
        hasPrediction
          ? 'Erwartete Punkte und Startelf-Chance aus dem Prognosemodell'
          : 'Für diesen Spieltag liegt keine Prognose vor'
      }
    >
      {hasPrediction && (
        <div className="flex flex-col gap-2.5">
          <MirrorRow
            label="Erwartet"
            values={[predictions[0]?.expected, predictions[1]?.expected]}
            tone={SIDE_COLOR}
            note={[band(predictions[0]), band(predictions[1])]}
          />
          <MirrorRow
            label="Startelf"
            values={[predictions[0]?.startChance, predictions[1]?.startChance]}
            format={(value) =>
              value === undefined ? '–' : `${String(Math.round(value * 100))} %`
            }
            tone={SIDE_COLOR}
          />

          <RangeBars predictions={predictions} />
        </div>
      )}

      <SplitColumns
        className="mt-3"
        left={
          <StatusColumn
            player={players[0]}
            prediction={predictions[0]}
            teams={teams}
          />
        }
        right={
          <StatusColumn
            player={players[1]}
            prediction={predictions[1]}
            teams={teams}
            align="right"
          />
        }
      />

      {(fixtures[0].length > 0 || fixtures[1].length > 0) && (
        <SplitColumns
          className="mt-3"
          left={<FixtureList fixtures={fixtures[0]} teams={teams} />}
          right={
            <FixtureList fixtures={fixtures[1]} teams={teams} align="right" />
          }
        />
      )}
    </CompareCard>
  )
}

/** `0 – 300` — the width of the guess, under the figure. */
function band(prediction: PointcastPrediction | undefined): string | undefined {
  if (prediction === undefined) return undefined
  return `${formatPoints(prediction.low)} – ${formatPoints(prediction.high)}`
}

/**
 * **The two p20–p80 bands, on one shared scale.**
 *
 * The mirrored bars above compare the two expected figures; this compares the
 * two *ranges*, which is a different question and the one that separates a
 * safe pick from a lottery ticket. Both bars are laid out against the widest
 * p80 of the pair, so the lengths are comparable, and the expected figure is
 * marked inside each band — it is not the middle of it, since `xP` and the
 * median `p50` are different numbers.
 */
function RangeBars({
  predictions,
}: {
  predictions: Pair<PointcastPrediction | undefined>
}) {
  const scale = Math.max(
    predictions[0]?.high ?? 0,
    predictions[1]?.high ?? 0,
    1,
  )

  return (
    <div className="flex flex-col gap-1">
      {([0, 1] as const).map((side) => {
        const prediction = predictions[side]
        if (prediction === undefined) return null

        const left = Math.max(0, prediction.low) / scale
        const right = Math.max(0, prediction.high) / scale
        const mark = Math.min(1, Math.max(0, prediction.expected / scale))

        return (
          <div
            key={side}
            title={`${formatPoints(prediction.low)} bis ${formatPoints(prediction.high)} Punkte, erwartet ${formatPoints(prediction.expected)}`}
            className="relative h-2 w-full overflow-hidden rounded-full bg-surface-2"
          >
            <span
              className="absolute inset-y-0 rounded-full opacity-40"
              style={{
                left: `${String(left * 100)}%`,
                width: `${String(Math.max(0, right - left) * 100)}%`,
                backgroundColor: SIDE_COLOR[side],
              }}
            />
            <span
              className="absolute inset-y-0 w-0.5"
              style={{
                left: `${String(mark * 100)}%`,
                backgroundColor: SIDE_COLOR[side],
              }}
            />
          </div>
        )
      })}
    </div>
  )
}

/** Status, opponent and venue for one player, under the mirrored rows. */
function StatusColumn({
  player,
  prediction,
  teams,
  align = 'left',
}: {
  player: PlayerDetail
  prediction: PointcastPrediction | undefined
  teams: Map<string, TeamSummary> | undefined
  align?: 'left' | 'right'
}) {
  const tier =
    player.startProbability === undefined
      ? undefined
      : START_PROBABILITY[player.startProbability]

  const opponent =
    prediction?.opponentTeamId === undefined
      ? undefined
      : teams?.get(prediction.opponentTeamId)

  return (
    <>
      <span
        className={cn(
          'flex min-w-0 items-center gap-1.5 text-[0.6875rem] text-muted',
          align === 'right' && 'flex-row-reverse',
        )}
      >
        {tier !== undefined && player.startProbability !== undefined && (
          <StartProbabilityBadge
            tier={player.startProbability}
            size={12}
            decorative
          />
        )}
        <span className="min-w-0 truncate">
          {tier?.label ?? availabilityLabel(player.status)}
        </span>
      </span>

      {player.statusText !== undefined && (
        <span
          className={cn(
            'block truncate text-[0.625rem] text-negative',
            align === 'right' && 'text-right',
          )}
          title={player.statusText}
        >
          {player.statusText}
        </span>
      )}

      {prediction?.status !== undefined && prediction.status !== 'fit' && (
        <span
          className={cn(
            'block truncate text-[0.625rem] text-faint',
            align === 'right' && 'text-right',
          )}
        >
          Modell: {EXPECTED_STATUS_LABEL[prediction.status]}
        </span>
      )}

      {opponent !== undefined && (
        <span
          className={cn(
            'flex min-w-0 items-center gap-1 text-[0.625rem] text-faint',
            align === 'right' && 'flex-row-reverse',
          )}
        >
          {prediction?.isHome === true ? (
            <House size={11} aria-label="Heimspiel" className="text-positive" />
          ) : (
            <PlaneTakeoff
              size={11}
              aria-label="Auswärtsspiel"
              className="text-accent"
            />
          )}
          <span className="min-w-0 truncate">{opponent.name}</span>
        </span>
      )}
    </>
  )
}

/** The next few fixtures off the profile's own `mdsum`. */
function FixtureList({
  fixtures,
  teams,
  align = 'left',
}: {
  fixtures: PlayerFixture[]
  teams: Map<string, TeamSummary> | undefined
  align?: 'left' | 'right'
}) {
  if (fixtures.length === 0) {
    return <span className="text-[0.625rem] text-faint">Keine Spiele</span>
  }

  return (
    <ul className="flex flex-col gap-1">
      {fixtures.map((fixture) => (
        <li
          key={fixture.day}
          className={cn(
            'flex min-w-0 items-center gap-1.5 rounded-lg border border-line bg-surface-2/40 px-1.5 py-1',
            align === 'right' && 'flex-row-reverse',
          )}
        >
          <Avatar
            src={fixture.opponentImage}
            name={teams?.get(fixture.opponentId)?.name ?? fixture.opponentId}
            size={16}
            square
            className="shrink-0 bg-transparent"
          />
          <span className="min-w-0 flex-1 truncate text-[0.625rem] text-ink">
            {teams?.get(fixture.opponentId)?.name ?? '–'}
          </span>
          {fixture.isHome ? (
            <House
              size={10}
              aria-label="Heim"
              className="shrink-0 text-positive"
            />
          ) : (
            <PlaneTakeoff
              size={10}
              aria-label="Auswärts"
              className="shrink-0 text-accent"
            />
          )}
          <span className="nums shrink-0 text-[0.625rem] text-faint">
            {kickoffShort(fixture.kickoff)}
          </span>
        </li>
      ))}
    </ul>
  )
}

/* -------------------------------------------------------------------------- */
/* Torgefahr und Disziplin                                                    */
/* -------------------------------------------------------------------------- */

/** The two positions a clean sheet is a statement about. */
const DEFENSIVE: PositionKey[] = ['gk', 'def']

/**
 * **Goals, assists, clean sheets and cards** — the counters off the profile,
 * with the per-90 rates beside them where a rate means anything.
 *
 * Kickbase omits a zeroed counter rather than sending `0`, and the
 * [mapper](../../api/hooks/usePlayer.ts) already defaults them — so a nought
 * here is a real nought and the card may print it.
 *
 * **Clean sheets are only shown when both are defenders or keepers.** It is a
 * statement about what his team conceded, which is a credit to a back four and
 * noise on a striker; a row that compared the two would be a row about which
 * of them plays further back.
 *
 * Cards are `lowerIsBetter` — the row marks the player with fewer, and the bar
 * follows the meaning rather than the larger number.
 */
export function ThreatCard({
  players,
  seasons,
}: {
  players: Pair<PlayerDetail>
  seasons: Pair<SeasonSummary>
}) {
  const showCleanSheets =
    DEFENSIVE.includes(players[0].position) &&
    DEFENSIVE.includes(players[1].position)

  const per90 = (count: number, side: 0 | 1) => {
    const minutes = seasons[side].minutes
    return minutes > 0 ? (count / minutes) * 90 : undefined
  }

  const rate = (value: number | undefined) =>
    value === undefined ? undefined : `${value.toFixed(2)} pro 90`

  return (
    <CompareCard
      title="Torgefahr und Disziplin"
      hint="Scorerpunkte und Karten der laufenden Saison"
    >
      <div className="flex flex-col gap-2.5">
        <MirrorRow
          label="Tore"
          values={[players[0].goals, players[1].goals]}
          tone={SIDE_COLOR}
          note={[
            rate(per90(players[0].goals, 0)),
            rate(per90(players[1].goals, 1)),
          ]}
        />
        <MirrorRow
          label="Vorlagen"
          values={[players[0].assists, players[1].assists]}
          tone={SIDE_COLOR}
          note={[
            rate(per90(players[0].assists, 0)),
            rate(per90(players[1].assists, 1)),
          ]}
        />
        {showCleanSheets && (
          <MirrorRow
            label="Zu null"
            values={[players[0].cleanSheets, players[1].cleanSheets]}
            tone={SIDE_COLOR}
          />
        )}
        <MirrorRow
          label="Gelb"
          values={[players[0].yellowCards, players[1].yellowCards]}
          lowerIsBetter
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="Rot"
          values={[players[0].redCards, players[1].redCards]}
          lowerIsBetter
          tone={SIDE_COLOR}
        />
      </div>

      {!showCleanSheets && (
        <p className="mt-2 text-[0.625rem] text-faint">
          „Zu null“ bleibt außen vor — die Zahl sagt etwas über die Abwehr aus
          und nichts über einen Angreifer.
        </p>
      )}
    </CompareCard>
  )
}

/* -------------------------------------------------------------------------- */
/* Heim und Auswärts                                                          */
/* -------------------------------------------------------------------------- */

/**
 * **Does he travel?**
 *
 * The match count rides under each figure rather than being hidden behind a
 * threshold: 180 at home off one match is not a fact about anybody, and the
 * reader can see that for themselves the moment the number of games is on
 * screen.
 */
export function VenueCard({ splits }: { splits: Pair<VenueSplit> }) {
  const total =
    splits[0].home.appearances +
    splits[0].away.appearances +
    splits[1].home.appearances +
    splits[1].away.appearances
  if (total === 0) return null

  const games = (count: number) =>
    `${String(count)} ${count === 1 ? 'Spiel' : 'Spiele'}`

  return (
    <CompareCard
      title="Heim und Auswärts"
      hint="Punkte pro Einsatz, getrennt nach Spielort"
    >
      <div className="flex flex-col gap-2.5">
        <MirrorRow
          label="Heim"
          values={[
            rounded(splits[0].home.average),
            rounded(splits[1].home.average),
          ]}
          tone={SIDE_COLOR}
          note={[
            games(splits[0].home.appearances),
            games(splits[1].home.appearances),
          ]}
        />
        <MirrorRow
          label="Auswärts"
          values={[
            rounded(splits[0].away.average),
            rounded(splits[1].away.average),
          ]}
          tone={SIDE_COLOR}
          note={[
            games(splits[0].away.appearances),
            games(splits[1].away.appearances),
          ]}
        />
      </div>
    </CompareCard>
  )
}

function rounded(value: number | undefined): number | undefined {
  return value === undefined ? undefined : Math.round(value)
}
