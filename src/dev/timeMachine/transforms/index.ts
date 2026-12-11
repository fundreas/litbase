/**
 * **Every endpoint the time machine rewinds**, and the ones it deliberately
 * does not. The inventory behind both lists is in
 * [docs/infrastructure.md](../../../../docs/infrastructure.md#the-time-machine).
 *
 * Patterns are anchored at both ends, so `/players/{id}` and
 * `/players/{id}/performance` cannot take each other's payloads; the
 * middleware takes the first match.
 */

import type { AnyRewinder } from '../registry'
import { activitiesRewinder } from './activities'
import { managerPerformanceRewinder } from './managerPerformance'
import { matchdaysRewinder } from './matchdays'
import { matchDetailsRewinder } from './matchDetails'
import { playerRewinder } from './player'
import { playerCenterRewinder } from './playerCenter'
import { playerPerformanceRewinder } from './playerPerformance'
import { rankingRewinder } from './ranking'
import { managerSquadRewinder, squadRewinder } from './squads'
import { tableRewinder } from './table'
import { teamcenterRewinder } from './teamcenter'

export const REWINDERS: readonly AnyRewinder[] = [
  matchdaysRewinder,
  matchDetailsRewinder,
  playerCenterRewinder,
  rankingRewinder,
  teamcenterRewinder,
  playerRewinder,
  playerPerformanceRewinder,
  managerPerformanceRewinder,
  managerSquadRewinder,
  squadRewinder,
  tableRewinder,
  activitiesRewinder,
]

/**
 * What a replay shows **as it is today**, said so in the panel: facts that
 * change outside matches, or whose history the API does not keep.
 */
export const NOT_REWOUND: readonly string[] = [
  'Transfermarkt, Gebote und Angebote',
  'Marktwerte und Teamwert',
  'Transfers: wer wen besitzt, Kader und aktuelle Aufstellung',
  'Verletzungen, Status und Aufstellungswahrscheinlichkeit',
  'Saisonpunkte in Wettbewerbs-, Vereins- und Suchlisten',
  'Kickbase-Punkte der Vereine in der Tabelle',
  'Battles und Erfolge',
  'LigaInsider-News',
]
