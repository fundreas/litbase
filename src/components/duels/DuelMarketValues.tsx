import type { RosterMarketValue } from '@/api/hooks/useRosterMarketValue'
import { cn } from '@/lib/cn'
import { money, weekdayDate } from '@/lib/format'

/**
 * **What the two squads were worth when the matchday kicked off**, as a
 * three-column strip: one manager's figures on the left, the other's on the
 * right, and the word that names the row down the middle.
 *
 * The arrangement is the header scoreline's, one row lower — the page has
 * already established that the first manager is on the left, and a table that
 * broke that would have to be read twice. What it adds is the comparison
 * itself: *Elf* against *Elf* and *Kader* against *Kader*, on one line each, is
 * the whole question "did he out-spend me, or just out-field me".
 *
 * **Both rows, because they answer different things.** The squad is what a
 * manager has built; the eleven is what he put on the grass out of it. A bench
 * worth forty million shows up in the first and nowhere in the second, which is
 * exactly the gap that explains a lost duel.
 *
 * The caption names the **valuation day**, not the matchday: values move at
 * 22:00 German time, so a Friday-evening kick-off is played on Thursday
 * night's figures. It is the date on the number, so it is the date printed —
 * see [`useRosterMarketValue`](../../api/hooks/useRosterMarketValue.ts).
 */
export function DuelMarketValues({
  values,
}: {
  values: [RosterMarketValue, RosterMarketValue]
}) {
  const [left, right] = values
  const day = left.day ?? right.day
  const isPending = left.isPending || right.isPending

  /* No kick-off, no date to value against — and four zeroes would be a claim
     rather than a gap. The page reaches this only if the schedule has no entry
     for the matchday it is showing, which it should not. */
  if (day === undefined) return null

  return (
    <section
      aria-label="Marktwerte zum Anstoß"
      className="rounded-card border border-line bg-surface px-2 py-1.5"
    >
      {/* The caption, above both rows rather than beside either: the date
          belongs to all four figures, and repeating it per side would spend a
          line each to say the same thing twice. */}
      <p className="truncate text-center text-[0.5625rem] tracking-wider text-faint uppercase">
        Marktwert zum Anstoß · {weekdayDate(day)}
      </p>

      <Row
        label="Elf"
        left={left.lineup}
        right={right.lineup}
        leftMissing={left.missing}
        rightMissing={right.missing}
        isPending={isPending}
        isEmphasised
      />
      <Row
        label="Kader"
        left={left.squad}
        right={right.squad}
        leftMissing={left.missing}
        rightMissing={right.missing}
        isPending={isPending}
      />
    </section>
  )
}

/**
 * One comparison: the same figure for both managers, with its name between
 * them.
 *
 * The heavier side is drawn in `text-ink` and the lighter one in `text-muted`,
 * the same device the scoreline above uses for who is leading — on a row of
 * two numbers in one unit, weight says which is larger faster than the digits
 * do. Equal figures get no winner.
 *
 * A figure the hook could not complete is marked `≈` rather than hidden: the
 * sum is still the best answer available, and a player or two outside the
 * year of history the API serves should not blank the row.
 */
function Row({
  label,
  left,
  right,
  leftMissing,
  rightMissing,
  isPending,
  isEmphasised = false,
}: {
  label: string
  left: number
  right: number
  leftMissing: number
  rightMissing: number
  isPending: boolean
  /** The eleven, which is the row this strip is really read for. */
  isEmphasised?: boolean
}) {
  const figure = (value: number, missing: number, isLeading: boolean) =>
    isPending ? (
      <span className="text-muted">…</span>
    ) : (
      <span
        className={cn(
          'nums',
          isEmphasised && 'font-semibold',
          isLeading ? 'text-ink' : 'text-muted',
        )}
        title={
          missing > 0
            ? `Für ${String(missing)} Spieler liegt für diesen Tag kein Marktwert vor — die Summe ist entsprechend niedriger.`
            : undefined
        }
      >
        {missing > 0 && '≈ '}
        {money(value)}
      </span>
    )

  return (
    <div className="flex items-baseline gap-2 text-[0.6875rem]">
      <span className="min-w-0 flex-1 truncate">
        {figure(left, leftMissing, left > right)}
      </span>
      <span className="shrink-0 text-[0.625rem] text-faint">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right">
        {figure(right, rightMissing, right > left)}
      </span>
    </div>
  )
}
