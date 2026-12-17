import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

/**
 * **Navigation state that starts a story on arrival — once.**
 *
 * Pass as `<Link state={START_ON_ARRIVAL}>` or `navigate(to, { state:
 * START_ON_ARRIVAL })` from a link that already *is* the tap on the story's
 * button — the activity feed's report row, the report page's Vorglühen card —
 * so the reader is not made to press it a second time.
 */
export const START_ON_ARRIVAL = { startStory: true } as const

/**
 * Whether this page was reached with {@link START_ON_ARRIVAL}.
 *
 * **Read once and then wiped from the history entry.** A story's running state
 * is never in the URL and never survives a refresh — the same rule as the
 * [Saison-Wrapped](../../pages/DritteHalbzeitPage.tsx): starting one fans out
 * dozens to hundreds of requests, and a reload that silently replayed that
 * would be paying for a story nobody asked for again. The browser keeps
 * `history.state` across a reload, so leaving the flag there would be the same
 * mistake as `?play=1`; it is replaced away on mount.
 */
export function useStartOnArrival(): boolean {
  const location = useLocation()
  const navigate = useNavigate()
  const [arrived] = useState(
    () =>
      (location.state as { startStory?: unknown } | null)?.startStory === true,
  )
  const carriesFlag =
    (location.state as { startStory?: unknown } | null)?.startStory === true

  useEffect(() => {
    if (!carriesFlag) return
    void navigate(
      {
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
      },
      { replace: true, state: null },
    )
  }, [carriesFlag, location.pathname, location.search, location.hash, navigate])

  return arrived
}
