import { perfectEleven } from '@/lib/dritteHalbzeit/helpers'
import { delta } from '@/lib/format'
import {
  byScore,
  clubFace,
  counted,
  dayRange,
  fieldedDays,
  isBlank,
  latestPlayers,
  leaderboard,
  managerFace,
  managersById,
  namesLabel,
  plainFigure,
  playerFace,
  pointsLabel,
  type Entry,
} from '@/lib/wrapped/helpers'
import type {
  WrappedBuilder,
  WrappedInput,
  WrappedPlayer,
} from '@/lib/wrapped/types'

/**
 * **The lineup cards** — who was picked, how often, for how long, and what
 * the picks earned. Only the eleven counts, except where a card is about the
 * squad itself (*Am längsten gehalten*) or about what the bench would have
 * added (*Punkte auf der Bank*).
 */

const APPEARANCES = { one: 'Einsatz', many: 'Einsätze' }

/** `player id → manager id → appearances and points`, over the season. */
function appearances(
  input: WrappedInput,
): Map<string, Map<string, { count: number; points: number }>> {
  const result = new Map<
    string,
    Map<string, { count: number; points: number }>
  >()
  for (const { managerId, player } of fieldedDays(input)) {
    const byManager = result.get(player.id) ?? new Map()
    const own = byManager.get(managerId) ?? { count: 0, points: 0 }
    own.count += 1
    own.points += player.points
    byManager.set(managerId, own)
    result.set(player.id, byManager)
  }
  return result
}

/** **Dauerbrenner** — the players fielded most often, by anybody. */
export const dauerbrenner: WrappedBuilder = (input) => {
  const byId = managersById(input)
  const players = latestPlayers(input)
  const entries: Entry[] = []
  for (const [playerId, byManager] of appearances(input)) {
    const player = players.get(playerId)
    if (player === undefined) continue
    const owners = [...byManager.entries()].sort(
      (left, right) => right[1].count - left[1].count,
    )
    const total = owners.reduce((sum, [, own]) => sum + own.count, 0)
    const names = owners.map(([managerId, own]) =>
      owners.length === 1
        ? (byId.get(managerId)?.name ?? '')
        : `${byId.get(managerId)?.name ?? ''} (${String(own.count)})`,
    )
    entries.push({
      id: playerId,
      face: playerFace(player, input, namesLabel(names)),
      score: total,
      value: counted(total, APPEARANCES),
      isViewer: owners.some(([managerId]) => byId.get(managerId)?.isViewer),
    })
  }
  entries.sort(
    byScore((left, right) => left.face.name.localeCompare(right.face.name)),
  )
  return leaderboard(
    {
      id: 'dauerbrenner',
      emoji: '🔋',
      title: 'Die Dauerbrenner',
      kicker: 'Am häufigsten aufgestellt — von wem auch immer',
      tone: 'night',
      group: 'lineup',
      note: 'Einsätze in der Startelf, über alle Manager zusammengezählt.',
    },
    entries,
    { figure: plainFigure('Einsätze in der Startelf') },
  )
}

/**
 * Each manager's favourite, by one measure — the player that measure puts
 * on top of their season, ties going to the other measure.
 */
function favourites(input: WrappedInput, by: 'count' | 'points'): Entry[] {
  const players = latestPlayers(input)
  const best = new Map<
    string,
    { playerId: string; count: number; points: number }
  >()
  for (const [playerId, byManager] of appearances(input)) {
    for (const [managerId, own] of byManager) {
      const current = best.get(managerId)
      const primary = by === 'count' ? own.count : own.points
      const secondary = by === 'count' ? own.points : own.count
      if (
        current === undefined ||
        primary > (by === 'count' ? current.count : current.points) ||
        (primary === (by === 'count' ? current.count : current.points) &&
          secondary > (by === 'count' ? current.points : current.count))
      ) {
        best.set(managerId, { playerId, ...own })
      }
    }
  }
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const pick = best.get(manager.id)
    const player = pick === undefined ? undefined : players.get(pick.playerId)
    if (pick === undefined || player === undefined) continue
    entries.push({
      id: manager.id,
      face: playerFace(player, input, manager.name),
      score: by === 'count' ? pick.count : pick.points,
      value:
        by === 'count'
          ? counted(pick.count, APPEARANCES)
          : pointsLabel(pick.points),
      secondary:
        by === 'count'
          ? pointsLabel(pick.points)
          : `in ${counted(pick.count, APPEARANCES)}`,
      isViewer: manager.isViewer,
    })
  }
  return entries.sort(byScore())
}

