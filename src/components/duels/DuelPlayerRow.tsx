import type { ReactNode } from 'react'

import { isBeforeKickoff, playerFigure, type DuelPlayer } from '@/api/models'
import { hasKickedOff } from '@/components/duels/duelExpectedPoints'
import { BenchMark } from '@/components/player/BenchMark'
import { MatchEventBadge } from '@/components/player/MatchEventBadge'
import { MatchStateBadge } from '@/components/player/MatchStateBadge'
import {
  figureDescription,
  figureLabel,
  isScore,
} from '@/components/player/playerFigure'
import { TeamSheetMark } from '@/components/player/TeamSheetMark'
import {
  ExpectedAsideFigure,
  ExpectedPointsBadge,
} from '@/components/squad/ExpectedPointsBadge'
import {
  expectedAgainstScored,
  expectedTextClass,
} from '@/components/squad/expectedPointsLabels'
import { FixtureBadge } from '@/components/squad/FixtureBadge'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import type { ExpectedPointsView } from '@/lib/expectedPoints'

/**
 * One player in a duel: who they are, what their match is doing, what they
 * scored.
 *
 * The row is drawn to sit **flush in a divided card** — no padding on its left,
 * because what is there is either the portrait bleeding to the edge or, in a
 * ranked list, the placement column in front of it.
 *
 * The second line **used to read `MF @ ELF`** — a position abbreviation, a
 * `vs`/`@` and the opponent's three-letter symbol, plus a status word. It now
 * carries the opponent's **crest** with a house or aeroplane beside it
 * ([`FixtureBadge`](../squad/FixtureBadge.tsx)) and the match's own
 * **scoreline** ([`MatchStateBadge`](../player/MatchStateBadge.tsx)), which
 * shows the result once there is one and pulses while the match is on. Three
 * pieces of text became two marks and a number, and the row gained the thing
 * it never had: how that match is actually going.
 *
 * The position went with them. It is the least useful thing about a player in
 * a list ranked by points, and it is one tap away on his own page.
 *
 * A third mark joins them for the last hour before a kick-off: the
 * [team sheet](../player/TeamSheetMark.tsx), once the club has named one. A
 * scoreline of `–:–` says the match has not started; it cannot say that the
 * striker you fielded is not in the eighteen.
 *
 * The figure on the right is never `0` for a player who has not scored: it is
 * the points when they exist, the **kick-off time** while the match is still
 * to come, the [bench mark](../player/BenchMark.tsx) for someone who did not
 * play, and `–` only when there is nothing to say. That is [`playerFigure()`](../../api/models.ts), shared with
 * both pitches. Printing `0` would claim a player featured and failed to
 * score, which is why `points` is optional in the first place.
 *
 * **A match still to come gets a second figure**: the
 * [expected points](../squad/ExpectedPointsBadge.tsx) chip, in front of the
 * kick-off time rather than instead of it — a row is wide enough for both,
 * unlike the pitch plate, and *when* and *what for* are both worth knowing
 * while there is still time to change the lineup. Accent green when the reader
 * entered the figure himself, orange when it is the model's, exactly as on his
 * Kader. It is gone the moment real points exist.
 *
 * **In the ranking it comes back after kick-off** (`expectedAfterKickoff`),
 * smaller and plainer, as the yardstick beside the real figure — see
 * [`ExpectedAsideFigure`](../squad/ExpectedPointsBadge.tsx). The live view of
 * one's own squad leaves it off: that screen is about what is happening, and
 * already marks the model at the whistle on its pitch.
 */
