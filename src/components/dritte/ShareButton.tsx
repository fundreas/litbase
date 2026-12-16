import { Share2 } from 'lucide-react'
import { useState } from 'react'

import { useCardImage } from '@/components/dritte/useCardImage'
import { Spinner } from '@/components/ui/Spinner'
import {
  chooseShareMethod,
  shareToast,
  type ShareOutcome,
} from '@/lib/dritteHalbzeit/share'
import {
  dayLabel,
  DRITTE_HALBZEIT,
  type StoryIdentity,
} from '@/lib/story/identity'
import type { AnyStoryPage } from '@/lib/story/types'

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
 * Top right, in the player's chrome bar beside the ✗. It began bottom right,
 * where a thumb already is, but a floating button down there covers the last
 * line of a card — and the last line is usually the point. Up here it is in
 * the same place on every page, it costs the card no layout, and the bar was
 * already reserved space. Being a sibling of the tap layer rather than a
 * child of it is what keeps a tap on it from turning the page, and being
 * outside the [exported copy](./StoryExportCard.tsx) is why it is not in the
 * picture.
 *
 * The toast is the one piece that cannot sit in the bar: it is a sentence,
 * not an icon. It hangs under the bar instead, anchored to the chrome layer.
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
  story = DRITTE_HALBZEIT,
}: {
  page: AnyStoryPage
  day: number
  leagueName?: string
  story?: StoryIdentity
}) {
  const image = useCardImage({ page, day, leagueName, story })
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
      `${story.name} — ${page.title}, ${dayLabel(story, day)}`,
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
      <button
        type="button"
        aria-label="Karte teilen"
        aria-busy={isBusy}
        onClick={onClick}
        className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 transition-colors hover:bg-white/10 hover:text-white"
      >
        {isBusy ? <Spinner size={20} /> : <Share2 size={20} />}
      </button>
      {toast !== undefined && (
        <p
          role="status"
          className="pointer-events-none absolute inset-x-0 top-full mx-auto mt-2 w-fit max-w-[calc(100%-1.5rem)] truncate rounded-full bg-black/75 px-4 py-2 text-sm font-medium text-white backdrop-blur-sm"
        >
          {toast}
        </p>
      )}
    </>
  )
}
