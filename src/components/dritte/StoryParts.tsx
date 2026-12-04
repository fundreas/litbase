import { ExportAvatar } from '@/components/dritte/ExportAvatar'
import { useExportImages } from '@/components/dritte/exportImages'
import { useCountUp } from '@/components/matchday/useCountUp'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import type { Face, Figure } from '@/lib/dritteHalbzeit/types'
import { delta, money, placement, points as fmtPoints } from '@/lib/format'

/**
 * The pieces every page of the
 * [report](../../../docs/pages/dritte-halbzeit.md) is assembled from — the
 * figure, a face, a row, a tally.
 *
 * They all read their colours out of `--dh-*`, which the page element sets
 * through `data-dh-tone` (see [`index.css`](../../index.css)). So a part never
 * knows which field it is standing on, and a new field is four lines of CSS
 * rather than a prop threaded through five components.
 */

/** How long the big number takes to arrive. One count per page, no more. */
const COUNT_MS = 620

/** A figure, spelled the way its format says. */
function figureText(figure: Figure, value: number): string {
  switch (figure.format) {
    case 'points':
      return fmtPoints(value)
    case 'money':
      return money(value)
    case 'moneyDelta':
      return `${value >= 0 ? '+' : '−'}${money(Math.abs(value))}`
    case 'placement':
      return placement(value)
    case 'signed':
      return delta(value)
    case 'plain':
      return String(value)
  }
}

/**
 * **The one thing on the page you cannot miss.**
 *
 * Set at a quarter of the viewport's width, weight 900, tracking pulled in
 * hard — at that size the default letter spacing reads as a gap between
 * digits rather than as a number. Tabular figures, so a counting number does
 * not jitter its own width as it climbs.
 */
export function BigFigure({
  figure,
  size = 'lg',
}: {
  figure: Figure
  size?: 'lg' | 'md'
}) {
  const counting = useCountUp(figure.value, {
    animate: figure.animate === true,
    durationMs: COUNT_MS,
  })
  const shown = counting.shown ?? figure.value

  return (
    <div className="min-w-0">
      <div
        className={cn(
          'nums font-black tracking-[-0.045em] tabular-nums',
          size === 'lg' ? 'leading-[0.86]' : 'leading-[0.9]',
        )}
        style={{
          color: 'var(--dh-ink)',
          fontSize:
            size === 'lg'
              ? 'var(--dh-figure-size)'
              : 'var(--dh-figure-size-md)',
        }}
      >
        {figureText(figure, shown)}
      </div>
      {figure.caption !== undefined && (
        <div
          className="mt-2 text-sm font-medium"
          style={{ color: 'var(--dh-dim)' }}
        >
          {figure.caption}
        </div>
      )}
    </div>
  )
}

/** A manager's avatar or a club's crest, with the name beside it. */
export function FaceBlock({
  face,
  size = 48,
  align = 'left',
}: {
  face: Face
  size?: number
  align?: 'left' | 'center'
}) {
  const exportImages = useExportImages()

  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-3',
        align === 'center' && 'flex-col gap-2 text-center',
      )}
    >
      <span
        className="shrink-0 rounded-full"
        style={{
          boxShadow:
            face.isViewer === true
              ? '0 0 0 2px var(--dh-accent)'
              : '0 0 0 1px var(--dh-line)',
        }}
      >
        {/* On screen, the app's avatar: it loads straight from the CDN and
            falls back to initials by itself. In the
            [exported card](./exportImages.ts) the image was already fetched
            and the fallback already decided, because a snapshot cannot wait
            for an `error` event. */}
        {exportImages === null ? (
          <Avatar
            src={face.image}
            name={face.name}
            size={size}
            square={face.square === true}
          />
        ) : (
          <ExportAvatar
            src={face.image}
            name={face.name}
            size={size}
            square={face.square === true}
            images={exportImages}
          />
        )}
      </span>
      <span className="min-w-0">
        <span
          className="block truncate text-base font-bold"
          style={{ color: 'var(--dh-ink)' }}
        >
          {face.name}
        </span>
        {face.sub !== undefined && face.sub !== '' && (
          <span
            className="block truncate text-xs"
            style={{ color: 'var(--dh-dim)' }}
          >
            {face.sub}
          </span>
        )}
      </span>
    </div>
  )
}

/**
 * One row of a ranking: face, value, and a rule that runs as far as the row's
 * share of the biggest value.
 *
 * The rule is **under** the row rather than behind it — a chalk line on a pub
 * table, which is where this report is set. A tinted bar behind the text is
 * the other way to draw the same number and it costs the row's legibility on
 * the one field that is light.
 */
