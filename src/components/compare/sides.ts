import type { Pair } from '@/lib/pair'

/**
 * **The two colours the player comparison gives its subjects**, and keeps on
 * every card, every bar and both chart lines.
 *
 * A page that compares two of the same kind of thing has a problem a duel does
 * not: there is no scoreline, no crest and no portrait on a mirrored bar to
 * say which half is whose. Position alone — A left, B right — carries it as
 * long as the reader never looks away, and a colour is what survives a scroll.
 *
 * **A takes the app's accent** because A is the player the reader came from;
 * he is the subject and the other man is the question. **B takes the warning
 * amber**, which is the only other saturated token in
 * [`index.css`](../../index.css) that reads at a glance against both themes
 * and is not already spoken for by a judgement — `positive` and `negative` say
 * *good* and *bad*, which is exactly what a side's identity must not say.
 *
 * They are CSS variables rather than Tailwind classes because two of the three
 * consumers are `style` props: the mirrored bars take a `backgroundColor`, and
 * the chart's strokes are SVG attributes.
 */
export const SIDE_COLOR: Pair<string> = [
  'var(--color-accent)',
  'var(--color-warning)',
]

/** The same two as utility classes, for the dots beside a name. */
export const SIDE_DOT: Pair<string> = ['bg-accent', 'bg-warning']

/** And as text, for a figure that belongs to one side alone. */
export const SIDE_TEXT: Pair<string> = ['text-accent', 'text-warning']
