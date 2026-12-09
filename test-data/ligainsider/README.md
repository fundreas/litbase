# ligainsider news pages — four saved fixtures

The pages the [news parser](../../src/lib/ligainsider/news.ts) reads, so that
[`news.test.ts`](../../src/lib/ligainsider/news.test.ts) has real markup to run
against. See [docs/ligainsider.md](../../docs/ligainsider.md).

**Two pages, two templates each.** ligainsider answers a phone with a `302` to
`/mobile/…` and serves it entirely different markup — which is why there are
four files and not two, and why the mobile pair exists at all: the parser knew
only the desktop markup, and every reader on a phone got *keine News*.

| File | What |
| ---- | ---- |
| `player-michael-olise_37170-20261207.html` | `/michael-olise_37170/` — a player's own page, **desktop**, page 1 of 6 |
| `player-mobile-waldemar-anton_5837-20261209.html` | `/mobile/waldemar-anton_5837/` — a player's own page, **mobile**, page 1 |
| `team-fc-bayern-muenchen-1-news-20261207.html` | `/fc-bayern-muenchen/1/verein/news/` — a club's news, **desktop**, page 1 of 10 |
| `team-mobile-fc-bayern-muenchen-1-news-20261209.html` | the same club's news, **mobile** |

All four are the **whole response**, unedited: scripts, advertising slots and
all. That is the point — the parser has to find nine rows in 200 kB of
somebody else's page, and skip the empty `.feature_column`s the desktop club
grid puts its advertising in.

## What they carry

### A player's page

| | Desktop | Mobile |
| --- | --- | --- |
| Item | `.news_container .news_row` × 9 | `.news_post_row` × 9 |
| Title | `.news_column_left h3 a` | `.news_post_info a` (inside a `strong`) |
| Icon `alt` | category — "Fit", "Angeschlagen", "Sonstiges / Interview / Persönliches" | the same |
| Time | `03.12.2026 - 10:48` | `Gestern \| 08.12.2026 15:17` |
| Comments | `.comment_item small` | **none at all** |
| Next page | `/michael-olise_37170/2/#news` | `/mobile/waldemar-anton_5837/2/#newsarea` |

### A club's news

| | Desktop | Mobile |
| --- | --- | --- |
| Item | `.feature_column` × 16, one of them empty | `.feature_column` × 15, none empty |
| Title | `a.newsboxlink h3` | `.feature_column_info strong a` |
| Player | `a.profile_link_box span` | `.feature_column_info span a` |
| Icon `alt` | `.social_left_icon img` | `.plus_icon img` |
| Portrait | `.player_photo img` `src` | the same `img`, but lazy — `data-original` |
| Comments | `a.small_comment_top small` | `.feature_social_right a small` |
| Time | `Vor 3 Std.`, `Gestern`, `Vor 2 Tagen` | the same |

Titles carry soft hyphens (`Star&shy;telfein&shy;satz`), one category `alt` has
a trailing space, the desktop player page's last row links to an article filed
under **another player**, and every mobile link carries a `/mobile/` prefix the
parser takes back off. All of it is in the fixtures on purpose.

## Re-saving them

Through the proxy, which is how the app reads them. The desktop pair:

```
curl -s "$VITE_LIGAINSIDER_BASE_URL/michael-olise_37170/" \
  > player-michael-olise_37170-<date>.html
curl -s "$VITE_LIGAINSIDER_BASE_URL/fc-bayern-muenchen/1/verein/news/" \
  > team-fc-bayern-muenchen-1-news-<date>.html
```

…and the mobile pair, which needs a phone's user agent and `-L`, because the
redirect is what hands it over:

```
MOBILE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
curl -sL -A "$MOBILE" "$VITE_LIGAINSIDER_BASE_URL/waldemar-anton_5837/" \
  > player-mobile-waldemar-anton_5837-<date>.html
curl -sL -A "$MOBILE" "$VITE_LIGAINSIDER_BASE_URL/fc-bayern-muenchen/1/verein/news/" \
  > team-mobile-fc-bayern-muenchen-1-news-<date>.html
```

The trailing slash matters — without one ligainsider answers a 301. Update the
`?raw` imports at the top of the test, and whatever the expectations then have
to say is the new shape of the page.
