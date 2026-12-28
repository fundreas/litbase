import { Timer } from 'lucide-react'

import { cn } from '@/lib/cn'
import { countdownParts } from '@/lib/countdown'
import { useTick } from '@/lib/useTick'

/**
 * **How long until the matchday starts** — days, hours, minutes and seconds
 * to its first kick-off, as a **slim strip directly under the matchday
 * picker** of a matchday that has not begun.
 *
 * One line, and part of the heading rather than a card of its own: it bleeds
 * to both edges of the page the way the picker's rule does (`-mx-3`), sits
 * flush against that rule, and is tinted with the accent so it reads as a
 * status of the matchday named above it. The text keeps the page's own inset,
 * so it lines up with the picker and the fixtures. The seconds carry the
 * accent — the one figure that moves.
 *
 * `start` is the matchday's earliest kick-off, straight from the
 * [season schedule](../../api/hooks/useMatchday.ts). The clock is
 * [`useTick`](../../lib/useTick.ts), so a development profile that moves the
 * app's time moves this with it.
 *
 * It renders **nothing** once the moment has passed, and for a kick-off that
 * does not parse: from then on the matchday is live, and the rows under it say
 * so themselves. The caller only has to mount it for an upcoming matchday; the
 * last second is handled here, without waiting for the schedule's next poll.
 */
export function MatchdayCountdown({ start }: { start: string }) {
  const now = useTick(1000)
  const parts = countdownParts(Date.parse(start) - now)
  if (parts === null) return null

  return (
    <div
      role="timer"
      aria-label="Zeit bis zum Anpfiff des Spieltags"
      className="-mx-3 flex items-center justify-between gap-3 border-b border-accent/20 bg-accent/10 px-3 py-1.5"
    >
      <span className="flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-wider text-accent uppercase">
        <Timer size={13} aria-hidden="true" />
        Anpfiff in
      </span>
      <span className="nums flex items-baseline gap-2 text-xs">
        {parts.days > 0 && (
          <Unit value={parts.days} label={parts.days === 1 ? 'Tag' : 'Tage'} />
        )}
        <Unit value={parts.hours} label="Std." padded />
        <Unit value={parts.minutes} label="Min." padded />
        <Unit value={parts.seconds} label="Sek." padded lively />
      </span>
    </div>
  )
}

/**
 * One figure and its unit. Hours, minutes and seconds are padded to two
 * digits so the strip keeps its width from one second to the next. `lively`
 * is the seconds: accent-coloured.
 */
function Unit({
  value,
  label,
  padded = false,
  lively = false,
}: {
  value: number
  label: string
  padded?: boolean
  lively?: boolean
}) {
  return (
    <span className="whitespace-nowrap">
      <span
        className={cn('font-semibold', lively ? 'text-accent' : 'text-ink')}
      >
        {padded ? String(value).padStart(2, '0') : String(value)}
      </span>{' '}
      <span className="text-[0.625rem] text-faint">{label}</span>
    </span>
  )
}
