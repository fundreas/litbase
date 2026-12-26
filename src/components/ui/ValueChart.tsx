import { useId, useState } from 'react'

import { cn } from '@/lib/cn'
import { moneyShort, moneyDeltaShort } from '@/lib/format'

/** Drawing space. Arbitrary — the SVG is stretched to whatever box it gets. */
const VIEW = { width: 100, height: 100 } as const

/**
 * Fraction of the vertical range left empty above and below the line.
 *
 * Without it a series that only ever rises is drawn flush against the top edge
 * and reads as clipped.
 */
const PADDING = 0.08

/** One reading on the line. */
export interface ValuePoint {
  value: number
  /** What the reading is *of* — a date, a matchday. Read out and on the axis. */
  label: string
  /** Change against the reading before it. */
  change?: number
}

/**
 * A fixed scale, for a figure that has ends of its own.
 *
 * `top` may be the **smaller** number: a placement is drawn with first place
 * at the top, so the line climbs when the manager does.
 */
export interface ValueRange {
  top: number
  bottom: number
  /** The values that get a gridline. */
  grid: number[]
}

/** As {@link PADDING}, under a fixed scale: room for the labels at both ends. */
const RANGE_PADDING = 0.18

interface Plot {
  /** `d` for the line. */
  line: string
  /** `d` for the filled area under it. */
  area: string
  /** Where each reading sits, so the readout can snap to one. */
  positions: Array<{ x: number; y: number }>
  /** The values the two corner labels name. */
  high: number
  low: number
  /** Heights of the gridlines. */
  grid: number[]
}

function plot(points: ValuePoint[], range?: ValueRange): Plot | undefined {
  if (points.length < 2) return undefined

  const values = points.map((point) => point.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  // A flat series has no range to scale into; give it one so it draws as a
  // line through the middle rather than dividing by zero.
  const span = max - min || Math.max(max, 1)
  const high = range?.top ?? max
  const low = range?.bottom ?? min
  // Signed, so a scale that runs downwards is padded outwards as well.
  const padding =
    range === undefined ? span * PADDING : (high - low) * RANGE_PADDING
  const top = high + padding
  const bottom = low - padding
  const heightOf = (value: number) =>
    VIEW.height - ((value - bottom) / (top - bottom)) * VIEW.height

  const positions = points.map((point, index) => ({
    x: (index / (points.length - 1)) * VIEW.width,
    y: heightOf(point.value),
  }))

  const line = positions
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'}${point.x.toFixed(3)} ${point.y.toFixed(3)}`,
    )
    .join(' ')

  const first = positions[0]
  const last = positions[positions.length - 1]
  const area =
    first === undefined || last === undefined
      ? line
      : `${line} L${last.x.toFixed(3)} ${VIEW.height} L${first.x.toFixed(3)} ${VIEW.height} Z`

  return {
    line,
    area,
    positions,
    high,
    low,
    grid:
      range?.grid.map(heightOf) ??
      [0.25, 0.5, 0.75].map((fraction) => VIEW.height * fraction),
  }
}

/**
 * One figure over time — a player's market value by the day, a manager's team
 * value or league position by the matchday. Money unless `format` says
 * otherwise, scaled to its own high and low unless `range` does.
 *
 * Readings are spaced evenly, in the order given: the axis is *days* or
 * *matchdays*, whichever the caller labels them as.
 *
 * Inline SVG rather than a charting library: this is one series of at most 365
 * points with no axes to speak of, and the smallest library that draws it is
 * larger than the rest of the page. It also means the line can reference the
 * app's own theme tokens instead of a second palette.
 *
 * **The line is drawn in a stretched SVG and every label is HTML.** The path
 * lives in a `preserveAspectRatio="none"` viewBox so it fills any width
 * without arithmetic; `vectorEffect="non-scaling-stroke"` keeps the stroke an
 * even weight despite that stretch. Text cannot survive the same treatment —
 * it would be squashed horizontally — so the labels sit outside the SVG,
 * positioned as a percentage of the same box.
 *
 * Touching or hovering the chart reads out the nearest point. There is no separate
 * "tap to inspect" affordance because the whole plot is the target.
 */
