/** Display formatting. Kickbase is a German product, so de-DE throughout. */

import { nowMs } from '@/lib/clock'

const LOCALE = 'de-DE'

/**
 * **Three decimals at the millions, every euro below them** — `12,346 M €`,
 * `987.654 €`, `750 €`.
 *
 * `M` rather than the German `Mio.`: one character against four, on a row where
 * the money column is the widest thing competing with the name, and nobody who
 * plays this game has to be taught what it means.
 *
 * **Nothing under a million is abbreviated.** `988 K €` costs two characters
 * against `987.654 €` and throws away the 654 € it took to say it; a figure
 * that fits is better spelled out. The millions are the only place an
 * abbreviation buys anything, because there the alternative is `12.345.678 €`
 * — eleven characters on a line that has a name to fit as well.
 *
 * One decimal on a compact million is a resolution of a hundred thousand
 * euros: a player who moved 45.000 € overnight reads as not having moved, two
 * listings 80.000 € apart read as the same price, and a bid raised by half a
 * million changes the figure by nothing at all. Three decimals is the
 * **thousand**, which is the unit market values are quoted and compared in —
 * and below a million every euro is printed, so no figure in the app is ever
 * rounded past the place the game itself uses.
 *
 * Both bounds are set on the millions, so a column keeps its shape: `5,000 M €`
 * rather than a bare `5 M €` beside `12,346 M €`.
 *
 * **Composed by hand rather than by `notation: 'compact'`.** That notation
 * cannot express this rule: it abbreviates by magnitude, and what is wanted is
 * an abbreviation at one magnitude only. It also has a trap — a
 * `maximumFractionDigits: 1` on a *currency* silently clamps the minimum to 1
 * as well, since currency defaults to two, which is where the app's old stray
 * `390.000,0 €` came from.
 */
const MILLION = 1_000_000

const millions = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
})

function compact(value: number): string {
  if (Math.abs(value) >= MILLION)
    return `${millions.format(value / MILLION)} M €`
  return fullEuro.format(value)
}

const fullEuro = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
})

const decimal = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })

const signedDecimal = new Intl.NumberFormat(LOCALE, {
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
})

/**
 * `12,346 M €`, `987.654 €` — the default for money on a phone-width screen:
 * abbreviated at the millions, exact below them. See {@link compact}.
 */
export function money(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  return compact(value)
}

/** `12.350.000 €` — for detail views where the exact figure matters. */
export function moneyExact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  return fullEuro.format(value)
}

/**
 * Compact money with an explicit sign, for gains and losses — and the same
 * precision {@link money} has, so a figure and its change are quoted in the
 * same unit.
 */
export function moneyDelta(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  const formatted = compact(Math.abs(value))
  if (value === 0) return formatted
  return `${value > 0 ? '+' : '−'}${formatted}`
}

/**
 * `+150.000 €`, `−1.200.000 €` — the same signed figure, **to the euro**.
 *
 * For a difference the reader is actively steering: the
 * [offer dialog](../components/market/OfferDialog.tsx) adjusts a bid in steps
 * of one euro, and {@link moneyDelta}'s compact form would round the whole
 * bottom two rows of that keypad into no visible change at all. Same reason the
 * dialog's bounds are spelled out — see {@link moneyExact}.
 */
export function moneyDeltaExact(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  const formatted = fullEuro.format(Math.abs(value))
  if (value === 0) return formatted
  return `${value > 0 ? '+' : '−'}${formatted}`
}

const platePrecise = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

/**
 * `12,3 M €`, `987.654 €` — **money in statistics**: story cards, comparisons,
 * duels, player and team pages.
 *
 * {@link money}'s three decimals are for the places a figure is traded on —
 * the Kader, the Transfermarkt, the activity log — where a thousand euros
 * decides a bid. A statistic is read for its size, not its last digits, so
 * here the millions drop to one decimal. Below a million every euro is still
 * printed, exactly as {@link money} does.
 */
export function moneyShort(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  if (Math.abs(value) >= MILLION)
    return `${platePrecise.format(value / MILLION)} M €`
  return fullEuro.format(value)
}

/** {@link moneyShort} with an explicit sign, as {@link moneyDelta} is to {@link money}. */
export function moneyDeltaShort(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  const formatted = moneyShort(Math.abs(value))
  if (value === 0) return formatted
  return `${value > 0 ? '+' : '−'}${formatted}`
}

/**
 * **Money as a pitch plate can hold it** — `12,3 M`, `870 T`.
 *
 * {@link money}'s own form is the right one everywhere there is a line to put
 * it on: three decimals at the millions, every euro below. A plate over a
 * portrait is not that place. It is about 42px on a phone's eight-band duel
 * pitch, it already carries the opponent's crest, and `12,346 M €` is eleven
 * characters — the figure would be clipped mid-number on every card.
 *
 * So the resolution drops to **one decimal of a million** (a hundred thousand
 * euros) and to the **thousand** below that, and the `€` goes: the coin glyph
 * beside it is what says this is money, exactly as the target glyph is what
 * says a number is a prediction. The precise figure is never lost — it is in
 * the plate's tooltip and its screen-reader label, through {@link money}.
 *
 * `T` for *Tausend* alongside `M`, both German and both one character wide.
 */
