import { Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'

/** Travel before the drag is resolved to one axis, in px. */
const AXIS_LOCK = 10

/** How far the row may be pulled the *wrong* way, as a share of the drag. */
const RUBBER = 0.18

/** The share of the row's width a drag must cross to remove it… */
const COMMIT_RATIO = 0.3

/** …with a floor, so a flick on a narrow phone still lands. */
const MIN_COMMIT = 72

/** The slide-away, in ms. Kept in step with `duration-200` below. */
const LEAVE_MS = 200

/**
 * **Drag a row to the left to take it off the list**, with what the drag will
 * do visible under it the whole way.
 *
 * The gesture is for thumbs and nothing else: a mouse drag across a list is a
 * text selection, and a trackpad's two-finger swipe is the browser's own
 * history gesture. Every caller therefore keeps a real button for the same
 * action — this is the shortcut, not the only way through. On the
 * [scout list](../market/ScoutedRow.tsx) that button is in the row.
 *
 * ## What is under the row
 *
 * A red ground with a bin on it, revealed rather than animated in: the point
 * of following the finger from the first millimetre is that the reader *sees*
 * what the gesture is before committing to it, which is the whole affordance.
 * Past the commit threshold the ground brightens — the only signal that
 * lifting now will actually do it, since nothing else about the drag changes.
 *
 * ## Why only leftwards
 *
 * A row that could be thrown either way has to mean two things or the same
 * thing twice, and this list has exactly one destructive action. Dragging
 * right pulls against a rubber band and springs back, which says *nothing that
 * way* without needing a word.
 *
 * ## The axis, and the back gesture
 *
 * The drag resolves to one axis within {@link AXIS_LOCK}px, and a vertical one
 * is handed straight back to the browser — a list that cannot be scrolled with
 * a thumb landing on a row is a list that cannot be scrolled. A horizontal one
 * is claimed with `preventDefault()` on a non-passive listener, which is also
 * what stops an iOS home-screen app reading the swipe as *back*; the
 * [chip rows](./FilterChip.tsx) solve the same problem the same way.
 *
 * `touch-action` is deliberately not set here: it intersects down the ancestor
 * chain, and a `pan-y` on a row would cancel the `pan-x` any sideways-scrolling
 * thing inside it depends on.
 *
 * **Reduced motion still gets the gesture**, without the follow: nothing moves
 * under the finger, and a drag past the threshold removes the row outright. A
 * reader who has asked for no movement has not asked for no shortcut.
 */
export function SwipeToRemove({
  label,
  onRemove,
  children,
}: {
  /**
   * What the gesture does, for the ground's tooltip — "Lewandowski von der
   * Scoutliste entfernen". It is **not** announced: a touch gesture has no
   * accessible form, which is exactly why every caller also keeps a button.
   */
  label: string
  /** The drag landed. Fires once, after the row has slid away. */
  onRemove: () => void
  children: ReactNode
}) {
  const root = useRef<HTMLDivElement | null>(null)
  const [offset, setOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isLeaving, setIsLeaving] = useState(false)
  /* **Would lifting now remove it?** Held in state rather than derived at
     render time from the node's width, because the width is a measurement and
     a render is not where measurements are taken. The drag already knows it. */
  const [isPastThreshold, setIsPastThreshold] = useState(false)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  /* The gesture's own state: a drag produces a touchmove per frame and only
     the offset is worth a render. */
  const drag = useRef<{
    x: number
    y: number
    axis: 'unknown' | 'x'
    width: number
  } | null>(null)

  /* What the listeners read but do not own, kept current after every render.
     They are bound once — re-binding a non-passive `touchmove` every frame
     would drop them. */
  const latest = useRef({ onRemove, reducedMotion })
  useEffect(() => {
    latest.current = { onRemove, reducedMotion }
  })

  /**
   * A drag that ends on a link must not also follow it. A short one springs
   * back without the browser ever giving up on the tap, so the `click` still
   * arrives — on whatever the thumb happened to start on.
   */
  const swallowClick = useRef(false)

  useEffect(() => {
    const node = root.current
    if (node === null) return undefined

    const commitThreshold = (width: number) =>
      Math.max(MIN_COMMIT, Math.min(width * COMMIT_RATIO, width / 2))

    const onTouchStart = (event: TouchEvent) => {
      drag.current = null
      swallowClick.current = false
      const touch = event.touches[0]
      if (event.touches.length !== 1 || touch === undefined) return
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
      // A second finger is a pinch on its way; the drag is abandoned.
      if (event.touches.length > 1) {
        drag.current = null
        setIsDragging(false)
        setIsPastThreshold(false)
        setOffset(0)
        return
      }

      const dx = touch.clientX - from.x
      const dy = touch.clientY - from.y

      if (from.axis === 'unknown') {
        if (Math.abs(dx) < AXIS_LOCK && Math.abs(dy) < AXIS_LOCK) return
        // The first decisive millimetres decide, once: a drag that starts
        // vertical stays the browser's for the rest of the gesture.
        if (Math.abs(dy) >= Math.abs(dx)) {
          drag.current = null
          return
        }
        from.axis = 'x'
      }

      // With no `touch-action` to declare it in CSS, this is what stops the
      // page scrolling or navigating out from under the thumb.
      event.preventDefault()
      if (latest.current.reducedMotion) return
      setIsDragging(true)
      // Rightwards pulls against a rubber band: there is nothing that way.
      setOffset(dx < 0 ? Math.max(-from.width, dx) : dx * RUBBER)
      setIsPastThreshold(dx <= -commitThreshold(from.width))
    }

    const onTouchEnd = (event: TouchEvent) => {
      const from = drag.current
      drag.current = null
      const touch = event.changedTouches[0]
      setIsDragging(false)
      setIsPastThreshold(false)
      if (from === null || from.axis !== 'x' || touch === undefined) {
        setOffset(0)
        return
      }

      swallowClick.current = true
      const dx = touch.clientX - from.x

      if (dx > -commitThreshold(from.width)) {
        setOffset(0)
        return
      }

      if (latest.current.reducedMotion) {
        latest.current.onRemove()
        return
      }

      // Off the side, then gone. The row is still the thing being read, so it
      // leaves rather than blinking out from under the finger that threw it.
      setIsLeaving(true)
      setOffset(-from.width)
    }

    const onTouchCancel = () => {
      drag.current = null
      setIsDragging(false)
      setIsPastThreshold(false)
      setOffset(0)
    }

    const onClickCapture = (event: MouseEvent) => {
      if (!swallowClick.current) return
      swallowClick.current = false
      event.preventDefault()
      event.stopPropagation()
    }

    node.addEventListener('touchstart', onTouchStart, { passive: true })
    node.addEventListener('touchmove', onTouchMove, { passive: false })
    node.addEventListener('touchend', onTouchEnd)
    node.addEventListener('touchcancel', onTouchCancel)
    node.addEventListener('click', onClickCapture, true)
    return () => {
      node.removeEventListener('touchstart', onTouchStart)
      node.removeEventListener('touchmove', onTouchMove)
      node.removeEventListener('touchend', onTouchEnd)
      node.removeEventListener('touchcancel', onTouchCancel)
      node.removeEventListener('click', onClickCapture, true)
    }
  }, [])

  useEffect(() => {
    if (!isLeaving) return undefined
    const timer = setTimeout(() => {
      latest.current.onRemove()
    }, LEAVE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [isLeaving])

  return (
    <div ref={root} className="relative isolate overflow-hidden">
      {/* The ground, and it is *under* the row rather than sliding in beside
          it: the row is what moves, and what it uncovers was always there. */}
      <div
        aria-hidden="true"
        title={label}
        className={cn(
          'absolute inset-0 -z-10 flex items-center justify-end gap-2 pr-4',
          'text-xs font-medium text-white transition-colors duration-150',
          isPastThreshold ? 'bg-negative' : 'bg-negative/60',
        )}
      >
        <Trash2 size={16} />
        Entfernen
      </div>

      <div
        // A dragging row follows the finger exactly; a settling or leaving one
        // is animated. Transitioning during the drag would lag the thumb.
        className={cn(
          'relative bg-surface',
          !isDragging && 'transition-transform duration-200',
        )}
        style={{ transform: `translate3d(${String(offset)}px,0,0)` }}
      >
        {children}
      </div>
    </div>
  )
}
