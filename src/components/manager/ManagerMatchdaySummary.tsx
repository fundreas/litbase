import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'

import type { DuelRoster, MatchdayState, RankedManager } from '@/api/models'
import { DuelStrip } from '@/components/manager/ManagerHeader'
import { ManagerAvatar } from '@/components/manager/ManagerAvatar'
import { cn } from '@/lib/cn'
import { placement, points } from '@/lib/format'
import { lineupProgressLabel } from '@/lib/lineupProgress'
import type { ManagerDuel } from '@/lib/managerMatchday'

/**
 * **Who, how many, where, and what is left** — the head of the
 * [manager matchday page](../../pages/ManagerMatchdayPage.tsx), above both of
 * its views and unmoved when they switch, as the duel's scoreline is above its
 * own.
 *
 * ```
 *   (A)  Peterpan007  du                        978
 *        3. Platz · 12. Spieltag · Live         Pkt  ›
 *        3 laufend · 4 offen
 * ```
 *
 * **Every figure is the matchday's**, never the season's: the points and the
 * placement are the ones the [Matchcenter's ranking](../ranking/ManagerRankingTab.tsx)
 * row showed, off the same cache entry and through the same
 * [placement rule](../../lib/managerMatchday.ts), so the page cannot disagree
 * with the row it was opened from. The season is what the full
 * [manager page](../../pages/ManagerDetailPage.tsx) is for — and **the whole
 * card is the link to it**, `?day=` and all, the way the duel's scoreline
 * halves link their managers: the largest target the head of a page can offer
 * a thumb, and nothing else on it competes for the tap.
 *
 * `n laufend · n offen` only while the matchday runs: before it every fielded
 * player is open, which is eleven for everybody and not news; after it there
 * is nothing left to come. Before kick-off the points read `–` rather than a
 * `0` that would look like a result.
 *
 * In a duel league the manager's **duel** of the day follows, as the strip the
 * full manager page carries — absent where the matchday left them without an
 * opponent, and everywhere duels are not played.
 */
export function ManagerMatchdaySummary({
  manager,
  rank,
  day,
  state,
  roster,
  duel,
  isViewer,
  leagueId,
}: {
  /** The manager's row on this matchday's standings. */
  manager: RankedManager
  /** Placement on the day; `undefined` before anybody has scored. */
  rank: number | undefined
  day: number
  state: MatchdayState | undefined
  /** For the players running / still to come; absent while it loads. */
  roster: DuelRoster | undefined
  duel: ManagerDuel | undefined
  isViewer: boolean
  leagueId: string
}) {
  const hasStarted = state === 'live' || state === 'finished'

  return (
    <div className="flex flex-col gap-2">
      <Link
        to={`/leagues/${leagueId}/managers/${manager.id}?day=${String(day)}`}
        title={`${manager.name} ansehen`}
        className={cn(
          'flex items-center gap-3 rounded-card border border-line bg-surface px-3 py-2.5',
          'transition-colors hover:bg-surface-2',
          'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
          isViewer && 'border-accent/50',
        )}
      >
        <ManagerAvatar manager={manager} size={48} />

        <div className="min-w-0 flex-1">
          <h1 className="flex min-w-0 items-center gap-1.5 text-base font-bold tracking-tight text-ink">
            <span className="truncate">{manager.name}</span>
            {isViewer && (
              <span className="shrink-0 text-xs font-medium text-accent">
                du
              </span>
            )}
          </h1>
          <p className="nums truncate text-xs text-muted">
            {hasStarted && rank !== undefined && (
              <>
                <span className="font-semibold text-ink">
                  {placement(rank)} Platz
                </span>
                {' · '}
              </>
            )}
            {String(day)}. Spieltag
            {state === 'live' && ' · Live'}
            {state === 'finished' && ' · Beendet'}
            {state === 'upcoming' && ' · Noch nicht angepfiffen'}
          </p>
          {state === 'live' && roster !== undefined && (
            <p className="nums truncate text-[0.6875rem] text-muted">
              {lineupProgressLabel({
                playing: roster.activeMatches,
                open: roster.openMatches,
              })}
            </p>
          )}
        </div>

        <span className="shrink-0 text-right">
          <span className="nums block text-2xl leading-none font-bold text-ink">
            {hasStarted ? points(manager.matchdayPoints) : '–'}
          </span>
          <span className="block text-[0.6875rem] text-muted">Pkt</span>
        </span>
        <ChevronRight
          size={16}
          aria-hidden="true"
          className="-mr-1 shrink-0 text-faint"
        />
      </Link>

      {duel !== undefined && (
        <DuelStrip duel={duel} manager={manager} leagueId={leagueId} />
      )}
    </div>
  )
}
