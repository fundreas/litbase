import { ChevronRight, House, PlaneTakeoff, Timer } from 'lucide-react'
import { Link } from 'react-router'

import type { TeamSummary } from '@/api/hooks/useCompetition'
import {
  availabilityLabel,
  fixtureState,
  POSITION_LABEL,
  POSITION_NAME,
  START_PROBABILITY,
  type ExpectedLineup,
  type PlayerDetail,
  type PlayerFixture,
  type PlayerMatch,
  type StartProbability,
} from '@/api/models'
import { CompareToggle } from '@/components/player/CompareToggle'
import { LineupPosterDialog } from '@/components/player/LineupPosterDialog'
import { ScoutToggle } from '@/components/player/ScoutToggle'
import { MatchEventBadge } from '@/components/player/MatchEventBadge'
import { Scoreline } from '@/components/player/PlayerMatchRow'
import { MatchRoleMark } from '@/components/player/statGlyphs'
import { StartProbabilityBadge } from '@/components/squad/StartProbabilityBadge'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import { kickoff as formatKickoff, points as formatPoints } from '@/lib/format'
import { useHashModal } from '@/lib/useHashModal'

/**
 * Who this page is about — shown above all three tabs.
 *
 * Kept out of the Details tab even though it is the player's identity: it is
 * what tells you which player you are looking at, and a market chart with no
 * name above it is a chart of nothing. The Details tab carries the numbers.
 *
 * **No back link.** The page is reached by tapping a row, and the browser's
 * own back — the system gesture on a phone, the hardware button on Android —
 * already does it. An in-page chevron duplicated that and spent the first line
 * of a small screen saying so.
 *
 * The availability chip is only rendered when there is something to say. A
 * "Fit" pill on 90% of players is decoration that trains people to ignore the
 * spot where the real warning appears.
 *
 * **The two controls sit at the end of that chip line** — see
 * [`ScoutToggle`](./ScoutToggle.tsx) and
 * [`CompareToggle`](./CompareToggle.tsx). They belong above the tabs rather
 * than inside Details: marking a player and measuring him against another one
 * are both judgements about the whole of him, made as readily off his market
 * chart as off his points, and a control that disappeared when the tab changed
 * would be hunted for. They are deliberately the same size and weight —
 * neither is *the* thing to do with a player.
 */
