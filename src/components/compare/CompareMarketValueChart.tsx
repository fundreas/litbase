import { useId, useState } from 'react'

import { SIDE_COLOR } from '@/components/compare/sides'
import { cn } from '@/lib/cn'
import { moneyShort, weekdayDate } from '@/lib/format'
import type { ComparePoint, Pair } from '@/lib/playerCompare/types'

/** Drawing space. Arbitrary — the SVG is stretched to whatever box it gets. */
const VIEW = { width: 100, height: 100 } as const

/** Fraction of the vertical range left empty above and below the lines. */
const PADDING = 0.08

/**
 * **Two market values on one chart** — the sibling of
 * [`MarketValueChart`](../player/MarketValueChart.tsx), built rather than
 * extended.
 *
 * The single-series chart colours its line by direction, green for a year that
 * ended up and red for one that ended down. That is exactly the wrong rule
 * here: on a comparison the colour has to say *which player*, and a chart
 * where the line's meaning changes depending on how the year went is a chart
 * nobody can read a legend for. Everything else — the stretched viewBox, the
 * non-scaling stroke, the labels as HTML outside the SVG, the pointer readout
 * — is the same technique for the same reasons, which are written out there.
 *
 * The data behind it is [`series.ts`](../../lib/playerCompare/series.ts): both
 * histories on one date axis, forward-filled, and optionally rebased to 100 so
 * a 5 M defender and a 40 M striker can be compared on their **moves** rather
 * than on their heights.
 */
