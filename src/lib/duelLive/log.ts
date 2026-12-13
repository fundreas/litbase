import type { PlayerCenterEvent } from '@/api/types'
import {
  eventName,
  eventPhase,
  highlightOf,
  isFullTime,
  isGoalConceded,
  substitutionOf,
} from '@/lib/duelLive/eventCodes'
import type {
  DoubleEdgedRow,
  DuelLog,
  EventRow,
  Impact,
  LeadChangeRow,
  LivePlayer,
  LiveRow,
  LiveSide,
  ScorePoint,
  SubstitutionRow,
  WhistleRow,
} from '@/lib/duelLive/types'

/**
 * How far apart, in minutes, a goal and a goal conceded may be and still be
 * one event. Observed at exactly `0`; one minute of slack covers a goal
 * scored at 45:59 and booked against the keeper at 46.
 */
const PAIRING_MINUTES = 1

/** One player-centre entry, placed. */
interface Entry {
  side: number
  player: LivePlayer
  event: PlayerCenterEvent
  seq: number
  points: number
  /** The player's own match total once this entry has landed. */
  playerTotal: number
}

/**
 * **The duel's live log**: every entry of every fielded player, in the order
 * Kickbase credited them, each with the duel's score after it.
 *
 * ## The order is `ei`, and it is exact
 *
 * `ei` is not a per-player counter. Probed on 2026-12-11 across four matches
 * of one matchday (Friday 20:30, Saturday 15:30 and 18:30, Sunday 17:30):
 * every match's ids sit in their own ascending band in kick-off order, the
 * structural entries of one match carry **the same `ei` on every player** in
 * it, and within a match the in-play entries follow the minute with one
 * inversion in a hundred. So `ei` is one global sequence — the moment Kickbase
 * wrote the entry — and sorting on it orders a Saturday's five parallel
 * matches correctly without knowing when any of them kicked off. A revision
 * credited after the whistle sorts after the whistle, which is when it moved
 * the score.
 *
 * An entry with no `ei` cannot be placed and draws no row; its points are not
 * lost, they fall into {@link DuelLog.baseline}.
 *
 * ## Scores are derived backwards, never summed forwards
 *
 * The score after the newest entry **is** the header's total
 * ({@link LiveSide.total}), and each older one is that minus everything newer
 * on its side — reversals included, though they draw no row. Summing forwards
 * from zero would drift away from the header with every entry the log does
 * not hold (a player whose payload has not landed, a `ei`-less entry, a
 * header that already counts a point the poll has not brought yet); derived
 * backwards, the top row agrees with the header by construction and any gap
 * collects at the bottom, in the baseline. The lead changes and the series
 * are read off the same arithmetic, so they cannot disagree with it either.
 */
