import { useQueries } from '@tanstack/react-query'

import { get } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { useEventTypeNames } from '@/api/hooks/usePlayerMatchEvents'
import type { FixtureState } from '@/api/models'
import { livePollMs } from '@/api/polling'
import { qk } from '@/api/queryKeys'
import type { PlayerCenterEvent, PlayerCenterResponse } from '@/api/types'
import { nowMs } from '@/lib/clock'
import { isFullTime, substitutionOf } from '@/lib/duelLive/eventCodes'

/**
 * After this long past kick-off a finished match stops waiting for its
 * whistle entries. Two hours of football and an hour of Kickbase's own
 * settling — a payload that still has none by then will not grow one.
 */
const WHISTLE_WAIT_MS = 3 * 60 * 60_000

/** One player whose actions a live log wants. */
export interface LiveSubject {
  id: string
  /** His club's fixture — the `mi` guard checks the answer against it. */
  matchId: string
  /** Where that fixture stands. Nothing is asked before kick-off. */
  state: FixtureState
  /** Kick-off, ISO 8601: bounds the wait for a finished match's whistle. */
  kickoff: string
  /**
   * `false` when the caller **knows** he is not on the pitch right now —
   * still on the club's bench, or taken off. Such a player is read once and
   * not polled. Leave it `true` when the caller cannot tell: his own payload
   * then says when he leaves (a substituted-off entry), and the poll stops.
   */
  isOnPitch: boolean
}

export interface LiveEvents {
  /** Raw player-centre entries per subject whose payload has landed. */
  eventsByPlayerId: Map<string, PlayerCenterEvent[]>
  /** The catalogue that names them. */
  names: Map<number, string> | undefined
  /** True until every asked-for payload has landed once. */
  isPending: boolean
  /** How many players are being asked about — `0` before any kick-off. */
  asked: number
}

/**
 * **Every scoring action of a set of players**, for the live logs — the
 * duel's and the match's.
 *
 * ## Only the players on the pitch are polled
 *
 * The player centre is per player, so a log costs one request per player per
 * [tick](../polling.ts). It pays that only for a player who can still change
 * the score **right now**:
 *
 *  - **Match not kicked off** — nothing is asked at all.
 *  - **Match running, player on the pitch** — polled.
 *  - **Match running, player off it** — on the club's bench, or taken off
 *    (the caller says so, or his own payload's substituted-off entry does):
 *    read once, then left alone. A substitute who comes on is the caller's
 *    news, and flips him back to polled.
 *  - **Match over** — read until his payload holds the whistle and the awards
 *    that come with it (the result bonus, the playing time, which a player
 *    taken off in the 60th still gets), then never again. A player whose
 *    payload is empty never played, and is not waited on.
 *
 * React Query pauses all of it while the window is hidden.
 *
 * The key is `qk.playerCenter` — the entry the
 * [breakdown dialog](../../components/player/PlayerMatchEventsDialog.tsx) and
 * `useMatchdayPoints` read — so tapping a row opens the sheet on data already
 * in hand, and no payload is ever fetched twice.
 */
export function useLiveEvents(
  leagueId: string | undefined,
  day: number | undefined,
  subjects: readonly LiveSubject[],
): LiveEvents {
  const wanted = subjects.filter((subject) => subject.state !== 'upcoming')

  const names = useEventTypeNames(wanted.length > 0)

  const queries = useQueries({
    queries: wanted.map((subject) => ({
      queryKey: qk.playerCenter(leagueId ?? 'none', subject.id, day ?? 0),
      enabled: leagueId !== undefined && day !== undefined,
      staleTime: (query: { state: { data?: PlayerCenterResponse } }) =>
        isSettled(subject, query.state.data) ? Infinity : 0,
      refetchInterval: (query: { state: { data?: PlayerCenterResponse } }) =>
        isPolled(subject, query.state.data) ? livePollMs() : (false as const),
      queryFn: () =>
        get<PlayerCenterResponse>(
          endpoints.leagues.playerCenter(leagueId as string, subject.id),
          { params: { dayNumber: day } },
        ),
    })),
  })

  // Rebuilt per render, as everywhere `useQueries` is used here.
  const eventsByPlayerId = new Map<string, PlayerCenterEvent[]>()
  for (const [index, query] of queries.entries()) {
    const entry = wanted[index]
    const center = query.data
    if (entry === undefined || center === undefined) continue
    // The same `mi` guard as the points fan-out: `dayNumber` selects the
    // fixture, and a silently ignored parameter would put another match's
    // actions into this one's log.
    if (center.mi !== undefined && String(center.mi) !== entry.matchId) {
      continue
    }
    eventsByPlayerId.set(entry.id, center.events ?? [])
  }

  return {
    eventsByPlayerId,
    names: names.data,
    isPending: queries.some((query) => query.isPending) || names.isPending,
    asked: wanted.length,
  }
}

/**
 * **Should this player be read again on the next tick?** The policy above,
 * as one predicate over what his payload already says.
 */
export function isPolled(
  subject: Pick<LiveSubject, 'state' | 'kickoff' | 'isOnPitch'>,
  data: PlayerCenterResponse | undefined,
  now: number = nowMs(),
): boolean {
  if (data === undefined) return false // the mount reads it; nothing to poll yet
  const events = data.events ?? []
  if (events.some(isFullTime)) return false
  if (subject.state === 'upcoming') return false
  if (subject.state === 'running') {
    return subject.isOnPitch && !hasLeftPitch(events)
  }
  // Finished: wait for the whistle's entries, within reason.
  if (events.length === 0) return false
  const kickoff = Date.parse(subject.kickoff)
  return Number.isNaN(kickoff) || now - kickoff < WHISTLE_WAIT_MS
}

/** Nothing more will come: a read is good for the rest of the session. */
function isSettled(
  subject: Pick<LiveSubject, 'state' | 'kickoff' | 'isOnPitch'>,
  data: PlayerCenterResponse | undefined,
): boolean {
  return data !== undefined && !isPolled(subject, data)
}

/** His latest substitution entry took him off. */
function hasLeftPitch(events: readonly PlayerCenterEvent[]): boolean {
  let last: 'in' | 'out' | undefined
  let lastSeq = -Infinity
  for (const event of events) {
    const direction = substitutionOf(event)
    if (direction === undefined) continue
    const seq = Number(event.ei ?? Number.NaN)
    if (Number.isFinite(seq) ? seq >= lastSeq : last === undefined) {
      last = direction
      if (Number.isFinite(seq)) lastSeq = seq
    }
  }
  return last === 'out'
}
