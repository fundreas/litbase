import {
  ChevronRight,
  Coffee,
  ExternalLink,
  LogOut,
  Plus,
  TicketPlus,
} from 'lucide-react'
import { useMemo } from 'react'
import { NavLink, useLocation } from 'react-router'

import { useRanking } from '@/api/hooks/useRanking'
import { useAuth } from '@/auth/useAuth'
import {
  DONATION,
  isNavItemActive,
  ISSUE_TRACKER,
  NAV_ITEMS,
} from '@/components/layout/navigation'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { useActiveLeague } from '@/league/useActiveLeague'
import { cn } from '@/lib/cn'

/**
 * One row style for every entry, so the drawer and the permanent sidebar
 * cannot drift apart visually.
 */
const ROW =
  'flex h-12 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-150'
const ROW_ACTIVE = 'bg-accent/15 text-accent'
const ROW_IDLE = 'text-muted hover:bg-surface-2 hover:text-ink'

/**
 * The navigation itself: which league you are in, the pages, and the way into
 * another league.
 *
 * Rendered in two places — inside the [`NavDrawer`](./NavDrawer.tsx) on narrow
 * screens and inside the [`NavSidebar`](./NavSidebar.tsx) from `lg` up — which
 * is the whole reason it is a component rather than markup in the drawer. The
 * two surfaces differ only in their frame.
 *
 * `onNavigate` is what the drawer passes to close itself on a tap. The sidebar
 * has nothing to close, so it passes nothing.
 */