/** **Lieblingsspieler** — per manager, the player fielded most often. */
export const lieblingsspielerEinsaetze: WrappedBuilder = (input) =>
  leaderboard(
    {
      id: 'lieblingsspieler-einsaetze',
      emoji: '💘',
      title: 'Treue Liebe',
      kicker: 'Jedermanns Lieblingsspieler — nach Einsätzen',
      tone: 'grass',
      group: 'lineup',
    },
    favourites(input, 'count'),
    { figure: plainFigure('Einsätze für einen Manager') },
  )

/** **Lieblingsspieler** — per manager, the player who earned them most. */
export const lieblingsspielerPunkte: WrappedBuilder = (input) =>
  leaderboard(
    {
      id: 'lieblingsspieler-punkte',
      emoji: '💰',
      title: 'Der Goldesel',
      kicker: 'Jedermanns Lieblingsspieler — nach Punkten',
      tone: 'grass',
      group: 'lineup',
      note: 'Gezählt nur, was er in der Startelf dieses Managers geholt hat.',
    },
    favourites(input, 'points'),
    {
      figure: (entry) => ({
        value: entry.score,
        format: 'points',
        caption: 'Punkte für einen Manager',
      }),
    },
  )

/**
 * **Der richtige Riecher** — how often a manager had the matchday's MVP in
 * the eleven: the highest scorer of the whole competition that day, off the
 * pointcast ranking file.
 *
 * Only the eleven counts, as everywhere; an MVP left on the bench is named
 * in the line under the count, because that is the story the other way
 * round. Where two players were level on a matchday, either is the MVP.
 */
export const mvpSammler: WrappedBuilder = (input) => {
  const totals = new Map<
    string,
    { count: number; benched: number; names: Map<string, number> }
  >()
  let days = 0
  for (const day of input.days) {
    if (day.mvps === undefined || day.mvps.length === 0) continue
    days += 1
    const names = new Map(day.mvps.map((mvp) => [mvp.id, mvp.name]))
    for (const [managerId, squad] of day.squads) {
      const fielded = squad.fielded.find((player) => names.has(player.id))
      const benched =
        fielded === undefined &&
        squad.bench.some((player) => names.has(player.id))
      if (fielded === undefined && !benched) continue
      const own = totals.get(managerId) ?? {
        count: 0,
        benched: 0,
        names: new Map<string, number>(),
      }
      if (fielded === undefined) own.benched += 1
      else {
        own.count += 1
        const name = names.get(fielded.id) ?? fielded.name
        own.names.set(name, (own.names.get(name) ?? 0) + 1)
      }
      totals.set(managerId, own)
    }
  }
  if (days === 0) return null
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const own = totals.get(manager.id)
    if (own === undefined || own.count === 0) continue
    const names = [...own.names.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([name, count]) =>
        count === 1 ? name : `${name} (${String(count)}×)`,
      )
    entries.push({
      id: manager.id,
      face: managerFace(manager),
      score: own.count,
      value: `${String(own.count)}× MVP`,
      secondary: `${namesLabel(names)}${
        own.benched === 0 ? '' : ` · ${String(own.benched)}× auf der Bank`
      }`,
      isViewer: manager.isViewer,
    })
  }
  return leaderboard(
    {
      id: 'mvp-sammler',
      emoji: '👑',
      title: 'Der richtige Riecher',
      kicker: 'Wie oft der beste Spieler des Spieltags in der Startelf stand',
      tone: 'grass',
      group: 'lineup',
      note: 'MVP ist der punktbeste Spieler der Bundesliga an einem Spieltag.',
    },
    entries.sort(byScore()),
    {
      figure: plainFigure('Spieltage mit dem MVP in der Startelf'),
      minRows: 1,
    },
  )
}

/**
 * **Am längsten gehalten** — per manager, the longest unbroken stay of one
 * player in the squad, fielded or not, in matchdays.
 *
 * Read off the squad each manager had on each matchday. A sale of the player
 * by that manager between two matchdays breaks the stay even when he was
 * bought straight back, because a stay that was sold is not one. A player
 * held since the league's first matchday counts from there, which is as far
 * back as the season goes.
 */
