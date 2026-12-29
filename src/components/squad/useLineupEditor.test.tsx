// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, StrictMode, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { PositionKey, SquadMember } from '@/api/models'
import {
  useLineupEditor,
  type LineupEditor,
} from '@/components/squad/useLineupEditor'

/**
 * **The sandbox editor against a squad that loses and regains players** — what
 * the what-if page does to it whenever somebody is marked as sold.
 */

;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

function member(
  id: string,
  position: PositionKey,
  lineupOrder?: number,
): SquadMember {
  return {
    id,
    lastName: id,
    teamId: '1',
    position,
    marketValue: 1,
    marketValueTrend: 'flat',
    profitLoss: 0,
    totalPoints: 0,
    averagePoints: 0,
    status: 0,
    offerCount: 0,
    lineupOrder,
  } as SquadMember
}

/** A full 4-4-2, and a midfielder and a forward on the bench. */
const SQUAD: SquadMember[] = [
  member('gk', 'gk', 0),
  ...['d1', 'd2', 'd3', 'd4'].map((id, i) => member(id, 'def', 1 + i)),
  ...['m1', 'm2', 'm3', 'm4'].map((id, i) => member(id, 'mid', 5 + i)),
  ...['f1', 'f2'].map((id, i) => member(id, 'fwd', 9 + i)),
  member('m5', 'mid'),
  member('f3', 'fwd'),
]
const ELEVEN = SQUAD.slice(0, 11).map((player) => player.id)

let container: HTMLDivElement
let root: Root
let editor: LineupEditor
const client = new QueryClient()

function Probe({ squad }: { squad: SquadMember[] }) {
  const current = useLineupEditor({ squad, leagueId: '1', persist: false })
  useEffect(() => {
    editor = current
  })
  return null
}

/** The squad with these players marked as sold. */
function sell(...sold: string[]) {
  act(() => {
    root.render(
      <StrictMode>
        <QueryClientProvider client={client}>
          <Probe squad={SQUAD.filter((player) => !sold.includes(player.id))} />
        </QueryClientProvider>
      </StrictMode>,
    )
  })
}

function player(id: string): SquadMember {
  const found = SQUAD.find((entry) => entry.id === id)
  if (found === undefined) throw new Error(`no player "${id}"`)
  return found
}

/** The lit shirts and the pitch, which must never disagree. */
function fielded(): string[] {
  const lit = SQUAD.filter((entry) => editor.isFielded(entry.id))
  const onPitch = editor.lineup.map((entry) => entry.id)
  expect(lit.map((entry) => entry.id).sort()).toEqual([...onPitch].sort())
  return onPitch
}

beforeEach(() => {
  container = document.createElement('div')
  root = createRoot(container)
  sell()
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
})

describe('useLineupEditor on a changing squad', () => {
  it('unlights a sold player, and puts him back where he stood', () => {
    expect(fielded()).toEqual(ELEVEN)

    sell('m1')
    expect(editor.isFielded('m1')).toBe(false)
    expect(fielded()).toHaveLength(10)

    sell()
    expect(fielded()).toEqual(ELEVEN)
  })

  it('leaves him on the bench once his place is taken', () => {
    sell('m1')
    act(() => {
      editor.toggle(player('m5'))
    })
    expect(fielded()).toHaveLength(11)

    sell()
    expect(editor.isFielded('m1')).toBe(false)
    expect(fielded()).toHaveLength(11)

    // …and a place opening up later is not his by itself.
    act(() => {
      editor.remove('m5')
    })
    expect(editor.isFielded('m1')).toBe(false)
    expect(fielded()).toHaveLength(10)
  })

  it('still reorders the pitch while a player is sold', () => {
    sell('d1')
    const order = ['gk', 'd3', 'd2', 'd4', ...ELEVEN.slice(5)]
    act(() => {
      editor.reorder(order)
    })
    expect(fielded()).toEqual(order)
  })

  it('fields the incoming player exactly once on a swap', () => {
    act(() => {
      editor.toggle(player('f3'))
    })
    expect(editor.incoming?.id).toBe('f3')

    act(() => {
      editor.confirmSwap(player('f1'))
    })
    expect(editor.incoming).toBeNull()
    expect(fielded()).toEqual([...ELEVEN.filter((id) => id !== 'f1'), 'f3'])
  })
})
