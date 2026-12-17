import { TrendingDown, TrendingUp } from 'lucide-react'

import type { RosterMarketValue } from '@/api/hooks/useRosterMarketValue'
import type { DuelRoster } from '@/api/models'
import {
  CompareCard,
  MirrorRow,
  SplitColumns,
} from '@/components/compare/CompareCard'
import {
  ComparePlayerChip,
  SideHeading,
} from '@/components/duels/DuelCompareCard'
import { benchComparison } from '@/lib/duelCompare/bench'
import {
  dependence,
  overUnder,
  pointsPerMillion,
  topAndFlop,
} from '@/lib/duelCompare/compare'
import type {
  BenchPotential,
  Pair,
  SideIndex,
  TopAndFlop,
} from '@/lib/duelCompare/types'
import type { ExpectedPointsView } from '@/lib/expectedPoints'
import { cn } from '@/lib/cn'
import { delta, points as formatPoints } from '@/lib/format'
import { formationLabel } from '@/lib/lineup'

/**
 * **The cards that only exist once there are points** — the best and the worst
 * of each eleven, what it returned per million, how far it beat its forecast,
 * how much of it is one man, and what was left sitting on the bench.
 *
 * Every one of them is hidden before kick-off rather than drawn empty. A *Top
 * und Flop* with two dashes in it, or a bench card claiming nought points left
 * behind, are both worse than nothing: they look like answers.
 *
 * See [`compare.ts`](../../lib/duelCompare/compare.ts) and
 * [`bench.ts`](../../lib/duelCompare/bench.ts) for what each figure means.
 */

/** One decimal, for ratios — `points()` rounds whole and `moneyShort()` is money. */
const ratioFormat = new Intl.NumberFormat('de-DE', {
  maximumFractionDigits: 1,
})

/** What every card here is handed: both sides, and where their links go. */
interface SideProps {
  rosters: Pair<DuelRoster>
  leagueId: string | undefined
  /** Rides along on the manager links, so they open on this matchday. */
  day: number | undefined
}

/** **The top scorer and the flop, per side.** */
export function TopAndFlopCard({ rosters, leagueId, day }: SideProps) {
  const sides: Pair<TopAndFlop> = [
    topAndFlop(rosters[0]),
    topAndFlop(rosters[1]),
  ]

  const column = (side: SideIndex) => {
    const { top, flop } = sides[side]
    return (
      <>
        <SideHeading
          roster={rosters[side]}
          leagueId={leagueId}
          day={day}
          align={side === 1 ? 'right' : 'left'}
        />
        {top === undefined ? (
          <p className="text-[0.6875rem] text-faint">Noch keine Punkte</p>
        ) : (
          <ComparePlayerChip
            player={top}
            leagueId={leagueId}
            tone="positive"
            caption="Bester"
          />
        )}
        {flop !== undefined && (
          <ComparePlayerChip
            player={flop}
            leagueId={leagueId}
            tone={(flop.points ?? 0) < 0 ? 'negative' : 'neutral'}
            caption="Schwächster"
          />
        )}
      </>
    )
  }

  return (
    <CompareCard title="Top und Flop" hint="Bester und schwächster der Elf">
      <SplitColumns left={column(0)} right={column(1)} />
    </CompareCard>
  )
}

/**
 * **Punkte pro Million** — what each eleven returned on the money it was worth
 * at kick-off.
 *
 * Drawn only once both sides can be valued. One side's ratio against the
 * other's dash would be a comparison with nothing, which is the one thing this
 * card cannot be.
 */
export function PerMillionCard({
  rosters,
  marketValues,
}: {
  rosters: Pair<DuelRoster>
  marketValues: Pair<RosterMarketValue> | undefined
}) {
  const sides = [
    pointsPerMillion(rosters[0], marketValues?.[0].lineup),
    pointsPerMillion(rosters[1], marketValues?.[1].lineup),
  ] as const

  if (sides[0].ratio === undefined || sides[1].ratio === undefined) return null

  return (
    <CompareCard
      title="Punkte pro Million"
      hint="Punkte der Elf geteilt durch ihren Marktwert beim Anpfiff"
    >
      <MirrorRow
        label="Pkt / Mio €"
        values={[sides[0].ratio, sides[1].ratio]}
        format={(value) =>
          value === undefined ? '–' : ratioFormat.format(value)
        }
        note={[
          `${formatPoints(sides[0].points)} Pkt`,
          `${formatPoints(sides[1].points)} Pkt`,
        ]}
      />
    </CompareCard>
  )
}