export const amLaengstenGehalten: WrappedBuilder = (input) => {
  const players = latestPlayers(input)
  const firstDay = input.days[0]?.day
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const sales = input.deals.filter(
      (deal) => deal.managerId === manager.id && deal.direction === 'sold',
    )
    const runs = new Map<string, { from: number; to: number; length: number }>()
    const best = new Map<string, { from: number; to: number; length: number }>()
    let previousKickoff: string | undefined
    for (const day of input.days) {
      const squad = day.squads.get(manager.id)
      const held = new Set(
        squad === undefined
          ? []
          : [...squad.fielded, ...squad.bench].map((player) => player.id),
      )
      for (const playerId of [...runs.keys()]) {
        const soldBetween =
          previousKickoff !== undefined &&
          day.kickoff !== undefined &&
          sales.some(
            (sale) =>
              sale.playerId === playerId &&
              sale.at > (previousKickoff ?? '') &&
              sale.at < (day.kickoff ?? ''),
          )
        if (!held.has(playerId) || soldBetween) runs.delete(playerId)
      }
      for (const playerId of held) {
        const run = runs.get(playerId) ?? {
          from: day.day,
          to: day.day,
          length: 0,
        }
        run.to = day.day
        run.length += 1
        runs.set(playerId, run)
        const top = best.get(playerId)
        if (top === undefined || run.length > top.length) {
          best.set(playerId, { ...run })
        }
      }
      previousKickoff = day.kickoff
    }
    let pick:
      { playerId: string; from: number; to: number; length: number } | undefined
    for (const [playerId, run] of best) {
      if (
        pick === undefined ||
        run.length > pick.length ||
        (run.length === pick.length && run.to > pick.to)
      ) {
        pick = { playerId, ...run }
      }
    }
    const player = pick === undefined ? undefined : players.get(pick.playerId)
    if (pick === undefined || player === undefined || pick.length < 2) continue
    entries.push({
      id: manager.id,
      face: playerFace(player, input, manager.name),
      score: pick.length,
      value: `${String(pick.length)} Spieltage`,
      secondary:
        pick.from === firstDay
          ? `seit dem ersten Spieltag${pick.to === input.upToDay ? '' : ` bis ${String(pick.to)}`}`
          : dayRange(pick.from, pick.to),
      isViewer: manager.isViewer,
    })
  }
  return leaderboard(
    {
      id: 'am-laengsten-gehalten',
      emoji: '🪢',
      title: 'Bis dass der Markt euch scheidet',
      kicker: 'Am längsten ununterbrochen im Kader',
      tone: 'grass',
      group: 'lineup',
      note: 'Spieltage am Stück im Kader, ob aufgestellt oder nicht.',
    },
    entries.sort(byScore()),
    { figure: plainFigure('Spieltage am Stück') },
  )
}

/**
 * **Spielminuten** — the minutes a manager's elevens spent on the pitch.
 *
 * The line under it is the average **per player per matchday**, over the
 * players who played at all — a figure to hold against the ninety a match
 * lasts, which a sum per matchday is not.
 */
export const spielminuten: WrappedBuilder = (input) => {
  const totals = new Map<string, { minutes: number; played: number }>()
  let known = false
  for (const { managerId, player } of fieldedDays(input)) {
    if (player.minutes === undefined) continue
    known = true
    const own = totals.get(managerId) ?? { minutes: 0, played: 0 }
    own.minutes += player.minutes
    // The average is per man who was on the pitch: one his club never used
    // has no minutes to average, and an empty slot in the eleven has no man.
    if (player.minutes > 0) own.played += 1
    totals.set(managerId, own)
  }
  if (!known) return null
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const own = totals.get(manager.id)
    if (own === undefined || own.minutes === 0) continue
    entries.push({
      id: manager.id,
      face: managerFace(manager),
      score: own.minutes,
      value: `${own.minutes.toLocaleString('de-DE')} Min.`,
      secondary: `Ø ${String(Math.round(own.minutes / Math.max(1, own.played)))} Min. je Spieler und Spieltag`,
      isViewer: manager.isViewer,
    })
  }
  return leaderboard(
    {
      id: 'spielminuten',
      emoji: '⏱️',
      title: 'Die Marathonläufer',
      kicker: 'Spielminuten der Startelf, die ganze Saison',
      tone: 'night',
      group: 'lineup',
      note: 'Wer seine Elf voll stellt und Stammspieler hat, sammelt Minuten.',
    },
    entries.sort(byScore()),
    { figure: plainFigure('Minuten auf dem Platz') },
  )
}

/**
 * **Punkte je Minute** — what a manager's elevens scored, divided by the
 * minutes those same players actually spent on the pitch.
 *
 * Only a player-day whose minutes are known counts, on both sides of the
 * division: points without their minutes would flatter the figure.
 */
