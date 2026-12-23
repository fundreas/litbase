// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import {
  buildBookmarklet,
  KICKBASE_AUTH_KEY,
  KICKBASE_WEB_HOST,
} from '@/lib/tokenLogin/bookmarklet'
import { buildOpenUrl } from '@/lib/tokenLogin/link'

const OPEN_URL = buildOpenUrl({
  origin: 'https://host.test',
  base: '/litbase/',
})
const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjE3OTk5OTk5OTl9.c2lnbmF0dXJl'

/** The code with every string literal blanked, to check what lies outside. */
function withoutStrings(code: string): string {
  return code.replace(/'(?:\\.|[^'\\])*'/g, "''")
}

/**
 * Run the bookmarklet as a browser would: strip `javascript:` and evaluate
 * the rest against stubbed `location`, `localStorage` and `alert`.
 */
function run(
  bookmarklet: string,
  {
    hostname = KICKBASE_WEB_HOST,
    stored,
  }: { hostname?: string; stored?: string | null },
) {
  const location = { hostname, href: `https://${hostname}/` }
  const alert = vi.fn()
  const localStorage = {
    getItem: (key: string) =>
      key === KICKBASE_AUTH_KEY ? (stored ?? null) : null,
  }
  const code = bookmarklet.slice('javascript:'.length)
  new Function('location', 'localStorage', 'alert', code)(
    location,
    localStorage,
    alert,
  )
  return { href: location.href, alert }
}

describe('buildBookmarklet — the string', () => {
  const bookmarklet = buildBookmarklet(OPEN_URL)

  it('is one line of ASCII, starting with javascript:', () => {
    expect(bookmarklet.startsWith('javascript:(function(){')).toBe(true)
    expect(bookmarklet.endsWith('})();')).toBe(true)
    expect(bookmarklet).not.toMatch(/[\r\n]/)
    expect(bookmarklet).toMatch(/^[\x20-\x7e]+$/)
  })

  it('has no %, no double quotes, no backticks, no // comments', () => {
    expect(bookmarklet).not.toContain('%')
    expect(bookmarklet).not.toContain('"')
    expect(bookmarklet).not.toContain('`')
    expect(withoutStrings(bookmarklet)).not.toContain('//')
  })

  it('embeds the landing URL as a literal', () => {
    expect(bookmarklet).toContain(`'${OPEN_URL}'`)
  })

  it('escapes quotes, backslashes and % in the URL', () => {
    const odd = "https://host.test/it's\\a%20ü/token-login/open"
    const built = buildBookmarklet(odd)
    expect(built).not.toContain('%')
    expect(built).toMatch(/^[\x20-\x7e]+$/)
    const { href } = run(built, {
      stored: JSON.stringify({ token: TOKEN }),
    })
    expect(href).toBe(`${odd}#t=${TOKEN}`)
  })
})

describe('buildBookmarklet — running it', () => {
  const bookmarklet = buildBookmarklet(OPEN_URL)

  it('navigates to the landing page with the token in the fragment', () => {
    const { href, alert } = run(bookmarklet, {
      stored: JSON.stringify({
        user: { id: '1', name: 'x', email: 'x@example.invalid' },
        token: TOKEN,
        refreshToken: null,
        isNewUser: false,
        isNewlyRegistered: false,
      }),
    })
    expect(alert).not.toHaveBeenCalled()
    expect(href).toBe(`${OPEN_URL}#t=${TOKEN}`)
  })

  it('percent-encodes what the token holds', () => {
    const { href } = run(bookmarklet, {
      stored: JSON.stringify({ token: 'a+b/c=' }),
    })
    expect(href).toBe(`${OPEN_URL}#t=a%2Bb%2Fc%3D`)
  })

  const refusals: [string, { hostname?: string; stored?: string | null }][] = [
    [
      'on the wrong host',
      { hostname: 'evil.test', stored: JSON.stringify({ token: TOKEN }) },
    ],
    ['when the key is missing', { stored: null }],
    ['on broken JSON', { stored: '{"token":' }],
    ['when the token is missing', { stored: JSON.stringify({ user: {} }) }],
    ['when the token is empty', { stored: JSON.stringify({ token: '' }) }],
    ['when the stored value is null', { stored: 'null' }],
  ]

  for (const [name, setup] of refusals) {
    it(`alerts without navigating ${name}`, () => {
      const before = `https://${setup.hostname ?? KICKBASE_WEB_HOST}/`
      const { href, alert } = run(bookmarklet, setup)
      expect(alert).toHaveBeenCalledOnce()
      expect(href).toBe(before)
    })
  }

  it('names play.kickbase.com on the wrong host, and Kickbase sign-in otherwise', () => {
    expect(
      run(bookmarklet, { hostname: 'evil.test' }).alert.mock.calls[0]?.[0],
    ).toContain('play.kickbase.com')
    expect(run(bookmarklet, { stored: null }).alert.mock.calls[0]?.[0]).toBe(
      'Bitte zuerst bei Kickbase anmelden. Danach das Lesezeichen noch einmal starten.',
    )
  })
})
