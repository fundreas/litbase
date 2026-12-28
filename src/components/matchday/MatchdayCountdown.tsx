import { Timer } from 'lucide-react'

import { Card } from '@/components/ui/Card'
import { countdownParts } from '@/lib/countdown'
import { useTick } from '@/lib/useTick'

/**
 * **How long until the matchday starts** — days, hours, minutes and seconds
 * to its first kick-off, as a small banner above the fixtures of a matchday
 * that has not begun.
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
    <Card
      role="timer"
      aria-label="Zeit bis zum Anpfiff des Spieltags"
      className="flex items-center justify-between gap-3 px-3 py-2.5"
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
        <Timer size={14} aria-hidden="true" />
        Anpfiff in
      </span>
      <span className="nums flex items-baseline gap-2.5 text-sm">
        {parts.days > 0 && (
          <Unit value={parts.days} label={parts.days === 1 ? 'Tag' : 'Tage'} />
        )}
        <Unit value={parts.hours} label="Std." padded />
        <Unit value={parts.minutes} label="Min." padded />
        <Unit value={parts.seconds} label="Sek." padded />
      </span>
    </Card>
  )
}

/**
 * One figure and its unit. Hours, minutes and seconds are padded to two
 * digits so the banner keeps its width from one second to the next.
 */
function Unit({
  value,
  label,
  padded = false,
}: {
  value: number
  label: string
  padded?: boolean
}) {
  return (
    <span className="whitespace-nowrap">
      <span className="font-semibold text-ink">
        {padded ? String(value).padStart(2, '0') : String(value)}
      </span>{' '}
      <span className="text-xs text-faint">{label}</span>
    </span>
  )
}