export function PlayerHeader({
  player,
  currentFixture,
  currentMatch,
  teams,
  showStartProbability,
  expectedLineup,
  leagueId,
}: {
  player: PlayerDetail
  /**
   * The player's fixture on the matchday being played **right now**, or
   * `undefined` between matchdays — the page decides, see
   * [`PlayerDetailPage`](../../pages/PlayerDetailPage.tsx).
   */
  currentFixture: PlayerFixture | undefined
  /**
   * That fixture's row from the performance history, once it has loaded. The
   * fixture comes from the profile and renders without it, so the strip never
   * waits on a second request — only the points and minutes inside it do.
   */
  currentMatch: PlayerMatch | undefined
  teams: Map<string, TeamSummary> | undefined
  /**
   * Whether the lineup-probability chip belongs here. Only the Details tab
   * asks for it: the chip is a statement about the *next* matchday, and on a
   * career points history or a market-value chart — both of which are about
   * what has already happened — it reads as one more number on the page
   * instead of the thing it is. Its poster dialog is a tap away from Details,
   * which is where someone goes to ask "does he play?".
   */
  showStartProbability: boolean
  /**
   * **His club's expected eleven for the match still to come** — pointcast's,
   * from [`useExpectedLineup`](../../api/hooks/useExpectedLineup.ts), the same
   * prediction the [club page](../team/TeamHeader.tsx) draws beside
   * Ligainsider's poster.
   *
   * It is the second thing the probability chip can open, and on a club
   * Kickbase serves no `plpim` for it is the only thing — which is what keeps
   * the chip a *button* through a week when the poster is missing. See
   * {@link ProbabilityChip}.
   */
  expectedLineup?: ExpectedLineup
  /**
   * For the crest's link to the club's own page, for the scout toggle, whose
   * list is per league, and for the comparison, which is a league-scoped
   * route like every other page in the app.
   */
  leagueId: string
}) {
  const isFit = player.status === 0
  const probability =
    !showStartProbability || player.startProbability === undefined
      ? undefined
      : START_PROBABILITY[player.startProbability]

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        {/* Square, like every other player portrait in the app — the round
            treatment is reserved for manager avatars, which keeps "a person
            who plays this game" and "a person in a photo" apart at a glance. */}
        <Avatar
          src={player.image}
          name={player.lastName}
          size={72}
          square
          className="bg-surface-2"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <h1 className="truncate text-xl font-bold tracking-tight text-ink">
              {player.lastName}
            </h1>
            {player.shirtNumber !== undefined && (
              <span className="nums shrink-0 text-sm font-semibold text-faint">
                #{player.shirtNumber}
              </span>
            )}
          </div>

          {/* Given name and position on one quiet line. The position is the
              abbreviation — "MF", not "Mittelfeldspieler" — because it is the
              form used on every squad row and pitch tile in the app, and the
              spelled-out name was long enough to push the given name out of a
              phone-width line. The full word stays as the title, so a hover or
              a screen reader still gets it. */}
          <div className="mt-0.5 flex items-baseline gap-2">
            {player.firstName !== undefined && (
              <p className="min-w-0 truncate text-sm text-muted">
                {player.firstName}
              </p>
            )}
            <span
              title={POSITION_NAME[player.position]}
              className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[0.6875rem] font-medium text-muted"
            >
              {POSITION_LABEL[player.position]}
            </span>
          </div>
        </div>

        {/* The club, as a crest alone at the far right — no name beside it.
            A Bundesliga crest is the most recognisable thing about a club, and
            at this size it is read faster than its name; spelling the name out
            next to it cost a line of a phone-width header to say the same
            thing twice. The name survives as the image's alt text and as the
            initials the fallback draws when the crest fails to load.

            **It is the way into the club's page.** A crest is the thing on a
            player's screen that names his club, so it is where a tap asking
            about that club lands — the same rule the match scoreline follows.
            Wordless, therefore labelled: the destination rides as the tooltip
            and as the accessible name. */}
        <Link
          to={`/leagues/${leagueId}/teams/${player.teamId}`}
          title={`${player.teamName ?? 'Klub'} ansehen`}
          aria-label={`${player.teamName ?? 'Klub'} ansehen`}
          className="shrink-0 rounded-lg transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
        >
          <Avatar
            src={player.teamImage}
            name={player.teamName}
            size={56}
            square
            className="bg-transparent"
          />
        </Link>
      </div>

      {/* The line of chips, which is never empty: the two controls live here
          on every player, so the row below the name has a fixed meaning —
          *what is true of him, and what you can do about him from here*. The
          chips that are only sometimes true keep their old rule and appear
          only when there is something to say; the controls are pushed to the
          far end, where an action belongs and where they stop reading as
          further statements about his fitness. */}
      <div className="flex flex-wrap items-center gap-2">
        {!isFit && (
          <span className="rounded-full bg-negative/15 px-2.5 py-1 text-xs font-semibold text-negative">
            {availabilityLabel(player.status)}
          </span>
        )}
        {probability !== undefined && player.startProbability !== undefined && (
          <ProbabilityChip
            tier={player.startProbability}
            label={probability.label}
            player={player}
            expectedLineup={expectedLineup}
            leagueId={leagueId}
          />
        )}

        <span className="ml-auto flex items-center gap-2">
          <CompareToggle
            leagueId={leagueId}
            playerId={player.id}
            playerName={player.lastName}
          />
          <ScoutToggle
            leagueId={leagueId}
            playerId={player.id}
            playerName={player.lastName}
          />
        </span>
      </div>

      {currentFixture !== undefined && (
        <CurrentMatchday
          fixture={currentFixture}
          match={currentMatch}
          teams={teams}
        />
      )}
    </div>
  )
}

