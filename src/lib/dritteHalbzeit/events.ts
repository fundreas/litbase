/**
 * **What a scoring action *is*** — Kickbase's event catalogue, sorted into the
 * handful of things the [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md)
 * report actually asks about.
 *
 * ## Why titles and not ids
 *
 * `/v4/live/eventtypes` lists 621 entries and the same action appears under
 * **many** ids — one per game mode, plus variants with suffixes (`"3 Play"`,
 * `"PlusOne"`, `"1-ON-1"`) and per-position spellings (`"Goal (Striker)"`,
 * `"Goal (Midfielder)"`). A map keyed on ids would be 600 lines of magic
 * numbers that silently loses a category the day Kickbase adds a mode.
 *
 * So the catalogue is read **once** into `eti → category` by matching the
 * title.
 *
 * The single-action dialog on the player page does the opposite and keys on
 * `eti` ([`usePlayerMatchEvents`](../../api/hooks/usePlayerMatchEvents.ts)),
 * for a good reason: it tells **three specific** full-time awards apart, and
 * three ids are cheaper to pin than three titles that a translation pass could
 * move. Here the question is the other one — *which of 25 kinds of thing is
 * this* — and no list of ids survives that.
 *
 * ## Both languages, because `ti` is localised
 *
 * The plan this feature was built from recorded the titles as English
 * "regardless of app language". That is **wrong**, and this repo's own
 * [API notes](../../../docs/api/matches.md#get-v4liveeventtypes) say so from an
 * earlier probe: the same id answers *Ballverlust* to a `de-DE` request and
 * *Possession lost* to an `en-US` one, checked on `4240`, `4291` and `4237`.
 * The app's [client](../../api/client.ts) sends `de-DE`, so in the app this
 * catalogue arrives **German**; the probe the plan was written from sent no
 * `Accept-Language` and got English.
 *
 * Every rule below therefore carries needles in both languages. The German
 * spellings are the expected ones and have **not** been seen against a live
 * `de-DE` catalogue — the token available while this was built had expired.
 * They degrade safely: a title that matches nothing is simply uncategorised,
 * which empties a tally group and drops its page, rather than filing a goal
 * under fouls.
 *
 * ## Order is the whole algorithm
 *
 * Matching is "first rule whose needle is in the title", so the rules run from
 * the most specific to the least. Both languages need this and for the same
 * reason: *Own goal*, *Goal conceded* and *Mistake before Goal* all contain
 * **goal**, and *Eigentor*, *Gegentor* and *Fehler vor dem Gegentor* all
 * contain **tor**. Adding a rule means asking where it goes, not just what it
 * matches.
 */

/** The kinds of action the report counts. */
export type EventCategory =
  | 'goal'
  | 'ownGoal'
  | 'goalConceded'
  | 'assist'
  | 'deadlyPass'
  | 'bigChanceCreated'
  | 'bigChanceMissed'
  | 'longRange'
  | 'save'
  | 'clearedOnLine'
  | 'mistakeBeforeGoal'
  | 'possessionLost'
  | 'offside'
  | 'post'
  | 'handBall'
  | 'yellow'
  | 'secondYellow'
  | 'red'
  | 'foul'
  | 'tackleWon'
  | 'cornerWon'
  | 'penaltyScored'
  | 'penaltyMissed'
  | 'penaltySaved'
  | 'penaltyConceded'
  | 'penaltyWon'

/**
 * One rule: the category, the needles that mean it in either language, and
 * how they are looked for.
 *
 * `'word'` is for needles short enough to turn up inside an unrelated title:
 * it requires the title to *begin* with the needle and the needle to end on a
 * word boundary. *Tor* must not swallow *Torschussvorlage*, which is an
 * assist, and *Post* must not swallow a *postponed* anything.
 */
interface Rule {
  category: EventCategory
  needles: readonly string[]
  how?: 'word'
}

/** The needle is the title's first word (or the whole of it). */
function startsWithWord(haystack: string, needle: string): boolean {
  if (!haystack.startsWith(needle)) return false
  const next = haystack.charAt(needle.length)
  return next === '' || !/\p{L}/u.test(next)
}

