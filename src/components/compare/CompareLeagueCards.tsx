import { Calculator } from 'lucide-react'
import { Link } from 'react-router'

import type { TeamSummary } from '@/api/hooks/useCompetition'
import type { MarketListing, PlayerDetail, PlayerOwnership } from '@/api/models'
import {
  CompareCard,
  MirrorRow,
  SplitColumns,
} from '@/components/compare/CompareCard'
import { SIDE_COLOR } from '@/components/compare/sides'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import {
  date as formatDate,
  duration,
  moneyShort,
  points as formatPoints,
} from '@/lib/format'
import { nowMs } from '@/lib/clock'
import type {
  CareerSummary,
  Pair,
  SharedSummary,
} from '@/lib/playerCompare/types'

/**
 * **The three cards at the foot of the comparison** — the weekends they both
 * played, their careers, and where each of them stands in *this* league.
 *
 * The last of them is the only part of the page that is about the reader
 * rather than about the two players, which is why it is last: everything above
 * it would read the same for anybody, and this is the card that turns a
 * comparison into a decision.
 */

/* -------------------------------------------------------------------------- */
/* Gemeinsame Spieltage                                                       */
/* -------------------------------------------------------------------------- */

/**
 * **Only the weekends they both played.**
 *
 * Two season averages are two sums over two different sets of matches, and
 * comparing them quietly compares a player who missed the three easiest
 * fixtures of the autumn with one who did not. This throws both averages away
 * and keeps the intersection: same weekend, same conditions, `7 : 4`.
 *
 * A **meeting** is the rarer thing — the same fixture, one defending against
 * the other — found on the match id both histories carry, so there is no
 * fixture list to join against and no chance of pairing two different matches
 * that happen to share a matchday.
 */
export function SharedCard({
  summary,
  names,
  leagueId,
}: {
  summary: SharedSummary
  names: Pair<string>
  leagueId: string
}) {
  if (summary.days.length === 0) return null

  return (
    <CompareCard
      title="Gemeinsame Spieltage"
      hint={`${String(summary.days.length)} Spieltage, an denen beide im Einsatz waren`}
    >
      <div className="flex flex-col gap-2.5">
        <MirrorRow
          label="Spieltage gewonnen"
          values={summary.wins}
          format={(value) => String(value ?? 0)}
          tone={SIDE_COLOR}
        />
        {summary.draws > 0 && (
          <p className="nums -mt-1.5 text-center text-[0.625rem] text-faint">
            {summary.draws} mal gleichauf
          </p>
        )}
        {summary.averageGap !== undefined && (
          <p className="text-center text-[0.6875rem] text-muted">
            Im Schnitt{' '}
            <span className="nums font-semibold text-ink">
              {formatPoints(Math.round(summary.averageGap))}
            </span>{' '}
            Punkte Abstand
          </p>
        )}
      </div>

      {summary.meetings.length > 0 && (
        <div className="mt-3 flex flex-col gap-1">
          <p className="text-[0.625rem] tracking-wide text-faint uppercase">
            Direkt gegeneinander
          </p>
          {summary.meetings.map((meeting) => (
            <Link
              key={meeting.matchId}
              to={`/leagues/${leagueId}/matchday/${meeting.matchId}`}
              title={`${String(meeting.day)}. Spieltag: ${names[0]} ${formatPoints(meeting.points[0])}, ${names[1]} ${formatPoints(meeting.points[1])}`}
              className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/40 px-2 py-1.5 transition-colors hover:bg-surface-2"
            >
              <span className="nums w-7 shrink-0 text-[0.625rem] text-faint">
                {meeting.day}.
              </span>
              <span className="nums min-w-0 flex-1 truncate text-xs font-semibold text-ink">
                {formatPoints(meeting.points[0])}
                <span className="px-1 font-normal text-faint">:</span>
                {formatPoints(meeting.points[1])}
              </span>
            </Link>
          ))}
        </div>
      )}
    </CompareCard>
  )
}

