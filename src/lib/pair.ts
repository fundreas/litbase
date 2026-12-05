/**
 * **Two of something, in a fixed order** — the shape every side-by-side
 * comparison in this app is built on.
 *
 * It lives on its own rather than inside one feature because two features now
 * speak it: the [duel's Vergleich](./duelCompare/types.ts), which pairs two
 * managers, and the [player comparison](./playerCompare/types.ts), which pairs
 * two players. Both have the same one layout rule — the first subject is on
 * the left of every card, the second on the right — and a pair in the page's
 * own order is what makes that rule unbreakable: a figure that arrived as a
 * bare number would have to be told which half it belongs to at every call
 * site.
 */

/** The two sides of a comparison, in the order the page pairs them. */
export type Pair<T> = [T, T]

/** Which half of a comparison something belongs to. */
export type SideIndex = 0 | 1
