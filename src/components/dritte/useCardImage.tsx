import { useEffect, useRef, useState } from 'react'

import {
  loadExportImages,
  type ExportImages,
} from '@/components/dritte/exportImages'
import {
  EXPORT_WIDTH,
  StoryExportCard,
} from '@/components/dritte/StoryExportCard'
import {
  freezePage,
  pageImageSources,
  shareFileName,
} from '@/lib/dritteHalbzeit/share'
import {
  daySlug,
  DRITTE_HALBZEIT,
  type StoryIdentity,
} from '@/lib/story/identity'
import type { AnyStoryPage } from '@/lib/story/types'

/**
 * **The card's PNG, made before it is asked for.**
 *
 * iOS opens a share sheet only inside the *user activation* of the tap that
 * asked for it, and that activation does not survive an `await` of any length
 * — which rendering a card to a canvas certainly is. So the image cannot be
 * made in the handler: it is made while the reader is still looking at the
 * card, and the tap does nothing but hand over a `File` that already exists.
 *
 * That is the whole shape of this hook. It watches the page the player is
 * showing, waits for it to settle, fetches the faces, renders an off-screen
 * [copy of the card](./StoryExportCard.tsx), turns it into a PNG, and holds
 * the result until the page changes. The
 * [button](./ShareButton.tsx) reads `status` and shares `file`.
 *
 * ## Why it waits
 *
 * `SETTLE_MS` is longer than the page's own count-up for a reason that is not
 * the count-up — [`freezePage`](../../lib/dritteHalbzeit/share.ts) already
 * takes care of that. It is that a reader tapping through ten pages to find
 * the one they want would otherwise start ten exports, each fetching a dozen
 * portraits. Waiting until a card has actually been *looked at* costs the one
 * reader who shares the first page a second of spinner, and saves everyone
 * else the other nine renders.
 */

/** How long a card has to be on screen before it is worth exporting. */
const SETTLE_MS = 700

/** The PNG's pixel density. 540 × 2 = 1080 wide. */
const EXPORT_SCALE = 2

export type CardImageStatus = 'idle' | 'pending' | 'ready' | 'failed'

export interface CardImage {
  status: CardImageStatus
  /** The finished PNG, once `status` is `ready`. */
  file?: File
  /** Render it now — what the first tap on a not-yet-ready button does. */
  retry: () => void
  /** Mount this inside the player; it is the off-screen copy being measured. */
  stage: React.ReactNode
}

/** Two frames: one for React to commit the copy, one for the browser to lay it out. */
function nextLayout(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        resolve()
      })
    })
  })
}

export function useCardImage({
  page,
  day,
  leagueName,
  story = DRITTE_HALBZEIT,
}: {
  page: AnyStoryPage
  day: number
  leagueName?: string
  story?: StoryIdentity
}): CardImage {
  const [status, setStatus] = useState<CardImageStatus>('idle')
  const [file, setFile] = useState<File | undefined>(undefined)
  const [staged, setStaged] = useState<
    { page: AnyStoryPage; images: ExportImages } | undefined
  >(undefined)

  const host = useRef<HTMLDivElement | null>(null)
  /** Bumped by {@link CardImage.retry} to re-enter the effect. */
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    /**
     * A reader who turns the page has said they do not want the card they
     * left. Every step below checks this before touching state, so a
     * `domToBlob` that resolves for a page nobody is on simply ends.
     */
    let cancelled = false

    const timer = setTimeout(() => {
      void (async () => {
        setStatus('pending')
        try {
          const images = await loadExportImages(pageImageSources(page))
          if (cancelled) return

          setStaged({ page: freezePage(page), images })
          await nextLayout()
          if (cancelled) return

          const node = host.current?.firstElementChild
          if (!(node instanceof HTMLElement)) {
            throw new Error('the export card did not render')
          }

          // Loaded lazily and only here: a reader who never opens a report
          // never downloads the screenshot library, and one who opens it pays
          // for it while they are reading the first page.
          const { domToBlob } = await import('modern-screenshot')
          const blob = await domToBlob(node, {
            scale: EXPORT_SCALE,
            width: EXPORT_WIDTH,
            // Every image in the tree is already a `data:` URL — see
            // [`exportImages`](./exportImages.ts) — so the library never
            // fetches anything, and the CDN's missing CORS header cannot
            // reach this far.
            //
            // `font: false` for the same reason, the other way round: this
            // app ships **no** `@font-face` at all. Its type is Inter where a
            // phone has it and the system sans everywhere else, which is what
            // the clone inherits anyway. Left on, the library would walk
            // every stylesheet looking for fonts that are not there.
            font: false,
            backgroundColor: null,
            type: 'image/png',
          })
          if (cancelled) return

          setFile(
            new File(
              [blob],
              shareFileName({
                day,
                leagueName,
                pageTitle: page.title,
                story: story.slug,
                dayPart: daySlug(story, day),
              }),
              { type: 'image/png' },
            ),
          )
          setStatus('ready')
        } catch {
          // Nothing here is worth a line in the console: the one thing the
          // reader can do about a card that would not render is tap again,
          // and `failed` is what offers them that.
          if (!cancelled) setStatus('failed')
        } finally {
          if (!cancelled) setStaged(undefined)
        }
      })()
    }, SETTLE_MS)

    return () => {
      clearTimeout(timer)
      // Anything still in flight belongs to a page that is no longer showing.
      cancelled = true
    }
  }, [page, day, leagueName, story, attempt])

  return {
    status,
    file,
    retry: () => {
      setAttempt((value) => value + 1)
    },
    stage:
      staged === undefined ? null : (
        <div
          ref={host}
          aria-hidden="true"
          // Off to the side rather than hidden: `display: none` and
          // `visibility: hidden` give a node no layout at all, and
          // `opacity: 0` is a computed style the clone would faithfully copy.
          // A card parked ten thousand pixels to the left is laid out exactly
          // as it would be on screen, and is on nobody's screen.
          style={{
            position: 'fixed',
            left: -10_000,
            top: 0,
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <StoryExportCard
            page={staged.page}
            images={staged.images}
            day={day}
            leagueName={leagueName}
            story={story}
          />
        </div>
      ),
  }
}
