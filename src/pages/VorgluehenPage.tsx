import { Flame, Play } from 'lucide-react'
import { useMemo } from 'react'
import { Navigate, useSearchParams } from 'react-router'

import { useSeasonSchedule } from '@/api/hooks/useMatchday'
import { useVorgluehenData } from '@/api/hooks/useVorgluehen'
import { matchdayState } from '@/api/models'
import { useAuth } from '@/auth/useAuth'
import { StoryPlayer } from '@/components/dritte/StoryPlayer'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/States'
import { useActiveLeague } from '@/league/useActiveLeague'
import { kickoff as formatKickoff } from '@/lib/format'
import { VORGLUEHEN } from '@/lib/story/identity'
import { buildPreview, isReady } from '@/lib/vorgluehen/preview'

/**
 * **Vorglühen** — the matchday about to be played, as a story.
 *
 *     /leagues/:leagueId/vorgluehen
 *     /leagues/:leagueId/vorgluehen?play=1   starts at once
 *
 * The pre-matchday twin of
 * [Dritte Halbzeit](../../docs/pages/dritte-halbzeit.md), and built the same
 * way: a fan-out, [pure builders](../lib/vorgluehen/), and that feature's
 * player reused unchanged.
 *
 * ## There is no matchday picker
 *
 * Unlike its twin, which can retell any closed weekend, this is only ever
 * about **one** matchday: the current one, as the competition defines current
 * — the upcoming matchday once the previous has been played (see
 * [duels.md](../../docs/pages/duels.md#which-matchday-is-current)). A forecast
 * for the matchday after next would be a forecast with no lineups behind it,
 * because Kickbase holds one lineup per manager and it is this weekend's.
 *
 * So there is no `?day=`, and a reader who arrives on a **closed** matchday —
 * which can only happen by URL, or by leaving the page open over a weekend —
 * is sent to that matchday's Dritte Halbzeit, which is the page that *can*
 * answer for it.
 *
 * ## `&play=1`
 *
 * The same arrangement as the report: `play=1` **is** the running state, so
 * arriving with it and tapping the button are the same thing happening and the
 * page needs no effect to reconcile the two. Closing the story takes it out
 * again, so a refresh lands on the page rather than replaying it.
 */
export function VorgluehenPage() {
  const { league, leagueId, competitionId } = useActiveLeague()
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const schedule = useSeasonSchedule(competitionId)
  const day = schedule.data?.currentDay
  const matchday = schedule.data?.matchdays.find((entry) => entry.day === day)
  const state = matchday === undefined ? undefined : matchdayState(matchday)
  const isOpen = state === 'upcoming' || state === 'live'

  const isPlaying = searchParams.get('play') === '1' && isOpen
  const startedDay = isPlaying ? day : undefined

  const setPlaying = (playing: boolean) => {
    setSearchParams(playing ? { play: '1' } : {}, { replace: true })
  }

  const data = useVorgluehenData({
    leagueId,
    competitionId,
    day: startedDay,
    viewerId: user?.id,
    schedule: schedule.data,
    enabled: startedDay !== undefined,
  })

  const preview = useMemo(
    () => (data.input === undefined ? undefined : buildPreview(data.input)),
    [data.input],
  )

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

  // A closed matchday has a report, not a forecast. Sending the reader there
  // rather than showing a dead card is the whole of the redirect: the two
  // pages are the same weekend seen from opposite sides.
  if (state === 'finished' && day !== undefined) {
    return (
      <Navigate
        to={`/leagues/${leagueId}/dritte-halbzeit?day=${String(day)}`}
        replace
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="-mx-3 border-b border-line px-3 pb-3">
        <h1 className="text-xl font-bold">{VORGLUEHEN.name}</h1>
        <p className="text-sm text-muted">
          {day === undefined
            ? 'Spieltag wird geladen …'
            : `${String(day)}. Spieltag${
                matchday === undefined
                  ? ''
                  : ` · ${formatKickoff(matchday.start)}`
              }`}
        </p>
      </header>

      {data.isError ? (
        <ErrorState
          error={data.error}
          onRetry={() => {
            data.refetch()
          }}
        />
      ) : data.isPending && startedDay !== undefined ? (
        <Progress done={data.progress.done} total={data.progress.total} />
      ) : preview !== undefined && !isReady(preview) ? (
        <NotReady />
      ) : (
        <Start
          isOpen={isOpen}
          isLive={state === 'live'}
          onStart={() => {
            setPlaying(true)
          }}
        />
      )}

      {preview !== undefined &&
        isReady(preview) &&
        startedDay !== undefined && (
          <StoryPlayer
            pages={preview.pages}
            dropped={preview.dropped}
            day={startedDay}
            leagueName={league.name}
            story={VORGLUEHEN}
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
 * The page before the story: what it is, and the one button.
 *
 * It wears the `night` field rather than the report's `grass`, which is the
 * only thing on screen that tells the two apart before either is opened — and
 * that is the point of the colour being information rather than decoration.
 */
function Start({
  isOpen,
  isLive,
  onStart,
}: {
  isOpen: boolean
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
            Sechzehn Seiten über dein Wochenende, bevor es losgeht: was deine
            Elf bringt, wer wackelt, welche Serien auf dem Spiel stehen — und
            wie das Orakel den Spieltag sieht.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2 p-4">
        <Button
          size="lg"
          fullWidth
          disabled={!isOpen}
          leadingIcon={<Play size={18} aria-hidden="true" />}
          onClick={onStart}
        >
          Vorglühen starten
        </Button>
        {isLive && (
          <p className="text-center text-xs text-muted">
            Der Spieltag läuft schon — die Prognosen stehen auf dem Stand vor
            dem Anpfiff.
          </p>
        )}
      </div>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * **Too little to tell a story with.**
 *
 * The honest case rather than an error: a league in a competition the
 * [pointcast](../../docs/pointcast.md) run does not cover has no forecast for
 * anybody, and nine of the builders drop out on their own. Rather than open
 * four pages and call it a story, the card says what is missing and when to
 * look again.
 */
function NotReady() {
  return (
    <Card className="flex flex-col gap-2 p-5">
      <h2 className="text-base font-semibold">Noch nicht genug zu erzählen</h2>
      <p className="text-sm text-muted">
        Für diesen Spieltag gibt es noch keine Prognose — das Modell rechnet
        jede Nacht neu. Schau nach dem nächsten Lauf wieder vorbei, oder wenn
        mehr Manager ihre Elf aufgestellt haben.
      </p>
    </Card>
  )
}

/* -------------------------------------------------------------------------- */

/**
 * The wait, with a number on it — the report's progress card, in this story's
 * own field. It is far shorter here (about thirty requests against two
 * hundred), and it is still the honest shape: a count of requests answered
 * rather than an invented percentage.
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
          Der Spieltag wird vorausberechnet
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
