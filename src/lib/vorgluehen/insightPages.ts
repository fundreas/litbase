import { moneyShort } from '@/lib/format'
import type { RankRow, StatLine } from '@/lib/story/types'
import {
  LINE_NOUN,
  activeManagers,
  barOf,
  count,
  dealsOf,
  elevenOf,
  expectedOrZero,
  expectedTotal,
  forecastNote,
  formationOf,
  hasForecast,
  managerFace,
  percentLabel,
  playedBefore,
  playersForecast,
  pointsLabel,
  topRated,
} from '@/lib/vorgluehen/helpers'
import type { PreviewBuilder, PreviewManager } from '@/lib/vorgluehen/types'
import type { PositionKey } from '@/api/models'

/**
 * **Three pages the forecast was missing**: which line carries each eleven,
 * what the week's dealing did to everybody's money, and whose forecast is
 * within reach of a record.
 *
 * Each is the pre-match twin of a report page — the line pages, *Transfer­
 * bilanz* and *Rekordjagd* — and each is built the way those were after the
 * report's overhaul: a punchline, a named player or deal in every row, and no
 * bare table of numbers.
 */

/* -------------------------------------------------------------------------- */
/* Linien-Vorschau                                                            */
/* -------------------------------------------------------------------------- */

/** What an eleven is called after the line that carries it. */
const LINE_TITLE: Record<Exclude<PositionKey, 'gk'>, string> = {
  def: 'Bollwerk',
  mid: 'Motor',
  fwd: 'Sturmtank',
}

/**
 * **Linien-Vorschau** — which line of the pitch carries each manager's
 * forecast.
 *
 * The forecast's *Abwehrbollwerk*, *Mittelfeldmotor* and *Sturmflaute* on one
 * card: every eleven gets a name after the line the model expects most of —
 * *Bollwerk*, *Motor*, *Sturmtank* — with the line's best man beside it, and
 * an eleven without a single forward is called out by name, because that is
 * a formation nobody picks on purpose.
 *
 * The share is of the players' forecast without the empty-slot penalty, so a
 * gap is not credited to any line. Most lopsided first.
 */
export const linienVorschau: PreviewBuilder = (input) => {
  if (!hasForecast(input)) return null

  const rows = activeManagers(input)
    .map((manager) => {
      const eleven = elevenOf(input, manager.id)
      const total = playersForecast(eleven)
      const lines = (['def', 'mid', 'fwd'] as const).map((line) => {
        const men = eleven.filter((player) => player.position === line)
        return {
          line,
          men,
          points: playersForecast(men),
          best: topRated(men),
        }
      })
      const carrier = [...lines].sort(
        (left, right) => right.points - left.points,
      )[0]
      return {
        manager,
        eleven,
        total,
        carrier,
        noForward: lines[2]?.men.length === 0,
        fwdShare: total > 0 ? (lines[2]?.points ?? 0) / total : 0,
      }
    })
    .filter(
      (
        entry,
      ): entry is typeof entry & {
        carrier: NonNullable<(typeof entry)['carrier']>
      } => entry.carrier !== undefined && entry.total > 0,
    )
    .map((entry) => ({ ...entry, share: entry.carrier.points / entry.total }))
    .sort((left, right) => right.share - left.share)

  const first = rows[0]
  if (first === undefined || rows.length < 2) return null

  const strikerless = rows.filter((entry) => entry.noForward)
  const calm = [...rows]
    .filter((entry) => !entry.noForward)
    .sort((left, right) => left.fwdShare - right.fwdShare)[0]

  const rankRows: RankRow[] = rows.map((entry) => {
    const best = entry.carrier.best
    return {
      id: entry.manager.id,
      face: managerFace(
        entry.manager,
        best === undefined
          ? undefined
          : `${best.name} · ${pointsLabel(expectedOrZero(best))}`,
      ),
      value: entry.noForward
        ? 'ohne Sturm'
        : `${LINE_TITLE[entry.carrier.line]} · ${percentLabel(entry.share)}`,
      secondary: `${percentLabel(entry.share)} aus ${articleOf(entry.carrier.line)} ${LINE_NOUN[entry.carrier.line]} · ${formationOf(entry.eleven)}`,
      bar: barOf(entry.share, first.share),
      isViewer: entry.manager.isViewer,
      ...(entry.noForward ? { tone: 'negative' as const } : {}),
    }
  })

  return {
    id: 'linien-vorschau',
    shape: 'rank',
    scope: 'league',
    group: 'forecast',
    emoji: '📐',
    tone: 'night',
    priority:
      38 +
      Math.min(10, Math.round((first.share - 0.4) * 40)) +
      (strikerless.length > 0 ? 12 : 0),
    spotlight: strikerless.some((entry) => entry.manager.isViewer),
    kicker: 'Linien-Vorschau',
    title: 'Wer die Elf trägt',
    rows: rankRows,
    note:
      strikerless.length > 0
        ? `${strikerless.map((entry) => entry.manager.name).join(' und ')} ${strikerless.length === 1 ? 'hat' : 'haben'} keinen einzigen Stürmer aufgestellt. Tore schießt dann, wer muss.`
        : calm !== undefined
          ? `Sturmflaute droht bei ${calm.manager.name}: nur ${percentLabel(calm.fwdShare)} der Prognose aus dem Angriff.`
          : forecastNote(input),
  }
}

