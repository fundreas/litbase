import { POSITION_LABEL } from '@/api/models'
import { delta, placement, time } from '@/lib/format'
import { PENALTY_PER_EMPTY_SLOT } from '@/lib/lineup'
import type { RankRow, StatLine } from '@/lib/story/types'
import { duelPairs } from '@/lib/vorgluehen/fixedPages'
import {
  AVAILABILITY_LABEL,
  DUEL_POINTS_PER_WIN,
  allFielded,
  allPlayers,
  availabilityOf,
  average,
  barOf,
  benchOf,
  bestEleven,
  chanceLabel,
  count,
  elevenOf,
  emptySlotsOf,
  expectedOf,
  expectedOrZero,
  expectedTotal,
  forecastNote,
  forecastTable,
  hasForecast,
  isDoubtful,
  isOut,
  leagueTable,
  managerFace,
  marketValueOf,
  moneyLabel,
  perMillionLabel,
  playerFace,
  playersForecast,
  pointsLabel,
  pointsPerMillion,
  slotLabel,
  slotKey,
  squadOf,
  tableValueLabel,
  tableValueOf,
  teamFace,
  viewerOf,
} from '@/lib/vorgluehen/helpers'
import type {
  PreviewBuilder,
  PreviewInput,
  PreviewPlayer,
} from '@/lib/vorgluehen/types'

/**
 * **One builder per page of the [Vorglühen](../../../docs/pages/vorgluehen.md).**
 *
 * Every one of them is `(input) => PreviewPage | null`, pure, and returns
 * `null` the moment its data is too thin — which is the whole drop rule of the
 * feature: a page is never shown empty, it is simply not shown. What survives
 * then competes on `priority`; see [`buildPreview`](./preview.ts).
 *
 * The German copy lives here rather than in the components, because the words
 * and the threshold that earns them are the same decision: *Wackelkandidaten*
 * is only worth a page when somebody is actually wobbling.
 *
 * ## Three rules that run through all of them
 *
 *  - **The eleven is the one that is saved, not a guess.** `/ranking` serves
 *    every manager's lineup before kick-off
 *    ([probed](../../../docs/api/leagues.md#and-for-an-unplayed-matchday-lp-is-the-lineup-as-it-stands-now)),
 *    so no page here is built on a likely eleven and none of them carries the
 *    *wahrscheinliche Elf* footnote the plan budgeted for.
 *  - **A rival is the model's opinion and nothing else.** The reader's own
 *    guesses reach the reader's own players; see
 *    [`expectedOf`](./helpers.ts).
 *  - **Nothing is live.** The story stays open while the matchday runs and
 *    stops forecasting it: two pages drop out and the rest say *Stand vor dem
 *    Anpfiff*.
 */

/* -------------------------------------------------------------------------- */
/* Me — the saved eleven                                                      */
/* -------------------------------------------------------------------------- */

/**
 * **Lücken im Kader** — the slots nobody is standing in, and what they cost.
 *
 * The highest priority in the catalogue, and the only page here with a job
 * rather than a point of view: every empty slot is a flat −100 and the reader
 * can still fix it. It drops the moment the lineup is full, and it drops once
 * the matchday is live, because by then the lineup is locked and the page
 * would be telling somebody off for something they can no longer change.
 */
export const lueckenImKader: PreviewBuilder = (input) => {
  const me = viewerOf(input)
  if (me === undefined || input.isLive) return null

  const missing = emptySlotsOf(me)
  if (missing === 0) return null

  const bench = benchOf(input, me.id)
  const best = [...bench].sort(
    (left, right) => expectedOrZero(right) - expectedOrZero(left),
  )

  const lines: StatLine[] = [
    {
      label: 'Aufgestellt',
      value: `${String(me.fieldedCount)} von 11`,
      tone: 'negative',
    },
  ]
  for (const player of best.slice(0, missing)) {
    lines.push({
      label: `${player.name} · ${POSITION_LABEL[player.position]}`,
      value:
        expectedOf(player) === undefined
          ? 'ohne Prognose'
          : pointsLabel(expectedOrZero(player)),
      tone: 'positive',
    })
  }
  if (best.length === 0) {
    lines.push({ label: 'Auf der Bank', value: 'niemand' })
  }

  return {
    id: 'luecken-im-kader',
    shape: 'stat',
    scope: 'me',
    group: 'lineup',
    emoji: '🕳️',
    tone: 'rust',
    priority: 100,
    spotlight: true,
    kicker: 'Deine Aufstellung',
    title: missing === 1 ? 'Ein Platz ist leer' : 'Da fehlen Leute',
    face: managerFace(me),
    figure: {
      value: -missing * PENALTY_PER_EMPTY_SLOT,
      format: 'points',
      caption: missing === 1 ? 'für einen leeren Platz' : 'für leere Plätze',
      animate: true,
    },
    lines,
    note: 'Jeder leere Platz kostet 100 Punkte — und die Aufstellung ist bis zum Anpfiff offen.',
  }
}

/**
 * **Bank-Dilemma** — the one substitution that would be worth the most.
 *
 * The best **legal** eleven over all ten formations against the one that is
 * saved, and the single swap that opens the gap. Legality is the point: a
 * bench forward who outscores a starting defender is not a swap, because the
 * formation that results has to be one Kickbase allows — which is why this
 * reaches for [`bestEleven`](./helpers.ts) rather than comparing two players.
 *
 * Drops out when the saved eleven already is the best one, which is the
 * common case for a reader who tends their lineup.
 */
export const bankDilemma: PreviewBuilder = (input) => {
  const me = viewerOf(input)
  if (me === undefined || !hasForecast(input)) return null

  const squad = squadOf(input, me.id)
  const current = elevenOf(input, me.id)
  if (current.length === 0) return null

  const best = bestEleven(squad)
  if (best === undefined) return null

  const currentTotal = expectedTotal(current).total
  const gain = best.total - currentTotal
  if (gain < MIN_SWAP_GAIN) return null

  const fieldedIds = new Set(current.map((player) => player.id))
  const bestIds = new Set(best.players.map((player) => player.id))
  const coming = best.players
    .filter((player) => !fieldedIds.has(player.id))
    .sort((left, right) => expectedOrZero(right) - expectedOrZero(left))
  const going = current
    .filter((player) => !bestIds.has(player.id))
    .sort((left, right) => expectedOrZero(left) - expectedOrZero(right))

  const inPlayer = coming[0]
  const outPlayer = going[0]
  if (inPlayer === undefined || outPlayer === undefined) return null

  const lines: StatLine[] = [
    {
      label: `Rein: ${inPlayer.name}`,
      value: pointsLabel(expectedOrZero(inPlayer)),
      tone: 'positive',
    },
    {
      label: `Raus: ${outPlayer.name}`,
      value: pointsLabel(expectedOrZero(outPlayer)),
      tone: 'negative',
    },
    { label: 'Deine Elf', value: pointsLabel(currentTotal) },
    { label: 'Die beste Elf', value: pointsLabel(best.total) },
  ]
  if (coming.length > 1) {
    lines.push({
      label: 'Weitere Wechsel',
      value: String(coming.length - 1),
    })
  }

  return {
    id: 'bank-dilemma',
    shape: 'stat',
    scope: 'me',
    group: 'lineup',
    emoji: '🪑',
    tone: 'rust',
    priority: Math.min(90, 55 + Math.round(gain / 10)),
    spotlight: true,
    kicker: 'Deine Aufstellung',
    title: 'Auf der Bank liegt mehr',
    face: playerFace(inPlayer, input, POSITION_LABEL[inPlayer.position]),
    figure: {
      value: Math.round(gain),
      format: 'points',
      caption: 'liegen noch drin',
      animate: true,
    },
    lines,
    note: forecastNote(input),
  }
}