export function NavContent({ onNavigate }: { onNavigate?: () => void }) {
  const { league, leagueId } = useActiveLeague()
  const { pathname } = useLocation()

  // Duel leagues get an extra page, and nothing in the URL says whether this
  // is one — it is read off the standings. That makes the navigation a
  // consumer of a query, which it otherwise would not be; the cost is one
  // small request already shared with the events page and the ranking page.
  const { data: ranking } = useRanking(leagueId)
  const items = useMemo(
    () =>
      NAV_ITEMS.filter(
        (item) =>
          item.requiresDuelMode !== true || ranking?.isDuelMode === true,
      ),
    [ranking],
  )

  return (
    <>
      {/*
        The league, and the way into it. It was a plain box with the budget
        under the name — the manager's money, printed where the *league* is
        named, and already on Transfermarkt where it is spent. Now the card is
        the entry point to the [Liga page](../../pages/LeaguePage.tsx): the
        rules it plays by, everyone in it, and the battles running inside it.
        Nothing else in the app named the league and went nowhere.
      */}
      <NavLink
        to={`/leagues/${leagueId}/league`}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            'mb-3 flex items-center gap-3 rounded-card border px-3 py-3 transition-colors',
            isActive
              ? 'border-accent/50 bg-accent/10'
              : 'border-line bg-surface hover:bg-surface-2',
          )
        }
      >
        {({ isActive }) => (
          <>
            <Avatar src={league.image} name={league.name} size={40} square />
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
              {league.name}
            </p>
            <ChevronRight
              size={16}
              className={cn(
                'shrink-0',
                isActive ? 'text-accent' : 'text-faint',
              )}
            />
          </>
        )}
      </NavLink>

      <nav className="flex flex-col gap-1">
        {items.map((item) => {
          const { to, label, icon: Icon } = item
          // Not NavLink's own `isActive`: one entry can cover several routes
          // of the same page, so the match comes from the item's own rules.
          const isActive = isNavItemActive(item, pathname, leagueId)
          return (
            <NavLink
              key={to}
              to={`/leagues/${leagueId}/${to}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={onNavigate}
              className={cn(ROW, isActive ? ROW_ACTIVE : ROW_IDLE)}
            >
              <Icon size={20} className={isActive ? '' : 'text-faint'} />
              {label}
            </NavLink>
          )
        })}
      </nav>

      {/* Separate from NAV_ITEMS: /join is not league-scoped, so it cannot be
          built from the `/leagues/:leagueId/...` pattern the others use. It
          also needs to be reachable by users who already have a league and
          therefore never see the /leagues gate. */}
      <div className="mt-3 border-t border-line pt-3">
        <NavLink
          to="/join"
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(ROW, isActive ? ROW_ACTIVE : ROW_IDLE)
          }
        >
          {({ isActive }) => (
            <>
              <Plus size={20} className={isActive ? '' : 'text-faint'} />
              Liga beitreten
            </>
          )}
        </NavLink>
      </div>
    </>
  )
}

/**
 * **The foot of both navigation surfaces** — the way to file a ticket, the way
 * to say thanks, and the way out.
 *
 * One component rather than two footers that happen to agree, for the same
 * reason {@link NavContent} is one: the [drawer](./NavDrawer.tsx) and the
 * [sidebar](./NavSidebar.tsx) are the same navigation in two frames, and a
 * footer written out twice is the one that drifts.
 *
 * All three rows are pinned here rather than listed with the pages above,
 * because none is a page: they are what you do *with the app* rather than in
 * the league, and the foot of a nav is where an app puts those.
 */
export function NavFooter({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex flex-col gap-1">
      <NavIssueLink onNavigate={onNavigate} />
      <NavDonateLink onNavigate={onNavigate} />
      <NavSignOutButton />
    </div>
  )
}

/**
 * The shell the footer's outbound links share — the ghost button's classes,
 * written out because `Button` renders a `<button>` and these have to be real
 * anchors: middle-click, "open in new tab" and a visible target on hover are
 * exactly what a link out of the app is wanted for.
 */
const OUTBOUND_ROW = cn(
  'inline-flex h-11 w-full items-center justify-start gap-2 rounded-xl px-4',
  'text-sm font-semibold transition-colors duration-150 select-none',
  'text-muted hover:bg-surface-2 hover:text-ink active:bg-line',
)

/**
 * The way to report a bug or ask for something —
 * [the project's issues](./navigation.ts), on GitHub.
 *
 * In the **same shell as the sign-out row** below it ({@link OUTBOUND_ROW}),
 * so the rows read as one footer rather than as links that wandered in.
 *
 * The arrow on the right is the app's mark for leaving it, the same one
 * [`LigainsiderLink`](../LigainsiderLink.tsx) ends with.
 *
 * `onNavigate` closes the drawer, as it does on every other row in it: the new
 * tab takes the foreground, and coming back to a drawer still standing open
 * over the page would be the app remembering a detour the reader has finished
 * with. The sidebar has nothing to close and passes nothing.
 */
export function NavIssueLink({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <a
      href={ISSUE_TRACKER.url}
      target="_blank"
      rel="noopener noreferrer"
      title={ISSUE_TRACKER.title}
      onClick={onNavigate}
      className={OUTBOUND_ROW}
    >
      <TicketPlus size={18} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate text-left">
        {ISSUE_TRACKER.label}
      </span>
      <ExternalLink
        size={14}
        aria-hidden="true"
        className="shrink-0 text-faint"
      />
    </a>
  )
}

/**
 * The way to say thanks — [the author's tip jar](./navigation.ts), on Buy Me a
 * Coffee. The same shell and the same closing arrow as the issue link above
 * it, for the same reasons; the only thing of its own is the cup.
 */
export function NavDonateLink({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <a
      href={DONATION.url}
      target="_blank"
      rel="noopener noreferrer"
      title={DONATION.title}
      onClick={onNavigate}
      className={OUTBOUND_ROW}
    >
      <Coffee size={18} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate text-left">
        {DONATION.label}
      </span>
      <ExternalLink
        size={14}
        aria-hidden="true"
        className="shrink-0 text-faint"
      />
    </a>
  )
}

/**
 * Sign out. Sits in the drawer's footer and at the foot of the sidebar.
 *
 * Red like the same entry in the [`UserMenu`](./UserMenu.tsx): one action, two
 * places, and nothing else in the app leaves. Ghost rather than the `danger`
 * variant so it stays a flat row in a footer — the colour is the warning, not
 * a filled box.
 */
export function NavSignOutButton() {
  const { signOut } = useAuth()

  return (
    <Button
      variant="ghost"
      fullWidth
      leadingIcon={<LogOut size={18} />}
      className="justify-start text-negative hover:bg-negative/15 hover:text-negative active:bg-negative/25"
      onClick={signOut}
    >
      Abmelden
    </Button>
  )
}
