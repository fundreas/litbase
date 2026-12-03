import * as Dialog from '@radix-ui/react-dialog'
import { RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { StoryPage } from '@/components/dritte/StoryPage'
import { cn } from '@/lib/cn'
import type { ReportPage } from '@/lib/dritteHalbzeit/types'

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
 *    target.
 *  - **Swipe.** A horizontal drag over a threshold turns the page. Written
 *    here rather than reached for from
 *    [`SwipePager`](../ui/SwipePager.tsx): that component drags the *content
 *    well* of a scrolling page and bleeds to the well's padding, where this is
 *    a full-screen layer that owns both axes.
 *  - **Arrow keys**, for the desktop, and **Escape** to leave.
 *  - **The segments** at the top, each one a tap target of its own.
 *
 * **Nothing advances on its own.** An auto-playing story is a thing to chase;
 * a report about your own weekend is a thing to read at your own speed, and
 * the numbers on these pages take longer to take in than a photograph. The
 * segments therefore show *where you are*, not a timer running out.
 *
 * The last page offers *Nochmal*, because the second read is where you notice
 * the page you tapped past.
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

export function StoryPlayer({
  pages,
  day,
  open,
  onOpenChange,
}: {
  pages: ReportPage[]
  day: number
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
            Dritte Halbzeit — {day}. Spieltag
          </Dialog.Title>
          <Story pages={pages} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Story({ pages }: { pages: ReportPage[] }) {
  const [index, setIndex] = useState(0)
  const drag = useRef<{ x: number; y: number } | null>(null)

  const last = pages.length - 1
  const atEnd = index >= last

  const go = (to: number) => {
    setIndex(Math.max(0, Math.min(last, to)))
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

  const page = pages[index]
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
        if (Math.abs(dx) < SWIPE_MIN) return
        if (Math.abs(dy) > Math.abs(dx) * SWIPE_SLOPE) return
        go(dx < 0 ? index + 1 : index - 1)
      }}
    >
      {/* The page fills the layer; the chrome floats over it, so a page's own
          field colour runs edge to edge behind the segments. */}
      <div className="absolute inset-0">
        <StoryPage key={page.id} page={page} bottomInset={atEnd} />
      </div>

      {/* Tap zones. Under the chrome in the stack so the ✗ and the segments
          keep their own taps, and above the page so a tap anywhere else turns
          it. */}
      <button
        type="button"
        aria-label="Zurück"
        className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-default focus-visible:outline-none"
        onClick={() => {
          go(index - 1)
        }}
      />
      <button
        type="button"
        aria-label="Weiter"
        className="absolute inset-y-0 right-0 z-10 w-2/3 cursor-default focus-visible:outline-none"
        onClick={() => {
          go(index + 1)
        }}
      />

      <div className="pointer-events-none relative z-20 flex flex-col pt-safe">
        <div className="flex items-center gap-3 px-3 pt-3">
          <div
            className="pointer-events-auto flex min-w-0 flex-1 gap-1"
            role="tablist"
            aria-label="Seiten"
          >
            {pages.map((entry, position) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={position === index}
                aria-label={entry.title}
                onClick={() => {
                  go(position)
                }}
                className="h-6 min-w-0 flex-1"
              >
                <span
                  className={cn(
                    'block h-1 rounded-full transition-colors',
                    position <= index ? 'bg-white' : 'bg-white/30',
                  )}
                />
              </button>
            ))}
          </div>
          <Dialog.Close
            aria-label="Bericht schließen"
            className="pointer-events-auto -mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={20} />
          </Dialog.Close>
        </div>
      </div>

      {atEnd && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center pb-safe">
          <button
            type="button"
            onClick={() => {
              go(0)
            }}
            className="pointer-events-auto m-4 inline-flex h-11 items-center gap-2 rounded-xl bg-black/35 px-5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/55"
          >
            <RotateCcw size={16} aria-hidden="true" />
            Nochmal
          </button>
        </div>
      )}
    </div>
  )
}