/** Below this a "better eleven" is rounding, not advice. */
const MIN_SWAP_GAIN = 15

/**
 * **Wackelkandidaten** — the starters the model does not expect on the pitch.
 *
 * Two different worries on one page, which is right because the reader's
 * response to both is the same: an injured or suspended man, and a fit man the
 * model puts below a 40 % chance of starting. The second is the one nothing
 * else in the app tells you about a healthy fourth-choice striker.
 *
 * Each row carries the best replacement on the bench at his position, because
 * a warning a reader cannot act on is just bad news.
 */
export const wackelkandidaten: PreviewBuilder = (input) => {
  const me = viewerOf(input)
  if (me === undefined || !hasForecast(input)) return null

  const eleven = elevenOf(input, me.id)
  const bench = benchOf(input, me.id)
  const shaky = eleven
    .filter(isDoubtful)
    .sort(
      (left, right) =>
        (left.forecast?.startChance ?? 0) - (right.forecast?.startChance ?? 0),
    )
  if (shaky.length === 0) return null

  const rows: RankRow[] = shaky.map((player) => {
    const replacement = bench
      .filter(
        (other) => other.position === player.position && !isDoubtful(other),
      )
      .sort((left, right) => expectedOrZero(right) - expectedOrZero(left))[0]
    return {
      id: player.id,
      face: playerFace(
        player,
        input,
        `${POSITION_LABEL[player.position]} · ${AVAILABILITY_LABEL[availabilityOf(player)]}`,
      ),
      value: chanceLabel(player.forecast?.startChance),
      secondary:
        replacement === undefined
          ? `${pointsLabel(expectedOrZero(player))} erwartet · kein Ersatz auf der Bank`
          : `Ersatz: ${replacement.name} · ${pointsLabel(expectedOrZero(replacement))}`,
      tone: 'negative',
    }
  })

  return {
    id: 'wackelkandidaten',
    shape: 'rank',
    scope: 'me',
    group: 'lineup',
    emoji: '🤕',
    tone: 'rust',
    priority: 60 + shaky.length * 5,
    spotlight: true,
    kicker: 'Deine Elf',
    title: shaky.length === 1 ? 'Einer wackelt' : 'Die Wackelkandidaten',
    rows,
    figure: {
      value: shaky.length,
      format: 'plain',
      caption: 'von elf stehen infrage',
      animate: true,
    },
    note: forecastNote(input, 'Startchance laut Modell'),
  }
}

/* -------------------------------------------------------------------------- */
/* Me — the weekend around the eleven                                         */
/* -------------------------------------------------------------------------- */

/**
 * **Dein Spielplan** — the eleven spread over the weekend's kick-off slots.
 *
 * How many play Friday, how many Saturday afternoon, the late game, Sunday —
 * and which slot carries the most of the forecast. It is the page that tells a
 * reader when to actually watch, and it drops out when the eleven all play at
 * once, because then there is no plan to make.
 */
export const deinSpielplan: PreviewBuilder = (input) => {
  const me = viewerOf(input)
  if (me === undefined) return null

  const eleven = elevenOf(input, me.id)
  const slots = new Map<
    string,
    { label: string; count: number; expected: number }
  >()
  for (const player of eleven) {
    const kickoff = kickoffOf(player, input)
    if (kickoff === undefined) continue
    const key = slotKey(kickoff)
    const entry = slots.get(key) ?? {
      label: slotLabel(kickoff),
      count: 0,
      expected: 0,
    }
    entry.count += 1
    entry.expected += expectedOrZero(player)
    slots.set(key, entry)
  }
  if (slots.size < 2) return null

  const ordered = [...slots.entries()].sort(([left], [right]) =>
    left.localeCompare(right),
  )
  const biggest = [...slots.values()].reduce((best, entry) =>
    entry.expected > best.expected ? entry : best,
  )

  const rows: RankRow[] = ordered.map(([key, entry]) => ({
    id: key,
    face: { name: entry.label, square: true },
    value: `${String(entry.count)} ${entry.count === 1 ? 'Spieler' : 'Spieler'}`,
    secondary: hasForecast(input) ? pointsLabel(entry.expected) : undefined,
    bar: barOf(entry.count, eleven.length),
    tone: entry === biggest ? 'positive' : undefined,
  }))

  return {
    id: 'dein-spielplan',
    shape: 'rank',
    scope: 'me',
    group: 'fixtures',
    emoji: '📺',
    tone: 'grass',
    priority: 35 + slots.size * 3,
    kicker: 'Dein Wochenende',
    title: 'Wann du hinschauen musst',
    rows,
    figure: {
      value: biggest.count,
      format: 'plain',
      caption: `${biggest.label} — dein größter Block`,
      animate: true,
    },
    note: hasForecast(input) ? forecastNote(input) : undefined,
  }
}

/**
 * **Eigenbeschuss-Gefahr** — the reader's own attacker against the reader's
 * own keeper or defender, on the two sides of one fixture.
 *
 * The forecast twin of the report's *Eigenbeschuss*, and the better half of
 * the pair: afterwards it is a shrug, beforehand it is a thing to decide. One
 * goal pays the striker and costs the defence, so the manager who owns both
 * ends is the only one in the league who cannot win that moment.
 *
 * **Only a real clash counts**: a forward, or a midfielder the model expects
 * {@link ATTACKING_MID_FLOOR} points or more from — the ones who actually
 * score — against a keeper or defender of the **opposing** club in the same
 * fixture. The version before took any midfielder against any defender and
 * stopped at the first pair it found; now the clash with the most forecast on
 * it leads, the rest are listed, and the priority grows with the stake.
 *
 * Drops out when it does not occur, which is most weekends in a small league.
 */
