import { useEffect, useState } from 'react'

import { nowMs } from '@/lib/clock'

/**
 * **A clock that re-renders**, for the screens that count a listing down.
 *
 * One interval per caller, read through [`nowMs`](./clock.ts) rather than
 * `Date.now()` so a development profile that puts the app inside a matchday
 * moves the countdowns with it.
 *
 * `null` stops it, and that is the point of the parameter: a clock nothing on
 * screen is reading is a re-render a second. Callers pass `null` while no
 * countdown is in view, and a faster interval while one is in its closing
 * minutes — see [the market page](../pages/MarketPage.tsx), which runs one
 * tick for a list of twenty, and
 * [the player's bid panel](../components/player/PlayerBidActions.tsx), which
 * runs one for a single listing.
 */
export function useTick(intervalMs: number | null): number {
  const [now, setNow] = useState(() => nowMs())

  useEffect(() => {
    if (intervalMs === null) return undefined
    const id = setInterval(() => {
      setNow(nowMs())
    }, intervalMs)
    return () => {
      clearInterval(id)
    }
  }, [intervalMs])

  return now
}
