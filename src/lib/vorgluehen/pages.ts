import { POSITION_LABEL } from '@/api/models'
import { delta, placement, time } from '@/lib/format'
import { PENALTY_PER_EMPTY_SLOT } from '@/lib/lineup'
import type { RankRow, StatLine } from '@/lib/story/types'
import { duelPairs } from '@/lib/vorgluehen/fixedPages'
import {
  DUEL_POINTS_PER_WIN,
  activeManagers,
  allFielded,
  allPlayers,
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
  formationOf,
  LINE_IN,
  gapBetween,
  gapLabel,
  hasForecast,
  isDoubtful,
  isOut,
  leagueTable,
  managerFace,
  marketValueOf,
  moneyLabel,
  perMillionLabel,
  percentLabel,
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
  worryLabel,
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
 * **Bank-Dilemma** — the change to the saved eleven that would be worth the
 * most, and the next ones under it.
 *
 * The best **legal** eleven over all ten formations against the one that is
 * saved. Legality is the point: a bench forward who outscores a starting
 * defender is not a swap, because the formation that results has to be one
 * Kickbase allows — which is why this reaches for
 * [`bestEleven`](./helpers.ts) rather than comparing two players.
 *
 * The difference is then paired off, man for man: a bench player against a
 * starter **of the same position** is a swap; one that only works by moving
 * the shape is called what it is, a change of formation. The page used to
 * call both a swap, and a reader who tried it found Kickbase would not let a
 * forward replace a defender.
 *
 * Players who would only fill an empty slot are *Lücken im Kader*'s business
 * and stay out of the figure here.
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

  const fieldedIds = new Set(current.map((player) => player.id))
  const best = bestEleven(squad, fieldedIds)
  if (best === undefined) return null

  const bestIds = new Set(best.players.map((player) => player.id))
  const coming = best.players
    .filter((player) => !fieldedIds.has(player.id))
    .sort((left, right) => expectedOrZero(right) - expectedOrZero(left))
  const going = current
    .filter((player) => !bestIds.has(player.id))
    .sort((left, right) => expectedOrZero(left) - expectedOrZero(right))

  /* Same position first, so a real swap is never mislabelled as a change of
     shape; what is left over is paired in order, and is the formation. */
  const pairs: Array<{
    inPlayer: PreviewPlayer
    outPlayer: PreviewPlayer
    sameLine: boolean
    gain: number
  }> = []
  const leftIn: PreviewPlayer[] = []
  const leftOut = [...going]
  for (const inPlayer of coming) {
    const index = leftOut.findIndex(
      (outPlayer) => outPlayer.position === inPlayer.position,
    )
    const outPlayer = index < 0 ? undefined : leftOut.splice(index, 1)[0]
    if (outPlayer === undefined) {
      leftIn.push(inPlayer)
      continue
    }
    pairs.push({
      inPlayer,
      outPlayer,
      sameLine: true,
      gain: expectedOrZero(inPlayer) - expectedOrZero(outPlayer),
    })
  }
  leftIn.forEach((inPlayer, index) => {
    const outPlayer = leftOut[index]
    if (outPlayer === undefined) return
    pairs.push({
      inPlayer,
      outPlayer,
      sameLine: false,
      gain: expectedOrZero(inPlayer) - expectedOrZero(outPlayer),
    })
  })
  pairs.sort((left, right) => right.gain - left.gain)

  const gain = pairs.reduce((sum, pair) => sum + pair.gain, 0)
  if (gain < MIN_SWAP_GAIN) return null
  const top = pairs[0]
  if (top === undefined) return null

  const own = playersForecast(current)
  const shapeChanges = pairs.some((pair) => !pair.sameLine)
  const improved = [
    ...current.filter(
      (player) => !pairs.some((pair) => pair.outPlayer === player),
    ),
    ...pairs.map((pair) => pair.inPlayer),
  ]

  const lines: StatLine[] = [
    {
      label: `Rein: ${top.inPlayer.name} · ${POSITION_LABEL[top.inPlayer.position]}`,
      value: pointsLabel(expectedOrZero(top.inPlayer)),
      tone: 'positive',
    },
    {
      label: `Raus: ${top.outPlayer.name} · ${POSITION_LABEL[top.outPlayer.position]}`,
      value: pointsLabel(expectedOrZero(top.outPlayer)),
      tone: 'negative',
    },
    { label: 'Deine Elf', value: pointsLabel(own) },
    { label: 'Mit allen Wechseln', value: pointsLabel(own + gain) },
  ]
  if (shapeChanges) {
    lines.push({
      label: 'Formation',
      value: `${formationOf(improved)} statt ${formationOf(current)}`,
    })
  }

  const rest = pairs.slice(1)

  return {
    id: 'bank-dilemma',
    shape: 'stat',
    scope: 'me',
    group: 'lineup',
    emoji: '🪑',
    tone: 'rust',
    priority: Math.min(90, 55 + Math.round(gain / 10)),
    spotlight: gain >= CLEAR_SWAP_GAIN,
    kicker: 'Deine Aufstellung',
    title: top.sameLine
      ? 'Auf der Bank liegt mehr'
      : 'Mit anderer Formation geht mehr',
    face: playerFace(
      top.inPlayer,
      input,
      top.sameLine ? `für ${top.outPlayer.name}` : 'Formationswechsel',
    ),
    figure: {
      value: Math.round(gain),
      format: 'points',
      caption: 'liegen noch drin',
      animate: true,
    },
    lines,
    ...(rest.length === 0
      ? {}
      : {
          runnersUp: {
            label: 'Die nächsten Wechsel',
            rows: rest.slice(0, 4).map((pair) => ({
              id: pair.inPlayer.id,
              face: playerFace(
                pair.inPlayer,
                input,
                `für ${pair.outPlayer.name}`,
              ),
              value: `+${pointsLabel(pair.gain)}`,
              secondary: pair.sameLine
                ? `Tausch ${LINE_IN[pair.inPlayer.position]}`
                : 'Formationswechsel',
              tone: 'positive' as const,
            })),
          },
        }),
    note: top.sameLine
      ? forecastNote(input)
      : forecastNote(
          input,
          `${top.inPlayer.name} passt nur mit ${formationOf(improved)} hinein`,
        ),
  }
}

