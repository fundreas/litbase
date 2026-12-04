import type { StoryPage } from '@/lib/story/types'

/**
 * **Which pages make the story, and in what order** — shared by
 * [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md) and
 * [Vorglühen](../../../docs/pages/vorgluehen.md).
 *
 * Both features build a catalogue far longer than the story on purpose — forty
 * builders for ten slots — and both settle it with the same four rules. They
 * were written once, for the report, and lifted here when the second story
 * arrived rather than copied: a selection rule that drifts between two stories
 * is a rule nobody can state.
 *
 *  1. **The first and last page are fixed.** A story needs a way in and a
 *     curtain. Neither competes and neither counts against a group.
 *  2. **Spotlit pages come first.** A builder sets `spotlight` when *the
 *     reader* is at one end of its ranking — top or bottom, hero or culprit. A
 *     story is theirs, and a league-wide table they sit in the middle of is
 *     the page they tap past.
 *  3. **Then priority**, which each builder raises for itself when its numbers
 *     are striking. A page nobody would read is not merely last, it is out.
 *  4. **At most two pages from any one group.** Without this a league with
 *     busy breakdowns produces five event tallies in a row: the same question
 *     with a different number on it five times. The cap is what makes a story
 *     *a story* rather than a category dump.
 *
 * What survives is then replayed in **catalogue order**, not in the order it
 * was picked. Priority decides *whether* a page is in; the catalogue decides
 * *where*, so the story still runs from the reader outwards to the league.
 */

/** How many pages a story aims at. Two of them are the fixed ones. */
export const STORY_LENGTH = 10

/**
 * How many pages one group may contribute.
 *
 * Two, which is enough for a group to make its point twice and not enough for
 * it to become the story.
 */
export const GROUP_LIMIT = 2

/**
 * **A deterministic shuffle, seeded by the matchday.**
 *
 * Not randomness: the same page on the same matchday always gets the same
 * number, so a story replays identically and the tests can pin it. What it
 * does is make *different* matchdays order their tied pages differently,
 * which is the whole reason two quiet weekends do not produce the same ten
 * pages — a mid-table reader in a quiet league can leave a dozen pages sitting
 * on identical priorities, and a stable sort would then serve the same ten
 * every week.
 *
 * An FNV-style mix over the page id and the day — small, pure, and good
 * enough for breaking ties between a few dozen strings.
 */
export function shuffleKey(id: string, day: number): number {
  let hash = 0x811c9dc5 ^ (day * 0x01000193)
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0) % 100_000
}

export interface SelectedStory<TGroup extends string> {
  pages: Array<StoryPage<TGroup>>
  /** Pages a builder produced but the selection left out, for the docs. */
  droppedCount: number
}

/**
 * The four rules above, applied.
 *
 * `candidates` arrives in **catalogue order** and comes back in it; the
 * competition only decides membership. `opening` and `closing` may each be
 * `null`, in which case the story is simply one page shorter rather than
 * borrowing the slot — a story that quietly grew a middle page because its
 * opener dropped out would be a different length every week for a reason the
 * reader cannot see.
 */
export function selectStory<TGroup extends string>({
  opening,
  closing,
  candidates,
  seed,
  length = STORY_LENGTH,
  groupLimit = GROUP_LIMIT,
}: {
  opening: StoryPage<TGroup> | null
  closing: StoryPage<TGroup> | null
  candidates: Array<StoryPage<TGroup>>
  /** What the tie-break is seeded with — the matchday, for both stories. */
  seed: number
  length?: number
  groupLimit?: number
}): SelectedStory<TGroup> {
  const slots = Math.max(
    0,
    length - (opening === null ? 0 : 1) - (closing === null ? 0 : 1),
  )

  const ranked = [...candidates].sort((left, right) => {
    const spotlight =
      Number(right.spotlight === true) - Number(left.spotlight === true)
    if (spotlight !== 0) return spotlight
    if (right.priority !== left.priority) return right.priority - left.priority
    return shuffleKey(left.id, seed) - shuffleKey(right.id, seed)
  })

  const chosen = new Set<string>()
  const perGroup = new Map<TGroup, number>()
  for (const page of ranked) {
    if (chosen.size >= slots) break
    const used = perGroup.get(page.group) ?? 0
    if (used >= groupLimit) continue
    perGroup.set(page.group, used + 1)
    chosen.add(page.id)
  }

  const middle = candidates.filter((page) => chosen.has(page.id))

  return {
    pages: [
      ...(opening === null ? [] : [opening]),
      ...middle,
      ...(closing === null ? [] : [closing]),
    ],
    droppedCount: candidates.length - middle.length,
  }
}
