import { ListOrdered } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { duelResultOf } from '@/api/hooks/useRanking'
import {
  duelIdOf,
  type DuelResult,
  type MatchdayStandings,
  type RankedManager,
} from '@/api/models'
import { ManagerAvatar } from '@/components/manager/ManagerAvatar'
import { DuelOutcomeLine } from '@/components/ranking/DuelOutcomeLine'
import { Card } from '@/components/ui/Card'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/States'
import { cn } from '@/lib/cn'
import { placement, points } from '@/lib/format'
import { matchdayPlacementAt } from '@/lib/managerMatchday'
import { managerMatchdayPath } from '@/lib/matchcenter'

/**
 * **Every manager of the league, ranked by what they scored on one matchday.**
 *
 * The counterpart of [`PlayerRankingTab`](./PlayerRankingTab.tsx): that one
 * ranks the competition's *players* for a matchday, this one ranks the
 * league's *managers* for it. Between them they answer the two questions a
 * played matchday raises — "who scored" and "who won the weekend".
 *
 * Not the same table as the [season standings](../../pages/RankingPage.tsx),
 * and deliberately so. That page is the league as it stands, cumulative and
 * duel-table-ordered; this is one matchday in isolation, which is the reading
 * the [Matchcenter](../../pages/MatchcenterPage.tsx) is about — in a duel
 * league its other tab shows the same managers paired off for the same day.
 *
 * **Every row opens that manager's matchday**, in every league — see
 * {@link ManagerRow}. In a duel league each row also names the opponent, says
 * how the duel went, and its figures link to
 * [that duel in detail](../../pages/DuelDetailPage.tsx) — the id is rebuilt
 * from the pair with {@link duelIdOf}, the same string the pairing mapper
 * produces, so no lookup table is needed.
 *
 * **The outcome is only claimed once the matchday is over.** *Gewonnen* is
 * past tense and a duel under way has not been won by anybody — level at `0`
 * in the third minute would read as *Remis*, which is the one thing it is not.
 * While a matchday runs the row names the opponent and stops there; who is
 * ahead is what the list's own order says.
 *
 * ## The placement is Kickbase's where there is one
 *
 * `mdpl` is the API's own placement for the matchday, and it is preferred over
 * counting rows so that two managers level on points share a place instead of
 * being told apart by the sort. It reads `0` for a matchday nobody has scored
 * in yet — early in a live matchday, most of all — and the row index stands in
 * then, which keeps a ranking of zeroes numbered `1…10` rather than `0…0`. The
 * rule is [`matchdayPlacementAt`](../../lib/managerMatchday.ts), which the
 * manager matchday page's summary reads too, so the two cannot disagree.
 */
