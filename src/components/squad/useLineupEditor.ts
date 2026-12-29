import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { saveLineupError, useSaveLineup } from '@/api/hooks/useLineup'
import type { SquadMember } from '@/api/models'
import {
  canAddPosition,
  countPositions,
  effectiveFormation,
  lineupWrite,
  removalCandidates,
  savedLineup,
  swapIn,
  type Formation,
  type PositionCounts,
} from '@/lib/lineup'

/** Rapid taps collapse into one request instead of eleven. */
const SAVE_DEBOUNCE_MS = 600

export interface LineupEditor {
  /** Fielded players, in the order they were added. */
  lineup: SquadMember[]
  counts: PositionCounts
  /** The shape actually on the pitch, e.g. `2-1-0` while being assembled. */
  formation: Formation
  isFielded: (playerId: string) => boolean
  /** True when this player could join without displacing anyone. */
  hasRoomFor: (player: SquadMember) => boolean
  /** Field him, bench him, or open the swap dialog — whichever applies. */
  toggle: (player: SquadMember) => void
  remove: (playerId: string) => void
  /** Field him where there is room; does nothing where there is none. */
  add: (player: SquadMember) => void
  /**
   * Bring `incoming` on for `outgoing` in one edit — the answer the swap
   * dialog asks for, given directly by dropping one player onto the other.
   * Ignored where the exchange would leave no legal formation.
   */
  swap: (incoming: SquadMember, outgoing: SquadMember) => void
  /**
   * Rearrange the fielded players. Takes the complete new id order and
   * ignores anything that is not a permutation of the current lineup.
   */
  reorder: (orderedIds: string[]) => void
  /**
   * **Field exactly these players**, in this order — the whole eleven at once.
   *
   * Unlike {@link reorder} this changes *who* is on the pitch, so it is the
   * one entry point that is not a tap: the
   * [scenario's optimiser](../../lib/optimizeScenario.ts) computes an eleven
   * and hands it over whole, which eleven toggles could not do without walking
   * through the swap dialog eleven times.
   *
   * Validated the same way the server's own seed is: positions re-checked
   * against the formation rules, so a caller that gets it wrong produces a
   * short pitch rather than an illegal one.
   *
   * It takes the **players**, not their ids, and that is the whole reason this
   * signature is not {@link reorder}'s. The editor only knows the squad it was
   * handed, and on the scenario page that squad is already missing whoever is
   * marked for sale — so an eleven passed by id could not field a player the
   * same press is about to un-mark. Passing him in resolves him.
   */
  replace: (players: readonly SquadMember[]) => void
  /** Set while the swap dialog is deciding who makes way. */
  incoming: SquadMember | null
  cancelSwap: () => void
  confirmSwap: (outgoing: SquadMember) => void
  isSaving: boolean
  saveError: string | null
}

/**
 * The lineup, and everything that mutates it.
 *
 * Lives in a hook rather than inside the pitch because **both squad tabs edit
 * the same lineup**: the list toggles a player from his row, the pitch from
 * his portrait. Two copies of this state would let the tabs disagree, and the
 * list previously worked around that by reading the server's `lo` instead —
 * which lagged by a save round trip.
 *
 * Every change is saved via `POST /v4/leagues/{id}/lineup` — unless the editor
 * is a **sandbox** (`persist: false`), which is the whole difference between
 * arranging your team and asking what would happen if you bought someone. The
 * save replaces the lineup wholesale. Two consequences shape the code below:
 *
 *  - **Edits are coalesced.** Building an eleven from scratch is eleven taps;
 *    without debouncing that is eleven requests, each superseded by the next.
 *  - **Requests are serialised.** Because each payload is the complete state,
 *    an out-of-order response would leave the server holding a stale lineup.
 *    A save waits for the in-flight one and then sends whatever the *current*
 *    state is, so the last write always matches the last edit.
 *
 * The initial lineup is seeded from the squad's `lo` slot index, where slot 0
 * is the goalkeeper and benched players have no `lo` at all — see
 * {@link savedLineup}.
 */
