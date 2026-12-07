import { useClearScoutList } from '@/api/hooks/useScoutedPlayers'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { HoldButton } from '@/components/ui/HoldButton'

/**
 * **Take everybody off the scout list**, behind a two-second hold.
 *
 * ## Why a hold and not a tap
 *
 * It is the second thing in the app that cannot be taken back, and the first
 * was selling a player — so it gets the same control, for the same reason. A
 * confirmation dialog asks *are you sure* and is answered by the reflex that
 * got you there: two taps in the same place, half a second apart. Two seconds
 * of deliberate contact cannot be given by accident, can be withdrawn until
 * the last moment, and the fill says how long there is to withdraw it. See
 * [`HoldButton`](../ui/HoldButton.tsx).
 *
 * ## Why there is no undo here when a single removal has one
 *
 * One player is put back with one `POST`, and the row to put back is in hand —
 * the list [offers that](./ScoutedListTab.tsx). Twenty would be twenty
 * requests against a list the app no longer holds a copy of, and a half-failed
 * restore is worse than none. The hold is the safeguard instead, and the
 * dialog says so in as many words rather than leaving it to be discovered.
 *
 * ## It names the number
 *
 * *Alle 14 Spieler entfernen* rather than *Liste leeren*: the count is the
 * whole of what is at stake, a reader who thinks there are three on the list
 * and reads fourteen has learned something, and it is the one figure the
 * dialog can be certain of.
 */
export function ClearScoutListDialog({
  open,
  onOpenChange,
  leagueId,
  count,
  onCleared,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  leagueId: string
  /** How many are on the list — the dialog's whole subject. */
  count: number
  onCleared: () => void
}) {
  const clear = useClearScoutList(leagueId)

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        count === 1
          ? 'Spieler von der Scoutliste entfernen'
          : `Alle ${String(count)} Spieler entfernen`
      }
      description="Deine Scoutliste wird komplett geleert. Das lässt sich nicht rückgängig machen — jeden Spieler müsstest du einzeln wieder scouten."
      confirmLabel="Leeren"
      onConfirm={() => {
        onOpenChange(false)
      }}
      error={clear.error?.message ?? null}
      confirmSlot={
        clear.isPending ? (
          <Button fullWidth isLoading>
            Leeren
          </Button>
        ) : (
          <HoldButton
            label="Halten zum Leeren"
            onComplete={() => {
              clear.mutate(undefined, { onSuccess: onCleared })
            }}
          />
        )
      }
    />
  )
}
