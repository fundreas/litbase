/**
 * The two **squad** payloads — the account's own (`/squad`) and any
 * manager's (`/managers/{userId}/squad`) — with each player's season figures
 * (`p`, `ap`) **as they stood at the instant**, from his
 * [performance](./playerPerformance.ts).
 *
 * The squad itself is today's: who owns whom, the lineup slots, market values
 * and statuses are not rewound (transfers and the market are on the panel's
 * list). Costs one performance read per player, once — the raw cache keeps
 * them.
 */

import type { ManagerSquadResponse, SquadResponse } from '@/api/types'

import { seasonPointsAt } from '../derive'
import { defineRewinder } from '../registry'

export const managerSquadRewinder = defineRewinder<ManagerSquadResponse>({
  name: 'Managerkader',
  pattern:
    /^\/v4\/leagues\/(?<leagueId>[^/]+)\/managers\/(?<userId>[^/]+)\/squad$/,
  async rewind(raw, ctx, request) {
    const leagueId = request.route.leagueId ?? ''
    return {
      ...raw,
      it: await Promise.all(
        (raw.it ?? []).map(async (player) => ({
          ...player,
          ...(await seasonPointsAt(ctx, leagueId, player.pi, player.p)),
        })),
      ),
    }
  },
})

export const squadRewinder = defineRewinder<SquadResponse>({
  name: 'Kader',
  pattern: /^\/v4\/leagues\/(?<leagueId>[^/]+)\/squad$/,
  async rewind(raw, ctx, request) {
    const leagueId = request.route.leagueId ?? ''
    return {
      ...raw,
      it: await Promise.all(
        (raw.it ?? []).map(async (player) => ({
          ...player,
          ...(await seasonPointsAt(ctx, leagueId, player.i, player.p)),
        })),
      ),
    }
  },
})
