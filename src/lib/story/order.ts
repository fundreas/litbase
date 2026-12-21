import type { AnyStoryPage, IndexEntry, StoryPage } from '@/lib/story/types'

/**
 * **Which pages make the story, and in what order** — shared by
 * [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md) and
 * [Vorglühen](../../../docs/pages/vorgluehen.md).
 *
 * Both features build a catalogue far longer than the story on purpose — fifty
 * builders for sixteen slots — and both settle it with the same five rules. They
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
 *  4. **At most three pages from any one group.** Without this a league with
 *     busy breakdowns produces five event tallies in a row: the same question
 *     with a different number on it five times. The cap is what makes a story
 *     *a story* rather than a category dump.
 *  5. **Some groups have a floor as well as a ceiling.** The cap cannot help a
 *     category that loses every week on priority, which is what happened to
 *     the funny pages — see {@link RESERVED_GROUPS}.
 *
 * What survives is then replayed in **catalogue order**, not in the order it
 * was picked. Priority decides *whether* a page is in; the catalogue decides
 * *where*, so the story still runs from the reader outwards to the league.
 */

/**
 * How many pages a story aims at. Two of them are the fixed ones.
 *
 * **Sixteen, up from ten.** About forty builders competed for eight middle
 * slots, and the arithmetic of that was the complaint Andreas actually had:
 * the pages with the highest priorities are the serious ones — the table, the
 * gap to the top, the record — so the funny ones lost every week and the story
 * read as a statement of account. Sixteen is roughly ninety seconds of
 * swiping, which is still a sitting, and it leaves room for
 * {@link RESERVED_GROUPS} to do its job.
 */
export const STORY_LENGTH = 16

/**
 * How many pages one group may contribute.
 *
 * Three. Two was enough for a group to make its point twice and not enough for
 * it to become the story; at sixteen pages it was simply a cap that bound
 * everywhere at once and let low-priority filler in behind it.
 */
export const GROUP_LIMIT = 3

/**
 * **Groups that are guaranteed a share of the story.**
 *
 * The group cap stops a category becoming the story. It does nothing for the
 * opposite failure, which is the one this story had: a category that *never*
 * gets in because every one of its pages is about something silly and
 * therefore carries a lower priority than the league table.
 *
 * So `fun` — the streaks, the nonsense tallies and the transfer activity — is
 * given a floor as well as a ceiling. Three of its pages are picked before the
 * open competition starts, which is why `fun` pages set modest priorities and
 * still appear every week: the priority only decides *which* three.
 *
 * A floor is never a quota that invents pages. If only one `fun` page built at
 * all, one is what the story gets and the remaining slots go to the field.
 */