export function StoryRow({
  face,
  value,
  secondary,
  bar,
  isViewer = false,
  tone,
}: {
  face: Face
  value: string
  secondary?: string
  bar?: number
  isViewer?: boolean
  tone?: 'positive' | 'negative'
}) {
  return (
    <li className="py-2">
      <div className="flex items-center gap-3">
        <FaceBlock face={{ ...face, isViewer }} size={36} />
        <span className="ml-auto shrink-0 text-right">
          <span
            className="nums block text-base font-bold"
            style={{
              color:
                tone === 'positive'
                  ? 'var(--dh-win)'
                  : tone === 'negative'
                    ? 'var(--dh-loss)'
                    : 'var(--dh-ink)',
            }}
          >
            {value}
          </span>
          {secondary !== undefined && (
            <span
              className="nums block text-xs"
              style={{ color: 'var(--dh-dim)' }}
            >
              {secondary}
            </span>
          )}
        </span>
      </div>
      {bar !== undefined && (
        <div
          className="mt-1.5 h-px w-full"
          style={{ backgroundColor: 'var(--dh-line)' }}
        >
          <div
            className="h-px"
            style={{
              width: `${String(Math.round(bar * 100))}%`,
              backgroundColor: isViewer ? 'var(--dh-accent)' : 'var(--dh-ink)',
            }}
          />
        </div>
      )}
    </li>
  )
}

/** A labelled value, as the stat pages list them. */
export function StoryLine({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'positive' | 'negative'
}) {
  return (
    <li
      className="flex items-baseline justify-between gap-4 border-t py-2"
      style={{ borderColor: 'var(--dh-line)' }}
    >
      <span className="min-w-0 text-sm" style={{ color: 'var(--dh-dim)' }}>
        {label}
      </span>
      <span
        className="nums shrink-0 text-sm font-bold"
        style={{
          color:
            tone === 'positive'
              ? 'var(--dh-win)'
              : tone === 'negative'
                ? 'var(--dh-loss)'
                : 'var(--dh-ink)',
        }}
      >
        {value}
      </span>
    </li>
  )
}

/* -------------------------------------------------------------------------- */

/** One stroke of the tally is this tall and this far from the next. */
const STROKE_H = 22
const STROKE_GAP = 6
const GROUP_GAP = 12

/**
 * **A count, drawn the way a count is kept at a pub table** — four uprights
 * and a stroke through them.
 *
 * It is the report's one borrowed object, and it earns its place twice: a
 * *Strichliste* is literally how a German table keeps score of rounds, and it
 * reads at a glance the way a bar chart of six categories does not — five is
 * one block, eleven is two blocks and one stroke, and nobody has to find an
 * axis.
 *
 * Above {@link TALLY_LIMIT} it gives up and prints the number: forty strokes
 * is no longer a count, it is a texture. Lost balls get there most weekends.
 */
const TALLY_LIMIT = 25

export function Tally({ count }: { count: number }) {
  if (count > TALLY_LIMIT) {
    return (
      <span
        className="nums text-2xl font-black tracking-tight"
        style={{ color: 'var(--dh-ink)' }}
      >
        {count}
      </span>
    )
  }

  const full = Math.floor(count / 5)
  const rest = count % 5
  const groups = [
    ...Array.from({ length: full }, () => 5),
    ...(rest > 0 ? [rest] : []),
  ]

  return (
    <span
      role="img"
      aria-label={`${String(count)}`}
      className="flex flex-wrap items-end"
      style={{ gap: `${String(GROUP_GAP)}px` }}
    >
      {groups.map((size, index) => (
        <TallyGroupMark key={index} size={size} />
      ))}
    </span>
  )
}

function TallyGroupMark({ size }: { size: number }) {
  const uprights = Math.min(size, 4)
  const width = uprights * STROKE_GAP + 2

  return (
    <svg
      width={width + (size === 5 ? 4 : 0)}
      height={STROKE_H}
      viewBox={`0 0 ${String(width + 4)} ${String(STROKE_H)}`}
      aria-hidden="true"
      style={{ overflow: 'visible' }}
    >
      {Array.from({ length: uprights }, (_unused, index) => (
        <line
          key={index}
          x1={2 + index * STROKE_GAP}
          y1={1}
          x2={2 + index * STROKE_GAP}
          y2={STROKE_H - 1}
          stroke="var(--dh-ink)"
          strokeWidth={2}
          strokeLinecap="round"
        />
      ))}
      {size === 5 && (
        <line
          x1={-1}
          y1={STROKE_H - 3}
          x2={width + 2}
          y2={3}
          stroke="var(--dh-accent)"
          strokeWidth={2}
          strokeLinecap="round"
        />
      )}
    </svg>
  )
}