/**
 * The lineup-probability tier, and the way into the projected eleven it comes
 * from.
 *
 * **A button when there is something to open** — Ligainsider's poster, the
 * [expected eleven](../lineup/ExpectedTeamLineup.tsx), or both, in the one
 * [dialog](./LineupPosterDialog.tsx) the club page uses.
 *
 * It used to hang on the poster alone, and that is a thinner thread than it
 * looks: `plpim` is absent for an account without Membership, in the
 * off-season, and for a club nobody has assessed — all of them normal, none of
 * them an error — and on each of those the chip quietly stopped being tappable
 * with nothing to say why. pointcast's prediction exists for every club with a
 * fixture ahead of it, so the way in survives a missing poster, and a club
 * with both shows them side by side.
 *
 * Only a static label when there is genuinely neither, rather than a button
 * onto an empty screen.
 *
 * The tier badge is the affordance. It is drawn from the very same assessment
 * as the badges inside the poster, so "tap the thing that tells you he is
 * likely to start, see the eleven he is likely to start in" needs no
 * explaining once someone has tried it — which is why the chip gains only a
 * chevron and a hover state rather than a second label saying "Aufstellung
 * ansehen".
 */
function ProbabilityChip({
  tier,
  label,
  player,
  expectedLineup,
  leagueId,
}: {
  tier: StartProbability
  label: string
  player: PlayerDetail
  /** pointcast's eleven for his club — see {@link PlayerHeader}. */
  expectedLineup?: ExpectedLineup
  leagueId: string
}) {
  /**
   * `#poster` — one poster per page, so the layer needs no subject, and a
   * refresh or a shared link opens the eleven the reader was looking at. See
   * [`useHashModal`](../../lib/useHashModal.ts).
   */
  const dialog = useHashModal('poster')
  const poster = player.lineupPoster

  const content = (
    <>
      <StartProbabilityBadge tier={tier} size={13} decorative />
      {label}
    </>
  )

  const shell =
    'flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-muted'

  if (poster === undefined && expectedLineup === undefined) {
    return <span className={shell}>{content}</span>
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialog.open()
        }}
        aria-haspopup="dialog"
        title="Voraussichtliche Aufstellung ansehen"
        className={cn(
          shell,
          'cursor-pointer transition-colors',
          'hover:border-accent/40 hover:bg-surface-2 hover:text-ink',
          'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
        )}
      >
        {content}
        <ChevronRight size={13} aria-hidden="true" className="-mr-1 shrink-0" />
      </button>

      <LineupPosterDialog
        open={dialog.isOpen}
        onOpenChange={dialog.setOpen}
        poster={poster}
        teamName={player.teamName}
        source={player.probabilitySource}
        sourceLogo={player.probabilitySourceLogo}
        updatedAt={player.probabilityUpdatedAt}
        expected={expectedLineup}
        leagueId={leagueId}
        crest={player.teamImage}
      />
    </>
  )
}

/**
 * What the player is doing on the matchday being played right now.
 *
 * In the header rather than down in the Details tab, because it is the one
 * fact that goes stale between refreshes and the one people open the page for
 * on a Saturday afternoon. It answers three questions with the same strip: has
 * he played, is he playing, and if not yet — when.
 *
 * **Only rendered while the matchday is under way.** Between matchdays the
 * strip would be a permanent fixture of the header saying nothing that the
 * Spiele card does not already say, so the page hands it a fixture only when
 * the matchday has kicked off and is not yet finished. His own club may still
 * be playing later that weekend, which is why the three states below all
 * remain reachable.
 *
 * **"Läuft" is inferred from the clock, not reported.** No observed field
 * distinguishes a match in progress: fixtures carry `mdst`, and only `0`
 * (not played) and `2` (finished) have ever been seen. So kick-off having
 * passed on an unfinished fixture is what "live" means here, the same reading
 * [`fixtureState`](../../api/models.ts) uses everywhere else. There is no live
 * minute either — Kickbase serves the minutes played only once the match is
 * over — so a running match shows its points and stays quiet about the clock.
 */
