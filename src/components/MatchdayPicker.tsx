import { Check, ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import {
  matchdayState,
  neighbourMatchday,
  type MatchdayState,
  type SeasonMatchday,
  type SeasonSchedule,
} from '@/api/models'
import { Drawer } from '@/components/ui/Drawer'
import { StepButton } from '@/components/ui/StepButton'
import { cn } from '@/lib/cn'
import { dateRange } from '@/lib/format'

const STATE_LABEL: Record<MatchdayState, string> = {
  finished: 'Beendet',
  live: 'Live',
  upcoming: 'Offen',
}

const STATE_CLASS: Record<MatchdayState, string> = {
  finished: 'text-faint',
  live: 'text-accent',
  upcoming: 'text-muted',
}

/**
 * The selected matchday, and three ways to another one.
 *
 * **Shared, not duel-specific** — it lived under `components/duels/` while the
 * [Matchcenter](../../docs/pages/matchcenter.md) page was its only caller, and moved up
 * here when the [Matchday](../../docs/pages/matchday.md) page needed the same
 * control. Both pages keep the selection in `?day=`, so the picker itself holds
 * no state beyond whether its drawer is open.
 *
 * The heading of the page is itself the control: the middle block is a button,
 * so the thing you are looking at is the thing you tap for the full list. The
 * alternative — a separate "Spieltag wählen" button beside a static label —
 * spends a second row of a phone screen saying the same thing twice.
 *
 * **A step either side of it.** Stepping to the neighbouring matchday is what
 * this control is used for nearly every time; making that go through a drawer
 * of 34 rows was three taps for something that should be one. The arrows flank
 * the label rather than sitting under it, so the block stays one row tall, and
 * they disable at the ends of the season instead of vanishing — a control that
 * disappears takes the layout with it.
 *
 * The list still opens in a drawer on the **right**. Left belongs to the app's
 * navigation, and two drawers arriving from the same edge read as the same
 * surface.
 *
 * ## `variant`
 *
 * `card` is the control as it first appeared *inside* a page, under that
 * page's heading — a tile between two tiles. **No page uses it any more**: the
 * manager page was the last, and took the `heading` look on 2026-12-28 so the
 * control reads the same everywhere.
 *
 * `heading` is the control *as* the page heading, which the
 * [Matchday](../../docs/pages/matchday.md) page needed once both of its views
 * were about one selected matchday and nothing else. The title takes the
 * `h1`'s own size and weight, the tiles come off the arrows, and a rule under
 * the row separates it from the content — so the page reads as a heading with
 * a chevron rather than a toolbar bolted above a list. That the paragraph
 * above already claimed the heading *is* the control is what makes this a
 * variant rather than a second design: it is the same idea, finally drawn.
 *
 * **Only one `h1` per page**, so `heading` renders one and `card` does not —
 * and a page with an `h1` of its own asks for `headingLevel={2}`.
 * The two are otherwise the same markup.
 *
 * ## `through`
 *
 * The selection usually means *that matchday*. On
 * [Saison](../../docs/pages/season.md#rangliste) it means *every matchday up
 * to and including that one*, because the list under it is a cumulative total
 * — and a control reading **4. Spieltag** above a table of four matchdays'
 * points would be naming the wrong thing.
 *
 * So `through` prefixes the label with *bis* and widens the date caption to
 * run from the season's first kick-off to the selected matchday's last. One
 * word and one date, and the control says what the page is showing. It is a
 * prop rather than a second component because everything else about the
 * gesture — step, step, or open the list — is identical, and a page should not
 * have to teach the reader a new control to ask the same question.
 */
export function MatchdayPicker({
  schedule,
  selectedDay,
  onSelect,
  variant = 'card',
  headingLevel = 1,
  through = false,
}: {
  schedule: SeasonSchedule
  selectedDay: number
  onSelect: (day: number) => void
  variant?: 'card' | 'heading'
  /**
   * Which heading the `heading` variant renders. `2` on a page that already
   * has its `h1` — the [manager page](../pages/ManagerDetailPage.tsx), whose
   * `h1` is the manager's name.
   */
  headingLevel?: 1 | 2
  /** The selection means *up to and including* this matchday, not *this* one. */
  through?: boolean
}) {
  const [isOpen, setIsOpen] = useState(false)
  const selected = schedule.matchdays.find((entry) => entry.day === selectedDay)
  /*
   * The span a cumulative selection covers: the season's first kick-off to the
   * chosen matchday's last. Taken from the schedule it was handed, which on
   * Saison is already narrowed to the matchdays that have a ranking — so
   * "from" is the first matchday *offered*, which is the first one counted.
   */
  const first = schedule.matchdays[0]

  const previous = neighbourMatchday(schedule, selectedDay, 'previous')
  const next = neighbourMatchday(schedule, selectedDay, 'next')

  const isHeading = variant === 'heading'

  return (
    <>
      <div
        className={cn(
          'flex items-stretch',
          isHeading
            ? // Full-bleed rule: the content well pads by `px-3`, so the row
              // pulls out to the edges and pads itself back in. A separator
              // stopping short of the screen edge reads as a card's top border
              // rather than as the end of the header.
              '-mx-3 gap-1 border-b border-line px-3 pb-3'
            : 'gap-2',
        )}
      >
        <StepButton
          direction="previous"
          label={
            previous === undefined
              ? 'Kein früherer Spieltag'
              : `${String(previous.day)}. Spieltag`
          }
          disabled={previous === undefined}
          variant={isHeading ? 'ghost' : 'card'}
          onClick={() => {
            if (previous !== undefined) onSelect(previous.day)
          }}
        />

        {/* **The heading wraps the button, not the other way round.** A page
            needs its `h1` and this control is it — but a heading is flow
            content and a button may only hold phrasing, so nesting them the
            intuitive way is invalid markup. Wrapping is the accordion pattern
            and costs nothing: one level-1 heading whose text is the button's
            own label, and still one tap target. */}
        <Trigger isHeading={isHeading} level={headingLevel}>
          <button
            type="button"
            onClick={() => {
              setIsOpen(true)
            }}
            aria-haspopup="dialog"
            className={cn(
              'flex min-w-0 items-center text-left transition-colors',
              isHeading
                ? 'w-full gap-2 rounded-xl px-2 hover:bg-surface-2'
                : 'flex-1 gap-3 rounded-card border border-line bg-surface px-4 py-3 hover:border-accent/40 hover:bg-surface-2',
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-1.5">
                <span
                  className={cn(
                    'nums truncate font-bold text-ink',
                    isHeading ? 'text-xl tracking-tight' : 'text-base',
                  )}
                >
                  {through && 'bis '}
                  {selectedDay}. Spieltag
                </span>
                {/* In the heading the chevron rides with the title — that is
                    the word you tap, and parking the glyph at the far right
                    would put it next to the step arrow and read as a third
                    direction. The state moves down to the date line to make
                    room, where the two together read as one caption. */}
                {isHeading ? (
                  <ChevronDown
                    size={18}
                    className="shrink-0 translate-y-0.5 text-faint"
                  />
                ) : (
                  selected !== undefined && <StateChip matchday={selected} />
                )}
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                <span className="truncate">
                  {selected === undefined || first === undefined
                    ? 'Kein Spielplan'
                    : dateRange(
                        through ? first.start : selected.start,
                        selected.end,
                      )}
                </span>
                {isHeading && selected !== undefined && (
                  <>
                    <span aria-hidden="true" className="text-line">
                      ·
                    </span>
                    <StateChip matchday={selected} />
                  </>
                )}
              </span>
            </span>
            {!isHeading && (
              <ChevronDown size={20} className="shrink-0 text-faint" />
            )}
          </button>
        </Trigger>

        <StepButton
          direction="next"
          label={
            next === undefined
              ? 'Kein späterer Spieltag'
              : `${String(next.day)}. Spieltag`
          }
          disabled={next === undefined}
          variant={isHeading ? 'ghost' : 'card'}
          onClick={() => {
            if (next !== undefined) onSelect(next.day)
          }}
        />
      </div>

      <Drawer
        open={isOpen}
        onOpenChange={setIsOpen}
        title={through ? 'Bis zu welchem Spieltag?' : 'Spieltag wählen'}
        side="right"
      >
        <ul className="flex flex-col gap-1">
          {schedule.matchdays.map((matchday) => (
            <li key={matchday.day}>
              <MatchdayRow
                matchday={matchday}
                through={through}
                first={first}
                isSelected={matchday.day === selectedDay}
                isCurrent={matchday.day === schedule.currentDay}
                onSelect={() => {
                  onSelect(matchday.day)
                  setIsOpen(false)
                }}
              />
            </li>
          ))}
        </ul>
      </Drawer>
    </>
  )
}

/**
 * The `h1` around the trigger in the `heading` variant, and nothing at all in
 * `card`.
 *
 * It carries the flex sizing the button would otherwise own, so the row layout
 * is the same either way — the wrapper is a box in the flex line, not a
 * `display: contents` sleight of hand that would leave the button's `flex-1`
 * measuring against the wrong parent.
 */
function Trigger({
  isHeading,
  level,
  children,
}: {
  isHeading: boolean
  level: 1 | 2
  children: ReactNode
}) {
  if (!isHeading) return children
  const Heading = level === 1 ? 'h1' : 'h2'
  return <Heading className="flex min-w-0 flex-1">{children}</Heading>
}

function MatchdayRow({
  matchday,
  through,
  first,
  isSelected,
  isCurrent,
  onSelect,
}: {
  matchday: SeasonMatchday
  through: boolean
  /** The season's first matchday, for the cumulative date span. */
  first: SeasonMatchday | undefined
  isSelected: boolean
  isCurrent: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={isSelected ? 'true' : undefined}
      // The drawer mounts on open, so a ref callback on the selected row is
      // the moment to scroll it into view — 34 matchdays do not fit, and
      // opening the list at matchday 1 in April would be useless.
      ref={
        isSelected
          ? (node) => {
              node?.scrollIntoView({ block: 'center' })
            }
          : undefined
      }
      className={cn(
        'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors',
        isSelected
          ? 'bg-accent/15 text-accent'
          : 'text-muted hover:bg-surface-2 hover:text-ink',
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="nums truncate text-sm font-semibold">
            {through && 'bis '}
            {matchday.day}. Spieltag
          </span>
          {isCurrent && (
            <span className="shrink-0 text-[0.6875rem] text-faint">
              aktuell
            </span>
          )}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs">
          <span className="truncate text-faint">
            {dateRange(
              through && first !== undefined ? first.start : matchday.start,
              matchday.end,
            )}
          </span>
          {/* On a cumulative row the state belongs to the **last** matchday
              counted, which is the only one that can still be running — and
              the only reason the total under it would move. */}
          <StateChip matchday={matchday} />
        </span>
      </span>
      {isSelected && <Check size={16} className="shrink-0" />}
    </button>
  )
}

/** Beendet / Live / Offen, computed against the clock rather than stored. */
function StateChip({ matchday }: { matchday: SeasonMatchday }) {
  const state = matchdayState(matchday)

  return (
    <span
      className={cn(
        'flex shrink-0 items-center gap-1 text-[0.6875rem] font-medium',
        STATE_CLASS[state],
      )}
    >
      {state === 'live' && (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
      )}
      {STATE_LABEL[state]}
    </span>
  )
}
