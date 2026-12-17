import { Euro, Percent } from 'lucide-react'
import { useState } from 'react'

import {
  forecastAhead,
  MARKET_VALUE_WINDOWS,
  windowSlice,
  type MarketValueForecast,
  type MarketValueHistory,
  type MarketValueWindow,
} from '@/api/models'
import { CompareCard, MirrorRow } from '@/components/compare/CompareCard'
import { CompareMarketValueChart } from '@/components/compare/CompareMarketValueChart'
import { SIDE_COLOR } from '@/components/compare/sides'
import { CHIP_ROW_START, FilterChip } from '@/components/ui/FilterChip'
import { PairToggle } from '@/components/ui/PairToggle'
import { Skeleton } from '@/components/ui/Skeleton'
import { moneyShort, moneyDeltaShort } from '@/lib/format'
import { alignSeries, indexSeries } from '@/lib/playerCompare/series'
import type { Pair, ValueSummary } from '@/lib/playerCompare/types'

/**
 * **The two cards about money** — what each player costs per point, and how
 * the two valuations have moved.
 *
 * Both read the market-value history the page fetches per player, which is the
 * same cache entry the [player page](../../pages/PlayerDetailPage.tsx)'s Markt
 * tab fills, so arriving here from either player is usually free.
 */

/* -------------------------------------------------------------------------- */
/* Preis-Leistung                                                             */
/* -------------------------------------------------------------------------- */

/**
 * **What a point of his costs.**
 *
 * The one figure on the page that puts a 5 M defender next to a 40 M striker
 * and says which is the better *buy*. Both euro-per-point rows are
 * `lowerIsBetter`: the smaller figure is marked and draws the longer bar,
 * because scaling by magnitude here would give a full-width bar to the player
 * who costs twice as much for the same return.
 *
 * *Im Saisonbereich* is where today's value sits between his own season low
 * and his season high — 0 % is at his floor, 100 % at his ceiling. It is
 * neither good nor bad on its own, which is why it carries no marking: a
 * player at his high has earned it, and a player at his low is either in
 * trouble or cheap.
 */
export function PriceCard({ values }: { values: Pair<ValueSummary> }) {
  if (
    values[0].marketValue === undefined &&
    values[1].marketValue === undefined
  ) {
    return null
  }

  return (
    <CompareCard
      title="Preis-Leistung"
      hint="Marktwert, Euro je Punkt und wie sich der Wert bewegt"
    >
      <div className="flex flex-col gap-2.5">
        <MirrorRow
          label="Marktwert"
          values={[values[0].marketValue, values[1].marketValue]}
          format={moneyShort}
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="€ je Punkt"
          values={[values[0].perPoint, values[1].perPoint]}
          format={moneyShort}
          lowerIsBetter
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="€ je Punkt, letzte 5"
          values={[values[0].perPointRecent, values[1].perPointRecent]}
          format={moneyShort}
          lowerIsBetter
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="24 Std."
          values={[values[0].changeDay, values[1].changeDay]}
          format={moneyDeltaShort}
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="7 Tage"
          values={[values[0].changeWeek, values[1].changeWeek]}
          format={moneyDeltaShort}
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="30 Tage"
          values={[values[0].changeMonth, values[1].changeMonth]}
          format={moneyDeltaShort}
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="Im Saisonbereich"
          values={[values[0].placeInRange, values[1].placeInRange]}
          format={(value) =>
            value === undefined ? '–' : `${String(Math.round(value * 100))} %`
          }
          tone={SIDE_COLOR}
          note={[rangeNote(values[0]), rangeNote(values[1])]}
        />
      </div>
    </CompareCard>
  )
}

/** `4,0 M € – 9,2 M €`, the span the share above is measured in. */
function rangeNote(value: ValueSummary): string | undefined {
  if (value.low === undefined || value.high === undefined) return undefined
  return `${moneyShort(value.low.value)} – ${moneyShort(value.high.value)}`
}

/* -------------------------------------------------------------------------- */
/* Marktwertverlauf                                                           */
/* -------------------------------------------------------------------------- */

/**
 * **Both histories on one chart.**
 *
 * Indexed to 100 at the start of the window by default, because the absolute
 * version of this chart is a 40 M line across the top and a 5 M line along the
 * bottom, and neither of them appears to move. The index asks the question the
 * card is for — *which of the two is going up* — and the euros are one tap
 * away for when the gap itself is the point.
 *
 * The windows are the player page's own
 * ({@link MARKET_VALUE_WINDOWS}), sliced out of the single 365-day response
 * exactly as the Markt tab slices it, so switching between them costs nothing.
 *
 * **The forecast is a figure, not a line.** The
 * [foresight](../../api/hooks/usePlayerForecast.ts) run publishes five days
 * ahead; drawn on a 90-day chart that is three pixels, and drawn on a 30-day
 * one it invites the reader to mistake a prediction for history. The move it
 * predicts is printed under the chart instead, per player, labelled as a
 * prediction. A player with no file simply has no line of his own, which is
 * normal — he joined after the last run.
 */
