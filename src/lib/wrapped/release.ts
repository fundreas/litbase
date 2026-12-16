import { nowMs } from '@/lib/clock'

/**
 * **When the [Saison-Wrapped](../../../docs/pages/saison-wrapped.md) opens**:
 * Monday, 21 December 2026, 18:00 CET — Andreas's date. Before it the second
 * card on Dritte Halbzeit is not drawn at all, so nothing gives the feature
 * away early; from it on the card is simply there.
 *
 * The offset is written out, so the moment is the same wherever the reader's
 * phone thinks it is.
 */
export const WRAPPED_RELEASE = Date.parse('2026-12-21T18:00:00+01:00')

/**
 * Whether the wrapped is open yet. Read through the app's
 * [clock](../clock.ts), so `VITE_NOW` moves it like everything else.
 */
export function isWrappedReleased(now: number = nowMs()): boolean {
  return now >= WRAPPED_RELEASE
}
