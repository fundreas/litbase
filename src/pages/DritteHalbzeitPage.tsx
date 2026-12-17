import { Beer, Flame, Lock, Play, Trophy } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { useDritteHalbzeitData } from '@/api/hooks/useDritteHalbzeit'
import { useSeasonSchedule } from '@/api/hooks/useMatchday'
import { useSeasonWrappedData } from '@/api/hooks/useSeasonWrapped'
import {
  matchdayState,
  neighbourMatchday,
  type SeasonMatchday,
} from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import { StoryPlayer } from '@/components/dritte/StoryPlayer'
import { MatchdayPicker } from '@/components/MatchdayPicker'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/States'
import { SwipePager, type SwipePagerHandle } from '@/components/ui/SwipePager'
import { useActiveLeague } from '@/league/useActiveLeague'
import { buildReport } from '@/lib/dritteHalbzeit/report'
import { weekdayDate } from '@/lib/format'
import { SAISON_WRAPPED, VORGLUEHEN } from '@/lib/story/identity'
import {
  START_ON_ARRIVAL,
  useStartOnArrival,
} from '@/lib/story/useStartOnArrival'
import { useTick } from '@/lib/useTick'
import { wrappedCutoff } from '@/lib/wrapped/cutoff'
import { isWrappedReleased } from '@/lib/wrapped/release'
import { buildWrapped } from '@/lib/wrapped/wrapped'

/**
 * **Dritte Halbzeit** — one closed matchday of the league, retold as a story.
 *
 *     /leagues/:leagueId/dritte-halbzeit?day=N
 *
 * The page itself is almost nothing: the
 * [matchday picker](../components/MatchdayPicker.tsx) as its heading, a line
 * saying what the report is, and a button. Everything else — two hundred
 * requests, thirty builders, ten pages — happens behind that button and then
 * takes over the screen.
 *
 * ## Why the button
 *
 * The report costs more requests than the rest of the app put together, and
 * most of them cannot be shared with anything else. Fetching on arrival would
 * mean a reader who opened the page by mistake paid for all of it; so nothing
 * is fetched until the tap, and the picker above can be stepped through a
 * season for free. See
 * [`useDritteHalbzeitData`](../api/hooks/useDritteHalbzeit.ts).
 *
 * ## Only closed matchdays
 *
 * A report about a matchday still being played would be a report that changes
 * while it is read, and half its pages — the bench, the perfect eleven, the
 * market values at kick-off — have no meaning until the last whistle. So the
 * button is disabled for a live or upcoming matchday and says when it opens.
 *
 * ## …and for the other two, the Vorglühen
 *
 * A live or an upcoming matchday has no report and never will have one yet, so
 * the card that used to sit there disabled is replaced by the
 * [Vorglühen](../../docs/pages/vorgluehen.md)'s — the same weekend from the
 * other side. The report's own line stays underneath, saying when it opens, so
 * the reader is told what is coming rather than losing the card that said so.
 *
 * This page defaults to the competition's **current** matchday, which is the
 * upcoming one once the previous has been played — so between a final whistle
 * and the next kick-off the Vorglühen card *is* the landing state, and nobody
 * has to turn the picker to find it.
 *
 * **Closed means every fixture is finished** (`matchdayState(...) ===
 * 'finished'`), not Kickbase's Monday scoring run: the scores freeze at the
 * whistle and `?dayNumber=N` serves the settled figures from that moment. The
 * alternative — waiting for the *Spieltag N ist beendet* entry in the feed —
 * would hold the report back by a day and a half for nothing. It is the one
 * decision on this page still worth a second opinion; see the open question
 * in [the docs](../../docs/pages/dritte-halbzeit.md#offen).
 *
 * ## Running is not in the URL
 *
 * Whether the report is running is component state, so a refresh always lands
 * back on the picker with nothing fetched, and the reader has to press the
 * button again — the report costs two hundred requests, and a reload is not a
 * request for them. The
 * [companion row in the activity feed](../components/events/ActivityFeed.tsx)
 * still opens it at once, because tapping *Der Report zu Spieltag 11* already
 * is the button: it passes a one-shot navigation state, see
 * [`useStartOnArrival`](../lib/story/useStartOnArrival.ts).
 *
 * ## The second card: the season
 *
 * Under the first card sits the
 * [Saison-Wrapped](../../docs/pages/saison-wrapped.md) — every matchday up to
 * this one, or up to the last closed one before it. Its running state is
 * component state too, so a refresh never refetches a season; see `wrapped`
 * below.
 *
 * ## Swiping
 *
 * The cards turn with a swipe to the neighbouring matchday, through the same
 * [`SwipePager`](../components/ui/SwipePager.tsx) as Spieltag. A swipe only
 * ever selects the matchday; it never starts a story.
 */