/* -------------------------------------------------------------------------- */
/* Karriere                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * **Everything before this season** — only when **both** have one.
 *
 * A card where one column is a decade and the other is a single line is not a
 * comparison; it is a biography with a control group. A player in his first
 * Bundesliga season simply has nothing here to measure against, and the card
 * is absent rather than lopsided.
 */
export function CareerCard({
  careers,
  names,
}: {
  careers: Pair<CareerSummary>
  names: Pair<string>
}) {
  if (careers[0].seasons.length < 2 || careers[1].seasons.length < 2) {
    return null
  }

  return (
    <CompareCard
      title="Karriere"
      hint="Alle Saisons mit Einsätzen, aus der Kickbase-Historie"
    >
      <div className="flex flex-col gap-2.5">
        <MirrorRow
          label="Saisons"
          values={[careers[0].seasons.length, careers[1].seasons.length]}
          format={(value) => String(value ?? 0)}
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="⌀ Karriere"
          values={[rounded(careers[0].average), rounded(careers[1].average)]}
          tone={SIDE_COLOR}
        />
        <MirrorRow
          label="Beste Saison"
          values={[
            rounded(careers[0].best?.average),
            rounded(careers[1].best?.average),
          ]}
          tone={SIDE_COLOR}
          note={[careers[0].best?.label, careers[1].best?.label]}
        />
      </div>

      <SplitColumns
        className="mt-3"
        left={<SeasonList career={careers[0]} name={names[0]} />}
        right={<SeasonList career={careers[1]} name={names[1]} align="right" />}
      />
    </CompareCard>
  )
}

/** The seasons themselves, newest first, at most five of them. */
function SeasonList({
  career,
  name,
  align = 'left',
}: {
  career: CareerSummary
  name: string
  align?: 'left' | 'right'
}) {
  return (
    <ul className="flex flex-col gap-1">
      {career.seasons.slice(0, 5).map((season) => (
        <li
          key={season.id}
          title={`${name}, ${season.label}: ${String(season.appearances)} Einsätze, ⌀ ${formatPoints(Math.round(season.average))}`}
          className={cn(
            'flex min-w-0 items-center gap-1.5 rounded-lg border border-line bg-surface-2/40 px-1.5 py-1 text-[0.625rem]',
            align === 'right' && 'flex-row-reverse',
          )}
        >
          <span className="min-w-0 flex-1 truncate text-muted">
            {season.label}
          </span>
          <span className="nums shrink-0 font-semibold text-ink">
            {formatPoints(Math.round(season.average))}
          </span>
          <span className="nums shrink-0 text-faint">
            {season.appearances}×
          </span>
        </li>
      ))}
    </ul>
  )
}

/* -------------------------------------------------------------------------- */
/* In deiner Liga                                                             */
/* -------------------------------------------------------------------------- */

/**
 * **Who holds them here, what that cost, and what either would cost now.**
 *
 * The one card about the reader's own league. The ownership comes from
 * [`useOwnership`](../../api/hooks/usePlayer.ts) — the same three-payload
 * assembly the player page uses, so it costs nothing new — and the listing
 * from the market, which the shell is polling on every page anyway.
 *
 * **The what-if link only appears when the question is real**: the reader owns
 * exactly one of the two and the other is actually on the market. That is the
 * one configuration where "swap him for the other one" is a thing somebody can
 * do this afternoon, and the [scenario page](../../pages/WhatIfPage.tsx)
 * already answers it with the whole squad behind it. Offering it for a player
 * nobody is selling would be a link to a purchase that cannot be made.
 */
