import { Link } from 'react-router'

import type { DuelHistory } from '@/api/hooks/useDuelHistory'
import { duelIdOf, type DuelRoster } from '@/api/models'
import {
  CompareCard,
  MirrorRow,
  SplitColumns,
} from '@/components/compare/CompareCard'
import { SideHeading } from '@/components/duels/DuelCompareCard'
import { DUEL_RESULT } from '@/components/ranking/duelResult'
import { FORM_DEPTH } from '@/components/ui/formDepth'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/cn'
import type { DuelMeeting, Pair, SideIndex } from '@/lib/duelCompare/types'
import { delta, points as formatPoints } from '@/lib/format'

/**
 * **What these two have done to each other, and how each is going** — the two
 * cards on the [Vergleich](./DuelCompareTab.tsx) that are not about this
 * matchday at all.
 *
 * Both are fed by [`useDuelHistory`](../../api/hooks/useDuelHistory.ts), which
 * costs one request per past matchday and usually none: every one of them is
 * the cache entry the [Matchcenter](../../pages/MatchcenterPage.tsx) and a manager's
 * [season of duels](../manager/ManagerPerformanceTab.tsx) already fill.
 *
 * **A first meeting is a sentence, not an empty card.** Two managers drawn
 * against each other for the first time have no record to show, and three
 * dashes under a heading would read as a failure to load.
 */
export function DuelHistoryCard({
  history,
  rosters,
  leagueId,
}: {
  history: DuelHistory
  rosters: Pair<DuelRoster>
  leagueId: string | undefined
}) {
  const { meetings, record, aggregate, biggest } = history.head2head
  const duelId = duelIdOf(rosters[0].manager.id, rosters[1].manager.id)

  return (
    <CompareCard
      title="Bisherige Duelle"
      hint={
        history.isPending
          ? undefined
          : 'Frühere Aufeinandertreffen dieser Saison'
      }
    >
      {history.isPending ? (
        <Pending count={history.pendingCount} />
      ) : meetings.length === 0 ? (
        <p className="text-[0.6875rem] text-muted">
          Erstes Duell der Saison — die beiden sind sich noch nicht begegnet.
        </p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {/* Siege against Siege: the right-hand figure is side 0's losses,
              which is exactly the number of duels side 1 won. The draws
              belong to neither half and sit between them. */}
          <MirrorRow
            label="Siege"
            values={[record.won, record.lost]}
            format={(value) => String(value ?? 0)}
          />
          {record.drawn > 0 && (
            <p className="nums -mt-1.5 text-center text-[0.625rem] text-faint">
              {record.drawn} Remis
            </p>
          )}

          <MirrorRow
            label="Punkte gesamt"
            values={aggregate}
            format={formatPoints}
          />

          {biggest !== undefined && (
            <p className="text-[0.6875rem] text-muted">
              Höchster Sieg:{' '}
              <span className="font-semibold text-ink">
                {rosters[biggest.side].manager.name}
              </span>{' '}
              am {String(biggest.meeting.day)}. Spieltag,{' '}
              <span className="nums">{delta(biggest.meeting.margin)}</span>{' '}
              Punkte
            </p>
          )}

          <ul className="flex flex-col gap-1">
            {meetings.map((meeting) => (
              <li key={meeting.day}>
                <MeetingRow
                  meeting={meeting}
                  duelId={duelId}
                  leagueId={leagueId}
                />
              </li>
            ))}
          </ul>

          {history.pendingCount > 0 && <Pending count={history.pendingCount} />}
        </div>
      )}
    </CompareCard>
  )
}

/**
 * One earlier meeting, **as a link back to that duel** — the scoreline, the
 * mark, and `?day=` so it opens on the right weekend.
 *
 * The duel id is the two manager ids sorted and joined, which is exactly what
 * the [detail route](../../pages/DuelDetailPage.tsx) takes, so the link needs
 * no lookup — and the matchday it lands on has usually just been fetched for
 * this very card.
 */
