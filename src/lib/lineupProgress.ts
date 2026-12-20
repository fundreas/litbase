import { fixtureState } from '@/api/models'

/** Where a fielded eleven stands in a matchday: on the pitch, and still to come. */
export interface LineupProgress {
  /** Fielded players whose match is under way. */
  playing: number
  /** Fielded players whose match has not kicked off. */
  open: number
}

/**
 * **How many fielded players are playing, and how many have yet to kick off.**
 *
 * The one count behind every `n laufend · n offen` in the app — the duel
 * overview's cards and the duel and manager pages used to each do this
 * themselves, which is how two screens can come to disagree about the same
 * eleven. Pass the club of every **fielded** player; the bench is the caller's
 * to leave out.
 *
 * A player whose club has no fixture on the matchday counts in neither: he is
 * not playing and he is not going to.
 */
export function countLineupProgress(
  fieldedTeamIds: Iterable<string>,
  fixtureByTeamId: ReadonlyMap<
    string,
    { isFinished: boolean; kickoff: string }
  >,
  now?: number,
): LineupProgress {
  const progress: LineupProgress = { playing: 0, open: 0 }

  for (const teamId of fieldedTeamIds) {
    const fixture = fixtureByTeamId.get(teamId)
    if (fixture === undefined) continue
    const state = fixtureState(fixture, now)
    if (state === 'running') progress.playing += 1
    else if (state === 'upcoming') progress.open += 1
  }

  return progress
}

/** What the line says once a manager has nobody playing and nobody to come. */
export const LINEUP_DONE_LABEL = 'Alle durch'

/**
 * The count as words: `3 laufend · 4 offen`, with a zero dropped rather than
 * printed — `0 laufend` says nothing `4 offen` does not. Both zero is
 * {@link LINEUP_DONE_LABEL}: the eleven is through, and the score is final.
 */
export function lineupProgressLabel({ playing, open }: LineupProgress): string {
  const parts = [
    playing > 0 ? `${String(playing)} laufend` : undefined,
    open > 0 ? `${String(open)} offen` : undefined,
  ].filter((part) => part !== undefined)

  return parts.length === 0 ? LINEUP_DONE_LABEL : parts.join(' · ')
}
