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
 * The same, for the [Saison-Wrapped](../../pages/DritteHalbzeitPage.tsx) —
 * which shares its page with the report, so the flag has to say which of the
 * two the tap was on. The activity feed's wrapped row passes it.
 */
export const START_WRAPPED_ON_ARRIVAL = { startStory: 'wrapped' } as const

/**
 * Whether this page was reached with {@link START_ON_ARRIVAL} — or, asked
 * for `'wrapped'`, with {@link START_WRAPPED_ON_ARRIVAL}.
 *
 * **Read once and then wiped from the history entry.** A story's running state
 * is never in the URL and never survives a refresh — the same rule as the
 * [Saison-Wrapped](../../pages/DritteHalbzeitPage.tsx): starting one fans out
 * dozens to hundreds of requests, and a reload that silently replayed that
 * would be paying for a story nobody asked for again. The browser keeps
 * `history.state` across a reload, so leaving the flag there would be the same
 * mistake as `?play=1`; it is replaced away on mount.
 */
export function useStartOnArrival(story: true | 'wrapped' = true): boolean {
  const location = useLocation()
  const navigate = useNavigate()
  const flag = (location.state as { startStory?: unknown } | null)?.startStory
  const [arrived] = useState(() => flag === story)
  const carriesFlag = flag === story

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
