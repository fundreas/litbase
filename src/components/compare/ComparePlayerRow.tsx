import type { TeamSummary } from '@/api/hooks/useCompetition'
import { POSITION_LABEL, POSITION_NAME } from '@/api/models'
import { PlayerStatusBadge } from '@/components/squad/PlayerStatusBadge'
import { Avatar } from '@/components/ui/Avatar'
import type { CompareOption } from '@/lib/playerCompare/picker'
import { moneyShort, points as formatPoints } from '@/lib/format'

/**
 * **One candidate in the [picker](./PlayerComparePicker.tsx)**: portrait,
 * name, club crest, position, market value and his average.
 *
 * Deliberately the same shape as a row of
 * [Spieler suchen](../../pages/PlayersPage.tsx) — the same portrait size, the
 * same crest-and-position second line, the same money column at the right-hand
 * end — because that is the row this app uses for *a player you do not own
 * yet*, which is what every one of the five sources is offering.
 *
 * It is a `button` rather than a `Link`: picking B is not navigation to this
 * row but a **replacement** of the picker with the comparison, so that going
 * back lands on the player the reader came from rather than on the list they
 * passed through. The page owns that decision — see
 * [`PlayerComparePicker`](./PlayerComparePicker.tsx) — and this row only
 * reports the tap.
 *
 * Every figure is optional because every one of them is genuinely missing from
 * at least one source; a row leaves out what it was not given rather than
 * printing a nought it cannot stand behind.
 */
export function ComparePlayerRow({
  option,
  team,
  onPick,
}: {
  option: CompareOption
  /** The club, resolved against the table's directory where it is known. */
  team: TeamSummary | undefined
  onPick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      title={`${option.name} vergleichen`}
      className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-surface-2/60 focus-visible:ring-2 focus-visible:ring-accent focus-visible:-outline-offset-2 focus-visible:outline-none"
    >
      <Avatar
        src={option.image}
        name={option.name}
        size={36}
        square
        className="shrink-0 bg-surface-2"
      />

      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate text-sm font-medium text-ink">
            {option.name}
          </span>
          {option.status !== undefined && (
            <PlayerStatusBadge status={option.status} size={13} />
          )}
        </span>

        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted">
          {team !== undefined && (
            <Avatar
              src={team.image}
              name={team.name}
              size={14}
              square
              className="bg-transparent"
            />
          )}
          {option.position !== undefined && (
            <span className="shrink-0" title={POSITION_NAME[option.position]}>
              {POSITION_LABEL[option.position]}
            </span>
          )}
          {option.note !== undefined && (
            <span className="min-w-0 truncate text-faint">{option.note}</span>
          )}
        </span>
      </span>

      <span className="w-[5.5rem] shrink-0 text-right">
        {option.marketValue !== undefined && (
          <span className="nums block text-sm font-semibold text-ink">
            {moneyShort(option.marketValue)}
          </span>
        )}
        {option.averagePoints !== undefined && (
          <span
            className="nums block text-[0.6875rem] text-faint"
            title="Punkte pro Einsatz"
          >
            ⌀ {formatPoints(Math.round(option.averagePoints))}
          </span>
        )}
      </span>
    </button>
  )
}
