import { Menu, Search } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Link } from 'react-router'

import { LeagueSwitcher } from '@/components/layout/LeagueSwitcher'
import { OfferNotice } from '@/components/layout/OfferNotice'
import { UserMenu } from '@/components/layout/UserMenu'
import { useActiveLeague } from '@/league/useActiveLeague'

/** Dev only — see the header's render. `null` in a build. */
const TimeMachineBadge = import.meta.env.DEV
  ? lazy(() => import('@/dev/timeMachine/TimeMachineBadge'))
  : null

/**
 * The app bar: hamburger on the left, league context in the middle, search and
 * the account avatar on the right. Sticky, and padded for notched phones.
 *
 * It spans the **full window width** and sits above both navigation surfaces,
 * so the [sidebar](./NavSidebar.tsx) starts underneath it rather than beside
 * it. The bar's contents are no longer capped to the content column's
 * `max-w-well`: with a sidebar taking the left of the screen, a centred bar left
 * the avatar floating in the middle of a wide window instead of in its corner.
 *
 * The hamburger is `lg:hidden` — the width at which the sidebar becomes
 * permanent — so exactly one navigation surface is ever available.
 *
 * ## The magnifier
 *
 * [Finding a player by name](../../pages/PlayersPage.tsx) is in the bar rather
 * than in the drawer because it is wanted *from* a page — mid-thought, while
 * reading about somebody else — and a search two taps deep is a search nobody
 * makes. It sits beside the avatar for the same reason Einstellungen is behind
 * it: the right-hand corner is the reader's own, and the drawer lists the
 * league's pages.
 *
 * ## The second line
 *
 * Under the bar sits [`OfferNotice`](./OfferNotice.tsx), which is nothing at
 * all until another manager bids on a player of yours. It is *inside* this
 * element rather than under it in the shell so that it sticks with the bar
 * instead of scrolling away, and it is here rather than in
 * [`AppShell`](./AppShell.tsx) for the same reason. It is the only thing in
 * this header that knows anything about the league's data; what that costs and
 * what makes it reappear is written up in the component.
 */
export function Header({ onOpenNav }: { onOpenNav: () => void }) {
  const { leagueId } = useActiveLeague()

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md">
      <div className="pt-safe" />
      <div className="flex h-(--header-h) w-full items-center gap-1 px-2 lg:px-4">
        <button
          type="button"
          onClick={onOpenNav}
          aria-label="Menü öffnen"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-ink active:bg-line lg:hidden"
        >
          <Menu size={22} />
        </button>

        <div className="min-w-0 flex-1">
          <LeagueSwitcher />
        </div>

        {/* Dev only. A page replaying a past matchday as if it were live
            has to say so somewhere that does not scroll away. Loaded lazily
            behind the `import.meta.env.DEV` literal, so a production build
            does not contain it. */}
        {TimeMachineBadge !== null && (
          <Suspense fallback={null}>
            <TimeMachineBadge />
          </Suspense>
        )}

        {/* A link, not a button opening a sheet: the search is a page, so it
            is linkable, bookmarkable and leaves the bar behind rather than
            covering it. `shrink-0` keeps it in its corner while the league
            name in the middle takes whatever width is left. */}
        <Link
          to={`/leagues/${leagueId}/players`}
          aria-label="Spieler suchen"
          title="Spieler suchen"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-ink active:bg-line"
        >
          <Search size={20} />
        </Link>

        <UserMenu />
      </div>

      <OfferNotice />
    </header>
  )
}
