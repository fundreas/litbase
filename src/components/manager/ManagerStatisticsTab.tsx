import { useState } from 'react'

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
    <Card className="overflow-hidden">
      <CardHeader
        title="Tabellenplatz"
        action={
          <span className="nums text-xs text-faint">
            {placement(last.placement)} von {last.leagueSize}
          </span>
        }
      />
      <ValueChart
        title="Tabellenplatz"
        isEmbedded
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
    </Card>
  )
}

/** The line's own high and low, each on a gridline that its label sits beside. */
function valueRange(days: TeamValueDay[]): ValueRange | undefined {
  const values = days.map((day) => day.value)
  const top = Math.max(...values)
  const bottom = Math.min(...values)
  if (top === bottom) return undefined
  return { top, bottom, grid: [top, (top + bottom) / 2, bottom] }
}

/**
 * The team value: the line, and the same readings as rows under it, newest
 * first.
 *
 * **One card, and one selection between them.** Every dot is a row and every
 * row a dot, and pointing at either picks out both — as two boxes under two
 * headings they read as two different figures.
 */
function TeamValueSection({
  days,
  failedCount,
  onRetry,
}: {
  days: TeamValueDay[]
  failedCount: number
  onRetry: () => void
}) {
  const [activeIndex, setActiveIndex] = useState<number | undefined>(undefined)
  if (days.length === 0) return null

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Teamwert"
        action={
          <span className="text-xs text-faint">zum Anpfiff des Spieltags</span>
        }
      />
      <ValueChart
        title="Teamwertverlauf"
        isEmbedded
        range={valueRange(days)}
        active={{ index: activeIndex, onChange: setActiveIndex }}
        points={days.map((day) => ({
          value: day.value,
          change: day.change,
          label: labelOf(day),
        }))}
      />

      {failedCount > 0 && (
        <p className="border-t border-line px-4 py-2 text-xs text-faint">
          {failedCount === 1
            ? 'Ein Spieltag fehlt'
            : `${String(failedCount)} Spieltage fehlen`}{' '}
          – die Werte ließen sich nicht laden.{' '}
          <button
            type="button"
            onClick={onRetry}
            className="font-medium text-accent hover:underline"
          >
            Erneut versuchen
          </button>
        </p>
      )}

      <ul className="divide-y divide-line border-t border-line">
        {days
          .map((day, index) => (
            <li
              key={day.day}
              onPointerEnter={() => {
                setActiveIndex(index)
              }}
              onPointerLeave={() => {
                setActiveIndex(undefined)
              }}
              className={cn(
                'flex items-center gap-2 px-4 py-2',
                index === activeIndex && 'bg-surface-2',
              )}
            >
              <span className="min-w-0 flex-1 truncate text-sm text-muted">
                {labelOf(day)}
                {!day.isToday && (
                  <span className="ml-1.5 text-xs text-faint">
                    {weekdayDate(day.start)}
                  </span>
                )}
              </span>
              <span className="nums shrink-0 text-sm font-semibold text-ink">
                {moneyShort(day.value)}
              </span>
              <span
                className={cn(
                  'nums w-18 shrink-0 text-right text-xs text-faint',
                  day.change !== undefined && day.change > 0 && 'text-positive',
                  day.change !== undefined && day.change < 0 && 'text-negative',
                )}
              >
                {day.change === undefined ? '–' : moneyDeltaShort(day.change)}
              </span>
            </li>
          ))
          .reverse()}
      </ul>
    </Card>
  )
}

/**
 * Where the manager stood after each matchday, and what the team was worth: a
 * card each.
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
      <TeamValueSection
        days={days}
        failedCount={failedCount}
        onRetry={statistics.refetch}
      />
    </div>
  )
}
