import { Shirt, Users } from 'lucide-react'
import { Link } from 'react-router'

import {
  POSITION_LABEL,
  POSITION_NAME,
  type ManagerSquadMember,
  type PositionKey,
  type StartProbability,
  type TeamFixture,
} from '@/api/models'
import { useTeamDirectory, type TeamSummary } from '@/api/hooks/useCompetition'
import {
  useCurrentMatchday,
  useUpcomingMatchday,
  useUpcomingMatchdays,
  type CurrentMatchday,
} from '@/api/hooks/useMatchday'
import { useStartProbabilities } from '@/api/hooks/useStartProbabilities'
import { ExpectedPointsBadge } from '@/components/squad/ExpectedPointsBadge'
import { FixtureBadge } from '@/components/squad/FixtureBadge'
import { FixtureTrack } from '@/components/squad/FixtureTrack'
import { useFixturePeek } from '@/components/squad/useFixturePeek'
import { PlayerStatusBadge } from '@/components/squad/PlayerStatusBadge'
import { ClubWatermark } from '@/components/player/ClubWatermark'
import { StartProbabilityBadge } from '@/components/squad/StartProbabilityBadge'
import { useExpectedPointsView } from '@/components/squad/useExpectedPointsView'
import { ValueDelta, ValueModeButton } from '@/components/squad/ValueMode'
import { useValueMode, type ValueMode } from '@/components/squad/useValueMode'
import { Avatar } from '@/components/ui/Avatar'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/States'
import { cn } from '@/lib/cn'
import type { ExpectedPointsEntry } from '@/lib/expectedPoints'
import { money } from '@/lib/format'

const POSITION_ORDER: PositionKey[] = ['gk', 'def', 'mid', 'fwd']

/**
 * **Every player this manager owns**, grouped by position, most valuable first.
 *
 * The squad **as it stands now**, not as it stood on the matchday the
 * [Aufstellung](./ManagerLineupTab.tsx) is showing — `/managers/{uid}/squad`
 * takes no `dayNumber` and silently ignores one, so today is all it can answer.
 * That is the honest division between the two tabs and worth stating on the
 * page: the lineup is a matchday, the Kader is a squad, and a player bought
 * yesterday is in the second and not the first.
 *
 * **No tiles above it**, since 2026-12-28. There were four — players, team
 * value, how many fielded, the eleven's expected points — and the first two
 * are in the [figures drawer](./ManagerInsightsDrawer.tsx) off the header now.
 * The shirt rail on each row still says who is fielded.
 *
 * **Rows are the same design as one's own squad**: a signed figure under the
 * market value and the lineup probability under the name, both of which this
 * tab went without until 2026-09-08 — the change on the mistaken grounds that
 * the payload lacked it, the probability because nobody fetched it. What stays
 * off is what Kickbase only tells you about your own players: the offer count,
 * and the shirt as a *control*. The rail stays as a marker — whether a player
 * is in the eleven is the first thing you want from someone else's squad — and
 * every row opens the player's own page.
 *
 * **That figure is either night or lifetime**, switched by the one control
 * above the list — the overnight change (`tfhmvt`) or what the player has made
 * his owner since he was bought (`mvgl`), and the payload carries both. See
 * [`ValueMode`](../squad/ValueMode.tsx), which is the same control and the same
 * stored preference one's own Kader uses: the second question is if anything
 * more interesting here, because *what has this squad actually earned him* is
 * asked about a rival far more often than about oneself.
 *
 * **The probability costs a detail request per player**, the same gap-filling
 * fan-out the squad page runs for its own rows: `prob` is not on this payload.
 * Fifteen requests, once per half hour, against the `playerDetail` entries
 * the player pages and the market read too — so opening a player from here
 * finds his page already cached.
 *
 * **The row ends in the fixture panel one's own Kader has**, since
 * 2026-12-28: the next two opponents as a [track](../squad/FixtureTrack.tsx),
 * and a tap on it brings up the next five. Until then a toolbar switch swapped
 * the money for a strip of four crests, and the panel opened the
 * expected-points sheet instead; both went, so a rival's row and your own are
 * the same row. The expected figure still reads beside the probability — the
 * model's, or a guess entered [elsewhere](../../lib/expectedPoints.ts).
 */
