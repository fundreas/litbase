import { ExportAvatar } from '@/components/dritte/ExportAvatar'
import { useExportImages } from '@/components/dritte/exportImages'
import { useCountUp } from '@/components/matchday/useCountUp'
import { Pitch } from '@/components/squad/Pitch'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import type { Face, Figure, LineupRow, LineupSlot } from '@/lib/story/types'
import { delta, moneyShort, placement, points as fmtPoints } from '@/lib/format'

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

/**
 * **The trailing column of a row that starts with a face** — the figure, and
 * whatever is said about it underneath.
 *
 * Three rules, and they only make sense together:
 *
 * 1. **It may shrink.** `shrink-0` was the bug: a column that cannot shrink is
 *    as wide as its widest child, so one long caption took the row and pushed
 *    the name under the avatar beside it.
 * 2. **It can never be narrower than the figure.** A flex item's floor is its
 *    *min-content* width; the figure carries `whitespace-nowrap`, so the
 *    column is always at least as wide as the number. Nothing clips a number.
 * 3. **It may not take more than three fifths of the row.** Past that a face
 *    is an avatar with a stump of a name after it, which is worse than a
 *    caption on three lines.
 *
 * What gives way, then, is the **name**, by truncating — and that is the one
 * thing in the row that survives being cut, because half a name still names
 * somebody.
 */
export const TRAILING = 'max-w-[60%]'

/**
 * **A line of prose under a figure**, wrapping rather than running on.
 *
 * `text-pretty` so a two-line caption does not leave one word alone on the
 * second, `leading-snug` so those two lines read as one block rather than as
 * two rows, and `break-words` as the backstop for the compound noun German
 * eventually produces that is wider than the column it is in.
 */
export const CAPTION = 'leading-snug text-pretty break-words'

