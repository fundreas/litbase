import { ActivityFeed } from '@/components/events/ActivityFeed'
import { PageHeading } from '@/components/PageHeading'
import { useActiveLeague } from '@/league/useActiveLeague'

/**
 * **The league's event log, and nothing else** — the landing page of a league.
 *
 * This was the dashboard: four stat tiles and a top-three preview of the
 * standings. Both were duplicates. The budget and team value are in the header
 * on every page, the placement and points are the [Rangliste](RankingPage.tsx)
 * one tap away and in full, and the squad size answers a question nobody
 * arrives with. What was left was a summary of pages that summarise
 * themselves.
 *
 * The feed is the one thing here that exists nowhere else in the app: what has
 * happened in the league since you last looked. So it *is* the page.
 *
 * The heading is just **Feed**, and there is no subtitle.
 *
 * It was the league's name over *Was in der Liga passiert ist* — the league's
 * front door naming itself. Both came off: the league is named in the header
 * and at the top of the drawer on every screen, so repeating it here spent the
 * widest line on the page on something the reader already knew, and the
 * subtitle described a list that is directly underneath and describes itself.
 * What is left says which of the app's pages this is, which is the one thing a
 * heading is for.
 */
export function EventsPage() {
  const { leagueId } = useActiveLeague()

  return (
    <div className="flex flex-col gap-5">
      <PageHeading title="Feed" />
      <ActivityFeed leagueId={leagueId} />
    </div>
  )
}
