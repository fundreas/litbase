// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { readTokenExpiry } from '@/lib/tokenLogin/jwt'
import { makeJwt } from '@/lib/tokenLogin/testJwt'

describe('readTokenExpiry', () => {
  it('reads exp from a hand-built token, in milliseconds', () => {
    const token = makeJwt({
      kb: { uid: '123', name: 'Müller ⚽' },
      iat: 1_799_000_000,
      nbf: 1_799_000_000,
      exp: 1_799_604_800,
    })
    expect(readTokenExpiry(token)).toBe(1_799_604_800_000)
  })

  it('handles base64url characters and missing padding', () => {
    // `?>` encodes to `Pz4` in base64 — the name forces `-`/`_` and no `=`.
    for (const name of ['?>', '??>>', 'a', 'ab', 'abc', 'ÿÿÿ']) {
      expect(readTokenExpiry(makeJwt({ name, exp: 42 }))).toBe(42_000)
    }
  })

  it('returns null for garbage', () => {
    expect(readTokenExpiry('')).toBeNull()
    expect(readTokenExpiry('not-a-token')).toBeNull()
    expect(readTokenExpiry('a.!!!.c')).toBeNull()
    expect(readTokenExpiry(`a.${btoa('not json')}.c`)).toBeNull()
    expect(readTokenExpiry(`a.${btoa('"a string"')}.c`)).toBeNull()
  })

  it('returns null for a payload without a numeric exp', () => {
    expect(readTokenExpiry(makeJwt({ iat: 1 }))).toBeNull()
    expect(readTokenExpiry(makeJwt({ exp: '1799604800' }))).toBeNull()
  })
})
