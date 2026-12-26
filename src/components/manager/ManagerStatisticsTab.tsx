import type {
  ManagerStatistics,
  PlacementDay,
  TeamValueDay,
} from '@/api/hooks/useManagerStatistics'
import { Card, CardHeader } from '@/components/ui/Card'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { ValueChart, type ValueRange } from '@/components/ui/ValueChart'
import { cn } from '@/lib/cn'
import {
  delta,
  moneyDeltaShort,
  moneyShort,
  placement,
  weekdayDate,
} from '@/lib/format'

/** The current matchday, before it kicks off, carries today's value. */
function labelOf(day: TeamValueDay): string {
  return day.isToday ? 'Heute' : `${String(day.day)}. Spieltag`
}

/** More places than this and every one having a gridline is a hatching. */
const MAX_GRIDLINES = 10

/** First place at the top, the whole league under it. */
function placementRange(days: PlacementDay[]): ValueRange {
  // The largest table of the season: managers join and leave. At least two
  // places, or there is no scale to draw on.
  const bottom = Math.max(2, ...days.map((day) => day.leagueSize))
  const step = Math.ceil(bottom / MAX_GRIDLINES)
  const grid: number[] = []
  for (let place = 1; place <= bottom; place += step) grid.push(place)
  return { top: 1, bottom, grid }
}

function placesLabel(change: number): string {
  if (change === 0) return 'unverändert'
  return `${delta(change)} ${Math.abs(change) === 1 ? 'Platz' : 'Plätze'}`
}

/**
 * The league position after each finished matchday.
 *
 * Always on the scale of the whole league rather than the line's own high and
 * low: between second and third of ten there is not much of a story, and a
 * chart stretched to fit would tell one.
 */
function PlacementSection({ days }: { days: PlacementDay[] }) {
  const last = days.at(-1)
  if (last === undefined) return null

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 className="text-sm font-semibold text-ink">Tabellenplatz</h2>
        <span className="nums text-xs text-faint">
          {placement(last.placement)} von {last.leagueSize}
        </span>
      </div>
      <ValueChart
        title="Tabellenplatz"
        range={placementRange(days)}
        format={(value) => `${placement(value)} Platz`}
        formatChange={placesLabel}
        points={days.map((day) => ({
          value: day.placement,
          change: day.change,
          label: `${String(day.day)}. Spieltag`,
        }))}
      />
      {/* The readout needs a pointer; this is the same line without one. */}
      <ul className="sr-only">
        {days.map((day) => (
          <li key={day.day}>
            {day.day}. Spieltag: {placement(day.placement)} Platz
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * Where the manager stood after each matchday, and what the team was worth:
 * a line each, and the team values as a list under theirs, newest first.
 *
 * One reading per matchday, because that is the resolution Kickbase keeps —
 * see [`useManagerStatistics`](../../api/hooks/useManagerStatistics.ts).
 */
export function ManagerStatisticsTab({
  statistics,
}: {
  statistics: ManagerStatistics
}) {
  const { days, placements, failedCount } = statistics

  if (statistics.isError) {
    return <ErrorState error={statistics.error} onRetry={statistics.refetch} />
  }
  if (statistics.isPending) return <SkeletonList rows={6} />
  if (days.length === 0 && placements.length === 0) {
    return (
      <EmptyState
        title="Noch keine Statistik"
        description="Für diesen Manager liefert Kickbase in dieser Saison noch keine Werte."
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <PlacementSection days={placements} />

      <section className="flex flex-col gap-2">
        <h2 className="px-1 text-sm font-semibold text-ink">Teamwert</h2>
        <ValueChart
          title="Teamwertverlauf"
          points={days.map((day) => ({
            value: day.value,
            change: day.change,
            label: labelOf(day),
          }))}
        />
        {failedCount > 0 && (
          <p className="px-1 text-xs text-faint">
            {failedCount === 1
              ? 'Ein Spieltag fehlt'
              : `${String(failedCount)} Spieltage fehlen`}{' '}
            – die Werte ließen sich nicht laden.{' '}
            <button
              type="button"
              onClick={statistics.refetch}
              className="font-medium text-accent hover:underline"
            >
              Erneut versuchen
            </button>
          </p>
        )}
      </section>

      <Card>
        <CardHeader
          title="Spieltage"
          action={<span className="text-xs text-faint">zum Anpfiff</span>}
        />
        <ul className="divide-y divide-line">
          {[...days].reverse().map((day) => (
            <li key={day.day} className="flex items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1 truncate text-sm text-muted">
                {labelOf(day)}
                {!day.isToday && (
                  <span className="ml-2 text-xs text-faint">
                    {weekdayDate(day.start)}
                  </span>
                )}
              </span>
              <span className="nums shrink-0 text-sm font-semibold text-ink">
                {moneyShort(day.value)}
              </span>
              <span
                className={cn(
                  'nums w-20 shrink-0 text-right text-xs text-faint',
                  day.change !== undefined && day.change > 0 && 'text-positive',
                  day.change !== undefined && day.change < 0 && 'text-negative',
                )}
              >
                {day.change === undefined ? '–' : moneyDeltaShort(day.change)}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
