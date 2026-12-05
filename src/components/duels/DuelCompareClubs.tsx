import { Swords } from 'lucide-react'

import type { DuelRoster, MatchdayMatch } from '@/api/models'
import { CompareCard, SplitColumns } from '@/components/compare/CompareCard'
import {
  ComparePlayerChip,
  SideHeading,
} from '@/components/duels/DuelCompareCard'
import { Avatar } from '@/components/ui/Avatar'
import { clubClashes, clubStacks } from '@/lib/duelCompare/clubs'
import type { ClubClash, Pair, SideIndex } from '@/lib/duelCompare/types'
import { kickoff } from '@/lib/format'

/**
 * **Vereins-Duell** — the Bundesliga matches both managers have players in,
 * and the clubs each of them has stacked.
 *
 * The one card on the [Vergleich](./DuelCompareTab.tsx) that is about the
 * football rather than about the points. Twenty-two Kickbase players mostly
 * score in twenty-two separate universes; the exception is the fixture where
 * *his* defence is playing *my* striker, and one goal moves both halves of the
 * scoreline at once. Nothing else in the app says which fixture that is.
 *
 * It costs nothing: the match ids are already on every player's fixture, and
 * the clubs' names and crests come out of the matchday's own list, which is
 * the same cache entry the page's schedule fills — see
 * [`clubs.ts`](../../lib/duelCompare/clubs.ts).
 */
export function ClubClashCard({
  rosters,
  matches,
  leagueId,
  day,
}: {
  rosters: Pair<DuelRoster>
  matches: readonly MatchdayMatch[] | undefined
  leagueId: string | undefined
  day: number | undefined
}) {
  const clashes = clubClashes(rosters, matches)
  const stacks: Pair<ReturnType<typeof clubStacks>> = [
    clubStacks(rosters[0], matches),
    clubStacks(rosters[1], matches),
  ]

  if (
    clashes.length === 0 &&
    stacks[0].length === 0 &&
    stacks[1].length === 0
  ) {
    return null
  }

  const stackColumn = (side: SideIndex) => (
    <>
      <SideHeading
        roster={rosters[side]}
        leagueId={leagueId}
        day={day}
        align={side === 1 ? 'right' : 'left'}
      />
      {stacks[side].length === 0 ? (
        <p className="text-[0.6875rem] text-faint">Breit gestreut</p>
      ) : (
        stacks[side].map((stack) => (
          <span
            key={stack.teamId}
            className="flex min-w-0 items-center gap-1.5 text-[0.6875rem] text-muted"
          >
            <Avatar
              src={stack.team?.image}
              name={stack.team?.symbol ?? stack.teamId}
              size={16}
              square
              className="bg-transparent"
            />
            <span className="nums shrink-0 font-semibold text-ink">
              {stack.count}×
            </span>
            <span className="truncate">
              {stack.team?.name ?? stack.team?.symbol ?? stack.teamId}
            </span>
          </span>
        ))
      )}
    </>
  )

  return (
    <CompareCard
      title="Vereins-Duell"
      hint="Spiele, in denen beide Manager Spieler stehen haben"
    >
      {clashes.length === 0 ? (
        <p className="text-[0.6875rem] text-faint">
          Kein gemeinsames Spiel — die beiden Elfen laufen diesen Spieltag
          aneinander vorbei.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {clashes.map((clash) => (
            <li key={clash.matchId}>
              <ClashRow clash={clash} leagueId={leagueId} />
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-[0.625rem] font-semibold tracking-wider text-faint uppercase">
        Vereine gestapelt
      </p>
      <SplitColumns
        className="mt-1.5"
        left={stackColumn(0)}
        right={stackColumn(1)}
      />
    </CompareCard>
  )
}

/**
 * One shared fixture: the two clubs across the top, then whose players are in
 * it — the left manager's on the left, as everywhere on this tab.
 *
 * The crests name the **match**, not the players' own clubs: a manager can
 * perfectly well have somebody on each side of it, and a row that claimed the
 * home crest for his column would be wrong exactly then.
 */
function ClashRow({
  clash,
  leagueId,
}: {
  clash: ClubClash
  leagueId: string | undefined
}) {
  const match = clash.match

  return (
    <div className="rounded-card border border-line bg-surface-2/40 px-2 py-1.5">
      <div className="flex items-center gap-1.5">
        {match === undefined ? (
          <span className="text-[0.6875rem] text-faint">Gemeinsames Spiel</span>
        ) : (
          <>
            <Avatar
              src={match.home.image}
              name={match.home.symbol}
              size={16}
              square
              className="bg-transparent"
            />
            <span className="truncate text-[0.6875rem] text-muted">
              {match.home.symbol} – {match.away.symbol}
            </span>
            <Avatar
              src={match.away.image}
              name={match.away.symbol}
              size={16}
              square
              className="bg-transparent"
            />
            <span className="nums ml-auto shrink-0 text-[0.625rem] text-faint">
              {kickoff(match.kickoff)}
            </span>
          </>
        )}
      </div>

      <div className="mt-1.5 flex items-start gap-1.5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {clash.players[0].map((player) => (
            <ComparePlayerChip
              key={player.id}
              player={player}
              leagueId={leagueId}
            />
          ))}
        </div>
        <Swords
          size={14}
          aria-hidden="true"
          className="mt-1.5 shrink-0 text-faint"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {clash.players[1].map((player) => (
            <ComparePlayerChip
              key={player.id}
              player={player}
              leagueId={leagueId}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
