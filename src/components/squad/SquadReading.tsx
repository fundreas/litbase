import type { CurrentMatchday } from '@/api/hooks/useMatchday'
import { FixtureBadge } from '@/components/squad/FixtureBadge'

/** How wide one crest in the strip is drawn, in px. */
const CREST = 24

/**
 * **A club's next few opponents, one crest per matchday** — the strip the
 * [fixture tooltip](./useFixturePeek.tsx) puts up. It began as what a squad
 * row carried in place of the money, under a *Spielplan* switch that both
 * Kader lists have since dropped.
 *
 * The same [fixture badge](./FixtureBadge.tsx) the row already ends with,
 * four times over: the crest with the home-or-away chip on it, so a run of
 * away matches at big clubs reads as one shape down the column. A club with a
 * bye on one of the four gets that badge's dash, which is the honest answer
 * and keeps the four columns aligned across every row — the whole point of a
 * strip is that it can be read **down** the list as well as across it.
 *
 * **The matchday number rides under each crest** because nothing else on the
 * screen says which four these are. It is the smallest type in the app and
 * faint with it: the crests are the content, the numbers are the axis.
 *
 * Inert. The badges carry their tooltips and their screen-reader labels, and
 * the row underneath them is still the link to the player — a strip of four
 * targets inside a row that is already one would be four ways to mis-tap.
 */
export function UpcomingFixtures({
  matchdays,
  teamId,
}: {
  /** The next matchdays, in order — see `useUpcomingMatchdays`. */
  matchdays: CurrentMatchday[]
  /** The club whose fixtures to pick out of each one. */
  teamId: string
}) {
  return (
    <span className="flex shrink-0 items-start gap-1">
      {matchdays.map((matchday) => (
        <span
          key={matchday.day}
          className="flex flex-col items-center gap-0.5"
          style={{ width: CREST }}
        >
          <FixtureBadge
            fixture={matchday.fixtureByTeamId.get(teamId)}
            size={CREST}
            day={matchday.day}
          />
          <span className="nums text-[0.5625rem] leading-none text-faint">
            {matchday.day}
          </span>
        </span>
      ))}
    </span>
  )
}
