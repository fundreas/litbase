import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'

import type { PositionKey } from '@/api/models'

/**
 * How far the pointer has to travel before a tap becomes a drag.
 *
 * The same portrait carries three gestures — tap opens the player, a hold
 * benches him, a drag moves him along his row — so they are told apart by
 * distance and time rather than by giving each one its own affordance. A few
 * pixels of slop is what a finger produces on a tap; below that the gesture is
 * still a press, and the click that follows still runs as before.
 */
const DRAG_THRESHOLD_PX = 6

/**
 * How long the portrait has to be held before the player is benched.
 *
 * Long enough that no tap reaches it — a deliberate tap is well under 200ms,
 * and taking a player off the pitch is the destructive half of this control.
 * Short enough that the hold does not feel stuck: the ring that fills over
 * exactly this duration is what makes the wait legible, so the number is
 * exported and the animation is timed from it rather than from a CSS literal
 * that could drift away from it.
 */
export const LONG_PRESS_MS = 420

/**
 * How long a completed hold keeps swallowing clicks.
 *
 * The release after a hold normally fires a click, which {@link LineupDrag.isTap}
 * consumes — but a hold that ends outside the portrait produces none, and the
 * flag would then eat the next activation of *any* portrait, including a
 * keyboard one that has no `pointerdown` to reset it. This is the backstop.
 */
const CLICK_GRACE_MS = 500

export interface DraggablePlayer {
  id: string
  position: PositionKey
}

/**
 * What letting go right now would do. `null` where it would do nothing.
 *
 *  - `row` — a fielded player over his own row: he keeps the place shown.
 *  - `bench` — a fielded player over the bench: he comes off.
 *  - `field` — a benched player over his own row, with room in it: he goes on.
 *  - `swap` — a benched player over a fielded one: the two change places.
 */
export type DropTarget<T extends DraggablePlayer> =
  | { kind: 'row' }
  | { kind: 'bench' }
  | { kind: 'field' }
  | { kind: 'swap'; outgoing: T }

/** Marks the bench as a drop zone. Spread onto its container. */
export const BENCH_DROP_PROPS = { 'data-lineup-bench': '' }

/** Marks a band of the pitch as the drop zone of its position. */
export function bandDropProps(position: PositionKey) {
  return { 'data-lineup-band': position }
}

/** Props that turn an element into something a player can be picked up by. */
export interface DragHandleProps {
  /** Only on the pitch: a fielded player is also something to drop *onto*. */
  'data-lineup-player'?: string
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void
  onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void
  onDragStart: (event: ReactDragEvent<HTMLElement>) => void
  /** A hold is this control's own gesture; the browser must not claim it. */
  onContextMenu: (event: ReactMouseEvent<HTMLElement>) => void
  draggable: false
}

export interface LineupDrag<T extends DraggablePlayer> {
  /** What to render: the live preview while dragging, otherwise the lineup. */
  order: T[]
  /** The player currently under the pointer, or `null` when idle. */
  dragging: T | null
  /** Where he was picked up. Meaningless while {@link dragging} is `null`. */
  source: 'pitch' | 'bench'
  /** What a release would do at this very moment. */
  target: DropTarget<T> | null
  /**
   * The player being held down, while the hold is still running — the card
   * draws the filling ring from this, and lets go of it the moment the gesture
   * turns into a drag or the hold completes.
   */
  pressingId: string | null
  /** Attach to the floating portrait; it is positioned imperatively. */
  ghostRef: (node: HTMLElement | null) => void
  dragProps: (player: T) => DragHandleProps
  /** The same for a bench card: no hold and no arrow keys, only the drag. */
  benchDragProps: (player: T) => DragHandleProps
  /**
   * Whether the gesture that just ended was a tap rather than a drag or a
   * completed hold — call it from `onClick` before acting, or dropping a
   * player also opens him, and benching him opens him too. Calling it consumes
   * the verdict, so call it once per click.
   */
  isTap: () => boolean
}

/**
 * Move `draggedId` to where `targetId` currently sits.
 *
 * Insertion, not swapping: the other players keep their relative order, which
 * is what makes repeated small drags predictable. Dragging the third midfielder
 * onto the first gives `3-1-2`, not `3-2-1`.
 *
 * Both indexes are into the **whole** lineup, where positions are interleaved.
 * That still works, because a row is rendered by filtering the lineup and a
 * filter preserves relative order: landing immediately before a target
 * globally also lands immediately before him within his row. And since removing
 * the dragged id shifts everything after it left by one, `to` is the correct
 * insertion index in both directions — after the target when moving forward,
 * before it when moving back.
 */
