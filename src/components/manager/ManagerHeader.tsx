import { ChartNoAxesColumn, ChevronRight, Crown, Swords } from 'lucide-react'
import { Link } from 'react-router'

import { duelIdOf, type RankedManager } from '@/api/models'
import { DuelOutcomeLine } from '@/components/ranking/DuelOutcomeLine'
import { Avatar } from '@/components/ui/Avatar'
import { PlacementChange } from '@/components/ui/PlacementChange'
import { cn } from '@/lib/cn'
import { moneyShort, placement, points } from '@/lib/format'
import type { ManagerDuel } from '@/lib/managerMatchday'

/**
 * Who this manager is and where they stand — above all four tabs.
 *
 * Kept out of the tabs for the reason the
 * [club](../team/TeamHeader.tsx) and [player](../player/PlayerHeader.tsx)
 * headers are kept out of theirs: it is the page's identity, and a pitch or a
 * squad list with no name over it is a list of nothing. It also means switching
 * tabs never moves it.
 *
 * **The figures here are the season's**, whatever matchday the tabs below are
 * showing: the placement the league is ranked by, the points behind it, and the
 * team value. What the manager did on *one* matchday is the
 * [lineup tab](./ManagerLineupTab.tsx), duel strip included — the two readings
 * are deliberately not mixed, because a placement that changed when you stepped a matchday would
 * look like the table itself had moved.
 *
 * **The button at the end opens the figures** — the
 * [drawer](./ManagerInsightsDrawer.tsx) that replaced the Details tab: what
 * the squad is worth and has made, how much the manager deals, the season in
 * numbers.
 *
 * **No back link.** The page is reached by tapping a name, and the browser's own
 * back — a system gesture on a phone — already does it.
 */
