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
 * ones were **guesses until 2026-12-15**, and the guesses were wrong in the
 * loudest possible way: the catalogue calls a conceded goal *Tor kassiert*,
 * which the goal rule read as a goal — so every page that counted goals
 * counted the goals *against* as well, once per player on the pitch, and a
 * single matchday looked like half a season. They are now checked title by
 * title against the live catalogue; [`events.test.ts`](./events.test.ts)
 * holds the real spellings.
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
  | 'ownGoalForced'
  | 'teamGoal'
  | 'goalConceded'
  | 'assist'
  /** The pass before the assist — *Tor eingeleitet*. */
  | 'secondAssist'
  | 'shotAssist'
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
  | 'fouled'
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
  // **Checked against the live `de-DE` catalogue on 2026-12-15** — all 190
  // distinct titles, paired by id with the English ones captured in
  // `test-data/eventtypes/`. Every German needle below is a spelling the
  // catalogue really uses; the older guesses stay beside them and cost nothing.
  //
  // Everything that contains "goal" / "tor" but is not one comes first.
  //
  // "Own Goal forced" is the opposite of an own goal: the player forced an
  // opponent into one, which is a credit. It has to come first or the next
  // rule claims it.
  {
    category: 'ownGoalForced',
    needles: ['own goal forced', 'eigentor erzwungen'],
  },
  { category: 'ownGoal', needles: ['own goal', 'eigentor'] },
  // "Team Goal" / "Teamtor" is *the club* scoring, credited to everyone on
  // the pitch. It is not this player's goal and must never be counted as one.
  { category: 'teamGoal', needles: ['team goal', 'teamtor', 'mannschaftstor'] },
  // Before `goalConceded`: the German mistake is named *for* the goal it led
  // to — "Fehler vor Gegentor". Its sibling "Fehler vor Torschuss" (*Mistake
  // before Shot*) is deliberately not matched: nothing was conceded.
  {
    category: 'mistakeBeforeGoal',
    needles: [
      'mistake before goal',
      'fehler vor gegentor',
      'fehler vor dem gegentor',
    ],
  },
  // **"Tor kassiert" is the one that broke the report.** It is what the German
  // catalogue calls *Goal conceded*, every player on the pitch gets one per
  // goal against, and it begins with the word *Tor* — so the goal rule below
  // counted every conceded goal as a goal scored, eleven times over.
  {
    category: 'goalConceded',
    needles: ['goal conceded', 'tor kassiert', 'gegentor'],
  },
  // The penalty family, before the plain spellings below could swallow it.
  // The noun is the same throughout and the verb carries the meaning, so each
  // rule names the verb. The catalogue also spells it "Penalty …" in German
  // for the other game modes.
  {
    category: 'penaltyScored',
    needles: [
      'penalty scored',
      'elfmeter verwandelt',
      'penalty verwandelt',
      'elfmetertor',
    ],
  },
  {
    category: 'penaltyMissed',
    needles: [
      'penalty missed',
      'elfmeter verschossen',
      'penalty verschossen',
      'elfmeter vergeben',
    ],
  },
  {
    category: 'penaltySaved',
    needles: [
      'penalty saved',
      'elfmeter gehalten',
      'penalty gehalten',
      'elfmeter pariert',
    ],
  },
  {
    category: 'penaltyConceded',
    needles: [
      'penalty conceded',
      'elfmeter verschuldet',
      'penalty verschuldet',
      'elfmeter verursacht',
    ],
  },
  {
    category: 'penaltyWon',
    needles: [
      'penalty won',
      'elfmeter rausgeholt',
      'penalty rausgeholt',
      'elfmeter herausgeholt',
    ],
  },
  // **Before the goal rules**, and in this order:
  //
  //  - "Shot Assist" / "Torschussvorlage" is a pass that led to a *shot*, not
  //    to a goal. It is by far the commonest creative entry.
  //  - "Goal Set up" / "Secondary Assist" / "Tor eingeleitet" is the pass
  //    *before* the assist. It contains the word *goal* and begins with *Tor*,
  //    and it is neither a goal nor the assist.
  {
    category: 'shotAssist',
    needles: ['shot assist', 'torschussvorlage', 'schussvorlage'],
  },
  {
    category: 'secondAssist',
    needles: ['goal set up', 'secondary assist', 'tor eingeleitet'],
  },
  // `word`: only a title that *begins* with it is an assist. The catalogue
  // has five more that merely contain the word and are something else —
  // "Deflected Assist", "Rebound Assist", "Woodwork Assist" (passes to shots
  // that went elsewhere) and "Intentional Assist" / "Absichtliche Vorlage
  // (Bonus)", a bonus paid **on top of** the assist it belongs to. Counting
  // that one doubled every deliberate assist.
  { category: 'assist', needles: ['assist', 'torvorlage'], how: 'word' },
  // Before the goal: "Fernschusstor (Bonus)" is the long-range bonus, paid on
  // top of the goal itself.
  {
    category: 'longRange',
    needles: ['long range', 'fernschusstor', 'distanzschuss'],
  },
  // `word` in both languages: "Tor (MF)" and "Goal (Striker)" begin with it;
  // "Torschuss (aufs Tor)" and "Shot on goal" only contain it. The English
  // rule used to be a plain `includes`, which made every shot on goal a goal.
  { category: 'goal', needles: ['goal', 'tor'], how: 'word' },
  {
    category: 'deadlyPass',
    needles: ['deadly pass', 'pass des todes', 'tödlicher pass'],
  },
  {
    category: 'bigChanceCreated',
    needles: [
      'big chance created',
      'großchance kreiert',
      'große chance herausgespielt',
      'grosse chance herausgespielt',
      'große chance kreiert',
    ],
  },
  {
    category: 'bigChanceMissed',
    needles: [
      'big chance missed',
      'großchance vergeben',
      'große chance vergeben',
      'grosse chance vergeben',
      'große chance ausgelassen',
    ],
  },
  // Three kinds of save, each its own entry for its own shot: "Schuss
  // gehalten", "Parade" (*Dive Save*) and "Fernschuss gehalten". "Großchance
  // vereitelt" is a bonus on one of them and is left out.
  {
    category: 'save',
    needles: ['shot saved', 'dive save', 'schuss gehalten', 'parade'],
  },
  {
    category: 'clearedOnLine',
    // The catalogue has both "on the Line" and "off the Line".
    needles: ['cleared on the line', 'cleared off the line', 'auf der linie'],
  },
  {
    category: 'possessionLost',
    needles: ['possession lost', 'ballverlust'],
  },
  { category: 'offside', needles: ['offside', 'abseits'] },
  // `includes`, not `word`: the catalogue spells the woodwork "Left Post" and
  // "Right Post" as well as "Post" — "Pfostentreffer (links)" and
  // "Lattenkracher" in German — and nothing else in it contains *post*.
  { category: 'post', needles: ['post', 'pfosten', 'latte'] },
  { category: 'handBall', needles: ['hand ball', 'handball', 'handspiel'] },
  // Before the plain yellow: a second booking contains the word in both
  // languages ("2nd Yellow", "Gelb-Rote-Karte").
  {
    category: 'secondYellow',
    needles: ['2nd yellow', 'second yellow', 'gelb-rot', 'gelbrot'],
  },
  { category: 'yellow', needles: ['yellow', 'gelbe karte'] },
  { category: 'red', needles: ['red card', 'rote karte'] },
  // **Before `foul`**: "Fouled in the opponent's half" and "Fouled last third"
  // are the player *being* fouled, which is a credit, and the plain `foul`
  // needle swallows both. Counting them in the Sünderkartei would book a
  // striker for being kicked.
  {
    category: 'fouled',
    needles: ['fouled', 'gefoult', 'foul gezogen'],
  },
  { category: 'foul', needles: ['foul'] },
  // "Gewonnener Zweikampf" is *Tackle won*. "Luftzweikampf gewonnen" is
  // *Aerial won*, a different entry, and stays out in both languages.
  {
    category: 'tackleWon',
    needles: ['tackle won', 'gewonnener zweikampf'],
  },
  {
    category: 'cornerWon',
    needles: ['corner won', 'ecke rausgeholt', 'ecke herausgeholt'],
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
  ownGoalForced: 'Eigentore erzwungen',
  teamGoal: 'Tore der Mannschaft',
  goalConceded: 'Gegentore',
  assist: 'Vorlagen',
  secondAssist: 'Tore eingeleitet',
  shotAssist: 'Schussvorlagen',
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
  fouled: 'Gefoult worden',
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
  ownGoalForced: 'erzwungenes Eigentor',
  teamGoal: 'Tor der Mannschaft',
  goalConceded: 'Gegentor',
  assist: 'Vorlage',
  secondAssist: 'eingeleitetes Tor',
  shotAssist: 'Schussvorlage',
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
  fouled: 'Foul gezogen',
  tackleWon: 'gewonnener Zweikampf',
  cornerWon: 'Ecke',
  penaltyScored: 'verwandelter Elfmeter',
  penaltyMissed: 'verschossener Elfmeter',
  penaltySaved: 'gehaltener Elfmeter',
  penaltyConceded: 'verschuldeter Elfmeter',
  penaltyWon: 'herausgeholter Elfmeter',
}