export const eigenbeschuss: PreviewBuilder = (input) => {
  const me = viewerOf(input)
  if (me === undefined) return null

  const eleven = elevenOf(input, me.id)
  const byMatch = fixtureIndex(input)

  const isAttacker = (player: PreviewPlayer) =>
    player.position === 'fwd' ||
    (player.position === 'mid' && expectedOrZero(player) >= ATTACKING_MID_FLOOR)
  const isDefence = (player: PreviewPlayer) =>
    player.position === 'gk' || player.position === 'def'

  const clashes: Array<{
    fixture: PreviewInput['fixtures'][number]
    attacker: PreviewPlayer
    defender: PreviewPlayer
    stake: number
  }> = []
  for (const fixture of input.fixtures) {
    const home = eleven.filter((player) => player.teamId === fixture.homeTeamId)
    const away = eleven.filter((player) => player.teamId === fixture.awayTeamId)
    for (const [front, back] of [
      [home, away],
      [away, home],
    ] as const) {
      for (const attacker of front.filter(isAttacker)) {
        for (const defender of back.filter(isDefence)) {
          clashes.push({
            fixture,
            attacker,
            defender,
            stake: expectedOrZero(attacker) + expectedOrZero(defender),
          })
        }
      }
    }
  }
  clashes.sort((left, right) => right.stake - left.stake)
  const best = clashes[0]
  if (best === undefined) return null

  const homeTeam = input.teams.get(best.fixture.homeTeamId)
  const awayTeam = input.teams.get(best.fixture.awayTeamId)
  const lines: StatLine[] = [
    { label: 'Steht auf dem Spiel', value: pointsLabel(best.stake) },
    ...clashes.slice(1, 4).map((clash) => ({
      label: `Auch: ${clash.attacker.name} gegen ${clash.defender.name}`,
      value: pointsLabel(clash.stake),
    })),
  ]

  return {
    id: 'eigenbeschuss',
    shape: 'duo',
    scope: 'me',
    group: 'fixtures',
    emoji: '🤦',
    tone: 'rust',
    priority: 45 + Math.min(35, Math.round(best.stake / 8)),
    kicker:
      homeTeam === undefined || awayTeam === undefined
        ? 'Dein Spiel'
        : `${homeTeam.name} – ${awayTeam.name}`,
    title: 'Du spielst gegen dich selbst',
    left: {
      face: playerFace(
        best.attacker,
        input,
        POSITION_LABEL[best.attacker.position],
      ),
      figure: {
        value: Math.round(expectedOrZero(best.attacker)),
        format: 'points',
      },
      label: 'soll treffen',
    },
    right: {
      face: playerFace(
        best.defender,
        input,
        POSITION_LABEL[best.defender.position],
      ),
      figure: {
        value: Math.round(expectedOrZero(best.defender)),
        format: 'points',
      },
      label: 'soll halten',
    },
    middle: byMatch.get(best.fixture.matchId) ?? time(best.fixture.kickoff),
    lines,
    note:
      clashes.length === 1
        ? 'Ein Tor zahlt vorne und kostet hinten — in diesem Spiel kannst du nur halb gewinnen.'
        : `${String(clashes.length)} solche Duelle in deiner Elf. Irgendwer von deinen Leuten verliert sicher.`,
  }
}

/** A midfielder the model expects this much from is an attacker. */
const ATTACKING_MID_FLOOR = 100

/** Match id → the kick-off as a short label, for a page's middle slot. */
function fixtureIndex(input: PreviewInput): Map<string, string> {
  return new Map(
    input.fixtures.map((fixture) => [fixture.matchId, time(fixture.kickoff)]),
  )
}

/**
 * When a player's club plays.
 *
 * The model's own `kickoff` first — it is on every row of the file and needs
 * no join — and the fixture list behind it, for a player the model has no row
 * for.
 */
function kickoffOf(
  player: PreviewPlayer,
  input: PreviewInput,
): string | undefined {
  if (player.forecast?.kickoff !== undefined) return player.forecast.kickoff
  const fixture = input.fixtures.find(
    (entry) =>
      entry.homeTeamId === player.teamId || entry.awayTeamId === player.teamId,
  )
  return fixture?.kickoff
}

/**
 * **In Reichweite** — the two managers either side of the reader in the table,
 * and whether this weekend can move either gap.
 *
 * The gap in points against the forecast difference between the two elevens,
 * which is the only honest way to say "catchable": a 40-point gap to a manager
 * whose eleven the model likes 60 points more than yours is not catchable this
 * week, and a 200-point gap to one it likes 80 points less is.
 *
 * Drops out before matchday 2 — there is no table to be in — and in a league
 * of fewer than three managers, where "above" and "below" stop meaning much.
 */
export const inReichweite: PreviewBuilder = (input) => {
  const me = viewerOf(input)
  if (me === undefined || input.day < 2 || input.managers.length < 3) {
    return null
  }
  if (!hasForecast(input)) return null

  /* **The league's own table.** In a duel league that is duel points with
     Kickbase points as the tie-break, so the neighbours and both gaps are
     measured in duel points — see [`compareTable`](../story/standings.ts).
     The *swing* stays in Kickbase points either way: it is the model's
     prediction, and the model predicts scoring. In a duel league the two
     therefore say different things on purpose, and the page says so. */
  const table = leagueTable(input)
  const index = table.findIndex((manager) => manager.id === me.id)
  if (index < 0) return null

  const above = table[index - 1]
  const below = table[index + 1]
  if (above === undefined && below === undefined) return null

  const mine = expectedTotal(elevenOf(input, me.id)).total
  const lines: StatLine[] = []

  if (above !== undefined) {
    const gap = tableValueOf(input, above) - tableValueOf(input, me)
    const swing = mine - expectedTotal(elevenOf(input, above.id)).total
    lines.push({
      label: `Auf ${above.name} fehlen`,
      value: tableValueLabel(input, gap),
    })
    lines.push({
      label: input.isDuelMode
        ? 'Im direkten Vergleich gibt dir das Modell'
        : 'Das Modell gibt dir',
      value: `${delta(Math.round(swing))} Pkt`,
      tone: input.isDuelMode
        ? swing >= 0
          ? 'positive'
          : 'negative'
        : swing >= gap
          ? 'positive'
          : 'negative',
    })
  }
  if (below !== undefined) {
    const lead = tableValueOf(input, me) - tableValueOf(input, below)
    const swing = expectedTotal(elevenOf(input, below.id)).total - mine
    lines.push({
      label: `Vorsprung auf ${below.name}`,
      value: tableValueLabel(input, lead),
    })
    lines.push({
      label: input.isDuelMode
        ? 'Das Modell gibt ihm im Vergleich'
        : 'Er holt laut Modell auf',
      value: `${delta(Math.round(swing))} Pkt`,
      tone: input.isDuelMode
        ? swing > 0
          ? 'negative'
          : 'positive'
        : swing >= lead
          ? 'negative'
          : 'positive',
    })
  }

  const best = me.season.reduce((top, entry) => Math.max(top, entry.points), 0)
  if (best > 0 && mine >= best * NEAR_PERSONAL_BEST) {
    lines.push({
      label: 'Deine Bestmarke',
      value: pointsLabel(best),
      tone: 'positive',
    })
  }

  return {
    id: 'in-reichweite',
    shape: 'stat',
    scope: 'me',
    group: 'table',
    emoji: '🔭',
    tone: 'night',
    priority: 55,
    spotlight: true,
    kicker: input.isDuelMode ? 'In der Duell-Tabelle' : 'In der Tabelle',
    title: 'Was dieses Wochenende ändern kann',
    face: managerFace(me, placement(index + 1)),
    figure: {
      value: index + 1,
      format: 'placement',
      caption: `von ${String(table.length)}`,
    },
    lines,
    note: forecastNote(
      input,
      input.isDuelMode
        ? 'die Tabelle zählt Duellpunkte, das Modell Kickbase-Punkte'
        : undefined,
    ),
  }
}

/** Within this much of the personal best, the page says so. */
const NEAR_PERSONAL_BEST = 0.9

/**
 * **Dein Tipp gegen das Modell** — where the reader's own guesses and the
 * prediction disagree most.
 *
 * The biggest optimism and the biggest pessimism, side by side. It is the only
 * page in the story that reads the reader's stored guesses as a *subject*
 * rather than as an input, and it is the reason the guesses are worth typing:
 * a guess nobody ever marks is a number in `localStorage`.
 *
 * Drops out below two guesses for this matchday, because one disagreement is
 * not a tendency.
 */
