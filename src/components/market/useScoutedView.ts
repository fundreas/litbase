import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import { readJson, writeJson } from '@/lib/storage'

import {
  SCOUT_FILTERS,
  SCOUT_OWNERSHIPS,
  SCOUT_SORTS,
  type ScoutCuts,
  type ScoutFilter,
  type ScoutOwnership,
  type ScoutSort,
} from './scoutedList'

const STORAGE_KEY = 'litbase.scouted.view'

/** The three parameters, in the spelling the query string uses. */
const PARAM_KEYS = ['sort', 'on', 'own'] as const

/**
 * **How the scout list is being read** — the ordering and the two cuts, as the
 * raw strings they travel as.
 *
 * A key is absent when that question is at its default, in the query string
 * and in storage alike: a parameter naming the absence of a choice is noise in
 * a shared link, and remembering one is remembering nothing.
 */
type ScoutedView = Partial<Record<(typeof PARAM_KEYS)[number], string>>

/**
 * **The scout list's ordering and cuts, in the URL and remembered between
 * visits.**
 *
 * The query string stays the truth of the matter while the page is open: a
 * list sorted by value and cut to the free agents on the market survives a
 * refresh and can be sent to somebody. What storage adds is the *next* visit —
 * arriving at the tab from the market, from a bookmark or from a cold start
 * puts the reader back in the view they left, which is what every other
 * reading preference in the app does ([`useValueMode`](../squad/useValueMode.ts)).
 *
 * **A link wins over the memory.** If the URL names any of the three, it is
 * taken whole and nothing is restored on top of it — otherwise following a
 * link sorted by name would hand the sender's list back through the
 * recipient's last filter, and the link would not mean what it said.
 *
 * Restoration happens **once per mount**, so clearing the filters back to
 * their defaults empties the query string and leaves it empty rather than
 * being immediately re-filled by what was just cleared.
 *
 * Not per league: this is how a reader likes to read the list, not a fact
 * about one of them.
 */
export function useScoutedView(): {
  sort: ScoutSort
  cuts: ScoutCuts
  setSort: (next: ScoutSort) => void
  setCuts: (next: ScoutCuts) => void
} {
  const [searchParams, setSearchParams] = useSearchParams()
  /* What the device remembers, read once at mount and then kept in step with
     every write — so an empty query string means *the defaults* the moment the
     reader has chosen them, and *the remembered view* before that. That is
     what makes clearing the filters stick instead of being undone by the
     restore below. */
  const [stored, setStored] = useState<ScoutedView>(
    () => readJson<ScoutedView>(STORAGE_KEY) ?? {},
  )

  const fromUrl = PARAM_KEYS.some((key) => searchParams.has(key))
  /* Before the restore has had its turn, a bare URL is read as the remembered
     view — so the first paint is already the list the reader left, with no
     frame of the default ordering in between. */
  const view: ScoutedView = fromUrl
    ? Object.fromEntries(
        PARAM_KEYS.flatMap((key) => {
          const value = searchParams.get(key)
          return value === null ? [] : [[key, value]]
        }),
      )
    : stored

  useEffect(() => {
    if (fromUrl) return
    const remembered = Object.entries(stored)
    if (remembered.length === 0) return
    // So that what the button says, what the list shows and what the address
    // bar carries are one thing from here on — and so that the restored view
    // is as shareable as one picked by hand.
    setSearchParams(
      (params) => {
        for (const [key, value] of remembered) params.set(key, value)
        return params
      },
      { replace: true },
    )
  }, [fromUrl, stored, setSearchParams])

  /* The sheet is a filter, not a destination: twenty taps inside it should
     leave one entry behind, so `back` means "off the scout list" rather than
     "the previous choice". */
  const write = (next: ScoutedView) => {
    const merged: ScoutedView = { ...view, ...next }
    setSearchParams(
      (params) => {
        for (const key of PARAM_KEYS) {
          const value = merged[key]
          if (value === undefined) params.delete(key)
          else params.set(key, value)
        }
        return params
      },
      { replace: true },
    )
    /* `undefined` entries drop out in the serialising, which is why a view
       returned to its defaults is remembered as nothing rather than as three
       keys spelling out the defaults. A refusal to store — private mode, a
       full quota — costs the memory and nothing else. */
    setStored(merged)
    writeJson(STORAGE_KEY, merged)
  }

  return {
    sort: toSort(view.sort),
    cuts: {
      market: toFilter(view.on),
      ownership: toOwnership(view.own),
    },
    setSort: (next) => {
      write({ sort: next === 'added' ? undefined : next })
    },
    setCuts: (next) => {
      write({
        on: next.market === 'all' ? undefined : next.market,
        own: next.ownership === 'all' ? undefined : next.ownership,
      })
    },
  }
}

/** `?sort=` → an ordering. Anything unknown falls back to the default. */
function toSort(raw: string | undefined): ScoutSort {
  return SCOUT_SORTS.some((option) => option.key === raw)
    ? (raw as ScoutSort)
    : 'added'
}

/** `?on=` → the market cut. Anything unknown falls back to the whole list. */
function toFilter(raw: string | undefined): ScoutFilter {
  return SCOUT_FILTERS.some((option) => option.key === raw)
    ? (raw as ScoutFilter)
    : 'all'
}

/** `?own=` → the ownership cut, by the same rule. */
function toOwnership(raw: string | undefined): ScoutOwnership {
  return SCOUT_OWNERSHIPS.some((option) => option.key === raw)
    ? (raw as ScoutOwnership)
    : 'all'
}
