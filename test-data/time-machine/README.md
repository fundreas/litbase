# Matchday 12, for the time machine

`matchday-12.json` — every raw payload the
[time machine](../../src/dev/timeMachine/index.ts)'s tests replay, captured
**2026-12-11** after matchday 12 (Friday 4 to Sunday 6 December 2026) had
settled. One object keyed the way the raw cache keys a request
(`get <path>?<sorted query>`), so a test answers the rewinders' reads from it
directly.

> **Scrubbed**, as `../live-points` is: the five league members' ids are
> `1000001…1000005` (sorted by real id, `1000005` is the probing account),
> their names *Manager A…E*, the league `90000001` and its name *Testliga*;
> avatars are dropped. Players, clubs and matches are untouched — public
> football data, and the point of the capture. No token is stored.

Contents: the fixture list (matchdays 11–13 only), the nine matches' details,
the rankings of matchdays 11 and 12, the player centre of every player fielded
by a participating manager on matchday 12 (37), one manager's teamcenter,
squad and performance, the performance of each of that squad's players
(current season only), two player pages and the Bundesliga table.

What the capture established, and the tests hold the rewinders to:

- **`mdp` is the eleven less 100 per empty slot.** For every participating
  manager, the fielded players' settled player-centre `p` sum to `mdp` plus
  100 for each `null` in `lp` — on matchdays 11 and 12. A manager with
  `pa: false` scores `0` whatever his eleven did.
- **`sp` on `?dayNumber=N` is the season total as of N**: `sp(12) = sp(11) +
  mdp(12)` for all five.
- **The player centre settles to the ranking**: no drift between the running
  tally and the settled total once the matchday is over (contrast the
  teamcenter's −8/−14 in `../live-points`, which is a mid-matchday reading).
- **Every match feed adds up to its result**, goals by `ke` 1 for the
  scorer's side and `ke` 2 for the other.
- **Half-time substitutions sit at `mt` 45**, listed after the second half's
  kick-off marker — the only feed entries in the 45–48 range all matchday.