export function buildDuelLog(
  sides: readonly LiveSide[],
  names: Map<number, string> | undefined,
): DuelLog {
  const entries: Entry[] = []
  for (const [side, { players }] of sides.entries()) {
    for (const player of players) {
      for (const event of player.events) {
        if (event.ei === undefined) continue
        const seq = Number(event.ei)
        if (!Number.isFinite(seq)) continue
        entries.push({
          side,
          player,
          event,
          seq,
          points: event.p ?? 0,
          playerTotal: 0,
        })
      }
    }
  }
  entries.sort(
    (a, b) =>
      a.seq - b.seq ||
      a.side - b.side ||
      a.player.id.localeCompare(b.player.id),
  )

  // ---- Each player's own total after every entry, forwards. ----
  // Forwards is right here where it is wrong for the duel's score: a
  // player's payload is the whole of his match, so his sum starts at zero
  // and cannot drift. `ei`-less entries are the exception and are rare
  // enough to leave out — the breakdown dialog has the exact figure.
  const playerRunning = new Map<string, number>()
  for (const entry of entries) {
    const total = (playerRunning.get(entry.player.id) ?? 0) + entry.points
    playerRunning.set(entry.player.id, total)
    entry.playerTotal = total
  }

  // ---- The score after every entry, backwards from the header. ----
  const after: number[][] = new Array<number[]>(entries.length)
  const running = sides.map((side) => side.total)
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index] as Entry
    after[index] = [...running]
    running[entry.side] = (running[entry.side] ?? 0) - entry.points
  }
  const baseline = running

  /**
   * The score once every entry up to and including `seq` has landed. Entries
   * sharing a `seq` (a match's full-time marker on every player) land
   * together, so the last of them wins.
   */
  const scoreBySeq = new Map<number, number[]>()
  for (const [index, entry] of entries.entries()) {
    scoreBySeq.set(entry.seq, after[index] as number[])
  }
  const scoreAt = (seq: number): number[] => scoreBySeq.get(seq) ?? baseline

  // ---- Which originals were taken back. ----
  const reversed = new Set<string>()
  for (const entry of entries) {
    if (entry.event.cei !== undefined) {
      reversed.add(`${entry.player.id}:${entry.event.cei}`)
    }
  }

  // ---- Classify. ----
  const scoring: Entry[] = []
  const substitutions: Entry[] = []
  const fullTimeByMatch = new Map<string, Entry>()

  for (const entry of entries) {
    const { event } = entry
    if (event.cei !== undefined) continue // arithmetic only

    if (entry.points !== 0) {
      scoring.push(entry)
      continue
    }
    if (substitutionOf(event) !== undefined) {
      substitutions.push(entry)
      continue
    }
    const matchId = entry.player.matchId
    if (isFullTime(event) && matchId !== undefined) {
      // The same `ei` on every player of the match — keep one.
      if (!fullTimeByMatch.has(matchId)) fullTimeByMatch.set(matchId, entry)
    }
  }

  // ---- Pair goals with the goals conceded they caused. ----
  const groups = pairGoals(scoring)
  const grouped = new Set<Entry>()
  for (const members of groups.values()) {
    for (const member of members) grouped.add(member)
  }

  const rows: Exclude<LiveRow, LeadChangeRow>[] = []

  for (const entry of scoring) {
    if (grouped.has(entry)) continue
    rows.push(eventRow(entry, scoreAt(entry.seq), names, reversed))
  }

  for (const [anchor, members] of groups) {
    const newest = members.reduce((a, b) => (b.seq > a.seq ? b : a))
    const impacts: Impact[] = members.map((member) => ({
      side: member.side,
      playerId: member.player.id,
      playerName: member.player.name,
      playerImage: member.player.image,
      eventId: member.event.ei as string,
      name: eventName(member.event, names),
      points: member.points,
      playerTotal: member.playerTotal,
      highlight: highlightOf(member.event),
    }))
    const row: DoubleEdgedRow = {
      kind: 'doubleEdged',
      id: `double:${anchor.player.id}:${anchor.event.ei as string}`,
      seq: newest.seq,
      score: scoreAt(newest.seq),
      matchId: anchor.player.matchId as string,
      minute: anchor.event.mt ?? 0,
      impacts,
    }
    rows.push(row)
  }

  for (const entry of substitutions) {
    const direction = substitutionOf(entry.event) as 'in' | 'out'
    const row: SubstitutionRow = {
      kind: 'substitution',
      id: `sub:${entry.player.id}:${entry.event.ei as string}`,
      seq: entry.seq,
      score: scoreAt(entry.seq),
      side: entry.side,
      playerId: entry.player.id,
      playerName: entry.player.name,
      playerImage: entry.player.image,
      direction,
      minute: entry.event.mt ?? 0,
      points: direction === 'out' ? totalOf(entry.player) : undefined,
    }
    rows.push(row)
  }

  for (const [matchId, whistle] of fullTimeByMatch) {
    // The awards are written just after the whistle — the result bonus, the
    // playing time — so the row waits for them: what a manager "took out of
    // the match" is not final until they are in.
    let seq = whistle.seq
    for (const entry of entries) {
      if (
        entry.player.matchId === matchId &&
        eventPhase(entry.event.att) === 'fulltime'
      ) {
        seq = Math.max(seq, entry.seq)
      }
    }

    const taken = sides.map(({ players }) => {
      const inMatch = players.filter((player) => player.matchId === matchId)
      if (inMatch.length === 0) return undefined
      return inMatch.reduce((sum, player) => sum + totalOf(player), 0)
    })

    const row: WhistleRow = {
      kind: 'whistle',
      id: `whistle:${matchId}`,
      seq,
      score: scoreAt(seq),
      matchId,
      taken,
    }
    rows.push(row)
  }

  // Oldest first for the lead walk; a whistle after the events of its own ei.
  rows.sort((a, b) => a.seq - b.seq || kindOrder(a) - kindOrder(b))

  // ---- Lead changes, from the same arithmetic. ----
  const withLeads: LiveRow[] = []
  const series: ScorePoint[] = [
    { seq: 0, score: [...baseline], isHighlight: false },
  ]
  const highlightSeqs = new Set(
    rows
      .filter(
        (row) =>
          row.kind === 'doubleEdged' ||
          (row.kind === 'event' && row.highlight !== undefined),
      )
      .map((row) => row.seq),
  )

  let leader = leaderOf(baseline)
  let rowIndex = 0
  const flushRowsUpTo = (seq: number) => {
    while (rowIndex < rows.length && (rows[rowIndex] as LiveRow).seq <= seq) {
      withLeads.push(rows[rowIndex] as LiveRow)
      rowIndex += 1
    }
  }

  for (const [index, entry] of entries.entries()) {
    const isLastOfSeq = entries[index + 1]?.seq !== entry.seq
    if (!isLastOfSeq) continue
    const score = after[index] as number[]
    series.push({
      seq: entry.seq,
      score,
      isHighlight: highlightSeqs.has(entry.seq),
    })

    flushRowsUpTo(entry.seq)
    const now = leaderOf(score)
    if (now !== leader) {
      leader = now
      withLeads.push({
        kind: 'leadChange',
        id: `lead:${String(entry.seq)}`,
        seq: entry.seq,
        score,
        leader: now,
      })
    }
  }
  flushRowsUpTo(Number.POSITIVE_INFINITY)
  withLeads.reverse()

  return {
    rows: withLeads,
    series,
    baseline: [...baseline],
    newestSeq: entries.at(-1)?.seq,
  }
}

