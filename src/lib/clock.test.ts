import { describe, expect, it, vi } from 'vitest'

import { createClock, parseFlag, parseOffset, parseSpeed } from '@/lib/clock'

/**
 * The clock's arithmetic against a fake real time: `real` is advanced by hand
 * and the clock reads it through `realNow`.
 */
function fakeReal(start = 1_000_000) {
  let real = start
  return {
    realNow: () => real,
    advance(ms: number) {
      real += ms
    },
  }
}

describe('createClock', () => {
  it('is real time when nothing is configured', () => {
    const time = fakeReal()
    const clock = createClock({ realNow: time.realNow })
    time.advance(5000)
    expect(clock.now()).toBe(time.realNow())
    expect(clock.isShifted()).toBe(false)
  })

  it('keeps an offset while ticking at real speed', () => {
    const time = fakeReal()
    const clock = createClock({ realNow: time.realNow, offsetMs: -3_600_000 })
    time.advance(10_000)
    expect(clock.now()).toBe(time.realNow() - 3_600_000)
    expect(clock.isShifted()).toBe(true)
  })

  it('runs `speed` times faster than real time', () => {
    const time = fakeReal()
    const clock = createClock({ realNow: time.realNow, speed: 10 })
    const start = clock.now()
    time.advance(1000)
    expect(clock.now() - start).toBe(10_000)
  })

  it('re-anchors on a change of speed, so the reading does not jump', () => {
    const time = fakeReal()
    const clock = createClock({ realNow: time.realNow, speed: 10 })
    const start = clock.now()
    time.advance(1000)
    clock.setSpeed(60)
    expect(clock.now() - start).toBe(10_000)
    time.advance(1000)
    expect(clock.now() - start).toBe(70_000)
  })

  it('stands still while paused and resumes from where it stopped', () => {
    const time = fakeReal()
    const clock = createClock({ realNow: time.realNow, speed: 2 })
    time.advance(1000)
    clock.pause()
    const frozen = clock.now()
    time.advance(60_000)
    expect(clock.now()).toBe(frozen)
    clock.resume()
    time.advance(1000)
    expect(clock.now()).toBe(frozen + 2000)
  })

  it('can start paused', () => {
    const time = fakeReal()
    const clock = createClock({
      realNow: time.realNow,
      offsetMs: -1000,
      paused: true,
    })
    const frozen = clock.now()
    time.advance(5000)
    expect(clock.now()).toBe(frozen)
  })

  it('jumps on set, keeps the speed, and tells subscribers', () => {
    const time = fakeReal()
    const clock = createClock({ realNow: time.realNow, speed: 10 })
    const listener = vi.fn()
    clock.subscribe(listener)
    clock.set(42_000)
    expect(clock.now()).toBe(42_000)
    time.advance(100)
    expect(clock.now()).toBe(43_000)
    expect(listener).toHaveBeenCalledWith('jump')
  })

  it('tells subscribers about rate changes separately, and stops when unsubscribed', () => {
    const clock = createClock({ realNow: fakeReal().realNow })
    const listener = vi.fn()
    const unsubscribe = clock.subscribe(listener)
    clock.setSpeed(10)
    clock.pause()
    clock.pause()
    expect(listener.mock.calls).toEqual([['rate'], ['rate']])
    unsubscribe()
    clock.resume()
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('ignores every setter when disabled, as in a build', () => {
    const time = fakeReal()
    const clock = createClock({
      realNow: time.realNow,
      offsetMs: -1000,
      speed: 10,
      paused: true,
      enabled: false,
    })
    clock.set(5)
    clock.setSpeed(60)
    clock.pause()
    time.advance(1000)
    expect(clock.now()).toBe(time.realNow())
    expect(clock.isShifted()).toBe(false)
  })

  it('refuses a nonsensical speed', () => {
    const time = fakeReal()
    const clock = createClock({ realNow: time.realNow, speed: -3 })
    expect(clock.snapshot().speed).toBe(1)
  })
})

describe('env parsing', () => {
  it('reads VITE_NOW as an instant or an offset', () => {
    const real = Date.parse('2026-12-11T12:00:00Z')
    expect(parseOffset('+36h', real)).toBe(36 * 3_600_000)
    expect(parseOffset('-90m', real)).toBe(-90 * 60_000)
    expect(parseOffset('2026-12-05T16:30:00+01:00', real)).toBe(
      Date.parse('2026-12-05T15:30:00Z') - real,
    )
    expect(parseOffset(undefined, real)).toBeUndefined()
    expect(parseOffset('  ', real)).toBeUndefined()
  })

  it('warns about and ignores what it cannot read', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(parseOffset('next saturday')).toBeUndefined()
    expect(parseSpeed('fast')).toBe(1)
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it('reads speed and pause', () => {
    expect(parseSpeed(undefined)).toBe(1)
    expect(parseSpeed('10')).toBe(10)
    expect(parseSpeed('60x')).toBe(60)
    expect(parseFlag('true')).toBe(true)
    expect(parseFlag('1')).toBe(true)
    expect(parseFlag('false')).toBe(false)
    expect(parseFlag(undefined)).toBe(false)
  })
})
