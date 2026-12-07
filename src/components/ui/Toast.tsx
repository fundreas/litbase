import { X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { cn } from '@/lib/cn'

/** How long a toast stands before it takes itself away. */
export const TOAST_MS = 6_000

/**
 * **A line saying what just happened, and the one way to take it back.**
 *
 * The app's first toast, and it exists for exactly one shape of event: an
 * action that **succeeded, left no trace on screen, and is reversible**. Taking
 * a player off the scout list is that — the row leaves under the thumb, and a
 * second later there is nothing to say whether the right one went. Everything
 * else the app does either leaves its result on the screen (a bid, a lineup
 * change) or cannot be undone at all (a sale), and neither wants one of these.
 *
 * ## Six seconds, and why it is not dismissed on the next tap
 *
 * Long enough to read a name and reach for *Rückgängig* on a phone; short
 * enough that it is gone before it is in the way. It is **not** tied to the
 * next interaction: the most likely next interaction is scrolling the list to
 * check what else is on it, which is the very moment the undo is wanted.
 *
 * Re-triggering **restarts the clock** rather than stacking — `key` the toast
 * on what it is about and the timer resets with the new message. A stack of
 * these on a list you can swipe through quickly would cover the list.
 *
 * ## Where it sits
 *
 * Above the [bottom bar](./BottomTabBar.tsx), not over it: the bar is how you
 * leave the page and a toast that covered it would trap a thumb for six
 * seconds. It is centred on the content well's own width so it lines up with
 * the page rather than the window, and it is `fixed`, like the bar, so
 * scrolling does not carry it off.
 *
 * `role="status"` rather than `alert`: this is the outcome of something the
 * reader just did, announced politely, not an interruption.
 */
export function Toast({
  message,
  action,
  onDismiss,
}: {
  message: string
  /** The one way back. Omitted for a toast that only reports. */
  action?: { label: string; onAction: () => void }
  onDismiss: () => void
}) {
  /* Mounted, then shown — so the entrance animation has a frame to start
     from. Without it a toast replacing another one would appear instantly. */
  const [isIn, setIsIn] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setIsIn(true)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(onDismiss, TOAST_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [onDismiss])

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        // Clear of the bar: its 3rem row, the 0.5rem above it, its safe-area
        // padding, and 0.5rem of air.
        'fixed inset-x-0 z-40 px-3 lg:left-64',
        'bottom-[calc(4rem+max(1rem,env(safe-area-inset-bottom)))]',
        'pointer-events-none',
      )}
    >
      <div
        className={cn(
          'pointer-events-auto mx-auto flex w-full max-w-3xl items-center gap-3',
          'rounded-xl border border-line bg-surface px-3 py-2.5 shadow-raise',
          'transition-all duration-200',
          isIn ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
        )}
      >
        <span className="min-w-0 flex-1 truncate text-sm text-ink">
          {message}
        </span>

        {action !== undefined && (
          <button
            type="button"
            onClick={action.onAction}
            className={cn(
              'shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-accent',
              'transition-colors hover:bg-accent/10',
              'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
            )}
          >
            {action.label}
          </button>
        )}

        {/* Six seconds is not long, but it is long enough to be in the way of
            the row underneath — so there is a way to end it early. */}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Meldung schließen"
          className={cn(
            'shrink-0 rounded-lg p-1 text-faint transition-colors hover:text-ink',
            'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
          )}
        >
          <X size={15} />
        </button>
      </div>
    </div>
  )
}