export function moneyPlate(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  if (Math.abs(value) >= MILLION)
    return `${platePrecise.format(value / MILLION)} M`
  if (Math.abs(value) >= 1000)
    return `${decimal.format(Math.round(value / 1000))} T`
  return decimal.format(value)
}

export function points(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  return decimal.format(value)
}

export function delta(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  return signedDecimal.format(value)
}

/** `1.` — placement suffix as used in German tables. */
export function placement(value: number | null | undefined): string {
  if (value === null || value === undefined) return '–'
  return `${decimal.format(value)}.`
}

/** Below this, the countdown counts **seconds** — see {@link duration}. */
export const COUNTDOWN_SECONDS_FROM = 3 * 60

/**
 * `41 Std.`, `3 Std.`, `14 Min.`, `2:45` — for market listing countdowns.
 *
 * **Hours are the largest unit**, so a listing with two days on it reads
 * `41 Std.` rather than `1 Tag`. Days are the wrong currency here: the
 * question a countdown answers is "can I still think about this", and the
 * answer is arithmetic against the hours in an evening. Rounding 41 hours down
 * to "1 Tag" throws away most of what was asked.
 *
 * The last minutes are spelled out to the second. A listing settles at zero,
 * to whatever bid stands at that moment, so the closing minutes are the only
 * ones where the exact figure changes what you would do — and "1 Min." held
 * still for sixty seconds while the thing you were watching quietly ended.
 * Above {@link COUNTDOWN_SECONDS_FROM} the coarser units are enough, and the
 * caller can tick slowly.
 */
export function duration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'abgelaufen'

  if (seconds < COUNTDOWN_SECONDS_FROM) {
    const whole = Math.floor(seconds)
    const rest = whole % 60
    return `${String(Math.floor(whole / 60))}:${String(rest).padStart(2, '0')}`
  }

  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)

  if (hours >= 1) return `${String(hours)} Std.`
  return `${String(minutes)} Min.`
}

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

export function date(iso: string | null | undefined): string {
  if (!iso) return '–'
  const parsed = Date.parse(iso)
  return Number.isNaN(parsed) ? '–' : dateFormatter.format(parsed)
}

const weekdayDateFormatter = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

/** `Sa, 29. Aug.` — no year, for dates inside the running season. */
export function weekdayDate(iso: string | null | undefined): string {
  if (!iso) return '–'
  const parsed = Date.parse(iso)
  return Number.isNaN(parsed) ? '–' : weekdayDateFormatter.format(parsed)
}

const weekdayDayFormatter = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'short',
  day: 'numeric',
})

/**
 * `So., 4.` — a day of **this week**, with no month on it.
 *
 * For a row of chips covering five consecutive days, where the month is the
 * same for all but one of them and spelling it out is what forces the reader
 * to scroll to see the last option. The weekday is what makes it unambiguous
 * over a span that short, and the number is what tells two of the same weekday
 * apart across a longer one.
 */
export function weekdayDay(iso: string | null | undefined): string {
  if (!iso) return '–'
  const parsed = Date.parse(iso)
  return Number.isNaN(parsed) ? '–' : weekdayDayFormatter.format(parsed)
}

const timeFormatter = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * `18:30` — kick-off time, in the reader's own timezone.
 *
 * The API dates everything in UTC (`2026-09-05T16:30:00Z`), which is an hour
 * or two off what the fixture list says in Germany. `Intl` converts to the
 * browser's zone, which is the only one the reader cares about.
 */
export function time(iso: string | null | undefined): string {
  if (!iso) return '–'
  const parsed = Date.parse(iso)
  return Number.isNaN(parsed) ? '–' : timeFormatter.format(parsed)
}

const weekdayFormatter = new Intl.DateTimeFormat(LOCALE, { weekday: 'short' })

/**
 * A kick-off in the width of a figure slot: **`15:30` today, `So` any other
 * day.**
 *
 * The slot is the one a player's points will land in, so it is about five
 * characters wide, and both readings have to fit in it. Which one is wanted
 * depends entirely on the distance:
 *
 *  - **Today**, the time is the whole question — 15:30 or 18:30 is the
 *    difference between "watch this now" and "this evening".
 *  - **Any other day**, the time is the wrong answer to a question nobody
 *    asked. A Friday-evening reader looking at a lineup wants to know that half
 *    of it does not play until Sunday; `15:30` on eleven portraits says they
 *    all kick off at once, which is exactly the impression a matchday spread
 *    over three days should not give.
 *
 * The weekday is abbreviated (`Fr`, `Sa`, `So`) — the same form
 * {@link weekdayDate} uses — because the slot cannot hold *Sonntag* and does
 * not need to: a matchday spans one weekend, so two letters are unambiguous.
 * The full kick-off rides along as the tooltip and the screen-reader text
 * wherever this is drawn.
 *
 * Read against {@link nowMs}, not `Date.now()`, so the
 * dev [time machine](../dev/timeMachine/index.ts) sees the same "today"
 * everything else does.
 */