export const punkteProMinute: WrappedBuilder = (input) => {
  const totals = new Map<string, { points: number; minutes: number }>()
  for (const { managerId, player } of fieldedDays(input)) {
    if (player.minutes === undefined) continue
    const own = totals.get(managerId) ?? { points: 0, minutes: 0 }
    own.points += player.points
    own.minutes += player.minutes
    totals.set(managerId, own)
  }
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const own = totals.get(manager.id)
    if (own === undefined || own.minutes <= 0) continue
    // Ranked on what the row shows, so two managers level to the second
    // place share a place.
    const ratio = Math.round((own.points / own.minutes) * 100) / 100
    entries.push({
      id: manager.id,
      face: managerFace(manager),
      score: ratio,
      value: `${ratio.toLocaleString('de-DE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} Pkt/Min.`,
      secondary: `${pointsLabel(own.points)} in ${own.minutes.toLocaleString('de-DE')} Min.`,
      isViewer: manager.isViewer,
    })
  }
  return leaderboard(
    {
      id: 'punkte-pro-minute',
      emoji: '⚡️',
      title: 'Die Effizienzmaschine',
      kicker: 'Punkte je gespielter Minute',
      tone: 'night',
      group: 'lineup',
      note: 'Punkte der Startelf, geteilt durch die Minuten, die sie wirklich auf dem Platz stand.',
    },
    entries.sort(byScore()),
    {
      figure: (entry) => ({
        value: entry.score,
        format: 'decimal',
        caption: 'Punkte je Spielminute',
      }),
    },
  )
}

/** **Eingesetzte Spieler** — how many different players each manager fielded. */
export const eingesetzteSpieler: WrappedBuilder = (input) => {
  const used = new Map<string, { players: Set<string>; days: Set<number> }>()
  for (const { day, managerId, player } of fieldedDays(input)) {
    const own = used.get(managerId) ?? { players: new Set(), days: new Set() }
    own.players.add(player.id)
    own.days.add(day)
    used.set(managerId, own)
  }
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const own = used.get(manager.id)
    if (own === undefined) continue
    entries.push({
      id: manager.id,
      face: managerFace(manager),
      score: own.players.size,
      value: `${String(own.players.size)} Spieler`,
      secondary: `in ${String(own.days.size)} ${own.days.size === 1 ? 'Spieltag' : 'Spieltagen'}`,
      isViewer: manager.isViewer,
    })
  }
  return leaderboard(
    {
      id: 'eingesetzte-spieler',
      emoji: '🔄',
      title: 'Das Rotationsprinzip',
      kicker: 'Verschiedene Spieler in der Startelf',
      tone: 'night',
      group: 'lineup',
    },
    entries.sort(byScore()),
    { figure: plainFigure('verschiedene Spieler eingesetzt') },
  )
}

/**
 * **Punkte auf der Bank** — per matchday, the best legal eleven the squad
 * could have fielded ([`perfectEleven`](../dritteHalbzeit/helpers.ts), all
 * ten formations) less what was actually scored, summed over the season.
 *
 * A matchday is left out for a manager when the brute force cannot be
 * trusted: a player with points but no known position might belong in the
 * eleven, the same rule as the report's *Hätte, hätte, Fahrradkette*.
 */
export const punkteAufDerBank: WrappedBuilder = (input) => {
  const totals = new Map<
    string,
    { gap: number; days: number; skipped: number }
  >()
  for (const day of input.days) {
    for (const [managerId, squad] of day.squads) {
      const own = totals.get(managerId) ?? { gap: 0, days: 0, skipped: 0 }
      totals.set(managerId, own)
      const everyone: WrappedPlayer[] = [...squad.fielded, ...squad.bench]
      const unplaceable = everyone.some(
        (player) => player.position === undefined && player.points > 0,
      )
      const best = unplaceable ? undefined : perfectEleven(everyone)
      if (best === undefined) {
        own.skipped += 1
        continue
      }
      own.gap += Math.max(0, best.points - squad.points)
      own.days += 1
    }
  }
  const entries: Entry[] = []
  let skipped = 0
  for (const manager of input.managers) {
    const own = totals.get(manager.id)
    if (own === undefined) continue
    skipped += own.skipped
    if (own.days === 0 || own.gap <= 0) continue
    entries.push({
      id: manager.id,
      face: managerFace(manager),
      score: own.gap,
      value: pointsLabel(own.gap),
      secondary: `Ø ${pointsLabel(Math.round(own.gap / own.days))} je Spieltag`,
      isViewer: manager.isViewer,
      tone: 'negative',
    })
  }
  return leaderboard(
    {
      id: 'punkte-auf-der-bank',
      emoji: '🪑',
      title: 'Liegen gelassen',
      kicker: 'Punkte, die eine bessere Aufstellung geholt hätte',
      tone: 'rust',
      group: 'lineup',
      note:
        skipped === 0
          ? 'Gemessen an der besten Elf, die der Kader in einer erlaubten Formation hätte stellen können.'
          : `Gemessen an der besten erlaubten Elf des Kaders. ${String(skipped)} Mal fehlten Positionen — diese Spieltage zählen nicht.`,
    },
    entries.sort(byScore()),
    {
      figure: (entry) => ({
        value: entry.score,
        format: 'points',
        caption: 'Punkte verschenkt',
      }),
    },
  )
}