export const deinTipp: PreviewBuilder = (input) => {
  const me = viewerOf(input)
  if (me === undefined) return null

  const guessed = squadOf(input, me.id)
    .filter(
      (player) =>
        player.ownGuess !== undefined && player.forecast !== undefined,
    )
    .map((player) => ({
      player,
      gap: (player.ownGuess ?? 0) - (player.forecast?.expected ?? 0),
    }))
  if (guessed.length < 2) return null

  const sorted = [...guessed].sort((left, right) => right.gap - left.gap)
  const optimistic = sorted[0]
  const pessimistic = sorted.at(-1)
  if (optimistic === undefined || pessimistic === undefined) return null
  if (optimistic.player.id === pessimistic.player.id) return null

  const mean = average(guessed.map((entry) => entry.gap)) ?? 0

  return {
    id: 'dein-tipp',
    shape: 'duo',
    scope: 'me',
    group: 'forecast',
    emoji: '🎯',
    tone: 'grass',
    priority: 50 + Math.min(20, Math.round(Math.abs(mean) / 5)),
    spotlight: true,
    kicker: 'Deine Tipps',
    title: 'Du gegen das Modell',
    left: {
      face: playerFace(optimistic.player, input, 'du traust ihm mehr zu'),
      figure: {
        value: Math.round(optimistic.gap),
        format: 'signed',
      },
      label: `dein Tipp: ${pointsLabel(optimistic.player.ownGuess ?? 0)}`,
      verdict: 'win',
    },
    right: {
      face: playerFace(pessimistic.player, input, 'du traust ihm weniger zu'),
      figure: {
        value: Math.round(pessimistic.gap),
        format: 'signed',
      },
      label: `dein Tipp: ${pointsLabel(pessimistic.player.ownGuess ?? 0)}`,
      verdict: 'loss',
    },
    middle: `${String(guessed.length)} Tipps`,
    lines: [
      {
        label: 'Im Schnitt tippst du',
        value: `${delta(mean)} Pkt gegen das Modell`,
        tone: mean >= 0 ? 'positive' : 'negative',
      },
    ],
    note: 'Deine Tipps liegen nur auf diesem Gerät — und nur deine eigenen Spieler zählen sie.',
  }
}

/* -------------------------------------------------------------------------- */
/* League                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * **Lazarett** — who is going into the weekend shorthanded.
 *
 * Managers ranked by how many of their **saved eleven** are doubtful —
 * injured, suspended, or under a 40 % start chance — with the whole squad's
 * count as the second line. It used to count the squad and so ranked a
 * manager with three crocks on the bench above one with two in the eleven,
 * which is the wrong way round: a doubtful reserve costs nothing on Saturday.
 *
 * The status is the model's where it has a row and Kickbase's own where it has
 * none — see [`availabilityOf`](./helpers.ts) — so the page also works for a
 * competition the model does not cover.
 *
 * Drops out when nobody has two doubtful starters, because one is a Tuesday.
 */
export const lazarett: PreviewBuilder = (input) => {
  const rows = input.managers
    .map((manager) => {
      const squad = squadOf(input, manager.id)
      const starters = elevenOf(input, manager.id).filter(isDoubtful)
      return {
        manager,
        starters,
        squad: squad.filter(isDoubtful).length,
        fit: squad.filter((player) => !isDoubtful(player)).length,
      }
    })
    .filter((entry) => entry.starters.length > 0 || entry.squad > 0)
    .sort(
      (left, right) =>
        right.starters.length - left.starters.length ||
        right.squad - left.squad,
    )

  const worst = rows[0]
  if (worst === undefined || worst.starters.length < 2) return null

  /* The telling player of a row is the surest absence: out before doubtful,
     then the lowest start chance. */
  const tellingOf = (players: PreviewPlayer[]) =>
    [...players].sort(
      (left, right) =>
        Number(isOut(right)) - Number(isOut(left)) ||
        (left.forecast?.startChance ?? 0) - (right.forecast?.startChance ?? 0),
    )[0]

  const worstPlayer = tellingOf(worst.starters)

  return {
    id: 'lazarett',
    shape: 'rank',
    scope: 'league',
    group: 'squads',
    emoji: '🚑',
    tone: 'rust',
    priority: 40 + worst.starters.length * 4,
    spotlight: worst.manager.isViewer,
    kicker: 'Fraglich in der aufgestellten Elf',
    title: 'Im Lazarett',
    rows: rows.map((entry) => {
      const telling = tellingOf(entry.starters)
      return {
        id: entry.manager.id,
        face: managerFace(
          entry.manager,
          telling === undefined
            ? undefined
            : `${telling.name} · ${AVAILABILITY_LABEL[availabilityOf(telling)]}`,
        ),
        value:
          entry.starters.length === 0
            ? 'Elf fit'
            : `${String(entry.starters.length)} in der Elf`,
        secondary:
          entry.fit < 11
            ? `${String(entry.squad)} im Kader · nur ${String(entry.fit)} sichere Spieler`
            : `${String(entry.squad)} im ganzen Kader`,
        bar: barOf(entry.starters.length, worst.starters.length),
        isViewer: entry.manager.isViewer,
        tone: entry.fit < 11 ? ('negative' as const) : undefined,
      }
    }),
    figure: {
      value: worst.starters.length,
      format: 'plain',
      caption: `fragliche Starter bei ${worst.manager.name}`,
      animate: true,
    },
    note:
      worstPlayer === undefined
        ? undefined
        : `${worst.manager.name} hat ${worstPlayer.name} aufgestellt — ${AVAILABILITY_LABEL[availabilityOf(worstPlayer)]}${
            worstPlayer.forecast === undefined
              ? ''
              : `, ${chanceLabel(worstPlayer.forecast.startChance)} Startchance`
          }.`,
  }
}

/**
 * **Spiel der Liga** — the real fixture the league has the most riding on.
 *
 * Ranked by market value owned in it rather than by headcount: a fixture with
 * nine squad fillers in it is not the one the group chat will be watching, and
 * value is the closest thing to "how much does this league care" that costs
 * nothing to compute.
 *
 * Drops out when no fixture holds players of three different managers.
 */
export const spielDerLiga: PreviewBuilder = (input) => {
  const owned = allPlayers(input)
  if (owned.length === 0) return null

  const ranked = input.fixtures
    .map((fixture) => {
      const inIt = owned.filter(
        (player) =>
          player.teamId === fixture.homeTeamId ||
          player.teamId === fixture.awayTeamId,
      )
      const managers = new Set(inIt.map((player) => player.managerId))
      const value = inIt.reduce((sum, player) => sum + player.marketValue, 0)
      return { fixture, inIt, managers: managers.size, value }
    })
    .filter((entry) => entry.managers >= 3)
    .sort((left, right) => right.value - left.value)

  const best = ranked[0]
  if (best === undefined) return null

  const home = input.teams.get(best.fixture.homeTeamId)
  const away = input.teams.get(best.fixture.awayTeamId)
  if (home === undefined || away === undefined) return null

  const side = (teamId: string) =>
    best.inIt.filter((player) => player.teamId === teamId)
  const homeSide = side(best.fixture.homeTeamId)
  const awaySide = side(best.fixture.awayTeamId)

  const topOf = (players: PreviewPlayer[]) =>
    [...players].sort((left, right) => right.marketValue - left.marketValue)[0]

  return {
    id: 'spiel-der-liga',
    shape: 'duo',
    scope: 'league',
    group: 'fixtures',
    emoji: '🎪',
    tone: 'lager',
    priority: 45 + best.managers * 3,
    spotlight: best.inIt.some((player) => player.managerId === input.viewerId),
    kicker: slotLabel(best.fixture.kickoff),
    title: 'Das Spiel der Liga',
    left: {
      face: teamFace(home, `${String(homeSide.length)} aus der Liga`),
      figure: {
        value: homeSide.reduce((sum, player) => sum + player.marketValue, 0),
        format: 'money',
      },
      label: topOf(homeSide)?.name,
    },
    right: {
      face: teamFace(away, `${String(awaySide.length)} aus der Liga`),
      figure: {
        value: awaySide.reduce((sum, player) => sum + player.marketValue, 0),
        format: 'money',
      },
      label: topOf(awaySide)?.name,
    },
    middle: `${String(best.managers)} Manager`,
    lines: [
      {
        label: 'Marktwert auf dem Platz',
        value: moneyLabel(best.value),
      },
      {
        label: 'Spieler der Liga im Spiel',
        value: String(best.inIt.length),
      },
    ],
  }
}

