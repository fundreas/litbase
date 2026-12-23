# Authentication

[← Back to index](README.md)

## The constraint that shapes everything

Kickbase v4 issues **one bearer token and no refresh token**.

`POST /v4/user/login` returns:

| Field | Meaning |
| ----- | ------- |
| `tkn` | The bearer token |
| `tknex` | Its expiry, ISO 8601 — roughly 7 days out |
| `chttkn` | A separate Firebase chat token, ~1 h lifetime |
| `u` | The user (id, name, email, avatar) |
| `srvl` | The user's leagues |

The token is a JWT whose `exp` claim is `iat` + 604800 s: **7 days**, to the
second. Its payload also carries `kb.uid`, `kb.name` and `nbf`.

There **is** a refresh endpoint, and nothing can call it.
`POST /v4/user/refreshtokens` is live — it answers `401 AccessDenied`, not
`404` — and wants `{ "rtkn": … }`. But `/v4/user/login` never returns an
`rtkn`: tried with every combination of the `ext` and `loy` flags, checked on
23 Dec 2026. The endpoint refuses the bearer JWT itself in every form, and no
other open-source client receives a refresh token either. Kickbase's own web
app, play.kickbase.com, does not renew: when its token dies it sends the user
back to its login screen. The paths a guess would try first are plain `404`:

```
/v4/user/refresh        404
/v4/user/refreshtoken   404
/v4/user/token          404
/v4/user/refreshtokens  401  — live, but needs an rtkn no login hands out
```

(`/v4/chat/refreshtoken` *does* return 200, but it only refreshes `chttkn`,
the chat token — not the bearer token the API is authenticated with.)

So "refreshing" can only mean **re-posting the credentials to
`/v4/user/login`**. Everything below follows from that single fact — and so
does the second kind of session, which has no credentials to re-post.

## Two tiers of persistence

| Tier | Stored | Covers |
| ---- | ------ | ------ |
| 1 | Token + expiry | Closing and reopening the page, for ~7 days |
| 2 | Credentials | Silent renewal past the 7-day expiry |

**Both tiers are always on.** Tier 2 means a password sits in `localStorage`,
which is a real trade-off — but the alternative is a session that simply stops
working after a week with no way to renew it, in an app people open weekly. So
neither form offers a toggle; both state plainly what is stored and that
*Abmelden* clears it.

Earlier versions made tier 2 an opt-in checkbox ("Angemeldet bleiben"). It was
removed because the honest default is the one almost everyone wants, and a
checkbox implies the app works acceptably without it.

## Two kinds of session

| Kind | How it starts | Stored | Renewed | Ends |
| ---- | ------------- | ------ | ------- | ---- |
| **Credential session** | Email and password: `signIn`, `signUp` | Token + credentials (both tiers) | Silently, by logging in again | *Abmelden*, or a renewal the server refuses for good (the password was changed) |
| **Token session** | A token carried over from play.kickbase.com: `signInWithToken`, see [Sign-in with a Kickbase token](pages/token-login.md) | Token only (tier 1) | **Never** — there is nothing to renew with | *Abmelden*, or its token's expiry, ~7 days after the sign-in at Kickbase |

The token session exists for accounts created with **Apple or Google
sign-in**, which have no password for the login form. litbase cannot run
those providers' sign-in itself — their ID tokens are issued to a client id
registered for play.kickbase.com — but Kickbase's web app keeps its own bearer
token in `localStorage`, and a bookmarklet carries it over.

There is no storage schema change and no flag: a token session is a stored
session **with no stored credentials**, which `isRemembered === false` already
described. `StoredSession` is the same either way.

The obfuscation applied to the stored password (a byte-wise XOR, then base64,
in [`authStorage.ts`](../src/auth/authStorage.ts)) is deliberately **not**
called encryption. A browser can keep no secret from script running on its own
origin. It only stops the password being readable at a glance in devtools.

## Sign-in

[`authApi.ts`](../src/auth/authApi.ts) posts:

```json
{ "em": "…", "pass": "…", "loy": false, "rep": {} }
```

marked `anonymousRequest` so the interceptor **skips** the `Authorization`
header — a stale token on the login call makes Kickbase reject it.

The response is flattened to a `StoredSession`:

```ts
{
  token: data.tkn,
  expiresAt: Date.parse(data.tknex),  // NaN → now + 6 days
  user: { id, name, email, avatar: data.u.profile ?? data.u.uim },
}
```

The `NaN` fallback matters: an unparseable expiry would otherwise be treated
as `0` and lock the user out immediately.

## Sign-up

