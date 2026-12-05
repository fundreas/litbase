import { Minus, Sparkles, TrendingDown, TrendingUp } from 'lucide-react'

import { CompareCard, MirrorRow } from '@/components/compare/CompareCard'
import { SIDE_COLOR } from '@/components/compare/sides'
import {
  PLAYER_POINTS_BANDS,
  pointsColor,
} from '@/components/player/pointsScale'
import { cn } from '@/lib/cn'
import { points as formatPoints } from '@/lib/format'
import type {
  ConsistencySummary,
  FormSummary,
  Pair,
  SeasonSummary,
} from '@/lib/playerCompare/types'

/**
 * **The three cards about what has already happened** — the season, the last
 * five matchdays, and how evenly the one is spread across the other.
 *
 * Every figure on them comes out of the **performance** payload, which the
 * page fetches once per player and which the
 * [player page](../../pages/PlayerDetailPage.tsx) has usually already paid
 * for. Nothing here costs a request of its own.
 *
 * All three obey the page's standing rule: a figure that is not known draws a
 * dash and no bar, and a card with nothing to say for **either** player
 * returns `null` rather than a grid of dashes.
 */

/* -------------------------------------------------------------------------- */
/* Fazit                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * **The page in two or three sentences**, generated from the figures below it
 * — see [`verdict.ts`](../../lib/playerCompare/verdict.ts) for the thresholds
 * and for why a near-tie is allowed to declare nobody.
 *
 * At the top rather than at the bottom, where a summary usually goes: this is
 * the answer to the question that opened the page, and everything under it is
 * the working. A reader who wanted only the answer should not have to scroll
 * past eleven cards to find it.
 */
export function VerdictCard({ sentences }: { sentences: string[] }) {
  if (sentences.length === 0) return null

  return (
    <CompareCard title="Fazit">
      <ul className="flex flex-col gap-1.5">
        {sentences.map((sentence) => (
          <li key={sentence} className="flex gap-2 text-sm text-ink">
            <Sparkles
              size={13}
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-accent"
            />
            <span className="min-w-0">{sentence}</span>
          </li>
        ))}
      </ul>
    </CompareCard>
  )
}

/* -------------------------------------------------------------------------- */
/* Saison                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * **Six figures of the running season**, mirrored.
 *
 * *Punkte pro 90* is on it beside the plain average because the two disagree
 * in exactly the interesting case: a substitute who scores 40 in twenty
 * minutes every week has a poor average and an excellent rate, and which of
 * those matters depends on whether he is about to start.
 */
export function SeasonCard({ seasons }: { seasons: Pair<SeasonSummary> }) {
  if (seasons[0].appearances === 0 && seasons[1].appearances === 0) return null

  return (
    <CompareCard
      title="Saison"
      hint="Punkte, Einsätze und Minuten der laufenden Saison"
    >
      <div className="flex flex-col gap-2.5">
        <MirrorRow
          label="Punkte"
          values={[seasons[0].totalPoints, seasons[1].totalPoints]}
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="⌀ Einsatz"
          values={[round(seasons[0].average), round(seasons[1].average)]}
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="Einsätze"
          values={[seasons[0].appearances, seasons[1].appearances]}
          tone={SIDE_COLOR}
          note={[
            `${String(seasons[0].starts)} in der Startelf`,
            `${String(seasons[1].starts)} in der Startelf`,
          ]}
        />
        <MirrorRow
          label="Minuten"
          values={[seasons[0].minutes, seasons[1].minutes]}
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="Pro 90 Min."
          values={[
            round(seasons[0].pointsPer90),
            round(seasons[1].pointsPer90),
          ]}
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="Startelf-Quote"
          values={[seasons[0].startShare, seasons[1].startShare]}
          format={percent}
          tone={SIDE_COLOR}
          note={[
            `von ${String(seasons[0].possible)} Spieltagen`,
            `von ${String(seasons[1].possible)} Spieltagen`,
          ]}
        />
      </div>
    </CompareCard>
  )
}

