import { POSITION_NAME } from '@/api/models'
import type { Pair, VerdictInput } from '@/lib/playerCompare/types'

/**
 * **Fazit** — two or three German sentences that name the real differences,
 * at the top of the
 * [comparison](../../components/compare/PlayerCompareView.tsx).
 *
 * Everything below it is figures, and figures are what the page is for; but a
 * reader who opens a comparison has one question, and reading eleven cards to
 * answer it is work the page can do itself. So the first card says the three
 * things the rest of the page would have told them: who scores more, who is
 * the cheaper point, and who is the safer bet to actually play.
 *
 * ## It is allowed to say nothing
 *
 * Every sentence is gated on the figures behind it existing, and a comparison
 * where neither player has kicked a ball produces **none** — the card then
 * returns `null` rather than three hedged sentences. That is the same rule the
 * [duel's Vergleich](../duelCompare/compare.ts) follows: a card with nothing
 * to say is absent, not empty.
 *
 * ## Near-ties say *gleichauf*
 *
 * Each comparison has a band, and inside it the sentence names both figures
 * and declares nobody. Without that a 101-to-99 average would read as a
 * verdict, which is exactly the kind of false precision a generated sentence
 * makes easy — the reader has no way of knowing the difference was two points
 * unless the sentence says so.
 */

/** Relative band inside which two averages are *gleichauf*. */
const AVERAGE_BAND = 0.08

/** The same for euros per point, where the figures are noisier. */
const PRICE_BAND = 0.12

/** Absolute band for the two start-likelihood readings, both `0…1`. */
const CHANCE_BAND = 0.1

/** As many sentences as the card will print. */
const MAX_SENTENCES = 3

/**
 * The sentences, in the order they are printed.
 *
 * A differing position comes **first** when it applies: it is the caveat the
 * three sentences under it have to be read through, and a reader told at the
 * end that they have been comparing a keeper with a striker has already drawn
 * the wrong conclusion. It costs the last sentence, which is the weakest of
 * the three — see {@link MAX_SENTENCES}.
 */
export function verdictOf(input: VerdictInput): string[] {
  const sentences: string[] = []

  const positions = positionSentence(input)
  if (positions !== undefined) sentences.push(positions)

  const scoring = scoringSentence(input)
  if (scoring !== undefined) sentences.push(scoring)

  const price = priceSentence(input)
  if (price !== undefined) sentences.push(price)

  const starting = startingSentence(input)
  if (starting !== undefined) sentences.push(starting)

  return sentences.slice(0, MAX_SENTENCES)
}

function positionSentence({
  names,
  positions,
}: VerdictInput): string | undefined {
  if (positions[0] === positions[1]) return undefined
  return `${names[0]} ist ${POSITION_NAME[positions[0]]}, ${names[1]} ${POSITION_NAME[positions[1]]} — die Zahlen unten messen zwei verschiedene Aufgaben.`
}

function scoringSentence({ names, seasons }: VerdictInput): string | undefined {
  const averages: Pair<number | undefined> = [
    seasons[0].average,
    seasons[1].average,
  ]
  const [a, b] = averages
  // Neither has played: there is no sentence to write, and the card would
  // rather be absent than hedge about two blanks.
  if (a === undefined && b === undefined) return undefined

  if (a === undefined || b === undefined) {
    // One of them has not played: that is itself the sentence, and a far more
    // useful one than an average nobody can compare against.
    const played = a === undefined ? 1 : 0
    const idle = played === 0 ? 1 : 0
    return `${names[idle]} hat diese Saison noch keinen Einsatz — nur ${names[played]} hat Zahlen vorzuweisen.`
  }

  const figures = `${points(a)} zu ${points(b)} Punkte pro Einsatz`
  if (isClose(a, b, AVERAGE_BAND)) {
    return `Pro Einsatz sind die beiden gleichauf: ${figures}.`
  }

  const better = a > b ? 0 : 1
  return `${names[better]} bringt pro Einsatz mehr: ${figures}.`
}

function priceSentence({ names, values }: VerdictInput): string | undefined {
  const [a, b] = [values[0].perPoint, values[1].perPoint]
  if (a === undefined || b === undefined) return undefined

  const figures = `${euros(a)} zu ${euros(b)} je Punkt`
  if (isClose(a, b, PRICE_BAND)) {
    return `Preislich nehmen sie sich nichts: ${figures}.`
  }

  // Lower is better here, and the sentence has to follow the meaning rather
  // than the larger number — the rule every *weniger ist besser* row on this
  // page follows.
  const cheaper = a < b ? 0 : 1
  return `${names[cheaper]} ist der günstigere Punkt: ${figures}.`
}

/**
 * **Who is the safer starter**, from whichever of the two readings both
 * players have.
 *
 * pointcast's `pStart` first, because it is a statement about the matchday
 * ahead and it exists for every player in the competition. Kickbase's own
 * tier is the fallback — it is served for the reader's own players and for
 * nobody else's, so on a comparison with a rival's player it is usually
 * missing on one side, and a sentence built on one tier and one blank would
 * be a sentence about the payload.
 *
 * The season's share of starts is the last resort and the only one that works
 * out of season.
 */
function startingSentence({
  names,
  seasons,
  probabilities,
  startChances,
}: VerdictInput): string | undefined {
  const [chanceA, chanceB] = startChances
  if (chanceA !== undefined && chanceB !== undefined) {
    const figures = `${percent(chanceA)} zu ${percent(chanceB)} Startelf-Chance`
    if (Math.abs(chanceA - chanceB) <= CHANCE_BAND) {
      return `Beide stehen am Wochenende ähnlich sicher drin: ${figures}.`
    }
    return `${names[chanceA > chanceB ? 0 : 1]} ist der sicherere Startelf-Kandidat: ${figures}.`
  }

  // The tier counts **down**: 1 is *Sicher dabei* and 5 is *Ausgeschlossen*,
  // so the smaller number is the safer starter.
  const [tierA, tierB] = probabilities
  if (tierA !== undefined && tierB !== undefined && tierA !== tierB) {
    return `Kickbase traut ${names[tierA < tierB ? 0 : 1]} den Startelf-Platz eher zu.`
  }

  const [shareA, shareB] = [seasons[0].startShare, seasons[1].startShare]
  if (shareA === undefined || shareB === undefined) return undefined

  const figures = `${percent(shareA)} zu ${percent(shareB)} der Spieltage`
  if (Math.abs(shareA - shareB) <= CHANCE_BAND) {
    return `In der Startelf standen beide etwa gleich oft: ${figures}.`
  }
  return `${names[shareA > shareB ? 0 : 1]} stand diese Saison häufiger in der Startelf: ${figures}.`
}

/** Within `band` of each other, measured against the larger of the two. */
function isClose(a: number, b: number, band: number): boolean {
  const scale = Math.max(Math.abs(a), Math.abs(b))
  if (scale === 0) return true
  return Math.abs(a - b) / scale <= band
}

/* The sentences spell their own figures rather than borrowing `format.ts`:
   they are prose, so a market value belongs in them as "1,2 Mio. €" — the
   written form — and not as the "1,200 M €" a column of numbers wants. */

const LOCALE = 'de-DE'

function points(value: number): string {
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 }).format(
    value,
  )
}

function euros(value: number): string {
  if (value >= 1_000_000) {
    return `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(value / 1_000_000)} Mio. €`
  }
  return `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 }).format(value)} €`
}

function percent(value: number): string {
  return `${String(Math.round(value * 100))} %`
}
