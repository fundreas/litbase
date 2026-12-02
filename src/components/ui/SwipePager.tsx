import { useEffect, useRef, useState, type ReactNode } from 'react'

import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'

/** Travel before the drag is resolved to one axis, in px. */
const AXIS_LOCK = 10

/** How far past the edge a drag with nothing to turn to is allowed to pull. */
const RUBBER = 0.28

/** The settle animation, in ms. Kept in step with `duration-200` below. */
const SETTLE_MS = 200

/**
 * The share of the screen a drag has to cross to count as a page turn — with
 * {@link MIN_COMMIT} as the floor, so a quick flick on a narrow phone still
 * turns the page.
 */
const COMMIT_RATIO = 0.22
const MIN_COMMIT = 56

type Direction = 'previous' | 'next'
type Phase = 'idle' | 'dragging' | 'settling'

/**
 * **A page you can drag sideways to the next one of its kind**, with the next
 * one visible under your thumb while you do it.
 *
 * The [matchday pages](../../pages/MatchdayPage.tsx) put their picker in the
 * page heading, which is the one place on a phone a thumb cannot reach. This
 * is the gesture that reaches it — and, more to the point, the gesture that
 * *says* it is there: a page which merely jumps to the next matchday on a
 * completed swipe is a feature nobody discovers, because nothing about the
 * screen suggests the swipe would do anything. So the content follows the
 * finger from the first millimetre and the neighbouring page comes in behind
 * it, which is the whole of the affordance.
 *
 * `previous` and `next` are the neighbouring pages, **mounted only once a drag
 * has committed to the horizontal axis** — a pane that renders its own queries
 * would otherwise fetch a matchday nobody is looking at on every tap. Mounting
 * one on the drag is the right moment to pay for it: it shows a skeleton while
 * it loads, it is served instantly from cache if the matchday has already been
 * seen, and either way the request is already in flight by the time the
 * gesture lands on it. An absent one (the ends of the season) leaves the drag
 * rubber-banding against a wall, which is the usual way to say *nothing that
 * way*.
 *
 * ## What it refuses to be
 *
 * **It never takes a gesture off something that already scrolls sideways** —
 * the chip rows, the fixture tracks, anything carrying `data-no-swipe`. See
 * {@link ownsHorizontal}. Getting those rows to scroll on a real phone took a
 * report from one; paginating the page out from under them would take it
 * straight back.
 *
 * **It never fires on a two-finger gesture** (a pinch-zoom on its way), and a
 * second finger arriving mid-drag abandons the one in progress.
 *
 * **It never locks the vertical axis away.** The drag resolves to one axis
 * within {@link AXIS_LOCK}px and a vertical one is handed straight back to the
 * browser; if the browser has already started scrolling it cancels the touch
 * and this cancels with it.
 *
 * `touch-action` is deliberately **not** set on the container. It intersects
 * down the ancestor chain, so a `pan-y` here would cancel out the `pan-x` the
 * chip rows inside depend on — the exact bug the first bullet is about. The
 * horizontal drag is claimed with `preventDefault()` on a non-passive listener
 * instead, which is why the listeners are attached by hand rather than as React
 * props.
 *
 * **Reduced motion gets no animation**, only the outcome: no pane follows the
 * finger, and a swipe past the threshold turns the page outright.
 *
 * Touch events only. A mouse drag across a page is a text selection and a
 * trackpad's two-finger swipe is the browser's own history gesture; this is
 * for thumbs, and everything it does is also on the picker's two arrows.
 */
