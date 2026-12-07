import { Binoculars, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router'

import { useScoutPlayer } from '@/api/hooks/useScoutedPlayers'
import type { TeamSummary } from '@/api/hooks/useCompetition'
import type { RankedManager, ScoutedPlayer } from '@/api/models'
import { Card } from '@/components/ui/Card'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { Toast } from '@/components/ui/Toast'
import { cn } from '@/lib/cn'

import { ClearScoutListDialog } from './ClearScoutListDialog'
import { ScoutedFilterSheet } from './ScoutedFilterSheet'
import { ScoutedRow } from './ScoutedRow'
import {
  activeCutCount,
  cutSummary,
  filterScouted,
  sortScouted,
  SCOUT_FILTERS,
  SCOUT_OWNERSHIPS,
  SCOUT_SORTS,
  type ScoutCuts,
  type ScoutFilter,
  type ScoutedRowModel,
  type ScoutOwnership,
  type ScoutSort,
} from './scoutedList'

/**
 * **The players you are watching** — Kickbase's *Scoutliste*, as a view of the
 * transfer market rather than a page of its own.
 *
 * It belongs here because it is the same question the market asks, narrowed to
 * the players you have already decided to care about: the market view says
 * *who is for sale*, this one says *which of mine is*. Putting it anywhere
 * else would mean leaving the market to find out.
 *
 * ## One request, and a join
 *
 * The scout endpoint answers with a small player row each — name, club,
 * position, market value, availability, who owns him, whether he is listed —
 * so the list itself costs **one request** regardless of how many players are
 * on it. What it does not carry is a **price or an expiry**, and those are
 * joined from the market response the page has already fetched for its other
 * views. See [`scoutedRows`](./scoutedList.ts).
 *
 * ## What is not here, and why
 *
 * **No "seit dem Scouten" figure.** There is no timestamp anywhere on this
 * endpoint — not on the list, not on the writes — so there is no instant to
 * measure a market-value move from. The list's *order* is newest-first and is
 * the only record of when a mark was made, which is enough to sort by and not
 * enough to subtract from. An "+1,2 M € seit dem Scouten" computed from a date
 * this app invented would be a number that looks measured and is not.
 *
 * ## The controls
 *
 * **One button**, which opens a sheet holding all three questions — the
 * ordering, *is he for sale*, *does anybody own him*. As chips those would be
 * three labelled rows above the list, most of a phone's first screen spent on
 * two questions nobody is currently asking. See
 * [`ScoutedFilterSheet`](./ScoutedFilterSheet.tsx).
 *
 * The button **says what it is showing** rather than the word *Filter* alone,
 * and takes the accent while it is hiding somebody: the state of the list is
 * then readable without opening anything, which is what a chip row was giving
 * away for free and a button has to earn back.
 *
 * All three live in the query string (`?sort=`, `?on=`, `?own=`), so a list
 * sorted by value and cut to the free agents on the market is a thing that
 * survives a refresh and can be sent to somebody.
 *
 * The **position** chips the other market views carry are deliberately absent:
 * this list is already cut to a handful of players you chose, and cutting it
 * again by position is what the *Position* sort does without hiding anybody.
 */
export function ScoutedListTab({
  rows,
  leagueId,
  teams,
  managersByName,
  newIds,
  now,
  isPending,
  error,
  onRetry,
}: {
  /** Every marked player with his listing joined, in the API's own order. */
  rows: ScoutedRowModel[]
  leagueId: string
  /** The season's clubs, for the crest behind each name. */
  teams: Map<string, TeamSummary> | undefined
  /**
   * The standings by display name — the scout payload names a player's owner
   * and gives no id, so this is how a row gets a face. Absent entries draw
   * initials, the bargain the [feed](../events/ActivityFeed.tsx) makes with
   * the same names.
   */
  managersByName: Map<string, RankedManager>
  /** Who has appeared on the market since the list was last opened. */
  newIds: ReadonlySet<string>
  /** The page's clock, for the countdowns. */
  now: number
  /** The scout list's **own** query — never the market's, which is a join. */
  isPending: boolean
  error: Error | null
  onRetry: () => void
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [isSheetOpen, setIsSheetOpen] = useState(false)
  const [isClearOpen, setIsClearOpen] = useState(false)
  /* **The player the last swipe took off**, kept only so he can be put back —
     the whole row, because that is what an optimistic undo needs and the
     server has already given it to us. `null` is "nothing to take back". */
  const [removed, setRemoved] = useState<ScoutedPlayer | null>(null)
  const sort = toSort(searchParams.get('sort'))
  const cuts: ScoutCuts = {
    market: toFilter(searchParams.get('on')),
    ownership: toOwnership(searchParams.get('own')),
  }
  const scout = useScoutPlayer(leagueId)
  /* Stable, because the toast's dismissal timer is keyed on it: a fresh
     function each render would restart the six seconds on every tick of the
     page's clock. */
  const dismissToast = useCallback(() => {
    setRemoved(null)
  }, [])

  const shown = sortScouted(filterScouted(rows, cuts), sort)
  const summary = cutSummary(cuts)
  const cutCount = activeCutCount(cuts)

  /* The sheet is a filter, not a destination: twenty taps inside it should
     leave one entry behind, so `back` means "off the scout list" rather than
     "the previous choice". A default is never written — a parameter naming
     the absence of a choice is noise in a shared link. */
  const write = (next: Record<string, string | undefined>) => {
    setSearchParams(
      (params) => {
        for (const [key, value] of Object.entries(next)) {
          if (value === undefined) params.delete(key)
          else params.set(key, value)
        }
        return params
      },
      { replace: true },
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {/* **The list's two controls share one line above it**, and both are
          reachable without scrolling: a list twenty rows long would otherwise
          hide *leeren* behind the whole of itself, which is the one place
          somebody who has decided to be done with the list will not look.

          **Both say what they do in words.** A bare bin was tried here and is
          not enough: it is the one control on this view that cannot be undone,
          and a glyph has to be recognised before it can be avoided. So
          *Leeren* rides beside it, and the filter keeps the room it needs by
          truncating instead — a filter whose label is cut short is still a
          filter, where a bin without a word is an unlabelled risk.

          What keeps them apart is then **weight, not shape**: the filter is
          the line's subject and takes the accent while it hides somebody;
          emptying stays `faint` and only turns red under the finger. */}
      <div className="flex items-center gap-2">
        {/* **One button, not three rows of chips** — see
            [`ScoutedFilterSheet`](./ScoutedFilterSheet.tsx). It says what it
            is currently showing rather than the word *Filter* alone, so the
            state of the list is readable without opening anything, and it
            takes the accent the moment it is hiding somebody. */}
        <button
          type="button"
          onClick={() => {
            setIsSheetOpen(true)
          }}
          aria-haspopup="dialog"
          className={cn(
            'flex h-10 min-w-0 items-center gap-2 rounded-full border px-3.5',
            'text-xs font-medium transition-colors',
            'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
            cutCount > 0
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line bg-surface text-muted hover:text-ink active:bg-surface-2',
          )}
        >
          <SlidersHorizontal
            size={14}
            aria-hidden="true"
            className="shrink-0"
          />
          <span className="truncate">{summary ?? 'Sortieren und filtern'}</span>
          {/* The ordering rides along after the cuts, muted: it is always on,
              so it is context rather than news — but it is also the thing that
              decides what the top of the list is, and a reader who sorted by
              value yesterday should not have to open the sheet to find out. */}
          <span className="shrink-0 border-l border-current/25 pl-2 opacity-70">
            {SCOUT_SORTS.find((one) => one.key === sort)?.label}
          </span>
        </button>

        {rows.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setIsClearOpen(true)
            }}
            // The visible word is the verb; the spoken one is the whole
            // sentence, because a screen reader has no list in front of it to
            // tell it what is being emptied or how much of it.
            aria-label={`Scoutliste leeren — alle ${String(rows.length)} Spieler entfernen`}
            title="Scoutliste leeren"
            className={cn(
              'ml-auto flex h-10 shrink-0 items-center gap-1.5 rounded-full',
              'border border-line bg-surface px-3.5',
              'text-xs font-medium whitespace-nowrap text-faint',
              'transition-colors duration-150',
              // It only *becomes* destructive under the finger. At rest it is
              // the quietest thing on the screen, because a red button sitting
              // over a list is a list that looks like it is in trouble.
              'hover:border-negative/40 hover:bg-negative/10 hover:text-negative',
              'active:bg-negative/20',
              'focus-visible:ring-2 focus-visible:ring-negative focus-visible:outline-none',
            )}
          >
            <Trash2 size={14} aria-hidden="true" className="shrink-0" />
            Leeren
          </button>
        )}
      </div>

      <ScoutedFilterSheet
        open={isSheetOpen}
        onOpenChange={setIsSheetOpen}
        sort={sort}
        cuts={cuts}
        onSort={(next) => {
          write({ sort: next === 'added' ? undefined : next })
        }}
        onCuts={(next) => {
          write({
            on: next.market === 'all' ? undefined : next.market,
            own: next.ownership === 'all' ? undefined : next.ownership,
          })
        }}
      />

      {isPending ? (
        /* Inside the card the rows will land in, the way the rest of the page
           waits: the shape on screen does not change when they arrive. */
        <Card className="p-3">
          <SkeletonList rows={4} />
        </Card>
      ) : error !== null ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        /* **Reached by URL with nothing on the list** — the tab is not drawn
           for an empty one, so this is a bookmark or a link, and it is told
           where marks are made rather than left on a blank screen. */
        <EmptyState
          icon={<Binoculars size={22} />}
          title="Deine Scoutliste ist leer"
          description="Auf der Seite eines Spielers macht ihn der Scouten-Button zu einem Beobachteten — hier stehen sie dann alle."
        />
      ) : shown.length === 0 ? (
        /* The list is not empty, so an empty screen can only be the filter —
           and the way out is the button directly above it, which is also the
           only thing on screen that could have caused this. */
        <EmptyState
          icon={<Binoculars size={22} />}
          title="Kein Spieler passt zum Filter"
          description={
            summary === undefined
              ? undefined
              : `Gesucht: ${summary}. Tippe oben auf den Filter, um ihn zu ändern.`
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {shown.map((row) => (
              <ScoutedRow
                key={row.player.id}
                row={row}
                leagueId={leagueId}
                team={teams?.get(row.player.teamId)}
                owner={
                  row.player.ownerName === undefined
                    ? undefined
                    : managersByName.get(row.player.ownerName)
                }
                isNew={newIds.has(row.player.id)}
                onRemove={() => {
                  /* The row leaves immediately — the mutation drops it from
                     the cached list before the request goes out, which is the
                     whole of the feedback a swipe gets. A refusal puts it
                     back. See `useScoutPlayer`. */
                  scout.mutate(
                    { playerId: row.player.id, scouted: false },
                    {
                      /* The toast waits for the server, where the row did
                         not. It says *he is off your list* and offers to put
                         him back, and both of those would be untrue of a
                         write Kickbase refused — that case puts the row back
                         and says so in the line under the list instead. */
                      onSuccess: () => {
                        setRemoved(row.player)
                      },
                    },
                  )
                }}
                now={now}
              />
            ))}
          </ul>
        </Card>
      )}

      {/* The one place a failed scout write can be reported on this view: the
          row it belonged to has already gone back where it was, and a row
          that reappears with no explanation reads as a swipe that missed. */}
      {scout.isError && (
        <p role="status" className="px-1 text-xs text-negative">
          {scout.error.message}
        </p>
      )}

      <ClearScoutListDialog
        open={isClearOpen}
        onOpenChange={setIsClearOpen}
        leagueId={leagueId}
        count={rows.length}
        onCleared={() => {
          setIsClearOpen(false)
          // Nothing to undo, so nothing to say: the list is visibly empty and
          // the dialog warned that it could not be taken back.
          setRemoved(null)
        }}
      />

      {/* **One player went and the screen has nothing left to say so.** The
          row left under the thumb, which is the right feedback for the act and
          no feedback at all for *which* player — so the name is said once, with
          the way back beside it. See [`Toast`](../ui/Toast.tsx).

          Keyed on the player, so swiping a second row restarts the six seconds
          on a toast about him rather than stacking a second one over the
          list. */}
      {removed !== null && (
        <Toast
          key={removed.id}
          message={`${removed.lastName} ist nicht mehr auf deiner Scoutliste.`}
          action={{
            label: 'Rückgängig',
            onAction: () => {
              // The whole row goes back, so it reappears complete and at the
              // top — which is where re-marking him puts him anyway.
              scout.mutate({
                playerId: removed.id,
                scouted: true,
                entry: removed,
              })
              setRemoved(null)
            },
          }}
          onDismiss={dismissToast}
        />
      )}
    </div>
  )
}

/** `?sort=` → an ordering. Anything unknown falls back to the default. */
function toSort(raw: string | null): ScoutSort {
  return SCOUT_SORTS.some((option) => option.key === raw)
    ? (raw as ScoutSort)
    : 'added'
}

/** `?on=` → the market cut. Anything unknown falls back to the whole list. */
function toFilter(raw: string | null): ScoutFilter {
  return SCOUT_FILTERS.some((option) => option.key === raw)
    ? (raw as ScoutFilter)
    : 'all'
}

/** `?own=` → the ownership cut, by the same rule. */
function toOwnership(raw: string | null): ScoutOwnership {
  return SCOUT_OWNERSHIPS.some((option) => option.key === raw)
    ? (raw as ScoutOwnership)
    : 'all'
}
