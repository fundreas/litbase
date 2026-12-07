import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'
import { useMemo } from 'react'

import { api, get, post } from '@/api/client'
import { endpoints } from '@/api/endpoints'
import { toScoutedPlayers, type ScoutedPlayer } from '@/api/models'
import { qk } from '@/api/queryKeys'
import type { ScoutedPlayersResponse } from '@/api/types'

/**
 * The scout list changes only when *this* account changes it, and the toggle
 * that does so writes the cache itself — so nothing here needs a short leash.
 * Ten minutes, the cadence the other per-league tables (the club directory,
 * the league settings) are read at.
 */
const STALE_MS = 10 * 60_000

/**
 * The key every scout write is tagged with, so the pending ones can be read
 * back out of React Query by {@link useScoutedSet} — see *The mark is instant*
 * on {@link useScoutPlayer}.
 */
const SCOUT_MUTATION = (leagueId: string) => ['scout', leagueId] as const

/**
 * **The players this account has marked in one league** — Kickbase's scout
 * list, the wishlist a player is put on from his own page.
 *
 * **Most recently marked first**, which is the response's own order and the
 * only date this list has: there is no timestamp anywhere on the payload. That
 * order was verified rather than assumed — marks made seconds apart come back
 * newest-first regardless of player id, and only marks made inside the same
 * second fall back to id order. See
 * [`ScoutedPlayersResponse`](../types.ts) and
 * [docs/api/players.md](../../../docs/api/players.md#the-scout-list).
 *
 * Each entry is a small player row — name, club, position, market value,
 * availability, who owns him and whether he is listed — which is what lets the
 * [scout list](../../components/market/ScoutedListTab.tsx) be a page costing
 * one request rather than one per marked player.
 *
 * **A failure is not an error anybody is shown.** Every row that reads this
 * draws a mark or draws nothing, and "nothing" is also what an un-scouted
 * league looks like, so a market page whose scout list 404s is a market page
 * without marks rather than a market page with a banner across it. The scout
 * *tab* is the one consumer that would rather say so, and it is the one that
 * reads `isError` off this query.
 */
export function useScoutedPlayers(
  leagueId: string | undefined,
): UseQueryResult<ScoutedPlayer[]> {
  return useQuery({
    queryKey: qk.scoutedPlayers(leagueId ?? 'none'),
    enabled: leagueId !== undefined,
    staleTime: STALE_MS,
    queryFn: async () => {
      const response = await get<ScoutedPlayersResponse>(
        endpoints.leagues.scoutedPlayers(leagueId as string),
      )
      return toScoutedPlayers(response)
    },
  })
}

/**
 * The same list as a set of ids, for the rows that ask about one player at a
 * time — **plus whatever a tap has just changed and the server has not
 * confirmed yet.**
 *
 * Empty while the query is in flight and after a failure: a mark that is not
 * drawn yet and a mark there is no reason to draw look alike, which is the
 * right trade for something that decorates a row rather than carrying it.
 */
export function useScoutedSet(leagueId: string | undefined): Set<string> {
  const { data } = useScoutedPlayers(leagueId)
  const pending = usePendingScoutWrites(leagueId)

  return useMemo(() => {
    const ids = new Set((data ?? []).map((player) => player.id))
    for (const [playerId, scouted] of pending) {
      if (scouted) ids.add(playerId)
      else ids.delete(playerId)
    }
    return ids
  }, [data, pending])
}

/**
 * **Is this one player marked**, counting a write still in flight — what the
 * toggle on his page reads, so the chip flips under the thumb rather than a
 * round trip later.
 *
 * `undefined` until the list has landed: until then "not on the list" would be
 * a guess, and a guess that is acted on sends the wrong verb.
 */
export function useIsScouted(
  leagueId: string | undefined,
  playerId: string,
): boolean | undefined {
  const { data } = useScoutedPlayers(leagueId)
  const pending = usePendingScoutWrites(leagueId)

  const inFlight = pending.get(playerId)
  if (inFlight !== undefined) return inFlight
  if (data === undefined) return undefined
  return data.some((player) => player.id === playerId)
}

/** Marking a player, or taking the mark off again. */
export interface ScoutVariables {
  playerId: string
  /** `true` adds him to the list, `false` removes him. */
  scouted: boolean
}

