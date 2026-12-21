/**
 * **The shape of a story page**, shared by the two stories the app tells.
 *
 * [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md) retells a closed
 * matchday; [Vorglühen](../../../docs/pages/vorgluehen.md) forecasts the one
 * about to be played. They are different features with different inputs and
 * different builders, and they are the **same five page shapes** drawn by the
 * same player — so the shapes live here rather than inside either of them.
 *
 * Nothing in this file knows what a matchday is. It is the vocabulary a
 * builder writes its page in: a field colour, a big figure, a face, a row, a
 * tally.
 *
 * ## Why `TGroup` is a parameter
 *
 * The one thing the two stories genuinely disagree about is their
 * **groups** — the category a page competes in, which caps how many of its
 * kind reach the story. A report about a played weekend groups by *anatomy*
 * and *timing*; a forecast has neither and groups by *forecast* and *lineup*
 * instead. Making the group a type parameter lets each story name its own
 * groups and still hand its pages to one player and one selection function.
 */

/**
 * **The four colour recipes a page can wear**, picked by what the page is
 * about rather than by where it lands in the story — so two pages about money
 * look like each other wherever they fall.
 *
 *  - `grass` — the reader's own matchday, under floodlights.
 *  - `night` — a ranking of the whole league.
 *  - `lager` — anything measured in euros, and the closing honours.
 *  - `rust`  — what went wrong: cards, fouls, misses, benched points.
 */
export type PageTone = 'grass' | 'night' | 'lager' | 'rust'

/** How a figure is spelled out. */
export type FigureFormat =
  | 'points'
  | 'money'
  | 'moneyDelta'
  | 'plain'
  | 'placement'
  | 'signed'
  /** A ratio, to two places: `1,07`. */
  | 'decimal'

/** The one big number a page is built around. */
export interface Figure {
  value: number
  format: FigureFormat
  /** Under the number, naming it. */
  caption?: string
  /** Counting up to it is the page's one piece of motion. */
  animate?: boolean
}

/** A face on a page: a manager (round) or a club crest (square). */
export interface Face {
  name: string
  image?: string
  /** A club crest rather than an avatar. */
  square?: boolean
  /** One short line under the name. */
  sub?: string
  isViewer?: boolean
}

/** A labelled value under the figure. */
export interface StatLine {
  label: string
  value: string
  tone?: 'positive' | 'negative'
}

export interface StoryPageBase<TGroup extends string> {
  /** Stable across rebuilds — the React key, and what the tests assert on. */
  id: string
  title: string
  /**
   * **One emoji, over the title.**
   *
   * Asked for by Andreas, and it earns its place beyond decoration: ten
   * full-screen pages in a row are hard to tell apart at a glance, and a glyph
   * is the fastest thing on a page to recognise — it says *which* page this is
   * before a word has been read, and it is what a reader scrubbing back
   * through the segments navigates by.
   *
   * Exactly one, and never inside the title text, so a page without one looks
   * deliberate rather than broken.
   */
  emoji?: string
  /** One short line above the title. */
  kicker?: string
  /** One short line at the foot of the page, for a caveat or a punchline. */
  note?: string
  tone: PageTone
  scope: 'me' | 'league'
  group: TGroup
  /**
   * **The reader is at one end of this page's ranking** — top or bottom, hero
   * or culprit.
   *
   * Selection puts every spotlit page ahead of every other one, whatever the
   * priorities say. A story is the reader's, and a ranking they lead or prop
   * up is the page they will actually read; a league-wide table they sit in
   * the middle of is the page they will tap past.
   */
  spotlight?: boolean
  /**
   * How badly this page wants to be in the story.
   *
   * The catalogue is deliberately longer than the story, so all but the two
   * fixed pages compete. A builder raises its own priority when the numbers
   * are striking or when the **reader** is at one end of its ranking — see
   * [`selectStory`](./order.ts).
   */
  priority: number
  /**
   * **The id of the page this one belongs straight after.** A follower does
   * not compete for a slot of its own: it is played right behind its lead
   * whenever the lead is, outside the length and the group cap, and listed
   * right behind it in *Alle Karten* when the lead is dropped. A lead that
   * was never built takes its follower with it into *Alle Karten*.
   */
  follows?: string
  /**
   * **Always in the story when it builds.** A pinned page does not compete:
   * it is played at its place in the catalogue, outside the length and the
   * group cap, so it costs no other page its slot. For the card Andreas wants
   * to see every week whatever the priorities say.
   */
  pinned?: boolean
}

