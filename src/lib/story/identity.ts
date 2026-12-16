/**
 * **The two stories, by name.**
 *
 * The player, the share text and the exported card's footer all have to say
 * which story a card came out of, and the file name a phone receives has to
 * start with it. That is four places per story, which is three too many to
 * spell a name in.
 *
 * `slug` is deliberately not derived from `name`: it is the first word of a
 * file name that is already in people's chats, and an umlaut rule changing
 * under it would quietly rename every card.
 */
export interface StoryIdentity {
  /** What the card's footer, the dialog title and the share text call it. */
  name: string
  /** The first word of a shared file's name. */
  slug: string
  /**
   * **The story covers every matchday up to `day`**, not `day` alone — so the
   * heading, the share text and the card's footer read *bis Spieltag 14*
   * rather than *14. Spieltag*. See {@link dayLabel}.
   */
  cumulative?: boolean
}

/** The report of a matchday already played. */
export const DRITTE_HALBZEIT: StoryIdentity = {
  name: 'Dritte Halbzeit',
  slug: 'dritte-halbzeit',
}

/**
 * The forecast of the matchday about to be played.
 *
 * **The name lives here and nowhere else.** Andreas floated *Aufwärmen*;
 * *Vorglühen* was proposed back and not objected to, and the pun is the one
 * its twin already makes — the Dritte Halbzeit is the drinking after the
 * match, this is the drinking before it. If it is ever renamed, it is renamed
 * on these two lines.
 */
export const VORGLUEHEN: StoryIdentity = {
  name: 'Vorglühen',
  slug: 'vorgluehen',
}

/**
 * The season so far, up to a closed matchday — see
 * [Saison-Wrapped](../../../docs/pages/saison-wrapped.md).
 */
export const SAISON_WRAPPED: StoryIdentity = {
  name: 'Saison-Wrapped',
  slug: 'saison-wrapped',
  cumulative: true,
}

/**
 * **Which matchday a story is about, in words** — `14. Spieltag`, or `bis
 * Spieltag 14` for a story that covers the season up to it. One function for
 * the dialog title, the share text and the exported card's footer, so the
 * three cannot disagree.
 */
export function dayLabel(story: StoryIdentity, day: number): string {
  return story.cumulative === true
    ? `bis Spieltag ${String(day)}`
    : `${String(day)}. Spieltag`
}

/** The same, as a piece of a file name: `14-spieltag`, `bis-spieltag-14`. */
export function daySlug(story: StoryIdentity, day: number): string {
  return story.cumulative === true
    ? `bis-spieltag-${String(day)}`
    : `${String(day)}-spieltag`
}
