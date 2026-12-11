import { Astroid } from 'lucide-react'

import { cn } from '@/lib/cn'
import { NOTABLE_EVENT_POINTS } from '@/lib/eventFilter'

/**
 * **The event filter, as one glyph in the header.**
 *
 * A chip reading *Nur große Aktionen (ab 10)* sat between the header and the
 * list until 2026-09-20 and said its piece well; it also spent a whole band of
 * a sheet that is mostly list, on a phone where that band is a row and a half
 * of the thing the reader came for. The header had room for a 36px square
 * beside the ✗ and the sheet did not have room for the strip, so the strip
 * went.
 *
 * ## Two settings, after briefly being three
 *
 * It ran as a three-way cycle — everything, five and up, ten and up — for part
 * of the same day, and the top setting did not earn its place. Ten is a bar so
 * high that the list is four rows and sometimes empty, and the two useful
 * answers turned out to be *the whole thing* and *five and up*. What ten was
 * genuinely good at is **emphasis**, which costs no setting at all: it is
 * {@link SUPER_EVENT_POINTS}, applied to both settings, so the goal is findable
 * whether or not the passes are on screen.
 *
 * Back to two, therefore, and `aria-pressed` with it — honest for a control
 * with two states and false for one with a middle setting, which is why it came
 * off for the cycle and goes back on now.
 *
 * ## One glyph, and the colour is the state
 *
 * The mark stays put and only its weight changes: accent while it is filtering,
 * the muted grey of the ✗ beside it while the list is whole. It swapped to a
 * plain `Circle` for the unfiltered state for part of the same day, and a
 * control whose *shape* changes reads as two different buttons rather than one
 * button in two states — which is the wrong thing to say about a toggle that
 * sits in a header the reader is not looking at.
 *
 * That does leave **colour as the only visual carrier**, which is a thing to
 * be careful with and is carried here by three others: `aria-pressed` and the
 * accessible name say it outright, and the list underneath visibly grows or
 * shrinks on the tap — the feedback is the content, which is the strongest
 * signal on the screen and the one the reader is actually watching.
 *
 * ## What an icon owes back
 *
 * It dropped words, and they go where words go: `title` and `aria-label` carry
 * the setting's name **and the count it is hiding** — *Ab 5 Punkten · 71
 * ausgeblendet* — which is more than the old chip's label said, and one hover
 * or one screen-reader stop away rather than always on screen.
 *
 * The second half of the count survives on screen regardless: when the filter
 * empties a list that had rows in it, the list itself names the threshold and
 * the number hidden. That is the one moment the figure is load-bearing.
 */
export function EventFilterToggle({
  isActive,
  hiddenCount,
  onToggle,
}: {
  isActive: boolean
  /** How many rows the filter is keeping out, for the label. */
  hiddenCount: number
  onToggle: () => void
}) {
  const name = isActive
    ? `Ab ${String(NOTABLE_EVENT_POINTS)} Punkten`
    : 'Alle Aktionen'
  const label =
    hiddenCount === 0 ? name : `${name} · ${String(hiddenCount)} ausgeblendet`

  return (
    <button
      type="button"
      onClick={onToggle}
      title={label}
      aria-label={label}
      aria-pressed={isActive}
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors',
        'hover:bg-surface-2',
        // Lit in the accent while anything is being held back, because that is
        // the state worth noticing: a list that is *not* showing everything
        // should say so without being asked. Showing all, it sits at the
        // weight of the ✗ beside it — available, not advertised.
        isActive
          ? 'text-accent hover:text-accent'
          : 'text-muted hover:text-ink',
      )}
    >
      <Astroid size={18} aria-hidden="true" />
    </button>
  )
}