/** A figure, spelled the way its format says. */
function figureText(figure: Figure, value: number): string {
  switch (figure.format) {
    case 'points':
      return fmtPoints(value)
    case 'money':
      return moneyShort(value)
    case 'moneyDelta':
      return `${value >= 0 ? '+' : '−'}${moneyShort(Math.abs(value))}`
    case 'placement':
      return placement(value)
    case 'signed':
      return delta(value)
    case 'plain':
      return String(value)
    case 'decimal':
      return value.toLocaleString('de-DE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
  }
}

/**
 * The count-up travels in whole numbers, so a ratio to two places is counted
 * in hundredths and brought back — otherwise it would jump `0 → 1 → 1,07`.
 */
function countScale(figure: Figure): number {
  return figure.format === 'decimal' ? 100 : 1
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
  const scale = countScale(figure)
  const counting = useCountUp(Math.round(figure.value * scale), {
    animate: figure.animate === true,
    durationMs: COUNT_MS,
  })
  const shown =
    counting.shown === undefined ? figure.value : counting.shown / scale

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

/** The picture of a face alone — on screen, or out of the export's map. */
export function FaceAvatar({ face, size }: { face: Face; size: number }) {
  const exportImages = useExportImages()
  return exportImages === null ? (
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
        <FaceAvatar face={face} size={size} />
      </span>
      <span className="min-w-0">
        {/* **A name truncates; a sentence wraps.** Half a name still names
            somebody — *Schlotterb…* is unmistakably Schlotterbeck — so it
            stays on one line and gives its width up first. The line under it
            is prose, and half a sentence says nothing, so it wraps instead,
            to two lines at most: past that it is a paragraph competing with
            the figure below. */}
        <span
          className="block truncate text-base font-bold"
          style={{ color: 'var(--dh-ink)' }}
        >
          {face.name}
        </span>
        {face.sub !== undefined && face.sub !== '' && (
          <span
            className="line-clamp-2 block text-xs leading-snug text-pretty"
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
 *
 * ## The caption wraps; nothing is pushed into the face
 *
 * The right-hand column used to be `shrink-0`, which is right for the figure
 * and wrong for the line under it: a column that cannot shrink is as wide as
 * its longest child, so *so lange war noch niemand dran* claimed two thirds of
 * the row in one line and shoved the name into the avatar.
 *
 * It shrinks now, and the three rules of {@link TRAILING} do the rest — the
 * figure still cannot be broken, because a flex item's floor is its
 * *min-content* width and a `whitespace-nowrap` number is exactly that. So the
 * column is never narrower than the number, the caption under it wraps inside
 * whatever is left, and the name gives up its width first by truncating, which
 * is the one thing on the row that survives being cut.
 */
export function StoryRow({
  face,
  value,
  secondary,
  bar,
  isViewer = false,
  tone,
  onOpen,
}: {
  face: Face
  value: string
  secondary?: string
  bar?: number
  isViewer?: boolean
  tone?: 'positive' | 'negative'
  /**
   * The row opens a page of its own. It is then a **real button**, and the
   * click stops at it: on a story page a click that bubbled on would also
   * turn the page, and opening a row and moving on would be one gesture.
   */
  onOpen?: () => void
}) {
  const body = (
    <>
      <div className="flex items-center gap-3">
        <FaceBlock face={{ ...face, isViewer }} size={36} />
        <span className={cn('ml-auto text-right', TRAILING)}>
          <span
            className="nums block text-base font-bold whitespace-nowrap"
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
              className={cn('nums block text-xs', CAPTION)}
              style={{ color: 'var(--dh-dim)' }}
            >
              {secondary}
            </span>
          )}
        </span>
        {onOpen !== undefined && (
          <span
            aria-hidden="true"
            className="-mr-1 shrink-0 text-lg leading-none"
            style={{ color: 'var(--dh-accent)' }}
          >
            ›
          </span>
        )}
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
    </>
  )

  if (onOpen === undefined) return <li className="py-2">{body}</li>

  return (
    <li>
      <button
        type="button"
        className="block w-full py-2 text-left transition-opacity hover:opacity-75"
        onClick={(event) => {
          event.stopPropagation()
          onOpen()
        }}
      >
        {body}
      </button>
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

/* -------------------------------------------------------------------------- */

/**
 * **An eleven in its formation** — the app's own [`Pitch`](../squad/Pitch.tsx)
 * with four plain rows on it, attack at the top.
 *
 * Not the squad page's sized pitch: that one measures its box with a
 * `ResizeObserver` to fit portraits and plates, and the exported copy of a
 * card is rendered off-screen for one frame, where there is nothing to
 * measure. Eleven faces in four rows fit a phone's width without any of it.
 *
 * The ink on the grass is fixed rather than the field's — the pitch is the
 * same dark green on every field, and `lager`'s dark ink would vanish on it.
 */
export function LineupPitch({
  formation,
  rows,
}: {
  formation: string
  rows: readonly LineupRow[]
}) {
  return (
    <Pitch className="min-h-0">
      <div className="flex flex-col gap-3 px-1 pt-7 pb-4">
        <span
          className="nums absolute top-2 left-3 text-xs font-black tracking-wide"
          style={{ color: 'oklch(1 0 0 / 0.85)' }}
        >
          {formation}
        </span>
        {rows.map((row) => (
          <div
            key={row.label}
            aria-label={row.label}
            className="flex justify-around gap-1"
          >
            {row.slots.map((slot) => (
              <PitchSlot key={slot.id} slot={slot} />
            ))}
          </div>
        ))}
      </div>
    </Pitch>
  )
}

/**
 * One man on the grass: face, surname, points. A slot with a `tag` — *Bank*,
 * a man who should have played — gets the accent ring and the tag under his
 * points, because he is what the page is about.
 */
function PitchSlot({ slot }: { slot: LineupSlot }) {
  const tagged = slot.tag !== undefined
  return (
    <div className="flex w-16 min-w-0 flex-col items-center gap-0.5 text-center">
      <span
        className="shrink-0 rounded-full"
        style={{
          boxShadow: tagged
            ? '0 0 0 2px var(--dh-accent)'
            : '0 0 0 1px oklch(1 0 0 / 0.35)',
        }}
      >
        <FaceAvatar face={slot.face} size={36} />
      </span>
      <span
        className="block w-full truncate text-[11px] leading-tight font-semibold"
        style={{ color: 'oklch(0.98 0 0)' }}
      >
        {slot.face.name}
      </span>
      <span
        className="nums text-xs leading-none font-black"
        style={{ color: 'oklch(0.98 0 0)' }}
      >
        {slot.value}
      </span>
      {tagged && (
        <span
          className="mt-0.5 rounded-full px-1.5 py-px text-[10px] leading-tight font-bold"
          style={{
            backgroundColor: 'var(--dh-accent)',
            color: 'oklch(0.2 0.03 270)',
          }}
        >
          {slot.tag}
        </span>
      )}
    </div>
  )
}
