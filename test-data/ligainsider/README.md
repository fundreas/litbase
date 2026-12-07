# ligainsider news pages — two saved fixtures

The pages the [news parser](../../src/lib/ligainsider/news.ts) reads, saved
**2026-12-07** so that
[`news.test.ts`](../../src/lib/ligainsider/news.test.ts) has real markup to run
against. See [docs/ligainsider.md](../../docs/ligainsider.md).

| File | What |
| ---- | ---- |
| `player-michael-olise_37170-20261207.html` | `https://www.ligainsider.de/michael-olise_37170/` — a player's own page, page 1 of 6 |
| `team-fc-bayern-muenchen-1-news-20261207.html` | `https://www.ligainsider.de/fc-bayern-muenchen/1/verein/news/` — a club's news, page 1 of 10 |

Both are the **whole response**, unedited: scripts, advertising slots and all.
That is the point — the parser has to find nine `.news_row`s in 200 kB of
somebody else's page, and skip the one empty `.feature_column` the club grid
puts its advertising in.

## What they carry

| | Player page | Club page |
| --- | --- | --- |
| Item | `.news_container .news_row` × 9 | `.feature_column` × 16, one of them empty |
| Title | `.news_column_left h3 a` | `a.newsboxlink h3` |
| Player | — (the page is one player) | `a.profile_link_box span` |
| Icon `alt` | category — "Fit", "Angeschlagen", "Sonstiges / Interview / Persönliches" | availability — "Angeschlagen" |
| Time | `03.12.2026 - 10:48` | `Vor 3 Std.`, `Gestern`, `Vor 2 Tagen` |
| Next page | `/michael-olise_37170/2/#news` | `/fc-bayern-muenchen/1/verein/news/2/` |

Titles carry soft hyphens (`Star&shy;telfein&shy;satz`), one category `alt` has
a trailing space, and the player page's last row links to an article filed
under **another player**. All three are in the fixtures on purpose.

## Re-saving them

Through the proxy, which is how the app reads them:

```
curl -s "$VITE_LIGAINSIDER_BASE_URL/michael-olise_37170/" \
  > player-michael-olise_37170-<date>.html
curl -s "$VITE_LIGAINSIDER_BASE_URL/fc-bayern-muenchen/1/verein/news/" \
  > team-fc-bayern-muenchen-1-news-<date>.html
```

The trailing slash matters — without one ligainsider answers a 301. Update the
two `?raw` imports at the top of the test, and whatever the expectations then
have to say is the new shape of the page.
