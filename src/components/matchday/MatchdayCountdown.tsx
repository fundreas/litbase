import { Timer } from 'lucide-react'

import { cn } from '@/lib/cn'
import { countdownParts } from '@/lib/countdown'
import { kickoff } from '@/lib/format'
import { useTick } from '@/lib/useTick'

/**
 * **How long until the matchday starts** — days, hours, minutes and seconds
 * to its first kick-off, as a banner above the fixtures of a matchday that
 * has not begun.
 *
 * Built as a **clock**, not a sentence: one tile per unit, the figure large
 * and the unit small under it, so the thing that moves is the thing the eye
 * lands on. The seconds carry the accent and pop on every tick — the one
 * element on the fixtures view that is visibly alive before a ball is kicked.
 * The line above names what is being counted to and when it is.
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

  const hasDays = parts.days > 0

  return (
    <div
      role="timer"
      aria-label="Zeit bis zum Anpfiff des Spieltags"
      className="relative overflow-hidden rounded-card border border-accent/25 bg-surface bg-linear-to-br from-accent/15 via-accent/5 to-transparent p-3"
    >
      {/* A soft light in the corner the heading sits in — decoration only. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -left-10 h-28 w-28 rounded-full bg-accent/20 blur-2xl"
      />

      <div className="relative flex items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-wider text-accent uppercase">
          <Timer size={14} aria-hidden="true" />
          Anpfiff in
        </span>
        <span className="nums truncate text-xs text-muted">
          {kickoff(start)}
        </span>
      </div>

      <div
        className={cn(
          'relative mt-2.5 grid gap-2',
          hasDays ? 'grid-cols-4' : 'grid-cols-3',
        )}
      >
        {hasDays && (
          <Tile value={parts.days} label={parts.days === 1 ? 'Tag' : 'Tage'} />
        )}
        <Tile value={parts.hours} label="Std." padded />
        <Tile value={parts.minutes} label="Min." padded />
        <Tile value={parts.seconds} label="Sek." padded lively />
      </div>
    </div>
  )
}

/**
 * One unit of the clock: the figure, and its name under it. Hours, minutes
 * and seconds are padded to two digits so no tile changes width from one
 * second to the next. `lively` is the seconds tile: accent-coloured, and its
 * figure is re-keyed on every change so the pop animation plays per tick.
 */
function Tile({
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
    <div className="flex flex-col items-center rounded-xl border border-line/70 bg-canvas/60 py-2">
      <span
        key={lively ? value : undefined}
        className={cn(
          'nums text-2xl leading-none font-bold tracking-tight',
          lively
            ? 'animate-pop-in text-accent motion-reduce:animate-none'
            : 'text-ink',
        )}
      >
        {padded ? String(value).padStart(2, '0') : String(value)}
      </span>
      <span className="mt-1.5 text-[0.625rem] font-medium tracking-wider text-faint uppercase">
        {label}
      </span>
    </div>
  )
}
