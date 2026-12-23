# Plan: sign in with a Kickbase token, carried over by a bookmarklet

Branch: create `feature/token-login` from the tip of `feature/qr-login` (the
login page's TV link, which this sits next to, only exists there). Never push.

## What this is for

Friends of Andreas have Kickbase accounts that were created with **Apple or
Google sign-in**. They have no Kickbase password, so litbase's login form is
closed to them. This feature lets them in.

litbase cannot run Apple's or Google's sign-in itself: those providers issue
their ID token to a client id that is registered for `play.kickbase.com`, not
for our origin. But Kickbase now has its own web app at
`https://play.kickbase.com`, and after _any_ kind of sign-in there it keeps
the Kickbase bearer token in `localStorage` under the key `kickbase.auth`:

```json
{
  "user": { "id": "…", "name": "…", "email": "…" },
  "token": "<Kickbase JWT>",
  "refreshToken": null,
  "isNewUser": false,
  "isNewlyRegistered": false
}
```

That token is the same kind litbase gets from `/v4/user/login`, and it works
from any origin through our proxy. So the user signs in at play.kickbase.com
however they like, and a **bookmarklet** — a bookmark whose address is a line
of JavaScript — reads the token there and sends the browser to litbase with
the token in the URL fragment. litbase reads it, stores it, and the user is in.

## What was established before this plan (do not re-research)

All of this was checked on 23 Dec 2026 against the live site and API.

- **The token is Kickbase's own.** Apple/Google tokens are used once, as
  `apltkn` / `gotkn` in the body of `/v4/user/login`; the answer carries
  Kickbase's `tkn`, and that is what every later request sends as
  `Authorization: Bearer`.
- **It lives 7 days and cannot be renewed.** It is a JWT whose `exp` claim is
  `iat` + 604800 s. `POST /v4/user/refreshtokens` exists (it answers
  `401 AccessDenied`, not 404) and wants `{ "rtkn": … }`, but
  `/v4/user/login` never returns an `rtkn` — tried with every combination of
  the `ext` and `loy` flags — and the endpoint refuses the JWT itself in every
  form. Kickbase's own web app sends the user back to its login screen when
  the token dies. No other open-source client receives a refresh token either.
- **`GET /v4/user/me` with the token** answers
  `{ "u": { "id", "name", "email", "profile", "uim", … } }` — `profile` is an
  absolute avatar URL, `uim` a CDN-relative path. A dead token gets 401/403.
- **The JWT payload** has `kb.uid`, `kb.name`, `iat`, `nbf`, `exp` (seconds).
- **play.kickbase.com sends no Content-Security-Policy**, neither as a header
  nor as a meta tag (build of 18 Dec 2026), so a bookmarklet runs there.
- **The API's CORS** allows only `https://play.kickbase.com`. Nothing changes
  for us: litbase keeps talking through its proxy, and the proxy needs no
  change for this feature.

## Decisions, made with Andreas — do not reopen

1. **Bookmarklet only.** No paste box, no QR code, no draggable link. The
   instructions page shows the bookmarklet's code to **copy**; the user makes
   a bookmark by hand and pastes the code into its address field.
2. **The same flow on desktop and on the phone.** Nothing carries a session
   from one device to another; each browser runs the bookmarklet itself.
3. **The token travels in the URL fragment** (`#t=…`), never in the query
   string. A fragment is not sent to any server, so it reaches neither nginx's
   access log nor the proxy.
4. **Only the token is stored — no password.** There are now two kinds of
   session:
   - **credential session** (what exists today): email + password are kept,
     and the app renews the token silently by logging in again;
   - **token session** (new): only the token. It cannot be renewed. When it
     expires the app says so and sends the user to the login page, where they
     either run the bookmarklet again or sign in with email and password.
5. **The instructions page is static**: no network, no state beyond "copied".

If one of these turns out to be impossible, stop and say so instead of
choosing a different design.

## Routes

| Route               | Page                  | Guard                                                                                                                          |
| ------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `/token-login`      | `TokenLoginPage`      | none — public, and also reachable while signed in                                                                              |
| `/token-login/open` | `TokenLoginOpenPage`  | none — **not** `RedirectIfAuthenticated`: a signed-in user who runs the bookmarklet must end up in the account the token names |

Both lazy-exported from [src/routes/lazyPages.tsx](src/routes/lazyPages.tsx)
and registered in [src/routes/router.tsx](src/routes/router.tsx) next to
`/tv-login`. nginx already answers any unknown path with `index.html`
([docs/deployment.md](docs/deployment.md)), and a fragment survives that.

## The library — `src/lib/tokenLogin/`

Pure functions, no React, each with a test file beside it — the same shape as
[src/lib/tvLogin/](src/lib/tvLogin/).

### `link.ts`

- `OPEN_PATH = 'token-login/open'`.
- `buildOpenUrl({ origin, base })` → the absolute landing URL **without** a
  fragment, e.g. `https://host/litbase/token-login/open`. `base` is Vite's
  `BASE_URL`; handle the trailing slash the way
  [`buildApproveUrl`](src/lib/tvLogin/link.ts) does.
- `parseTokenHash(hash)` → the token or `null`. Accepts `#t=<token>` (with or
  without the leading `#`), URL-decodes it, and returns `null` unless the
  result looks like a JWT: three non-empty dot-separated base64url parts.

### `jwt.ts`

- `readTokenExpiry(token)` → epoch **milliseconds** from the payload's `exp`
  claim, or `null` if the payload does not decode or has no numeric `exp`.
  base64url, so restore `+` `/` and padding before `atob`; decode as UTF-8.
  The signature is not checked and cannot be — the server is the judge of the
  token; this only reads when it ends.

### `bookmarklet.ts`

- `KICKBASE_WEB_HOST = 'play.kickbase.com'`, `KICKBASE_AUTH_KEY = 'kickbase.auth'`.
- `buildBookmarklet(openUrl)` → one line starting with `javascript:`. What the
  code does when it runs:
  1. If `location.hostname` is not `play.kickbase.com`: `alert` that it has to
     be run on play.kickbase.com, and stop.
  2. Read `localStorage.getItem('kickbase.auth')`, `JSON.parse` it, take
     `.token`. On any failure or an empty token: `alert` that the user has to
     sign in at Kickbase first, and stop.
  3. `location.href = openUrl + '#t=' + encodeURIComponent(token)`.

  Rules for the generated string, because browsers treat a bookmark's address
  as a URL and mangle what does not look like one:
  - a single line, wrapped in an IIFE, no top-level declarations;
  - **ASCII only** — write the German alerts without umlauts
    (`Bitte zuerst bei Kickbase anmelden.`);
  - no `%` character, no `//` comments, no backticks, single quotes for
    strings, no double quotes;
  - `openUrl` is embedded as a string literal — escape `\` and `'` in it.

  Navigate in the same tab (`location.href`), not `window.open`: a pop-up
  blocker cannot interfere, and the back button returns to Kickbase.

Tests: `parseTokenHash` on good, missing, malformed and percent-encoded input;
`readTokenExpiry` on a hand-built JWT, on garbage, on a payload without `exp`;
`buildBookmarklet` — the string obeys every rule above, and **running it**
(strip `javascript:`, evaluate with stubbed `location`, `localStorage` and
`alert`) navigates to the right URL for a valid `kickbase.auth`, and alerts
without navigating on the wrong host, a missing key, broken JSON and a missing
token.

## Auth changes

Read [src/auth/AuthProvider.tsx](src/auth/AuthProvider.tsx),
[src/auth/authStorage.ts](src/auth/authStorage.ts),
[src/auth/authApi.ts](src/auth/authApi.ts) and
[src/api/client.ts](src/api/client.ts) first. Much of what a token session
needs is already there: a session without stored credentials is a state the
code handles (`isRemembered === false`). What is missing is a way in, a clean
way out, and one bug that only shows once such sessions exist.

**No storage schema change.** `StoredSession` stays as it is; a token session
is simply a stored session with no stored credentials.

### 1. A way in — `signInWithToken`

`authApi.ts`: `sessionFromToken(token): Promise<StoredSession>`

- `readTokenExpiry(token)`; `null` → throw an error the page can show as "kein
  gültiges Token". Already expired → throw the "abgelaufen" error without a
  request.
- `GET /v4/user/me` with `Authorization: Bearer <token>` set **explicitly**
  and `meta: { skipAuth: true }`, so the interceptor neither attaches the
  token of a session that may still be active nor tries to "renew" that
  session when this request fails.
- Build the session from `u` with the existing `toSession` mapping
  (`avatar: u.profile ?? u.uim`), `expiresAt` from the JWT. Add a
  `UserMeResponse` type to [src/api/types.ts](src/api/types.ts) if none fits.

`AuthContextValue` gains `signInWithToken(token: string): Promise<void>`.
In the provider it:

- sets `isBusy` like `signIn`;
- on success, if there is a current session — **any** current session, also
  one for the same user — first does what `signOut` does (clear session,
  credentials, cached queries; clear the last league only if the user id
  differs), because a previous account's stored password would otherwise
  "renew" the new session into the old account;
- does **not** save credentials and does **not** call `saveLastEmail` (there
  is no password to go with that address);
- sets `isRemembered` to `false` and applies the session.

### 2. A way out that says why — `sessionEnd`

Today a session that cannot be renewed is dropped by a bare `signOut()`, and
the user lands on the login form with no explanation. Add to the context:

```ts
/** Why the last session ended on its own; `null` after a deliberate sign-out or a sign-in. */
sessionEnd: 'expired' | null
```

Held in React state (not persisted). Set to `'expired'` wherever a session
**without credentials** ends because its token is dead:

- at hydration — the `useState` initializer that today clears an expired
  session with no credentials;
- on wake (`visibilitychange` / `online`) — the existing `onWake` branch;
- on a **new timer**: today `check()` returns early for `!isRemembered`, so an
  open tab only notices at the next request. Schedule a timeout for the
  moment `isExpired(expiresAt)` turns true and end the session then;
- when a request proves the token dead — see 3.

Reset to `null` by `signIn`, `signUp`, `signInWithToken` and by the user's own
`signOut`. Give the "ended by expiry" path its own small function
(`expireSession`) that does the `signOut` cleanup and then sets the reason, so
the user-facing `signOut` stays the one that clears it.

A credential session whose renewal the server rejects permanently (the
password was changed) may set the same reason — the login page's notice is
true for it too. Keep its existing behaviour otherwise.

### 3. A 403 must not end a token session by itself

[client.ts](src/api/client.ts) treats every 403 as "the token is no good" and
calls the reauth handler. For a credential session that costs one extra login.
For a token session, `renewSession` finds no credentials and signs out — so a
403 that only means "you may not see this league resource" would **log the
user out**. That was unreachable while every session had credentials.

In `renewSession`, when there are no stored credentials:

- if the token is past its expiry → `expireSession()`, return `null`;
- otherwise **probe** `GET /v4/user/me` once (with
  `meta: { retriedAfterReauth: true }` so its own failure cannot recurse into
  the handler):
  - it answers 2xx → the token is fine and the 403 was about the resource:
    keep the session, return `null` (the original request fails as an
    ordinary error);
  - it answers 401/403 → `expireSession()`, return `null`;
  - network error or 5xx → keep the session, return `null`.

Keep the existing in-flight de-duplication so a burst of 403s makes one probe.

### 4. What the user sees

- [UserMenu.tsx](src/components/layout/UserMenu.tsx) line ~146 shows
  `Sitzung bis …` and appends `· wird automatisch erneuert` for remembered
  sessions. For a token session append `· danach neu anmelden` instead.
- [TvLoginApprovePage.tsx](src/pages/TvLoginApprovePage.tsx) already handles
  `loadCredentials() === null`. Read the message it shows and make sure it is
  true for a token session (a phone signed in by token has no password to hand
  to the TV); reword if it assumes something else.

## The instructions page — `src/pages/TokenLoginPage.tsx`

Static. German, in the tone and layout of
[LoginPage.tsx](src/pages/LoginPage.tsx) (same centred column, same wordmark),
using the existing `Button` and plain markup. Contents, in this order:

1. **Heading and one sentence**: for Kickbase accounts with Apple or Google
   sign-in, which have no password for the normal login.
2. **The code**: the bookmarklet from
   `buildBookmarklet(buildOpenUrl({ origin: window.location.origin, base: import.meta.env.BASE_URL }))`
   in a read-only, monospaced, horizontally scrolling single-line box (do not
   wrap it — see the "keep scroll rows scrolling" rule this project follows),
   with a **Kopieren** button. `navigator.clipboard.writeText`, and where that
   is missing or rejects, select the box's text and say "Text markiert — bitte
   kopieren". The button confirms with "Kopiert".
   Do **not** render the code as an `<a href="javascript:…">`: React refuses
   such URLs, and a drag link is out of scope.
3. **Once: create the bookmark** — three short variants, as a small switch or
   three blocks:
   - **Computer**: add any bookmark, edit it, name it `litbase`, replace its
     address with the copied code.
   - **Android (Chrome)**: bookmark any page, open Lesezeichen, edit it, name
     it `litbase`, paste the code as the URL.
   - **iPhone (Safari)**: add any page as a bookmark, edit it in the
     bookmarks list, paste the code as the address.
4. **Every time: sign in**
   1. Open `play.kickbase.com` (a real link, new tab) and sign in.
   2. Run the bookmark **on that page**: on a computer, click it; in Chrome
      on Android, type `litbase` into the address bar and tap the bookmark
      suggestion (opening it from the bookmarks list does not run it on the
      current page); in Safari on iPhone, tap it in the bookmarks list.
   3. litbase opens, signed in.
5. **What to know** — short, plain:
   - the session lasts about 7 days (as long as Kickbase's token); then run
     the bookmark again — litbase stores no password this way and cannot
     renew it;
   - the token is the key to the account for those days: the link the
     bookmark opens must not be shared, and the code only works on
     play.kickbase.com.
6. **Back to the login** link.

The mobile steps in 3 and 4 come from how those browsers are known to treat
bookmarklets and **could not be tried on a device** while planning. Write
them as above, and list them in the final report as the part Andreas has to
try on his phone.

## The landing page — `src/pages/TokenLoginOpenPage.tsx`

The order matters here, because the token is in the address bar:

1. **Capture during the first render**: read `window.location.hash` in a
   `useState` initializer and run `parseTokenHash` on it. Not in an effect —
   under StrictMode effects run twice, and the second run must not find the
   fragment already gone and conclude there was none.
2. **Strip it at once**: in the first effect, before any request,
   `window.history.replaceState(window.history.state, '', pathname + search)`
   — the token leaves the address bar and the history entry. Keep
   `history.state` as it was; react-router stores its own key there.
3. **Sign in exactly once**: guard with a ref so StrictMode's second effect
   run does not start a second `signInWithToken`.
4. **Then** `navigate('/', { replace: true })`, so going back does not return
   to this page.

States, each a short German message in the login page's layout:

| State                         | Shown                                                                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| working                       | a spinner, "Anmeldung läuft …"                                                                                                    |
| no / malformed token in URL   | "Hier fehlt das Token." + link to `/token-login` (how to use the bookmark) and to `/login`                                        |
| token expired or refused      | "Dieses Token ist abgelaufen oder ungültig. Melde dich bei Kickbase neu an und starte das Lesezeichen noch einmal." + both links  |
| network error / Kickbase down | the error, and a **Erneut versuchen** button — the token is still held in component state, so the retry needs no new bookmark run |

Never log the token, never put it in an error message, never write it to
storage before `/v4/user/me` has accepted it.

## The login page

[LoginPage.tsx](src/pages/LoginPage.tsx):

- Below the "Am Fernseher?" line, a line that is **always** shown (it depends
  on no proxy route): `Apple- oder Google-Konto?` + link
  `Über Kickbase anmelden` → `/token-login`.
- When `sessionEnd === 'expired'`, a notice above the form in the existing
  warning style: `Deine Sitzung ist abgelaufen.` and, smaller, that a sign-in
  over the Kickbase bookmark lasts about 7 days and has to be repeated — with
  the same link — or the form below used instead.

The existing "Du bleibst angemeldet" paragraph stays: it describes the email
login and is still true for it.

## Not in scope

- A QR code, a paste box for the `kickbase.auth` object, a draggable
  bookmarklet link.
- Refresh tokens, or any attempt to renew a token session.
- Running Apple's or Google's sign-in inside litbase.
- Any proxy or nginx change.
- Carrying a token session to the TV.

## Tests

Follow [src/pages/TvLoginPage.test.tsx](src/pages/TvLoginPage.test.tsx) for
page tests (jsdom, `createRoot`, `MemoryRouter`, `StrictMode`, mocked
`useAuth`).

- `src/lib/tokenLogin/*.test.ts` — as listed under each file above.
- `TokenLoginOpenPage.test.tsx`, under StrictMode: with `#t=<jwt>` it calls
  `signInWithToken` **once** with the token, the fragment is gone from
  `window.location` before that call resolves, and it navigates to `/`; with
  no fragment it shows the missing-token state and calls nothing; a rejected
  sign-in shows the expired state; a network error shows retry, and retry
  calls `signInWithToken` again with the same token.
- `TokenLoginPage.test.tsx`: the box holds a string starting with
  `javascript:` that contains the landing URL for the test's origin and base;
  the copy button writes exactly that string to a stubbed clipboard.
- Auth: there are no tests for `AuthProvider` today. Add
  `src/auth/AuthProvider.test.tsx` covering the new behaviour only —
  `signInWithToken` stores a session and no credentials, and removes a
  previous account's credentials; an expired token session at hydration
  yields no session and `sessionEnd === 'expired'`; a 403 with a healthy
  `/v4/user/me` probe keeps the session; a 403 with a failing probe ends it
  with `'expired'`; a credential session still renews by logging in.

## Docs

- **New** `docs/pages/token-login.md` — both routes, the flow, the fragment
  and why, the bookmarklet's rules, the states, what is unverified on phones.
- [docs/authentication.md](docs/authentication.md) — the two kinds of
  session, how each ends, `sessionEnd`, the probe on 403. **Correct the claim
  that there is no refresh endpoint**: `/v4/user/refreshtokens` exists, but
  login issues no `rtkn`, so nothing can call it — give the findings from
  "What was established" above. Fix the same claim in the header comment of
  [src/auth/authStorage.ts](src/auth/authStorage.ts).
- [docs/api/authentication.md](docs/api/authentication.md) — add what the
  Kickbase web app taught us: the `apltkn` / `gotkn` / `fbtkn` login bodies,
  the `ext` and `loy` flags making no difference to the response,
  `refreshtokens` and its 401, the `kkstrauth` cookie that login sets and the
  web app never sends, the missing CSP on play.kickbase.com, and
  `kickbase.auth` as the web app's storage key.
- [docs/pages/login.md](docs/pages/login.md) — the new link and the notice.
- [docs/README.md](docs/README.md) and
  [docs/routing-and-layout.md](docs/routing-and-layout.md) — the two routes.

## Verifying it

`npm run check` must pass (typecheck, oxlint, prettier over **all** files,
vitest); the Pages deploy gates on it.

A real end-to-end run needs a live token from play.kickbase.com and is
Andreas's to do: `npm run dev`, copy the bookmarklet from
`http://localhost:5173/token-login` (it then points at localhost), run it on
play.kickbase.com. Do not sign in as Andreas and do not ask for his password.
Say in the final report that this run, and the phone steps, are untested.

## Finishing

Commit on `feature/token-login` in the style of this repo's history (German,
lower case, one long descriptive subject line), staging only the files this
work touched. Do not push. Delete this plan file only if Andreas asks.