/** One big figure, a face beside it, and up to a handful of lines. */
export interface StatPage<TGroup extends string> extends StoryPageBase<TGroup> {
  shape: 'stat'
  face?: Face
  figure: Figure
  lines: StatLine[]
  /**
   * **The runners-up**, as a short list under the lines.
   *
   * A stat page is one figure about one face, and that is its strength — but
   * the first question after "who was worst" is "and who was next". A handful
   * of small rows answers it without turning the page into a table.
   */
  runnersUp?: { label: string; rows: RankRow[] }
}

/** One side of a head-to-head. */
export interface DuoSide {
  face: Face
  figure: Figure
  label?: string
  verdict?: 'win' | 'loss' | 'draw'
}

/** Two faces against each other — a duel, or a hero against a culprit. */
export interface DuoPage<TGroup extends string> extends StoryPageBase<TGroup> {
  shape: 'duo'
  left: DuoSide
  right: DuoSide
  /** Between the two, e.g. the margin. */
  middle?: string
  lines: StatLine[]
}

export interface RankRow {
  id: string
  face: Face
  value: string
  secondary?: string
  /** `0…1`, how far this row's bar runs. */
  bar?: number
  isViewer?: boolean
  tone?: 'positive' | 'negative'
  /**
   * **A page this row opens when it is tapped.**
   *
   * A ranking says *how much*; the page behind a row says *how* — the eleven
   * a manager could have fielded, say. The player mounts it as the page after
   * this one, so one tap back is the way home, and the row becomes a real
   * button that does not also turn the page. Rows without one are drawn as
   * before; the shared image never shows the affordance.
   */
  detail?: StoryPage<string>
}

/** An ordered list — of managers, or of players. */
export interface RankPage<TGroup extends string> extends StoryPageBase<TGroup> {
  shape: 'rank'
  rows: RankRow[]
  /** Optional headline figure above the list. */
  figure?: Figure
  /**
   * Whether the first row is drawn large, as the page's winner. Left out, the
   * page decides by its bars — see `rankHero` in
   * [`StoryPage.tsx`](../../components/dritte/StoryPage.tsx); set, a builder
   * overrules that for a list it knows is, or is not, a ranking.
   */
  hero?: boolean
}

export interface TallyGroup {
  label: string
  count: number
}

/** Counts, drawn as the strokes of a beer-mat tally. */
export interface TallyPage<
  TGroup extends string,
> extends StoryPageBase<TGroup> {
  shape: 'tally'
  groups: TallyGroup[]
  /** The one name the page ends on. */
  worst?: { face: Face; value: string }
}

export interface FinaleTitle {
  managerId: string
  face: Face
  /** The honour, e.g. *Spieltagssieger*. */
  title: string
  detail: string
}

/** The closing page: one title per manager. */
export interface FinalePage<
  TGroup extends string,
> extends StoryPageBase<TGroup> {
  shape: 'finale'
  titles: FinaleTitle[]
}

/** One card on the overview — enough to recognise it, and its id to open it. */
export interface IndexEntry {
  id: string
  title: string
  emoji?: string
  kicker?: string
}

/**
 * **Alle Karten** — the pages a builder filled and the selection left out.
 *
 * The one page shape that is *navigation* rather than a figure. Forty-odd
 * builders compete for sixteen slots, and until this existed the rest were a
 * number in the docs: `droppedCount`. Now they are a list at the end of the
 * story, each row tappable, so a reader who wants the ranking their story
 * dropped can simply go and look at it.
 *
 * It is built by the player out of what `selectStory` dropped, not by a
 * builder — nothing can tell which pages were left out until the selection has
 * run. See [`alleKarten`](./order.ts).
 */
