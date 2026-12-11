/*
 * **The event filter's two thresholds** — shared by every list of scoring
 * actions: a player's
 * [breakdown](../components/player/PlayerMatchEventsDialog.tsx) and the duel's
 * [live log](../components/duels/DuelLiveTab.tsx). One place, so the two
 * cannot come to disagree about what "notable" means. The toggle that switches
 * it is [`EventFilterToggle`](../components/player/EventFilterToggle.tsx).
 */

/**
 * What the filter keeps: an action worth **five points either way**.
 *
 * Below five is the texture of a football match — the passes, duels,
 * interceptions and fouls a midfielder accrues sixty of, each meaningless on
 * its own and collectively most of a hundred-row list. Five and up is his
 * afternoon in about twenty rows: the duels won, the chances created, the ball
 * lost in his own half.
 *
 * **Not ten**, which is where this started and which turned out to be a bar so
 * high the list was four rows and sometimes none at all — a midfielder can have
 * a good afternoon with nothing in it above ten. Ten survives as
 * {@link SUPER_EVENT_POINTS}, where it does the job it is actually good at.
 */
export const NOTABLE_EVENT_POINTS = 5

/**
 * What gets **heavy type**: an action worth ten points either way.
 *
 * Ten is where Kickbase's own scale changes character. At ten and above the
 * entries are *events* rather than texture — the goal, the assist, the penalty,
 * the card, the goal conceded — and the question that opens this dialog, *why
 * did that number move*, is almost always answered by one of them.
 *
 * **A separate threshold from the filter's on purpose.** Hiding at ten threw
 * away the context that makes the ten mean anything; drawing at ten keeps the
 * context and still lets the eye land on the goal. So the two numbers do two
 * jobs: five decides what is on the page, ten decides what the page points at.
 */
export const SUPER_EVENT_POINTS = 10

/**
 * Both tests, on the **absolute** value.
 *
 * A −18 is as big as a +18. A reader filtering for what mattered is not asking
 * to be shown only good news, and the worst thing that happened to a player is
 * the single row most likely to explain his afternoon.
 */
export function isNotablePoints(points: number): boolean {
  return Math.abs(points) >= NOTABLE_EVENT_POINTS
}

export function isSuperPoints(points: number): boolean {
  return Math.abs(points) >= SUPER_EVENT_POINTS
}