export function ValueChart({
  points,
  title,
  range,
  format = moneyShort,
  formatChange = moneyDeltaShort,
  isEmbedded = false,
  active: activeProp,
}: {
  points: ValuePoint[]
  /** What the line is, for the accessible name: *Marktwertverlauf*. */
  title: string
  range?: ValueRange
  format?: (value: number) => string
  /** `change` spelled out. Positive is always the good direction. */
  formatChange?: (change: number) => string
  /**
   * Drawn as part of a card that also lists the readings: no frame of its own,
   * and a dot on every reading so each has its row.
   */
  isEmbedded?: boolean
  /** Which reading is picked out, when something beside the chart shares it. */
  active?: {
    index: number | undefined
    onChange: (index: number | undefined) => void
  }
}) {
  const gradientId = useId()
  const [ownIndex, setOwnIndex] = useState<number | undefined>(undefined)
  const activeIndex = activeProp === undefined ? ownIndex : activeProp.index
  const setActiveIndex = activeProp?.onChange ?? setOwnIndex

  const shape = plot(points, range)
  const first = points[0]
  const last = points[points.length - 1]

  if (shape === undefined || first === undefined || last === undefined) {
    return (
      <div
        className={cn(
          'flex h-44 items-center justify-center text-xs text-faint',
          !isEmbedded && 'rounded-card border border-line bg-surface',
        )}
      >
        Zu wenige Daten für einen Verlauf
      </div>
    )
  }

  // By height rather than by value: under a scale that runs downwards, the
  // smaller number is the better one.
  const heights = shape.positions.map((position) => position.y)
  const isUp = (heights.at(-1) ?? 0) <= (heights[0] ?? 0)
  const stroke = isUp ? 'var(--color-positive)' : 'var(--color-negative)'

  const active = activeIndex === undefined ? undefined : points[activeIndex]
  const activePoint =
    activeIndex === undefined ? undefined : shape.positions[activeIndex]

  /** The corner the line's extreme is *not* in, so the label never covers it. */
  const sideAwayFrom = (height: number) =>
    heights.indexOf(height) >= points.length / 2 ? 'left-2' : 'right-2'

  /** Nearest reading to where the pointer is, as a fraction of the width. */
  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0) return
    const ratio = (event.clientX - box.left) / box.width
    const index = Math.round(ratio * (points.length - 1))
    setActiveIndex(Math.min(Math.max(index, 0), points.length - 1))
  }

  return (
    <div className="flex flex-col gap-1">
      <div
        className={cn(
          'relative h-44 touch-pan-y',
          // Inset to the rows' own margin, which also leaves the first and the
          // last dot whole.
          isEmbedded
            ? 'mx-4'
            : 'w-full overflow-hidden rounded-card border border-line bg-surface',
        )}
        role="img"
        aria-label={`${title} von ${first.label} bis ${last.label}, ${format(first.value)} auf ${format(last.value)}`}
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
              <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Quarters, or the range's own. Unlabelled on purpose — the numbers
              that matter are the high and the low, and those are called out. */}
          {shape.grid.map((height) => (
            <line
              key={height}
              x1="0"
              x2={VIEW.width}
              y1={height}
              y2={height}
              stroke="var(--color-line)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          <path d={shape.area} fill={`url(#${gradientId})`} />
          <path
            d={shape.line}
            fill="none"
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />

          {activePoint !== undefined && (
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1="0"
              y2={VIEW.height}
              stroke="var(--color-ink)"
              strokeWidth="1"
              strokeOpacity="0.45"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {isEmbedded &&
          shape.positions.map((position) => (
            <span
              key={position.x}
              className="pointer-events-none absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left: `${String(position.x)}%`,
                top: `${String(position.y)}%`,
                background: stroke,
              }}
            />
          ))}

        {/* The marker is HTML, not an SVG circle: a circle in a stretched
            viewBox comes out an ellipse. */}
        {activePoint !== undefined && (
          <span
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas"
            style={{
              left: `${String(activePoint.x)}%`,
              top: `${String(activePoint.y)}%`,
              background: stroke,
            }}
          />
        )}

        {active === undefined ? (
          <>
            <Label
              className={cn('top-1.5', sideAwayFrom(Math.min(...heights)))}
            >
              {format(shape.high)}
            </Label>
            <Label
              className={cn('bottom-1.5', sideAwayFrom(Math.max(...heights)))}
            >
              {format(shape.low)}
            </Label>
          </>
        ) : (
          <div
            className={cn(
              'pointer-events-none absolute top-1.5',
              // Embedded, the marker has a row to be matched with, so the
              // readout keeps to the other half and never sits on it.
              !isEmbedded
                ? 'left-1/2 -translate-x-1/2'
                : (activePoint?.x ?? 0) >= VIEW.width / 2
                  ? 'left-2'
                  : 'right-2',
              'rounded-lg border border-line bg-canvas/95 px-2 py-1 text-center shadow-raise',
            )}
          >
            <div className="nums text-sm font-semibold text-ink">
              {format(active.value)}
            </div>
            <div className="nums text-[0.625rem] text-muted">
              {active.label}
              {active.change !== undefined && (
                <span
                  className={cn(
                    'ml-1 font-medium',
                    active.change > 0 && 'text-positive',
                    active.change < 0 && 'text-negative',
                  )}
                >
                  {formatChange(active.change)}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div
        className={cn(
          'flex justify-between text-[0.625rem] text-faint',
          isEmbedded ? 'px-4 pb-2' : 'px-1',
        )}
      >
        <span>{first.label}</span>
        <span>{last.label}</span>
      </div>
    </div>
  )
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