function articleOf(line: Exclude<PositionKey, 'gk'>): string {
  return line === 'def' ? 'der' : 'dem'
}

/* -------------------------------------------------------------------------- */
/* Kriegskasse                                                                */
/* -------------------------------------------------------------------------- */

/** `+2,1 Mio. €` / `−400.000 €`. */
function signed(value: number): string {
  return `${value >= 0 ? '+' : '−'}${moneyShort(Math.abs(value))}`
}

/**
 * **Kriegskasse** — what the week's buying and selling did to each manager's
 * money, with the deal that explains the row.
 *
 * The forecast twin of the report's *Transferbilanz*, which can only count
 * profit once a matchday is over. Before it, the question is simpler and
 * louder: who emptied the war chest, who filled it, and on what. The telling
 * deal is the biggest single one, and a sale says what it made against the
 * manager's own purchase where the log holds it.
 *
 * Built on each manager's own transfer log, cut at the previous matchday's
 * last kick-off, so it drops out on matchday 1 and in a week nobody dealt.
 */
export const kriegskasse: PreviewBuilder = (input) => {
  if (input.transferWindowFrom === undefined) return null
  if (input.arrivals.length === 0 && input.departures.length === 0) return null

  const scored = input.managers
    .map((manager) => {
      const deals = dealsOf(input, manager.id)
      const biggest = [
        ...deals.bought.map((entry) => ({ ...entry, kind: 'buy' as const })),
        ...deals.sold.map((entry) => ({ ...entry, kind: 'sale' as const })),
      ].sort((left, right) => right.price - left.price)[0]
      return {
        manager,
        deals,
        net: deals.earned - deals.spent,
        moves: deals.bought.length + deals.sold.length,
        biggest,
      }
    })
    .filter((entry) => entry.moves > 0)
    .sort((left, right) => right.net - left.net)

  const top = scored[0]
  const bottom = scored.at(-1)
  if (top === undefined || bottom === undefined) return null

  const max = Math.max(...scored.map((entry) => Math.abs(entry.net)), 1)
  const league = scored.reduce((sum, entry) => sum + entry.net, 0)
  const idle = input.managers.length - scored.length

  const tellingOf = (entry: (typeof scored)[number]): string | undefined => {
    const deal = entry.biggest
    if (deal === undefined) return undefined
    if (deal.kind === 'buy') {
      return `kaufte ${deal.playerName} für ${moneyShort(deal.price)}`
    }
    const profit =
      'boughtFor' in deal && deal.boughtFor !== undefined
        ? ` (${signed(deal.price - deal.boughtFor)})`
        : ''
    return `verkaufte ${deal.playerName} für ${moneyShort(deal.price)}${profit}`
  }

  const rows: RankRow[] = scored.map((entry) => ({
    id: entry.manager.id,
    face: managerFace(entry.manager, tellingOf(entry)),
    value: signed(entry.net),
    secondary: `${count(entry.deals.bought.length, 'Zugang', 'Zugänge')} · ${count(entry.deals.sold.length, 'Abgang', 'Abgänge')}`,
    bar: barOf(Math.abs(entry.net), max),
    isViewer: entry.manager.isViewer,
    tone: entry.net >= 0 ? ('positive' as const) : ('negative' as const),
  }))

  const allBuys = [...input.arrivals].sort(
    (left, right) => right.price - left.price,
  )
  const splash = allBuys[0]
  const nameOf = (managerId: string) =>
    input.managers.find((manager) => manager.id === managerId)?.name ?? '—'

  const parts = [
    splash === undefined
      ? undefined
      : `Größter Einkauf: ${nameOf(splash.managerId)} holt ${splash.playerName} für ${moneyShort(splash.price)}.`,
    bottom.net < 0 && bottom !== top && bottom.manager.id !== splash?.managerId
      ? `${bottom.manager.name} hat die Kasse am weitesten geleert.`
      : undefined,
    idle > 0
      ? `${count(idle, 'Manager hat', 'Manager haben')} nichts gemacht.`
      : undefined,
  ].filter((part): part is string => part !== undefined)

  return {
    id: 'kriegskasse',
    shape: 'rank',
    scope: 'league',
    group: 'transfers',
    emoji: '💸',
    tone: 'lager',
    priority:
      40 +
      Math.min(16, Math.round(max / 2_000_000)) +
      (top.manager.isViewer || bottom.manager.isViewer ? 6 : 0),
    kicker: `Käufe und Verkäufe seit dem ${String(input.day - 1)}. Spieltag`,
    title: 'Die Kriegskasse',
    figure: {
      value: league,
      format: 'moneyDelta',
      caption: 'Saldo der ganzen Liga',
      animate: true,
    },
    rows,
    ...(parts.length === 0 ? {} : { note: parts.join(' ') }),
  }
}

