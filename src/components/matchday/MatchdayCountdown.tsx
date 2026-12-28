import { Timer } from 'lucide-react'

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
 * so it lines up with the picker and the fixtures. Hours, minutes and seconds
 * read as a clock, `hh:mm:ss`, with the days in front of it while there are
 * any; the seconds carry the accent — the one figure that moves.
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
      <span className="nums flex items-baseline gap-2 text-xs font-semibold text-ink">
        {parts.days > 0 && (
          <span className="whitespace-nowrap">
            {parts.days}{' '}
            <span className="text-[0.625rem] font-normal text-faint">
              {parts.days === 1 ? 'Tag' : 'Tage'}
            </span>
          </span>
        )}
        <span className="whitespace-nowrap">
          {pad(parts.hours)}:{pad(parts.minutes)}:
          <span className="text-accent">{pad(parts.seconds)}</span>
        </span>
      </span>
    </div>
  )
}

/** Two digits, so the clock keeps its width from one second to the next. */
function pad(value: number): string {
  return String(value).padStart(2, '0')
}