/** Below this a "better eleven" is rounding, not advice. */
const MIN_SWAP_GAIN = 15

/** From here it is worth putting in front of everything else. */
const CLEAR_SWAP_GAIN = 40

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
        `${POSITION_LABEL[player.position]} · ${worryLabel(player)}`,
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
    /* **Spotlit only when somebody certainly will not play.** A 35 % start
       chance is worth a page; a suspended starter is worth the front of the
       story. */
    spotlight: shaky.some(isOut),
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

  /* **The gaps** go through the report's rule: duel points in a duel league,
     unless the two are level on them, in which case Kickbase points — and
     the line says *duellpunktgleich*, because "0 Duellpunkte" is true and
     useless. */
  const gapAbove =
    above === undefined ? undefined : gapBetween(input, above, me)
  const gapBelow =
    below === undefined ? undefined : gapBetween(input, me, below)

  if (!input.isDuelMode) {
    /* A classic league: the neighbour's eleven is the thing to beat, so the
       model's difference between the two elevens is the swing. */
    if (above !== undefined && gapAbove !== undefined) {
      const swing = mine - expectedTotal(elevenOf(input, above.id)).total
      lines.push({
        label: `Auf ${above.name} fehlen`,
        value: gapLabel(gapAbove),
      })
      lines.push({
        label: 'Das Modell gibt dir',
        value: `${delta(Math.round(swing))} Pkt`,
        tone: swing >= gapAbove.value ? 'positive' : 'negative',
      })
    }
    if (below !== undefined && gapBelow !== undefined) {
      const swing = expectedTotal(elevenOf(input, below.id)).total - mine
      lines.push({
        label: `Vorsprung auf ${below.name}`,
        value: gapLabel(gapBelow),
      })
      lines.push(
        swing > 0
          ? {
              label: 'Er holt laut Modell auf',
              value: `${pointsLabel(swing)}`,
              tone: swing >= gapBelow.value ? 'negative' : 'positive',
            }
          : {
              label: 'Du baust laut Modell aus',
              value: `${pointsLabel(-swing)}`,
              tone: 'positive',
            },
      )
    }
  } else {
    /* **A duel league: everybody's own duel.** The table neighbour is not the
       reader's opponent, so comparing the two elevens said nothing about
       what happens on Saturday. What moves the gap is the reader's duel and
       the neighbour's, so those two are what the model is asked about. */
    if (above !== undefined && gapAbove !== undefined) {
      lines.push({
        label: `Auf ${above.name} fehlen`,
        value: gapLabel(gapAbove),
      })
    }
    if (below !== undefined && gapBelow !== undefined) {
      lines.push({
        label: `Vorsprung auf ${below.name}`,
        value: gapLabel(gapBelow),
      })
    }
    for (const manager of [me, above, below]) {
      if (manager === undefined) continue
      const line = duelForecastLine(input, manager)
      if (line !== undefined) lines.push(line)
    }
  }

  return {
    id: 'in-reichweite',
    shape: 'stat',
    scope: 'me',
    group: 'table',
    emoji: '🔭',
    tone: 'night',
    priority: 55,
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

/**
 * What the model says about one manager's own duel this weekend, as a line —
 * or nothing where the pairing is not known. *Du* for the reader; a duel
 * between the reader and the manager is said once, from the reader's side.
 */
function duelForecastLine(
  input: PreviewInput,
  manager: PreviewInput['managers'][number],
): StatLine | undefined {
  const pair = duelPairs(input).find(
    (entry) => entry.a.id === manager.id || entry.b.id === manager.id,
  )
  if (pair === undefined) return undefined
  const opponent = pair.a.id === manager.id ? pair.b : pair.a
  if (opponent.isViewer && !manager.isViewer) return undefined
  const margin =
    expectedTotal(elevenOf(input, manager.id)).total -
    expectedTotal(elevenOf(input, opponent.id)).total
  return {
    label: manager.isViewer
      ? `Dein Duell gegen ${opponent.name}`
      : `${manager.name} gegen ${opponent.name}`,
    value: `${delta(Math.round(margin))} Pkt laut Modell`,
    tone: margin >= 0 === manager.isViewer ? 'positive' : 'negative',
  }
}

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
            : `${telling.name} · ${worryLabel(telling)}`,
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
        : `${worst.manager.name} hat ${worstPlayer.name} aufgestellt — ${worryLabel(worstPlayer)}.`,
  }
}