/**
 * **Vereinsbrille vorab** — the manager most heavily invested in one club, and
 * who that club has to beat.
 *
 * The forecast half of the report's *Vereinsbrille*. Three from one club is
 * the threshold, which is where a manager stops owning players and starts
 * owning a team: at three, one bad afternoon in Sinsheim is his whole weekend.
 */
export const vereinsbrilleVorab: PreviewBuilder = (input) => {
  let best:
    | {
        managerId: string
        teamId: string
        players: PreviewPlayer[]
      }
    | undefined

  for (const [managerId, squad] of input.squads) {
    const byTeam = new Map<string, PreviewPlayer[]>()
    for (const player of squad.filter((entry) => entry.isFielded)) {
      byTeam.set(player.teamId, [...(byTeam.get(player.teamId) ?? []), player])
    }
    for (const [teamId, players] of byTeam) {
      if (players.length < 3) continue
      if (best === undefined || players.length > best.players.length) {
        best = { managerId, teamId, players }
      }
    }
  }
  if (best === undefined) return null

  const manager = input.managers.find((entry) => entry.id === best.managerId)
  const team = input.teams.get(best.teamId)
  if (manager === undefined || team === undefined) return null

  const fixture = input.fixtures.find(
    (entry) =>
      entry.homeTeamId === best.teamId || entry.awayTeamId === best.teamId,
  )
  const opponentId =
    fixture === undefined
      ? undefined
      : fixture.homeTeamId === best.teamId
        ? fixture.awayTeamId
        : fixture.homeTeamId
  const opponent =
    opponentId === undefined ? undefined : input.teams.get(opponentId)

  const lines: StatLine[] = [
    {
      label: 'Aus diesem Verein aufgestellt',
      value: best.players.map((player) => player.name).join(', '),
    },
  ]
  if (opponent !== undefined) {
    lines.push({
      label: 'Der Gegner',
      value:
        opponent.tablePlace === undefined
          ? opponent.name
          : `${opponent.name} · ${placement(opponent.tablePlace)}`,
    })
  }
  if (team.tablePlace !== undefined) {
    lines.push({ label: 'Tabellenplatz', value: placement(team.tablePlace) })
  }
  if (hasForecast(input)) {
    lines.push({
      label: 'Erwartet von diesem Block',
      value: pointsLabel(
        best.players.reduce((sum, player) => sum + expectedOrZero(player), 0),
      ),
    })
  }

  return {
    id: 'vereinsbrille-vorab',
    shape: 'stat',
    scope: 'league',
    group: 'fixtures',
    emoji: '🔭',
    tone: 'night',
    priority: 35 + best.players.length * 5,
    spotlight: manager.isViewer,
    kicker: manager.name,
    title: 'Alles auf einen Verein',
    face: teamFace(team, `${String(best.players.length)} Spieler`),
    figure: {
      value: best.players.length,
      format: 'plain',
      caption: `von ${team.name} in einer Elf`,
      animate: true,
    },
    lines,
    note:
      opponent === undefined
        ? undefined
        : `Ein schlechter Nachmittag gegen ${opponent.name} ist sein ganzes Wochenende.`,
  }
}

/**
 * **Formbarometer** — the hottest and the coldest manager of the last three
 * matchdays.
 *
 * **Managers only.** The plan asked for the hottest and coldest *player* on
 * the same page, and there is no payload that answers it: a squad row carries
 * a season total and an average, never the last three matchdays, and the only
 * per-player history is one request each. Half a page built on the right data
 * beats a whole one built on an average that cannot tell a hot streak from a
 * good September.
 *
 * Drops out before matchday 4, where "the last three" is most of the season.
 */
export const formbarometer: PreviewBuilder = (input) => {
  if (input.day < 4) return null

  /* **Form in a duel league is a record, not an average.** A manager who
     scored 400, 400 and 400 against three managers who scored 450 is not the
     hottest in the league, he is on three defeats — and the duel table, which
     is the competition, says so. So the ranking key is duel points taken over
     the window where the league plays duels, and the mean is kept beside it
     as the colour. See [`compareTable`](../story/standings.ts). */
  const duelForm = input.isDuelMode ? duelFormOf(input) : undefined

  const recent = input.managers
    .map((manager) => {
      const last = manager.season
        .filter((entry) => entry.day < input.day)
        .slice(-FORM_WINDOW)
      return { manager, last, mean: average(last.map((entry) => entry.points)) }
    })
    .filter(
      (
        entry,
      ): entry is {
        manager: (typeof entry)['manager']
        last: (typeof entry)['last']
        mean: number
      } => entry.last.length === FORM_WINDOW && entry.mean !== undefined,
    )
    .sort((left, right) =>
      duelForm === undefined
        ? right.mean - left.mean
        : (duelForm.get(right.manager.id) ?? 0) -
            (duelForm.get(left.manager.id) ?? 0) || right.mean - left.mean,
    )

  if (recent.length < 2) return null
  const hottest = recent[0]
  const coldest = recent.at(-1)
  if (hottest === undefined || coldest === undefined) return null
  if (hottest.manager.id === coldest.manager.id) return null

  return {
    id: 'formbarometer',
    shape: 'duo',
    scope: 'league',
    group: 'form',
    emoji: '🌡️',
    tone: 'night',
    priority: 40,
    spotlight: hottest.manager.isViewer || coldest.manager.isViewer,
    kicker: input.isDuelMode
      ? `Duellpunkte der letzten ${String(FORM_WINDOW)} Spieltage`
      : `Die letzten ${String(FORM_WINDOW)} Spieltage`,
    title: 'Wer brennt, wer friert',
    left: {
      face: managerFace(hottest.manager),
      figure: { value: hottest.mean, format: 'points' },
      label: 'im Schnitt',
      verdict: 'win',
    },
    right: {
      face: managerFace(coldest.manager),
      figure: { value: coldest.mean, format: 'points' },
      label: 'im Schnitt',
      verdict: 'loss',
    },
    middle: `${pointsLabel(hottest.mean - coldest.mean)} Unterschied`,
    lines: [
      {
        label: hottest.manager.name,
        value: formValue(hottest.last, duelForm?.get(hottest.manager.id)),
        tone: 'positive',
      },
      {
        label: coldest.manager.name,
        value: formValue(coldest.last, duelForm?.get(coldest.manager.id)),
        tone: 'negative',
      },
    ],
  }
}

/** The last matchdays' scores, and the duel points they were worth. */
function formValue(
  last: ReadonlyArray<{ day: number; points: number }>,
  duelPoints: number | undefined,
): string {
  const scores = last.map((entry) => entry.points).join(' · ')
  return duelPoints === undefined
    ? scores
    : `${scores} · ${String(duelPoints)} Duellpunkte`
}