export function CompareMarketValueChart({
  points,
  names,
  isIndexed,
}: {
  /** Both series on one axis — see `alignSeries`. */
  points: ComparePoint[]
  /** For the readout and the accessible description. */
  names: Pair<string>
  /** Drawn as an index on 100 rather than in euros. */
  isIndexed: boolean
}) {
  const gradientId = useId()
  const [activeIndex, setActiveIndex] = useState<number | undefined>(undefined)

  const shape = plot(points)
  const first = points[0]
  const last = points[points.length - 1]

  if (shape === undefined || first === undefined || last === undefined) {
    return (
      <div className="flex h-44 items-center justify-center rounded-card border border-line bg-surface text-xs text-faint">
        Zu wenige Daten für einen Verlauf
      </div>
    )
  }

  const active = activeIndex === undefined ? undefined : points[activeIndex]

  /** Nearest date to where the pointer is, as a fraction of the width. */
  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0) return
    const ratio = (event.clientX - box.left) / box.width
    const index = Math.round(ratio * (points.length - 1))
    setActiveIndex(Math.min(Math.max(index, 0), points.length - 1))
  }

  const spell = (value: number | undefined) =>
    value === undefined
      ? '–'
      : isIndexed
        ? `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 }).format(value)}`
        : moneyShort(value)

  return (
    <div className="flex flex-col gap-1">
      <div
        className="relative h-44 w-full touch-pan-y overflow-hidden rounded-card border border-line bg-surface"
        role="img"
        aria-label={`Marktwertverlauf von ${weekdayDate(first.date)} bis ${weekdayDate(last.date)}: ${names[0]} ${spell(last.values[0])}, ${names[1]} ${spell(last.values[1])}`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => {
          setActiveIndex(undefined)
        }}
      >
        <svg
          viewBox={`0 0 ${String(VIEW.width)} ${String(VIEW.height)}`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SIDE_COLOR[0]} stopOpacity="0.18" />
              <stop offset="100%" stopColor={SIDE_COLOR[0]} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Quarter gridlines, unlabelled — the two figures that matter are
              in the readout, and an axis is more than this box can hold. */}
          {[0.25, 0.5, 0.75].map((fraction) => (
            <line
              key={fraction}
              x1="0"
              x2={VIEW.width}
              y1={VIEW.height * fraction}
              y2={VIEW.height * fraction}
              stroke="var(--color-line)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {/* Only A gets a filled area. Two overlapping fills turn the lower
              half of the chart into a third colour that means nothing. */}
          {shape.area[0] !== undefined && (
            <path d={shape.area[0]} fill={`url(#${gradientId})`} />
          )}

          {([0, 1] as const).map((side) =>
            shape.line[side] === undefined ? null : (
              <path
                key={side}
                d={shape.line[side]}
                fill="none"
                stroke={SIDE_COLOR[side]}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            ),
          )}

          {activeIndex !== undefined && (
            <line
              x1={xOf(activeIndex, points.length)}
              x2={xOf(activeIndex, points.length)}
              y1="0"
              y2={VIEW.height}
              stroke="var(--color-ink)"
              strokeWidth="1"
              strokeOpacity="0.45"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {active === undefined ? (
          <>
            <Label className="top-1.5 right-2">{spell(shape.max)}</Label>
            <Label className="right-2 bottom-1.5">{spell(shape.min)}</Label>
          </>
        ) : (
          <div
            className={cn(
              'pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2',
              'rounded-lg border border-line bg-canvas/95 px-2 py-1 text-center shadow-raise',
            )}
          >
            <div className="nums flex items-center gap-2 text-xs font-semibold">
              {([0, 1] as const).map((side) => (
                <span key={side} className="flex items-center gap-1">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: SIDE_COLOR[side] }}
                  />
                  <span className="text-ink">{spell(active.values[side])}</span>
                </span>
              ))}
            </div>
            <div className="nums text-[0.625rem] text-muted">
              {weekdayDate(active.date)}
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-between px-1 text-[0.625rem] text-faint">
        <span>{weekdayDate(first.date)}</span>
        <span>{weekdayDate(last.date)}</span>
      </div>
    </div>
  )
}

/** Where a date sits across the drawing space. */
function xOf(index: number, count: number): number {
  return count <= 1 ? 0 : (index / (count - 1)) * VIEW.width
}

interface Plot {
  /** `d` per side, or `undefined` for a side with nothing to draw. */
  line: Pair<string | undefined>
  /** `d` for the filled area under side A. */
  area: Pair<string | undefined>
  min: number
  max: number
}

/**
 * Both series into two paths on **one shared vertical scale**.
 *
 * Shared on purpose, in both modes: two series each scaled to their own range
 * would draw two lines that cross and touch at points that mean nothing, which
 * is the one thing a two-series chart must not do. In euros that makes the
 * cheaper player a flat line near the floor — which is the truth, and why the
 * index toggle exists.
 */
function plot(points: ComparePoint[]): Plot | undefined {
  if (points.length < 2) return undefined

  const values = points.flatMap((point) =>
    point.values.filter((value): value is number => value !== undefined),
  )
  if (values.length === 0) return undefined

  const min = Math.min(...values)
  const max = Math.max(...values)
  // A flat series has no range to scale into; give it one so it draws as a
  // line through the middle rather than dividing by zero.
  const span = max - min || Math.max(max, 1)
  const top = max + span * PADDING
  const bottom = min - span * PADDING

  const yOf = (value: number) =>
    VIEW.height - ((value - bottom) / (top - bottom)) * VIEW.height

  const paths = ([0, 1] as const).map((side) => {
    let line: string | undefined
    let firstX: number | undefined
    let lastX: number | undefined
    let lastY: number | undefined

    for (const [index, point] of points.entries()) {
      const value = point.values[side]
      if (value === undefined) continue
      const x = xOf(index, points.length)
      const y = yOf(value)
      // The first point a side has starts its path; a later gap cannot occur
      // — `alignSeries` carries the standing value forward once a side has
      // begun — so one `M` is enough.
      line =
        line === undefined
          ? `M${fix(x)} ${fix(y)}`
          : `${line} L${fix(x)} ${fix(y)}`
      firstX ??= x
      lastX = x
      lastY = y
    }

    const area =
      line === undefined ||
      firstX === undefined ||
      lastX === undefined ||
      lastY === undefined
        ? undefined
        : `${line} L${fix(lastX)} ${String(VIEW.height)} L${fix(firstX)} ${String(VIEW.height)} Z`

    return { line, area }
  })

  return {
    line: [paths[0]?.line, paths[1]?.line],
    area: [paths[0]?.area, paths[1]?.area],
    min,
    max,
  }
}

function fix(value: number): string {
  return value.toFixed(3)
}

function Label({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'nums pointer-events-none absolute rounded bg-canvas/70 px-1 text-[0.625rem] text-faint',
        className,
      )}
    >
      {children}
    </span>
  )
}