/**
 * **Nullnummern** — how often a manager's pick came home with nothing: on
 * the pitch and nought or fewer, or never brought on at all. The note names
 * the single worst pick of the season.
 */
export const nullnummern: WrappedBuilder = (input) => {
  const byId = managersById(input)
  const totals = new Map<string, { blanks: number; benched: number }>()
  let worst:
    { day: number; managerId: string; player: WrappedPlayer } | undefined
  for (const entry of fieldedDays(input)) {
    const { managerId, player } = entry
    if (worst === undefined || player.points < worst.player.points) {
      worst = entry
    }
    if (!isBlank(player)) continue
    const own = totals.get(managerId) ?? { blanks: 0, benched: 0 }
    own.blanks += 1
    if (player.hasBreakdown && !player.didPlay) own.benched += 1
    totals.set(managerId, own)
  }
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const own = totals.get(manager.id)
    if (own === undefined) continue
    entries.push({
      id: manager.id,
      face: managerFace(manager),
      score: own.blanks,
      value: counted(own.blanks, { one: 'Nullnummer', many: 'Nullnummern' }),
      ...(own.benched === 0
        ? {}
        : { secondary: `davon ${String(own.benched)} nicht eingesetzt` }),
      isViewer: manager.isViewer,
      tone: 'negative',
    })
  }
  const worstManager =
    worst === undefined ? undefined : byId.get(worst.managerId)
  return leaderboard(
    {
      id: 'nullnummern',
      emoji: '🥚',
      title: 'Die Eierlieferanten',
      kicker: 'Aufgestellt — und nichts geholt',
      tone: 'rust',
      group: 'lineup',
      ...(worst === undefined ||
      worstManager === undefined ||
      worst.player.points >= 0
        ? {}
        : {
            note: `Tiefpunkt: ${worst.player.name} mit ${pointsLabel(worst.player.points)} für ${worstManager.name} am ${String(worst.day)}. Spieltag.`,
          }),
    },
    entries.sort(byScore()),
    { figure: plainFigure('Spieler ohne Punkte') },
  )
}

/** Points the league's elevens took from each club, and from whom. */
function clubPoints(input: WrappedInput): Map<string, Map<string, number>> {
  const result = new Map<string, Map<string, number>>()
  for (const { managerId, player } of fieldedDays(input)) {
    if (player.teamId === '' || !input.teams.has(player.teamId)) continue
    const byManager = result.get(player.teamId) ?? new Map<string, number>()
    byManager.set(managerId, (byManager.get(managerId) ?? 0) + player.points)
    result.set(player.teamId, byManager)
  }
  return result
}

/** **Lieblingsvereine der Liga** — the clubs whose players paid the league most. */
export const lieblingsvereine: WrappedBuilder = (input) => {
  const byId = managersById(input)
  const entries: Entry[] = []
  for (const [teamId, byManager] of clubPoints(input)) {
    const total = [...byManager.values()].reduce((sum, value) => sum + value, 0)
    if (total <= 0) continue
    const [topId] = [...byManager.entries()].sort(
      (left, right) => right[1] - left[1],
    )[0] ?? ['']
    const top = byId.get(topId)
    const face = clubFace(
      teamId,
      input,
      top === undefined ? undefined : `am meisten für ${top.name}`,
    )
    if (face === undefined) continue
    entries.push({
      id: teamId,
      face,
      score: total,
      value: pointsLabel(total),
      isViewer: top?.isViewer === true,
    })
  }
  return leaderboard(
    {
      id: 'lieblingsvereine',
      emoji: '❤️',
      title: 'Die Lieblingsvereine der Liga',
      kicker: 'Welcher Club der Liga die meisten Punkte brachte',
      tone: 'night',
      group: 'lineup',
      note: 'Punkte der Startelf-Spieler jedes Clubs, über alle Manager.',
    },
    entries.sort(byScore()),
    {
      figure: (entry) => ({
        value: entry.score,
        format: 'points',
        caption: 'Punkte für die Liga',
      }),
      minRows: 3,
    },
  )
}