export function MarketValueCompareCard({
  histories,
  forecasts,
  names,
  isPending,
}: {
  histories: Pair<MarketValueHistory | undefined>
  /** `null` where the run has no file for him — a normal state, not an error. */
  forecasts: Pair<MarketValueForecast | null | undefined>
  names: Pair<string>
  isPending: boolean
}) {
  const [window, setWindow] = useState<MarketValueWindow>(
    MARKET_VALUE_WINDOWS[1],
  )
  const [isIndexed, setIsIndexed] = useState(true)

  if (isPending) {
    return (
      <CompareCard title="Marktwertverlauf">
        <Skeleton className="h-44 w-full" />
      </CompareCard>
    )
  }

  if (histories[0] === undefined && histories[1] === undefined) return null

  const sliced = ([0, 1] as const).map((side) => {
    const history = histories[side]
    return history === undefined ? [] : windowSlice(history, window).chart
  }) as Pair<ReturnType<typeof windowSlice>['chart']>

  const aligned = alignSeries(sliced)
  const points = isIndexed ? indexSeries(aligned) : aligned

  return (
    <CompareCard
      title="Marktwertverlauf"
      hint={
        isIndexed
          ? 'Beide auf 100 zu Beginn des Zeitraums — vergleichbar trotz unterschiedlicher Preisklassen'
          : 'Absolute Marktwerte in Euro'
      }
    >
      {/* The windows scroll and the mode toggle holds the right-hand end —
          `CHIP_ROW_START` is the row that shares its line with a control, the
          same arrangement the standings' position chips use. */}
      <div className="mb-2 flex items-center gap-2">
        <div className={CHIP_ROW_START} role="group" aria-label="Zeitraum">
          {MARKET_VALUE_WINDOWS.map((entry) => (
            <FilterChip
              key={entry.days}
              isActive={entry.days === window.days}
              onClick={() => {
                setWindow(entry)
              }}
            >
              {entry.label}
            </FilterChip>
          ))}
        </div>

        {/* The app's own two-view control, so a reader who has met it on the
            match ranking or the season table meets no second notation. */}
        <PairToggle
          value={isIndexed ? 'index' : 'euro'}
          options={[
            { value: 'index', icon: Percent, label: 'Indexiert auf 100' },
            { value: 'euro', icon: Euro, label: 'Absolute Marktwerte' },
          ]}
          onChange={(value) => {
            setIsIndexed(value === 'index')
          }}
          className="shrink-0"
        />
      </div>

      <CompareMarketValueChart
        points={points}
        names={names}
        isIndexed={isIndexed}
      />

      <ForecastLine histories={histories} forecasts={forecasts} names={names} />
    </CompareCard>
  )
}

/**
 * **What the forecast expects over its horizon**, per player, as one line.
 *
 * `forecastAhead` drops the predicted days Kickbase has since stamped for
 * real, so this is the move still ahead of the reader rather than one that has
 * already happened. A side with no file is left out of the line entirely; with
 * neither, the line is absent.
 */
function ForecastLine({
  histories,
  forecasts,
  names,
}: {
  histories: Pair<MarketValueHistory | undefined>
  forecasts: Pair<MarketValueForecast | null | undefined>
  names: Pair<string>
}) {
  const moves = ([0, 1] as const).map((side) => {
    const history = histories[side]
    if (history === undefined) return undefined
    const ahead = forecastAhead(history, forecasts[side])
    const last = ahead[ahead.length - 1]
    const latest = history.days[history.days.length - 1]
    if (last === undefined || latest === undefined) return undefined
    return { days: ahead.length, move: last.value - latest.value }
  })

  if (moves[0] === undefined && moves[1] === undefined) return null

  return (
    <p className="mt-2 text-[0.6875rem] text-muted">
      <span className="text-faint">Prognose: </span>
      {([0, 1] as const)
        .map((side) => {
          const move = moves[side]
          if (move === undefined) return undefined
          return `${names[side]} ${moneyDeltaShort(move.move)} in ${String(move.days)} Tagen`
        })
        .filter((line) => line !== undefined)
        .join(' · ')}
    </p>
  )
}
