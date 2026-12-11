import { FlaskConical, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/cn'
import {
  clockSnapshot,
  isClockShifted,
  nowMs,
  pause,
  resume,
  setClock,
  setSpeed,
} from '@/lib/clock'
import { time, weekdayDate } from '@/lib/format'

import { firstKickoff } from './fixtures'
import {
  isRawCacheOn,
  isTimeMachineInstalled,
  isTimeMachineOn,
  middlewareStats,
  NOT_REWOUND,
  rawFixtures,
  replayedMatchday,
} from './index'
import { MATCH_MINUTES } from './matchClock'
import { forgetPanelState, rememberPanelChange } from './panelState'

/** The badge re-reads the clock this often, so it visibly ticks. */
const TICK_MS = 1000

const SPEEDS = [1, 10, 60] as const

const MINUTE_MS = 60_000

/** How far the scrubber reaches beyond the matchday's first and last match. */
const SCRUB_MARGIN_MS = 60 * MINUTE_MS

/** Scrubbing jumps once the thumb has rested this long, not on every pixel. */
const SCRUB_COMMIT_MS = 250

/**
 * "This app is not living in real time" — a chip in the header, and behind
 * it the time machine's panel. Dev only, loaded lazily by the
 * [header](../../components/layout/Header.tsx) so a production build does not
 * contain it.
 *
 * A replay shows real players with real points from a matchday that finished
 * days ago, dressed as a match in progress. That is convincing enough to be
 * mistaken for a real result an hour later, so the chip says so while it is
 * doing it — and the panel says what it does **not** rewind.
 */
export default function TimeMachineBadge() {
  const isEnabled = isTimeMachineInstalled() || isClockShifted()
  const [, setTick] = useState(0)
  const [isOpen, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isEnabled) return
    const id = setInterval(() => {
      setTick((value) => value + 1)
    }, TICK_MS)
    return () => {
      clearInterval(id)
    }
  }, [isEnabled])

  useEffect(() => {
    if (!isOpen) return
    const close = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === 'Escape') setOpen(false)
        return
      }
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [isOpen])

  if (!isEnabled) return null

  const at = new Date(nowMs()).toISOString()
  const day = replayedMatchday()
  const isOn = isTimeMachineOn()

  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen((value) => !value)
        }}
        title={
          isOn
            ? 'Zeitmaschine: die App spielt einen vergangenen Zeitpunkt nach.'
            : 'Die Uhr der App ist verschoben.'
        }
        className={cn(
          'nums flex items-center gap-1 rounded-full border px-2 py-1',
          'border-warning/40 bg-warning/10 text-[0.6875rem] font-semibold text-warning',
        )}
      >
        <FlaskConical size={12} aria-hidden="true" className="shrink-0" />
        <span className="sr-only">Simulierte Zeit. </span>
        {isOn && day !== undefined && <span aria-hidden="true">{day}. ST</span>}
        {time(at)}
        {clockSnapshot().paused && <Pause size={10} aria-label="angehalten" />}
      </button>

      {isOpen && <Panel at={at} day={day} isOn={isOn} />}
    </div>
  )
}