/**
 * **Put a player on the scout list, or take him off it.**
 *
 * One mutation for both directions: they are the same decision seen from two
 * sides, they hit the same path with two verbs (`POST` adds, `DELETE`
 * removes), and neither carries a body — the player id is the whole request.
 * Both answer `{}` with a `200`, a second `POST` on an already-marked player
 * is a no-op rather than a `409`, and so is a second `DELETE` — all four
 * probed, which is why nothing here reads the response.
 *
 * **The only Kickbase write in the app behind a plain toggle.** Everything
 * else that writes — bidding, listing, selling — moves money and opens a
 * dialog first. A scout mark moves nothing, is invisible to the rest of the
 * league, and is undone by tapping the same control again, so a confirmation
 * step would be ceremony around a bookmark.
 *
 * ## The mark is instant, and nothing is invented to make it so
 *
 * **Removing** writes the cache first: the entry is simply dropped, which
 * needs nothing the mutation does not already know, and on the scout list the
 * row leaves under the thumb that swiped it.
 *
 * **Adding** cannot do that. An entry on this list carries a club, a position,
 * a market value, an owner and whether he is listed — none of which a player
 * id is enough to produce, and three of which would be a *claim* if they were
 * filled with a plausible zero. So the add is not written into the list at
 * all. Instead the write itself is the optimistic state: it is tagged with
 * {@link SCOUT_MUTATION} and {@link useScoutedSet} unions the pending ones
 * over the list, so every mark in the app flips immediately while the row that
 * would need the missing fields waits for the refetch that brings them.
 *
 * A rejected write disappears from that union when it settles, which puts the
 * mark back where it was; the list is re-read either way, because the server
 * is what the next page load believes.
 */
export function useScoutPlayer(
  leagueId: string | undefined,
): UseMutationResult<
  void,
  Error,
  ScoutVariables,
  { previous?: ScoutedPlayer[] }
> {
  const queryClient = useQueryClient()

  return useMutation({
    mutationKey: SCOUT_MUTATION(leagueId ?? 'none'),
    mutationFn: async ({ playerId, scouted }: ScoutVariables) => {
      if (leagueId === undefined) {
        throw new Error('Cannot scout a player without a league.')
      }
      const path = endpoints.leagues.scoutedPlayer(leagueId, playerId)
      if (scouted) {
        // No body: the endpoint declares none, and the id is already in the
        // path.
        await post<unknown>(path)
      } else {
        // `DELETE`, which the shared helpers do not cover — the same route
        // `useWithdrawOffer` takes, straight through the axios instance.
        await api.delete(path)
      }
    },
    onMutate: async ({ playerId, scouted }) => {
      if (leagueId === undefined) return {}
      const key = qk.scoutedPlayers(leagueId)
      // Otherwise a refetch already in flight lands after the optimistic write
      // and restores the state the tap just changed.
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<ScoutedPlayer[]>(key)
      // Only the removal, and only because it invents nothing — see above.
      if (!scouted && previous !== undefined) {
        queryClient.setQueryData<ScoutedPlayer[]>(
          key,
          previous.filter((player) => player.id !== playerId),
        )
      }
      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (leagueId === undefined || context?.previous === undefined) return
      queryClient.setQueryData(qk.scoutedPlayers(leagueId), context.previous)
    },
    onSettled: async () => {
      if (leagueId === undefined) return
      await queryClient.invalidateQueries({
        queryKey: qk.scoutedPlayers(leagueId),
      })
    },
  })
}

/**
 * Every scout write this league has in flight, as *player id → marked*.
 *
 * Read out of React Query's own mutation cache rather than held anywhere of
 * this module's own, which is what makes the optimistic mark work across
 * components: the toggle is on a player's page and the marks it governs are on
 * the market, in the Kader and in the league's player list, none of which
 * share a React tree with it.
 *
 * The last write for a player wins, which is what a thumb tapping a toggle
 * twice means.
 */
function usePendingScoutWrites(
  leagueId: string | undefined,
): Map<string, boolean> {
  const pending = useMutationState({
    filters: {
      mutationKey: SCOUT_MUTATION(leagueId ?? 'none'),
      status: 'pending',
      exact: true,
    },
    select: (mutation) => mutation.state.variables as ScoutVariables,
  })

  return useMemo(() => {
    const byPlayer = new Map<string, boolean>()
    for (const write of pending) {
      if (write === undefined) continue
      byPlayer.set(write.playerId, write.scouted)
    }
    return byPlayer
  }, [pending])
}
