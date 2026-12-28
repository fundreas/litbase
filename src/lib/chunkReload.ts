/**
 * Recovering from a deploy that happened under an open tab.
 *
 * Every page is its own hashed chunk, and a deploy deletes the old ones. A tab
 * that was loaded before the deploy still holds the old `index.html`, so the
 * first navigation to a page it has not visited yet asks for a file that is
 * gone. Nothing inside the running app can fix that — `React.lazy` even caches
 * the rejection, so re-rendering the page fails the same way forever. Only a
 * fresh `index.html` knows the new filenames, hence a full reload.
 */

const STORAGE_KEY = 'litbase:chunk-reload-at'

/** A second failure this soon after a reload means reloading does not help. */
const RETRY_AFTER_MS = 30_000

let reloading = false

/** Chrome, Firefox and Safari each word a failed `import()` differently. */
const CHUNK_ERROR =
  /dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading chunk \S+ failed/i

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR.test(error.message)
}

/** True once a reload is under way — there is nothing worth rendering then. */
export function isReloadingForChunk(): boolean {
  return reloading
}

/**
 * Reloads the page, at most once per {@link RETRY_AFTER_MS}, so a chunk that
 * is missing for another reason (offline, a broken deploy) ends at the error
 * screen instead of in a reload loop. Returns whether a reload was started.
 */
export function reloadForChunkError(): boolean {
  if (reloading) return true

  try {
    const last = Number(sessionStorage.getItem(STORAGE_KEY) ?? 0)
    if (Date.now() - last < RETRY_AFTER_MS) return false
    sessionStorage.setItem(STORAGE_KEY, String(Date.now()))
  } catch {
    // No session storage, no loop guard — better to show the error.
    return false
  }

  reloading = true
  window.location.reload()
  return true
}