export function DritteHalbzeitPage() {
  const { league, leagueId, competitionId } = useActiveLeague()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  /* The picker heads the page outside the pager, so its arrows and its list
     reach the slide through this rather than by being dragged. */
  const pager = useRef<SwipePagerHandle>(null)

  const schedule = useSeasonSchedule(competitionId)

  const requestedDay = Number(searchParams.get('day'))
  const selectedDay =
    schedule.data === undefined
      ? undefined
      : schedule.data.matchdays.some((entry) => entry.day === requestedDay)
        ? requestedDay
        : schedule.data.currentDay

  const matchday = schedule.data?.matchdays.find(
    (entry) => entry.day === selectedDay,
  )
  const state = matchday === undefined ? undefined : matchdayState(matchday)
  const isClosed = state === 'finished'

  /**
   * **Which matchday's report is running — component state, never the URL.**
   *
   * A refresh lands on the picker with nothing fetched, and the reader taps
   * the button again; see the page's own comment. Kept beside the matchday it
   * was started on, like the wrapped below, so a `?day=` changed by any route
   * stops it rather than leaving it under a heading it is not about. Arriving
   * from the feed's companion row starts it, once.
   */
  const startOnArrival = useStartOnArrival()
  const [playingDay, setPlayingDay] = useState<number | undefined>(() =>
    startOnArrival && requestedDay > 0 ? requestedDay : undefined,
  )
  const isPlaying = playingDay === selectedDay && isClosed
  const startedDay = isPlaying ? selectedDay : undefined

  /** The matchday goes in the URL with `replace`, so back leaves the page. */
  const setDay = (day: number) => {
    setSearchParams({ day: String(day) }, { replace: true })
  }

  /**
   * **The wrapped's running state is component state, not the URL** — the
   * opposite of the report's, on purpose. Nothing links into it from
   * elsewhere, and it is the most expensive thing in the app: a refresh
   * that replayed it would refetch a season. So a refresh lands back on the
   * cards with nothing fetched, and the matchday it was started on is kept
   * beside it, so that a `?day=` that changed by any route — the picker, a
   * swipe, the back button — stops it rather than leaving it running under a
   * heading it is not about.
   */
  const [wrapped, setWrapped] = useState<{ day: number; upTo: number }>()

  /**
   * **The wrapped has a release date**, and until then its card is not drawn
   * — see [`release.ts`](../lib/wrapped/release.ts). The tick is what opens
   * it for a reader who has the page up when the moment comes, and it stops
   * once it has.
   */
  const isWrappedOpen = isWrappedReleased(
    useTick(isWrappedReleased() ? null : 30_000),
  )
  const wrappedUpTo =
    wrapped !== undefined && wrapped.day === selectedDay
      ? wrapped.upTo
      : undefined

  const data = useDritteHalbzeitData({
    leagueId,
    competitionId,
    day: startedDay,
    viewerId: user?.id,
    schedule: schedule.data,
    enabled: startedDay !== undefined,
  })

  const report = useMemo(
    () => (data.input === undefined ? undefined : buildReport(data.input)),
    [data.input],
  )

  const season = useSeasonWrappedData({
    leagueId,
    competitionId,
    upToDay: wrappedUpTo,
    viewerId: user?.id,
    schedule: schedule.data,
    enabled: wrappedUpTo !== undefined,
  })

  const seasonStory = useMemo(
    () => (season.input === undefined ? undefined : buildWrapped(season.input)),
    [season.input],
  )

  // A different matchday is a different report, so stepping the picker stops
  // the running one: the picker now names a weekend the old pages are not
  // about, and a story that kept running under a changed heading would be
  // lying about which one it was. The wrapped stops for the same reason.
  const selectDay = (day: number) => {
    setWrapped(undefined)
    setPlayingDay(undefined)
    setDay(day)
  }

  /**
   * **Go to a matchday the way a finished swipe does** — the picker's arrows
   * and every row of its list, through the pager, so a tap and a swipe
   * animate the same way. The same arrangement as
   * [Spieltag](./MatchdayPage.tsx) and [Duelle](./DuelsPage.tsx).
   */
  const goToDay = (day: number) => {
    if (
      pager.current === null ||
      selectedDay === undefined ||
      day === selectedDay
    ) {
      selectDay(day)
      return
    }
    pager.current.turn(day > selectedDay ? 'next' : 'previous', () => {
      selectDay(day)
    })
  }

  if (schedule.isError) {
    return (
      <ErrorState
        error={schedule.error}
        onRetry={() => {
          void schedule.refetch()
        }}
      />
    )
  }

  const step = (direction: 'previous' | 'next') =>
    schedule.data === undefined || selectedDay === undefined
      ? undefined
      : neighbourMatchday(schedule.data, selectedDay, direction)
  const previousDay = step('previous')
  const nextDay = step('next')

  /**
   * One matchday's cards. The peek — the neighbour coming in under a drag —
   * is the same two cards with nothing running and nothing to tap: it never
   * fetches, and a swipe only ever selects the matchday, it never starts a
   * story.
   */
  const pane = (day: number, isPeek: boolean) => {
    const own = schedule.data?.matchdays.find((entry) => entry.day === day)
    const ownState = own === undefined ? undefined : matchdayState(own)
    const upTo =
      schedule.data === undefined
        ? undefined
        : wrappedCutoff(schedule.data, day)
    const reportArea =
      !isPeek && data.isError ? (
        <ErrorState
          error={data.error}
          onRetry={() => {
            data.refetch()
          }}
        />
      ) : !isPeek && data.isPending && startedDay !== undefined ? (
        <Progress
          label="Der Spieltag wird ausgewertet"
          done={data.progress.done}
          total={data.progress.total}
        />
      ) : (
        <Start
          matchday={own}
          isClosed={ownState === 'finished'}
          state={ownState}
          onStart={() => {
            if (!isPeek) setPlayingDay(selectedDay)
          }}
          onVorgluehen={() => {
            if (!isPeek)
              void navigate(`/leagues/${leagueId}/vorgluehen`, {
                state: START_ON_ARRIVAL,
              })
          }}
        />
      )
    const seasonArea = !isWrappedOpen ? null : !isPeek &&
      wrappedUpTo !== undefined &&
      season.isError ? (
      <ErrorState
        error={season.error}
        onRetry={() => {
          season.refetch()
        }}
      />
    ) : !isPeek && wrappedUpTo !== undefined && season.isPending ? (
      <Progress
        label={`Die Saison bis Spieltag ${String(wrappedUpTo)} wird ausgewertet`}
        done={season.progress.done}
        total={season.progress.total}
      />
    ) : (
      <SeasonCard
        upTo={upTo}
        firstMatchday={schedule.data?.matchdays[0]}
        isEmpty={
          !isPeek &&
          wrappedUpTo !== undefined &&
          seasonStory !== undefined &&
          seasonStory.pages.length === 0
        }
        onStart={() => {
          if (!isPeek && upTo !== undefined) setWrapped({ day, upTo })
        }}
      />
    )
    return (
      <div className="flex flex-col gap-4">
        {reportArea}
        {seasonArea}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* The picker is the heading, and it sits **outside the pager**: a drag
          turns the cards and leaves the heading standing, as on Spieltag. */}
      {schedule.data === undefined || selectedDay === undefined ? (
        <div className="-mx-3 border-b border-line px-3 pb-3">
          <div className="h-11 w-40 animate-pulse rounded-xl bg-surface-2" />
        </div>
      ) : (
        <MatchdayPicker
          schedule={schedule.data}
          selectedDay={selectedDay}
          onSelect={goToDay}
          variant="heading"
        />
      )}

      {selectedDay !== undefined && (
        <SwipePager
          ref={pager}
          previous={
            previousDay === undefined ? undefined : pane(previousDay.day, true)
          }
          next={nextDay === undefined ? undefined : pane(nextDay.day, true)}
          onCommit={(direction) => {
            const target = direction === 'previous' ? previousDay : nextDay
            if (target !== undefined) selectDay(target.day)
          }}
        >
          {pane(selectedDay, false)}
        </SwipePager>
      )}

      {report !== undefined && startedDay !== undefined && (
        <StoryPlayer
          pages={report.pages}
          dropped={report.dropped}
          day={startedDay}
          leagueName={league.name}
          open
          onOpenChange={(next) => {
            if (!next) setPlayingDay(undefined)
          }}
        />
      )}

      {seasonStory !== undefined &&
        wrappedUpTo !== undefined &&
        seasonStory.pages.length > 0 && (
          <StoryPlayer
            pages={seasonStory.pages}
            dropped={[]}
            day={wrappedUpTo}
            leagueName={league.name}
            story={SAISON_WRAPPED}
            open
            onOpenChange={(next) => {
              if (!next) setWrapped(undefined)
            }}
          />
        )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * The page before the report: what it is, and the one button.
 *
 * The locked variant names the moment rather than the rule — *Ab Sonntag,
 * 30. November* is something a reader can act on, where "the matchday is not
 * finished" is a restatement of what the picker already says.
 */
function Start({
  matchday,
  isClosed,
  state,
  onStart,
  onVorgluehen,
}: {
  matchday: SeasonMatchday | undefined
  isClosed: boolean
  state: 'upcoming' | 'live' | 'finished' | undefined
  onStart: () => void
  onVorgluehen: () => void
}) {
  if (!isClosed && state !== undefined) {
    return (
      <Vorgluehen
        matchday={matchday}
        isLive={state === 'live'}
        onStart={onVorgluehen}
      />
    )
  }

  return (
    <Card className="overflow-hidden">
      <div
        data-dh-tone="grass"
        className="relative px-5 py-8"
        style={{ backgroundColor: 'var(--dh-field)', color: 'var(--dh-ink)' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(120% 90% at 15% 0%, var(--dh-glow) 0%, transparent 60%)',
            opacity: 0.55,
          }}
        />
        <div className="relative flex flex-col gap-3">
          <Beer
            size={28}
            aria-hidden="true"
            style={{ color: 'var(--dh-accent)' }}
          />
          <h2 className="max-w-[16ch] text-[clamp(1.75rem,8vw,2.25rem)] leading-[0.98] font-black tracking-[-0.03em]">
            Der Spieltag, nacherzählt
          </h2>
          <p
            className="max-w-[46ch] text-sm"
            style={{ color: 'var(--dh-dim)' }}
          >
            Sechzehn Seiten über dein Wochenende und das der Liga: Held und
            Depp, Serien, Unsinns-Tabellen, was auf der Bank liegen blieb — und
            am Ende alle Karten, die es nicht hineingeschafft haben.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 p-4">
        <Button
          size="lg"
          fullWidth
          disabled={!isClosed}
          leadingIcon={
            isClosed ? (
              <Play size={18} aria-hidden="true" />
            ) : (
              <Lock size={18} aria-hidden="true" />
            )
          }
          onClick={onStart}
        >
          Bericht starten
        </Button>
        {!isClosed && (
          <p className="text-center text-xs text-muted">
            {matchday === undefined
              ? 'Dieser Spieltag ist noch nicht gespielt.'
              : `Ab dem Abpfiff am ${weekdayDate(matchday.end)}.`}
          </p>
        )}
      </div>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * **The other card** — the one a matchday that has not been played gets.
 *
 * It took the place of a disabled *Bericht starten*, which was a button whose
 * whole purpose was to say no. The same slot now opens the
 * [Vorglühen](../../docs/pages/vorgluehen.md), and the report's line survives
 * underneath it, because a reader who came here for the report still wants to
 * know when it arrives.
 *
 * The field is `night` against the report's `grass`. That is the one thing
 * that distinguishes the two cards at a glance, and it is the same rule the
 * story pages follow: the colour is information, not decoration.
 */
function Vorgluehen({
  matchday,
  isLive,
  onStart,
}: {
  matchday: SeasonMatchday | undefined
  isLive: boolean
  onStart: () => void
}) {
  return (
    <Card className="overflow-hidden">
      <div
        data-dh-tone="night"
        className="relative px-5 py-8"
        style={{ backgroundColor: 'var(--dh-field)', color: 'var(--dh-ink)' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(120% 90% at 15% 0%, var(--dh-glow) 0%, transparent 60%)',
            opacity: 0.55,
          }}
        />
        <div className="relative flex flex-col gap-3">
          <Flame
            size={28}
            aria-hidden="true"
            style={{ color: 'var(--dh-accent)' }}
          />
          <h2 className="max-w-[16ch] text-[clamp(1.75rem,8vw,2.25rem)] leading-[0.98] font-black tracking-[-0.03em]">
            Der Spieltag, vorweggenommen
          </h2>
          <p
            className="max-w-[46ch] text-sm"
            style={{ color: 'var(--dh-dim)' }}
          >
            {isLive
              ? 'Der Spieltag läuft. Die Prognosen stehen auf dem Stand vor dem Anpfiff — was deine Elf bringen sollte, wer wackelte, wie das Orakel den Tag sah.'
              : 'Was deine Elf bringt, wer wackelt, was auf der Bank liegen bleibt — und wie das Orakel den Spieltag sieht.'}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 p-4">
        <Button
          size="lg"
          fullWidth
          leadingIcon={<Play size={18} aria-hidden="true" />}
          onClick={onStart}
        >
          {VORGLUEHEN.name} starten
        </Button>
        <p className="text-center text-xs text-muted">
          {matchday === undefined
            ? 'Der Bericht kommt nach dem letzten Abpfiff.'
            : `Der Bericht kommt ab dem Abpfiff am ${weekdayDate(matchday.end)}.`}
        </p>
      </div>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * **The second card: the season so far.**
 *
 * Under whichever card the matchday has, in its own field — `lager`, the
 * light one, where the report is `grass` and the Vorglühen `night` — so the
 * three stories never look like one another. It names the matchday it is told
 * up to, because that is not always the one in the picker: an upcoming
 * matchday's wrapped is the season up to the last one played.
 */
function SeasonCard({
  upTo,
  firstMatchday,
  isEmpty,
  onStart,
}: {
  upTo: number | undefined
  firstMatchday: SeasonMatchday | undefined
  /** It ran and not one card had enough to say. */
  isEmpty: boolean
  onStart: () => void
}) {
  return (
    <Card className="overflow-hidden">
      <div
        data-dh-tone="lager"
        className="relative px-5 py-8"
        style={{ backgroundColor: 'var(--dh-field)', color: 'var(--dh-ink)' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(120% 90% at 15% 0%, var(--dh-glow) 0%, transparent 60%)',
            opacity: 0.55,
          }}
        />
        <div className="relative flex flex-col gap-3">
          <Trophy
            size={28}
            aria-hidden="true"
            style={{ color: 'var(--dh-accent)' }}
          />
          <h2 className="max-w-[16ch] text-[clamp(1.75rem,8vw,2.25rem)] leading-[0.98] font-black tracking-[-0.03em]">
            Die Saison bis hierher
          </h2>
          <p
            className="max-w-[46ch] text-sm"
            style={{ color: 'var(--dh-dim)' }}
          >
            {upTo === undefined
              ? 'Die ganze Liga über die Saison: Tabellenführer, Dauerbrenner, Börsenhaie und Holzfäller — jede Wertung mit den zehn Besten.'
              : `Die ganze Liga bis Spieltag ${String(upTo)}: Tabellenführer, Dauerbrenner, Börsenhaie und Holzfäller — jede Wertung mit den zehn Besten.`}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 p-4">
        <Button
          size="lg"
          fullWidth
          disabled={upTo === undefined}
          leadingIcon={
            upTo === undefined ? (
              <Lock size={18} aria-hidden="true" />
            ) : (
              <Play size={18} aria-hidden="true" />
            )
          }
          onClick={onStart}
        >
          Saison-Wrapped starten
        </Button>
        {upTo === undefined ? (
          <p className="text-center text-xs text-muted">
            {firstMatchday === undefined
              ? 'Kommt nach dem ersten Spieltag.'
              : `Ab dem Abpfiff des ersten Spieltags am ${weekdayDate(firstMatchday.end)}.`}
          </p>
        ) : isEmpty ? (
          <p className="text-center text-xs text-muted">
            Bis Spieltag {upTo} gibt es noch zu wenig zu erzählen.
          </p>
        ) : null}
      </div>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * The wait, with a number on it.
 *
 * A spinner would be wrong here: this takes seconds, not milliseconds, and the
 * reader has just been told the app is about to do something large. A bar that
 * moves two hundred times is the honest shape of it — and the count is of
 * *requests answered*, not of an invented percentage.
 */
function Progress({
  label,
  done,
  total,
}: {
  label: string
  done: number
  total: number
}) {
  const share = total === 0 ? 0 : done / total

  return (
    <Card className="overflow-hidden">
      <div
        data-dh-tone="night"
        className="flex flex-col gap-4 px-5 py-10"
        style={{ backgroundColor: 'var(--dh-field)', color: 'var(--dh-ink)' }}
      >
        <p className="text-sm" style={{ color: 'var(--dh-dim)' }}>
          {label}
        </p>
        <p className="nums text-[clamp(2.5rem,14vw,4rem)] leading-none font-black tracking-[-0.04em]">
          {Math.round(share * 100)}
          <span className="text-2xl font-bold"> %</span>
        </p>
        <div
          className="h-1 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--dh-line)' }}
        >
          <div
            className="h-1 rounded-full transition-[width] duration-300 ease-out"
            style={{
              width: `${String(Math.round(share * 100))}%`,
              backgroundColor: 'var(--dh-accent)',
            }}
          />
        </div>
        <p className="nums text-xs" style={{ color: 'var(--dh-dim)' }}>
          {done} von {total} Abfragen
        </p>
      </div>
    </Card>
  )
}