/* -------------------------------------------------------------------------- */
/* The structural entries                                                     */
/* -------------------------------------------------------------------------- */

/**
 * **What the zero-point entries say about a player's afternoon.**
 *
 * [`toPlayerMatchBreakdown`](../../api/hooks/usePlayerMatchEvents.ts) throws
 * every `p: 0` entry away, and it is right to: they are worth nothing to a
 * score breakdown. But they are the *only* record of whether a player started,
 * came on, went off or sat there — which is three pages of this report. So the
 * fan-out reads them off the raw payload before that filter runs.
 *
 * The titles below are real, out of the catalogue captured in
 * [`test-data/eventtypes/`](../../../test-data/eventtypes/README.md). Note
 * that several of them are **German in an otherwise English catalogue**
 * (*Auf Bank*, *Ausgewechselt*, *Eingewechselt*, *Von Anfang an gespielt*),
 * which is the clearest evidence yet that nothing may assume one language —
 * so both spellings are listed throughout.
 */
export type StructuralEvent =
  /** Named in his club's starting eleven. */
  | 'started'
  /** Named on his club's bench. On its own: he never came on. */
  | 'onBench'
  /** Came on during the match. */
  | 'cameOn'
  /** Went off during the match. */
  | 'cameOff'
  /** The first half ended — its `mt` is **half-time, added time included**. */
  | 'firstHalfEnd'
  /** The second half ended. */
  | 'secondHalfEnd'