function Panel({
  at,
  day,
  isOn,
}: {
  at: string
  day: number | undefined
  isOn: boolean
}) {
  const { speed, paused } = clockSnapshot()
  const stats = middlewareStats()

  const change = (action: () => void) => {
    action()
    rememberPanelChange()
  }

  return (
    <div
      role="dialog"
      aria-label="Zeitmaschine"
      className="absolute top-full right-0 z-50 mt-2 w-80 rounded-xl border border-line bg-surface p-3 text-xs text-ink shadow-lg"
    >
      <p className="text-[0.6875rem] font-semibold tracking-wide text-warning uppercase">
        Zeitmaschine · nur Entwicklung
      </p>
      <p className="nums mt-1 text-base font-semibold">
        {weekdayDate(at)} · {time(at)}
      </p>
      <p className="mt-0.5 text-muted">
        {isOn
          ? `Spult zurück${day === undefined ? '' : ` · ${String(day)}. Spieltag`} · Schreiben gesperrt`
          : 'Uhr nicht in der Vergangenheit — es wird nichts zurückgespult.'}
      </p>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            change(paused ? resume : pause)
          }}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-2 hover:bg-line"
          aria-label={paused ? 'Weiterlaufen' : 'Anhalten'}
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
        <div className="flex gap-1" role="group" aria-label="Geschwindigkeit">
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={speed === value}
              onClick={() => {
                change(() => {
                  setSpeed(value)
                })
              }}
              className={cn(
                'nums rounded-full px-2.5 py-1 font-semibold',
                speed === value
                  ? 'bg-accent text-accent-ink'
                  : 'bg-surface-2 text-muted hover:text-ink',
              )}
            >
              {value}×
            </button>
          ))}
        </div>
      </div>

      <Scrubber
        day={day}
        onCommit={(instant) => {
          change(() => {
            setClock(instant)
          })
        }}
      />

      <p className="mt-3 font-semibold">Nicht zurückgespult</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
        {NOT_REWOUND.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="nums text-faint">
          {isRawCacheOn()
            ? `Cache an · ${String(stats?.cached ?? 0)} gespeichert · ${String(stats?.served ?? 0)} beantwortet`
            : 'Cache aus'}
        </span>
        <button
          type="button"
          onClick={() => {
            forgetPanelState()
            window.location.reload()
          }}
          className="flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 font-semibold hover:bg-line"
        >
          <RotateCcw size={12} aria-hidden="true" />
          zurück zu .env
        </button>
      </div>
    </div>
  )
}

/**
 * A slider across the replayed matchday — first kick-off less an hour to the
 * last final whistle plus one — with every kick-off marked. Dragging previews
 * the time; the clock jumps once the thumb rests.
 */
function Scrubber({
  day,
  onCommit,
}: {
  day: number | undefined
  onCommit: (instant: number) => void
}) {
  const [draft, setDraft] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(
    () => () => {
      clearTimeout(timer.current)
    },
    [],
  )

  const fixtures = rawFixtures()
  const matchday =
    fixtures === undefined || day === undefined
      ? undefined
      : fixtures.it.find((entry) => entry.day === day)
  const first =
    fixtures === undefined || day === undefined
      ? undefined
      : firstKickoff(fixtures, day)
  if (matchday === undefined || first === undefined) {
    return (
      <p className="mt-3 text-faint">
        Der Schieberegler erscheint, sobald der Spielplan geladen ist.
      </p>
    )
  }

  const kickoffs = [
    ...new Set(
      matchday.it
        .map((fixture) => Date.parse(fixture.dt))
        .filter((value) => !Number.isNaN(value)),
    ),
  ].sort((a, b) => a - b)
  const last = kickoffs.at(-1) ?? first
  const min = first - SCRUB_MARGIN_MS
  const max = last + MATCH_MINUTES * MINUTE_MS + SCRUB_MARGIN_MS
  const value = Math.min(max, Math.max(min, draft ?? nowMs()))
  const percent = (instant: number) => ((instant - min) / (max - min)) * 100
  const shown = new Date(value).toISOString()

  return (
    <div className="mt-3">
      <div className="flex justify-between text-faint">
        <span>{day}. Spieltag</span>
        <span className="nums">
          {draft === null ? '' : `${weekdayDate(shown)} · ${time(shown)}`}
        </span>
      </div>
      <div className="relative mt-1 h-6">
        {kickoffs.map((kickoff) => (
          <span
            key={kickoff}
            title={`Anpfiff ${weekdayDate(new Date(kickoff).toISOString())} · ${time(new Date(kickoff).toISOString())}`}
            className="absolute top-0 h-2 w-px bg-accent"
            style={{ left: `${String(percent(kickoff))}%` }}
          />
        ))}
        <input
          type="range"
          aria-label="Zeitpunkt"
          min={min}
          max={max}
          step={MINUTE_MS}
          value={value}
          onChange={(event) => {
            const next = Number(event.target.value)
            setDraft(next)
            clearTimeout(timer.current)
            timer.current = setTimeout(() => {
              onCommit(next)
              setDraft(null)
            }, SCRUB_COMMIT_MS)
          }}
          className="absolute inset-x-0 bottom-0 w-full accent-[var(--color-accent)]"
        />
      </div>
    </div>
  )
}