`POST /v4/user/register` **creates the account outright — there is no
confirmation email to click.** This was established by probing, not assumed;
the published documentation is silent on it. See
[Register](pages/register.md#what-the-api-actually-does) for the evidence.

**The register response already carries a usable `tkn` and `tknex`** — same
~7-day expiry as login. So registration is a single request: `signUp` adopts
that token directly, no follow-up login, and the user goes straight to
`/leagues` without the login form ever appearing.

`signUp` and `signIn` behave identically here: neither takes a `remember`
flag, and both always store the credentials. See
[Two tiers of persistence](#two-tiers-of-persistence).

`register()` keeps a fallback to `login()` for an empty `tkn`. It does not run
today; it exists so a future API change degrades into an extra round trip
rather than a session holding an empty token.

Two extra details, both handled: the register response has **no `srvl`**, and
signing up **clears any remembered league id**, so a new account cannot
inherit a previous user's league. `adoptSession` does the same whenever the
signed-in user id changes.

## Sign-in with a token

`signInWithToken(token)` → [`sessionFromToken`](../src/auth/authApi.ts):

1. `readTokenExpiry` reads the JWT's `exp` (the signature is not checked and
   cannot be — the server is the judge). No readable `exp` →
   `TokenSessionError('invalid')`; already past it →
   `TokenSessionError('expired')`, without a request.
2. `GET /v4/user/me` with `Authorization: Bearer <token>` set **explicitly**
   and `meta: { skipAuth: true }`: the interceptor neither attaches the token
   of a session that may still be active nor tries to "renew" that session
   when this request fails. A dead token gets 401/403 → `ApiError`.
3. The session is built from `u` with the same mapping as login
   (`avatar: u.profile ?? u.uim`), `expiresAt` from the JWT.

Then, in the provider: if **any** session is current — also one for the same
account — it ends first, as on sign-out (session, credentials, cached
queries; the last league only if the user id differs). A previous account's
stored password would otherwise "renew" the new session straight back into
the old account. Credentials are cleared even without a session, nothing is
saved, `saveLastEmail` is not called (there is no password to go with that
address), and `isRemembered` becomes `false`.

## How the token reaches requests

[`AuthProvider`](../src/auth/AuthProvider.tsx) pushes two functions into the
axios module at mount, keeping [`client.ts`](../src/api/client.ts) free of
React:

```ts
setTokenProvider(() => sessionRef.current?.token ?? null)
setReauthHandler(renewSession)
```

The token is read from a **ref, not from state**. The request interceptor runs
outside React's render cycle, so a closure over state would go stale. Every
path that changes the session (`applySession`, `endSession`) writes the ref
*before* calling `setSession`, which is why the ref never needs re-syncing
during render. `renewSession` reads the same ref to know which session it is
working for, and drops an answer that arrives after another sign-in.

## Hydration

The session is read from storage in the `useState` initializer — synchronously,
during the first render. A returning user therefore never sees a login flash,
and `RequireAuth` needs no "checking…" state.

One decision at hydration: a token that is *already* expired is only kept if
credentials exist to replace it. Otherwise the session is cleared on the spot,
and `sessionEnd` starts as `'expired'` so the login page can say why.

## Renewal, two paths

### Proactive

A timer fires **12 hours before expiry** (`REFRESH_LEAD_MS`). If the token is
already inside that window at mount, renewal runs immediately instead of
scheduling.

The same check re-runs on `visibilitychange` and `online`, which is what
matters on a phone — the tab sits backgrounded for days, and a timer that was
never going to fire is useless.

Without stored credentials — a token session — there is nothing to renew
with, so the same effect arms a different timer: one that fires the moment
`isExpired(expiresAt)` turns true and ends the session with
`sessionEnd = 'expired'`. An open tab therefore notices without waiting for
its next request; a tab coming back from the background catches it in
`onWake`.

### Reactive

**Kickbase answers `403` — not `401` — for a missing, invalid or expired
token.** `401` is used only for rejected login credentials. This was verified
directly: no header, a malformed token, an empty bearer and an expired-shaped
JWT all return `403`, while a valid token returns `200`.

That distinction matters, because a renewal path listening for `401` would
never fire.

```
403 (or 401) ─┬─ already retried?          → throw ApiError
              ├─ request carried no token? → throw ApiError
              └─ reauthHandler()
                   ├─ fresh token → stamp retriedAfterReauth, retry request
                   └─ null        → throw ApiError
```

A genuine permission `403` — a resource the account may not see — costs a
credential session one wasted renewal. That is an accepted trade-off: the
retry is capped at one and concurrent renewals are de-duplicated, so the worst
case is a single extra login call.

### A 403 does not end a token session by itself

A token session has no credentials, so the same `403` would have nothing to
renew with — and before token sessions existed, "no credentials" meant
"sign out". With token sessions that would log a user out over a `403` that
only means *you may not see this league resource*. So `renewSession`, finding
no credentials:

| Check | Then |
| ----- | ---- |
| Token past its expiry | `expireSession()`, return `null` |
| Probe `GET /v4/user/me` (with `retriedAfterReauth`, so its own failure cannot recurse) answers 2xx | The token is fine, the 403 was about the resource: keep the session, return `null` — the original request fails as an ordinary error |
| Probe answers 401/403 | `expireSession()`, return `null` |
| Probe hits a network error or a 5xx | Keep the session, return `null` |

The probe goes through `renewalInFlight` like a renewal, so a burst of 403s
makes one probe.

Two guards:

- **`retriedAfterReauth`** is stamped onto the request config, so a request
  retries at most once. No infinite loop if the new token is also rejected.
- **`renewalInFlight`** holds the in-flight promise in `AuthProvider`, so ten
  queries failing simultaneously produce **one** login call, not ten.

`isExpired()` also applies a 60 s skew, treating a token as dead slightly
early rather than racing the server clock.

## When the user gets signed out

| Situation | Result |
| --------- | ------ |
| 403 on an authenticated request, no stored credentials | Probe `/v4/user/me` — see [above](#a-403-does-not-end-a-token-session-by-itself); `expireSession()` only if the token is refused |
| Renewal rejected 4xx (password changed, account disabled) | `expireSession()` — it will never start working |
| Renewal fails on network or 5xx | Session **kept**; a Kickbase outage should not cost the session |
| Token session reaches its expiry, tab open | `expireSession()`, by timer |
| Tab refocused with a dead token and no credentials | `expireSession()` |
| Expired token, no credentials, at page load | Session dropped at hydration, `sessionEnd = 'expired'` |
| A token sign-in while a session is current | That session ends first, as on sign-out |
| User picks *Abmelden* | `signOut()` |

Both ways out share `endSession()`, which clears the token, the credentials,
the remembered league, **and** calls `queryClient.clear()` — so one account's
cached data can never be shown under the next.

**`sessionEnd`** tells them apart. `expireSession()` sets it to `'expired'`;
`signOut()`, `signIn`, `signUp` and `signInWithToken` reset it to `null`. It
lives in React state only, not in storage: it is there for the
[login page](pages/login.md) to show *Deine Sitzung ist abgelaufen* on the
screen the user lands on, and a reload is a fresh start.

## Storage

Four keys, all written through
[`lib/storage.ts`](../src/lib/storage.ts), a `localStorage` wrapper that never
throws. Safari in private mode and storage-blocking browser settings both
throw on plain access, which would otherwise kill the app at startup. Every
read returns `null` on failure; a `storageAvailable` flag lets the login form
warn about it.

| Key | Contents | Written | Cleared on sign-out |
| --- | -------- | ------- | ------------------- |
| `litbase.session.v1` | token, `expiresAt`, user | Always | Yes |
| `litbase.credentials.v1` | email + obfuscated password | On email sign-in and sign-up; never for a token session | Yes |
| `litbase.lastLeagueId.v1` | Active league, for `/` | On every league mount | Yes |
| `litbase.lastEmail.v1` | Email only, no password | On sign-in and sign-up | **No** |

Both sign-in and sign-up always write `credentials`; a token sign-in removes
them.

`lastEmail` deliberately survives sign-out — its whole purpose is to pre-fill
the login form on the *next* sign-in, so clearing it would defeat the point. It
holds no secret.

Session shape is validated on read; anything malformed is discarded rather
than trusted.

## Context surface

```ts
const {
  user,             // StoredUser | null
  isAuthenticated,
  isBusy,           // a sign-in or renewal is in flight
  expiresAt,        // epoch ms, or null
  isRemembered,     // credentials are stored — false for a token session
  sessionEnd,       // 'expired' | null — why the last session ended on its own
  signIn,           // ({ email, password }) => Promise<void>
  signUp,           // ({ email, username, password }) => Promise<void>
  signInWithToken,  // (token) => Promise<void>
  signOut,
} = useAuth()
```

[`useAuth()`](../src/auth/useAuth.ts) throws outside the provider. The context
object, the provider and the hook live in three separate files so Fast Refresh
stays happy.

`AuthProvider` **must** render inside `QueryClientProvider`, because signing
out clears the cache.

## Known gaps

**A failed renewal is not retried on a schedule.** If renewal fails with a 5xx
while online, the timer effect's dependencies have not changed, so no new timer
is armed. Recovery happens on the next focus or `online` event — fine in
practice on mobile, but a continuously-open desktop tab could sit unrenewed
until a request 403s and the reactive path takes over.

**The password is recoverable from `localStorage`.** See the note on
obfuscation above. Since tier 2 is no longer optional, the only way to avoid
this is to drop credential storage entirely and accept a login prompt every
~7 days.

**`isBusy` is shared** between interactive sign-in and background renewal. It
currently only drives the login button's spinner, where no background renewal
can be running, so there is no visible conflict — but a future consumer should
not assume it means "the user is signing in".

**`chttkn` is parsed but unused.** Nothing needs chat.