/* -------------------------------------------------------------------------- */
/* Rekordjagd                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * **Rekordjagd** — whose forecast is within reach of their own season best,
 * and whether the league's matchday record is in danger.
 *
 * It used to be one line hidden at the foot of *In Reichweite*, and only ever
 * about the reader. A record is a league story: the figure is the league's
 * best matchday so far, the lines say whether anybody's band reaches it, and
 * the managers whose band reaches their **own** best follow underneath.
 *
 * "Within reach" is the top of the model's band, not its centre: a record is
 * the good afternoon, and the band's upper end is what a good afternoon looks
 * like. Drops out before three matchdays have been played, and when nobody can
 * reach anything.
 */
export const rekordjagd: PreviewBuilder = (input) => {
  if (!hasForecast(input)) return null

  const forecasts = new Map(
    activeManagers(input).map((manager) => [
      manager.id,
      expectedTotal(elevenOf(input, manager.id)),
    ]),
  )

  let record:
    { manager: PreviewManager; points: number; day: number } | undefined
  for (const manager of input.managers) {
    for (const entry of playedBefore(input, manager)) {
      if (record === undefined || entry.points > record.points) {
        record = { manager, points: entry.points, day: entry.day }
      }
    }
  }
  if (record === undefined) return null
  const playedDays = new Set(
    input.managers.flatMap((manager) =>
      playedBefore(input, manager).map((entry) => entry.day),
    ),
  )
  if (playedDays.size < MIN_DAYS) return null

  const chasers = activeManagers(input)
    .map((manager) => {
      const before = playedBefore(input, manager)
      const best = Math.max(...before.map((entry) => entry.points))
      const forecast = forecasts.get(manager.id)
      return { manager, best, forecast, played: before.length }
    })
    .filter(
      (
        entry,
      ): entry is typeof entry & {
        forecast: NonNullable<(typeof entry)['forecast']>
      } =>
        entry.forecast !== undefined &&
        entry.played >= MIN_DAYS &&
        Number.isFinite(entry.best) &&
        // A best of nothing is a manager who never fielded a team, not a mark.
        entry.best > 0 &&
        entry.forecast.high >= entry.best,
    )
    .sort(
      (left, right) =>
        right.forecast.high - right.best - (left.forecast.high - left.best),
    )

  const threats = [...forecasts.entries()]
    .map(([id, forecast]) => ({
      manager: input.managers.find((manager) => manager.id === id),
      forecast,
    }))
    .filter(
      (
        entry,
      ): entry is {
        manager: PreviewManager
        forecast: typeof entry.forecast
      } =>
        entry.manager !== undefined &&
        entry.forecast.high >= (record?.points ?? Infinity),
    )
    .sort((left, right) => right.forecast.high - left.forecast.high)

  if (chasers.length === 0 && threats.length === 0) return null

  const danger = threats[0]
  const lines: StatLine[] = [
    danger === undefined
      ? {
          label: 'In Gefahr?',
          value: 'nein — keiner kommt laut Modell ran',
        }
      : {
          label: `${danger.manager.name} kann ihn knacken`,
          value: `bis zu ${pointsLabel(danger.forecast.high)}`,
          tone: 'negative',
        },
    ...threats.slice(1, 3).map((entry) => ({
      label: `Auch ${entry.manager.name}`,
      value: `bis zu ${pointsLabel(entry.forecast.high)}`,
    })),
  ]

  const viewerChasing = chasers.some((entry) => entry.manager.isViewer)

  return {
    id: 'rekordjagd',
    shape: 'stat',
    scope: 'league',
    group: 'form',
    emoji: '🥇',
    tone: 'lager',
    priority:
      44 +
      (danger === undefined ? 0 : 14) +
      Math.min(10, chasers.length * 3) +
      (viewerChasing ? 6 : 0),
    // Striking for the reader only when the league's record is theirs to take.
    spotlight: danger?.manager.isViewer === true,
    kicker: `Liga-Rekord · ${record.manager.name}, ${String(record.day)}. Spieltag`,
    title: 'Rekordjagd',
    face: managerFace(record.manager),
    figure: {
      value: record.points,
      format: 'points',
      caption:
        danger === undefined ? 'steht diese Woche' : 'wackelt diese Woche',
      animate: true,
    },
    lines,
    ...(chasers.length === 0
      ? {}
      : {
          runnersUp: {
            label: 'Nah an der eigenen Bestmarke',
            rows: chasers.slice(0, 4).map((entry) => ({
              id: entry.manager.id,
              face: managerFace(
                entry.manager,
                `Bestmarke ${pointsLabel(entry.best)}`,
              ),
              value: `${pointsLabel(entry.forecast.total)} erwartet`,
              secondary: `bis zu ${pointsLabel(entry.forecast.high)}`,
              isViewer: entry.manager.isViewer,
              tone: 'positive' as const,
            })),
          },
        }),
    note: forecastNote(input, 'gemessen am oberen Ende der Spanne'),
  }
}

/** A season best over fewer matchdays than this is not a record yet. */
const MIN_DAYS = 3

/** This file's pages, in catalogue order. */
export const INSIGHT_PREVIEW_BUILDERS: readonly PreviewBuilder[] = [
  linienVorschau,
  kriegskasse,
  rekordjagd,
]