export interface IndexPage<
  TGroup extends string,
> extends StoryPageBase<TGroup> {
  shape: 'index'
  entries: IndexEntry[]
}

/** One player on a {@link LineupPage}'s pitch. */
export interface LineupSlot {
  id: string
  face: Face
  /** His points, spelled out. */
  value: string
  /**
   * A short mark beside him — *Bank* for a man who sat out the day he was
   * needed. A slot with a tag is drawn picked out, because it is the story.
   */
  tag?: string
}

/** One line of the eleven, from the pitch's top: attack, midfield, defence, keeper. */
export interface LineupRow {
  label: string
  slots: LineupSlot[]
}

/**
 * **An eleven, drawn in its formation.**
 *
 * The page behind a row — a manager's best possible eleven — rather than a
 * page of the story itself. Four rows on a pitch, a figure, a few lines, and
 * the men who would have had to make way under it.
 */
export interface LineupPage<
  TGroup extends string,
> extends StoryPageBase<TGroup> {
  shape: 'lineup'
  figure: Figure
  /** `3-4-3`, drawn on the pitch. */
  formation: string
  /** Attack first, keeper last — the pitch read from the top. */
  rows: LineupRow[]
  lines: StatLine[]
  /** Who would have had to make way, as small rows under the pitch. */
  out?: { label: string; rows: RankRow[] }
}

/** One place of a {@link LeaderboardPage}. */
export interface LeaderboardRow {
  id: string
  /** The place, ties sharing one: 1, 1, 3. */
  rank: number
  face: Face
  /** The figure, spelled out: `14 Einsätze`. */
  value: string
  /** A short line under the figure. */
  secondary?: string
  /**
   * **Bookings, drawn as the cards they were** in place of `secondary` — a
   * yellow rectangle is read faster than the word *Gelb*, and it is the mark
   * the rest of the app already uses for a card.
   */
  cards?: CardSplit
  isViewer?: boolean
  tone?: 'positive' | 'negative'
}

/** How many of each card. A colour with none is not drawn. */
export interface CardSplit {
  yellow: number
  secondYellow: number
  red: number
}

/**
 * **A season-long ranking: the winner big, the next nine small.**
 *
 * The [Saison-Wrapped](../../../docs/pages/saison-wrapped.md)'s one shape.
 * Neither `rank` nor `stat` with `runnersUp` carries it: a `rank` row is a
 * 36 px face and two lines, so ten of them under a title scroll on a small
 * phone, and a `stat` page's runners-up are the same rows again. Here the
 * leader gets a face, a figure and a line, and places two to ten are one dense
 * line each — the whole top ten on one screen without scrolling.
 */
export interface LeaderboardPage<
  TGroup extends string,
> extends StoryPageBase<TGroup> {
  shape: 'leaderboard'
  /** Place one, drawn as the hero. */
  leader: LeaderboardRow & { figure: Figure }
  /** Places two to ten, at most nine of them. */
  rows: LeaderboardRow[]
}

export type StoryPage<TGroup extends string> =
  | LeaderboardPage<TGroup>
  | StatPage<TGroup>
  | DuoPage<TGroup>
  | RankPage<TGroup>
  | TallyPage<TGroup>
  | FinalePage<TGroup>
  | IndexPage<TGroup>
  | LineupPage<TGroup>

/**
 * **One page of the story, or nothing.**
 *
 * The whole contract of both features: a builder either fills its page or
 * declines it. A builder that returns an empty page instead of `null` does not
 * fail loudly — it shows the reader a ranking with nobody in it.
 */
export type StoryBuilder<TInput, TGroup extends string> = (
  input: TInput,
) => StoryPage<TGroup> | null

/**
 * A page of **any** story, which is what the player and the exporter take.
 *
 * They draw the shape and never ask what group it is in, so the parameter is
 * widened rather than threaded through every component.
 */
export type AnyStoryPage = StoryPage<string>
