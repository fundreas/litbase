import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react'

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
 * What the page heading above the pager uses to turn the page itself.
 *
 * The arrows and the matchday list are the same page turn the swipe is, and
 * they animate as one — otherwise the buttons never teach that the gesture is
 * there, which is the whole reason the gesture is animated at all.
 */
export type SwipePagerHandle = {
  /**
   * Turn the page in `direction`, running `commit` **now** and sliding after.
   *
   * `commit` is whatever makes the new page the current one — on every caller
   * so far, a write to `?day=`. See *Decided, then landed* below for why it
   * runs first, and {@link SwipePager} for what a second call mid-slide does.
   */
  turn: (direction: Direction, commit: () => void) => void
}

/**
 * **A page whose content you can drag sideways to the next one of its kind**,
 * with the next one visible under your thumb while you do it.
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
 * ## The heading stays, the content slides
 *
 * **The heading is not inside the pager.** It used to be — picker and view
 * were one pane, and a drag carried the title off the screen with the list.
 * That read as the whole app sliding rather than as one list turning a page,
 * and it left nothing on screen saying *which* matchday you were now pulling
 * towards. So the pages render the picker above this, as a sibling, and only
 * the content below it moves.
 *
 * The cost is that a swipe starting on the heading no longer turns the page,
 * which is accepted: the heading is one row of a phone screen and it carries
 * two arrows that do the same thing.
 *
 * ## Decided, then landed
 *
 * The heading has to name the new matchday the instant the turn is decided —
 * on the tap, on the pick, or on the thumb lifting past the threshold — and
 * not a fifth of a second later when the slide stops. Waiting for the settle
 * would make every arrow tap feel like a dropped frame.
 *
 * But the content cannot change at that moment: it is still sliding *out*.
 * So the commit runs first and the pager **holds the page it is leaving** —
 * the children as they were at the moment of the decision — in the flow,
 * while the children it has been handed since (already the new matchday) come
 * in from the side. When the slide lands the hold is released, the new page
 * drops into the flow exactly where it already was, and the one being left
 * unmounts. Nothing ever animates towards content it has not got yet.
 *
 * That is also why the thing sliding in is **not** necessarily a neighbour.
 * Picking the eleventh matchday from the drawer slides the eleventh in, not
 * the tenth, because what slides in is simply whatever the page is showing
 * now. `previous` and `next` are only needed for the drag, where no commit
 * has happened yet and there is nothing else to put under the thumb.
 *
 * ## A tap mid-slide
 *
 * It finishes the running slide where it stands and goes straight to the new
 * page without animating. Somebody stepping through five matchdays is asking
 * for the fifth, not for five slides, and a queue of them would have the
 * heading five turns ahead of the content.
 *
 * ## The peek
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
 * **Reduced motion gets no animation**, only the outcome — for the arrows and
 * the drawer as much as for the thumb: nothing follows the finger, and a
 * decided turn commits outright with nothing sliding anywhere.
 *
 * Touch events only. A mouse drag across a page is a text selection and a
 * trackpad's two-finger swipe is the browser's own history gesture; this is
 * for thumbs, and everything it does is also on the picker's two arrows.
 */
export function SwipePager({
  previous,
  next,
  onCommit,
  ref,
  children,
}: {
  /** The page one step back, or `undefined` at the start of the season. */
  previous?: ReactNode
  /** The page one step on, or `undefined` at the end of it. */
  next?: ReactNode
  /** The drag landed: go there. Fires *before* the slide, not after. */
  onCommit: (direction: Direction) => void
  /** The handle the page heading turns the page with. */
  ref?: Ref<SwipePagerHandle>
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
  /**
   * The page being left, kept in the flow for as long as it takes to slide
   * away — see *Decided, then landed*. Boxed rather than bare, so "nothing is
   * being left" stays distinguishable from a page that renders to nothing.
   */
  const [held, setHeld] = useState<{ node: ReactNode } | null>(null)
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
  const latest = useRef({
    previous,
    next,
    onCommit,
    reducedMotion,
    phase,
    children,
  })
  useEffect(() => {
    latest.current = {
      previous,
      next,
      onCommit,
      reducedMotion,
      phase,
      children,
    }
  })

  const timer = useRef<number | undefined>(undefined)

  /*
   * The turn, as the effect below builds it. The heading reaches it through
   * the handle; the touch listeners reach it directly. One implementation, so
   * an arrow and a thumb cannot drift apart.
   */
  const turn = useRef<SwipePagerHandle['turn']>(() => undefined)
  useImperativeHandle(
    ref,
    () => ({
      turn: (towards, commit) => {
        turn.current(towards, commit)
      },
    }),
    [],
  )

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

    const settle = (to: number) => {
      setPhase('settling')
      setOffset(to)
      timer.current = window.setTimeout(reset, SETTLE_MS)
    }

    const reset = () => {
      setPhase('idle')
      setOffset(0)
      setDirection(null)
      setHeld(null)
    }

    turn.current = (towards, commit) => {
      /*
       * A tap that arrives mid-slide. The slide ends where it stands and the
       * new page is simply there: five taps are a request for the fifth
       * matchday, not for five animations, and queueing them would leave the
       * heading turns ahead of what is on screen.
       */
      if (latest.current.phase !== 'idle') {
        window.clearTimeout(timer.current)
        reset()
        commit()
        return
      }

      if (latest.current.reducedMotion) {
        commit()
        return
      }

      // The order is the point: hold what is on screen, *then* commit, so the
      // children the commit produces are the ones sliding in.
      setHeld({ node: latest.current.children })
      setDirection(towards)
      commit()
      settle(towards === 'next' ? -node.offsetWidth : node.offsetWidth)
    }

    const onTouchStart = (event: TouchEvent) => {
      drag.current = null
      swallowClick.current = false
      // Mid-settle the page is already on its way somewhere; a second drag
      // would be racing a page turn that has not landed yet.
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
       * The commit the moment the thumb lifts, so the heading names the new
       * matchday while the content is still on its way — and the page being
       * left is held in the flow until it has finished leaving. The pane the
       * thumb pulled in becomes the real one in place, rather than jumping.
       */
      setHeld({ node: latest.current.children })
      latest.current.onCommit(goes)
      settle(goes === 'next' ? -from.width : from.width)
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

  /*
   * What comes in from the side. Before the turn is decided that can only be
   * a neighbour, because nothing has been committed to yet; once it is
   * decided it is the page itself, which the commit has already made current.
   */
  const incoming =
    held !== null
      ? children
      : direction === null
        ? undefined
        : direction === 'previous'
          ? previous
          : next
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
        {held === null ? children : held.node}

        {isMoving && incoming !== undefined && (
          /* The page coming in, exactly one screen to the side — `100%` of
             this box, which bleeds to both screen edges, is one screen. It is
             `inert` because it is scenery: nothing in it should be tabbable,
             readable by a screen reader, or tappable while it slides past. */
          <div
            inert
            aria-hidden="true"
            className="absolute top-0 flex w-full flex-col gap-4 px-3"
            style={direction === 'next' ? { left: '100%' } : { right: '100%' }}
          >
            {incoming}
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