export const RESERVED_GROUPS: ReadonlyArray<{
  group: string
  minimum: number
}> = [{ group: 'fun', minimum: 3 }]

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
  /**
   * Pages a builder filled and the selection left out — **in catalogue
   * order**, the same order they would have been played in.
   *
   * They are not waste: they are what *Alle Karten* lists at the end of the
   * story, so a dropped ranking is one tap away rather than a number in the
   * docs. See {@link alleKarten}.
   */
  dropped: Array<StoryPage<TGroup>>
  /** How many of them there are — what the docs and the tests count. */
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
  reserved = RESERVED_GROUPS,
}: {
  opening: StoryPage<TGroup> | null
  closing: StoryPage<TGroup> | null
  candidates: Array<StoryPage<TGroup>>
  /** What the tie-break is seeded with — the matchday, for both stories. */
  seed: number
  length?: number
  groupLimit?: number
  /** Groups with a guaranteed minimum — see {@link RESERVED_GROUPS}. */
  reserved?: ReadonlyArray<{ group: string; minimum: number }>
}): SelectedStory<TGroup> {
  const slots = Math.max(
    0,
    length - (opening === null ? 0 : 1) - (closing === null ? 0 : 1),
  )

  /* **Followers ride with their lead** — see `follows`. They are taken out of
     the competition and put back behind whatever page they follow, in the
     story and in the dropped list alike. */
  const ids = new Set(candidates.map((page) => page.id))
  const isFollower = (page: StoryPage<TGroup>): boolean =>
    page.follows !== undefined && ids.has(page.follows)
  const followersOf = new Map<string, Array<StoryPage<TGroup>>>()
  for (const page of candidates) {
    if (!isFollower(page)) continue
    const lead = page.follows as string
    followersOf.set(lead, [...(followersOf.get(lead) ?? []), page])
  }
  const withFollowers = (
    pages: ReadonlyArray<StoryPage<TGroup>>,
  ): Array<StoryPage<TGroup>> =>
    pages.flatMap((page) => [page, ...(followersOf.get(page.id) ?? [])])

  /* **Pinned pages do not compete either** — see `pinned`. */
  const isPinned = (page: StoryPage<TGroup>): boolean =>
    page.pinned === true && !isFollower(page)

  const ranked = candidates
    .filter((page) => !isFollower(page) && !isPinned(page))
    .sort((left, right) => {
      const spotlight =
        Number(right.spotlight === true) - Number(left.spotlight === true)
      if (spotlight !== 0) return spotlight
      if (right.priority !== left.priority)
        return right.priority - left.priority
      return shuffleKey(left.id, seed) - shuffleKey(right.id, seed)
    })

  const chosen = new Set<string>()
  const perGroup = new Map<TGroup, number>()

  const take = (page: StoryPage<TGroup>): boolean => {
    if (chosen.size >= slots) return false
    if (chosen.has(page.id)) return false
    const used = perGroup.get(page.group) ?? 0
    if (used >= groupLimit) return false
    perGroup.set(page.group, used + 1)
    chosen.add(page.id)
    return true
  }

  /* **The reserved groups go first**, in the same ranked order, so the floor
     costs a guaranteed group nothing in *which* of its pages is picked — only
     that some of them are. Then the open competition runs over everything
     that is left, reserved groups included: a floor of three is not a cap of
     three, and a weekend where the funny pages are also the best ones gets
     them up to the group limit like anybody else. */
  for (const { group, minimum } of reserved) {
    let taken = 0
    for (const page of ranked) {
      if (taken >= minimum) break
      if (page.group !== group) continue
      if (take(page)) taken += 1
    }
  }

  for (const page of ranked) {
    if (chosen.size >= slots) break
    take(page)
  }

  const leads = candidates.filter((page) => !isFollower(page))
  const inStory = (page: StoryPage<TGroup>): boolean =>
    chosen.has(page.id) || isPinned(page)
  const middle = withFollowers(leads.filter(inStory))
  const dropped = withFollowers(leads.filter((page) => !inStory(page)))

  return {
    pages: [
      ...(opening === null ? [] : [opening]),
      ...middle,
      ...(closing === null ? [] : [closing]),
    ],
    dropped,
    droppedCount: dropped.length,
  }
}

/* -------------------------------------------------------------------------- */
/* Alle Karten                                                                */
/* -------------------------------------------------------------------------- */

/**
 * **The overview that follows the last page** — every page that was built and
 * not selected, each one tappable.
 *
 * Deliberately *after* the closing page rather than inside the story: the
 * Siegerehrung and the Orakel are curtains, and a reader who stops there has
 * read the story. What comes after the curtain is the programme.
 *
 * Returns `null` when nothing was dropped, which in a thin league is the
 * honest answer — an empty list of extras is worse than no page at all.
 */
export function alleKarten(
  dropped: readonly AnyStoryPage[],
): AnyStoryPage | null {
  if (dropped.length === 0) return null

  const entries: IndexEntry[] = dropped.map((page) => ({
    id: page.id,
    title: page.title,
    ...(page.emoji === undefined ? {} : { emoji: page.emoji }),
    ...(page.kicker === undefined ? {} : { kicker: page.kicker }),
  }))

  return {
    id: 'alle-karten',
    shape: 'index',
    scope: 'league',
    group: 'finale',
    emoji: '🗂️',
    tone: 'night',
    priority: 0,
    kicker: 'Was es sonst noch gab',
    title: 'Alle Karten',
    entries,
    note: `${String(entries.length)} Karten haben es nicht in die Geschichte geschafft. Tippen zum Ansehen.`,
  }
}