export function LeagueCard({
  players,
  ownerships,
  listings,
  teams,
  viewerId,
  leagueId,
}: {
  players: Pair<PlayerDetail>
  /** `undefined` for a player nobody in this league owns, or still loading. */
  ownerships: Pair<PlayerOwnership | undefined>
  /** His open listing, when he is on the market. */
  listings: Pair<MarketListing | undefined>
  teams: Map<string, TeamSummary> | undefined
  viewerId: string | undefined
  leagueId: string
}) {
  const ownedByViewer = ([0, 1] as const).map(
    (side) =>
      ownerships[side]?.managerId !== undefined &&
      ownerships[side]?.managerId === viewerId,
  ) as Pair<boolean>

  /* Exactly one of them is the reader's, and the other is for sale: the only
     arrangement in which a purchase is a decision rather than a daydream. */
  const buyable = ([0, 1] as const).find(
    (side) =>
      ownedByViewer[side === 0 ? 1 : 0] &&
      !ownedByViewer[side] &&
      listings[side] !== undefined,
  )

  return (
    <CompareCard
      title="In deiner Liga"
      hint="Besitzer, Kaufpreis und was gerade auf dem Markt steht"
    >
      <SplitColumns
        left={
          <OwnerColumn
            player={players[0]}
            ownership={ownerships[0]}
            listing={listings[0]}
            teams={teams}
          />
        }
        right={
          <OwnerColumn
            player={players[1]}
            ownership={ownerships[1]}
            listing={listings[1]}
            teams={teams}
            align="right"
          />
        }
      />

      {buyable !== undefined && (
        <Link
          to={`/leagues/${leagueId}/whatif/${players[buyable].id}`}
          className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm font-semibold text-ink transition-colors hover:border-accent/40"
        >
          <Calculator size={15} aria-hidden="true" />
          {players[buyable].lastName} durchrechnen
        </Link>
      )}
    </CompareCard>
  )
}

function OwnerColumn({
  player,
  ownership,
  listing,
  teams,
  align = 'left',
}: {
  player: PlayerDetail
  ownership: PlayerOwnership | undefined
  listing: MarketListing | undefined
  teams: Map<string, TeamSummary> | undefined
  align?: 'left' | 'right'
}) {
  const row = cn(
    'flex min-w-0 items-center gap-1.5',
    align === 'right' && 'flex-row-reverse',
  )
  const text = cn('block truncate', align === 'right' && 'text-right')

  return (
    <>
      <span className={row}>
        {ownership === undefined ? (
          <span className="text-[0.6875rem] font-semibold text-muted">
            frei
          </span>
        ) : (
          <>
            <Avatar
              src={ownership.managerImage}
              name={ownership.managerName ?? 'Manager'}
              size={16}
              className="shrink-0"
            />
            <span className="min-w-0 truncate text-[0.6875rem] font-semibold text-ink">
              {ownership.managerName ?? 'Ein Manager'}
            </span>
          </>
        )}
      </span>

      {ownership !== undefined && (
        <span className={cn(text, 'nums text-[0.625rem] text-faint')}>
          {/* A squad dealt out at league start has a booked basis, not a
              price somebody paid — see `PlayerOwnership.wasGranted`. */}
          {ownership.wasGranted
            ? 'zugeteilt'
            : moneyShort(ownership.purchasePrice)}
          {ownership.since !== undefined && ` · ${formatDate(ownership.since)}`}
        </span>
      )}

      {listing === undefined ? (
        <span className={cn(text, 'text-[0.625rem] text-faint')}>
          nicht auf dem Markt
        </span>
      ) : (
        <span className={cn(text, 'nums text-[0.625rem] text-accent')}>
          {moneyShort(listing.price)}
          {listing.expiresAt !== undefined &&
            ` · noch ${duration((listing.expiresAt - nowMs()) / 1000)}`}
        </span>
      )}

      <span className={cn(text, 'text-[0.625rem] text-faint')}>
        {teams?.get(player.teamId)?.name ?? player.teamName ?? ''}
      </span>
    </>
  )
}

function rounded(value: number | undefined): number | undefined {
  return value === undefined ? undefined : Math.round(value)
}
