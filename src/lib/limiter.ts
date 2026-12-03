/**
 * **A ceiling on how many requests of one kind are in flight at once.**
 *
 * React Query fires every query of a `useQueries` batch immediately, which is
 * right for the ten-request fan-outs the rest of the app makes and wrong for
 * the [Dritte Halbzeit](../../docs/pages/dritte-halbzeit.md) report, which asks
 * for two to three hundred. A browser caps its own connections per host, so the
 * requests would queue there anyway — but as an undifferentiated pile, ahead of
 * anything else the app needs, and with every one of them counting against the
 * API's patience at the same instant.
 *
 * Probed at six in parallel: 43 player breakdowns finished in half a second
 * with no throttling. So six is the default, and the limiter exists to keep it
 * there as the league grows.
 *
 * ## Why not a queue of promises
 *
 * Because a cancelled query must give its slot back. `run` releases in a
 * `finally`, so an aborted fetch, a thrown error and a success all free the
 * slot — a leak here would stall the whole report at nine of two hundred and
 * look exactly like a hung network.
 */
export class Limiter {
  private active = 0
  private readonly waiting: Array<() => void> = []
  private readonly max: number

  constructor(max: number) {
    this.max = max
  }

  /** Run `task` as soon as a slot is free, and hand the slot back after. */
  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) {
      await new Promise<void>((resolve) => this.waiting.push(resolve))
    }
    this.active += 1
    try {
      return await task()
    } finally {
      this.active -= 1
      const next = this.waiting.shift()
      if (next !== undefined) next()
    }
  }
}
