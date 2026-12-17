import { Coins } from 'lucide-react'

import type { RosterMarketValue } from '@/api/hooks/useRosterMarketValue'
import { cn } from '@/lib/cn'
import { moneyShort, weekdayDate } from '@/lib/format'

/** Which of a roster's two totals a figure is showing. */
export type DuelMarketValueKind = 'lineup' | 'squad'

const KIND = {
  lineup: { noun: 'Die Elf', label: 'Marktwert der Elf' },
  squad: { noun: 'Der Kader', label: 'Marktwert des Kaders' },
} as const satisfies Record<
  DuelMarketValueKind,
  { noun: string; label: string }
>

/**
 * **What a manager's eleven, or his whole squad, was worth when the matchday
 * kicked off** — the coin glyph, then the figure.
 *
 * The shape of [`ProjectedPointsFigure`](../squad/ExpectedPointsBadge.tsx),
 * which it stands next to on the pitch's name plates, and for the same reason:
 * a number alone on a pitch reads as points, and the glyph is what says this
 * one is money. `className` is the caller's chrome — a plate over the grass
 * and a bench heading share no background and no size.
 *
 * **It carries its own date.** Kickbase moves every market value nightly at
 * 22:00 German time, so a Friday-evening matchday is played on Thursday
 * night's figures — the tooltip and the screen-reader label name the valuation
 * day rather than the matchday, because that is the date on the number. See
 * [`useRosterMarketValue`](../../api/hooks/useRosterMarketValue.ts).
 *
 * A total the lookups could not complete is marked `≈` and says how many
 * players are missing from it: for a matchday older than the year of history
 * the API serves the sum is still the best answer available, and blanking it
 * over one player out of twenty-two would be worse than an honest undercount.
 *
 * Nothing at all until the figures land — a `0 €` on a pitch plate is a claim,
 * and everything else on the plate is worth reading in the meantime.
 */
export function DuelMarketValueFigure({
  value,
  kind,
  iconSize = 9,
  className,
}: {
  value: RosterMarketValue | undefined
  kind: DuelMarketValueKind
  iconSize?: number
  className?: string
}) {
  if (value === undefined || value.isPending || value.day === undefined) {
    return null
  }

  const total = kind === 'lineup' ? value.lineup : value.squad
  const { noun, label } = KIND[kind]
  const shortfall =
    value.missing === 0
      ? ''
      : ` (ohne ${String(value.missing)} Spieler, für die Kickbase an diesem Tag keinen Wert führt)`

  return (
    <span
      title={`${noun} am ${weekdayDate(value.day)}: ${moneyShort(total)}${shortfall}`}
      className={cn('nums flex shrink-0 items-center gap-0.5', className)}
    >
      <Coins size={iconSize} aria-hidden="true" className="shrink-0" />
      <span aria-hidden="true">
        {value.missing > 0 && '≈'}
        {moneyShort(total)}
      </span>
      <span className="sr-only">
        {label} am {weekdayDate(value.day)}: {moneyShort(total)}
        {shortfall}
      </span>
    </span>
  )
}
