/**
 * **What the panel changed, kept across reloads** — in `sessionStorage`, so a
 * hot reload or F5 does not throw a carefully scrubbed replay back to the
 * start, and a new tab starts from the env again.
 *
 * Keyed by the env values the session started from: edit the env file and
 * the stale session state no longer matches, so the env wins. Nothing is
 * saved until the panel actually changes something; "zurück zu .env" deletes
 * it again.
 */

import {
  clockSnapshot,
  pause,
  resume,
  setClock,
  setSpeed,
  subscribe,
} from '@/lib/clock'
import { env } from '@/lib/env'

const STORAGE_KEY = 'litbase.timeMachine'

interface Saved {
  /** The env values this state grew from. */
  origin: string
  /** The clock's reading when saved, and the real time it was saved at. */
  now: number
  savedAt: number
  speed: number
  paused: boolean
}

function origin(): string {
  const profile = env.devProfile
  return JSON.stringify([
    profile?.now,
    profile?.clockSpeed,
    profile?.clockPaused,
    profile?.isLiveProfile,
    profile?.matchday,
    profile?.minute,
  ])
}

let tracking = false

function save(): void {
  const snapshot = clockSnapshot()
  const saved: Saved = {
    origin: origin(),
    now: snapshot.now,
    savedAt: Date.now(),
    speed: snapshot.speed,
    paused: snapshot.paused,
  }
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  } catch {
    // Private mode or a full quota: the panel still works, it just forgets.
  }
}

/**
 * The panel changed the clock: keep it, and keep keeping it — every later
 * change and the page going away save the current reading.
 */
export function rememberPanelChange(): void {
  save()
  if (tracking) return
  tracking = true
  subscribe(save)
  window.addEventListener('pagehide', save)
}

/** Forget the panel's changes; the caller reloads to start from the env. */
export function forgetPanelState(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to forget.
  }
  if (tracking) window.removeEventListener('pagehide', save)
  tracking = false
}

/** Did this session start from saved panel state? */
let restored = false

export function isRestoredFromSession(): boolean {
  return restored
}

/**
 * Put the clock back where the panel left it, if the env has not changed
 * since. A running clock carries on as though it had run meanwhile.
 */
export function restorePanelState(): void {
  let saved: Saved | undefined
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    saved = raw === null ? undefined : (JSON.parse(raw) as Saved)
  } catch {
    saved = undefined
  }
  if (saved === undefined) return
  if (saved.origin !== origin()) {
    forgetPanelState()
    return
  }

  const elapsed = saved.paused ? 0 : (Date.now() - saved.savedAt) * saved.speed
  setClock(saved.now + elapsed)
  setSpeed(saved.speed)
  if (saved.paused) pause()
  else resume()
  restored = true
  rememberPanelChange()
}
