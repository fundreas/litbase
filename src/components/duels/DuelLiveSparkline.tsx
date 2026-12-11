import { useId } from 'react'

import type { ScorePoint } from '@/lib/duelLive/types'
import { cn } from '@/lib/cn'
import { delta } from '@/lib/format'

const WIDTH = 300
const HEIGHT = 48

/**
 * **The matchday's momentum**: the gap between the two managers — the first
 * minus the second — after every entry of the log, oldest on the left.
 *
 * Above the middle line the first manager is ahead, below it the second, and
 * each half is washed in its side's colour so the shape reads as *who was on
 * top, and for how long* without an axis. The scale is symmetric about zero,
 * so a lead of 40 looks the same size for either side.
 *
 * The x-axis is **entries, not minutes**: `ei` order spans several matches at
 * once on a Saturday, and there is no shared minute to plot against. A busy
 * stretch is wide, a quiet one narrow — which is the momentum, honestly drawn.
 *
 * Dots mark the highlights (goals, cards, saved and missed penalties), each
 * with the row it stands for as a tooltip. Inline SVG and no chart library;
 * the line is stretched to the width, the dots are HTML so they stay round.
 */
export function DuelLiveSparkline({
  series,
  names,
  colors,
  labelBySeq,
}: {
  /** Oldest first, with at least the baseline. */
  series: ScorePoint[]
  /** The two managers, for the two halves' labels. */
  names: [string, string]
  /** A fill class per side — the viewer's is the accent. */
  colors: [string, string]
  /** What a highlight dot says on hover. */
  labelBySeq: Map<number, string>
}) {
  const clipId = useId()
  if (series.length < 2) return null

  const gaps = series.map(
    (point) => (point.score[0] ?? 0) - (point.score[1] ?? 0),
  )
  const extent = Math.max(1, ...gaps.map((gap) => Math.abs(gap)))
  const x = (index: number) => (index / (series.length - 1)) * WIDTH
  const y = (gap: number) => HEIGHT / 2 - (gap / extent) * (HEIGHT / 2 - 2)

  const line = gaps
    .map((gap, index) => `${x(index).toFixed(1)},${y(gap).toFixed(1)}`)
    .join(' ')
  const area = `0,${String(HEIGHT / 2)} ${line} ${String(WIDTH)},${String(HEIGHT / 2)}`
  const last = gaps.at(-1) ?? 0

  return (
    <figure className="relative">
      <figcaption className="sr-only">
        Punkteabstand über den Spieltag: zuletzt{' '}
        {last === 0
          ? 'gleichauf'
          : `${last > 0 ? names[0] : names[1]} ${String(Math.abs(last))} vorn`}
        .
      </figcaption>
      <div className="relative h-12">
        <svg
          viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          <defs>
            <clipPath id={`${clipId}-top`}>
              <rect x="0" y="0" width={WIDTH} height={HEIGHT / 2} />
            </clipPath>
            <clipPath id={`${clipId}-bottom`}>
              <rect x="0" y={HEIGHT / 2} width={WIDTH} height={HEIGHT / 2} />
            </clipPath>
          </defs>
          <polygon
            points={area}
            clipPath={`url(#${clipId}-top)`}
            className={cn('opacity-20', colors[0])}
          />
          <polygon
            points={area}
            clipPath={`url(#${clipId}-bottom)`}
            className={cn('opacity-20', colors[1])}
          />
          <line
            x1="0"
            x2={WIDTH}
            y1={HEIGHT / 2}
            y2={HEIGHT / 2}
            vectorEffect="non-scaling-stroke"
            className="stroke-line"
            strokeWidth="1"
          />
          <polyline
            points={line}
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeWidth="2"
            strokeLinejoin="round"
            className="stroke-ink"
          />
        </svg>

        {series.map((point, index) =>
          point.isHighlight ? (
            <span
              key={point.seq}
              title={labelBySeq.get(point.seq)}
              className="absolute size-2 -translate-1/2 rounded-full bg-ink ring-2 ring-canvas"
              style={{
                left: `${String((x(index) / WIDTH) * 100)}%`,
                top: `${String((y(gaps[index] ?? 0) / HEIGHT) * 100)}%`,
              }}
            />
          ) : null,
        )}
      </div>
      <div className="mt-0.5 flex justify-between text-[0.625rem] text-faint">
        <span className="truncate">
          {names[0]} vorn ↑ · zuletzt {delta(last)}
        </span>
        <span className="truncate">↓ {names[1]} vorn</span>
      </div>
    </figure>
  )
}