export function ManagerHeader({
  manager,
  isViewer,
  isDuelMode,
  squadValue,
  onOpenInsights,
}: {
  manager: RankedManager
  isViewer: boolean
  /**
   * Today's squad value, summed from the squad itself. `undefined` until the
   * squad lands, and the standings' `tv` stands in — which is the value at the
   * last matchday's kick-off, so it can be days behind.
   */
  squadValue: number | undefined
  /** Opens the [figures drawer](./ManagerInsightsDrawer.tsx). */
  onOpenInsights: () => void
  /** Duel league? Decides whether the duel figures mean anything. */
  isDuelMode: boolean
}) {
  return (
    <div>
      <div className="flex items-center gap-3">
        <Avatar src={manager.image} name={manager.name} size={64} />

        <div className="min-w-0 flex-1">
          <h1 className="flex min-w-0 items-center gap-1.5 text-xl font-bold tracking-tight text-ink">
            <span className="truncate">{manager.name}</span>
            {isViewer && (
              <span className="shrink-0 text-sm font-medium text-accent">
                du
              </span>
            )}
            {/* The league's admin, marked the way the feed marks a matchday
                winner. Wordless, so it costs the name no width — the title
                carries the claim. */}
            {manager.isAdmin && (
              <span
                role="img"
                aria-label="Administrator der Liga"
                title="Administrator der Liga"
                className="flex shrink-0 text-warning"
              >
                <Crown size={14} aria-hidden="true" />
              </span>
            )}
          </h1>

          {/* Two quiet lines rather than one long one: where the manager stands
              in the table that decides the league, then what the squad behind
              it is worth. In a duel league the headline placement is the duel
              table's, which is the one the season is played for — the Kickbase
              points table rides along as the second figure, exactly as the
              [Rangliste](../../pages/RankingPage.tsx) pairs them. */}
          <p className="nums mt-0.5 flex items-center gap-1.5 text-sm text-muted">
            <span className="font-semibold text-ink">
              {placement(
                isDuelMode ? manager.duelPlacement : manager.seasonPlacement,
              )}{' '}
              Platz
            </span>
            <span aria-hidden="true" className="text-faint">
              ·
            </span>
            <span>
              {isDuelMode && manager.duelPoints !== undefined
                ? `${points(manager.duelPoints)} Duellpkt`
                : `${points(manager.seasonPoints)} Pkt`}
            </span>
            <PlacementChange value={manager.placementChange} />
          </p>

          <p className="nums mt-0.5 truncate text-xs text-faint">
            {moneyShort(squadValue ?? manager.teamValue)} Teamwert
            {isDuelMode && ` · ${points(manager.seasonPoints)} Pkt`}
          </p>
        </div>

        {/* The one control in the header, so it is allowed to look like one:
            an accent-washed tile with the bars lit, rather than another grey
            square beside the name. */}
        <button
          type="button"
          onClick={onOpenInsights}
          aria-label="Kennzahlen anzeigen"
          title="Kennzahlen"
          className={cn(
            'group relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl',
            'border border-accent/30 bg-linear-to-br from-accent/25 via-accent/10 to-transparent text-accent',
            'shadow-[0_0_0_1px_rgb(0_0_0/0.02),0_4px_14px_-6px_var(--color-accent)]',
            'transition duration-150 hover:border-accent/60 hover:from-accent/35 active:scale-95',
            'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
          )}
        >
          {/* A highlight along the top edge, so the tile reads as raised. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2 top-0 h-px bg-linear-to-r from-transparent via-accent/70 to-transparent"
          />
          <ChartNoAxesColumn
            size={20}
            strokeWidth={2.5}
            aria-hidden="true"
            className="transition-transform duration-150 group-hover:-translate-y-0.5"
          />
        </button>
      </div>
    </div>
  )
}

/**
 * The matchday's duel, as a tappable strip.
 *
 * The counterpart of the club page's
 * [fixture strip](../team/TeamHeader.tsx) — that one carries a club's most
 * immediate *match*, this one a manager's *duel*. It is the question a duel
 * league raises about any manager, who are they playing and are they winning,
 * and the answer is one row that opens
 * [the duel](../../pages/DuelDetailPage.tsx) in full.
 *
 * **Not rendered outside duel leagues**, where there is no such question, and
 * not for a manager the matchday left without an opponent (an odd-sized
 * league): the strip would then be a row saying nothing — which is what
 * [`managerDuelOn`](../../lib/managerMatchday.ts) returning `undefined` means.
 *
 * **Under the matchday picker of the Aufstellung tab, and nowhere else on the
 * manager page**, since 2026-12-28. It sat in the header over every tab until
 * then — a matchday's duel above a squad list or a season chart, costing each
 * of them a row for something they are not about. Also drawn by the
 * [manager matchday page](../../pages/ManagerMatchdayPage.tsx)'s summary.
 *
 * ## `variant`
 *
 * `card` is a tile of its own, for the matchday page's summary. `flush` is the
 * strip **on** the [matchday picker](../MatchdayPicker.tsx): full-bleed, no
 * card, a rule under it, the same shape the
 * [countdown](../matchday/MatchdayCountdown.tsx) has under the picker on the
 * Spieltag — so the two read as one heading, *this matchday, against him*. It
 * drops the matchday line, which the picker above it has just said.
 */
export function DuelStrip({
  duel,
  manager,
  leagueId,
  variant = 'card',
}: {
  duel: ManagerDuel
  manager: RankedManager
  leagueId: string
  variant?: 'card' | 'flush'
}) {
  const to = `/leagues/${leagueId}/duels/${duelIdOf(manager.id, duel.opponent.id)}?day=${String(duel.day)}`

  const scoreTone = duel.isLive
    ? 'text-accent'
    : duel.result === 'won'
      ? 'text-positive'
      : duel.result === 'lost'
        ? 'text-negative'
        : 'text-ink'

  if (variant === 'flush') {
    return (
      <Link
        to={to}
        aria-label={`Duell gegen ${duel.opponent.name} öffnen`}
        className={cn(
          '-mx-3 flex items-center gap-2 border-b px-3 py-2 transition-colors',
          'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none focus-visible:ring-inset',
          duel.isLive
            ? 'border-accent/20 bg-accent/10 hover:bg-accent/15'
            : 'border-line hover:bg-surface-2',
        )}
      >
        <span
          className={cn(
            'flex shrink-0 items-center gap-1.5 text-[0.6875rem] font-semibold tracking-wider uppercase',
            duel.isLive ? 'text-accent' : 'text-faint',
          )}
        >
          <Swords size={13} aria-hidden="true" />
          {duel.isLive ? 'Live gegen' : 'Gegen'}
        </span>

        <Avatar
          src={duel.opponent.image}
          name={duel.opponent.name}
          size={22}
          className="shrink-0"
        />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
          {duel.opponent.name}
        </span>

        <DuelOutcomeLine result={duel.result} opponentName={undefined} />
        <span className={cn('nums shrink-0 text-base font-bold', scoreTone)}>
          {points(duel.ownPoints)}:{points(duel.opponentPoints)}
        </span>
        <ChevronRight
          size={16}
          aria-hidden="true"
          className="-mr-1 shrink-0 text-faint"
        />
      </Link>
    )
  }

  return (
    <Link
      to={to}
      className={cn(
        'flex w-full items-center gap-3 rounded-card border px-3 py-2.5 text-left transition-colors',
        'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
        duel.isLive
          ? 'border-accent/40 bg-accent/10 hover:bg-accent/15'
          : 'border-line bg-surface hover:bg-surface-2',
      )}
    >
      <span className="flex w-5 shrink-0 justify-center">
        <Swords size={14} aria-hidden="true" className="text-faint" />
      </span>

      <Avatar
        src={duel.opponent.image}
        name={duel.opponent.name}
        size={28}
        className="shrink-0"
      />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">
          {duel.opponent.name}
        </p>
        <p className="nums truncate text-[0.6875rem] text-muted">
          {duel.day}. Spieltag
          {duel.isLive && ' · Live'}
        </p>
      </div>

      {/* The scoreline reads from *this* manager's side — the page is theirs,
          and "291 : 250" under someone's own name has to mean they are ahead or
          the strip lies about who is winning. */}
      <span className="shrink-0 text-right">
        <span
          className={cn('nums block text-lg leading-none font-bold', scoreTone)}
        >
          {points(duel.ownPoints)}:{points(duel.opponentPoints)}
        </span>
        <span className="mt-0.5 flex justify-end">
          <DuelOutcomeLine result={duel.result} opponentName={undefined} />
        </span>
      </span>
    </Link>
  )
}