function CurrentMatchday({
  fixture,
  match,
  teams,
}: {
  fixture: PlayerFixture
  match: PlayerMatch | undefined
  teams: Map<string, TeamSummary> | undefined
}) {
  const state = fixtureState(fixture)
  const opponent = teams?.get(fixture.opponentId)
  const Venue = fixture.isHome ? House : PlaneTakeoff
  const hasPlayed = match !== undefined && match.points !== undefined
  // The profile's fixture has no outcome of its own; the performance row does,
  // and falls back to comparing the goals the profile carries.
  const outcome =
    match?.outcome ??
    (fixture.isFinished
      ? fixture.goalsFor > fixture.goalsAgainst
        ? 'win'
        : fixture.goalsFor < fixture.goalsAgainst
          ? 'loss'
          : 'draw'
      : undefined)

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-card border px-3 py-2.5',
        state === 'running'
          ? 'border-accent/40 bg-accent/10'
          : 'border-line bg-surface',
      )}
    >
      <span className="flex w-5 shrink-0 justify-center">
        <Venue
          size={14}
          aria-label={fixture.isHome ? 'Heimspiel' : 'Auswärtsspiel'}
          className={fixture.isHome ? 'text-positive' : 'text-accent'}
        />
      </span>

      <Avatar
        src={fixture.opponentImage}
        name={opponent?.name ?? fixture.opponentId}
        size={26}
        square
        className="shrink-0 bg-transparent"
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="min-w-0 truncate text-sm font-semibold text-ink">
            {opponent?.name ?? `${String(fixture.day)}. Spieltag`}
          </span>
          {fixture.isFinished && (
            <Scoreline
              goalsFor={fixture.goalsFor}
              goalsAgainst={fixture.goalsAgainst}
              outcome={outcome}
            />
          )}
        </div>

        <div className="mt-0.5 flex items-center gap-1.5 text-[0.6875rem]">
          {state === 'running' ? (
            <span className="flex shrink-0 items-center gap-1 font-semibold text-accent">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              Läuft
            </span>
          ) : state === 'upcoming' ? (
            <span className="shrink-0 text-muted">
              {formatKickoff(fixture.kickoff)}
            </span>
          ) : match === undefined ? (
            <span className="shrink-0 text-faint">Beendet</span>
          ) : (
            <MatchRoleMark role={match.role} />
          )}

          {match !== undefined && match.minutes > 0 && (
            <span className="nums flex shrink-0 items-center gap-0.5 text-faint">
              <Timer size={10} aria-hidden="true" />
              {match.minutes}′
            </span>
          )}

          {match !== undefined && match.events.length > 0 && (
            <span className="flex min-w-0 items-center gap-1">
              {match.events.map((event) => (
                <MatchEventBadge key={event.kind} event={event} />
              ))}
            </span>
          )}
        </div>
      </div>

      {/* Points only once there are any. Before kick-off the slot shows the
          matchday instead of a `0` that would read as a bad performance. */}
      {hasPlayed ? (
        <span className="shrink-0 text-right">
          <span
            className={cn(
              'nums block text-lg leading-none font-bold',
              (match.points ?? 0) < 0 ? 'text-negative' : 'text-ink',
            )}
          >
            {formatPoints(match.points)}
          </span>
          <span className="text-[0.625rem] text-faint">Pkt</span>
        </span>
      ) : (
        <span className="nums shrink-0 text-right text-[0.6875rem] text-faint">
          {fixture.day}. ST
        </span>
      )}
    </div>
  )
}
