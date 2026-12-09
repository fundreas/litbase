/**
 * **What sort of news an article is**, as something the app can draw.
 *
 * ligainsider files every article under one category and says which with an
 * icon; the [parser](./news.ts) reads that icon's `alt` into
 * `LigainsiderArticle.tag`, as free text. This module turns the text into one
 * of a closed set of keys, so a row can show an icon of the app's own instead
 * of a label that does not fit a phone.
 *
 * ## Where the list comes from
 *
 * Counted on 2026-12-09 over the first news page of 90 players and three pages
 * of every club's news — some 1,450 articles:
 *
 * | Label on ligainsider | Share | Key |
 * | --- | --- | --- |
 * | Sonstiges / Interview / Persönliches | 57 % | `misc` |
 * | Angeschlagen | 22 % | `doubtful` |
 * | Fit | 7 % | `fit` |
 * | Aufbautraining | 5 % | `rehab` |
 * | Verletzung | 4 % | `injured` |
 * | Schwerer angeschlagen | 2 % | `doubtfulSerious` |
 * | Rote Karte | 1 % | `redCard` |
 * | Nicht im Kader, Tribünengast / Nicht im Kader | 1 % | `notInSquad` |
 * | Einsatzchancen | < 1 % | `lineup` |
 * | Verhandlungen / Verträge / Rechtliches | < 1 % | `contract` |
 * | Raus aus der Liga | < 1 % | `leftLeague` |
 * | Gerüchte | < 1 % | `rumour` |
 * | 5. Gelbe Karte | < 1 % | `yellowCard` |
 * | Gelb-Rote Karte | < 1 % | `yellowRedCard` |
 *
 * ## Matched loosely, on purpose
 *
 * The same category is spelled differently on the two pages ("Nicht im Kader"
 * on a club's, "Tribünengast / Nicht im Kader" on a player's) and one label
 * carries a trailing space, so the text is normalised and matched on the word
 * that identifies it rather than compared whole.
 *
 * **A label nobody has seen is `other`**, not an error and not a guess: the
 * list above is a sample of a site that can add a category any day, and the
 * row then shows the general news icon it showed before any of this existed.
 */

export type NewsCategory =
  | 'misc'
  | 'doubtful'
  | 'doubtfulSerious'
  | 'injured'
  | 'rehab'
  | 'fit'
  | 'notInSquad'
  | 'lineup'
  | 'redCard'
  | 'yellowCard'
  | 'yellowRedCard'
  | 'contract'
  | 'rumour'
  | 'leftLeague'
  | 'other'

/**
 * First match wins, so the order is part of the table: "Gelb-Rote Karte"
 * contains "rote karte" and "Schwerer angeschlagen" contains "angeschlagen",
 * and each has to be asked for before the shorter one it contains.
 */
const RULES: readonly (readonly [needle: string, category: NewsCategory])[] = [
  ['gelb-rot', 'yellowRedCard'],
  ['rote karte', 'redCard'],
  ['gelbe karte', 'yellowCard'],
  ['schwerer angeschlagen', 'doubtfulSerious'],
  ['angeschlagen', 'doubtful'],
  ['verletzung', 'injured'],
  ['aufbautraining', 'rehab'],
  ['nicht im kader', 'notInSquad'],
  ['einsatzchance', 'lineup'],
  ['vertr', 'contract'],
  ['gerücht', 'rumour'],
  ['raus aus der liga', 'leftLeague'],
  ['sonstiges', 'misc'],
  // Last, and whole: three letters that would otherwise turn up inside some
  // longer label one day.
  ['fit', 'fit'],
]

/** The category behind a `tag`, or `other` for none and for an unknown one. */
export function newsCategory(tag: string | undefined): NewsCategory {
  if (tag === undefined) return 'other'

  const text = tag.toLowerCase().replace(/\s+/g, ' ').trim()
  if (text === '') return 'other'

  for (const [needle, category] of RULES) {
    if (needle === 'fit' ? text === 'fit' : text.includes(needle)) {
      return category
    }
  }
  return 'other'
}
