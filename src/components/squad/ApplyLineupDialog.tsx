import { POSITION_LABEL, type SquadMember } from '@/api/models'
import { Avatar } from '@/components/ui/Avatar'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import type { LineupChange } from '@/lib/lineup'

/**
 * **"Make this my real lineup"** — the question between the
 * [scenario](../../pages/WhatIfPage.tsx)'s eleven and the one Kickbase has.
 *
 * It names everybody who moves, because the scenario only ever shows its own
 * side: who is about to be benched is the half the reader cannot see. Players
 * who are not in the squad yet are named too, since the pitch behind this
 * dialog fields them and the save does not. Nobody is put in their place —
 * who covers until the transfer lands is the manager's to decide.
 *
 * The confirm is a **plain button**, not the [tick](../ui/ConfirmCheckbox.tsx)
 * a sale is armed with: a sale is final, a lineup can be changed back.
 */
export function ApplyLineupDialog({
  change,
  isBusy,
  error,
  onClose,
  onConfirm,
}: {
  change: LineupChange<SquadMember>
  isBusy: boolean
  error: string | null
  onClose: () => void
  onConfirm: () => void
}) {
  const { comesIn, goesOut, leftOut, emptySlots } = change

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        // Not while the save is in flight: closing would hide how it ended.
        if (!open && !isBusy) onClose()
      }}
      title="Aufstellung übernehmen"
      description="Deine echte Aufstellung wird mit der aus dem Szenario überschrieben."
      confirmLabel="Übernehmen"
      onConfirm={onConfirm}
      isBusy={isBusy}
      error={error}
    >
      {/* Capped in height, so that two whole elevens cannot push the actions
          off a phone. */}
      <div className="flex max-h-[50dvh] flex-col gap-3 overflow-y-auto overscroll-contain">
        <PlayerGroup title="Kommt rein" players={comesIn} />
        <PlayerGroup title="Geht raus" players={goesOut} />
        <PlayerGroup
          title="Bleibt weg"
          note="Noch nicht in deinem Kader"
          players={leftOut}
        />
        {emptySlots > 0 && (
          <p className="text-sm font-medium text-warning">
            {emptySlots === 1
              ? '1 Platz bleibt leer.'
              : `${String(emptySlots)} Plätze bleiben leer.`}
          </p>
        )}
      </div>
    </ConfirmDialog>
  )
}

/** One side of the change, by name. Nothing at all when nobody is on it. */
function PlayerGroup({
  title,
  note,
  players,
}: {
  title: string
  /** Why they are on this side, where the title does not say. */
  note?: string
  players: SquadMember[]
}) {
  if (players.length === 0) return null

  return (
    <section>
      <h3 className="mb-1 text-xs font-semibold text-muted">
        {title}
        {note !== undefined && (
          <span className="font-normal text-faint"> · {note}</span>
        )}
      </h3>
      <ul className="flex flex-col gap-1">
        {players.map((player) => (
          <li
            key={player.id}
            className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/60 px-2 py-1.5"
          >
            <Avatar
              src={player.image}
              name={player.lastName}
              size={26}
              className="shrink-0"
            />
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
              {player.lastName}
            </span>
            <span className="shrink-0 text-[0.625rem] font-semibold text-faint uppercase">
              {POSITION_LABEL[player.position]}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
