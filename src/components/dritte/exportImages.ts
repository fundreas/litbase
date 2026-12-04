import { createContext, useContext } from 'react'

import { exportImageUrl } from '@/lib/dritteHalbzeit/share'
import { env } from '@/lib/env'

/**
 * **The faces, fetched before the card is drawn** — the other half of
 * [sharing a card](../../../docs/pages/dritte-halbzeit.md#teilen).
 *
 * The export never lets the screenshot library go and get an image. Every
 * portrait, crest and avatar the page needs is fetched **first**, through the
 * [`/kb-cdn/` proxy](../../../docs/infrastructure.md#configuration), and
 * turned into a `data:` URL; the off-screen copy of the card is then rendered
 * with nothing but data URLs in it. Two things follow, and both are the
 * reason it is done this way round:
 *
 *  - **A failed image cannot fail the export.** A fetch that is refused —
 *    because the proxy is not deployed, because the path is dead, because the
 *    phone dropped off the network — simply has no entry in the map, and the
 *    face falls back to its initials exactly as
 *    [`Avatar`](../ui/Avatar.tsx) does on screen. The card still becomes a
 *    PNG, with one circle of initials in it.
 *  - **The canvas cannot be tainted.** A `data:` URL is same-origin by
 *    definition, so there is no cross-origin image in the tree at the moment
 *    `domToBlob` reads the canvas back.
 *
 * The fallback is spelled out again here rather than reached for in `Avatar`
 * because Radix's is *asynchronous*: it appears when the `<img>` fires
 * `error`, which is a frame or two after the snapshot would have been taken.
 * What the export needs is a decision already made.
 */

/** Original image reference → the data URL to draw it from, where there is one. */
export type ExportImages = ReadonlyMap<string, string>

export const ExportImagesContext = createContext<ExportImages | null>(null)

/**
 * The prefetched faces, or `null` on screen.
 *
 * `null` is what tells [`FaceBlock`](./StoryParts.tsx) it is being drawn for a
 * reader rather than for a picture, so the live card keeps loading its images
 * straight off the CDN and the proxy carries nothing but exports.
 */
export function useExportImages(): ExportImages | null {
  return useContext(ExportImagesContext)
}

/* -------------------------------------------------------------------------- */

/** Past this, a portrait is assumed to be something other than a portrait. */
const MAX_IMAGE_BYTES = 4_000_000

/** One image is never worth holding the share button up for longer. */
const FETCH_TIMEOUT_MS = 6_000

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      resolve(String(reader.result))
    }
    reader.onerror = () => {
      reject(new Error('could not read the image'))
    }
    reader.readAsDataURL(blob)
  })
}

async function fetchOne(src: string): Promise<string | undefined> {
  const url = exportImageUrl(src, {
    cdnBaseUrl: env.cdnBaseUrl,
    cdnExportBaseUrl: env.cdnExportBaseUrl,
  })
  try {
    const response = await fetch(url, {
      // `force-cache` because these paths are content-hashed: the same crest
      // on four rows, and on the next card, is fetched once per session.
      cache: 'force-cache',
      credentials: 'omit',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (!response.ok) return undefined
    const blob = await response.blob()
    if (blob.size === 0 || blob.size > MAX_IMAGE_BYTES) return undefined
    return await readAsDataUrl(blob)
  } catch {
    // Every failure here is the same failure as far as the card is concerned:
    // this face is drawn as initials. A refused CORS fetch throws a TypeError
    // that carries nothing worth reporting, so nothing is reported.
    return undefined
  }
}

/**
 * Fetch what the page needs, all at once, and never reject.
 *
 * The map is missing an entry for every image that could not be had, which is
 * the signal {@link ExportAvatar} reads.
 */
export async function loadExportImages(
  sources: readonly string[],
): Promise<ExportImages> {
  const entries = await Promise.all(
    sources.map(async (src) => [src, await fetchOne(src)] as const),
  )
  return new Map(
    entries.filter(
      (entry): entry is readonly [string, string] => entry[1] !== undefined,
    ),
  )
}