/**
 * **Spiel der Liga** — the real fixture the league's elevens have the most
 * riding on.
 *
 * Counted in **fielded** players, the ones who actually score for somebody on
 * Saturday: it used to add up the market value of every squad player in the
 * fixture, bench included, which crowned the game with the most expensive
 * reserves. The managers with the most at stake are named, with their men.
 *
 * Drops out when no fixture holds fielded players of three different
 * managers.
 */
export const spielDerLiga: PreviewBuilder = (input) => {
  const fielded = allFielded(input)
  if (fielded.length === 0) return null

  const ranked = input.fixtures
    .map((fixture) => {
      const inIt = fielded.filter(
        (player) =>
          player.teamId === fixture.homeTeamId ||
          player.teamId === fixture.awayTeamId,
      )
      const managers = new Set(inIt.map((player) => player.managerId))
      return {
        fixture,
        inIt,
        managers: managers.size,
        expected: playersForecast(inIt),
      }
    })
    .filter((entry) => entry.managers >= 3)
    .sort(
      (left, right) =>
        right.inIt.length - left.inIt.length || right.expected - left.expected,
    )

  const best = ranked[0]
  if (best === undefined) return null

  const home = input.teams.get(best.fixture.homeTeamId)
  const away = input.teams.get(best.fixture.awayTeamId)
  if (home === undefined || away === undefined) return null

  const side = (teamId: string) =>
    best.inIt
      .filter((player) => player.teamId === teamId)
      .sort((left, right) => expectedOrZero(right) - expectedOrZero(left))
  const homeSide = side(best.fixture.homeTeamId)
  const awaySide = side(best.fixture.awayTeamId)

  /* Who has the most riding on it: by forecast where there is one, by head
     count otherwise. */
  const stakes = input.managers
    .map((manager) => {
      const own = best.inIt
        .filter((player) => player.managerId === manager.id)
        .sort((left, right) => expectedOrZero(right) - expectedOrZero(left))
      return { manager, own, expected: playersForecast(own) }
    })
    .filter((entry) => entry.own.length > 0)
    .sort(
      (left, right) =>
        right.own.length - left.own.length || right.expected - left.expected,
    )
  const most = stakes[0]
  const forecast = hasForecast(input)

  return {
    id: 'spiel-der-liga',
    shape: 'duo',
    scope: 'league',
    group: 'fixtures',
    emoji: '🎪',
    tone: 'night',
    priority: 45 + best.managers * 3,
    spotlight: most?.manager.isViewer === true,
    kicker: slotLabel(best.fixture.kickoff),
    title: 'Das Spiel der Liga',
    left: {
      face: teamFace(home, count(homeSide.length, 'Spieler', 'Spieler')),
      figure: { value: homeSide.length, format: 'plain' },
      label: homeSide[0]?.name,
    },
    right: {
      face: teamFace(away, count(awaySide.length, 'Spieler', 'Spieler')),
      figure: { value: awaySide.length, format: 'plain' },
      label: awaySide[0]?.name,
    },
    middle: `${String(best.managers)} Manager`,
    lines: stakes.slice(0, 3).map((entry) => ({
      label: entry.manager.name,
      value: forecast
        ? `${entry.own.map((player) => player.name).join(', ')} · ${pointsLabel(entry.expected)}`
        : entry.own.map((player) => player.name).join(', '),
      ...(entry.manager.isViewer ? { tone: 'positive' as const } : {}),
    })),
    note:
      most === undefined
        ? undefined
        : `${count(best.inIt.length, 'Spieler', 'Spieler')} aus euren Elfen auf dem Platz. ${most.manager.name} hat hier am meisten zu verlieren.`,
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
  /* Where a duel league's past pairings could not be fetched, `duelForm` is
     undefined and the page reads like a classic league's — a points average
     — rather than scoring old results against this week's pairing. */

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

  /* **The figure is what the ranking is by.** In a duel league that is the
     duel points taken — it used to rank by them and print the points
     average, so the page could show the hotter manager with the lower
     number. The scores stay in the lines, as the colour. */
  const side = (entry: typeof hottest) =>
    duelForm === undefined
      ? {
          figure: { value: entry.mean, format: 'points' as const },
          label: 'im Schnitt',
        }
      : {
          figure: {
            value: duelForm.get(entry.manager.id) ?? 0,
            format: 'plain' as const,
          },
          label: `Duellpunkte aus ${String(FORM_WINDOW)} Spielen`,
        }
  const hotDuel = duelForm?.get(hottest.manager.id) ?? 0
  const coldDuel = duelForm?.get(coldest.manager.id) ?? 0

  return {
    id: 'formbarometer',
    shape: 'duo',
    scope: 'league',
    group: 'form',
    emoji: '🌡️',
    tone: 'night',
    priority: 40,
    spotlight: hottest.manager.isViewer || coldest.manager.isViewer,
    kicker:
      duelForm === undefined
        ? `Die letzten ${String(FORM_WINDOW)} Spieltage`
        : `Duellpunkte der letzten ${String(FORM_WINDOW)} Spieltage`,
    title: 'Wer brennt, wer friert',
    left: {
      face: managerFace(hottest.manager),
      ...side(hottest),
      verdict: 'win',
    },
    right: {
      face: managerFace(coldest.manager),
      ...side(coldest),
      verdict: 'loss',
    },
    middle:
      duelForm === undefined
        ? `${pointsLabel(hottest.mean - coldest.mean)} Unterschied`
        : `${tableValueLabel(input, hotDuel - coldDuel)} Unterschied`,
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
 * **Duel points taken over the form window**, per manager, off the pairings
 * those matchdays **actually had** — see [`duelHistory`](./types.ts).
 *
 * Resolved by comparing the two scores of each pairing rather than by reading
 * `hhmp`, the rule the whole feature follows. It used to replay the window
 * against *this* matchday's pairing, which credited wins over opponents the
 * manager never played; without the real pairings it now returns `undefined`
 * and the page falls back to the classic reading instead.
 */
function duelFormOf(input: PreviewInput): Map<string, number> | undefined {
  const history = input.duelHistory
  if (history === undefined) return undefined

  const window = history
    .filter((day) => day.day < input.day)
    .sort((left, right) => left.day - right.day)
    .slice(-FORM_WINDOW)
  if (window.length < FORM_WINDOW) return undefined

  const taken = new Map<string, number>()
  for (const day of window) {
    for (const [managerId, own] of day.byManagerId) {
      if (own.opponentId === undefined) continue
      const opponent = day.byManagerId.get(own.opponentId)
      if (opponent === undefined) continue
      const points =
        own.points > opponent.points
          ? DUEL_POINTS_PER_WIN
          : own.points === opponent.points
            ? 1
            : 0
      taken.set(managerId, (taken.get(managerId) ?? 0) + points)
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
        .filter(
          (entry) =>
            entry.arrival.price > 0 && expectedOrZero(entry.player) > 0,
        )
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
    priority:
      35 +
      Math.min(16, held.length * 2) +
      (rows.some((row) => row.isViewer === true) ? 6 : 0),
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
 * **Frühstarter** — who has the most players in the first kick-off, by name.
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
    elevenOf(input, managerId)
      .filter(
        (player) =>
          player.teamId === first.homeTeamId ||
          player.teamId === first.awayTeamId,
      )
      .sort((left, right) => expectedOrZero(right) - expectedOrZero(left))

  const everyone = activeManagers(input).map((manager) => ({
    manager,
    players: inIt(manager.id),
  }))
  const rows = everyone
    .filter((entry) => entry.players.length > 0)
    .sort(
      (left, right) =>
        right.players.length - left.players.length ||
        playersForecast(right.players) - playersForecast(left.players),
    )
  const idle = everyone.filter((entry) => entry.players.length === 0)

  const best = rows[0]
  if (best === undefined) return null

  const home = input.teams.get(first.homeTeamId)
  const away = input.teams.get(first.awayTeamId)
  const forecast = hasForecast(input)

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
        ? `Das erste Spiel · ${slotLabel(first.kickoff)}`
        : `${home.name} – ${away.name} · ${slotLabel(first.kickoff)}`,
    title: 'Wer früh dabei ist',
    rows: rows.map((entry) => ({
      id: entry.manager.id,
      face: managerFace(entry.manager),
      value: count(entry.players.length, 'Spieler', 'Spieler'),
      secondary: entry.players
        .map((player) =>
          forecast
            ? `${player.name} ${String(Math.round(expectedOrZero(player)))}`
            : player.name,
        )
        .join(', '),
      bar: barOf(entry.players.length, best.players.length),
      isViewer: entry.manager.isViewer,
    })),
    figure: {
      value: best.players.length,
      format: 'plain',
      caption: `${best.manager.name} startet am frühesten`,
      animate: true,
    },
    note:
      idle.length > 0
        ? `${idle.map((entry) => entry.manager.name).join(', ')} ${idle.length === 1 ? 'hat' : 'haben'} niemanden im ersten Spiel und ${idle.length === 1 ? 'schaut' : 'schauen'} erst einmal nur zu.`
        : `Alle sind ab dem ersten Spiel dabei — ${best.manager.name} mit ${count(best.players.length, 'Mann', 'Mann')}.`,
  }
}

/**
 * **Die Liga setzt auf …** — the Bundesliga club the league's elevens expect
 * most from, the manager most exposed to it, and the clubs nobody fielded.
 *
 * The second half used to be a footnote and is the better joke: a club that
 * plays this weekend with nobody from the league in it is a statement about
 * that club, and it is the sort of thing nobody notices until it is counted.
 * So it is a line on the card now, by name.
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
  const missing = [...playing]
    .filter((teamId) => !byTeam.has(teamId))
    .map((teamId) => input.teams.get(teamId)?.name)
    .filter((name): name is string => name !== undefined)

  const ranked = [...byTeam.entries()].sort(
    ([, left], [, right]) => right.expected - left.expected,
  )
  const top = ranked[0]
  if (top === undefined) return null
  const [topId, topEntry] = top
  const topTeam = input.teams.get(topId)
  if (topTeam === undefined) return null

  /* **The manager most exposed to it**: the biggest share of his own
     eleven's forecast that rides on this one club. */
  const exposed = activeManagers(input)
    .map((manager) => {
      const eleven = elevenOf(input, manager.id)
      const from = eleven.filter((player) => player.teamId === topId)
      const total = playersForecast(eleven)
      return {
        manager,
        from,
        share: total > 0 ? playersForecast(from) / total : 0,
      }
    })
    .filter((entry) => entry.from.length > 0)
    .sort((left, right) => right.share - left.share)[0]

  const lines: StatLine[] = []
  if (exposed !== undefined) {
    lines.push({
      label: `Am meisten ${topTeam.name}: ${exposed.manager.name}`,
      value: `${percentLabel(exposed.share)} seiner Prognose`,
    })
  }
  lines.push({
    label:
      missing.length === 0
        ? 'Ohne einen Spieler aus der Liga'
        : `${count(missing.length, 'Verein', 'Vereine')} ohne einen Spieler aus der Liga`,
    value: missing.length === 0 ? 'keiner' : missing.join(', '),
    ...(missing.length > 0 ? { tone: 'negative' as const } : {}),
  })

  const next = ranked.slice(1, 5)

  return {
    id: 'liga-setzt-auf',
    shape: 'stat',
    scope: 'league',
    group: 'squads',
    emoji: '❤️',
    tone: 'night',
    priority: 30 + (missing.length > 0 ? 6 : 0),
    spotlight: exposed?.manager.isViewer === true && exposed.share >= 0.3,
    kicker: 'Worauf die Liga setzt',
    title: `Alle auf ${topTeam.name}`,
    face: teamFace(
      topTeam,
      `${count(topEntry.count, 'Spieler', 'Spieler')} in euren Elfen`,
    ),
    figure: {
      value: Math.round(topEntry.expected),
      format: 'points',
      caption: `erwartet die Liga von ${topTeam.name}`,
      animate: true,
    },
    lines,
    ...(next.length === 0
      ? {}
      : {
          runnersUp: {
            label: 'Danach',
            rows: next.map(([teamId, entry]) => {
              const team = input.teams.get(teamId)
              return {
                id: teamId,
                face:
                  team === undefined
                    ? { name: teamId, square: true }
                    : teamFace(team, count(entry.count, 'Spieler', 'Spieler')),
                value: pointsLabel(entry.expected),
                bar: barOf(entry.expected, topEntry.expected),
              }
            }),
          },
        }),
    note: forecastNote(input),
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
      const between = gapBetween(input, above, below)
      if (!between.inKickbasePoints && between.value > DUEL_POINTS_PER_WIN) {
        continue
      }
      /* Three things a duel gap can mean this weekend, and the page used to
         say one of them for all three: *level* (the tie-break decides, so
         the gap is Kickbase points), *exactly three* (a win draws level and
         no more), and *one or two* (a win passes, if the one ahead loses). */
      const level = between.levelOnDuelPoints
      const draws = !level && between.value === DUEL_POINTS_PER_WIN
      rows.push({
        id: `${above.id}-${below.id}`,
        face: managerFace(
          below,
          draws
            ? `kann ${above.name} einholen`
            : `kann an ${above.name} vorbei`,
        ),
        value: `${gapLabel(between)} zurück`,
        secondary: level
          ? 'nach Duellpunkten gleichauf — die Kickbase-Punkte entscheiden'
          : draws
            ? 'ein Sieg bringt Gleichstand, dann zählen die Kickbase-Punkte'
            : `ein Duellsieg bringt ${String(DUEL_POINTS_PER_WIN)}, wenn ${above.name} verliert`,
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
 * the club he faces this weekend, and the next ones under him.
 *
 * Built on the one endpoint that carries it: every season of a player's
 * fixtures, with the opposition on each —
 * [probed 2026-12-04](../../../docs/api/players.md#points-by-opponent-across-seasons-from-one-request).
 * It costs one request per player, so it is only ever asked of the reader's
 * eleven.
 *
 * The most striking record is the page — big figure, face, lines — and the
 * rest of the eleven's striking records follow as a short list, so a reader
 * with a bogey side *and* a favourite one sees both.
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
    .map((record) => ({
      record,
      gap: record.average - record.overall,
      player: byPlayerId.get(record.playerId),
      opponent: input.teams.get(record.opponentTeamId),
    }))
    .filter(
      (
        entry,
      ): entry is typeof entry & {
        player: PreviewPlayer
        opponent: NonNullable<(typeof entry)['opponent']>
      } =>
        Math.abs(entry.gap) >= MIN_OPPONENT_GAP &&
        entry.player !== undefined &&
        entry.opponent !== undefined,
    )
    .sort((left, right) => Math.abs(right.gap) - Math.abs(left.gap))

  const best = striking[0]
  if (best === undefined) return null
  const { player, opponent } = best

  const isGood = best.gap > 0
  const rest = striking.slice(1, 5)

  return {
    id: 'angstgegner',
    shape: 'stat',
    scope: 'me',
    group: 'forecast',
    emoji: isGood ? '😈' : '😰',
    tone: isGood ? 'grass' : 'rust',
    priority: 45 + Math.min(20, Math.round(Math.abs(best.gap) / 5)),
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
    ...(rest.length === 0
      ? {}
      : {
          runnersUp: {
            label: 'Noch mehr Geschichte',
            rows: rest.map((entry) => ({
              id: entry.player.id,
              face: playerFace(
                entry.player,
                input,
                `gegen ${entry.opponent.name}`,
              ),
              value: `${pointsLabel(entry.record.average)} im Schnitt`,
              secondary: `${delta(Math.round(entry.gap))} Pkt · ${String(entry.record.meetings)} Duelle`,
              tone:
                entry.gap > 0 ? ('positive' as const) : ('negative' as const),
            })),
          },
        }),
    note: isGood
      ? `${player.name} mag ${opponent.name}. Aus allen Saisons, die Kickbase für ihn führt.`
      : `${player.name} und ${opponent.name}, das wird nichts. Aus allen Saisons, die Kickbase für ihn führt.`,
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