/**
 * **Duel points taken over the form window**, per manager.
 *
 * Resolved by comparing the two scores of each pairing rather than by reading
 * `hhmp` — the rule the whole feature follows, because `hhmp` has one value
 * nobody has observed. The pairings of *earlier* matchdays are not on the
 * wire here, only this matchday's `hhoui`, so the window is measured against
 * the pairing that stands today; that is the same approximation
 * [`funPages`](./funPages.ts) makes and it is noted there too.
 */
function duelFormOf(input: PreviewInput): Map<string, number> {
  const pairs = duelPairs(input)
  const taken = new Map<string, number>()
  if (pairs.length === 0) return taken

  const byDay = new Map<number, Map<string, number>>()
  for (const manager of input.managers) {
    for (const entry of manager.season) {
      if (entry.day >= input.day) continue
      const day = byDay.get(entry.day) ?? new Map<string, number>()
      day.set(manager.id, entry.points)
      byDay.set(entry.day, day)
    }
  }

  const window = [...byDay.keys()]
    .sort((left, right) => left - right)
    .slice(-FORM_WINDOW)

  for (const day of window) {
    const points = byDay.get(day)
    if (points === undefined) continue
    for (const pair of pairs) {
      const a = points.get(pair.a.id)
      const b = points.get(pair.b.id)
      if (a === undefined || b === undefined) continue
      const [winner, loser] = a > b ? [pair.a, pair.b] : [pair.b, pair.a]
      if (a === b) {
        taken.set(pair.a.id, (taken.get(pair.a.id) ?? 0) + 1)
        taken.set(pair.b.id, (taken.get(pair.b.id) ?? 0) + 1)
        continue
      }
      taken.set(winner.id, (taken.get(winner.id) ?? 0) + DUEL_POINTS_PER_WIN)
      taken.set(loser.id, taken.get(loser.id) ?? 0)
    }
  }
  return taken
}

/** How many matchdays "form" is. Three: two is noise, five is the season. */
const FORM_WINDOW = 3

/**
 * **Debütanten** — who was signed since the last whistle, and what the model
 * makes of them.
 *
 * Fee, expected points and expected points per million, which is the figure
 * that actually settles an argument about a signing — a 20-million striker the
 * model likes 120 points is a worse buy than a 3-million midfielder it likes
 * 60.
 *
 * **The figure and the rows count the same players**: every signing still
 * held by the manager who bought him. The figure used to add up every
 * arrival — including players sold on again, and players the feed had
 * reached back weeks for — while the rows showed eight of them. When there are
 * more than {@link DEBUT_ROWS} the caption says how many the figure covers.
 *
 * Drops out when nobody signed anybody, which in a quiet league is most weeks.
 */
export const debuetanten: PreviewBuilder = (input) => {
  if (input.transferWindowFrom === undefined) return null
  if (input.arrivals.length === 0) return null

  const byPlayerId = new Map(
    allPlayers(input).map((player) => [player.id, player]),
  )
  const seen = new Set<string>()
  const held = input.arrivals.flatMap((arrival) => {
    const player = byPlayerId.get(arrival.playerId)
    // Still with the manager who bought him — a player flipped on inside the
    // window is a deal, and *Kriegskasse* is where deals are counted.
    if (player === undefined || player.managerId !== arrival.managerId) {
      return []
    }
    if (seen.has(player.id)) return []
    seen.add(player.id)
    return [{ arrival, player }]
  })
  if (held.length === 0) return null

  const managerById = new Map(
    input.managers.map((manager) => [manager.id, manager]),
  )
  const forecast = hasForecast(input)
  const sorted = [...held].sort(
    (left, right) => expectedOrZero(right.player) - expectedOrZero(left.player),
  )
  const spent = held.reduce((sum, entry) => sum + entry.arrival.price, 0)

  const rows: RankRow[] = sorted
    .slice(0, DEBUT_ROWS)
    .map(({ arrival, player }) => ({
      id: player.id,
      face: playerFace(player, input, managerById.get(arrival.managerId)?.name),
      value: forecast
        ? pointsLabel(expectedOrZero(player))
        : moneyLabel(arrival.price),
      secondary: forecast
        ? `${moneyLabel(arrival.price)} · ${perMillionLabel(pointsPerMillion(expectedOrZero(player), arrival.price))}`
        : POSITION_LABEL[player.position],
      isViewer: arrival.managerId === input.viewerId,
    }))

  /* The punchline is the best buy by the model's points per million — the
     argument the page exists to settle. */
  const bargain = forecast
    ? [...held]
        .filter((entry) => entry.arrival.price > 0)
        .sort(
          (left, right) =>
            (pointsPerMillion(
              expectedOrZero(right.player),
              right.arrival.price,
            ) ?? 0) -
            (pointsPerMillion(
              expectedOrZero(left.player),
              left.arrival.price,
            ) ?? 0),
        )[0]
    : undefined

  return {
    id: 'debuetanten',
    shape: 'rank',
    scope: 'league',
    group: 'transfers',
    emoji: '🆕',
    tone: 'lager',
    priority: 35 + Math.min(16, held.length * 2),
    spotlight: rows.some((row) => row.isViewer === true),
    kicker: 'Seit dem letzten Spieltag gekauft',
    title: 'Die Neuen',
    rows,
    figure: {
      value: spent,
      format: 'money',
      caption:
        held.length > DEBUT_ROWS
          ? `für ${String(held.length)} Neue — die ${String(DEBUT_ROWS)} besten hier`
          : `für ${count(held.length, 'Neuen', 'Neue')}`,
      animate: true,
    },
    note: forecast
      ? forecastNote(
          input,
          bargain === undefined
            ? undefined
            : `Schnäppchen: ${bargain.player.name}, ${perMillionLabel(pointsPerMillion(expectedOrZero(bargain.player), bargain.arrival.price))}`,
        )
      : undefined,
  }
}

/** How many signings the page lists. */
const DEBUT_ROWS = 8

/**
 * **Frühstarter** — who has the most players in the first kick-off.
 *
 * A page with a shelf life of one evening, which is the whole joke: it drops
 * out the moment the matchday is live, because by then the Friday game is
 * being played and the countdown it is built on has run out.
 */
export const fruehstarter: PreviewBuilder = (input) => {
  if (input.isLive || input.kickoff === undefined) return null

  const first = [...input.fixtures].sort((left, right) =>
    left.kickoff.localeCompare(right.kickoff),
  )[0]
  if (first === undefined) return null

  const inIt = (managerId: string) =>
    elevenOf(input, managerId).filter(
      (player) =>
        player.teamId === first.homeTeamId ||
        player.teamId === first.awayTeamId,
    )

  const rows = input.managers
    .map((manager) => ({ manager, players: inIt(manager.id) }))
    .filter((entry) => entry.players.length > 0)
    .sort((left, right) => right.players.length - left.players.length)

  const best = rows[0]
  if (best === undefined) return null

  const home = input.teams.get(first.homeTeamId)
  const away = input.teams.get(first.awayTeamId)

  return {
    id: 'fruehstarter',
    shape: 'rank',
    scope: 'league',
    group: 'fixtures',
    emoji: '🐓',
    tone: 'grass',
    priority: 30 + best.players.length * 4,
    spotlight: best.manager.isViewer,
    kicker:
      home === undefined || away === undefined
        ? 'Das erste Spiel'
        : `${home.name} – ${away.name}`,
    title: 'Wer früh dabei ist',
    rows: rows.map((entry) => ({
      id: entry.manager.id,
      face: managerFace(entry.manager),
      value: `${String(entry.players.length)} ${entry.players.length === 1 ? 'Spieler' : 'Spieler'}`,
      secondary: entry.players.map((player) => player.name).join(', '),
      bar: barOf(entry.players.length, best.players.length),
      isViewer: entry.manager.isViewer,
    })),
    figure: {
      value: best.players.length,
      format: 'plain',
      caption: `${best.manager.name} startet am frühesten`,
      animate: true,
    },
    note: `Anpfiff: ${slotLabel(first.kickoff)}.`,
  }
}