export function moveTo(
  ids: readonly string[],
  draggedId: string,
  targetId: string,
): string[] {
  const from = ids.indexOf(draggedId)
  const to = ids.indexOf(targetId)
  if (from === -1 || to === -1 || from === to) return [...ids]

  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, draggedId)
  return next
}

/** Whether two verdicts are the same one, so a move need not re-render. */
function isSameTarget<T extends DraggablePlayer>(
  a: DropTarget<T> | null,
  b: DropTarget<T> | null,
): boolean {
  if (a === null || b === null) return a === b
  if (a.kind === 'swap' && b.kind === 'swap')
    return a.outgoing.id === b.outgoing.id
  return a.kind === b.kind
}

/**
 * The three gestures a fielded portrait carries — tap, hold, drag — and the
 * two of a bench card, which has no hold.
 *
 * ## Why one hook owns all three
 *
 * They start identically — a finger on a portrait — and only diverge by what
 * happens next: travel past {@link DRAG_THRESHOLD_PX} makes it a drag, time
 * past {@link LONG_PRESS_MS} makes it a hold, an early release leaves it a tap.
 * Split across two hooks they would race: the hold would fire under a finger
 * that had already begun to carry a player along his row. So the press is one
 * state machine, and the hook hands the view back only the verdict — the
 * reorder, the `onLongPress`, or an `isTap` that lets the click through to the
 * player's page.
 *
 * ## Why the hold is the destructive one
 *
 * Tapping a portrait used to take the player off the pitch, which put the
 * cheap gesture on the irreversible edit and left no gesture at all for
 * reading the player. Now the tap opens him and the hold benches him: the
 * edit costs deliberate effort, and the ring filling under the finger says so
 * before it commits.
 *
 * ## Why pointer events rather than HTML5 drag-and-drop
 *
 * `dragstart`/`drop` do not fire on touch at all, and the lineup is a phone
 * screen first. Pointer events are one code path for mouse, touch and pen, and
 * pointer capture means the gesture keeps working when the finger leaves the
 * portrait it started on — which it always does, since the point is to move it
 * somewhere else.
 *
 * ## Why the row reorders live
 *
 * The preview is applied on hover and committed on release, so the row shows
 * the outcome while the finger is still down. An insertion caret would have to
 * be read and translated; a row that has already moved does not.
 *
 * ## Why the ghost is positioned imperatively
 *
 * The floating portrait follows the pointer at screen refresh rate. Holding its
 * coordinates in state would re-render the whole pitch — the SVG turf included
 * — on every `pointermove`. Instead only *changes of order* are state; the
 * ghost's transform is written straight to the node.
 *
 * ## Where a player can be dropped
 *
 * On the pitch only in his own position's band: Kickbase slots are positional,
 * and a midfielder posted into a defender slot is silently dropped by the API.
 * The one exception is a benched player let go **on a fielded one**, whatever
 * that one plays: they change places, and the newcomer goes to his own band
 * rather than to where he was dropped. A fielded player can also be dropped on
 * the bench. A drag that ends anywhere else simply reverts — see
 * {@link DropTarget}.
 */
