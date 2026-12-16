import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ShareButton } from '@/components/dritte/ShareButton'
import { StoryPage } from '@/components/dritte/StoryPage'
import { cn } from '@/lib/cn'
import {
  dayLabel,
  DRITTE_HALBZEIT,
  type StoryIdentity,
} from '@/lib/story/identity'
import { alleKarten } from '@/lib/story/order'
import type { AnyStoryPage } from '@/lib/story/types'

/**
 * **The story, a page at a time** — the
 * [Dritte Halbzeit](../../../docs/pages/dritte-halbzeit.md) player.
 *
 * Four ways through it, which is three more than a carousel usually offers
 * because this is read on a phone, in a bar, one-handed:
 *
 *  - **Tap.** The right two-thirds go forward, the left third back. The split
 *    is uneven on purpose: forward is what almost every tap means, so it gets
 *    the thumb's natural landing zone, and back is deliberately the smaller
 *    target. It is read off the tap's own x-coordinate rather than from two
 *    invisible buttons over the page — see the note on the page layer below.
 *  - **Swipe.** A horizontal drag over a threshold turns the page. Written
 *    here rather than reached for from
 *    [`SwipePager`](../ui/SwipePager.tsx): that component drags the *content
 *    well* of a scrolling page and bleeds to the well's padding, where this is
 *    a full-screen layer that owns both axes.
 *  - **Arrow keys**, for the desktop, and **Escape** to leave.
 *
 * **The segments are not a control.** They were — each one a tap target that
 * jumped to its page — and they are now a plain progress bar, because Andreas
 * asked for them to sit *above* the card rather than float over it. A row of
 * sixteen two-pixel targets is not something anybody hits on purpose on a
 * phone anyway; the way back is a tap on the left third, which is what the
 * gesture is for.
 *
 * **Nothing advances on its own.** An auto-playing story is a thing to chase;
 * a report about your own weekend is a thing to read at your own speed, and
 * the numbers on these pages take longer to take in than a photograph. The
 * segments therefore show *where you are*, not a timer running out.
 *
 * **There is no replay button.** The last page used to offer *Nochmal*; it
 * floated over the honours, which are the one page a reader actually stops on,
 * and the way back is the segments — any of which jumps straight to its page.
 * A reader who wants the whole thing again taps the first segment.
 *
 * ## The chrome sits above the card, not on it
 *
 * The bar used to be a layer over the page: the card filled the whole screen
 * and the segments, the share button and the ✗ floated on top of its first
 * two centimetres — which is exactly where a card's emoji, kicker and title
 * are. On a page with a long title the two collided. The bar is now a **row
 * of the column**, and the card gets what is left: nothing overlaps, and the
 * card's own masthead starts where the chrome ends.
 *
 * ## Alle Karten
 *
 * The story is sixteen pages out of fifty-odd that were built. The rest are
 * not thrown away: one more page after the closing one lists them, and a tap
 * on a row opens it. That page is appended **here** rather than built by a
 * builder, because nothing can know which pages were dropped until the
 * selection has run — see [`alleKarten`](../../lib/story/order.ts).
 *
 * ## The page behind a row
 *
 * A ranking row may carry a `detail` page — *Hätte, hätte, Fahrradkette*
 * opens each manager's perfect eleven that way. It is mounted as the page
 * right after its ranking, so the segments grow by one, the share button
 * exports it like any card, and the way back is the gesture that is always
 * the way back.
 *
 * ## Why the body is a component of its own
 *
 * Radix unmounts the portal when the dialog closes, so the page index lives
 * inside it and is simply gone when the story is shut — rather than being
 * reset by an effect on the way back in, which would mean a render where the
 * reader sees the page they left before being bounced to the first one.
 */

/** How far a drag has to travel before it counts as a page turn. */
const SWIPE_MIN = 48

/** A drag steeper than this is the reader scrolling the body, not turning. */
const SWIPE_SLOPE = 1

/** Past this much travel a touch stops being a tap. */
const TAP_SLOP = 8