export function DuelPlayerRow({
  player,
  showStatus = true,
  trailing,
  expected,
  expectedAfterKickoff = false,
}: {
  player: DuelPlayer
  /** Off in the ranking tab, where the "Bank" tag carries the same load. */
  showStatus?: boolean
  /** Extra content on the right, e.g. the owning manager's avatar. */
  trailing?: ReactNode
  /** This matchday's expected points, for the matches still to come. */
  expected?: ExpectedPointsView
  /** Keep the expectation beside the real figure once his match has begun. */
  expectedAfterKickoff?: boolean
}) {
  const figure = playerFigure(player)
  const entry =
    expected === undefined || !isBeforeKickoff(player)
      ? undefined
      : expected.entry(player.id)
  const asideEntry =
    expected === undefined || !expectedAfterKickoff || !hasKickedOff(player)
      ? undefined
      : expected.entry(player.id)
  /*
   * Only the **bench** still has a mark on the second line. The other four
   * states are what the scoreline beside it now says — and better, since
   * "Läuft" cannot tell you it is 2:1.
   *
   * It is dropped when the figure column already carries the armchair, which
   * `playerFigure` resolves to for a benched player with no points: two
   * armchairs across one row is just noise. One who *did* score keeps both,
   * because there the figure is a number and the mark is what says it did not
   * count.
   */
  const showStatusWord = showStatus && figure.kind !== 'bench'

  return (
    /* `items-stretch` and **no padding at this level**: the portrait is a
       column of the row rather than an item inside it, so it fills the row's
       whole height. The vertical padding belongs to the text beside it — here
       it would inset the picture top and bottom, which was the one thing
       setting this row apart from every other list in the app. */
    <div className="flex min-w-0 flex-1 items-stretch">
      {/* **Flush portrait**, the one the [market](../market/MarketRow.tsx), the
          [Kader](../squad/PlayerListTab.tsx), the
          [match ranking](../matchday/MatchRankingTab.tsx) and a club's roster
          draw: full-bleed against the row's edge, a wash under it because the
          Kickbase cutouts are transparent PNGs, and the inner edge masked so
          the figure dissolves into the row rather than ending on a line.

          It replaces a 34px circle with padding around it. The sources are
          1100×800 landscape and this box cover-crops them, so every pixel of
          both dimensions is a pixel of face — which is what a ranked list of
          twenty-six players is read for: recognising them. */}
      <span className="flex w-14 shrink-0 self-stretch">
        <Avatar
          src={player.image}
          name={player.name}
          fill
          className={cn(
            'w-full self-stretch bg-transparent',
            'bg-linear-to-t from-surface-2/60 to-transparent to-70%',
            '[mask-image:linear-gradient(to_right,#000_65%,transparent)]',
          )}
        />
      </span>

      {/* Everything else, carrying the padding the row used to. `pl-1.5`
          rather than the old `gap-2.5`, the match ranking's own measure: the
          portrait's inner edge is already fading out, so a full gap on top of
          it reads as a hole. */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pr-3 pl-1.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{player.name}</p>
          {/* The fixture as **pictures and a scoreline**, not "MF @ ELF".
              `FixtureBadge` is the app's wordless fixture — the opponent's
              crest, recognised faster than a three-letter symbol, wearing a
              house or an aeroplane in its corner — and `MatchStateBadge` says where that
              match stands: a faint `–:–` before kick-off, a pulsing dot and the
              running score while it is on, the final score once it is over.
              Between them they answer "who against, home or away, and how is it
              going" in the width the position abbreviation used to take. */}
          <span className="mt-0.5 flex items-center gap-2">
            <FixtureBadge fixture={player.fixture} size="sm" />
            <MatchStateBadge
              fixture={player.fixture}
              live={player.live}
              teamId={player.teamId}
            />
            {/* What his **club** named him as, in the hour between the sheet
                being published and kick-off — the one thing a `–:–` scoreline
                cannot tell you, and the one that is still worth knowing while
                the match is open. It sits beside the scoreline because both
                speak for the match rather than for the manager. */}
            {player.sheet !== undefined && (
              <TeamSheetMark role={player.sheet} />
            )}
            {/* What he actually did, from the match's own event feed — the same
                glyphs the player page draws, since the codes turned out to be
                the same scale. Goals and cards are the reason a score moved,
                and they belong on the row that shows the score. */}
            {player.events?.map((event) => (
              <MatchEventBadge key={event.kind} event={event} />
            ))}
            {showStatusWord && player.status === 'bench' && (
              <BenchMark size={12} className="text-faint" />
            )}
          </span>
        </div>

        {trailing}

        {/* In front of the figure column, so the column itself stays a column:
            the kick-off times and points still line up down the right edge
            however many rows carry a chip. */}
        {entry !== undefined && (
          <ExpectedPointsBadge value={entry.value} isForecast={!entry.isOwn} />
        )}
        {asideEntry !== undefined && (
          <ExpectedAsideFigure
            value={asideEntry.value}
            colorClass={expectedTextClass(asideEntry)}
            label={expectedAgainstScored(asideEntry, player.points)}
          />
        )}

        {/* The armchair takes the place of the number for a benched player who
            has no score — a mark where a figure would be, which reads as "there
            is nothing here that counts". */}
        {figure.kind === 'bench' ? (
          <BenchMark size={15} className="text-faint" />
        ) : (
          <span
            aria-label={figureDescription(figure)}
            className={cn(
              'nums shrink-0 text-sm font-semibold',
              isScore(figure) ? 'text-ink' : 'text-faint',
            )}
          >
            {figureLabel(figure)}
          </span>
        )}
      </div>
    </div>
  )
}
