import { Check, RotateCcw } from 'lucide-react'

import { InfoDialog } from '@/components/ui/InfoDialog'
import { cn } from '@/lib/cn'

import {
  activeCutCount,
  NO_CUTS,
  SCOUT_FILTERS,
  SCOUT_OWNERSHIPS,
  SCOUT_SORTS,
  type ScoutCuts,
  type ScoutFilter,
  type ScoutOwnership,
  type ScoutSort,
} from './scoutedList'

/**
 * **How the scout list is ordered and cut**, in a sheet rather than in chips
 * along the top of it.
 *
 * ## Why a sheet and not a chip row
 *
 * There are three questions now — the ordering, *is he for sale*, *does anybody
 * own him* — and nine options between them. As chips that is three labelled
 * rows above the list: on a phone they take most of the first screen, so the
 * list a reader came for starts below the fold, and two of the three rows are
 * answering a question nobody is currently asking. A button is one line, and
 * what it costs is a tap before the first change of mind.
 *
 * The [market](../../pages/MarketPage.tsx)'s own position chips stay chips:
 * one question, five one-word options, and a cut that is changed constantly
 * while scanning. That is the case a chip row is for, and it is not this one.
 *
 * ## Why the options wrap here
 *
 * Everywhere else in the app a row of chips **scrolls sideways and never
 * wraps** — that rule exists because a wrapped row in a page's header eats
 * vertical space the list needs, and because getting the swipe to land on a
 * real phone took a report from one. Inside a sheet neither applies: the sheet
 * is already the whole decision, it has room to be tall, and a scrolling row
 * inside a modal hides options behind a gesture nobody expects there. So these
 * wrap, and they are the only ones in the app that do.
 *
 * ## It applies as you tap
 *
 * No *Anwenden* button. Every choice is one of three in its group, the list
 * behind the sheet is already redrawn by the time it closes, and a sheet that
 * banked the changes would need a cancel as well — two buttons for a decision
 * that is undone by tapping the other option.
 */
export function ScoutedFilterSheet({
  open,
  onOpenChange,
  sort,
  cuts,
  onSort,
  onCuts,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  sort: ScoutSort
  cuts: ScoutCuts
  onSort: (sort: ScoutSort) => void
  onCuts: (cuts: ScoutCuts) => void
}) {
  const isCut = activeCutCount(cuts) > 0

  return (
    <InfoDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Scoutliste sortieren und filtern"
    >
      <Group label="Sortieren nach">
        {SCOUT_SORTS.map((option) => (
          <Option
            key={option.key}
            label={option.label}
            isActive={sort === option.key}
            onClick={() => {
              onSort(option.key)
            }}
          />
        ))}
      </Group>

      <Group label="Transfermarkt">
        {SCOUT_FILTERS.map((option) => (
          <Option
            key={option.key}
            label={option.label}
            isActive={cuts.market === option.key}
            onClick={() => {
              onCuts({ ...cuts, market: option.key as ScoutFilter })
            }}
          />
        ))}
      </Group>

      <Group label="Besitz">
        {SCOUT_OWNERSHIPS.map((option) => (
          <Option
            key={option.key}
            label={option.label}
            isActive={cuts.ownership === option.key}
            onClick={() => {
              onCuts({ ...cuts, ownership: option.key as ScoutOwnership })
            }}
          />
        ))}
      </Group>

      {/* **Only when there is something to reset**, and it clears the cuts and
          not the ordering: a list always has an order, so "zurücksetzen" there
          would mean *a different order* rather than *no order*, and the three
          options above say that better than a fourth control would. */}
      {isCut && (
        <button
          type="button"
          onClick={() => {
            onCuts(NO_CUTS)
          }}
          className={cn(
            'mt-1 flex items-center justify-center gap-1.5 self-start rounded-full',
            'px-2.5 py-1.5 text-xs font-medium text-muted',
            'transition-colors hover:text-ink',
            'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
          )}
        >
          <RotateCcw size={13} aria-hidden="true" />
          Filter zurücksetzen
        </button>
      )}
    </InfoDialog>
  )
}

/** One question, with its answers under it. */
function Group({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="px-0.5 text-[0.6875rem] tracking-wide text-faint uppercase">
        {label}
      </span>
      {/* Wrapping, not scrolling — see the component docs. */}
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {children}
      </div>
    </div>
  )
}

/**
 * One answer.
 *
 * Shaped like the app's [`FilterChip`](../ui/FilterChip.tsx) and not reusing
 * it, because it is a different control: these are the three mutually
 * exclusive answers to one question, so the chosen one carries a **tick** and
 * `aria-pressed` would be the wrong word for it — a radio in a group is what
 * it is, and that is what a screen reader is told.
 */
function Option({
  label,
  isActive,
  onClick,
}: {
  label: string
  isActive: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isActive}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3',
        'text-xs font-medium whitespace-nowrap transition-colors',
        'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
        isActive
          ? 'border-accent bg-accent/15 text-accent'
          : 'border-line bg-surface text-muted hover:text-ink active:bg-surface-2',
      )}
    >
      {isActive && <Check size={13} aria-hidden="true" className="shrink-0" />}
      {label}
    </button>
  )
}
