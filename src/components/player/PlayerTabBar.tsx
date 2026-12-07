import {
  ArrowLeftRight,
  BarChart3,
  LineChart,
  Newspaper,
  User,
} from 'lucide-react'

import { PLAYER_TABS, type PlayerTab } from '@/components/player/playerTabs'
import { BottomTabBar, type BottomTab } from '@/components/ui/BottomTabBar'

/**
 * The player page's views, docked at the bottom.
 *
 * A thin wrapper over [`BottomTabBar`](../ui/BottomTabBar.tsx), which the squad
 * page uses too — all this adds is the tab list and the fact that Details is
 * the **bare** route, so its URL stays the short one.
 *
 * **Five where there is news to show**, four otherwise: LigaInsider's news is
 * a view of this player only where a proxy in front of ligainsider is
 * configured and the table knows him, so the tab comes and goes with the
 * route — the same arrangement as the club page's *Live*. Past five items the
 * bar tightens itself; see [`BottomTabBar`](../ui/BottomTabBar.tsx).
 */
export function PlayerTabBar({
  basePath,
  active,
  hasNews,
}: {
  /** The player's route without a tab segment. */
  basePath: string
  active: PlayerTab
  hasNews: boolean
}) {
  const tabs: BottomTab[] = [
    {
      value: PLAYER_TABS.details,
      label: 'Details',
      icon: User,
      to: basePath,
    },
    {
      value: PLAYER_TABS.performance,
      label: 'Leistung',
      icon: BarChart3,
      to: `${basePath}/${PLAYER_TABS.performance}`,
    },
    {
      value: PLAYER_TABS.market,
      label: 'Markt',
      icon: LineChart,
      to: `${basePath}/${PLAYER_TABS.market}`,
    },
    {
      value: PLAYER_TABS.transfers,
      label: 'Transfers',
      icon: ArrowLeftRight,
      to: `${basePath}/${PLAYER_TABS.transfers}`,
    },
    ...(hasNews
      ? [
          {
            value: PLAYER_TABS.news,
            label: 'News',
            icon: Newspaper,
            to: `${basePath}/${PLAYER_TABS.news}`,
          },
        ]
      : []),
  ]

  return <BottomTabBar tabs={tabs} active={active} ariaLabel="Spieleransicht" />
}