/**
 * **Die Liga setzt auf …** — the Bundesliga club the league owns most of, by
 * expected points, and the one it avoids.
 *
 * Both halves matter and the second one more: a club eighteen managers have
 * nobody from is a statement about that club, and it is the sort of thing
 * nobody notices until it is counted.
 *
 * Drops out below three clubs represented, where "most" and "least" are the
 * same two names.
 */
export const ligaSetztAuf: PreviewBuilder = (input) => {
  if (!hasForecast(input)) return null

  const byTeam = new Map<string, { count: number; expected: number }>()
  for (const player of allFielded(input)) {
    const entry = byTeam.get(player.teamId) ?? { count: 0, expected: 0 }
    entry.count += 1
    entry.expected += expectedOrZero(player)
    byTeam.set(player.teamId, entry)
  }
  if (byTeam.size < 3) return null

  const playing = new Set(
    input.fixtures.flatMap((fixture) => [
      fixture.homeTeamId,
      fixture.awayTeamId,
    ]),
  )
  const missing = [...playing].filter((teamId) => !byTeam.has(teamId))

  const ranked = [...byTeam.entries()].sort(
    ([, left], [, right]) => right.expected - left.expected,
  )
  const top = ranked[0]
  if (top === undefined) return null
  const topTeam = input.teams.get(top[0])
  if (topTeam === undefined) return null

  const rows: RankRow[] = ranked.slice(0, 6).map(([teamId, entry]) => {
    const team = input.teams.get(teamId)
    return {
      id: teamId,
      face:
        team === undefined
          ? { name: teamId, square: true }
          : teamFace(team, `${String(entry.count)} Spieler`),
      value: pointsLabel(entry.expected),
      bar: barOf(entry.expected, top[1].expected),
    }
  })

  return {
    id: 'liga-setzt-auf',
    shape: 'rank',
    scope: 'league',
    group: 'squads',
    emoji: '❤️',
    tone: 'night',
    priority: 30,
    kicker: 'Die Liga',
    title: 'Worauf alle setzen',
    rows,
    figure: {
      value: Math.round(top[1].expected),
      format: 'points',
      caption: `${topTeam.name} trägt die Liga`,
      animate: true,
    },
    note:
      missing.length === 0
        ? forecastNote(input)
        : forecastNote(
            input,
            `${String(missing.length)} ${missing.length === 1 ? 'Verein spielt' : 'Vereine spielen'} ohne einen einzigen Spieler aus eurer Liga`,
          ),
  }
}

/**
 * **Mauerblümchen** — the players the model rates highest that nobody in the
 * league holds, and whether one of them is on the market right now.
 *
 * The forecast twin of the report's *Die, die entkamen*, and the useful one:
 * afterwards it is a regret, beforehand it is a shopping list. The market flag
 * is what turns it into one.
 */
export const mauerbluemchen: PreviewBuilder = (input) => {
  const free = input.freeAgents ?? []
  if (free.length === 0) return null

  const ranked = [...free]
    .sort((left, right) => right.forecast.expected - left.forecast.expected)
    .slice(0, 6)
  const best = ranked[0]
  if (best === undefined) return null

  const available = ranked.filter((player) => input.onMarket.has(player.id))

  return {
    id: 'mauerbluemchen',
    shape: 'rank',
    scope: 'league',
    group: 'forecast',
    emoji: '🌼',
    tone: 'lager',
    priority: 30 + (available.length > 0 ? 15 : 0),
    kicker: 'Keinem gehörend',
    title: 'Die hat keiner',
    rows: ranked.map((player) => {
      const team = input.teams.get(player.teamId)
      const onMarket = input.onMarket.has(player.id)
      return {
        id: player.id,
        face: {
          name: player.name,
          ...(team?.image === undefined ? {} : { image: team.image }),
          square: true,
          sub: `${POSITION_LABEL[player.position]}${team === undefined ? '' : ` · ${team.name}`}`,
        },
        value: pointsLabel(player.forecast.expected),
        secondary: onMarket
          ? `${moneyLabel(player.marketValue)} · steht gerade auf dem Markt`
          : moneyLabel(player.marketValue),
        tone: onMarket ? 'positive' : undefined,
      }
    }),
    figure: {
      value: Math.round(best.forecast.expected),
      format: 'points',
      caption: `${best.name} ist frei`,
      animate: true,
    },
    note:
      available.length === 0
        ? forecastNote(input, 'keiner davon steht gerade zum Verkauf')
        : forecastNote(
            input,
            `${String(available.length)} davon ${available.length === 1 ? 'steht' : 'stehen'} auf dem Transfermarkt`,
          ),
  }
}

/**
 * **Protz und Underdog** — the fielded eleven's market value against what the
 * model expects of it.
 *
 * Points per million, forecast rather than scored, which asks the one question
 * a table never answers: who is getting the most out of the least. The
 * underdog is the page's subject and the protz is the contrast.
 *
 * **Both sides are the eleven**: the fielded players' summed market value
 * against their forecast **without** the empty-slot penalty. It used to divide
 * the eleven's forecast, penalty included, by the whole squad's value — a
 * manager with three empty slots and a rich bench came out the worst buyer in
 * the league for a reason that had nothing to do with buying.
 */
export const protzUndUnderdog: PreviewBuilder = (input) => {
  if (!hasForecast(input)) return null

  const rows = forecastTable(input)
    .map((row) => {
      const eleven = elevenOf(input, row.manager.id)
      const value = marketValueOf(eleven)
      const expected = playersForecast(eleven)
      return {
        manager: row.manager,
        value,
        expected,
        perMillion: pointsPerMillion(expected, value),
      }
    })
    .filter(
      (row): row is typeof row & { perMillion: number } =>
        row.perMillion !== undefined,
    )
    .sort((left, right) => right.perMillion - left.perMillion)

  if (rows.length < 3) return null
  const underdog = rows[0]
  const protz = rows.at(-1)
  if (underdog === undefined || protz === undefined) return null

  return {
    id: 'protz-und-underdog',
    shape: 'rank',
    scope: 'league',
    group: 'squads',
    emoji: '💰',
    tone: 'lager',
    priority:
      30 +
      Math.min(14, Math.round((underdog.perMillion - protz.perMillion) * 2)),
    spotlight: underdog.manager.isViewer || protz.manager.isViewer,
    kicker: 'Erwartete Punkte pro Million der aufgestellten Elf',
    title: 'Protz und Underdog',
    rows: rows.map((row) => ({
      id: row.manager.id,
      face: managerFace(row.manager, `Elf für ${moneyLabel(row.value)}`),
      value: perMillionLabel(row.perMillion),
      secondary: `${pointsLabel(row.expected)} erwartet`,
      bar: barOf(row.perMillion, underdog.perMillion),
      isViewer: row.manager.isViewer,
    })),
    figure: {
      value: Math.round(underdog.perMillion * 10) / 10,
      format: 'plain',
      caption: `${underdog.manager.name} holt am meisten aus am wenigsten`,
    },
    note: `${protz.manager.name} stellt ${moneyLabel(protz.value)} auf den Platz und bekommt dafür pro Million am wenigsten. ${forecastNote(input, 'ohne Abzug für leere Plätze')}.`,
  }
}