function MeetingRow({
  meeting,
  duelId,
  leagueId,
}: {
  meeting: DuelMeeting
  duelId: string
  leagueId: string | undefined
}) {
  const outcome =
    meeting.result === undefined ? undefined : DUEL_RESULT[meeting.result]
  const label = `${String(meeting.day)}. Spieltag: ${formatPoints(meeting.points[0])} zu ${formatPoints(meeting.points[1])}`

  const body = (
    <>
      <span className="nums w-7 shrink-0 text-[0.625rem] text-faint">
        {meeting.day}.
      </span>
      <span className="nums min-w-0 flex-1 truncate text-xs font-semibold text-ink">
        {formatPoints(meeting.points[0])}
        <span className="px-1 font-normal text-faint">:</span>
        {formatPoints(meeting.points[1])}
      </span>
      {outcome !== undefined && (
        <outcome.Icon
          size={12}
          aria-hidden="true"
          className={cn('shrink-0', outcome.className)}
        />
      )}
    </>
  )

  const className =
    'flex items-center gap-2 rounded-lg border border-line bg-surface-2/40 px-2 py-1.5'

  if (leagueId === undefined) {
    return (
      <span className={className} title={label}>
        {body}
      </span>
    )
  }

  return (
    <Link
      to={`/leagues/${leagueId}/duels/${duelId}?day=${String(meeting.day)}`}
      title={`${label} — Duell ansehen`}
      className={cn(className, 'transition-colors hover:bg-surface-2')}
    >
      {body}
    </Link>
  )
}

/**
 * **Each manager's last five duels**, and what they have averaged.
 *
 * The run is over every duel they played rather than only the meetings above:
 * the question is whether the man across the table is in form, which a
 * handful of head-to-heads cannot say. The marks are the app's own — ✓, –, ✗
 * from [`DUEL_RESULT`](../ranking/duelResult.ts) — fading into the season the
 * way the [standings' strip](../ranking/DuelFormStrip.tsx) does, so the
 * notation is the one a reader already knows.
 */
export function DuelFormCard({
  history,
  rosters,
  leagueId,
  day,
}: {
  history: DuelHistory
  rosters: Pair<DuelRoster>
  leagueId: string | undefined
  day: number | undefined
}) {
  if (history.isPending) {
    return (
      <CompareCard title="Form">
        <Pending count={history.pendingCount} />
      </CompareCard>
    )
  }

  if (history.form[0].count === 0 && history.form[1].count === 0) return null

  const column = (side: SideIndex) => {
    const form = history.form[side]
    const label =
      form.results.length === 0
        ? 'Noch kein beendeter Spieltag'
        : `Letzte Duelle: ${form.results
            .map((result) => DUEL_RESULT[result].text.toLowerCase())
            .join(', ')}`

    return (
      <>
        <SideHeading
          roster={rosters[side]}
          leagueId={leagueId}
          day={day}
          align={side === 1 ? 'right' : 'left'}
        />
        <span
          role="img"
          aria-label={label}
          title={label}
          className={cn(
            'flex items-center gap-0.5',
            side === 1 && 'flex-row-reverse',
          )}
        >
          {form.results.map((result, index) => {
            const outcome = DUEL_RESULT[result]
            return (
              <outcome.Icon
                // Newest first, so the index is the age of the mark.
                key={index}
                size={14}
                aria-hidden="true"
                style={{ opacity: FORM_DEPTH[index] }}
                className={cn('shrink-0', outcome.className)}
              />
            )
          })}
        </span>
        <span
          className={cn(
            'nums text-[0.6875rem] text-muted',
            side === 1 && 'text-right',
          )}
        >
          Ø {formatPoints(form.averagePoints)} Pkt
          <span className="text-faint">
            {' '}
            · {form.count} {form.count === 1 ? 'Spieltag' : 'Spieltage'}
          </span>
        </span>
      </>
    )
  }

  return (
    <CompareCard title="Form" hint="Letzte fünf Duelle, das jüngste zuerst">
      <SplitColumns left={column(0)} right={column(1)} />
    </CompareCard>
  )
}

/** The matchdays land one at a time; the cards say so rather than waiting. */
function Pending({ count }: { count: number }) {
  return (
    <p className="flex items-center gap-2 text-[0.6875rem] text-muted">
      <Spinner size={12} />
      <span>
        {count === 1
          ? 'Noch ein Spieltag wird geladen …'
          : `Noch ${String(count)} Spieltage werden geladen …`}
      </span>
    </p>
  )
}