export function ManagerRankingTab({
  standings,
  leagueId,
  viewerId,
  isFinished,
  isPending,
}: {
  standings: MatchdayStandings | undefined
  leagueId: string
  viewerId: string | undefined
  /** Is the matchday played out? Gates the duel outcome — see above. */
  isFinished: boolean
  isPending: boolean
}) {
  // Duel outcomes are resolved against the opponent named in `hhoui`, so the
  // whole field has to be addressable by id — exactly as on the season table.
  const byId = useMemo(
    () =>
      new Map(
        (standings?.managers ?? []).map((manager) => [manager.id, manager]),
      ),
    [standings],
  )

  if (isPending)
    return (
      // Inside the card the rows will land in, so the shape on screen does not
      // change when the standings arrive — only its contents.
      <Card className="p-3">
        <SkeletonList rows={10} />
      </Card>
    )

  const managers = standings?.managers ?? []

  if (managers.length === 0) {
    return (
      <EmptyState
        icon={<ListOrdered size={22} />}
        title="Keine Wertung"
        description="Für diesen Spieltag liefert Kickbase keine Punkte."
      />
    )
  }

  return (
    /* One card, rows flush inside it — the shape the
       [market](../../pages/MarketPage.tsx), the Kader and the
       [feed](../events/ActivityFeed.tsx) have. A standings table is the place
       it argues for itself hardest: the rows are one ranked sequence, and 8px
       of page between two placements said they were separate things. */
    <Card className="overflow-hidden">
      <ul className="divide-y divide-line">
        {managers.map((manager, index) => (
          <ManagerRow
            key={manager.id}
            manager={manager}
            rank={matchdayPlacementAt(manager, index)}
            isMe={manager.id === viewerId}
            duelResult={
              standings?.isDuelMode === true && isFinished
                ? duelResultOf(manager, byId)
                : undefined
            }
            opponent={
              manager.duelOpponentId === undefined
                ? undefined
                : byId.get(manager.duelOpponentId)
            }
            leagueId={leagueId}
            day={standings?.day}
          />
        ))}
      </ul>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * One manager's matchday — **the manager's matchday first, the duel second.**
 *
 *  - **The manager** — placement, face, name, outcome — opens
 *    [that manager's matchday](../../pages/ManagerMatchdayPage.tsx): their
 *    eleven, their bench and their live log for the day this row is about. In
 *    every league, so the ranking behaves the same wherever it is read.
 *  - **The figures**, in a duel league — the points and the duel points they
 *    earned — open [the duel](../../pages/DuelDetailPage.tsx) those numbers
 *    were scored in.
 *
 * Nested links are not HTML, so a row with two destinations splits along the
 * line the layout already drew; each target sits under what it is about and
 * clears the 44px minimum. **With no duel to open** — a league without duels,
 * or a manager the matchday left without an opponent — the whole row is the
 * one link, figures included: half a row that does nothing when tapped would
 * be the only dead spot in the list.
 *
 * It opened the season-long [manager page](../../pages/ManagerDetailPage.tsx)
 * until the matchday page existed. That page is one tap further, from the
 * matchday page's summary.
 */
function ManagerRow({
  manager,
  rank,
  isMe,
  duelResult,
  opponent,
  leagueId,
  day,
}: {
  manager: RankedManager
  rank: number
  isMe: boolean
  duelResult: DuelResult | undefined
  opponent: RankedManager | undefined
  leagueId: string
  day: number | undefined
}) {
  const managerTo = managerMatchdayPath(leagueId, manager.id, day)
  const duelTo =
    opponent === undefined
      ? undefined
      : `/leagues/${leagueId}/duels/${duelIdOf(manager.id, opponent.id)}?day=${String(day ?? '')}`

  /* The matchday's points are the headline — that is what the list is ranked
     by — with the duel points they earned under it, where the league awards
     any. */
  const figures = (
    <>
      <span className="nums block text-sm font-semibold text-ink">
        {points(manager.matchdayPoints)}
      </span>
      <span className="nums block text-xs text-muted">
        {manager.duelMatchdayPoints === undefined
          ? 'Pkt'
          : `${points(manager.duelMatchdayPoints)} Duellpkt`}
      </span>
    </>
  )

  /* Placement, face, name and outcome — what the manager half shows, whether
     it is the whole row or the left of two. */
  const identity = (
    <>
      {/* Placement and avatar are one group with a tight gap of their own, so
          the row's `gap-3` separates them from the text rather than pushing
          the number away from the face it belongs to — the season table's
          arrangement, and for the same reason. */}
      <span className="flex shrink-0 items-center gap-1.5">
        <span className="nums w-6 text-center text-base font-bold text-faint">
          {placement(rank)}
        </span>
        <ManagerAvatar manager={manager} size={44} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink">
          {manager.name}
          {isMe && <span className="ml-1.5 text-xs text-accent">du</span>}
        </span>
        {/* Renders nothing outside a duel league, where there is no duel and
            no opponent to name — so the row is then the points and nothing
            else, which is all the data says. */}
        <DuelOutcomeLine result={duelResult} opponentName={opponent?.name} />
      </span>
    </>
  )

  return (
    <li
      className={cn(
        // No card of its own: the rows sit flush in one card, divided by
        // hairlines. The viewer's own row is marked the way a marked row is
        // marked everywhere else now — a tinted ground and a 2px accent edge
        // down the left, drawn transparent on every other row so nothing
        // shifts sideways. See [`MarketRow`](../market/MarketRow.tsx).
        'flex items-stretch gap-1 border-l-2 bg-surface',
        isMe ? 'border-l-accent bg-accent/5' : 'border-l-transparent',
      )}
    >
      {duelTo === undefined ? (
        /* One destination, so one link across the whole row, figures and
           all. */
        <Link
          to={managerTo}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5',
            'transition-colors hover:bg-surface-2',
          )}
        >
          {identity}
          <span className="shrink-0 text-right">{figures}</span>
        </Link>
      ) : (
        <>
          <Link
            to={managerTo}
            className={cn(
              'flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5',
              'transition-colors hover:bg-surface-2',
            )}
          >
            {identity}
          </Link>
          <Link
            to={duelTo}
            title={`Duell gegen ${opponent?.name ?? ''} ansehen`}
            className={cn(
              'flex shrink-0 flex-col items-end justify-center px-3 py-2.5',
              'border-l border-line/70 transition-colors hover:bg-surface-2',
            )}
          >
            {figures}
            <span className="sr-only">Duell ansehen</span>
          </Link>
        </>
      )}
    </li>
  )
}
