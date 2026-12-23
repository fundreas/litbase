# Login

[← Back to index](../README.md) · Route `/login` ·
[`src/pages/LoginPage.tsx`](../../src/pages/LoginPage.tsx)

One of the public routes, with [Register](register.md) and the
[sign-in with a Kickbase token](token-login.md). Everything else sits behind
`RequireAuth`.

## What happens

1. The user submits email and password.
2. `signIn({ email, password, remember })` posts to `/v4/user/login` — see
   [Authentication](../authentication.md#sign-in).
3. On success the session is persisted and the user is navigated to
   `location.state.from` (where `RequireAuth` bounced them from) or `/`.
4. `/` then resolves to a league — see
   [Routing](../routing-and-layout.md#landing-without-a-league).

The route is wrapped in `RedirectIfAuthenticated`, so a signed-in user
visiting `/login` is sent to `/` instead of seeing the form.

The email field is **pre-filled** from `litbase.lastEmail.v1`, written on the
last successful sign-in or [registration](register.md), so a returning user
only types a password. A *Registrieren* link at the bottom leads to
[Register](register.md).

Under it, always — it needs no proxy route, only Kickbase's web app —
**"Apple- oder Google-Konto? Über Kickbase anmelden"** links to
[`/token-login`](token-login.md): the way in for an account that has no
password because it was created with Apple or Google sign-in.

## Session expired

When the last session ended on its own — `sessionEnd === 'expired'` from
`useAuth()`, see
[Authentication](../authentication.md#when-the-user-gets-signed-out) — a
notice sits above the form in the warning style:
**Deine Sitzung ist abgelaufen.**, and smaller, that a sign-in over the
Kickbase bookmark lasts about 7 days and has to be repeated (with the same
*Über Kickbase anmelden* link), or the form below used instead. It is held in
memory only, so a reload or a deliberate *Abmelden* clears it. The
*Du bleibst angemeldet* panel stays as it was: it describes the email login,
and is still true for it.

## Layout

Centred single column, `max-w-sm`, no app chrome — no header, drawer or
drawer, because there is no league context yet.

```
        lit·base
  Mit deinem Kickbase-Konto anmelden

  E-MAIL
  [ du@example.com              ]

  PASSWORT
  [ ••••••••                 👁 ]

  Du bleibst angemeldet
  Kickbase gibt kein Refresh-Token aus …

  [        Anmelden           ]

     Noch kein Konto? Registrieren
  Apple- oder Google-Konto? Über Kickbase anmelden

  Deine Zugangsdaten gehen an Kickbase.
  litbase reicht sie nur durch und speichert
  sie nirgends außer in deinem Browser.
```

## Fields

**Email** — `type="email"`, `inputMode="email"`, `autoComplete="email"`,
`autoCapitalize="none"`, `autoCorrect="off"`. The last two matter on phones,
where autocapitalising the first letter of an address is a common annoyance.

**Password** — `autoComplete="current-password"` so password managers fill it,
with a trailing eye button toggling `type` between `password` and `text`. The
toggle is a real `<button>` with an `aria-label` that flips between
*Passwort anzeigen* and *Passwort verbergen*.

Both use [`Input`](../../src/components/ui/Input.tsx), whose 16px font size is
what stops iOS Safari zooming the viewport on focus.

**"Du bleibst angemeldet"** — an information panel, not a control. Credentials
are always stored, so there is nothing to toggle; the text states that Kickbase
issues no refresh token, that the session would otherwise die at the ~7-day
expiry, that litbase therefore keeps the credentials in this browser, and that
*Abmelden* deletes them.

This is the one place in the app where a security trade-off is disclosed, so it
is spelled out rather than hidden behind a tooltip. It replaced a checkbox: the
honest default is the one almost everyone wants, and offering a choice implied
the app works acceptably without it.

## States

| State | Rendering |
| ----- | --------- |
| Submitting | `Button` shows a spinner and goes `aria-busy`, driven by `isBusy` from `useAuth()` |
| Wrong credentials (401) | `role="alert"` panel: *E-Mail oder Passwort ist falsch.* |
| Other failure | Same panel with the `ApiError` message — e.g. the network-failure copy |
| Storage blocked | Amber warning: login works but only for this tab |
| Session expired on its own | Amber notice above the form, see [Session expired](#session-expired) |

The 401 case is special-cased to a friendly message rather than passing
through the server's wording, since that is the one failure users will
actually hit.

The storage warning reads `storageAvailable` from
[`lib/storage.ts`](../../src/lib/storage.ts) — true when a write-then-read
probe against `localStorage` succeeded at module load.

## Notes

- `noValidate` on the form: the browser's native bubble UI is inconsistent
  across mobile browsers, and the inline error panel is the single place errors
  appear.
- The footer line is there on purpose. Users are being asked to type third-party
  credentials into something that is not the Kickbase app, so it says where
  they go and that there is no intermediary server.
- The form is uncontrolled by nothing — all four fields are React state. No
  form library.
- **Email and password is not the only way into a Kickbase account, and is
  probably the minority one.** The official app also offers Google, Facebook
  and — on iOS — *Sign in with Apple*. An account created with any of those has
  no password, so this form can only ever return `401` for it, no matter what
  the user types. There is no endpoint litbase could call instead — see
  [Login methods the official app offers](../api/authentication.md#login-methods-the-official-app-offers) —
  but [Über Kickbase anmelden](token-login.md) carries a token over from
  Kickbase's web app. If someone reports "my credentials are right and it
  still fails", this is the first thing to ask about.

## Possible extensions

- Handle Kickbase's MFA fields (`mfacp` appears in the login response but is
  empty for accounts without it — untested).
- **Tell an SSO-only account apart from a wrong password.** Both are `401
  AccessDenied` today, and no authenticated endpoint names the linked provider.
  But `POST /v4/user/forgotpassword` answers `NotFound` for an address Kickbase
  does not know, so the 401 panel could offer a "is this address even
  registered?" check and, on `NotFound`, explain that the account was probably
  created with Google, Facebook or Apple. Careful: a *known* address makes
  Kickbase send that person a password-reset mail, so it needs an explicit tap,
  never an automatic probe. See
  [Authentication](../api/authentication.md#can-an-account-created-with-sso-get-a-password-later).
- Rate-limit feedback: a 429 currently shows the generic
  *"Too many requests"* copy.