/**
 * **Tabellenrechner** — the places that can actually change hands.
 *
 * A pair of neighbours is "in play" when the gap between them is smaller than
 * the spread the model gives their two elevens — the difference between the
 * best case of the one behind and the worst case of the one ahead. That is a
 * narrower and more honest test than comparing expected totals, which would
 * call every pair in a tight league a swing.
 *
 * Drops out when no two neighbours are within reach, which is the correct
 * answer for a league that has already decided itself.
 */
export const tabellenrechner: PreviewBuilder = (input) => {
  if (input.day < 2) return null
  // A duel league needs no forecast for this: the ceiling is three points.
  if (!input.isDuelMode && !hasForecast(input)) return null

  const table = leagueTable(input)
  const forecasts = new Map(
    input.managers.map((manager) => [
      manager.id,
      expectedTotal(elevenOf(input, manager.id)),
    ]),
  )

  const rows: RankRow[] = []
  for (let index = 0; index + 1 < table.length; index += 1) {
    const above = table[index]
    const below = table[index + 1]
    if (above === undefined || below === undefined) continue
    const gap = tableValueOf(input, above) - tableValueOf(input, below)

    /* **A duel league's arithmetic is exact**, which is the one place this
       page gets *better* there: a weekend hands out at most three duel
       points, so a gap of four is out of reach this Saturday whatever the
       model thinks, and a gap of three or fewer is in play whatever it
       thinks. No spread, no hedging. A classic league has no ceiling, so the
       test stays the honest one — the gap against the model's own spread. */
    if (input.isDuelMode) {
      if (gap > DUEL_POINTS_PER_WIN) continue
      rows.push({
        id: `${above.id}-${below.id}`,
        face: managerFace(below, `kann an ${above.name} vorbei`),
        value: `${tableValueLabel(input, gap)} zurück`,
        secondary:
          gap === 0
            ? 'punktgleich — die Kickbase-Punkte entscheiden'
            : `ein Duellsieg bringt ${String(DUEL_POINTS_PER_WIN)}`,
        isViewer: above.isViewer || below.isViewer,
        tone: 'positive',
      })
      continue
    }

    const aboveWorst = forecasts.get(above.id)?.low ?? 0
    const belowBest = forecasts.get(below.id)?.high ?? 0
    const swing = belowBest - aboveWorst
    if (swing < gap) continue
    rows.push({
      id: `${above.id}-${below.id}`,
      face: managerFace(below, `kann an ${above.name} vorbei`),
      value: `${pointsLabel(gap)} zurück`,
      secondary: `bis zu ${pointsLabel(swing)} möglich`,
      isViewer: above.isViewer || below.isViewer,
      tone: 'positive',
    })
  }
  if (rows.length === 0) return null

  return {
    id: 'tabellenrechner',
    shape: 'rank',
    scope: 'league',
    group: 'table',
    emoji: '🧮',
    tone: 'night',
    priority: 35 + rows.length * 5,
    spotlight: rows.some((row) => row.isViewer === true),
    kicker: input.isDuelMode ? 'In der Duell-Tabelle' : 'In der Tabelle',
    title: rows.length === 1 ? 'Ein Platz wackelt' : 'Diese Plätze wackeln',
    rows,
    figure: {
      value: rows.length,
      format: 'plain',
      caption:
        rows.length === 1
          ? 'Platz steht auf dem Spiel'
          : 'Plätze stehen auf dem Spiel',
      animate: true,
    },
    note: input.isDuelMode
      ? `Gerechnet mit den ${String(DUEL_POINTS_PER_WIN)} Punkten, die ein Duellsieg bringt.`
      : forecastNote(input, 'gerechnet mit der Spanne des Modells'),
  }
}

/**
 * **Angstgegner** — one of the reader's players with a striking record against
 * the club he faces this weekend.
 *
 * Built on the one endpoint that carries it: every season of a player's
 * fixtures, with the opposition on each —
 * [probed 2026-12-04](../../../docs/api/players.md#points-by-opponent-across-seasons-from-one-request).
 * It costs one request per player, so it is only ever asked of the reader's
 * eleven.
 *
 * **Three meetings is the floor.** Two good afternoons in 2019 are not a
 * record, and a page that called them one would be the kind of statistic that
 * makes the whole story less believable.
 */
export const angstgegner: PreviewBuilder = (input) => {
  const me = viewerOf(input)
  if (me === undefined || input.opponentRecords.length === 0) return null

  const byPlayerId = new Map(
    elevenOf(input, me.id).map((player) => [player.id, player]),
  )

  const striking = input.opponentRecords
    .filter((record) => record.meetings >= MIN_MEETINGS)
    .map((record) => ({ record, gap: record.average - record.overall }))
    .filter((entry) => Math.abs(entry.gap) >= MIN_OPPONENT_GAP)
    .sort((left, right) => Math.abs(right.gap) - Math.abs(left.gap))

  const best = striking[0]
  if (best === undefined) return null
  const player = byPlayerId.get(best.record.playerId)
  if (player === undefined) return null
  const opponent = input.teams.get(best.record.opponentTeamId)
  if (opponent === undefined) return null

  const isGood = best.gap > 0

  return {
    id: 'angstgegner',
    shape: 'stat',
    scope: 'me',
    group: 'forecast',
    emoji: isGood ? '😈' : '😰',
    tone: isGood ? 'grass' : 'rust',
    priority: 45 + Math.min(20, Math.round(Math.abs(best.gap) / 5)),
    spotlight: true,
    kicker: `Gegen ${opponent.name}`,
    title: isGood ? 'Sein Lieblingsgegner' : 'Sein Angstgegner',
    face: playerFace(player, input, POSITION_LABEL[player.position]),
    figure: {
      value: Math.round(best.record.average),
      format: 'points',
      caption: `im Schnitt aus ${String(best.record.meetings)} Duellen`,
      animate: true,
    },
    lines: [
      {
        label: 'Sein Schnitt sonst',
        value: pointsLabel(best.record.overall),
      },
      {
        label: 'Unterschied',
        value: `${delta(Math.round(best.gap))} Pkt`,
        tone: isGood ? 'positive' : 'negative',
      },
      {
        label: 'Bestes und schlechtestes Duell',
        value: `${pointsLabel(best.record.best)} · ${pointsLabel(best.record.worst)}`,
      },
    ],
    note: 'Aus allen Saisons, die Kickbase für ihn führt.',
  }
}

/** Below this many meetings a "record" is a coincidence. */
const MIN_MEETINGS = 3

/** …and below this a difference is not worth a page. */
const MIN_OPPONENT_GAP = 25

/* -------------------------------------------------------------------------- */

/**
 * **The catalogue, in the order the story replays it** — the reader's own
 * eleven first, then their weekend, then the league's.
 *
 * Membership is decided by priority; this array decides position. See
 * [`selectStory`](../story/order.ts).
 */
export const PREVIEW_PAGE_BUILDERS: readonly PreviewBuilder[] = [
  lueckenImKader,
  bankDilemma,
  wackelkandidaten,
  deinTipp,
  angstgegner,
  eigenbeschuss,
  deinSpielplan,
  inReichweite,
  lazarett,
  fruehstarter,
  spielDerLiga,
  vereinsbrilleVorab,
  tabellenrechner,
  formbarometer,
  debuetanten,
  ligaSetztAuf,
  mauerbluemchen,
  protzUndUnderdog,
]