const STRUCTURAL: ReadonlyArray<readonly [StructuralEvent, readonly string[]]> =
  [
    ['cameOn', ['subbed on', 'eingewechselt', 'substitute on']],
    ['cameOff', ['subbed off', 'ausgewechselt', 'substitute off']],
    ['onBench', ['auf bank', 'auf der bank', 'on the bench', 'benched']],
    ['started', ['starting 11', 'starting 6', 'von anfang an', 'startelf']],
    [
      'firstHalfEnd',
      ['erste halbzeit des spiels beendet', 'first half', 'half time'],
    ],
    [
      'secondHalfEnd',
      ['zweite halbzeit des spiels beendet', 'second half', 'full time'],
    ],
  ]

/** One catalogue title → the structural fact it records, if any. */
export function structuralOf(title: string): StructuralEvent | undefined {
  const haystack = title.toLowerCase()
  for (const [kind, needles] of STRUCTURAL) {
    if (needles.some((needle) => haystack.includes(needle))) return kind
  }
  return undefined
}

/* -------------------------------------------------------------------------- */
/* Where a point came from                                                    */
/* -------------------------------------------------------------------------- */

/**
 * **The six buckets [Punkte-Anatomie](./insightPages.ts) splits a score into.**
 *
 * Five say where points were *earned*; `minus` is everything that cost points.
 * The split is therefore **by sign first**: an event worth less than nothing
 * goes to `minus` whatever it was about, and only a positive one is sorted by
 * what kind of football it was.
 *
 * That is the reading of "attack, defence, passing, goalkeeping, bonuses and
 * minus points" that actually adds up for a reader: *this is what I earned,
 * and this is what it cost me*. Sorting a goal conceded into `defence`
 * instead would hide a −30 inside a bucket labelled as a strength, and the
 * negative numbers are the half of a Kickbase score nobody keeps track of.
 *
 * Every event lands in exactly one bucket and the six sum to the score with no
 * remainder — the page asserts it and drops out rather than show a total that
 * does not reconcile.
 */
