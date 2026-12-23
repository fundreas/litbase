/**
 * The bookmarklet that carries a Kickbase token from play.kickbase.com to
 * litbase.
 *
 * Kickbase's web app keeps its session in `localStorage['kickbase.auth']` —
 * `{ user, token, refreshToken, … }` — after any kind of sign-in, Apple and
 * Google included. Run on that site, the bookmarklet reads `.token` and sends
 * the same tab to litbase's landing page with the token in the fragment.
 *
 * A bookmark's address is treated as a URL, and browsers mangle what does not
 * look like one, so the generated string keeps to a narrow subset: one line,
 * an IIFE with no top-level declarations, ASCII only, no `%`, no `//`, no
 * backticks, no double quotes. See docs/pages/token-login.md.
 */

export const KICKBASE_WEB_HOST = 'play.kickbase.com'
export const KICKBASE_AUTH_KEY = 'kickbase.auth'

const WRONG_HOST_ALERT =
  'Dieses Lesezeichen funktioniert nur auf play.kickbase.com. Bitte dort anmelden und es dann noch einmal starten.'
const NO_TOKEN_ALERT =
  'Bitte zuerst bei Kickbase anmelden. Danach das Lesezeichen noch einmal starten.'

/**
 * A single-quoted JavaScript string literal for `value` that keeps to the
 * bookmark's subset: `\` and `'` escaped, and `%`, `"`, backticks and
 * anything outside printable ASCII written as `\uXXXX`. The URLs and messages
 * here have none of the latter, but a base path could.
 */
function quote(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(
      /[^\x20-\x7e]|[%"`]/g,
      (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
    )
  return `'${escaped}'`
}

/**
 * The bookmark address: `javascript:(function(){…})();`. `openUrl` is the
 * landing URL from `buildOpenUrl`, without a fragment.
 *
 * Navigates in the same tab rather than opening a new one: a pop-up blocker
 * cannot get in the way, and the back button returns to Kickbase.
 */
export function buildBookmarklet(openUrl: string): string {
  const code = [
    '(function(){',
    `if(location.hostname!==${quote(KICKBASE_WEB_HOST)}){alert(${quote(WRONG_HOST_ALERT)});return;}`,
    'var t=null;',
    `try{t=JSON.parse(localStorage.getItem(${quote(KICKBASE_AUTH_KEY)})).token;}catch(e){t=null;}`,
    `if(typeof t!=='string'||!t){alert(${quote(NO_TOKEN_ALERT)});return;}`,
    `location.href=${quote(openUrl)}+'#t='+encodeURIComponent(t);`,
    '})();',
  ].join('')
  return `javascript:${code}`
}
