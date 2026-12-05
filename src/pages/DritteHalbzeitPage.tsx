import { Beer, Flame, Lock, Play } from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { useDritteHalbzeitData } from '@/api/hooks/useDritteHalbzeit'
import { useSeasonSchedule } from '@/api/hooks/useMatchday'
import { matchdayState, type SeasonMatchday } from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import { StoryPlayer } from '@/components/dritte/StoryPlayer'
import { MatchdayPicker } from '@/components/MatchdayPicker'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/States'
import { useActiveLeague } from '@/league/useActiveLeague'
import { buildReport } from '@/lib/dritteHalbzeit/report'
import { weekdayDate } from '@/lib/format'
import { VORGLUEHEN } from '@/lib/story/identity'

/**
 * **Dritte Halbzeit** — one closed matchday of the league, retold as a story.
 *
 *     /leagues/:leagueId/dritte-halbzeit?day=N
 *     /leagues/:leagueId/dritte-halbzeit?day=N&play=1   starts at once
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
 * ## `&play=1`
 *
 * The [companion row in the activity feed](../components/events/ActivityFeed.tsx)
 * links here with `play=1`, because somebody tapping *Der Report zu Spieltag
 * 11* has already pressed the button. The flag is not a special case: it **is**
 * the page's own running state, so arriving with it and tapping the button are
 * the same thing happening, and the page needs no effect to reconcile the two.
 * Closing the story takes it out again.
 */
export function DritteHalbzeitPage() {
  const { league, leagueId, competitionId } = useActiveLeague()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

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
   * **Whether the report is running lives in the URL**, as `&play=1`, and
   * nothing else records it.
   *
   * That is what makes the feed's companion row and the page's own button the
   * same gesture: both end up at `?day=N&play=1`, and there is no state to
   * synchronise an arriving URL with. Written with `replace`, so the back
   * gesture leaves the page rather than stepping back through every matchday
   * that was looked at — and closing the story takes `play` out again, so a
   * refresh lands on the page rather than replaying it.
   */
  const isPlaying = searchParams.get('play') === '1' && isClosed
  const startedDay = isPlaying ? selectedDay : undefined

  const setPlaying = (playing: boolean, day = selectedDay) => {
    if (day === undefined) return
    setSearchParams(
      playing ? { day: String(day), play: '1' } : { day: String(day) },
      { replace: true },
    )
  }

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

  // A different matchday is a different report, so stepping the picker drops
  // `play` with it: the picker now names a weekend the old pages are not
  // about, and a story that kept running under a changed heading would be
  // lying about which one it was.
  const selectDay = (day: number) => {
    setPlaying(false, day)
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

  return (
    <div className="flex flex-col gap-4">
      {schedule.data === undefined || selectedDay === undefined ? (
        <div className="-mx-3 border-b border-line px-3 pb-3">
          <div className="h-11 w-40 animate-pulse rounded-xl bg-surface-2" />
        </div>
      ) : (
        <MatchdayPicker
          schedule={schedule.data}
          selectedDay={selectedDay}
          onSelect={selectDay}
          variant="heading"
        />
      )}

      {data.isError ? (
        <ErrorState
          error={data.error}
          onRetry={() => {
            data.refetch()
          }}
        />
      ) : data.isPending && startedDay !== undefined ? (
        <Progress done={data.progress.done} total={data.progress.total} />
      ) : (
        <Start
          matchday={matchday}
          isClosed={isClosed}
          state={state}
          onStart={() => {
            setPlaying(true)
          }}
          onVorgluehen={() => {
            void navigate(`/leagues/${leagueId}/vorgluehen?play=1`)
          }}
        />
      )}

      {report !== undefined && startedDay !== undefined && (
        <StoryPlayer
          pages={report.pages}
          dropped={report.dropped}
          day={startedDay}
          leagueName={league.name}
          open
          onOpenChange={(next) => {
            if (!next) setPlaying(false)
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
 * The wait, with a number on it.
 *
 * A spinner would be wrong here: this takes seconds, not milliseconds, and the
 * reader has just been told the app is about to do something large. A bar that
 * moves two hundred times is the honest shape of it — and the count is of
 * *requests answered*, not of an invented percentage.
 */
function Progress({ done, total }: { done: number; total: number }) {
  const share = total === 0 ? 0 : done / total

  return (
    <Card className="overflow-hidden">
      <div
        data-dh-tone="night"
        className="flex flex-col gap-4 px-5 py-10"
        style={{ backgroundColor: 'var(--dh-field)', color: 'var(--dh-ink)' }}
      >
        <p className="text-sm" style={{ color: 'var(--dh-dim)' }}>
          Der Spieltag wird ausgewertet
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