export function ManagerSquadTab({
  squad,
  leagueId,
  competitionId,
}: {
  squad: ManagerSquadMember[]
  leagueId: string
  /** For the coming matchdays' fixtures. */
  competitionId: string
}) {
  const startProbabilities = useStartProbabilities(leagueId, squad)
  const matchday = useCurrentMatchday(competitionId)
  /* The opponent on each row is the **next** one — the first matchday that has
     not kicked off, not the one the competition still calls current while it is
     being played. See [`useUpcomingMatchday`](../../api/hooks/useMatchday.ts):
     the season schedule's cache entry, no request of its own. */
  const upcoming = useUpcomingMatchday(competitionId)
  /* The expected points are filed under that same matchday, as on
     [one's own squad](../../pages/SquadPage.tsx): between two matchdays the
     competition still calls the one just played current. */
  const day = upcoming?.day ?? matchday.data?.day
  /* And the four after it, for each row's
     [fixture panel](../squad/FixtureTrack.tsx): two as a track, five on a
     tap. Same cache entry again. */
  const nextMatchdays = useUpcomingMatchdays(competitionId, 5)
  /* His club's crest, for the watermark behind each row — out of the season's
     table, which is one request cached ten minutes and the same entry the
     league table, the club pages and the Spieltag already read. A club the
     current table does not hold simply has no watermark. */
  const teams = useTeamDirectory(competitionId)
  const expectedPoints = useExpectedPointsView(day)
  /* The same preference one's own Kader is read with — see
     [`useValueMode`](../squad/ValueMode.tsx). A reader who wants profit under
     the price wants it under every price. */
  const [valueMode, setValueMode] = useValueMode()
  if (squad.length === 0) {
    return (
      <EmptyState
        icon={<Users size={22} />}
        title="Kein Kader"
        description="Für diesen Manager liefert Kickbase keine Spieler — vermutlich hat er die Liga verlassen."
      />
    )
  }

  const byPosition = POSITION_ORDER.map((position) => ({
    position,
    players: squad
      .filter((player) => player.position === position)
      .sort((a, b) => b.marketValue - a.marketValue),
  })).filter((group) => group.players.length > 0)

  return (
    <div className="flex flex-col gap-4">
      {/* The list's one control, where one's own Kader keeps it: at the right
          edge, above the first position. Alone on its row rather than on the
          heading of the first group — it governs every group, and a control
          sitting on one of them would read as that group's. */}
      <div className="-mb-1 flex items-center justify-end gap-2">
        <ValueModeButton value={valueMode} onChange={setValueMode} />
      </div>

      {byPosition.map((group) => (
        <section key={group.position} className="flex flex-col gap-1.5">
          <h3
            className="px-0.5 text-[0.6875rem] font-semibold tracking-wider text-faint uppercase"
            title={POSITION_NAME[group.position]}
          >
            {POSITION_LABEL[group.position]}
            <span className="nums ml-1.5 font-normal">
              {group.players.length}
            </span>
          </h3>

          <Card className="overflow-hidden">
            <ul className="divide-y divide-line">
              {group.players.map((player) => (
                <PlayerRow
                  key={player.id}
                  player={player}
                  team={teams.data?.get(player.teamId)}
                  startProbability={startProbabilities.get(player.id)}
                  fixture={upcoming?.fixtureByTeamId.get(player.teamId)}
                  to={`/leagues/${leagueId}/players/${player.id}`}
                  valueMode={valueMode}
                  nextMatchdays={nextMatchdays}
                  expectedPoints={expectedPoints.entry(player.id)}
                />
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * One player: whether he is fielded, who he is, how likely he is to start,
 * what he has scored and what he is worth — and what that moved overnight.
 *
 * The points line is the one thing this row says that the squad page's own does
 * not. There it would be noise — you know your own players — while about
 * somebody else's squad "what has this cost him all season" is half the reason
 * to look, and `p`/`ap` ride along on the payload either way.
 *
 * The probability and the 24-hour change are drawn exactly as the
 * [squad page](../squad/PlayerListTab.tsx) draws them, so a player reads the
 * same in his owner's squad as in yours.
 */
function PlayerRow({
  player,
  team,
  startProbability,
  fixture,
  to,
  valueMode,
  nextMatchdays,
  expectedPoints,
}: {
  player: ManagerSquadMember
  startProbability: StartProbability | undefined
  /** His club's fixture this matchday, or `undefined` on a bye. */
  fixture: TeamFixture | undefined
  to: string
  /** Which figure goes under the market value — the tab's own choice. */
  valueMode: ValueMode
  /** The next matchdays, for the fixture panel — empty past the season's end. */
  nextMatchdays: CurrentMatchday[]
  /**
   * What he is expected to score on the coming matchday — the reader's guess,
   * or the model's prediction standing in for one.
   */
  expectedPoints: ExpectedPointsEntry | undefined
  /** His club, for the watermark behind the row. */
  team?: TeamSummary
}) {
  /* The panel one's own [squad row](../squad/PlayerListTab.tsx) ends in: the
     next two opponents, and the next five under a tap. */
  const panelClass =
    'flex w-14 shrink-0 flex-col items-center justify-center self-stretch border-l border-line bg-canvas/40 px-1'
  const panelBody =
    nextMatchdays.length > 0 ? (
      <FixtureTrack matchdays={nextMatchdays} teamId={player.teamId} />
    ) : (
      <FixtureBadge fixture={fixture} size="lg" />
    )
  const peek = useFixturePeek({
    matchdays: nextMatchdays,
    teamId: player.teamId,
  })

  return (
    /* Flush in one card per position, as one's own Kader is. The link is the
       row's *body* rather than the whole row, so the fixture panel at the end
       can be a button — HTML has no nested interactive elements. */
    <li className="flex items-stretch overflow-hidden bg-surface">
      <Link
        to={to}
        className={cn(
          'flex min-w-0 flex-1 items-stretch',
          'transition-colors hover:bg-surface-2/60',
        )}
      >
        {/* A marker, not a control: this is not the reader's team to change.
            Same rail, same colours as the squad page's, so "in the eleven"
            looks the same wherever it is read. */}
        <span
          className={cn(
            'flex w-7 shrink-0 items-center justify-center self-stretch border-r',
            player.isFielded
              ? 'border-accent/30 bg-accent/15 text-accent'
              : 'border-line bg-surface-2/40 text-faint',
          )}
        >
          <span className="sr-only">
            {player.isFielded ? 'Aufgestellt' : 'Nicht aufgestellt'}
          </span>
          <Shirt
            size={15}
            strokeWidth={player.isFielded ? 2 : 1.5}
            className={cn(!player.isFielded && 'opacity-40')}
          />
        </span>

        {/* Flush portrait, the squad row's arrangement: the Kickbase cutouts
            are transparent PNGs, so a wash grounds the figure and the inner
            edge is masked to dissolve into the row rather than end on a
            line. */}
        <Avatar
          src={player.image}
          name={player.lastName}
          fill
          className={cn(
            'w-14 self-stretch bg-transparent',
            'bg-linear-to-t from-surface-2/60 to-transparent to-70%',
            '[mask-image:linear-gradient(to_right,#000_65%,transparent)]',
          )}
        />

        {/* `relative isolate overflow-hidden` is what the club watermark
            needs of its host — see
            [`ClubWatermark`](../player/ClubWatermark.tsx). */}
        <span className="relative isolate flex min-w-0 flex-1 items-center gap-3 overflow-hidden px-3 py-2.5">
          <ClubWatermark team={team} />

          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-ink">
                {player.lastName}
              </span>
              <PlayerStatusBadge status={player.status} size={13} />
            </span>
            {/* **Two estimates about the coming matchday**, and nothing about
                the season any more. *Will he play* and *what will he bring*
                are the pair a rival's eleven is judged on, and they are read
                together or not at all; the season total and average that used
                to sit here are facts about the past, and they live on the
                player's own page with a whole tab to themselves. Both badges
                are absent — not blank — where there is nothing to say. */}
            {(startProbability !== undefined ||
              expectedPoints !== undefined) && (
              <span className="mt-0.5 flex items-center gap-1.5">
                {startProbability !== undefined && (
                  <StartProbabilityBadge tier={startProbability} size={13} />
                )}
                {expectedPoints !== undefined && (
                  <ExpectedPointsBadge
                    value={expectedPoints.value}
                    isForecast={!expectedPoints.isOwn}
                  />
                )}
              </span>
            )}
          </span>

          <span className="shrink-0 text-right">
            <span className="nums block text-sm font-semibold text-ink">
              {money(player.marketValue)}
            </span>
            {/* The overnight change or what the player has made his owner,
                whichever the control above the list is on — `tfhmvt` and
                `mvgl`, both of which are on this payload after all. The
                second is the more interesting one here: *what has this squad
                actually earned him* is a question you ask about a rival far
                more often than about yourself. Drawn by the same
                [`ValueDelta`](../squad/ValueMode.tsx) one's own Kader uses, so
                a player reads the same in his owner's squad as in yours. */}
            <ValueDelta
              mode={valueMode}
              changeDay={player.marketValueChangeDay}
              profitLoss={player.profitLoss}
            />
          </span>
        </span>
      </Link>

      {!peek.canPeek ? (
        <span className={panelClass}>{panelBody}</span>
      ) : (
        <button
          type="button"
          onClick={(event) => {
            peek.open(event.currentTarget)
          }}
          title="Die nächsten fünf Spiele"
          aria-label={`Die nächsten fünf Spiele von ${player.lastName}`}
          className={cn(
            panelClass,
            'cursor-pointer transition-colors hover:bg-surface-2',
            'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none focus-visible:ring-inset',
          )}
        >
          {panelBody}
        </button>
      )}

      {peek.layer}
    </li>
  )
}