/** The left share of the page that goes **back**; the rest goes forward. */
const BACK_SHARE = 1 / 3

export function StoryPlayer({
  pages,
  dropped = [],
  day,
  leagueName,
  story = DRITTE_HALBZEIT,
  open,
  onOpenChange,
}: {
  pages: AnyStoryPage[]
  /**
   * The pages a builder filled and the selection left out. They become the
   * *Alle Karten* overview after the last page, each one openable.
   */
  dropped?: AnyStoryPage[]
  day: number
  /** Named in the footer of a shared card, so it says which league it is. */
  leagueName?: string
  /**
   * Which story this is. The player draws pages and never asks what they are
   * about, so this is the only thing that differs between the two features
   * that reach for it — see [`identity.ts`](../../lib/story/identity.ts).
   */
  story?: StoryIdentity
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/90 data-[state=open]:animate-fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col bg-black data-[state=open]:animate-fade-in"
        >
          <Dialog.Title className="sr-only">
            {story.name} — {dayLabel(story, day)}
          </Dialog.Title>
          <Story
            pages={pages}
            dropped={dropped}
            day={day}
            leagueName={leagueName}
            story={story}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Story({
  pages,
  dropped,
  day,
  leagueName,
  story,
}: {
  pages: AnyStoryPage[]
  dropped: AnyStoryPage[]
  day: number
  leagueName?: string
  story: StoryIdentity
}) {
  const [index, setIndex] = useState(0)
  /**
   * The dropped page the reader opened out of *Alle Karten*, if any.
   *
   * It is appended as one more page rather than pushed onto a stack: a reader
   * who taps a row, reads it and swipes back lands on the overview, which is
   * where they came from and where the next row they want is.
   */
  const [extra, setExtra] = useState<AnyStoryPage | null>(null)

  /**
   * The page behind a ranking row the reader tapped — a manager's perfect
   * eleven, say — and the page it was opened from.
   *
   * Mounted **directly after its parent**, the same trick as the extra above:
   * one tap back, or one swipe, is the way to the ranking again, and a second
   * row tapped there replaces it rather than stacking up.
   */
  const [detail, setDetail] = useState<{
    page: AnyStoryPage
    parentId: string
  } | null>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  /** A touch that travelled is a scroll or a swipe, never a tap. */
  const swallowClick = useRef(false)

  const overview = alleKarten(dropped)
  const base: AnyStoryPage[] = [
    ...pages,
    ...(overview === null ? [] : [overview]),
    ...(extra === null ? [] : [extra]),
  ]
  const parentAt =
    detail === null
      ? -1
      : base.findIndex((entry) => entry.id === detail.parentId)
  const sequence: AnyStoryPage[] =
    detail === null || parentAt < 0
      ? base
      : [
          ...base.slice(0, parentAt + 1),
          detail.page,
          ...base.slice(parentAt + 1),
        ]
  const last = sequence.length - 1

  const go = (to: number) => {
    setIndex(Math.max(0, Math.min(last, to)))
  }

  /** Open one of the dropped pages, as the page after the overview. */
  const openDropped = (id: string) => {
    const page = dropped.find((entry) => entry.id === id)
    if (page === undefined) return
    setExtra(page)
    // A detail hangs off the page it was opened from; with a new extra that
    // page may be gone, and the indices below assume none is mounted.
    setDetail(null)
    // The overview is the second-to-last entry once an extra is mounted, so
    // the extra's own index is one past wherever the overview sits.
    setIndex(pages.length + 1)
  }

  /** Open the page behind a row, right after the page the row is on. */
  const openDetail = (parentId: string, page: AnyStoryPage) => {
    const at = base.findIndex((entry) => entry.id === parentId)
    if (at < 0) return
    setDetail({ page, parentId })
    setIndex(at + 1)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        setIndex((current) => Math.min(last, current + 1))
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setIndex((current) => Math.max(0, current - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [last])

  const page = sequence[index]
  if (page === undefined) return null

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onTouchStart={(event) => {
        const touch = event.touches[0]
        drag.current =
          event.touches.length === 1 && touch !== undefined
            ? { x: touch.clientX, y: touch.clientY }
            : null
      }}
      onTouchEnd={(event) => {
        const from = drag.current
        const touch = event.changedTouches[0]
        drag.current = null
        if (from === null || touch === undefined) return
        const dx = touch.clientX - from.x
        const dy = touch.clientY - from.y
        if (Math.abs(dx) > TAP_SLOP || Math.abs(dy) > TAP_SLOP) {
          swallowClick.current = true
        }
        if (Math.abs(dx) < SWIPE_MIN) return
        if (Math.abs(dy) > Math.abs(dx) * SWIPE_SLOPE) return
        go(dx < 0 ? index + 1 : index - 1)
      }}
    >
      {/* Above the card, in the flow — see the note at the top of this file.
          The black band it sits in is the dialog's own background, which is
          what makes the bar read as the player's chrome rather than as part
          of whichever card is showing. */}
      <div className="relative z-20 flex shrink-0 flex-col pt-safe">
        <div className="flex items-center gap-3 px-3 pt-3 pb-2">
          {/* A progress bar, not a control: `aria-hidden`, because the two
              buttons below already give a screen reader a way through the
              story and "Seite 4 von 17" is announced by the dialog title. */}
          <div
            aria-hidden="true"
            className="flex min-w-0 flex-1 items-center gap-1"
          >
            {sequence.map((entry, position) => (
              <span
                key={entry.id}
                className={cn(
                  'block h-1 min-w-0 flex-1 rounded-full transition-colors',
                  position <= index ? 'bg-white' : 'bg-white/30',
                )}
              />
            ))}
          </div>
          {/* Off-screen but focusable: the gesture is a tap anywhere on the
              page, which a keyboard cannot make and a screen reader will not
              announce. These two are how both reach it. */}
          <button
            type="button"
            aria-label="Zurück"
            className="sr-only"
            onClick={() => {
              go(index - 1)
            }}
          />
          <button
            type="button"
            aria-label="Weiter"
            className="sr-only"
            onClick={() => {
              go(index + 1)
            }}
          />
          {/* The share button is chrome too, and for the same reason the ✗
              is: a sibling of the tap layer rather than a child of it, so a
              tap on it hands a card to a group chat instead of turning the
              page. It is keyed on the page so a turn cancels the export in
              flight with the card it belonged to. */}
          {/* *Alle Karten* is navigation, not a card — there is nothing on
              it worth sending to a group chat. */}
          {page.shape !== 'index' && (
            <ShareButton
              key={page.id}
              page={page}
              day={day}
              leagueName={leagueName}
              story={story}
            />
          )}
          <Dialog.Close
            aria-label="Bericht schließen"
            className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={20} />
          </Dialog.Close>
        </div>
      </div>
      {/*
        The page fills what the chrome leaves, and **the turn is a click on
        the page itself** rather than on a pair of invisible buttons over it.

        Those buttons covered the whole screen, and that made every page with
        a list unscrollable on a phone: a finger landing on the button could
        not pan the box underneath it, because the box was not the button's
        scrollable ancestor. Reading the tap's own x-coordinate costs one
        comparison and gives the rows their scroll back. The chrome keeps its
        own taps by being a sibling — a click on the ✗ never reaches here.

        Keyboard and screen-reader users are served by the two off-screen
        controls in the bar above, so nothing is lost by the overlays going.
      */}
      <div
        className="relative min-h-0 flex-1"
        onClick={(event) => {
          // A drag that scrolled the list ends in a click on some browsers;
          // turning the page then would be the opposite of what was asked.
          if (swallowClick.current) {
            swallowClick.current = false
            return
          }
          const { left, width } = event.currentTarget.getBoundingClientRect()
          const isBack = event.clientX - left < width * BACK_SHARE
          go(isBack ? index - 1 : index + 1)
        }}
      >
        <StoryPage
          key={page.id}
          page={page}
          onSelect={openDropped}
          onOpen={(detailPage) => {
            openDetail(page.id, detailPage)
          }}
        />
      </div>
    </div>
  )
}
