// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { buildOpenUrl, parseTokenHash } from '@/lib/tokenLogin/link'

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjE3OTk5OTk5OTl9.c2lnbmF0dXJl'

describe('buildOpenUrl', () => {
  it('carries the Pages base path', () => {
    expect(
      buildOpenUrl({ origin: 'https://fundreas.github.io', base: '/litbase/' }),
    ).toBe('https://fundreas.github.io/litbase/token-login/open')
  })

  it('works at the domain root and without a trailing slash', () => {
    expect(buildOpenUrl({ origin: 'http://localhost:5173', base: '/' })).toBe(
      'http://localhost:5173/token-login/open',
    )
    expect(
      buildOpenUrl({ origin: 'https://host.test', base: '/litbase' }),
    ).toBe('https://host.test/litbase/token-login/open')
  })
})

describe('parseTokenHash', () => {
  it('reads the token, with or without the leading #', () => {
    expect(parseTokenHash(`#t=${JWT}`)).toBe(JWT)
    expect(parseTokenHash(`t=${JWT}`)).toBe(JWT)
  })

  it('decodes a percent-encoded token', () => {
    const encoded = JWT.replace(/\./g, '%2E').replace('J', '%4A')
    expect(parseTokenHash(`#t=${encoded}`)).toBe(JWT)
  })

  it('returns null when the token is missing', () => {
    expect(parseTokenHash('')).toBeNull()
    expect(parseTokenHash('#')).toBeNull()
    expect(parseTokenHash('#t=')).toBeNull()
    expect(parseTokenHash(`#token=${JWT}`)).toBeNull()
  })

  it('returns null for something that is not a JWT', () => {
    expect(parseTokenHash('#t=abc')).toBeNull()
    expect(parseTokenHash('#t=a.b')).toBeNull()
    expect(parseTokenHash('#t=a..c')).toBeNull()
    expect(parseTokenHash('#t=a.b.c.d')).toBeNull()
    expect(parseTokenHash('#t=a+b.c.d')).toBeNull()
    expect(parseTokenHash('#t=a%2Fb.c.d')).toBeNull()
    expect(parseTokenHash('#t=%E0%A4%A')).toBeNull()
  })
})
