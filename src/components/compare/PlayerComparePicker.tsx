import { Building2, Search, Store, UserRound, UsersRound } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { useTeamDirectory, type TeamSummary } from '@/api/hooks/useCompetition'
import { useMarket } from '@/api/hooks/useMarket'
import { useManagerSquadMembers } from '@/api/hooks/useManagerRoster'
import { SEARCH_MIN_LENGTH, usePlayerSearch } from '@/api/hooks/usePlayerSearch'
import { useRanking } from '@/api/hooks/useRanking'
import { useSquad } from '@/api/hooks/useSquad'
import { useTeamProfile } from '@/api/hooks/useTeam'
import {
  POSITION_LABEL,
  POSITION_NAME,
  type PlayerDetail,
  type PositionKey,
} from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import { ComparePlayerRow } from '@/components/compare/ComparePlayerRow'
import { Avatar } from '@/components/ui/Avatar'
import { CHIP_ROW, FilterChip } from '@/components/ui/FilterChip'
import { Input } from '@/components/ui/Input'
import { SkeletonList } from '@/components/ui/Skeleton'
import { Spinner } from '@/components/ui/Spinner'
import { EmptyState, ErrorState } from '@/components/ui/States'
import { cn } from '@/lib/cn'
import { moneyShort } from '@/lib/format'
import { arrangeOptions, type CompareOption } from '@/lib/playerCompare/picker'
import { useDebouncedValue } from '@/lib/useDebouncedValue'

/**
 * **Pick the other player** — the first half of
 * `/leagues/:leagueId/compare/:playerId`.
 *
 * Player A is settled: he is in the path, because the reader arrived here from
 * his page or from a bid on him. B is the whole question, and the five places
 * worth looking for him are five different lists this app already fetches:
 *
 * | Chip | Where it reads from |
 * | ---- | ------------------- |
 * | Mein Kader | [`useSquad`](../../api/hooks/useSquad.ts) |
 * | Transfermarkt | [`useMarket`](../../api/hooks/useMarket.ts) — already polling on every page of the league |
 * | Manager | the standings, then that manager's squad |
 * | Vereine | the league table, then that club's roster |
 * | Suche | the competition-wide name search |
 *
 * ## Each source is its own component
 *
 * Not one component with five branches: a hook cannot be called conditionally,
 * so a single body would fetch a rival's squad, a club's roster *and* run a
 * search on every render whatever chip was lit. Mounting one source at a time
 * means the chips cost exactly the requests the reader asked for.
 *
 * ## The step is in the URL
 *
 * Manager and Vereine are two taps — pick the manager, then the player — and
 * the first of them is `?manager=` / `?team=`, pushed. So the back gesture
 * steps *out of* a rival's squad and back to the list of rivals rather than
 * leaving the page, which is what back means everywhere else on a phone. The
 * chip itself and the search term are written with `replace`: they are where
 * you are looking, not a place you have been, and a back press walking
 * backwards through five chips would be nobody's idea of leaving.
 *
 * ## Why picking **replaces**
 *
 * The comparison takes the picker's history entry rather than stacking on it.
 * The picker is a means, not a destination: once B is chosen, the way back out
 * of the comparison should be the player's page the reader came from, not the
 * list they passed through on the way.
 */