export function SwipePager({
  previous,
  next,
  onCommit,
  children,
}: {
  /** The page one step back, or `undefined` at the start of the season. */
  previous?: ReactNode
  /** The page one step on, or `undefined` at the end of it. */
  next?: ReactNode
  /** The drag landed: go there. */
  onCommit: (direction: Direction) => void
  children: ReactNode
}) {
  const root = useRef<HTMLDivElement | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [offset, setOffset] = useState(0)
  /**
   * Which neighbour is under the thumb. Held past the end of the drag so the
   * pane does not vanish mid-settle — it is the one animating into place.
   */
  const [direction, setDirection] = useState<Direction | null>(null)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  /*
   * Everything the gesture needs, in a ref rather than in state: a drag
   * produces a touchmove per frame and only the offset is worth a render.
   */
  const drag = useRef<{
    x: number
    y: number
    axis: 'unknown' | 'x'
    width: number
  } | null>(null)

  /*
   * Everything the listeners read but do not own, in one ref kept current
   * after every render. They are bound **once**: re-binding a non-passive
   * `touchmove` every frame of a drag would drop frames, and a listener
   * closed over the first render would commit to yesterday's matchday.
   */
  const latest = useRef({ previous, next, onCommit, reducedMotion, phase })
  useEffect(() => {
    latest.current = { previous, next, onCommit, reducedMotion, phase }
  })

  const timer = useRef<number | undefined>(undefined)

  /**
   * A horizontal drag that ends on a link must not also *follow* it.
   *
   * A short one springs back without ever moving far enough for the browser to
   * give up on the tap, so the `click` still arrives — on whatever card the
   * thumb happened to start on. This swallows exactly that one click.
   */
  const swallowClick = useRef(false)

  useEffect(() => {
    const node = root.current
    if (node === null) return

    const settle = (to: number, after?: () => void) => {
      setPhase('settling')
      setOffset(to)
      timer.current = window.setTimeout(() => {
        after?.()
        reset()
      }, SETTLE_MS)
    }

    const reset = () => {
      setPhase('idle')
      setOffset(0)
      setDirection(null)
    }

    const onTouchStart = (event: TouchEvent) => {
      drag.current = null
      swallowClick.current = false
      // Mid-settle the page is already on its way somewhere; a second drag
      // would be racing the commit it has not made yet.
      if (latest.current.phase === 'settling') return
      const touch = event.touches[0]
      if (event.touches.length !== 1 || touch === undefined) return
      if (ownsHorizontal(event.target, node)) return
      drag.current = {
        x: touch.clientX,
        y: touch.clientY,
        axis: 'unknown',
        width: node.offsetWidth,
      }
    }

    const onTouchMove = (event: TouchEvent) => {
      const from = drag.current
      const touch = event.touches[0]
      if (from === null || touch === undefined) return
      if (event.touches.length > 1) {
        drag.current = null
        settle(0)
        return
      }

      const dx = touch.clientX - from.x
      const dy = touch.clientY - from.y

      if (from.axis === 'unknown') {
        if (Math.abs(dx) < AXIS_LOCK && Math.abs(dy) < AXIS_LOCK) return
        // The first decisive millimetres decide, once: a drag that starts
        // vertical stays the browser's for the rest of the gesture, and one
        // that starts horizontal is ours even if the thumb wanders.
        if (Math.abs(dy) >= Math.abs(dx)) {
          drag.current = null
          return
        }
        from.axis = 'x'
      }

      const target = dx < 0 ? latest.current.next : latest.current.previous
      if (latest.current.reducedMotion) {
        // Nothing follows the finger, but the gesture is still ours — letting
        // the browser scroll the page sideways here would be no better.
        event.preventDefault()
        return
      }

      // Claiming the gesture: with no `touch-action` to declare it in CSS,
      // this is what stops the browser scrolling or navigating underneath.
      event.preventDefault()
      setDirection(dx < 0 ? 'next' : 'previous')
      setPhase('dragging')
      setOffset(
        target === undefined
          ? dx * RUBBER
          : Math.max(-from.width, Math.min(from.width, dx)),
      )
    }

    const onTouchEnd = (event: TouchEvent) => {
      const from = drag.current
      drag.current = null
      const touch = event.changedTouches[0]
      if (from === null || from.axis !== 'x' || touch === undefined) {
        if (latest.current.phase === 'dragging') settle(0)
        return
      }

      swallowClick.current = true

      const dx = touch.clientX - from.x
      const goes = dx < 0 ? 'next' : 'previous'
      const target = dx < 0 ? latest.current.next : latest.current.previous
      const threshold = Math.max(
        MIN_COMMIT,
        Math.min(from.width * COMMIT_RATIO, from.width / 2),
      )

      if (target === undefined || Math.abs(dx) < threshold) {
        settle(0)
        return
      }

      if (latest.current.reducedMotion) {
        latest.current.onCommit(goes)
        return
      }

      /*
       * All the way out, *then* the commit — so the pane the thumb pulled in
       * is already where the new page will be drawn, and the swap is a
       * re-render of content that is already in position rather than a jump.
       */
      settle(goes === 'next' ? -from.width : from.width, () => {
        latest.current.onCommit(goes)
      })
    }

    const onClickCapture = (event: MouseEvent) => {
      if (!swallowClick.current) return
      swallowClick.current = false
      event.preventDefault()
      event.stopPropagation()
    }

    const onTouchCancel = () => {
      drag.current = null
      if (latest.current.phase === 'dragging') settle(0)
    }

    node.addEventListener('touchstart', onTouchStart, { passive: true })
    node.addEventListener('touchmove', onTouchMove, { passive: false })
    node.addEventListener('touchend', onTouchEnd, { passive: true })
    node.addEventListener('touchcancel', onTouchCancel, { passive: true })
    node.addEventListener('click', onClickCapture, { capture: true })
    return () => {
      window.clearTimeout(timer.current)
      node.removeEventListener('touchstart', onTouchStart)
      node.removeEventListener('touchmove', onTouchMove)
      node.removeEventListener('touchend', onTouchEnd)
      node.removeEventListener('touchcancel', onTouchCancel)
      node.removeEventListener('click', onClickCapture, { capture: true })
    }
  }, [])

  const peek =
    direction === null ? undefined : direction === 'previous' ? previous : next
  const isMoving = phase !== 'idle'

  return (
    // Bleeds to the screen's edges and clips there, so a pane slides in at the
    // edge rather than at the content well's padding. `clip` rather than
    // `hidden`: it scrolls nothing, and the vertical axis stays the page's.
    <div className="-mx-3 overflow-x-clip">
      <div
        ref={root}
        className={cn(
          'relative flex flex-col gap-4 px-3',
          phase === 'settling' && 'transition-transform duration-200 ease-out',
        )}
        style={
          isMoving
            ? { transform: `translate3d(${String(offset)}px, 0, 0)` }
            : undefined
        }
      >
        {children}

        {isMoving && peek !== undefined && (
          /* The neighbouring page, exactly one screen to the side — `100%` of
             this box, which bleeds to both screen edges, is one screen. It is
             `inert` because it is scenery: nothing in it should be tabbable,
             readable by a screen reader, or tappable while it slides past. */
          <div
            inert
            aria-hidden="true"
            className="absolute top-0 flex w-full flex-col gap-4 px-3"
            style={direction === 'next' ? { left: '100%' } : { right: '100%' }}
          >
            {peek}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Whether the touch began inside something that has already claimed the
 * horizontal axis — a row with somewhere left to scroll, or anything marked
 * `data-no-swipe`.
 *
 * Walks up to the pager's own element and no further: ancestors above it are
 * the app shell, and what they do is not this page's gesture to give away.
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