export function kickoffShort(
  iso: string | null | undefined,
  now: number = nowMs(),
): string {
  if (!iso) return '–'
  const parsed = Date.parse(iso)
  if (Number.isNaN(parsed)) return '–'
  return isSameDay(parsed, now)
    ? timeFormatter.format(parsed)
    : weekdayFormatter.format(parsed)
}

/**
 * The same calendar day **in the reader's own timezone**, which is the only
 * sense of "today" a person means. Not a 24-hour window: a Sunday 15:30
 * kick-off is *tomorrow* from Saturday evening, and eighteen hours away.
 */
function isSameDay(a: number, b: number): boolean {
  const left = new Date(a)
  const right = new Date(b)
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  )
}

/**
 * A key for the **calendar day** an instant falls on, in the reader's own
 * timezone — `2026-9-5`.
 *
 * Only ever used to group by, never shown, which is why it is not zero-padded
 * and not a date format anybody would recognise. The timezone is the point: the
 * API dates kick-offs in UTC, so a Saturday 20:30 in Germany is `18:30Z` and a
 * naive `slice(0, 10)` of the ISO string would put it on the right day only by
 * luck, and on the wrong one from November.
 *
 * An unparsable date gets its own bucket rather than joining a real day.
 */
export function dayKey(iso: string | null | undefined): string {
  const parsed = Date.parse(iso ?? '')
  if (Number.isNaN(parsed)) return 'unknown'
  const date = new Date(parsed)
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1)}-${String(date.getDate())}`
}

/**
 * `67'`, `90+'` — the minute a match is at.
 *
 * The API keeps counting into stoppage time: `95` was observed on a finished
 * match whose own `mtd` read `"90"`. Past ninety this collapses to `90+'`,
 * which is what a scoreboard shows and what a viewer expects — the exact figure
 * in the fourth minute of added time is not information anybody wanted.
 */
export function minute(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '–'
  return value > 90 ? "90+'" : `${decimal.format(value)}'`
}

/** `Sa, 5. Sep. · 18:30` — a kick-off, spelled out in full. */
export function kickoff(iso: string | null | undefined): string {
  if (!iso) return '–'
  const parsed = Date.parse(iso)
  if (Number.isNaN(parsed)) return '–'
  return `${weekdayDateFormatter.format(parsed)} · ${timeFormatter.format(parsed)}`
}

/**
 * `Fr, 4. Sep. – So, 6. Sep.` — a matchday's span.
 *
 * Collapses to a single date when both ends fall on the same day, which is
 * what an English week or a rescheduled matchday looks like.
 */
export function dateRange(
  fromIso: string | null | undefined,
  toIso: string | null | undefined,
): string {
  const from = weekdayDate(fromIso)
  const to = weekdayDate(toIso)
  return from === to ? from : `${from} – ${to}`
}

const relativeFormatter = new Intl.RelativeTimeFormat(LOCALE, {
  numeric: 'auto',
  style: 'short',
})

/**
 * `vor 5 Min.`, `vor 3 Std.`, `gestern`, `Do, 3. Sep.` — how long ago, for a
 * feed.
 *
 * Relative up to a day, because "vor 20 Min." is what a feed reader is asking
 * — was that before or after I looked last. Beyond a day the exact weekday
 * says more than "vor 4 Tagen" does, and it stops the whole log below the fold
 * reading as a countdown. `numeric: 'auto'` is what turns one day into
 * *gestern*.
 */
export function relativeTime(
  iso: string | null | undefined,
  now: number = nowMs(),
): string {
  if (!iso) return '–'
  const parsed = Date.parse(iso)
  if (Number.isNaN(parsed)) return '–'
  const seconds = Math.round((parsed - now) / 1000)
  const minutes = Math.round(seconds / 60)
  const hours = Math.round(minutes / 60)
  if (Math.abs(seconds) < 60) return 'gerade eben'
  if (Math.abs(minutes) < 60) return relativeFormatter.format(minutes, 'minute')
  if (Math.abs(hours) < 24) return relativeFormatter.format(hours, 'hour')
  if (isSameDay(parsed, now - 86_400_000)) {
    return relativeFormatter.format(-1, 'day')
  }
  return weekdayDateFormatter.format(parsed)
}

/** Up to two letters for avatar fallbacks. */
export function initials(name: string | null | undefined): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).slice(0, 2)
  const letters = parts.map((part) => part.charAt(0).toUpperCase()).join('')
  return letters || '?'
}
