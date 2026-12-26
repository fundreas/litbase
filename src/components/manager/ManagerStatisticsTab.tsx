import type {
  ManagerTeamValues,
  TeamValueDay,
} from '@/api/hooks/useManagerTeamValues'
import { Card, CardHeader } from '@/components/ui/Card'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { ValueChart } from '@/components/ui/ValueChart'
import { cn } from '@/lib/cn'
import { moneyDeltaShort, moneyShort, weekdayDate } from '@/lib/format'

/** The current matchday, before it kicks off, carries today's value. */
function labelOf(day: TeamValueDay): string {
  return day.isToday ? 'Heute' : `${String(day.day)}. Spieltag`
}

/**
 * The manager's team value over the season: the line, and the same readings as
 * a list under it, newest first.
 *
 * One reading per matchday, because that is the resolution Kickbase keeps —
 * see [`useManagerTeamValues`](../../api/hooks/useManagerTeamValues.ts).
 */
export function ManagerStatisticsTab({
  teamValues,
}: {
  teamValues: ManagerTeamValues
}) {
  const { days, failedCount } = teamValues

  if (teamValues.isError) {
    return <ErrorState error={teamValues.error} onRetry={teamValues.refetch} />
  }
  if (teamValues.isPending) return <SkeletonList rows={6} />
  if (days.length === 0) {
    return (
      <EmptyState
        title="Noch kein Teamwert"
        description="Für diesen Manager liefert Kickbase in dieser Saison noch keine Teamwerte."
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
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
              onClick={teamValues.refetch}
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