const RULES: readonly Rule[] = [
  // Everything that contains "goal" / "tor" but is not one.
  { category: 'ownGoal', needles: ['own goal', 'eigentor'] },
  // Before `goalConceded`: in German the mistake is named *for* the goal it
  // led to — "Fehler vor dem Gegentor" — so it contains the other rule's
  // whole needle. In English the two share nothing and the order is free.
  {
    category: 'mistakeBeforeGoal',
    needles: ['mistake before goal', 'fehler vor'],
  },
  { category: 'goalConceded', needles: ['goal conceded', 'gegentor'] },
  // The penalty family, before the plain spellings below could swallow it:
  // "Penalty scored" is a goal, "Penalty saved (GK)" is a save. In German the
  // noun is the same throughout and the verb carries the meaning, so each
  // rule names the verb.
  {
    category: 'penaltyScored',
    needles: ['penalty scored', 'elfmeter verwandelt', 'elfmetertor'],
  },
  {
    category: 'penaltyMissed',
    needles: ['penalty missed', 'elfmeter verschossen', 'elfmeter vergeben'],
  },
  {
    category: 'penaltySaved',
    needles: ['penalty saved', 'elfmeter gehalten', 'elfmeter pariert'],
  },
  {
    category: 'penaltyConceded',
    needles: [
      'penalty conceded',
      'elfmeter verursacht',
      'elfmeter verschuldet',
    ],
  },
  { category: 'penaltyWon', needles: ['penalty won', 'elfmeter herausgeholt'] },
  // Before the goal rules: "Torschussvorlage" is an assist that begins with
  // the German word for goal.
  { category: 'assist', needles: ['assist', 'vorlage'] },
  { category: 'goal', needles: ['goal'] },
  // `word`, so "Tor" and "Tor (Stürmer)" match and no longer compound does.
  { category: 'goal', needles: ['tor'], how: 'word' },
  { category: 'deadlyPass', needles: ['deadly pass', 'tödlicher pass'] },
  {
    category: 'bigChanceCreated',
    needles: [
      'big chance created',
      'große chance herausgespielt',
      'grosse chance herausgespielt',
      'große chance kreiert',
    ],
  },
  {
    category: 'bigChanceMissed',
    needles: [
      'big chance missed',
      'große chance vergeben',
      'grosse chance vergeben',
      'große chance ausgelassen',
    ],
  },
  { category: 'longRange', needles: ['long range', 'distanz'] },
  { category: 'save', needles: ['shot saved', 'schuss gehalten', 'parade'] },
  {
    category: 'clearedOnLine',
    needles: ['cleared on the line', 'auf der linie'],
  },
  {
    category: 'possessionLost',
    needles: ['possession lost', 'ballverlust'],
  },
  { category: 'offside', needles: ['offside', 'abseits'] },
  { category: 'post', needles: ['post', 'pfosten', 'latte'], how: 'word' },
  { category: 'handBall', needles: ['hand ball', 'handball', 'handspiel'] },
  // Before the plain yellow: a second booking contains the word in both
  // languages ("2nd Yellow", "Gelb-Rote Karte").
  {
    category: 'secondYellow',
    needles: ['2nd yellow', 'second yellow', 'gelb-rot', 'gelbrot'],
  },
  { category: 'yellow', needles: ['yellow', 'gelbe karte'] },
  { category: 'red', needles: ['red card', 'rote karte'] },
  { category: 'foul', needles: ['foul'] },
  {
    category: 'tackleWon',
    needles: ['tackle won', 'zweikampf gewonnen'],
  },
  {
    category: 'cornerWon',
    needles: ['corner won', 'ecke herausgeholt'],
  },
]

/**
 * One catalogue title → its category, or `undefined` for the several hundred
 * entries this report has no question about (the structural kick-off and
 * full-time markers, the playing-time and result bonuses, …).
 */
export function categoryOf(title: string): EventCategory | undefined {
  const haystack = title.toLowerCase()
  for (const rule of RULES) {
    const hit = rule.needles.some((needle) =>
      rule.how === 'word'
        ? startsWithWord(haystack, needle)
        : haystack.includes(needle),
    )
    if (hit) return rule.category
  }
  return undefined
}

/**
 * The whole catalogue, resolved once.
 *
 * Built from the `Map<eti, title>`
 * [`useEventTypeNames`](../../api/hooks/usePlayerMatchEvents.ts) already
 * caches for the app, so this costs no request of its own.
 */
export function categoriesByTypeId(
  names: ReadonlyMap<number, string> | undefined,
): Map<number, EventCategory> {
  const byId = new Map<number, EventCategory>()
  if (names === undefined) return byId
  for (const [id, title] of names) {
    const category = categoryOf(title)
    if (category !== undefined) byId.set(id, category)
  }
  return byId
}

/** What each category is called on the German pages of the report. */
export const CATEGORY_LABEL: Record<EventCategory, string> = {
  goal: 'Tore',
  ownGoal: 'Eigentore',
  goalConceded: 'Gegentore',
  assist: 'Vorlagen',
  deadlyPass: 'Tödliche Pässe',
  bigChanceCreated: 'Große Chancen aufgelegt',
  bigChanceMissed: 'Große Chancen vergeben',
  longRange: 'Distanzschüsse',
  save: 'Paraden',
  clearedOnLine: 'Auf der Linie geklärt',
  mistakeBeforeGoal: 'Patzer vor dem Gegentor',
  possessionLost: 'Ballverluste',
  offside: 'Abseits',
  post: 'Aluminium',
  handBall: 'Handspiele',
  yellow: 'Gelbe Karten',
  secondYellow: 'Gelb-Rot',
  red: 'Rote Karten',
  foul: 'Fouls',
  tackleWon: 'Zweikämpfe gewonnen',
  cornerWon: 'Ecken herausgeholt',
  penaltyScored: 'Elfmeter verwandelt',
  penaltyMissed: 'Elfmeter verschossen',
  penaltySaved: 'Elfmeter gehalten',
  penaltyConceded: 'Elfmeter verschuldet',
  penaltyWon: 'Elfmeter herausgeholt',
}

/** Singular, for the one-offender line a tally page ends on. */
export const CATEGORY_SINGULAR: Record<EventCategory, string> = {
  goal: 'Tor',
  ownGoal: 'Eigentor',
  goalConceded: 'Gegentor',
  assist: 'Vorlage',
  deadlyPass: 'tödlicher Pass',
  bigChanceCreated: 'große Chance aufgelegt',
  bigChanceMissed: 'große Chance vergeben',
  longRange: 'Distanzschuss',
  save: 'Parade',
  clearedOnLine: 'auf der Linie geklärt',
  mistakeBeforeGoal: 'Patzer',
  possessionLost: 'Ballverlust',
  offside: 'Abseits',
  post: 'Aluminium',
  handBall: 'Handspiel',
  yellow: 'Gelbe Karte',
  secondYellow: 'Gelb-Rot',
  red: 'Rote Karte',
  foul: 'Foul',
  tackleWon: 'gewonnener Zweikampf',
  cornerWon: 'Ecke',
  penaltyScored: 'verwandelter Elfmeter',
  penaltyMissed: 'verschossener Elfmeter',
  penaltySaved: 'gehaltener Elfmeter',
  penaltyConceded: 'verschuldeter Elfmeter',
  penaltyWon: 'herausgeholter Elfmeter',
}
