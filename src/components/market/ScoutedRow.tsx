import { StickyNote, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { Link } from 'react-router'

import type { TeamSummary } from '@/api/hooks/useCompetition'
import { POSITION_LABEL, type RankedManager } from '@/api/models'
import { ClubWatermark } from '@/components/player/ClubWatermark'
import { PlayerStatusBadge } from '@/components/squad/PlayerStatusBadge'
import { Avatar } from '@/components/ui/Avatar'
import { KickbaseMark } from '@/components/ui/KickbaseMark'
import { SwipeToRemove } from '@/components/ui/SwipeToRemove'
import { cn } from '@/lib/cn'
import { duration, money, time } from '@/lib/format'

import { ownerLine, rowLabel, type ScoutedRowModel } from './scoutedList'

/** The last column, so the figures beside it stop in the same place. */
const PANEL =
  'flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 self-stretch border-l border-line bg-canvas/40 px-1 text-center'

/**
 * One player on the scout list.
 *
 * ## The row answers "and now what?"
 *
 * The market's own row is built for a decision you can make this second, so
 * everything on it bends towards the bid. A scouted player usually cannot be
 * bought at all — he belongs to somebody — so this row answers the question
 * that comes before that one: **where is he, and can I get at him?** Hence the
 * owner on his own line, and a panel that counts down only when there is
 * something to count down to.
 *
 * ```
 * ┌──────┬─────────────────────────┬───────┬───┐
 * │      │ Füllkrug      🔭        │ 3 Std.│ 📝│
 * │  👤  │ ANG        26,78 M €    │ 22:48 │ 🗑│
 * │      │ Von Kickbase angeboten  │       │   │
 * └──────┴─────────────────────────┴───────┴───┘
 *   who       him / what he costs     when   yours
 * ```
 *
 * ## Two targets and two controls
 *
 * **The whole row opens his page** — portrait, name and panel alike. There is
 * no second destination worth splitting it for: a scout list is read to decide
 * *about* a player, and his page is where the history that decides it is.
 * Bidding stays on the market views, which is where a bid is a thing you can
 * actually make.
 *
 * The two controls sit in a column of their own outside that link, because a
 * button inside a link is neither: the **note** and the **remove**. On a phone
 * the remove is also the [swipe](../ui/SwipeToRemove.tsx) — the button is what
 * makes it reachable with a mouse, a keyboard or a screen reader.
 *
 * ## The note is this browser's
 *
 * Kickbase has nowhere to put one — see
 * [`useScoutNotes`](./useScoutNotes.ts) — so the editor says so rather than
 * letting a reader believe their note travels with the list.
 */
export function ScoutedRow({
  row,
  leagueId,
  team,
  owner,
  isNew,
  note,
  onNote,
  onRemove,
  now,
}: {
  row: ScoutedRowModel
  leagueId: string
  /** His club, for the crest behind the name. */
  team: TeamSummary | undefined
  /**
   * The manager who owns him, matched out of the standings by name — the scout
   * payload carries no owner id. `undefined` when nobody owns him, and also
   * when the standings have not landed, in which case the panel falls back to
   * initials the way the [feed](../events/ActivityFeed.tsx) does.
   */
  owner: RankedManager | undefined
  /** He has turned up on the market since the list was last opened. */
  isNew: boolean
  /** His note, or `''`. */
  note: string
  onNote: (note: string) => void
  onRemove: () => void
  /** The page's clock, for the countdown. */
  now: number
}) {
  const [isEditing, setIsEditing] = useState(false)
  const noteId = useId()
  const { player, listing } = row

  const label = rowLabel(row)

  return (
    <li className="bg-surface">
      <SwipeToRemove
        label={`${player.lastName} von der Scoutliste entfernen`}
        onRemove={onRemove}
      >
        <div
          className={cn(
            // The same 76px floor the market rows have, so the two lists read
            // as one app at a glance.
            'flex min-h-19 items-stretch',
            // **Gold is the scout list's own colour** everywhere else in the
            // app, and here every row would wear it — a mark that marks
            // everything marks nothing. So the edge is spent on the one thing
            // that *is* news: he has appeared on the market since you last
            // looked. See [`newlyOnMarket`](./scoutedList.ts).
            'border-l-2',
            isNew ? 'border-l-gold bg-gold/10' : 'border-l-transparent',
          )}
        >
          <Link
            to={`/leagues/${leagueId}/players/${player.id}`}
            aria-label={label}
            className="flex min-w-0 flex-1 items-stretch transition-opacity hover:opacity-90"
          >
            {/* Flush portrait, matching the market and squad rows: the
                Kickbase cutouts are transparent PNGs, so a wash grounds the
                figure and the inner edge dissolves into the row. */}
            <Avatar
              src={player.image}
              name={player.lastName}
              fill
              className={cn(
                'w-18 shrink-0 self-stretch bg-transparent',
                'bg-linear-to-t from-surface-2/60 to-transparent to-70%',
                '[mask-image:linear-gradient(to_right,#000_65%,transparent)]',
              )}
            />

            <span
              title={team?.name}
              className="relative isolate flex min-w-0 flex-1 flex-col justify-center gap-0.5 overflow-hidden px-2.5 py-2"
            >
              <ClubWatermark team={team} />

              <span className="flex items-center gap-1.5">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                  {player.lastName}
                </span>
                <PlayerStatusBadge status={player.status} size={13} />
                {isNew && (
                  <span className="shrink-0 rounded-full bg-gold/20 px-1.5 py-0.5 text-[0.625rem] leading-none font-semibold text-gold ring-1 ring-gold/40 ring-inset">
                    neu am Markt
                  </span>
                )}
              </span>

              <span className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-xs tracking-wide text-muted uppercase">
                  {POSITION_LABEL[player.position]}
                </span>
                {/* **The market value, always** — not the asking price, which
                    goes on the line below beside the owner who is asking it.
                    This is the list's own figure: it is what the *Marktwert*
                    sort orders by, and it is the one number that means the
                    same thing on every row, listed or not. */}
                <span className="nums shrink-0 text-sm leading-tight font-semibold text-ink">
                  {money(player.marketValue)}
                </span>
              </span>

              <span className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-[0.6875rem] leading-tight text-muted">
                  {ownerLine(player)}
                </span>
                {/* **What he is actually going for**, when he is going at all
                    — joined from the market response rather than fetched, and
                    in the accent, because unlike everything else on the row it
                    is a number you can act on today. A listed player the
                    market payload has not caught up with gets no figure rather
                    than a guessed one. */}
                {listing !== undefined && (
                  <span className="nums shrink-0 text-[0.6875rem] leading-tight font-semibold text-accent">
                    {money(listing.price)}
                  </span>
                )}
              </span>
            </span>

            {/* The panel answers *when*, when there is a when: a Kickbase
                listing settles at a fixed instant. A manager's never does — he
                decides — so it shows whose he is, which is the other half of
                "can I get at him". A player nobody owns and nobody has listed
                has neither, and says so. */}
            {listing?.expiresAt !== undefined ? (
              <Countdown expiresAt={listing.expiresAt} now={now} />
            ) : player.ownerName !== undefined ? (
              <span className={PANEL} title={`Gehört ${player.ownerName}`}>
                <Avatar src={owner?.image} name={player.ownerName} size={32} />
              </span>
            ) : (
              <span className={PANEL} title="Gehört niemandem">
                <KickbaseMark size={28} />
                <span className="text-[0.625rem] leading-tight text-faint">
                  frei
                </span>
              </span>
            )}
          </Link>

          {/* Outside the link, because a button inside one is neither. A
              column rather than a row: 36px of width against the 76 the row is
              tall, which is two comfortable targets stacked and no third lane
              of text squeezed out of the name. */}
          <span className="flex w-9 shrink-0 flex-col self-stretch border-l border-line">
            <button
              type="button"
              onClick={() => {
                setIsEditing((open) => !open)
              }}
              aria-expanded={isEditing}
              aria-controls={noteId}
              aria-label={
                note === ''
                  ? `Notiz zu ${player.lastName} schreiben`
                  : `Notiz zu ${player.lastName} bearbeiten`
              }
              title={note === '' ? 'Notiz schreiben' : note}
              className={cn(
                'flex flex-1 items-center justify-center transition-colors',
                'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
                note === ''
                  ? 'text-faint hover:text-ink'
                  : 'text-accent hover:text-accent/80',
              )}
            >
              <StickyNote
                size={15}
                className={note === '' ? undefined : 'fill-accent/20'}
              />
            </button>
            <button
              type="button"
              onClick={onRemove}
              aria-label={`${player.lastName} von der Scoutliste entfernen`}
              title="Von der Scoutliste entfernen"
              className={cn(
                'flex flex-1 items-center justify-center border-t border-line',
                'text-faint transition-colors hover:text-negative',
                'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
              )}
            >
              <Trash2 size={15} />
            </button>
          </span>
        </div>
      </SwipeToRemove>

      {/* Under the row rather than in it, and only when it is being written:
          a note is a paragraph and the row is three lines of figures. It is
          outside the swipe wrapper on purpose — a textarea that slid sideways
          under the thumb editing it would be unusable. */}
      {isEditing && (
        <div className="border-t border-line bg-canvas/40 px-3 py-2">
          <textarea
            id={noteId}
            autoFocus
            rows={2}
            value={note}
            onChange={(event) => {
              onNote(event.target.value)
            }}
            placeholder={`Notiz zu ${player.lastName} …`}
            className={cn(
              'w-full resize-y rounded-lg border border-line bg-surface px-2.5 py-1.5',
              'text-sm text-ink placeholder:text-faint',
              'focus:border-accent focus:outline-none',
            )}
          />
          <p className="mt-1 text-[0.625rem] text-faint">
            Nur auf diesem Gerät gespeichert — Kickbase kennt keine Notizen.
          </p>
        </div>
      )}

      {/* A note that is written but not open still has to be readable, or the
          glyph is the only trace of it and the list is a set of locked
          drawers. One line, clamped, under the row it belongs to. */}
      {!isEditing && note !== '' && (
        <p className="truncate border-t border-line bg-canvas/40 px-3 py-1.5 text-xs text-muted">
          {note}
        </p>
      )}
    </li>
  )
}

/**
 * How long the listing has left, and when that is — the market row's panel,
 * for the same reason it has one: "3 Std." is what you plan around, "22:48" is
 * what you set an alarm for.
 */
function Countdown({ expiresAt, now }: { expiresAt: number; now: number }) {
  const secondsLeft = Math.round((expiresAt - now) / 1000)
  // Under an hour he is about to be gone one way or the other, which is the
  // one moment a scout list is worth looking at twice.
  const isUrgent = secondsLeft > 0 && secondsLeft < 3600

  return (
    <span className={PANEL}>
      <span
        className={cn(
          'nums w-full truncate text-[0.6875rem] leading-tight font-semibold',
          isUrgent ? 'text-accent' : 'text-ink',
        )}
      >
        {duration(secondsLeft)}
      </span>
      <span className="nums text-[0.625rem] leading-tight text-faint">
        {time(new Date(expiresAt).toISOString())}
      </span>
    </span>
  )
}
