# Sign-in with a Kickbase token

[← Back to index](../README.md) · Routes `/token-login` and `/token-login/open` ·
[`src/pages/TokenLoginPage.tsx`](../../src/pages/TokenLoginPage.tsx) ·
[`src/pages/TokenLoginOpenPage.tsx`](../../src/pages/TokenLoginOpenPage.tsx) ·
[`src/lib/tokenLogin/`](../../src/lib/tokenLogin/)

The way in for a Kickbase account created with **Apple or Google sign-in**.
Such an account has no Kickbase password, so the [login form](login.md) can
only ever answer *E-Mail oder Passwort ist falsch*.

litbase cannot run Apple's or Google's sign-in itself: those providers issue
their ID token to a client id registered for `play.kickbase.com`, not for our
origin. But Kickbase's own web app, at `https://play.kickbase.com`, keeps the
Kickbase bearer token in `localStorage['kickbase.auth']` after **any** kind of
sign-in — and that token is the same kind `/v4/user/login` hands out, usable
from any origin through our proxy. So the user signs in there however they
like, and a **bookmarklet** — a bookmark whose address is a line of
JavaScript — carries the token over. What was established about the web app
is in [the API notes](../api/authentication.md#what-kickbases-web-app-showed-23-dec-2026).

## The flow

```
play.kickbase.com                              litbase
──────────────────────────────────────────────────────────────────────────
sign in (Apple, Google, email …)
run the bookmark
  read localStorage['kickbase.auth'].token
  location.href = <litbase>/token-login/open#t=<token>
                                               /token-login/open
                                                 read #t= during first render
                                                 strip it from the address bar
                                                 signInWithToken(token)
                                                   JWT exp → expiresAt
                                                   GET /v4/user/me (Bearer token)
                                                 store the session, no password
                                                 navigate('/', { replace })
```

The same on a computer and on a phone. Nothing carries a session from one
device to another: each browser runs the bookmark itself.

## Why the fragment

The token travels as `#t=…`, never as a query parameter. A browser does not
send the fragment to any server, so the token reaches neither nginx's access
log nor the proxy, and nginx's fallback to `index.html`
([Building and deploying](../deployment.md)) keeps it intact. The landing page
then removes it from the address bar and the history entry before it makes a
single request.

## The session it makes

A **token session**: only the token is stored — no password — so it cannot be
renewed. It lasts as long as the token, 7 days from the sign-in at Kickbase
(the JWT's `exp` is `iat` + 604800 s; Kickbase issues no usable refresh token,
see [Authentication](../authentication.md#the-constraint-that-shapes-everything)).
When it expires the app ends it, and the [login page](login.md#session-expired)
says so; the user runs the bookmark again or signs in with email and
password. A `403` on some league resource does not end it — the app first asks
`/v4/user/me` whether the token is still alive. All of this is in
[Authentication](../authentication.md#two-kinds-of-session).

The account menu shows *Sitzung bis … · danach neu anmelden* instead of
*· wird automatisch erneuert*.

## `/token-login` — the instructions

Static: no request and no state beyond "copied" and which device's steps are
shown. Public and **not** behind `RedirectIfAuthenticated`, so a signed-in
user can look up the code too. Reached from the login page's
*Apple- oder Google-Konto? Über Kickbase anmelden* line, which is always
shown — it needs no proxy route.

In order:

1. **Heading and one sentence** — for Kickbase accounts with Apple or Google
   sign-in, which have no password for the normal login.
2. **The code** — `buildBookmarklet(buildOpenUrl({ origin, base }))` for this
   very origin and Vite base, in a read-only monospaced box that scrolls
   sideways on one line rather than wrapping. *Kopieren* writes it with
   `navigator.clipboard.writeText` and turns into *Kopiert*; where the
   clipboard API is missing or refuses (outside a secure context, say), the
   box's text is selected instead and the page says *Text markiert — bitte
   kopieren*. It is never rendered as `<a href="javascript:…">`: React
   refuses such URLs, and a link to drag to the bookmarks bar does not exist
   on a phone.
3. **Once: create the bookmark** — a three-way switch:
   - *Computer*: add any bookmark, edit it, name it `litbase`, replace the
     address with the code.
   - *Android* (Chrome): bookmark any page, open *Lesezeichen*, edit the new
     one, name it `litbase`, paste the code as the URL.
   - *iPhone* (Safari): add any page as a bookmark, edit it in the bookmarks
     list, name it `litbase`, paste the code as the address.
4. **Every time: sign in** — open `play.kickbase.com` (a real link, new tab)
   and sign in; run the bookmark **on that page** — on a computer click it, in
   Chrome on Android type `litbase` into the address bar and tap the bookmark
   suggestion (opened from the bookmarks list it does not run on the current
   page), in Safari on iPhone tap it in the bookmarks list; litbase opens,
   signed in.
5. **What to know** — the session lasts about 7 days, then run the bookmark
   again: litbase stores no password this way and cannot renew it. The token
   is the key to the account for those days, so the link the bookmark opens
   must not be shared; the code itself only works on play.kickbase.com.
6. **Back to the login.**

## `/token-login/open` — where the bookmarklet lands

Public and **not** behind `RedirectIfAuthenticated`: a signed-in user who runs
the bookmarklet must end up in the account the token names, not be sent on to
the old one. `signInWithToken` ends any current session first, as sign-out
would.

The order matters, because the token is in the address bar:

1. **Capture during the first render** — `window.location.hash` is read in a
   `useState` initializer and run through `parseTokenHash`. Not in an effect:
   under StrictMode effects run twice, and the second run must not find the
   fragment already gone and conclude there was none.
2. **Strip it at once** — the first effect, before any request, calls
   `history.replaceState(history.state, '', pathname + search)` with
   `window.location`'s path, which keeps the base the app is served under.
   `history.state` is passed through: react-router keeps its own key there.
   The fragment is cleared even when it held no valid token.
3. **Sign in exactly once** — a ref guards against StrictMode's second effect
   run.
4. **Then** `navigate('/', { replace: true })`, so back does not return here.

| State | Shown |
| ----- | ----- |
| Working | Spinner, *Anmeldung läuft …* |
| No or malformed token in the URL | *Hier fehlt das Token.* + links to `/token-login` and `/login` |
| Token expired (by its own `exp`, no request) or refused by Kickbase (any permanent `ApiError`) | *Dieses Token ist abgelaufen oder ungültig. Melde dich bei Kickbase neu an und starte das Lesezeichen noch einmal.* + both links |
| Network error, Kickbase down | The error, and *Erneut versuchen* — the token is still held in component state, so a retry needs no new bookmark run |

The token is never logged, never shown, never put in an error message, and
not written to storage before `/v4/user/me` has accepted it.

## The bookmarklet

[`buildBookmarklet(openUrl)`](../../src/lib/tokenLogin/bookmarklet.ts) returns
one line. When it runs:

1. If `location.hostname` is not `play.kickbase.com`, it alerts that it only
   works there, and stops.
2. It reads `localStorage.getItem('kickbase.auth')`, `JSON.parse`s it and takes
   `.token`. Any failure, or an empty token: alert *Bitte zuerst bei Kickbase
   anmelden.*, and stop.
3. `location.href = openUrl + '#t=' + encodeURIComponent(token)` — the same
   tab, not `window.open`: no pop-up blocker can interfere, and back returns
   to Kickbase.

A browser treats a bookmark's address as a URL and mangles what does not look
like one, so the generated string keeps to a narrow subset:

- one line, wrapped in an IIFE, no top-level declarations;
- **ASCII only** — the German alerts are written without umlauts;
- no `%` character, no `//` comments, no backticks, single quotes for strings
  and no double quotes;
- `openUrl` is embedded as a string literal, with `\` and `'` escaped and `%`,
  `"`, backticks and non-ASCII written as `\uXXXX`.

For `npm run dev` on its default port it reads:

```
javascript:(function(){if(location.hostname!=='play.kickbase.com'){alert('Dieses Lesezeichen funktioniert nur auf play.kickbase.com. Bitte dort anmelden und es dann noch einmal starten.');return;}var t=null;try{t=JSON.parse(localStorage.getItem('kickbase.auth')).token;}catch(e){t=null;}if(typeof t!=='string'||!t){alert('Bitte zuerst bei Kickbase anmelden. Danach das Lesezeichen noch einmal starten.');return;}location.href='http://localhost:3011/token-login/open'+'#t='+encodeURIComponent(t);})();
```

The rest of the library:
[`link.ts`](../../src/lib/tokenLogin/link.ts) — `buildOpenUrl` and
`parseTokenHash` (accepts `#t=` with or without the `#`, percent-decodes, and
returns `null` unless the result is three non-empty base64url parts);
[`jwt.ts`](../../src/lib/tokenLogin/jwt.ts) — `readTokenExpiry`, the `exp`
claim in milliseconds, signature unchecked: the server is the judge of the
token, this only reads when it ends.

The tests run the generated string itself — `javascript:` stripped, evaluated
against stubbed `location`, `localStorage` and `alert` — for a good
`kickbase.auth`, the wrong host, a missing key, broken JSON and a missing
token.

## What is untested

- **A live end-to-end run.** Everything is tested against mocks. The real run
  needs a token from play.kickbase.com: `npm run dev`, copy the code from
  `http://localhost:3011/token-login` (it then points at localhost), run it on
  play.kickbase.com.
- **The phone steps.** How Chrome on Android and Safari on iPhone treat
  bookmarklets — that Android only runs one picked from the address bar's
  suggestions, that Safari runs one from the bookmarks list on the current
  page, that both keep a pasted `javascript:` address intact — is what those
  browsers are known to do, and was **not tried on a device**.

## Not in scope

A QR code or a paste box for the token, a draggable bookmarklet link, any
attempt to renew a token session, running Apple's or Google's sign-in inside
litbase, proxy or nginx changes, and carrying a token session to a TV.