/* -------------------------------------------------------------------------- */
/* Form                                                                       */
/* -------------------------------------------------------------------------- */

const TREND_ICON = {
  up: TrendingUp,
  down: TrendingDown,
  flat: Minus,
  unknown: Minus,
} as const

const TREND_CLASS = {
  up: 'text-positive',
  down: 'text-negative',
  flat: 'text-faint',
  unknown: 'text-faint',
} as const

const TREND_LABEL = {
  up: 'über dem Saisonschnitt',
  down: 'unter dem Saisonschnitt',
  flat: 'auf Saisonniveau',
  unknown: 'kein Vergleich möglich',
} as const

/**
 * **The last five matchdays as two aligned strips.**
 *
 * The columns are matchday *numbers*, picked for both players at once — see
 * [`recentMatchdays`](../../lib/playerCompare/form.ts) — so column three is
 * the same weekend on both strips even when one club has a match in hand.
 * Without that the two rows would merely be the same length, which is worse
 * than useless: it looks aligned and is not.
 *
 * The colours are the app's own points ramp, the same five bands a match row
 * on a [player's page](../player/PlayerMatchRow.tsx) uses, so a reader who has
 * learned that 300 is gold meets no second scale here. A matchday he did not
 * play is an **empty** cell, not a nought — the difference between an injury
 * and a disaster.
 */
export function FormCard({
  forms,
  days,
  seasonAverages,
}: {
  forms: Pair<FormSummary>
  /** The matchday numbers the strips cover, ascending. */
  days: number[]
  seasonAverages: Pair<number | undefined>
}) {
  if (days.length === 0) return null
  if (forms[0].appearances === 0 && forms[1].appearances === 0) return null

  return (
    <CompareCard
      title="Form"
      hint={`Die letzten ${String(days.length)} Spieltage — beide auf derselben Achse`}
    >
      <div className="flex flex-col gap-2">
        {([0, 1] as const).map((side) => (
          <Strip
            key={side}
            form={forms[side]}
            days={days}
            seasonAverage={seasonAverages[side]}
            side={side}
          />
        ))}
      </div>

      <div className="mt-3">
        <MirrorRow
          label="⌀ letzte 5"
          values={[round(forms[0].average), round(forms[1].average)]}
          tone={SIDE_COLOR}
          note={[
            `Saison ${formatPoints(round(seasonAverages[0]))}`,
            `Saison ${formatPoints(round(seasonAverages[1]))}`,
          ]}
        />
      </div>
    </CompareCard>
  )
}

