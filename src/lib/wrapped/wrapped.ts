import { EVENT_BUILDERS } from '@/lib/wrapped/events'
import {
  amLaengstenGehalten,
  dauerbrenner,
  eingesetzteSpieler,
  langesNachspiel,
  lieblingsspielerEinsaetze,
  lieblingsspielerPunkte,
  lieblingsvereine,
  mvpSammler,
  nullnummern,
  punkteAufDerBank,
  punkteProMinute,
  spielminuten,
  vereinsbrille,
} from '@/lib/wrapped/lineups'
import {
  schnaeppchen,
  teuersteFlops,
  transfergewinne,
  transferverluste,
  ueberzahlungen,
  wanderpokal,
} from '@/lib/wrapped/money'
import {
  fahrstuhl,
  knappsteDuelle,
  niederlagenserie,
  roteLaterne,
  siegesserie,
  tabellenfuehrer,
} from '@/lib/wrapped/table'
import type { Wrapped, WrappedBuilder, WrappedInput } from '@/lib/wrapped/types'

/**
 * **The catalogue, in the order it is told**: the table, then the lineups,
 * then the events, then the money.
 *
 * Unlike the two matchday stories there is **no selection and no cap**. A
 * season is read once in a while rather than every weekend, so every card
 * that builds is shown — and the order is fixed, so two readers of the same
 * league compare the same card at the same place.
 */
export const WRAPPED_BUILDERS: readonly WrappedBuilder[] = [
  tabellenfuehrer,
  roteLaterne,
  fahrstuhl,
  siegesserie,
  niederlagenserie,
  knappsteDuelle,
  dauerbrenner,
  lieblingsspielerEinsaetze,
  lieblingsspielerPunkte,
  mvpSammler,
  amLaengstenGehalten,
  spielminuten,
  punkteProMinute,
  eingesetzteSpieler,
  punkteAufDerBank,
  nullnummern,
  langesNachspiel,
  lieblingsvereine,
  vereinsbrille,
  ...EVENT_BUILDERS,
  transfergewinne,
  transferverluste,
  ueberzahlungen,
  teuersteFlops,
  schnaeppchen,
  wanderpokal,
]

/**
 * **The season up to `upToDay`, as a story** — every card whose data was
 * thick enough, in catalogue order.
 *
 * A builder that throws is a bug in one card and must not cost the reader
 * the other thirty, so each one is run on its own.
 */
export function buildWrapped(input: WrappedInput): Wrapped {
  const pages = WRAPPED_BUILDERS.flatMap((builder) => {
    try {
      const page = builder(input)
      return page === null ? [] : [page]
    } catch (error) {
      if (import.meta.env.DEV) console.error(error)
      return []
    }
  })
  return { upToDay: input.upToDay, pages }
}
