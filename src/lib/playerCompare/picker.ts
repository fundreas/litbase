import type { PositionKey } from '@/api/models'

/**
 * **One candidate for the other half of a comparison**, whichever of the five
 * sources it came out of.
 *
 * The [picker](../../components/compare/PlayerComparePicker.tsx) reads a
 * squad, a market, a rival's squad, a club's roster and a name search, and
 * those are five payloads with five different shapes and five different ideas
 * of what a player is called. They are reduced to this on the way in, so the
 * row that draws them is written once and the ordering below has one set of
 * fields to sort on.
 *
 * Everything but the id and the name is optional, because every one of them is
 * genuinely missing from at least one source — a club's roster carries no
 * owner, a search result carries no average, a market listing carries no
 * points at all. A row leaves out what it was not given rather than filling it
 * with a nought.
 */
export interface CompareOption {
  id: string
  /** The last name, which is what every one of the five payloads agrees on. */
  name: string
  teamId?: string
  position?: PositionKey
  image?: string
  marketValue?: number
  averagePoints?: number
  /** Availability (`st`); `0` is fit. See `availabilityLabel`. */
  status?: number
  /** A source-specific second line — the asking price, the owner's name. */
  note?: string
}

/** How a list of candidates is split for the screen. */
export interface ArrangedOptions {
  /** What is shown first: the chosen position, or player A's own. */
  primary: CompareOption[]
  /**
   * The rest, under a divider. Empty whenever a single position is filtered
   * for, because then there *is* no rest worth offering.
   */
  secondary: CompareOption[]
}

/**
 * **Player A's own position first** — the ordering every source in the picker
 * uses.
 *
 * Comparing a keeper with a striker is allowed and occasionally the point; it
 * is just never the thing to *suggest*. So with no filter chosen the list
 * leads with the candidates who play where A plays, and the others follow
 * under a divider rather than being hidden — which is the difference between
 * a default and a restriction.
 *
 * Within each group the order is **by market value, descending**. A picker is
 * scanned for the name somebody already has in mind, and failing that for the
 * players worth comparing at all; alphabetical would serve neither.
 *
 * Player A is always removed. A comparison of a player with himself is the
 * picker, which is what the route does with a repeated id.
 */
export function arrangeOptions(
  options: CompareOption[],
  {
    exclude,
    lead,
    position,
  }: {
    /** Player A's id. */
    exclude: string
    /** Player A's position — what leads the list when nothing is filtered. */
    lead: PositionKey | undefined
    /** The chosen filter, or `undefined` for *Alle*. */
    position: PositionKey | undefined
  },
): ArrangedOptions {
  const byValue = (a: CompareOption, b: CompareOption) =>
    (b.marketValue ?? 0) - (a.marketValue ?? 0) || a.name.localeCompare(b.name)

  const candidates = options.filter((option) => option.id !== exclude)

  if (position !== undefined) {
    return {
      primary: candidates
        .filter((option) => option.position === position)
        .sort(byValue),
      secondary: [],
    }
  }

  if (lead === undefined) {
    return { primary: [...candidates].sort(byValue), secondary: [] }
  }

  return {
    primary: candidates
      .filter((option) => option.position === lead)
      .sort(byValue),
    secondary: candidates
      .filter((option) => option.position !== lead)
      .sort(byValue),
  }
}