export type PointBucket =
  'attack' | 'defence' | 'passing' | 'keeper' | 'bonus' | 'minus'

export const BUCKET_LABEL: Record<PointBucket, string> = {
  attack: 'Angriff',
  defence: 'Abwehr',
  passing: 'Spielaufbau',
  keeper: 'Tor',
  bonus: 'Boni',
  minus: 'Minuspunkte',
}

/**
 * The positive half of the catalogue, by bucket. Checked title by title
 * against the captured catalogue; order matters only where one needle is a
 * substring of another, and `keeper` comes first because `(GK)` is the one
 * marker that overrides everything else about an action.
 */
const BUCKETS: ReadonlyArray<readonly [PointBucket, readonly string[]]> = [
  [
    'keeper',
    [
      '(gk)',
      '(tw)',
      '(torwart)',
      'keeper',
      'torwart',
      'punched ball',
      'dive catch',
      'dive save',
      'standing saved',
      'parade',
    ],
  ],
  // **Creating a goal is passing, not attacking**, and it has to be asked
  // before the attack list or "Goal Set up (Striker)", "Shot Assist" and
  // "Woodwork Assist" all land under *Angriff* on the word they happen to
  // contain. Every one of those is a pass.
  [
    'passing',
    [
      'assist',
      'vorlage',
      'goal set up',
      'torvorbereitung',
      'deadly pass',
      'tödlicher pass',
      'big chance created',
      'chance herausgespielt',
      'chance kreiert',
      'tor eingeleitet',
      'pass des todes',
    ],
  ],
  // "Team Goal" is the club scoring, credited to the whole eleven — a bonus
  // that arrives for something the player may not have touched.
  [
    'bonus',
    ['team goal', 'teamtor', 'mannschaftstor', 'bonus:', 'played minutes'],
  ],
  [
    'attack',
    [
      'goal',
      'tor',
      'shot',
      'schuss',
      'penalty',
      'elfmeter',
      'post',
      'pfosten',
      'latte',
      'one-on-one',
      'eins-gegen-eins',
      'big chance missed',
      'chance vergeben',
      'offside',
      'abseits',
      'corner',
      'ecke',
      'fouled',
      'gefoult',
      'long range',
      'distanz',
    ],
  ],
  [
    'defence',
    [
      'tackle',
      'zweikampf',
      'intercept',
      'abgefangen',
      'ballgewinn',
      'gestört',
      'ausgedribbelt',
      'cleared',
      'geklärt',
      'clean sheet',
      'zu null',
      'blocked',
      'geblockt',
      'aerial',
      'kopfball',
      'contest',
      'challenge',
      'last man',
      'covered',
    ],
  ],
  [
    'passing',
    [
      'pass',
      'assist',
      'vorlage',
      'cross',
      'flanke',
      'throw',
      'einwurf',
      'play-in',
      'big chance created',
      'chance herausgespielt',
      'possession lost',
      'ballverlust',
      'overrun',
      'long ball',
    ],
  ],
]

/**
 * One event → its bucket.
 *
 * `points` decides first: anything negative is a cost, and the label on the
 * page says so. A positive event with a title the lists above do not know
 * falls to `bonus`, which is why that bucket is drawn as *Boni* rather than as
 * a claim about what kind of football it was — the catalogue is 169 titles
 * long and Kickbase adds to it.
 */
export function bucketOf(title: string, points: number): PointBucket {
  if (points < 0) return 'minus'
  const haystack = title.toLowerCase()
  for (const [bucket, needles] of BUCKETS) {
    if (needles.some((needle) => haystack.includes(needle))) return bucket
  }
  return 'bonus'
}