export function useLineupDrag<T extends DraggablePlayer>({
  items,
  bench,
  axis,
  onReorder,
  onLongPress,
  onBench,
  onField,
  onSwap,
  canField,
  canSwap,
}: {
  /** The fielded players. */
  items: T[]
  /** Everybody else — who can be carried onto the pitch. */
  bench: T[]
  /** Which way a row runs: across a portrait pitch, down a landscape one. */
  axis: 'x' | 'y'
  /** Called with the complete new id order once a drag is released. */
  onReorder: (orderedIds: string[]) => void
  /**
   * Called when a portrait has been held for {@link LONG_PRESS_MS} without
   * travelling — the gesture that takes a player off the pitch. Fires while the
   * finger is still down, which is what makes the hold feel like it *did*
   * something rather than like a tap that was slow.
   */
  onLongPress?: (player: T) => void
  /** A fielded player was let go over the bench. */
  onBench: (player: T) => void
  /** A benched player was let go in his own band, which had room. */
  onField: (player: T) => void
  /** A benched player was let go on a fielded one. */
  onSwap: (incoming: T, outgoing: T) => void
  /** Is there room for him without anyone making way? */
  canField: (player: T) => boolean
  /** Would the eleven still fit a formation after this exchange? */
  canSwap: (incoming: T, outgoing: T) => boolean
}): LineupDrag<T> {
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [source, setSource] = useState<'pitch' | 'bench'>('pitch')
  const [target, setTarget] = useState<DropTarget<T> | null>(null)
  const [previewIds, setPreviewIds] = useState<string[] | null>(null)
  /** Who is being held right now — the card draws its ring from this. */
  const [pressingId, setPressingId] = useState<string | null>(null)

  /** Where the gesture began, until it is known to be a drag. */
  const startRef = useRef<{
    pointerId: number
    x: number
    y: number
    player: T
    /** The portrait itself, so the hold can let go of the capture it took. */
    node: HTMLElement
    /** Pointer offset from the portrait's centre, so it does not jump. */
    grabX: number
    grabY: number
  } | null>(null)
  /** True once the threshold was passed — read by `isTap` in the click. */
  const didDragRef = useRef(false)
  /** True once a hold has fired — same effect on the click, different cause. */
  const didPressRef = useRef(false)
  /** The running hold, and the backstop that un-swallows a lost click. */
  const pressTimerRef = useRef<number | null>(null)
  const graceTimerRef = useRef<number | null>(null)
  const previewRef = useRef<string[] | null>(null)
  const ghostNodeRef = useRef<HTMLElement | null>(null)
  const ghostPointRef = useRef({ x: 0, y: 0 })

  const setPreview = useCallback((ids: string[] | null) => {
    previewRef.current = ids
    setPreviewIds(ids)
  }, [])

  const cancelPress = useCallback(() => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current)
      pressTimerRef.current = null
    }
    setPressingId(null)
  }, [])

  const stop = useCallback(() => {
    startRef.current = null
    ghostNodeRef.current = null
    cancelPress()
    setDraggingId(null)
    setTarget(null)
    setPreview(null)
  }, [cancelPress, setPreview])

  // Nothing survives the pitch going away: a hold that fired after unmount
  // would bench a player on a view the manager has already left.
  useEffect(
    () => () => {
      if (pressTimerRef.current !== null)
        window.clearTimeout(pressTimerRef.current)
      if (graceTimerRef.current !== null)
        window.clearTimeout(graceTimerRef.current)
    },
    [],
  )

  // Escape aborts mid-drag and puts the row back the way it was. `didDragRef`
  // deliberately stays set: the click that follows the release is still not a
  // tap, and must not remove the player.
  const isDragging = draggingId !== null
  useEffect(() => {
    if (!isDragging) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') stop()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [isDragging, stop])

  /**
   * The order to render.
   *
   * Falls back to `items` whenever the preview no longer describes exactly the
   * same set — a squad refetch landing mid-drag would otherwise render a stale
   * lineup, or drop a player from the pitch entirely.
   */
  const order = useMemo(() => {
    if (previewIds === null) return items
    const byId = new Map(items.map((item) => [item.id, item]))
    const mapped = previewIds
      .map((id) => byId.get(id))
      .filter((item): item is T => item !== undefined)
    return mapped.length === items.length ? mapped : items
  }, [items, previewIds])

  // Looked up on the side he was picked up from, so a refetch that moves or
  // sells him mid-drag takes the ghost away rather than leaving it hanging.
  const dragging =
    (source === 'pitch' ? order : bench).find(
      (item) => item.id === draggingId,
    ) ?? null

  /** See {@link CLICK_GRACE_MS}. The next `pointerdown` cancels it. */
  const startClickGrace = () => {
    if (graceTimerRef.current !== null)
      window.clearTimeout(graceTimerRef.current)
    graceTimerRef.current = window.setTimeout(() => {
      didPressRef.current = false
      didDragRef.current = false
    }, CLICK_GRACE_MS)
  }

  const moveGhost = (x: number, y: number) => {
    ghostPointRef.current = { x, y }
    const node = ghostNodeRef.current
    if (node !== null) {
      node.style.transform = `translate3d(${String(x)}px, ${String(y)}px, 0) translate(-50%, -50%)`
    }
  }

  const ghostRef = useCallback((node: HTMLElement | null) => {
    ghostNodeRef.current = node
    if (node === null) return
    const { x, y } = ghostPointRef.current
    node.style.transform = `translate3d(${String(x)}px, ${String(y)}px, 0) translate(-50%, -50%)`
  }, [])

  /**
   * What a release at this point would do — the single place the drop rules
   * live, read both for the preview on every move and for the edit itself on
   * release, so the two cannot disagree.
   */
  const targetAt = (
    x: number,
    y: number,
    player: T,
    from: 'pitch' | 'bench',
  ): DropTarget<T> | null => {
    // The ghost is `pointer-events-none`, so this reaches what is underneath.
    const element = document.elementFromPoint(x, y)
    if (element === null) return null

    const band = element.closest<HTMLElement>('[data-lineup-band]')
    const isOwnBand = band?.dataset.lineupBand === player.position

    if (from === 'pitch') {
      if (element.closest('[data-lineup-bench]') !== null)
        return { kind: 'bench' }
      return isOwnBand ? { kind: 'row' } : null
    }

    // A player under the pointer wins over the band he stands in: aiming at
    // somebody means him, even where there would be room beside him.
    const slot = element.closest<HTMLElement>('[data-lineup-player]')
    if (slot !== null) {
      const outgoing = items.find(
        (item) => item.id === slot.dataset.lineupPlayer,
      )
      return outgoing !== undefined && canSwap(player, outgoing)
        ? { kind: 'swap', outgoing }
        : null
    }
    return isOwnBand && canField(player) ? { kind: 'field' } : null
  }

  /**
   * The teammate the pointer is over, if he is to make room for `player`.
   *
   * The pointer has to be past the **middle** of that slot in the direction it
   * is travelling, which is what stops two neighbours from trading places over
   * and over while a finger rests on the boundary between them: once they have
   * swapped, the pointer has to travel half a slot back before the reverse
   * move arms again.
   */
  const reorderTargetId = (
    x: number,
    y: number,
    player: T,
    currentIds: readonly string[],
  ): string | null => {
    // Only asked inside the player's own band, so whoever is here is a
    // teammate of the same position.
    const slot = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>('[data-lineup-player]')
    const lineupPlayer = slot?.dataset.lineupPlayer
    if (slot == null || lineupPlayer === undefined) return null
    if (lineupPlayer === player.id) return null

    const rect = slot.getBoundingClientRect()
    const middle =
      axis === 'x' ? rect.left + rect.width / 2 : rect.top + rect.height / 2
    const at = axis === 'x' ? x : y
    const isForward =
      currentIds.indexOf(player.id) < currentIds.indexOf(lineupPlayer)
    if (isForward ? at < middle : at > middle) return null

    return lineupPlayer
  }

  const handleProps = (
    player: T,
    from: 'pitch' | 'bench',
  ): DragHandleProps => ({
    onPointerDown: (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      // A second finger must not take over the gesture the first one started.
      if (!event.isPrimary) return
      if (graceTimerRef.current !== null)
        window.clearTimeout(graceTimerRef.current)
      didDragRef.current = false
      didPressRef.current = false
      const node = event.currentTarget
      const rect = node.getBoundingClientRect()
      startRef.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        player,
        node,
        grabX: rect.left + rect.width / 2 - event.clientX,
        grabY: rect.top + rect.height / 2 - event.clientY,
      }
      // Capture, so the rest of the gesture is delivered here even though the
      // pointer immediately leaves this portrait.
      node.setPointerCapture(event.pointerId)

      // Nothing to hold a benched player for: he is already on the bench.
      if (from === 'bench') return

      // The hold starts counting from the first contact. It is armed for every
      // press, because a press is not yet a tap or a drag — whichever of the
      // three the gesture turns out to be, it starts exactly like this.
      setPressingId(player.id)
      pressTimerRef.current = window.setTimeout(() => {
        pressTimerRef.current = null
        const start = startRef.current
        if (start === null) return

        // The gesture is over the moment the hold lands: clearing `startRef`
        // is what makes the move and up handlers below ignore the rest of it,
        // so a finger that drifts afterwards cannot also start a drag.
        startRef.current = null
        setPressingId(null)
        didPressRef.current = true
        startClickGrace()

        // Hand the pointer back. The card is about to animate off the pitch,
        // and a capture held by a node that is unmounting pins events to it.
        if (start.node.hasPointerCapture(start.pointerId))
          start.node.releasePointerCapture(start.pointerId)

        // A bench is a destructive edit made without looking at a dialog, so
        // it gets the one confirmation a phone can give. Absent on desktop and
        // on iOS, where it is silently nothing.
        navigator.vibrate?.(12)

        onLongPress?.(start.player)
      }, LONG_PRESS_MS)
    },

    onPointerMove: (event) => {
      const start = startRef.current
      if (start === null || start.pointerId !== event.pointerId) return

      if (!didDragRef.current) {
        const travelX = event.clientX - start.x
        const travelY = event.clientY - start.y
        if (Math.hypot(travelX, travelY) < DRAG_THRESHOLD_PX) return
        // The bench is a strip that scrolls sideways. Under a finger that
        // direction belongs to the browser, which is about to claim it with a
        // `pointercancel`; only a pull towards the pitch picks a player up.
        if (
          from === 'bench' &&
          event.pointerType === 'touch' &&
          Math.abs(travelX) > Math.abs(travelY)
        )
          return
        // Travel means this was never a hold. Carrying a player along his row
        // and taking him off the pitch are different intentions, and the one
        // the finger is already expressing wins.
        cancelPress()
        didDragRef.current = true
        setSource(from)
        setDraggingId(player.id)
        if (from === 'pitch') setPreview(items.map((item) => item.id))
      }

      moveGhost(event.clientX + start.grabX, event.clientY + start.grabY)

      const next = targetAt(event.clientX, event.clientY, player, from)
      setTarget((current) => (isSameTarget(current, next) ? current : next))
      if (from === 'bench') return

      const original = items.map((item) => item.id)
      // Outside his own row a release would not move him along it, so the row
      // goes back to how it was rather than keeping the last place shown.
      if (next?.kind !== 'row') {
        setPreview(original)
        return
      }
      const current = previewRef.current ?? original
      const teammateId = reorderTargetId(
        event.clientX,
        event.clientY,
        player,
        current,
      )
      if (teammateId === null) return
      setPreview(moveTo(current, player.id, teammateId))
    },

    onPointerUp: (event) => {
      const start = startRef.current
      // Aborted with Escape, or ended by the hold: nothing left to commit.
      if (start === null) {
        if (didDragRef.current) startClickGrace()
        return
      }
      if (start.pointerId !== event.pointerId) return

      const pending = previewRef.current
      if (didDragRef.current) {
        const drop = targetAt(event.clientX, event.clientY, player, from)
        // A benched player who has just been fielded takes his card with him,
        // and a card that is gone sends no click to consume the verdict.
        startClickGrace()
        if (drop?.kind === 'row' && pending !== null) onReorder(pending)
        else if (drop?.kind === 'bench') onBench(player)
        else if (drop?.kind === 'field') onField(player)
        else if (drop?.kind === 'swap') onSwap(player, drop.outgoing)
      }
      stop()
    },

    onPointerCancel: (event) => {
      if (startRef.current?.pointerId === event.pointerId) stop()
    },

    onKeyDown: (event) => {
      // A bench card is a button, and Enter on it already fields the player.
      if (from === 'bench') return
      // Keyboard parity for the hold, which is as unreachable as a drag
      // without a pointer. Delete over a selected thing is the gesture every
      // other list on a keyboard uses for "take this one out".
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        onLongPress?.(player)
        return
      }
      // Keyboard parity for the same edit: a drag is unreachable without a
      // pointer, and the arrows read as "move him along the row".
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const row = items.filter((item) => item.position === player.position)
      const index = row.findIndex((item) => item.id === player.id)
      const neighbour = row[index + (event.key === 'ArrowLeft' ? -1 : 1)]
      if (neighbour === undefined) return
      event.preventDefault()
      onReorder(
        moveTo(
          items.map((item) => item.id),
          player.id,
          neighbour.id,
        ),
      )
    },

    // The portrait contains an `<img>` inside a link, both of which the
    // browser would happily start a native drag on, cancelling the pointer
    // capture halfway through.
    draggable: false,
    onDragStart: (event) => {
      event.preventDefault()
    },

    // A hold on a link is the browser's own gesture too — the context menu on
    // a desktop, the link callout on a phone. Here the hold means something
    // else, so the native one is refused.
    onContextMenu: (event) => {
      event.preventDefault()
    },
  })

  return {
    order,
    dragging,
    source,
    target: dragging === null ? null : target,
    pressingId,
    ghostRef,
    dragProps: (player) => ({
      'data-lineup-player': player.id,
      ...handleProps(player, 'pitch'),
    }),
    benchDragProps: (player) => handleProps(player, 'bench'),
    // Reading the flags also clears them. A drag that produced no click at all
    // would otherwise leave one set, and the next activation of *any* portrait
    // — a keyboard Enter, which has no `pointerdown` to reset it — would be
    // swallowed as if it were the tail of that drag. The hold's flag carries a
    // timed backstop for the same reason; see `CLICK_GRACE_MS`.
    isTap: () => {
      const wasGesture = didDragRef.current || didPressRef.current
      didDragRef.current = false
      didPressRef.current = false
      return !wasGesture
    },
  }
}
