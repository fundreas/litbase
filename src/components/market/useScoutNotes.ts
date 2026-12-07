import { useCallback, useState } from 'react'

import { readJson, writeJson } from '@/lib/storage'

/** One note per player, per league. */
type Notes = Record<string, string>

const storageKey = (leagueId: string) => `litbase.scouted.notes.${leagueId}`

/**
 * **A private note on a marked player** — "wartet auf die Sperre", "erst unter
 * 12 M", "Rückrunde beobachten" — kept in this browser and nowhere else.
 *
 * ## Why local, and not on Kickbase
 *
 * Because Kickbase has no field for it. The scout list carries a player row
 * and nothing writable; the four scout paths take no body at all — the player
 * id *is* the request. So the choice is a note that lives in this browser or
 * no note, and a watchlist without one is missing the thing that makes it a
 * watchlist rather than a bookmark.
 *
 * The cost is said plainly on the editor rather than hidden: it does not
 * travel, and the Kickbase app will never show it.
 *
 * Keyed by league like the list itself, because the list is: the same player
 * marked in two leagues is two marks, and he is being watched for two
 * different squads.
 *
 * Through the app's safe localStorage wrapper, like every other remembered
 * preference — private mode and blocked storage throw on access, and failing
 * to keep a note must never be worse than not having one.
 */
export function useScoutNotes(leagueId: string): {
  /** The note on a player, or `''` when there is none. */
  noteFor: (playerId: string) => string
  /** Write it. An empty note is **removed**, not stored as a blank. */
  setNote: (playerId: string, note: string) => void
} {
  const [notes, setNotes] = useState<Notes>(
    () => readJson<Notes>(storageKey(leagueId)) ?? {},
  )

  const noteFor = useCallback(
    (playerId: string) => notes[playerId] ?? '',
    [notes],
  )

  const setNote = useCallback(
    (playerId: string, note: string) => {
      setNotes((previous) => {
        const next = { ...previous }
        const trimmed = note.trim()
        // An empty note is the absence of one. Keeping `''` would leave the
        // row wearing a note glyph that opens on nothing.
        if (trimmed === '') delete next[playerId]
        else next[playerId] = trimmed
        writeJson(storageKey(leagueId), next)
        return next
      })
    },
    [leagueId],
  )

  return { noteFor, setNote }
}
