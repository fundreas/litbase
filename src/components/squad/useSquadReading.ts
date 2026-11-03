import { CalendarDays, Coins } from 'lucide-react'
import { useState } from 'react'

import { readString, writeString } from '@/lib/storage'

/**
 * **What the right-hand end of a rival manager's squad row is about.**
 *
 *  - `values` — the money. What he is worth, what that did overnight or since
 *    he was bought, and the one crest of his next opponent.
 *  - `fixtures` — the **next four opponents** instead, one crest per matchday.
 *
 * Two readings rather than one longer row, because they answer questions from
 * different weeks. *Is he worth selling before the morning* is asked at the
 * price; *has this squad drawn a kind month* is asked at the fixture list, and
 * it cannot be asked at all while each row carries a single crest — you would
 * be visiting twenty player pages to assemble it.
 *
 * They cannot sit side by side on a phone row: the four crests want about the
 * width the price and its delta take, which is exactly why this is a switch
 * and not an extra column.
 *
 * **One's own Kader has neither reading, and no switch.** Its rows end in a
 * [fixture panel](./FixtureTrack.tsx) instead — three matchdays as a track,
 * five under a tap — which is the same question answered without the price
 * leaving the row. See [the squad page](../../../docs/pages/squad.md).
 */
export type SquadReading = 'values' | 'fixtures'

const STORAGE_KEY = 'litbase.squad.reading'

/**
 * The choice, remembered across visits.
 *
 * **Only a rival's Kader offers it.** One's own list dropped the switch: its
 * rows end in a [fixture panel](./FixtureTrack.tsx) that opens five matchdays
 * on a tap, which answers *has this squad drawn a kind month* without taking
 * the price off the row to do it. A rival's rows have no such panel, so there
 * the strip is still the only way to ask.
 *
 * Through the app's safe localStorage wrapper, so blocked storage costs a
 * remembered preference and nothing more.
 *
 * Not in the URL: a preference, not a place.
 */
export function useSquadReading(): [
  SquadReading,
  (next: SquadReading) => void,
] {
  const [reading, setReadingState] = useState<SquadReading>(
    () => (readString(STORAGE_KEY) as SquadReading | null) ?? 'values',
  )

  const setReading = (next: SquadReading) => {
    setReadingState(next)
    writeString(STORAGE_KEY, next)
  }

  return [reading, setReading]
}

/**
 * **What each reading is called**, on the button and in the tooltips the rows
 * carry — one table, so the control and the rows it governs can never drift
 * into describing different things. The arrangement
 * [`VALUE_MODE`](./useValueMode.ts) uses, next to which this button sits.
 */
export const SQUAD_READING = {
  values: {
    icon: Coins,
    label: 'Werte',
    title: 'Marktwert und Veränderung',
  },
  fixtures: {
    icon: CalendarDays,
    label: 'Spielplan',
    title: 'Die nächsten Gegner, ein Wappen je Spieltag',
  },
} as const satisfies Record<
  SquadReading,
  { icon: typeof Coins; label: string; title: string }
>