/**
 * The side strictly ahead of every other, or `undefined` when the top is
 * shared — *level* is a state of its own, and the log marks entering it.
 */
export function leaderOf(score: readonly number[]): number | undefined {
  let best: number | undefined
  let isShared = false
  for (const [side, value] of score.entries()) {
    if (best === undefined || value > (score[best] as number)) {
      best = side
      isShared = false
    } else if (value === score[best]) {
      isShared = true
    }
  }
  return isShared ? undefined : best
}

/** A player's points for the match: every entry, as the payload's `p` is. */
function totalOf(player: LivePlayer): number {
  return player.events.reduce((sum, event) => sum + (event.p ?? 0), 0)
}

function kindOrder(row: Exclude<LiveRow, LeadChangeRow>): number {
  return row.kind === 'whistle' ? 1 : 0
}

function eventRow(
  entry: Entry,
  score: number[],
  names: Map<number, string> | undefined,
  reversed: Set<string>,
): EventRow {
  const { event, player } = entry

  return {
    kind: 'event',
    id: `event:${player.id}:${event.ei as string}`,
    seq: entry.seq,
    score,
    side: entry.side,
    playerId: player.id,
    playerName: player.name,
    playerImage: player.image,
    name: eventName(event, names),
    points: entry.points,
    playerTotal: entry.playerTotal,
    minute: event.mt ?? 0,
    phase: eventPhase(event.att),
    highlight: highlightOf(event),
    isReversed: reversed.has(`${player.id}:${event.ei as string}`),
  }
}

/**
 * Each goal (or own goal), with every goal conceded it caused — keyed by the
 * goal's entry, members in time order, the goal first.
 *
 * A concession belongs to the goal in **the same match** within
 * {@link PAIRING_MINUTES}, nearest in `ei` when two qualify. Only groups whose
 * members land on **more than one side** are kept: a striker scoring against
 * a keeper of the same manager is one real event too, but it moves one score,
 * and two ordinary rows say that perfectly well.
 */
function pairGoals(scoring: readonly Entry[]): Map<Entry, Entry[]> {
  const goals = scoring.filter((entry) => {
    const kind = highlightOf(entry.event)
    return (
      (kind === 'goal' || kind === 'ownGoal') &&
      entry.player.matchId !== undefined
    )
  })

  const groups = new Map<Entry, Entry[]>(goals.map((goal) => [goal, [goal]]))

  for (const entry of scoring) {
    if (!isGoalConceded(entry.event)) continue
    let best: Entry | undefined
    for (const goal of goals) {
      if (goal.player.matchId !== entry.player.matchId) continue
      const gap = Math.abs((goal.event.mt ?? 0) - (entry.event.mt ?? 0))
      if (gap > PAIRING_MINUTES) continue
      if (
        best === undefined ||
        Math.abs(goal.seq - entry.seq) < Math.abs(best.seq - entry.seq)
      ) {
        best = goal
      }
    }
    if (best !== undefined) groups.get(best)?.push(entry)
  }

  for (const [goal, members] of groups) {
    const sides = new Set(members.map((member) => member.side))
    if (sides.size < 2) groups.delete(goal)
    else
      members.sort((a, b) => (a === goal ? -1 : b === goal ? 1 : a.seq - b.seq))
  }

  return groups
}
