import { Share2 } from 'lucide-react'
import { useState } from 'react'

import { useCardImage } from '@/components/dritte/useCardImage'
import { Spinner } from '@/components/ui/Spinner'
import {
  chooseShareMethod,
  shareToast,
  type ShareOutcome,
} from '@/lib/dritteHalbzeit/share'
import type { ReportPage } from '@/lib/dritteHalbzeit/types'

/**
 * **Teilen** — one button per card, and the three ways a browser will take an
 * image. See [the docs](../../../docs/pages/dritte-halbzeit.md#teilen).
 *
 * The button itself does almost nothing, which is the design: the PNG was
 * already made by [`useCardImage`](./useCardImage.tsx) while the reader was
 * looking at the card, because iOS opens a share sheet only inside the user
 * activation of the tap that asked for it and no amount of rendering fits
 * inside one. A tap on a ready button is `navigator.share(file)` and nothing
 * else.
 *
 * A tap on a button that is **not** ready does not fail and does not queue:
 * the spinner is already saying what is happening, and the share goes on the
 * next tap. Queueing would open a share sheet seconds after the gesture that
 * asked for it — on iOS it would not open at all, because by then the
 * activation is spent.
 *
 * ## Where it sits
 *
 * Bottom right, floating, in the player's chrome layer rather than on the
 * card. Three things follow from that and all three were requirements: it is
 * in the same place on every page, it is where a thumb already is, and it
 * costs the card no layout — the card does not know it is there. Being a
 * sibling of the tap layer rather than a child of it is also what keeps a tap
 * on it from turning the page, and being outside the
 * [exported copy](./StoryExportCard.tsx) is why it is not in the picture.
 */

/** How long the fallback line stays up. */
const TOAST_MS = 2600

/** A share sheet the reader closed is not a failure — see `AbortError`. */
function isCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

function canShareFiles(file: File): boolean {
  return (
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  )
}

function canCopyImage(): boolean {
  return (
    typeof ClipboardItem === 'function' &&
    typeof navigator.clipboard?.write === 'function'
  )
}

function download(file: File): void {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  // The object URL is the only thing here that leaks if it is forgotten, and
  // the click has already read it by the time the task runs.
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 0)
}

async function handOver(file: File, text: string): Promise<ShareOutcome> {
  const method = chooseShareMethod({
    canShareFiles: canShareFiles(file),
    canCopyImage: canCopyImage(),
  })

  if (method === 'share') {
    try {
      await navigator.share({ files: [file], text })
      return 'shared'
    } catch (error) {
      if (isCancelled(error)) return 'cancelled'
      // A sheet that refused the file — some Android builds do, for a type
      // they have no target for — is not the end of it: fall through to the
      // clipboard and the download below.
    }
  }

  if (method !== 'download') {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ [file.type]: file }),
      ])
      return 'copied'
    } catch {
      // Safari refuses a clipboard write that did not start in a gesture, and
      // Firefox has no image clipboard at all. Both get the download.
    }
  }

  try {
    download(file)
    return 'downloaded'
  } catch {
    return 'failed'
  }
}

export function ShareButton({
  page,
  day,
  leagueName,
}: {
  page: ReportPage
  day: number
  leagueName?: string
}) {
  const image = useCardImage({ page, day, leagueName })
  const [toast, setToast] = useState<string | undefined>(undefined)
  const [isSharing, setSharing] = useState(false)

  const isBusy = image.status === 'pending' || isSharing

  const say = (line: string | undefined) => {
    setToast(line)
    if (line !== undefined) {
      setTimeout(() => {
        setToast((current) => (current === line ? undefined : current))
      }, TOAST_MS)
    }
  }

  const onClick = () => {
    if (isSharing) return
    if (image.status === 'pending') return
    if (image.file === undefined) {
      // `idle` is the settle delay not yet elapsed, `failed` a render that
      // did not work. Both are answered by starting one now.
      image.retry()
      return
    }

    const file = image.file
    setSharing(true)
    void handOver(
      file,
      `Dritte Halbzeit — ${page.title}, ${String(day)}. Spieltag`,
    )
      .then((outcome) => {
        say(shareToast(outcome))
      })
      .finally(() => {
        setSharing(false)
      })
  }

  return (
    <>
      {image.stage}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-end gap-2 px-3 pb-safe">
        {toast !== undefined && (
          <p
            role="status"
            className="pointer-events-none mx-auto max-w-full truncate rounded-full bg-black/75 px-4 py-2 text-sm font-medium text-white backdrop-blur-sm"
          >
            {toast}
          </p>
        )}
        <button
          type="button"
          aria-label="Karte teilen"
          aria-busy={isBusy}
          onClick={onClick}
          className="pointer-events-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition-colors hover:bg-black/55"
          style={{ boxShadow: '0 2px 10px rgb(0 0 0 / 0.35)' }}
        >
          {isBusy ? <Spinner size={20} /> : <Share2 size={20} />}
        </button>
      </div>
    </>
  )
}
