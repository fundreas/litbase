# Infrastructure

[← Back to index](README.md)

## Stack

| Concern | Choice | Why |
| ------- | ------ | --- |
| Build | Vite 8 (rolldown) | Fast dev server, native TS, `--host` for phone testing |
| UI | React 19 | — |
| Language | TypeScript 6, strict | `noUncheckedIndexedAccess` and `verbatimModuleSyntax` on |
| Routing | react-router 7 (library mode) | `createBrowserRouter`, no framework layer |
| Server state | TanStack Query 5 | Caching, retries, focus refetch — see [API layer](api-layer.md) |
| HTTP | axios | Interceptors are what the auth layer hooks into |
| Styling | Tailwind CSS v4 | CSS-first config, no `tailwind.config.js` |
| Components | Radix primitives | Drawer, dropdown and avatar behaviour that is easy to get wrong by hand |
| Icons | lucide-react | Tree-shakeable, one icon per chunk |
| Card export | modern-screenshot | DOM → PNG for the [Dritte Halbzeit's share button](pages/dritte-halbzeit.md#teilen); lazily imported, its own 24 kB chunk |
| Lint | oxlint | Ships with the Vite template, fast |
| Format | Prettier + `prettier-plugin-tailwindcss` | Also sorts class lists |

There is deliberately **no state management library**. Server data is
TanStack Query's job; the only client state that outlives a route is the
session and the active league, both plain contexts.

Node is pinned to 22 in [`.nvmrc`](../.nvmrc) and declared in
`package.json` `engines`.

## Project layout

```
src/
├── api/                 everything that talks to Kickbase
│   ├── client.ts        the one axios instance + interceptors
│   ├── endpoints.ts     every API path, in one place
│   ├── types.ts         raw wire DTOs, abbreviated keys documented
│   ├── models.ts        readable domain models the UI consumes
│   ├── queryKeys.ts     hierarchical key factory
│   ├── queryClient.ts   cache and retry defaults
│   ├── errors.ts        ApiError — normalised failures
│   ├── cdn.ts           image path → URL
│   └── hooks/           one useQuery hook per resource
├── auth/                session, persistence, renewal, route guard
├── league/              the active league (from the URL) on context
├── preferences/         theme and the reader's own settings, on context
├── components/
│   ├── layout/          AppShell, Header, NavDrawer, LeagueSwitcher, …
│   └── ui/              Button, Input, Avatar, Drawer, DropdownMenu, …
├── pages/               one file per screen
├── routes/              route table + lazy page imports
└── lib/                 cn, formatters, env, safe localStorage
```

The dependency direction is one-way: `pages` → `components` + `api/hooks` →
`api/client` → `lib`. Nothing in `api/` imports React, which is what keeps the
axios module free of circular imports with the auth layer.

## Configuration

[`src/lib/env.ts`](../src/lib/env.ts) is the only place that reads
`import.meta.env`. It trims trailing slashes and supplies defaults, so the app
runs with no `.env` file at all.

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `VITE_API_BASE_URL` | `https://api.kickbase.com` | REST base |
| `VITE_CDN_BASE_URL` | `https://kickbase.b-cdn.net` | Image CDN |
| `VITE_CDN_EXPORT_BASE_URL` | **derived** from a `/kb-api` API URL, a secret in production — see below | Where the [Dritte Halbzeit's share button](pages/dritte-halbzeit.md#teilen) fetches faces for the PNG |
| `VITE_FORECAST_BASE_URL` | `https://fundreas.github.io/litbase-foresight` | [Market-value forecast](pages/player-detail.md#the-forecast-on-top) — not Kickbase |
| `VITE_POINTCAST_BASE_URL` | `https://fundreas.github.io/litbase-pointcast` | [pointcast](pointcast.md) — expected points **and** the player rankings. Not Kickbase |
| `VITE_LIGAINSIDER_BASE_URL` | **unset** — see below | The proxy in front of [ligainsider.de](ligainsider.md), which the player and club **news pages** read their HTML through. Not Kickbase, and not derived |
| `VITE_USE_DEV_PROXY` | unset | Route API traffic through the Vite dev server |

**The browser cannot call Kickbase directly any more.** The API reflected
`Access-Control-Allow-Origin` for any origin until autumn 2026 and now sends
no CORS headers at all, so `VITE_API_BASE_URL` has to point at a proxy that
forwards to `api.kickbase.com` and does send them. The default is kept for
tooling that is not a browser. The value is set differently per context:

| Context | Where the URL lives |
| ------- | ------------------- |
| `npm run dev` | `.env.development` in the repo root — **not checked in**, see below |
| GitHub Pages deploy | The repository secret `VITE_API_BASE_URL`, read by [`deploy-pages.yml`](../.github/workflows/deploy-pages.yml) at build time |
| Docker image | The `VITE_API_BASE_URL` build arg — see [Building and deploying](deployment.md) |

Vite inlines the value into the bundle, so every one of these is a
**build-time** setting; nothing at serve time can change it.

`.env.development` holds one line, `VITE_API_BASE_URL=https://<your-proxy>/kb-api`,
and Vite loads it only for `npm run dev` and `npm run dev:host` — never for
`vite build`. `npm run dev:live` runs in mode `live` and reads `.env.live`
instead; a `.env.local` is read in every mode including a local build. All of
them are gitignored by the `.env.*` pattern; the production proxy URL is not
public and stays out of the repository.
[`example.env-development`](../example.env-development) is the committed
template to copy — it names the local proxy container,
`http://localhost:3018/kb-api` — and [`.env.example`](../.env.example) the one
for the remaining, optional variables.

The proxy is [`openresty/nginx.conf`](../openresty/nginx.conf): OpenResty
forwarding `/kb-api/*` to `api.kickbase.com` with the prefix stripped (and
`/kb-cdn/*` to the image CDN, see below — every other path is a 404),
answering the CORS preflight itself (GET,
POST, DELETE; the four request headers the axios instance sets) and adding
`Access-Control-Allow-Origin` with `always`, so Kickbase's 401 and 403 reach
the app rather than surfacing as a network error. The allowed origins are a
`map` at the top of the file. [`scripts/run-proxy`](../scripts/run-proxy) runs
the same config in the official OpenResty image on `localhost:3018`, with
`--check` to validate it and `--probe` to curl it as a browser would — so
`VITE_API_BASE_URL=http://localhost:3018/kb-api` makes development go through a
local copy of production's hop.

The Vite dev-server proxy (`VITE_USE_DEV_PROXY=true` with
`VITE_API_BASE_URL=/kb-api`, wired in [`vite.config.ts`](../vite.config.ts))
remains as an alternative when no container is at hand. It forwards `/kb-api`
only — a card exported while it is in use falls back to initials.

### The CDN goes through the proxy too, for one caller

`kickbase.b-cdn.net` sends **no `Access-Control-Allow-Origin` either** —
verified 2026-12-04 against a real crest: `HTTP 200`, `image/png`, no CORS
header of any kind. That costs nothing while a portrait is merely displayed,
because an `<img>` needs no permission, and it is fatal the moment the
[Dritte Halbzeit turns a card into a PNG](pages/dritte-halbzeit.md#teilen): the
`fetch` is refused and an image drawn from it taints the canvas so it cannot be
read back.

So the same proxy answers a second prefix, **`/kb-cdn/`**, forwarding to the
CDN with the same CORS treatment as `/kb-api/` and the opposite caching —
`public, max-age=2592000, immutable`, because those paths are content-hashed
and a URL that answered once answers the same bytes for ever. It takes `GET`
and `HEAD` and nothing else, and strips `Authorization` and `Cookie` on the way
out, since nothing on the CDN is per-user. `scripts/run-proxy --probe` covers
it: the CDN direct (to show the missing header), through the proxy, the
preflight, a rejected write, and an unknown origin.

**Only the export uses it.** On screen every avatar still loads straight from
the CDN, so this route carries a dozen images per shared card rather than every
face of every session.

`VITE_CDN_EXPORT_BASE_URL` is **derived where it can be**: a
`VITE_API_BASE_URL` ending in `/kb-api` means the CDN proxy is its sibling
`/kb-cdn` on the same host, which is true of the local proxy container. The
production proxy has the same `/kb-cdn/` route but answers the API on `/api`,
so nothing can be derived there and the Pages deploy sets the variable from
the repository secret of the same name, read by
[`deploy-pages.yml`](../.github/workflows/deploy-pages.yml). With neither — the
defaults, or an API URL that is not behind the proxy — it falls back to the CDN itself, where
the export's fetches fail and every face is drawn as initials rather than the
card failing to render. See
[`resolveCdnExportBaseUrl`](../src/lib/env.ts).

### ligainsider goes through the proxy as well

[ligainsider.de](ligainsider.md) sends no CORS header on anything, so its news
pages — a player's page, a club's `verein/news/` — can only be read as HTML
through a hop of our own. Locally that is a third prefix on the same
container, **`/li-web/`**, forwarding to `https://www.ligainsider.de/` with the
prefix stripped: `GET` and `HEAD` only, `Authorization` and `Cookie` removed on
the way out, `Set-Cookie` on the way back, and ligainsider's redirects (a
missing trailing slash) rewritten so they stay inside the prefix.
`scripts/run-proxy --probe` covers it.

In production the same route is a host of its own rather than a prefix, so the
base URL is a **variable, not derived** — unlike the CDN prefix above, which is
a sibling of the API's on the same machine. Set it per context exactly as
`VITE_API_BASE_URL` is:

| Context | Where the URL lives |
| ------- | ------------------- |
| `npm run dev` | `VITE_LIGAINSIDER_BASE_URL=http://localhost:3018/li-web` in `.env.development` (see [`example.env-development`](../example.env-development)) |
| GitHub Pages deploy | The repository secret `VITE_LIGAINSIDER_BASE_URL`, read by [`deploy-pages.yml`](../.github/workflows/deploy-pages.yml) at build time |

**It has no default, and that is the feature switch.** With the variable unset
there is nothing that could read ligainsider from a browser, so the app shows no
news pages at all and the LigaInsider row at the foot of the player and club
pages links out to ligainsider.de in a new tab, as it did before the proxy
existed. A default pointing at the site itself would be a fetch the browser is
guaranteed to refuse. See [ligainsider](ligainsider.md#the-variable-is-the-switch).

## Styling and design tokens

Tailwind v4 is configured in CSS, not JavaScript. All tokens live in an
`@theme` block in [`src/index.css`](../src/index.css), which means Tailwind
generates utilities for them automatically — `bg-surface`, `text-muted`,
`border-line`, `rounded-card` all work with no config file.

| Token group | Names |
| ----------- | ----- |
| Surfaces | `canvas`, `surface`, `surface-2`, `line` |
| Text | `ink`, `muted`, `faint` |
| Accent | `accent`, `accent-ink` |
| Semantic | `positive`, `negative`, `warning` |
| Shape | `radius-card`, `shadow-raise` |

Colours are authored in `oklch` so lightness steps are perceptually even. The
palette in `@theme` is the dark one — a dark slate base with a lime accent —
and it is what the app paints unless the reader has asked for something else.

Two things worth knowing:

- **Animations are keyframes, not transitions.** Radix toggles a `data-state`
  attribute, and a CSS transition cannot animate an element that mounts
  already-open. The `--animate-*` tokens and their `@keyframes` are defined in
  the same `@theme` block, used as `data-[state=open]:animate-slide-in-left`.
- **`prefers-reduced-motion` is honoured globally** by collapsing all
  animation and transition durations.

Custom utilities: `nums` (tabular figures for money and points),
`no-scrollbar`, `pt-safe` and `pb-safe` (notch insets, paired with
`viewport-fit=cover` in [`index.html`](../index.html)).

## The list idiom

Every list of comparable things in the app is drawn the same way, and it is
worth stating once rather than in eight page docs:

**One card per group, rows flush inside it.** The card is
[`Card`](../src/components/ui/Card.tsx) with `overflow-hidden`; the rows are an
`<ul className="divide-y divide-line">`. Nothing separates two rows inside a
group but a hairline, and the card's rounded ends are what make a group look
like one — it opens, and under its last row it closes.

**A group's label lives outside the card**, on the page: a position heading on
the [Kader](pages/squad.md), the column header over the
[league table](pages/season.md), a rule with the moment named in its gap
between two groups of [market](pages/market.md) listings. Drawn *inside* one
long card such a label becomes a band running border to border, which reads as
a table's section heading — a weaker statement than the truth, that these are
separate blocks.

**A row carries no border and no rounding of its own.** The card clips the
first and last of them to its corners, which is also what lets a row bleed a
portrait to its own edge.

**A marked row is a tinted ground and a 2px accent edge down its left** —
`border-l-2 border-l-accent bg-accent/5`, with `border-l-transparent` on every
other row of that list so nothing shifts sideways. It replaced the ring around
a card that no longer exists, and it now means the same thing everywhere: your
standing bid on the market, a player marked for sale in the Kader, your own row
in a ranking. A list where nothing is ever marked — the league table — reserves
no such rail, so its rows stay in line with the column header above them.

**A card, not a `<table>`.** These are ranked sequences of rows that are
themselves links and buttons, and the one thing they borrow from a table is the
shared grid that keeps their columns aligned.

The pieces are not abstracted into a `<List>` component. Each list's rows differ in
what they hold, what they link to and which of them is marked, and the shared
part is four class names that say what they are where they are used.

## Money: abbreviated at the millions, exact below them

One formatter, [`money()`](../src/lib/format.ts), and one rule: **three
decimals from a million up, every euro below it** — `12,346 M €`, `987.654 €`,
`750 €`.

The three decimals are the point. One decimal on a compact million is a
resolution of a hundred thousand euros, and this app is read to compare market
values: a player who moved 45.000 € overnight read as not having moved, two
listings 80.000 € apart read as the same price, and a bid raised by half a
million changed the figure by nothing at all. Three decimals is the thousand,
which is the unit the game itself quotes in. Both bounds are set, so a column
keeps its shape — `5,000 M €` rather than a bare `5 M €` next to `12,346 M €`.

**Nothing under a million is abbreviated.** `988 K €` saves two characters over
`987.654 €` and throws away the 654 € it took to say it. The millions are the
only magnitude where an abbreviation buys anything, because there the
alternative is `12.345.678 €` — eleven characters on a line that has a name to
fit as well. `M` rather than the German `Mio.` for the same reason, one
character against four.

The bid keypad follows: [`AmountSteps`](../src/components/ui/AmountSteps.tsx)
reads `+100.000` and `↥ 1 M`, and drops to `text-xs` when a label runs long,
because a button that said `+100K` was describing a field exact to the euro in
a unit that field does not use.

The unit is **assembled by hand** rather than left to `notation: 'compact'`,
which cannot express the rule: it abbreviates by magnitude, where what is
wanted is an abbreviation at one magnitude only. That notation also carries a
trap worth knowing — `maximumFractionDigits: 1` on a *currency* silently clamps
the minimum to 1 as well, since currency defaults to two, which is where the
app's old stray `390.000,0 €` came from.

`moneyDelta()` shares the rule, so a figure and its change are quoted in the
same unit. `moneyExact()` and `moneyDeltaExact()` are unchanged and spell every
euro out at any magnitude, for the two places that need it: the bid keypad's
own bounds and the market's rules.

## Two palettes

Light mode is **the same token names with different values**. Every
`bg-surface`, `text-muted` and `border-line` in the app compiles to
`var(--color-…)`, so a second block redeclaring those variables is the entire
switch; not one component knows which theme is on.

```css
:root[data-theme='light'] {
  --color-canvas: oklch(0.97 0.006 260);
  --color-surface: oklch(1 0 0);
  …
  color-scheme: light;
}
```

Three things are worth knowing about it.

**The attribute is the only test — never `prefers-color-scheme`.** The choice
is three-way (*hell*, *dunkel*, *System*), and `system` is resolved in script
and written into that same attribute, so one selector answers all three. A
media query alongside it would be two mechanisms deciding one thing, with
every rule written twice to keep them from disagreeing. See
[`preferences/theme.ts`](../src/preferences/theme.ts).

**Lightness runs the other way, necessarily.** Dark lifts a card *towards*
white (canvas `.17` → surface `.21` → hover `.26`); light has no room above
white, so the card is the white and the page around it is the tint it lifts
off. Every ink is then picked against the surface it actually lands on rather
than converted from its counterpart — `accent` at the dark theme's lightness
is a lime that vanishes on white, so on light it is a green that reads as text
(5.2:1 on the canvas).

**A `--shadow-*` token is inlined, not referenced.** Unlike a colour, Tailwind
pastes the value of `--shadow-raise` into every utility that uses it, so
redefining it for the light theme changes nothing. The token therefore defers
to two variables of its own — `--shadow-raise-near` and `--shadow-raise-far` —
and *those* the light block moves. The same indirection is why the five-step
points ramp is `--points-*` variables rather than literals in
[`pointsScale.ts`](../src/components/player/pointsScale.ts): it colours text,
so each band has to be legible on both.

What is **not** themed, on purpose: the pitch and everything drawn on it. The
grass, the shirt plates, the `bg-black/…` scrims over a player's photo and the
white glyphs on a status badge are a picture with its own light, and they read
the same on either page.

### Before the first paint

The stylesheet is applied before any module runs, so a reader on the light
theme would get one frame of the dark one on every cold load. A small blocking
script in [`index.html`](../index.html) sets `data-theme` first, which means
it holds a hand-written copy of the resolve rule and of the storage key. That
duplication is deliberate, is kept to the smallest one that works, and is
self-correcting — [`PreferencesProvider`](../src/preferences/PreferencesProvider.tsx)
applies the real value on mount, so a copy that drifts costs a frame rather
than correctness.

The choice itself is [Einstellungen](pages/preferences.md).

## Mobile specifics

- Every interactive control is at least 44px tall.
- Inputs use a 16px font, which is what stops iOS Safari zooming on focus.
- `min-h-dvh` rather than `min-h-screen`, so mobile browser chrome is handled.
- `overscroll-behavior-y: none` on `body` prevents rubber-band scroll from
  exposing the page background.
- Drawer content sets `overscroll-contain` so scrolling it does not chain to
  the page behind.

## Build output

`npm run build` runs `tsc -b` first, then Vite. Vendor code is split into
stable chunks via `rolldownOptions.output.advancedChunks`, so an app deploy
only invalidates the small chunks:

```
react    ~190 kB   react, react-dom, scheduler
router    ~92 kB   react-router
radix     ~87 kB   @radix-ui/*
vendor    ~84 kB   axios, lucide, clsx, tailwind-merge
query     ~33 kB   @tanstack/*
index     ~31 kB   application code
```

Each page is a separate lazy chunk (1–3 kB), loaded on first navigation.

The React Query devtools badge is **not mounted** — it floats over the UI on
every screen. `@tanstack/react-query-devtools` is still a devDependency, so
restoring it is a lazy import plus one dev-only element in
[`App.tsx`](../src/App.tsx).

Packaging `dist/` into an nginx image, and the cache headers that make the
chunk split pay off, are in [Building and deploying](deployment.md).

## Tooling and scripts

| Script | Does |
| ------ | ---- |
| `npm run dev` | Dev server with HMR |
| `npm run dev:host` | Same, exposed on the local network |
| `npm run dev:live` | Same, but **inside the last played matchday** — see [Development profiles](#development-profiles) |
| `npm run dev:live:host` | The live profile, exposed on the local network |
| `npm run build` | Typecheck, then production build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run typecheck` | `tsc -b` only |
| `npm run lint` | oxlint |
| `npm run lint:fix` | oxlint with autofix |
| `npm run format` | Prettier write |
| `npm run format:check` | Prettier check |
| `npm run check` | typecheck + lint + format check |
| `npm run ligainsider` | Rebuild the [ligainsider link table](ligainsider.md) in `public/` — after a transfer window |
| `scripts/run-proxy` | The Kickbase CORS proxy from [`openresty/nginx.conf`](../openresty/nginx.conf) in a container: `localhost:3018/kb-api` for the API, `/kb-cdn` for the image CDN; `--check`, `--probe`, `-d`, `--stop` |

`@/*` resolves to `src/*`, aliased in both `vite.config.ts` and
`tsconfig.app.json`.

## Development profiles

Plain `npm run dev` is the normal profile: the real clock, exactly what
Kickbase returns, and nothing installed. Everything else is the **time
machine** — a dev-only way to make the app behave as if it were any instant of
the season so far.

```bash
VITE_NOW=2026-12-05T16:30:00+01:00 VITE_CLOCK_SPEED=10 npm run dev
```

opens the app on that Saturday at 16:30, with the 15:30 matches near half-time,
running ten times faster than real time. Matches that were running then are
running, events after that instant do not exist yet, and every total agrees
with the events that are left.

It exists because the app's most interesting screens — the squad page's
[Live tab](pages/squad.md#live-tab), a running [duel](pages/duel-detail.md),
every *Läuft* / *Offen* state — only appear for a few hours a week.

### The variables

All optional, all read only in a dev build (`env.devProfile` is `undefined` in
a production build), and all settable inline — `.env*` files are gitignored as
secrets, though `loadEnv` still reads a personal `.env.development.local`.

| Variable | Default | Means |
| -------- | ------- | ----- |
| `VITE_NOW` | — | where the clock starts: an instant (`2026-12-05T15:30:00Z`) or an offset from now (`+36h`, `-90m`, `2d`) |
| `VITE_CLOCK_SPEED` | `1` | simulated seconds per real second; `10` or `60` replay a matchday at watchable pace |
| `VITE_CLOCK_PAUSED` | `false` | `true` starts the clock frozen |
| `VITE_SIMULATE_MATCHDAY` | the last played matchday (`day − 1`) | shorthand: that matchday's first kick-off… |
| `VITE_SIMULATE_MINUTE` | `60` | …plus this many minutes |

`npm run dev:live` is `vite --mode live`, and means the same shorthand with
its defaults: an hour into the most recently played matchday.

```bash
VITE_NOW=2026-12-05T15:30:00Z npm run dev          # that instant, real speed
VITE_NOW=2026-12-05T14:00:00Z VITE_CLOCK_SPEED=60 npm run dev   # a Saturday in four minutes
npm run dev:live                                   # last played matchday, an hour in
VITE_SIMULATE_MATCHDAY=12 VITE_SIMULATE_MINUTE=-30 npm run dev:live
VITE_NOW=+36h npm run dev                          # clock only — nothing to rewind
```

### On and off: one rule

**The time machine is on while the clock sits before the real present.** Then
every payload is rewound to `nowMs()`, writes are refused, and repeat GETs may
be answered from a raw cache.

- `VITE_NOW` in the past is enough on its own. No matchday is configured: a
  fixture is upcoming, running or finished depending on its kick-off.
- The `dev:live` / `VITE_SIMULATE_*` shorthand resolves to an instant once the
  fixture list is known, and counts as on until then, so no write slips out
  in the first second. A `VITE_NOW` (or a jump from the panel) outranks it.
- A clock in the future only moves the clock. There is nothing to cut.
- With none of the variables set nothing is installed and nothing intercepted.

A clock run fast enough overtakes the present, and the machine then switches
itself off — consistently, since from there on nothing would be cut.

### How it works

[`src/dev/timeMachine/`](../src/dev/timeMachine/index.ts), loaded by a dynamic
import behind `import.meta.env.DEV` and **awaited in
[`main.tsx`](../src/main.tsx) before the first render**, so no request can leave
before it is in place.

- **The clock** — [`clock.ts`](../src/lib/clock.ts) is an anchor pair
  (simulated instant, real instant), a speed and a paused flag:
  `nowMs()` = anchor + real elapsed × speed, frozen while paused. `setClock`,
  `setSpeed`, `pause`, `resume` and `subscribe`; a jump notifies subscribers,
  and the time machine invalidates every query on one. In a build the clock is
  created disabled: setters are no-ops, `nowMs()` is `Date.now()`.
- **The middleware** — [`middleware.ts`](../src/dev/timeMachine/middleware.ts)
  wraps the axios adapter of `api`, see the
  [API layer](api-layer.md#the-time-machine-dev-only).
- **The rewinders** — one file per endpoint under
  [`transforms/`](../src/dev/timeMachine/transforms/index.ts), each a pattern
  and a `rewind(raw, ctx)` that may read other raw payloads through the same
  cache.
- **One match clock** — [`matchClock.ts`](../src/dev/timeMachine/matchClock.ts)'s
  `matchPhaseAt(kickoff, instant)` holds the model every rewinder uses: a
  match lasts 110 replayed minutes, the second half starts at 63 and its `mt`
  restarts at 45. The fixture list, the match page and the event cut all ask
  it, so "running" on one page and the minute on another cannot disagree.

**Real time stays real where it guards real things.** Every `Date.now()` in
`src/` was checked: `auth/` (token expiry, refresh timer, fallback lifetime)
and the daily-bonus timer in `useDailyBonus` keep the real clock on purpose;
the time machine uses it to decide what the real present is. Everything that
asks about football time reads `nowMs()`.

### The inventory

Every endpoint in [`endpoints.ts`](../src/api/endpoints.ts), sorted by whether
its payload carries matchday facts that depend on the instant. Probed against
a real league on 2026-12-11 (matchdays 11 and 12); the captures behind the
tests are in [`test-data/time-machine`](../test-data/time-machine/README.md).

| Endpoint | Instant-dependent fields | Rewound from |
| -------- | ------------------------ | ------------ |
| `/competitions/{id}/matchdays` | `day`; per fixture `st`, `t1g`/`t2g` | match clock; score from the match's own feed |
| `/matches/{id}/details` | `mst`, `mt`, `mtd`, `t1g`/`t2g`, `events`; team sheets (`t1lp`…, `ts1`/`ts2`) | feed cut by minute and half; sheets by their publication time `ts1`/`ts2` |
| `/leagues/{l}/playercenter/{p}?dayNumber` | `events`, `p`, `mst`, `mt`, `t1g`/`t2g`, `k` | cut on `ei` (exact); score and codes from the match feed |
| `/leagues/{l}/ranking[?dayNumber]` | `mdp`, `mdpl`, `sp`, `spl`; duel `hhmp`, `hhsp`, `hhpl` | `mdp` = Σ cut player centres of that day's `lp` − 100 per empty slot (0 if `pa: false`); `sp` = raw `sp` − raw `mdp` + derived |
| `/leagues/{l}/users/{u}/teamcenter?dayNumber` | per row `p`, `mst`, `mt`, `mtd`, `k` | the player's cut centre and the match feed |
| `/leagues/{l}/players/{p}` | `day`, `ph` (5-day window), `tp`, `ap`, `g`, `a`, `y`, `r`, `sec`, `mdsum` | the player's performance |
| `/leagues/{l}/players/{p}/performance` | current season: per match `p`, `mp`, `k`, `st`, `mdst`, score, `cur`; repeated `tp`/`ap` | match clock; season sums minus later matches |
| `/leagues/{l}/managers/{u}/performance` | `mdp` per day, `cur`, `tp`, `ap`, `tw`, `mdw` | derived `mdp` for the running day, sums again |
| `/leagues/{l}/managers/{u}/squad`, `/leagues/{l}/squad` | per player `p`, `ap` (season) | each player's performance |
| `/competitions/{id}/table` | `cp`, `mc`, `gd`, `cpl` | results not finished by the instant given back; running ones in at their cut score |
| `/leagues/{l}/activitiesFeed` | entries after the instant | filter on `dt`, re-paged so `start`/`max` still work |
| `/competitions/{id}/players`, `…/players/search`, `/teams/{t}/teamprofile` | season points per player | **not rewound** — one performance read per listed player |
| `/leagues/{l}/battles/{type}/users` | battle figures | **not rewound** |
| market, offers, scouting, `marketvalue`, `transferHistory`, `transfers` | prices, owners, values | **not rewound** (not matchday facts) |
| `/leagues/{l}/me`, `/overview`, `/lineup*`, `/user/*`, `/bonus/collect`, achievements, `/live/eventtypes`, league joining | — | nothing matchday-dependent, or today's state by nature |

What the probes settled, beyond the table:

- **`sp` on `?dayNumber=N` is the season total as of N** — `sp(12) = sp(11) +
  mdp(12)` for every manager — so a season total never needs later matchdays
  subtracted.
- **`mdp` = the eleven − 100 per empty slot**, exactly, on two matchdays; a
  manager with `pa: false` scores 0 whatever his eleven did. When Kickbase
  charges the penalty during a live matchday was not observed; the time
  machine charges it from the first kick-off.
- **After the last whistle a replayed matchday shows the settled payload.**
  On matchdays 11 and 12 the settled player-centre `p` summed to the settled
  `mdp` exactly, so the hand-over from derived to settled is seamless there.
  The −8/−14 drift in `test-data/live-points` is a reading *during* a
  matchday and does not survive settlement.
- **The match feed has no `ei` and is sorted by `mt`**, so the half of an
  entry is read from its minute and the `ke` 11/12 markers. Half-time
  substitutions sit at `mt` 45 and arrive with the restart; anything else
  between 45 and the first half's last minute is ambiguous and taken as first
  half (none occurred on matchday 12).
- **Duel fields are derived but unverified.** No league available for probing
  plays duels; `hhmp` is 3/1/0 from the two derived totals.
- **Not measured yet: the cost of the first ranking load.** It reads the
  player centre of every fielded player (≈ managers × 11) through a limiter of
  six. The raw cache makes every load after the first free.

### Not rewound

Shown as they are today, and listed in the panel: the transfer market, bids
and offers; market and team values; transfers, ownership, squads and the
current lineup; injuries, status and lineup probability; season points in
competition, club and search lists; the clubs' Kickbase points in the table;
battles and achievements; LigaInsider news.

### Writes are refused

While the machine is on, every non-GET is rejected in the middleware with an
`ApiError` saying the app is replaying a past moment — a bid or a lineup change
on a replayed Saturday must not reach the real account. The login is
allowlisted, because re-authentication after an expired token is a login.

### The raw cache

While the machine is on **and no match is really being played** (kicked off in
the last three hours, or kicking off within seventy minutes, and not `st` 2),
the middleware keeps every untransformed GET for the session and answers
repeats from it, re-running the rewinder each time. Polls cost nothing, a
scrub is instant, a 60× replay sends no traffic. With the cache on, the live
poll rate is divided by the clock speed (`livePollMs()`: 10 s ÷ speed, never
under a second; the fixture list's minute likewise).

### The panel

The header chip ([`TimeMachineBadge`](../src/dev/timeMachine/TimeMachineBadge.tsx),
lazy-loaded so a build does not contain it) opens a panel: the simulated date
and time, pause / play, 1× / 10× / 60×, a scrubber across the replayed matchday
with every kick-off marked, the not-rewound list, and whether the cache is on.
Changes live in `sessionStorage`, keyed by the env values they started from,
so editing the env wins over a stale session; **zurück zu .env** forgets them.

**None of `src/dev/` reaches a production build** — verified by building and
grepping `dist/` for the time machine's strings. `clock.ts` ships, disabled.

## Error containment

Two independent layers:

- **[`RouteErrorBoundary`](../src/components/RouteErrorBoundary.tsx)** wraps the
  outlet inside the app shell. A page that throws during render is replaced by
  an error panel with a reset button, while the header and navigation stay
  usable. It is a class component because `componentDidCatch` has no hook
  equivalent.
- **[`ApiError`](../src/api/errors.ts)** normalises every network failure so
  components never branch on `axios.isAxiosError`. See
  [API layer](api-layer.md#error-normalisation).

## Not yet done

- **No tests.** `npm run check` is the current safety net.
- Only Login, the League gate and the Events page have been confirmed rendering in a
  browser. Everything else passes typecheck, lint and build but has not been
  exercised at runtime.