function Strip({
  form,
  days,
  seasonAverage,
  side,
}: {
  form: FormSummary
  days: number[]
  seasonAverage: number | undefined
  side: 0 | 1
}) {
  const Trend = TREND_ICON[form.trend]

  return (
    <div className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className="h-5 w-1 shrink-0 rounded-full"
        style={{ backgroundColor: SIDE_COLOR[side] }}
      />

      <ol className="flex min-w-0 flex-1 gap-1">
        {days.map((day, index) => {
          const value = form.points[index]
          return (
            <li
              key={day}
              title={
                value === undefined
                  ? `${String(day)}. Spieltag: kein Einsatz`
                  : `${String(day)}. Spieltag: ${formatPoints(value)} Punkte`
              }
              className={cn(
                'nums flex h-7 min-w-0 flex-1 items-center justify-center rounded-md border text-[0.6875rem] font-semibold',
                value === undefined
                  ? 'border-dashed border-line text-faint'
                  : 'border-line bg-surface-2/50',
              )}
              style={
                value === undefined
                  ? undefined
                  : { color: pointsColor(value, PLAYER_POINTS_BANDS) }
              }
            >
              {value === undefined ? '–' : formatPoints(value)}
            </li>
          )
        })}
      </ol>

      <span
        title={TREND_LABEL[form.trend]}
        aria-label={TREND_LABEL[form.trend]}
        className={cn('shrink-0', TREND_CLASS[form.trend])}
      >
        <Trend size={14} aria-hidden="true" />
      </span>

      <span className="sr-only">
        {seasonAverage === undefined
          ? ''
          : `Saisonschnitt ${formatPoints(round(seasonAverage))}`}
      </span>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Konstanz                                                                   */
/* -------------------------------------------------------------------------- */

const KIND_LABEL = {
  steady: 'liefert gleichmäßig',
  swingy: 'schwankt stark',
} as const

/**
 * **Is he the same player every week?**
 *
 * Two players on the same average are not the same signing — one turns in 90
 * every week, the other alternates 300 with a blank — and nothing else on the
 * page separates them. The spread is a standard deviation over his
 * appearances; the one-word reading under it is that spread relative to his
 * own average, which is the only form of the question that survives comparing
 * a defender with a striker. See
 * [`consistency.ts`](../../lib/playerCompare/consistency.ts).
 */
export function ConsistencyCard({
  summaries,
}: {
  summaries: Pair<ConsistencySummary>
}) {
  if (summaries[0].appearances === 0 && summaries[1].appearances === 0) {
    return null
  }

  return (
    <CompareCard
      title="Konstanz"
      hint="Bestes und schlechtestes Spiel, Median und Streuung"
    >
      <div className="flex flex-col gap-2.5">
        <MirrorRow
          label="Bestes"
          values={[summaries[0].best?.points, summaries[1].best?.points]}
          tone={SIDE_COLOR}
          note={[
            matchday(summaries[0].best?.day),
            matchday(summaries[1].best?.day),
          ]}
        />
        <MirrorRow
          label="Schlechtestes"
          values={[summaries[0].worst?.points, summaries[1].worst?.points]}
          tone={SIDE_COLOR}
          note={[
            matchday(summaries[0].worst?.day),
            matchday(summaries[1].worst?.day),
          ]}
        />
        <MirrorRow
          label="Median"
          values={[round(summaries[0].median), round(summaries[1].median)]}
          tone={SIDE_COLOR}
        />
        {/* Less spread is the better answer to *can I rely on him*, so the row
            marks the smaller figure — the rule every `lowerIsBetter` row on
            this page follows. */}
        <MirrorRow
          label="Streuung"
          values={[round(summaries[0].spread), round(summaries[1].spread)]}
          lowerIsBetter
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="Über 100"
          values={[summaries[0].strongShare, summaries[1].strongShare]}
          format={percent}
          tone={SIDE_COLOR}
          note={[
            `${String(summaries[0].strong)} Spiele`,
            `${String(summaries[1].strong)} Spiele`,
          ]}
        />
        <MirrorRow
          label="Null oder weniger"
          values={[summaries[0].weakShare, summaries[1].weakShare]}
          format={percent}
          lowerIsBetter
          tone={SIDE_COLOR}
          note={[
            `${String(summaries[0].weak)} Spiele`,
            `${String(summaries[1].weak)} Spiele`,
          ]}
        />
      </div>

      {(summaries[0].kind !== undefined || summaries[1].kind !== undefined) && (
        <p className="mt-2.5 text-[0.6875rem] text-muted">
          {([0, 1] as const)
            .map((side) =>
              summaries[side].kind === undefined
                ? undefined
                : `${side === 0 ? 'Links' : 'Rechts'} ${KIND_LABEL[summaries[side].kind]}`,
            )
            .filter((line) => line !== undefined)
            .join(' · ')}
        </p>
      )}
    </CompareCard>
  )
}

/* -------------------------------------------------------------------------- */
/* Shared spellings                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Whole points, or `undefined`.
 *
 * Every points figure in this app is an integer — the scale the game itself
 * uses — so an average of 102.4 is printed as 102 rather than carrying a
 * decimal the reader has no use for.
 */
function round(value: number | undefined): number | undefined {
  return value === undefined ? undefined : Math.round(value)
}

/** A `0…1` share as a whole percentage. */
function percent(value: number | undefined): string {
  if (value === undefined) return '–'
  return `${String(Math.round(value * 100))} %`
}

/** `12. ST`, or nothing at all. */
function matchday(day: number | undefined): string | undefined {
  return day === undefined ? undefined : `${String(day)}. ST`
}
