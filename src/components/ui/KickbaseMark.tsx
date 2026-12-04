import { Store } from 'lucide-react'

import { cn } from '@/lib/cn'

/**
 * **Kickbase itself as a party to a deal** — the market's own icon, in the
 * circle an {@link Avatar} would occupy.
 *
 * It stands where a manager's face would stand: at the end of a
 * [transfer row](../player/PlayerTransfersTab.tsx) whose counterparty is the
 * computer, and in the [market row](../market/MarketRow.tsx)'s panel when a
 * listing's clock ran out with nobody bidding. Muted rather than coloured —
 * Kickbase is the side of a deal nobody chose.
 *
 * `size` is the diameter in pixels, the way `Avatar` takes it, so the two line
 * up when they sit in the same column.
 */
export function KickbaseMark({
  size = 36,
  className,
}: {
  size?: number
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full bg-surface-2 text-faint',
        className,
      )}
    >
      <Store size={Math.round(size * 0.5)} />
    </span>
  )
}