/** **Vereinsbrille** — per manager, the one club that paid them most. */
export const vereinsbrille: WrappedBuilder = (input) => {
  const totals = new Map<string, { teamId: string; points: number }>()
  const all = new Map<string, number>()
  for (const [teamId, byManager] of clubPoints(input)) {
    for (const [managerId, points] of byManager) {
      all.set(managerId, (all.get(managerId) ?? 0) + points)
      const current = totals.get(managerId)
      if (current === undefined || points > current.points) {
        totals.set(managerId, { teamId, points })
      }
    }
  }
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const pick = totals.get(manager.id)
    if (pick === undefined || pick.points <= 0) continue
    const club = input.teams.get(pick.teamId)
    if (club === undefined) continue
    const share = Math.round(
      (pick.points / Math.max(1, all.get(manager.id) ?? 0)) * 100,
    )
    entries.push({
      id: manager.id,
      face: managerFace(manager, club.name),
      score: pick.points,
      value: pointsLabel(pick.points),
      secondary: `${String(share)} % der Punkte`,
      isViewer: manager.isViewer,
    })
  }
  return leaderboard(
    {
      id: 'vereinsbrille',
      emoji: '👓',
      title: 'Die Vereinsbrille',
      kicker: 'Jedermanns Lieblingsclub — nach Punkten',
      tone: 'grass',
      group: 'lineup',
    },
    entries.sort(byScore()),
    {
      figure: (entry) => ({
        value: entry.score,
        format: 'points',
        caption: 'Punkte aus einem Club',
      }),
    },
  )
}

/**
 * **Das lange Nachspiel** — how many points Kickbase moved in a manager's
 * eleven **after the final whistle**, over the season: the report's *Das
 * Nachspiel*, summed over every matchday.
 *
 * Scored on the **absolute** correction of each player-day, not the net: a
 * point taken from one player and a point given to another are two points
 * moved, not none, and a manager whose corrections happened to cancel over
 * the season was still corrected. A takeback and re-credit on the *same*
 * player-day net to nought inside that player-day, so they move nothing and
 * are not counted as a correction. The net, with its sign, is the line under
 * the figure.
 *
 * Off the `playercenter` breakdowns, which only the eleven is asked for; a
 * season where none came back has no corrections and drops out.
 */
export const langesNachspiel: WrappedBuilder = (input) => {
  const totals = new Map<
    string,
    { moved: number; net: number; count: number }
  >()
  for (const { managerId, player } of fieldedDays(input)) {
    const correction = player.correction ?? 0
    if (correction === 0) continue
    const own = totals.get(managerId) ?? { moved: 0, net: 0, count: 0 }
    own.moved += Math.abs(correction)
    own.net += correction
    own.count += 1
    totals.set(managerId, own)
  }
  const entries: Entry[] = []
  for (const manager of input.managers) {
    const own = totals.get(manager.id)
    if (own === undefined) continue
    entries.push({
      id: manager.id,
      face: managerFace(manager),
      score: own.moved,
      value: `${pointsLabel(own.moved)} bewegt`,
      secondary: `netto ${delta(own.net)} · ${counted(own.count, {
        one: 'Korrektur',
        many: 'Korrekturen',
      })}`,
      isViewer: manager.isViewer,
    })
  }
  return leaderboard(
    {
      id: 'langes-nachspiel',
      emoji: '🧾',
      title: 'Das lange Nachspiel',
      kicker: 'Was Kickbase nach Abpfiff an der Startelf korrigiert hat',
      tone: 'lager',
      group: 'lineup',
      note: 'Gutschriften und Abzüge zählen beide. Kickbase korrigiert noch etwa drei Tage nach einem Spieltag.',
    },
    entries.sort(byScore()),
    {
      figure: (entry) => ({
        value: entry.score,
        format: 'points',
        caption: 'Punkte nach Abpfiff bewegt',
      }),
    },
  )
}