export function PlayerComparePicker({
  player,
  leagueId,
  competitionId,
}: {
  /** Player A, already loaded by the page. */
  player: PlayerDetail
  leagueId: string
  competitionId: string
}) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const teams = useTeamDirectory(competitionId)

  const source = toSource(params.get('src'))

  /* The position filter is **not** in the URL. It is seeded from player A's
     own position, which is already in the path, so a shared link reconstructs
     it exactly; and unlike the step it is not somewhere the reader has been. */
  const [position, setPosition] = useState<PositionKey | undefined>(
    player.position,
  )

  const pick = (otherId: string) => {
    void navigate(`/leagues/${leagueId}/compare/${player.id}/${otherId}`, {
      replace: true,
    })
  }

  const setParam = (
    key: string,
    value: string | undefined,
    { push = false }: { push?: boolean } = {},
  ) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value === undefined || value === '') next.delete(key)
        else next.set(key, value)
        // Stepping into a manager or a club starts a fresh step: the other
        // source's subject must not survive the move, or going back lands on
        // a chip showing somebody else's squad.
        if (key === 'src') {
          next.delete('manager')
          next.delete('team')
        }
        return next
      },
      { replace: !push },
    )
  }

  const list = (options: {
    data: CompareOption[] | undefined
    isPending: boolean
    isError: boolean
    error: unknown
    onRetry: () => void
    empty: ReactNode
  }) => (
    <OptionList
      {...options}
      teams={teams.data}
      lead={player.position}
      position={position}
      exclude={player.id}
      onPick={pick}
    />
  )

  return (
    <div className="flex flex-col gap-3">
      <SubjectCard player={player} team={teams.data?.get(player.teamId)} />

      <nav aria-label="Woher der zweite Spieler kommt" className={CHIP_ROW}>
        {SOURCES.map((entry) => (
          <FilterChip
            key={entry.key}
            isActive={entry.key === source}
            leading={<entry.icon size={13} aria-hidden="true" />}
            onClick={() => {
              setParam('src', entry.key)
            }}
          >
            {entry.label}
          </FilterChip>
        ))}
      </nav>

      <PositionFilter
        value={position}
        lead={player.position}
        onChange={setPosition}
      />

      {source === 'squad' && <SquadSource leagueId={leagueId} render={list} />}
      {source === 'market' && (
        <MarketSource leagueId={leagueId} render={list} />
      )}
      {source === 'manager' && (
        <ManagerSource
          leagueId={leagueId}
          managerId={params.get('manager') ?? undefined}
          onStep={(id) => {
            setParam('manager', id, { push: true })
          }}
          render={list}
        />
      )}
      {source === 'club' && (
        <ClubSource
          leagueId={leagueId}
          competitionId={competitionId}
          teamId={params.get('team') ?? undefined}
          onStep={(id) => {
            setParam('team', id, { push: true })
          }}
          render={list}
        />
      )}
      {source === 'search' && (
        <SearchSource
          leagueId={leagueId}
          competitionId={competitionId}
          render={list}
        />
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* The chips                                                                  */
/* -------------------------------------------------------------------------- */

const SOURCES = [
  { key: 'squad', label: 'Mein Kader', icon: UserRound },
  { key: 'market', label: 'Transfermarkt', icon: Store },
  { key: 'manager', label: 'Manager', icon: UsersRound },
  { key: 'club', label: 'Vereine', icon: Building2 },
  { key: 'search', label: 'Suche', icon: Search },
] as const

type Source = (typeof SOURCES)[number]['key']

/**
 * The chip the URL asks for, defaulting to one's own squad.
 *
 * Mein Kader is the default because the commonest reason to open a comparison
 * is *should I swap him for this one*, and the player being swapped out is in
 * the reader's own eleven.
 */
function toSource(value: string | null): Source {
  return SOURCES.some((entry) => entry.key === value)
    ? (value as Source)
    : 'squad'
}

/** The four positions and *Alle*, as a second row of chips. */
function PositionFilter({
  value,
  lead,
  onChange,
}: {
  value: PositionKey | undefined
  /** Player A's position — the one the *Alle* list puts first. */
  lead: PositionKey
  onChange: (value: PositionKey | undefined) => void
}) {
  const positions: PositionKey[] = ['gk', 'def', 'mid', 'fwd']

  return (
    <div className={CHIP_ROW} role="group" aria-label="Position">
      <FilterChip
        isActive={value === undefined}
        onClick={() => {
          onChange(undefined)
        }}
      >
        Alle
      </FilterChip>
      {positions.map((position) => (
        <FilterChip
          key={position}
          isActive={value === position}
          onClick={() => {
            onChange(position)
          }}
        >
          {POSITION_LABEL[position]}
          {position === lead && (
            <span className="sr-only"> — dieselbe Position</span>
          )}
        </FilterChip>
      ))}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Player A, compactly                                                        */
/* -------------------------------------------------------------------------- */

/**
 * **Who the comparison is about**, at the top and small.
 *
 * It is not the player page's header: nothing on this screen acts on A, and a
 * full header would spend the first third of a phone on the half of the
 * question that is already settled. Portrait, name, club, position, value —
 * enough to confirm the reader is comparing who they think they are.
 */
function SubjectCard({
  player,
  team,
}: {
  player: PlayerDetail
  team: TeamSummary | undefined
}) {
  return (
    <div className="flex items-center gap-3 rounded-card border border-line bg-surface px-3 py-2.5">
      <Avatar
        src={player.image}
        name={player.lastName}
        size={44}
        square
        className="shrink-0 bg-surface-2"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">
          {player.lastName}
        </p>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted">
          <Avatar
            src={player.teamImage}
            name={team?.name ?? player.teamName}
            size={14}
            square
            className="bg-transparent"
          />
          <span title={POSITION_NAME[player.position]}>
            {POSITION_LABEL[player.position]}
          </span>
          <span className="nums truncate text-faint">
            {moneyShort(player.marketValue)}
          </span>
        </p>
      </div>
      <p className="shrink-0 text-right text-[0.6875rem] text-faint">
        Gegen wen?
      </p>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* The list                                                                   */
/* -------------------------------------------------------------------------- */

/** What a source hands to {@link OptionList}, whatever payload it came from. */
type RenderList = (options: {
  data: CompareOption[] | undefined
  isPending: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
  empty: ReactNode
}) => ReactNode

/**
 * **The rows, in player A's position first** — the one list every source
 * renders through, so five payloads cannot turn into five layouts.
 *
 * The divider is the visible half of the ordering rule: with no position
 * filtered, the candidates who play where A plays come first, and the rest
 * follow under *Andere Positionen* rather than being hidden. Comparing a
 * keeper with a striker is allowed; it is only never the suggestion.
 */
function OptionList({
  data,
  isPending,
  isError,
  error,
  onRetry,
  empty,
  teams,
  lead,
  position,
  exclude,
  onPick,
}: {
  data: CompareOption[] | undefined
  isPending: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
  empty: ReactNode
  teams: Map<string, TeamSummary> | undefined
  lead: PositionKey
  position: PositionKey | undefined
  exclude: string
  onPick: (id: string) => void
}) {
  const arranged = useMemo(
    () => arrangeOptions(data ?? [], { exclude, lead, position }),
    [data, exclude, lead, position],
  )

  if (isError) return <ErrorState error={error} onRetry={onRetry} />
  if (isPending || data === undefined) return <SkeletonList rows={5} />
  if (arranged.primary.length === 0 && arranged.secondary.length === 0) {
    return <>{empty}</>
  }

  const rows = (options: CompareOption[]) =>
    options.map((option) => (
      <li key={option.id}>
        <ComparePlayerRow
          option={option}
          team={
            option.teamId === undefined ? undefined : teams?.get(option.teamId)
          }
          onPick={() => {
            onPick(option.id)
          }}
        />
      </li>
    ))

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
      {rows(arranged.primary)}
      {arranged.secondary.length > 0 && (
        <li className="bg-surface-2/40 px-3 py-1.5 text-[0.625rem] font-semibold tracking-wider text-faint uppercase">
          Andere Positionen
        </li>
      )}
      {rows(arranged.secondary)}
    </ul>
  )
}

/** The heading over a two-step source's first list. */
function StepHeading({ children }: { children: ReactNode }) {
  return <p className="px-0.5 text-[0.6875rem] text-faint">{children}</p>
}

/** A row of the manager or club step — a face, a name, a figure. */
function StepRow({
  image,
  name,
  detail,
  square = false,
  onClick,
}: {
  image?: string
  name: string
  detail?: string
  square?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-surface-2/60 focus-visible:ring-2 focus-visible:ring-accent focus-visible:-outline-offset-2 focus-visible:outline-none"
    >
      <Avatar
        src={image}
        name={name}
        size={28}
        square={square}
        className={cn('shrink-0', square && 'bg-transparent')}
      />
      <span className="min-w-0 flex-1 truncate text-sm text-ink">{name}</span>
      {detail !== undefined && (
        <span className="nums shrink-0 text-xs text-faint">{detail}</span>
      )}
    </button>
  )
}

/* -------------------------------------------------------------------------- */
/* The five sources                                                           */
/* -------------------------------------------------------------------------- */

/** One's own squad — the default, and the only free one on every page. */
function SquadSource({
  leagueId,
  render,
}: {
  leagueId: string
  render: RenderList
}) {
  const squad = useSquad(leagueId)

  return (
    <>
      {render({
        data: squad.data?.map((member) => ({
          id: member.id,
          name: member.lastName,
          teamId: member.teamId,
          position: member.position,
          image: member.image,
          marketValue: member.marketValue,
          averagePoints: member.averagePoints,
          status: member.status,
        })),
        isPending: squad.isPending,
        isError: squad.isError,
        error: squad.error,
        onRetry: () => {
          void squad.refetch()
        },
        empty: (
          <EmptyState
            icon={<UserRound size={22} />}
            title="Kein Spieler auf dieser Position"
            description="Wähle oben eine andere Position oder eine andere Quelle."
          />
        ),
      })}
    </>
  )
}

/**
 * The open market.
 *
 * It costs nothing: the shell's offer notice has the market query mounted on
 * every page of a league, so the listings are already in the cache and already
 * being polled.
 */
function MarketSource({
  leagueId,
  render,
}: {
  leagueId: string
  render: RenderList
}) {
  const market = useMarket(leagueId)

  return (
    <>
      {render({
        data: market.data?.listings.map((listing) => ({
          id: listing.id,
          name: listing.lastName,
          teamId: listing.teamId,
          position: listing.position,
          image: listing.image,
          marketValue: listing.marketValue,
          status: listing.status,
          note: `für ${moneyShort(listing.price)}`,
        })),
        isPending: market.isPending,
        isError: market.isError,
        error: market.error,
        onRetry: () => {
          void market.refetch()
        },
        empty: (
          <EmptyState
            icon={<Store size={22} />}
            title="Nichts auf dem Transfermarkt"
            description="Gerade steht hier kein Spieler dieser Position zum Verkauf."
          />
        ),
      })}
    </>
  )
}

/** Another manager's squad, in two steps: pick the manager, then the player. */
function ManagerSource({
  leagueId,
  managerId,
  onStep,
  render,
}: {
  leagueId: string
  managerId: string | undefined
  onStep: (id: string) => void
  render: RenderList
}) {
  const ranking = useRanking(leagueId)
  const { user } = useAuth()
  // Held back until a manager is chosen: `undefined` keeps the query idle
  // rather than pointing it at a key nobody asked for.
  const squad = useManagerSquadMembers(leagueId, managerId)

  if (managerId === undefined) {
    if (ranking.isPending) return <SkeletonList rows={5} />
    if (ranking.isError) {
      return (
        <ErrorState
          error={ranking.error}
          onRetry={() => {
            void ranking.refetch()
          }}
        />
      )
    }

    // The reader's own squad has its own chip, so listing it here would be a
    // second door to the same room.
    const managers = (ranking.data?.managers ?? []).filter(
      (manager) => manager.id !== user?.id,
    )

    if (managers.length === 0) {
      return (
        <EmptyState
          icon={<UsersRound size={22} />}
          title="Keine Mitspieler"
          description="In dieser Liga spielt sonst niemand mit."
        />
      )
    }

    return (
      <div className="flex flex-col gap-1.5">
        <StepHeading>Wessen Kader?</StepHeading>
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
          {managers.map((manager) => (
            <li key={manager.id}>
              <StepRow
                image={manager.image}
                name={manager.name}
                detail={moneyShort(manager.teamValue)}
                onClick={() => {
                  onStep(manager.id)
                }}
              />
            </li>
          ))}
        </ul>
      </div>
    )
  }

  const manager = ranking.data?.managers.find((entry) => entry.id === managerId)

  return (
    <div className="flex flex-col gap-1.5">
      <StepHeading>Kader von {manager?.name ?? 'diesem Manager'}</StepHeading>
      {render({
        data: squad.data?.map((member) => ({
          id: member.id,
          name: member.lastName,
          teamId: member.teamId,
          position: member.position,
          image: member.image,
          marketValue: member.marketValue,
          averagePoints: member.averagePoints,
          status: member.status,
        })),
        isPending: squad.isPending,
        isError: squad.isError,
        error: squad.error,
        onRetry: () => {
          void squad.refetch()
        },
        empty: (
          <EmptyState
            icon={<UsersRound size={22} />}
            title="Kein Spieler auf dieser Position"
            description="Dieser Manager hat hier niemanden — wähle eine andere Position."
          />
        ),
      })}
    </div>
  )
}

/** A club's roster, in the same two steps. */
function ClubSource({
  leagueId,
  competitionId,
  teamId,
  onStep,
  render,
}: {
  leagueId: string
  competitionId: string
  teamId: string | undefined
  onStep: (id: string) => void
  render: RenderList
}) {
  const directory = useTeamDirectory(competitionId)

  if (teamId !== undefined) {
    return (
      <ClubRoster
        leagueId={leagueId}
        teamId={teamId}
        name={directory.data?.get(teamId)?.name}
        render={render}
      />
    )
  }

  if (directory.isPending) return <SkeletonList rows={6} />
  if (directory.isError) {
    return (
      <ErrorState
        error={directory.error}
        onRetry={() => {
          void directory.refetch()
        }}
      />
    )
  }

  const clubs = [...(directory.data?.values() ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name),
  )

  return (
    <div className="flex flex-col gap-1.5">
      <StepHeading>Welcher Verein?</StepHeading>
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        {clubs.map((club) => (
          <li key={club.id}>
            <StepRow
              image={club.image}
              name={club.name}
              square
              onClick={() => {
                onStep(club.id)
              }}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * One club's players — **mounted only once a club has been picked**.
 *
 * Not a branch inside {@link ClubSource}, because
 * [`useTeamProfile`](../../api/hooks/useTeam.ts) is not one request: it reads
 * every manager's squad to work out who owns whom, and that fan-out is gated
 * on the *league*, not on the club. Left in the parent it would fire the
 * moment the Vereine chip was tapped, before the reader had chosen anything.
 * As its own component it fires when the roster is actually asked for — and
 * then it is the very cache entry the [club page](../../pages/TeamDetailPage.tsx)
 * fills, so it is paid once per session.
 */
function ClubRoster({
  leagueId,
  teamId,
  name,
  render,
}: {
  leagueId: string
  teamId: string
  /** The club's name, from the table — the roster payload has it too. */
  name: string | undefined
  render: RenderList
}) {
  const { user } = useAuth()
  const profile = useTeamProfile(leagueId, teamId, user?.id)

  return (
    <div className="flex flex-col gap-1.5">
      <StepHeading>
        Kader von {name ?? profile.data?.teamName ?? 'diesem Verein'}
      </StepHeading>
      {render({
        data: profile.data?.players.map((player) => ({
          id: player.id,
          name: player.name,
          teamId,
          position: player.position,
          image: player.image,
          marketValue: player.marketValue,
          averagePoints: player.averagePoints,
          status: player.availability,
          note:
            player.owner === undefined
              ? 'frei'
              : `gehört ${player.owner.name ?? 'einem Manager'}`,
        })),
        isPending: profile.isPending,
        isError: profile.isError,
        error: profile.error,
        onRetry: () => {
          void profile.refetch()
        },
        empty: (
          <EmptyState
            icon={<Building2 size={22} />}
            title="Kein Spieler auf dieser Position"
            description="Wähle eine andere Position oder einen anderen Verein."
          />
        ),
      })}
    </div>
  )
}

/**
 * The plain name search — the same endpoint and the same debounce
 * [Spieler suchen](../../pages/PlayersPage.tsx) uses, so a term typed at speed
 * costs one request rather than eight.
 *
 * Unlike that page this one keeps the box's own draft in state and writes only
 * the settled term to the URL, for exactly the reason given there: a field
 * bound to the query string fights its own debounce.
 */
function SearchSource({
  leagueId,
  competitionId,
  render,
}: {
  leagueId: string
  competitionId: string
  render: RenderList
}) {
  const [params, setParams] = useSearchParams()
  /* Seeded from the URL once, at mount, and not bound to it: the address
     follows the settled term below, and a field that read back from the query
     string every render would fight the debounce. */
  const [draft, setDraft] = useState(() => params.get('q') ?? '')
  const settled = useDebouncedValue(draft.trim(), SEARCH_DEBOUNCE_MS)
  const search = usePlayerSearch(competitionId, leagueId, settled)

  const isTooShort = settled.length < SEARCH_MIN_LENGTH
  const isWorking =
    search.isFetching || (draft.trim() !== settled && draft.trim() !== '')

  /* The URL follows the **settled** term, which is also what the query uses,
     so the address and the rows on screen can never disagree. With `replace`,
     so a back press leaves the picker rather than walking back through half a
     name — the same arrangement `PlayersPage` uses. */
  useEffect(() => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (settled === '') next.delete('q')
        else next.set('q', settled)
        return next
      },
      { replace: true },
    )
  }, [settled, setParams])

  return (
    <div className="flex flex-col gap-3">
      <Input
        label="Spieler suchen"
        hideLabel
        type="search"
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value)
        }}
        placeholder="Name, z. B. Kane"
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        trailing={
          <span className="flex h-11 w-11 items-center justify-center text-faint">
            {isWorking ? <Spinner size={18} /> : <Search size={18} />}
          </span>
        }
      />

      {isTooShort ? (
        <EmptyState
          icon={<Search size={22} />}
          title="Nach einem Spieler suchen"
          description={`Ab ${String(SEARCH_MIN_LENGTH)} Buchstaben wird gesucht — die Suche startet von allein.`}
        />
      ) : (
        render({
          data: search.data?.map((result) => ({
            id: result.id,
            name: result.name,
            teamId: result.teamId,
            position: result.position,
            image: result.image,
            marketValue: result.marketValue,
            status: result.availability,
            note:
              result.owner === undefined ? 'frei' : `gehört ${result.owner}`,
          })),
          isPending: search.isPending,
          isError: search.isError,
          error: search.error,
          onRetry: () => {
            void search.refetch()
          },
          empty: (
            <EmptyState
              icon={<Search size={22} />}
              title={`Keine Treffer für „${settled}“`}
              description="Kickbase sucht nach dem Nachnamen — vielleicht ist er anders geschrieben."
            />
          ),
        })
      )}
    </div>
  )
}

/** The same half second [Spieler suchen](../../pages/PlayersPage.tsx) waits. */
const SEARCH_DEBOUNCE_MS = 500