/** **What the eleven scored against what was expected of it.** */
export function OverUnderCard({
  rosters,
  expected,
}: {
  rosters: Pair<DuelRoster>
  expected: ExpectedPointsView
}) {
  const sides = [
    overUnder(rosters[0], expected),
    overUnder(rosters[1], expected),
  ] as const

  // Nothing was expected of either eleven — no guesses and no model file. The
  // card would be two differences against two zeroes.
  if (sides[0].expected === 0 && sides[1].expected === 0) return null

  const verdict = (side: SideIndex) => {
    const over = sides[side].difference >= 0
    const Icon = over ? TrendingUp : TrendingDown
    return (
      <span
        className={cn(
          'flex items-center gap-1 text-[0.625rem]',
          side === 1 && 'flex-row-reverse',
          over ? 'text-positive' : 'text-negative',
        )}
      >
        <Icon size={12} aria-hidden="true" />
        {over ? 'über Erwartung' : 'unter Erwartung'}
      </span>
    )
  }

  return (
    <CompareCard
      title="Soll und Haben"
      hint="Punkte gegen die Erwartung an dieselbe Elf"
    >
      <MirrorRow
        label="Differenz"
        values={[sides[0].difference, sides[1].difference]}
        format={delta}
        note={[
          `${formatPoints(sides[0].actual)} statt ${formatPoints(sides[0].expected)}`,
          `${formatPoints(sides[1].actual)} statt ${formatPoints(sides[1].expected)}`,
        ]}
      />
      <div className="mt-2 flex items-center justify-between gap-2">
        {verdict(0)}
        {verdict(1)}
      </div>
    </CompareCard>
  )
}

/** **How much of a side's return is one player.** */
export function DependenceCard({
  rosters,
  leagueId,
}: {
  rosters: Pair<DuelRoster>
  leagueId: string | undefined
}) {
  const sides = [dependence(rosters[0]), dependence(rosters[1])] as const

  if (sides[0].share === undefined && sides[1].share === undefined) return null

  const percent = (value: number | undefined) =>
    value === undefined ? '–' : `${ratioFormat.format(value * 100)} %`

  const column = (side: SideIndex) => {
    const player = sides[side].player
    return player === undefined ? null : (
      <ComparePlayerChip player={player} leagueId={leagueId} />
    )
  }

  return (
    <CompareCard
      title="Abhängigkeit"
      hint="Anteil des besten Spielers an den Punkten der Elf"
    >
      <MirrorRow
        label="Anteil"
        values={[sides[0].share, sides[1].share]}
        format={percent}
      />
      <SplitColumns className="mt-2" left={column(0)} right={column(1)} />
    </CompareCard>
  )
}

/**
 * **Auf der Bank gelassen** — what the best legal eleven out of the whole
 * squad would have scored, and whether it would have turned the duel around.
 *
 * The figures are row sums on both sides rather than Kickbase's penalised
 * matchday total, for the reason
 * [`bench.ts`](../../lib/duelCompare/bench.ts) spells out.
 */
export function BenchCard({ rosters, leagueId, day }: SideProps) {
  const comparison = benchComparison(rosters)

  const column = (side: SideIndex) => {
    const potential: BenchPotential = comparison.sides[side]
    return (
      <>
        <SideHeading
          roster={rosters[side]}
          leagueId={leagueId}
          day={day}
          align={side === 1 ? 'right' : 'left'}
        />
        {potential.added.length === 0 ? (
          <p className="text-[0.6875rem] text-faint">
            Beste Elf stand auf dem Platz
          </p>
        ) : (
          <>
            {potential.added.map((player) => (
              <ComparePlayerChip
                key={player.id}
                player={player}
                leagueId={leagueId}
                caption="hätte gespielt"
                tone="positive"
              />
            ))}
            {potential.formation !== undefined && (
              <p className="text-[0.625rem] text-faint">
                {formationLabel(potential.formation)}
              </p>
            )}
          </>
        )}
        {comparison.flips[side] && (
          <p className="text-[0.6875rem] font-semibold text-accent">
            Hätte das Duell gedreht
          </p>
        )}
      </>
    )
  }

  return (
    <CompareCard
      title="Auf der Bank gelassen"
      hint="Beste erlaubte Elf aus dem ganzen Kader gegen die, die wirklich spielte"
    >
      <MirrorRow
        label="Verschenkt"
        values={[comparison.sides[0].left, comparison.sides[1].left]}
        note={[
          `${formatPoints(comparison.sides[0].best)} statt ${formatPoints(comparison.sides[0].actual)}`,
          `${formatPoints(comparison.sides[1].best)} statt ${formatPoints(comparison.sides[1].actual)}`,
        ]}
      />
      <SplitColumns className="mt-2" left={column(0)} right={column(1)} />
    </CompareCard>
  )
}
