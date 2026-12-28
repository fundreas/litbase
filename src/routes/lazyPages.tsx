import { lazy } from 'react'

/**
 * Route-level code splitting. Kept apart from `router.tsx` so that file exports
 * only the route table — a module that mixes components with plain values
 * breaks React Fast Refresh.
 *
 * Each page is a named export, hence the `default:` re-wrap.
 */

export const LeagueGate = lazy(async () => ({
  default: (await import('@/pages/LeagueGate')).LeagueGate,
}))

export const JoinLeaguePage = lazy(async () => ({
  default: (await import('@/pages/JoinLeaguePage')).JoinLeaguePage,
}))

export const EventsPage = lazy(async () => ({
  default: (await import('@/pages/EventsPage')).EventsPage,
}))

export const LeaguePage = lazy(async () => ({
  default: (await import('@/pages/LeaguePage')).LeaguePage,
}))

export const SquadPage = lazy(async () => ({
  default: (await import('@/pages/SquadPage')).SquadPage,
}))

export const MarketPage = lazy(async () => ({
  default: (await import('@/pages/MarketPage')).MarketPage,
}))

export const WhatIfPage = lazy(async () => ({
  default: (await import('@/pages/WhatIfPage')).WhatIfPage,
}))

export const DritteHalbzeitPage = lazy(async () => ({
  default: (await import('@/pages/DritteHalbzeitPage')).DritteHalbzeitPage,
}))

export const VorgluehenPage = lazy(async () => ({
  default: (await import('@/pages/VorgluehenPage')).VorgluehenPage,
}))

export const MatchcenterPage = lazy(async () => ({
  default: (await import('@/pages/MatchcenterPage')).MatchcenterPage,
}))

export const ManagerMatchdayPage = lazy(async () => ({
  default: (await import('@/pages/ManagerMatchdayPage')).ManagerMatchdayPage,
}))

export const DuelDetailPage = lazy(async () => ({
  default: (await import('@/pages/DuelDetailPage')).DuelDetailPage,
}))

export const MatchdayPage = lazy(async () => ({
  default: (await import('@/pages/MatchdayPage')).MatchdayPage,
}))

export const MatchDetailPage = lazy(async () => ({
  default: (await import('@/pages/MatchDetailPage')).MatchDetailPage,
}))

export const RankingPage = lazy(async () => ({
  default: (await import('@/pages/RankingPage')).RankingPage,
}))

export const SeasonPage = lazy(async () => ({
  default: (await import('@/pages/SeasonPage')).SeasonPage,
}))

export const ManagerDetailPage = lazy(async () => ({
  default: (await import('@/pages/ManagerDetailPage')).ManagerDetailPage,
}))

export const PreferencesPage = lazy(async () => ({
  default: (await import('@/pages/PreferencesPage')).PreferencesPage,
}))

export const PlayersPage = lazy(async () => ({
  default: (await import('@/pages/PlayersPage')).PlayersPage,
}))

export const PlayerDetailPage = lazy(async () => ({
  default: (await import('@/pages/PlayerDetailPage')).PlayerDetailPage,
}))

export const PlayerComparePage = lazy(async () => ({
  default: (await import('@/pages/PlayerComparePage')).PlayerComparePage,
}))

export const TeamDetailPage = lazy(async () => ({
  default: (await import('@/pages/TeamDetailPage')).TeamDetailPage,
}))

// The sign-in with a token from Kickbase's web app: its instructions, and
// where the bookmarklet lands. See docs/pages/token-login.md.
export const TokenLoginPage = lazy(async () => ({
  default: (await import('@/pages/TokenLoginPage')).TokenLoginPage,
}))

export const TokenLoginOpenPage = lazy(async () => ({
  default: (await import('@/pages/TokenLoginOpenPage')).TokenLoginOpenPage,
}))
