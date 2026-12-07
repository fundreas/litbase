import { Binoculars } from 'lucide-react'
import { useSearchParams } from 'react-router'

import { useScoutPlayer } from '@/api/hooks/useScoutedPlayers'
import type { TeamSummary } from '@/api/hooks/useCompetition'
import type { RankedManager } from '@/api/models'
import { Card } from '@/components/ui/Card'
import { FilterChip, FilterChipRow } from '@/components/ui/FilterChip'
import { SkeletonList } from '@/components/ui/Skeleton'
import { EmptyState, ErrorState } from '@/components/ui/States'

import { ScoutedRow } from './ScoutedRow'
import {
  filterScouted,
  sortScouted,
  SCOUT_FILTERS,
  SCOUT_SORTS,
  type ScoutFilter,
  type ScoutedRowModel,
  type ScoutSort,
} from './scoutedList'
import { useScoutNotes } from './useScoutNotes'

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
 * Two chip rows, in the app's own scrolling
 * [`FilterChipRow`](../ui/FilterChip.tsx) — sort above, cut below, each
 * labelled,
 * because *Marktwert* and *Auf dem Markt* are near enough in wording that an
 * unlabelled run of five chips would read as one question with five answers.
 * Both live in the query string, so a list sorted by value and cut to what is
 * buyable is a thing that survives a refresh and can be sent to somebody.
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
  const sort = toSort(searchParams.get('sort'))
  const filter = toFilter(searchParams.get('on'))
  const { noteFor, setNote } = useScoutNotes(leagueId)
  const scout = useScoutPlayer(leagueId)

  const shown = sortScouted(filterScouted(rows, filter), sort)

  /* The chips are a filter, not a destination: twenty taps through them
     should leave one entry behind, so `back` means "off the scout list"
     rather than "the previous chip". The default is never written — a
     parameter naming the absence of a choice is noise in a shared link. */
  const choose = (key: 'sort' | 'on', value: string, isDefault: boolean) => {
    setSearchParams(
      (params) => {
        if (isDefault) params.delete(key)
        else params.set(key, value)
        return params
      },
      { replace: true },
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <FilterChipRow label="Sortieren nach">
          {SCOUT_SORTS.map((option, index) => (
            <FilterChip
              key={option.key}
              isActive={sort === option.key}
              onClick={() => {
                choose('sort', option.key, index === 0)
              }}
            >
              {option.label}
            </FilterChip>
          ))}
        </FilterChipRow>

        <FilterChipRow label="Transfermarkt">
          {SCOUT_FILTERS.map((option, index) => (
            <FilterChip
              key={option.key}
              isActive={filter === option.key}
              onClick={() => {
                choose('on', option.key, index === 0)
              }}
            >
              {option.label}
            </FilterChip>
          ))}
        </FilterChipRow>
      </div>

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
        /* The list is not empty, so an empty screen can only be the cut, and
           the way out is the chip row directly above it. */
        <EmptyState
          icon={<Binoculars size={22} />}
          title={
            filter === 'market'
              ? 'Keiner deiner Spieler steht zum Verkauf'
              : 'Alle deine Spieler stehen auf dem Markt'
          }
          description="Tippe auf Alle, um die ganze Scoutliste zu sehen."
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
                note={noteFor(row.player.id)}
                onNote={(note) => {
                  setNote(row.player.id, note)
                }}
                onRemove={() => {
                  /* The row leaves immediately — the mutation drops it from
                     the cached list before the request goes out, which is the
                     whole of the feedback a swipe gets. A refusal puts it
                     back. See `useScoutPlayer`. */
                  scout.mutate({ playerId: row.player.id, scouted: false })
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
    </div>
  )
}

/** `?sort=` → an ordering. Anything unknown falls back to the default. */
function toSort(raw: string | null): ScoutSort {
  return SCOUT_SORTS.some((option) => option.key === raw)
    ? (raw as ScoutSort)
    : 'added'
}

/** `?on=` → a cut. Anything unknown falls back to the whole list. */
function toFilter(raw: string | null): ScoutFilter {
  return SCOUT_FILTERS.some((option) => option.key === raw)
    ? (raw as ScoutFilter)
    : 'all'
}
