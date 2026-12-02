import { useRef, type TouchEvent as ReactTouchEvent } from 'react'

/** How far the thumb has to travel before a drag counts as a swipe, in px. */
const DISTANCE = 56

/**
 * How much more horizontal than vertical the travel has to be. A diagonal
 * drag is nearly always somebody scrolling the page with a lazy thumb, and
 * paginating under that would move the content out from under them.
 */
const DOMINANCE = 1.6

/** Past this, the finger was resting rather than flicking. */
const DURATION = 700

/**
 * **Swipe sideways to go to the neighbouring thing** — the gesture a phone
 * already uses for "next one of these", returned as props to spread on the
 * page's own root element.
 *
 * It exists because the [matchday picker](../components/MatchdayPicker.tsx)
 * puts its steps at the top of the screen, which is the one place a thumb
 * holding a phone cannot reach. The arrows stay — this is a second way to the
 * same two matchdays, not a replacement, and a gesture with no visible control
 * is not something a page may rely on.
 *
 * ## What it refuses to be
 *
 * **It never fires inside something that scrolls sideways.** The app is full
 * of chip rows and tracks that own the horizontal axis — see `CHIP_ROW` in
 * [FilterChip](../components/ui/FilterChip.tsx), whose own comment is the
 * report from a real phone that it took to make them scroll at all. A page
 * that paginated on a swipe starting in one of those would take the gesture
 * back off them. So the gesture is dropped the moment its start is inside an
 * element that both *can* scroll horizontally (`overflow-x`) and *has*
 * somewhere to scroll to. An element that opts out for another reason — a
 * chart that reads the drag itself — carries `data-no-swipe`.
 *
 * **It never fires on a two-finger gesture**, which is a pinch-zoom on its
 * way, and never on one that wandered: the travel has to be
 * {@link DISTANCE}px, mostly on one axis, inside {@link DURATION}ms.
 *
 * **It never calls `preventDefault`.** Nothing here blocks a scroll or a tap;
 * the handlers only watch, and decide at the release. That also keeps the
 * browser's own edge-swipe back gesture intact, which a page is in no
 * position to take away.
 *
 * Touch events rather than pointer events, deliberately: a mouse drag across a
 * page is a text selection, not a page turn, and a trackpad's two-finger
 * swipe is the browser's own history gesture. This is for thumbs.
 */
export function useSwipe({
  onSwipeLeft,
  onSwipeRight,
}: {
  /** Thumb travelled leftwards — conventionally *forwards*. */
  onSwipeLeft?: () => void
  /** Thumb travelled rightwards — conventionally *backwards*. */
  onSwipeRight?: () => void
}) {
  const start = useRef<{ x: number; y: number; at: number } | null>(null)

  return {
    onTouchStart: (event: ReactTouchEvent<HTMLElement>) => {
      const touch = event.touches[0]
      if (event.touches.length !== 1 || touch === undefined) {
        start.current = null
        return
      }
      if (ownsHorizontal(event.target, event.currentTarget)) {
        start.current = null
        return
      }
      start.current = { x: touch.clientX, y: touch.clientY, at: Date.now() }
    },

    // A second finger arriving mid-drag turns the gesture into a pinch; it is
    // no longer a page turn, whatever the first finger does from here.
    onTouchMove: (event: ReactTouchEvent<HTMLElement>) => {
      if (event.touches.length > 1) start.current = null
    },

    onTouchEnd: (event: ReactTouchEvent<HTMLElement>) => {
      const from = start.current
      start.current = null
      const touch = event.changedTouches[0]
      if (from === null || touch === undefined) return

      const dx = touch.clientX - from.x
      const dy = touch.clientY - from.y
      if (Date.now() - from.at > DURATION) return
      if (Math.abs(dx) < DISTANCE) return
      if (Math.abs(dx) < Math.abs(dy) * DOMINANCE) return

      if (dx < 0) onSwipeLeft?.()
      else onSwipeRight?.()
    },

    onTouchCancel: () => {
      start.current = null
    },
  }
}

/**
 * Whether the touch began inside something that has already claimed the
 * horizontal axis — a row with somewhere left to scroll, or anything marked
 * `data-no-swipe`.
 *
 * Walks up to the element the handlers are on and no further: ancestors above
 * the page are the app shell, and whatever they do is not this page's gesture
 * to give away.
 */
function ownsHorizontal(target: EventTarget | null, root: HTMLElement) {
  let node = target instanceof Element ? target : null

  while (node !== null) {
    if (node instanceof HTMLElement) {
      if (node.dataset.noSwipe !== undefined) return true
      const overflowX = getComputedStyle(node).overflowX
      if (
        (overflowX === 'auto' || overflowX === 'scroll') &&
        // A row that fits has nothing to scroll and no claim on the gesture.
        node.scrollWidth > node.clientWidth + 1
      ) {
        return true
      }
    }
    if (node === root) return false
    node = node.parentElement
  }

  return false
}