export function useLineupEditor({
  squad,
  leagueId,
  persist = true,
}: {
  squad: SquadMember[]
  leagueId: string
  /**
   * Write edits back to Kickbase. **`false` makes the editor a sandbox**: the
   * lineup is real, the rules are real, and nothing leaves the browser.
   *
   * That is what the [what-if page](../../pages/WhatIfPage.tsx) fields a
   * player it does not own with — an XI built around a purchase that has not
   * happened cannot be saved, because eleven of its slots may hold a player
   * the server would refuse and one of them holds a player the manager does
   * not have.
   */
  persist?: boolean
}): LineupEditor {
  const [lineupIds, setLineupIds] = useState<string[]>(() =>
    savedLineup(squad).map((player) => player.id),
  )
  const [incoming, setIncoming] = useState<SquadMember | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Gates the save effect so the server-seeded lineup is never written back
  // unchanged. State rather than a ref so flipping it re-runs that effect.
  const [isDirty, setIsDirty] = useState(false)

  const save = useSaveLineup(leagueId)

  const byId = useMemo(
    () => new Map(squad.map((player) => [player.id, player])),
    [squad],
  )

  const lineup = useMemo(() => fieldable(lineupIds, byId), [lineupIds, byId])

  const counts = useMemo(
    () => countPositions(lineup.map((player) => player.position)),
    [lineup],
  )
  const formation = useMemo(() => effectiveFormation(counts), [counts])

  /* Off `lineup`, never off `lineupIds`: the ids may still name a player the
     squad no longer holds — on the what-if page, one marked as sold — and a
     row asking `isFielded` about him has to get the pitch's answer. */
  const fieldedIds = useMemo(
    () => new Set(lineup.map((player) => player.id)),
    [lineup],
  )

  /* ------------------------------------------------------------------ */
  /* Persistence                                                         */
  /* ------------------------------------------------------------------ */

  /** What to send, a partial lineup included — see {@link lineupWrite}. */
  const write = useMemo(() => lineupWrite(lineup), [lineup])

  /**
   * The write is identified by its *content*, not by the identity of the
   * objects it came from.
   *
   * That distinction is load-bearing. A successful save invalidates the squad
   * query, so `squad` refetches, `lineup` becomes a new array, and a `write`
   * rebuilt from it would be a new object — firing the effect again, which
   * saves, invalidates, refetches, for ever. Refetch-on-window-focus would do
   * the same. Keying on content makes an unchanged lineup a no-op however
   * often its objects are rebuilt.
   */
  const writeKey =
    write.kind === 'clear'
      ? 'clear'
      : `${write.formation}|${write.playerIds.join(',')}`

  // The freshest write, parked in a ref *after* render so the timer callback
  // can read it without the effect having to depend on its identity.
  const writeRef = useRef(write)
  useEffect(() => {
    writeRef.current = write
  })

  const inFlightRef = useRef<Promise<unknown> | null>(null)
  // `mutateAsync` is a stable reference in React Query v5.
  const { mutateAsync } = save

  useEffect(() => {
    // A sandbox never writes, and the seeded lineup came from the server —
    // only a user's own edits, in an editor that persists, are worth saving.
    if (!persist || !isDirty) return

    const timer = window.setTimeout(() => {
      const run = async () => {
        const pending = writeRef.current

        // Serialise: never overlap two writes to the same resource, so the
        // last request to reach the server is the last edit the user made.
        try {
          await inFlightRef.current
        } catch {
          /* the previous save's failure is already reported */
        }

        const attempt = mutateAsync(pending)
          .then(() => {
            setSaveError(null)
          })
          .catch((error: unknown) => {
            setSaveError(saveLineupError(error))
          })

        inFlightRef.current = attempt
        await attempt
      }
      void run()
    }, SAVE_DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timer)
    }
  }, [writeKey, isDirty, mutateAsync, persist])

  /* ------------------------------------------------------------------ */
  /* Editing                                                             */
  /* ------------------------------------------------------------------ */

  /**
   * **The one way the lineup is edited**: `change` gets the ids that are on
   * the pitch and returns the ones that should be.
   *
   * Players missing from the squad are kept, behind everyone else. On the
   * what-if page that is a player marked as sold: un-marking him puts him back
   * where he stood, unless his place has been filled since — whoever was
   * fielded in the meantime comes first, and {@link fieldable} leaves him on
   * the bench. The next edit then forgets him, so he cannot walk back on by
   * himself when a place opens up later.
   */
  const edit = useCallback(
    (change: (fielded: string[]) => string[]) => {
      setIsDirty(true)
      setLineupIds((current) => [
        ...change(fieldable(current, byId).map((player) => player.id)),
        ...current.filter((id) => !byId.has(id)),
      ])
    },
    [byId],
  )

  const remove = useCallback(
    (playerId: string) => {
      edit((fielded) => fielded.filter((id) => id !== playerId))
    },
    [edit],
  )

  /**
   * Reorder the eleven without changing who is in it.
   *
   * Order is not cosmetic: `players` is posted positionally, so a player's
   * index within his position group *is* the slot Kickbase gives him and comes
   * back as `lo`. Moving the third midfielder to the front is therefore a real
   * edit that has to be saved — see {@link buildSlots}.
   *
   * Guarded rather than trusted, because the caller composes this order from a
   * drag preview that a squad refetch could have outrun: anything that is not
   * a permutation of the current lineup is dropped, so a stale drag can never
   * bench a player or resurrect one.
   */
  const reorder = useCallback(
    (orderedIds: string[]) => {
      const unique = new Set(orderedIds)
      if (unique.size !== lineup.length) return
      if (!lineup.every((player) => unique.has(player.id))) return
      if (orderedIds.every((id, index) => id === lineup[index]?.id)) return

      edit(() => orderedIds)
    },
    [edit, lineup],
  )

  const replace = useCallback(
    (players: readonly SquadMember[]) => {
      const accepted: SquadMember[] = []
      for (const player of players) {
        if (accepted.some((other) => other.id === player.id)) continue
        const counts = countPositions(accepted.map((other) => other.position))
        if (!canAddPosition(counts, player.position)) continue
        accepted.push(player)
      }

      const next = accepted.map((player) => player.id)
      if (
        next.every((id, index) => id === lineupIds[index]) &&
        next.length === lineupIds.length
      ) {
        return
      }

      setIsDirty(true)
      setLineupIds(next)
    },
    [lineupIds],
  )

  const toggle = useCallback(
    (player: SquadMember) => {
      if (fieldedIds.has(player.id)) {
        remove(player.id)
        return
      }
      if (canAddPosition(counts, player.position)) {
        edit((fielded) => [...fielded, player.id])
        return
      }
      // No room for this position: ask who makes way rather than silently
      // refusing the tap.
      setIncoming(player)
    },
    [counts, edit, fieldedIds, remove],
  )

  const add = useCallback(
    (player: SquadMember) => {
      if (fieldedIds.has(player.id)) return
      if (!canAddPosition(counts, player.position)) return
      edit((fielded) => [...fielded, player.id])
    },
    [counts, edit, fieldedIds],
  )

  const swap = useCallback(
    (player: SquadMember, outgoing: SquadMember) => {
      if (fieldedIds.has(player.id)) return
      const isLegal = removalCandidates(lineup, player).some(
        (candidate) => candidate.id === outgoing.id,
      )
      if (!isLegal) return
      edit(() => swapIn(lineup, player, outgoing).map((other) => other.id))
    },
    [edit, fieldedIds, lineup],
  )

  const confirmSwap = useCallback(
    (outgoing: SquadMember) => {
      if (incoming === null) return
      edit((fielded) => [
        ...fielded.filter((id) => id !== outgoing.id),
        incoming.id,
      ])
      setIncoming(null)
    },
    [edit, incoming],
  )

  const cancelSwap = useCallback(() => {
    setIncoming(null)
  }, [])

  return {
    lineup,
    counts,
    formation,
    isFielded: (playerId) => fieldedIds.has(playerId),
    hasRoomFor: (player) => canAddPosition(counts, player.position),
    toggle,
    remove,
    add,
    swap,
    reorder,
    replace,
    incoming,
    cancelSwap,
    confirmSwap,
    isSaving: save.isPending,
    saveError,
  }
}

/**
 * Who is actually on the pitch out of a list of ids: the players the squad
 * still holds, in order, as long as a formation has room for them.
 */
function fieldable(
  ids: readonly string[],
  byId: ReadonlyMap<string, SquadMember>,
): SquadMember[] {
  const accepted: SquadMember[] = []
  for (const id of ids) {
    const player = byId.get(id)
    if (player === undefined) continue
    const counts = countPositions(accepted.map((other) => other.position))
    if (canAddPosition(counts, player.position)) accepted.push(player)
  }
  return accepted
}
