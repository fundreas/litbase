import { TrendingDown, TrendingUp } from 'lucide-react'
import { Link } from 'react-router'

import type { TeamSummary } from '@/api/hooks/useCompetition'
import {
  POSITION_LABEL,
  type MarketListing,
  type StartProbability,
  type TeamFixture,
} from '@/api/models'
import { ClubWatermark } from '@/components/player/ClubWatermark'
import { ScoutMark } from '@/components/player/ScoutMark'
import { ExpectedPointsBadge } from '@/components/squad/ExpectedPointsBadge'
import { FixtureBadge } from '@/components/squad/FixtureBadge'
import { PlayerStatusBadge } from '@/components/squad/PlayerStatusBadge'
import { StartProbabilityBadge } from '@/components/squad/StartProbabilityBadge'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/cn'
import type { ExpectedPointsEntry } from '@/lib/expectedPoints'
import {
  duration,
  money,
  moneyDelta,
  moneyDeltaExact,
  time,
} from '@/lib/format'

/**
 * One listing.
 *
 * **Two targets, and the split is the portrait.** Tapping the player's picture
 * opens his page — the reference move, the one you make to check a scoring
 * history before deciding. Tapping anywhere else opens the bid dialog, because
 * that is what the market is *for*, and it deserves the large target rather
 * than the small one.
 *
 * ## Three lines, and each one is a question and its answer
 *
 * ```
 * ┌──────┬──────────────────────────┬─────┬───────┐
 * │      │╭────╮                    │     │       │
 * │  👤  ││ABW │     7,846 M €     │ FCB │ 9 Std.│
 * │      │╰────╯31    ↘ −390.000 € │ 🏠  │ 22:48 │
 * └──────┴──────────────────────────┴─────┴───────┘
 *   who      him / what he costs     gegen   when
 *         ╰─ his club, behind the name
 * ```
 *
 * Left of each line is **him**, right of it is **what he costs**, and the two
 * columns stay in their lanes all the way down: name over position over the
 * two marks about the coming matchday; price over the move, on his club's
 * crest.
 * The panels beyond carry *who he plays*, and *when this settles* — or, on a
 * manager's listing, whose it is.
 *
 * **The third line is the matchday line.** The lineup-probability tier and the
 * expected points sit together because they are one thought — *will he play,
 * and what will it be worth* — and neither is worth reading without the other.
 * They are the marks a buyer on a market page was missing, and they are the
 * same two the [Kader](../squad/PlayerListTab.tsx) draws, in the same colours:
 * a player met on the market and the same player met in the squad must not
 * need two vocabularies.
 *
 * **His own club is the watermark behind the lane** — the crest at full row
 * height and a little past it, at the left of the lane and dissolving towards
 * the money. It
 * costs the row no width, and it is finally large enough to be recognised; see
 * {@link ClubWatermark}. The crest in the **panel** is the fixture, which the
 * home-or-away chip on it says out loud — two crests that mean different
 * things, told apart now by size and place rather than by a chip alone.
 *
 * ## What the height bought
 *
 * Three lines and the marks are pure addition to a row that was already full,
 * so the row grew from 52px to 76px — and the **portrait** took the same
 * increase, because it is what identifies a player fastest. The **name** has a
 * line to itself: four columns and a two-line money block used to leave it
 * about fifty pixels, so nearly every name on the page arrived truncated, on
 * the one page whose first question is *who is on the market*.
 *
 * `now` is passed in rather than read here so every row on the page counts down
 * against the same instant — twenty rows each holding their own interval would
 * drift apart visibly and re-render the list twenty times a second.
 */
export function MarketRow({
  listing,
  leagueId,
  fixture,
  fixtureDay,
  team,
  marketValueChange,
  startProbability,
  expectedPoints,
  isScouted,
  statusReason,
  now,
  onOffer,
  onExpired,
}: {
  listing: MarketListing
  leagueId: string
  /**
   * The player's club's fixture on the matchday **this listing is bought
   * for** — the first one that has not kicked off by the time the listing
   * settles, not necessarily the competition's current matchday. See the
   * panel below, and [`fixtureAfter`](../../api/models.ts).
   */
  fixture: TeamFixture | undefined
  /**
   * Which matchday that is, for the badge's label. `undefined` while the
   * schedule is loading, and past the end of the season, where there is no
   * matchday left to buy into.
   */
  fixtureDay: number | undefined
  /**
   * His own club, for the crest at the end of the name's line.
   *
   * `undefined` until the directory lands, and for good on a club the current
   * season's table does not hold — the crest is simply absent then, the way
   * every other consumer of the directory treats it.
   */
  team: TeamSummary | undefined
  /**
   * Move over the last 24 hours; `undefined` until the lookup lands, and not
   * passed at all on a manager's listing — see the subtitle below, which
   * spends that line on the premium instead.
   */
  marketValueChange?: number
  /**
   * His lineup-probability tier. `undefined` is the normal case — no
   * Membership, off-season, nobody has assessed him — and draws nothing.
   */
  startProbability: StartProbability | undefined
  /**
   * What he is expected to score on the coming matchday: the reader's own
   * guess, or the model's prediction standing in for one. `undefined` when
   * neither exists, and then no chip at all.
   *
   * **Read-only here.** One's own Kader lets the figure be overruled by
   * tapping the panel it sits in; this row has already spent that panel, and
   * every other part of it, on the bid — the guess is entered from the
   * player's own page. A row with three targets would make every tap a
   * question about which one was meant.
   */
  expectedPoints: ExpectedPointsEntry | undefined
  /**
   * Whether he is on the viewer's scout list — the mark beside his name. The
   * whole list is one request for the page, so this is a set lookup per row;
   * see [`useScoutedPlayers`](../../api/hooks/useScoutedPlayers.ts).
   *
   * `false` while that request is in flight and after it fails, which is also
   * what an un-scouted player looks like. A mark that arrives a moment late is
   * the right failure for a decoration; a row that waited for it would hold up
   * the price and the clock, which are what the page is for.
   */
  isScouted: boolean
  /**
   * Why he is unavailable, in Kickbase's own words (`stxt`) — the badge's
   * tooltip. `undefined` is the usual case: a fit player has no reason to
   * give, a suspension carries no text, and the lookup lands a moment after
   * the row does. The badge then falls back to the code's own label; see
   * [`useStatusReasons`](../../api/hooks/useStatusReasons.ts).
   */
  statusReason?: string
  /**
   * The page's shared clock, in epoch millis. Only read by the countdown, so a
   * list of manager listings — which have none — can pass anything.
   */
  now: number
  onOffer: () => void
  /**
   * The row's clock has run out **and it has finished blurring away** — the
   * list drops it here. Optional, because a list of manager listings has no
   * expiry to run out and nothing to drop; see {@link hasExpired}.
   */
  onExpired?: () => void
}) {
  const { ownOffer, seller, price, marketValue } = listing

  /**
   * **The auction is over.** Kickbase settles the listing at this instant and
   * the next poll will not return it, but the next poll is up to half a
   * minute away — and until it lands the row sits there showing `abgelaufen`,
   * a price nobody can bid and a *Bieten* button that would be refused.
   *
   * So the row leaves at zero rather than at the refetch: it **blurs out**,
   * the way a thing goes out of focus, and tells the list when it has gone.
   * Nothing moved on the page to make it happen — the deadline simply passed
   * — and a slide would claim a movement that is not what occurred.
   *
   * Only Kickbase's listings can get here. A manager's stands until he
   * withdraws it and carries no `expiresAt` at all.
   */
  const hasExpired =
    seller === undefined &&
    listing.expiresAt !== undefined &&
    now >= listing.expiresAt

  /* Flush portrait, matching the squad row: the Kickbase cutouts are
     transparent PNGs, so a wash grounds the figure and the inner edge is
     masked to dissolve into the row rather than ending on a line.

     `w-18` against the old `w-14`, on a row half again as tall. The sources
     are 1100×800 landscape and this box cover-crops them, so every pixel of
     both dimensions is a pixel of face: the figure is now read at a glance
     rather than squinted at. */
  const portrait = (
    <Link
      to={`/leagues/${leagueId}/players/${listing.id}`}
      aria-label={`${listing.lastName} öffnen`}
      className={cn(
        'flex w-18 shrink-0 self-stretch',
        'transition-opacity hover:opacity-80',
      )}
    >
      <Avatar
        src={listing.image}
        name={listing.lastName}
        fill
        className={cn(
          'w-full self-stretch bg-transparent',
          'bg-linear-to-t from-surface-2/60 to-transparent to-70%',
          '[mask-image:linear-gradient(to_right,#000_65%,transparent)]',
        )}
      />
    </Link>
  )

  return (
    <li
      // The row is on its way out and must not be bid into on the way: a tap
      // landing mid-blur would open a dialog onto a closed auction.
      inert={hasExpired ? true : undefined}
      onAnimationEnd={(event) => {
        // Only this row's own exit — the badges inside it animate too.
        if (hasExpired && event.target === event.currentTarget) onExpired?.()
      }}
      className={cn(
        // `min-h-19` — 76px against the 52 this row used to be, and a **floor**
        // rather than a fixed height. The tallest column is the matchday
        // panel, whose chip comes and goes with the model, so an intrinsic row
        // would jitter by a dozen pixels from one listing to the next; a list
        // that jitters is harder to scan than one that is slightly taller. The
        // floor is what the three-line name block needs anyway, so nothing is
        // padding.
        //
        // **No card of its own.** The row sits flush in a divided list inside
        // one card — the [feed's](../events/ActivityFeed.tsx) shape, and the
        // one the market wanted once its listings were grouped: twenty cards
        // with 8px between them made every gap a small decision about whether
        // the next row was part of the same group, and the hairline answers it
        // for free.
        'flex min-h-19 items-stretch overflow-hidden bg-surface',
        hasExpired && 'animate-listing-expire',
        // **The edge and the ground say the row concerns you**, and the
        // colour says how — the same idea as the outline the squad page uses
        // for a player marked for sale, in the notation a flush list allows.
        // The edge is **2px on every row**, transparent where there is
        // neither, so a marked row does not shift its contents against its
        // neighbours.
        //
        // Two things can mark a row and only one edge can be drawn, so a
        // **standing bid wins it**: it is the fact with a deadline on it, and
        // it is about money. A scouted row you have also bid on keeps its
        // badge beside the name, which is the half of the notation that does
        // not compete for the same pixels.
        'border-l-2',
        ownOffer !== undefined
          ? 'border-l-accent bg-accent/5'
          : isScouted
            ? 'border-l-gold bg-gold/10'
            : 'border-l-transparent',
      )}
    >
      {portrait}

      <button
        type="button"
        onClick={onOffer}
        aria-label={`Für ${listing.lastName}${team === undefined ? '' : ` (${team.name})`} bieten`}
        className="flex min-w-0 flex-1 items-stretch text-left transition-colors hover:bg-surface-2"
      >
        {/* **Two lanes, three lines.** Left of every line is him, right of it
            is what he costs, and neither column ever crosses into the other:
            the eye reads straight down one of them rather than hunting a
            figure that moved. The lines are ordered by how a buying decision
            is actually made — who, then what he costs, then what he is likely
            to do with the matchday. */}
        <span
          title={team?.name}
          className={cn(
            'relative flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-2.5 py-2',
            // `isolate` so the crest's negative z-index stays inside this lane
            // and lands above the row's own ground rather than behind it;
            // `overflow-hidden` is what crops it at the lane's edges.
            'isolate overflow-hidden',
          )}
        >
          <ClubWatermark team={team} />

          <span className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
              {listing.lastName}
            </span>
            {/* **Scouted**, against the name rather than down among the
                matchday marks: it is a fact about *him*, not about the coming
                match, and the name is what the eye lands on while scanning a
                list for somebody it already has in mind. It takes the room the
                name was going to truncate at, which is the cheapest width on
                the row — and only on the handful of rows that carry it.

                It is the half of the mark that survives a bid: when both are
                true the edge and the ground go to the bid, and this badge is
                what still says you were watching him. */}
            {/* **Verletzt, angeschlagen, gesperrt** — against the name, where
                the squad list already puts it, and *before* the scout mark:
                it is the one fact on the row that can make the whole listing
                not worth bidding on, and a buyer who misses it pays market
                value for a player who will not play. The same red cross and
                red card as everywhere else, so a player met on the market and
                the same player met in the Kader need one vocabulary. The
                reason rides in the tooltip when Kickbase gives one.

                It takes the width the name would have truncated at, and only
                on the handful of rows that carry it — `st: 0` renders
                nothing, so no guard is needed here. */}
            <PlayerStatusBadge
              status={listing.status}
              reason={statusReason}
              size={13}
            />
            {isScouted && <ScoutMark />}
          </span>

          <span className="flex items-baseline justify-between gap-2">
            {/* The position, and nothing else on this line. Who you would be
                buying *from* is a **face**, in the panel at the end of the row
                — see {@link SellerPanel}. A name spelled out here was the
                widest thing on the line and said less than the picture does at
                a glance; the picture is also the one you already know from the
                standings. */}
            <span className="min-w-0 truncate text-xs tracking-wide text-muted uppercase">
              {POSITION_LABEL[listing.position]}
            </span>

            {/* **One figure, the one that answers the question.** Your own
                offer if you have made one, else what a manager is asking, else
                the market value — which is what a computer listing charges
                anyway. Printing all three stacked them into a column the eye
                had to reconcile, and two of them are usually the same number.
                The row's outline says when the figure is your own bid. */}
            <span
              className={cn(
                'nums shrink-0 text-sm leading-tight font-semibold',
                ownOffer === undefined ? 'text-ink' : 'text-accent',
              )}
            >
              {money(ownOffer ?? (seller === undefined ? marketValue : price))}
            </span>
          </span>

          <span className="flex items-center justify-between gap-2">
            {/* **The matchday line.** Will he play, and what will it be worth
                — one thought, and neither half is worth reading without the
                other, so they share a line and sit together at its head.

                The tier is a glyph and no label, exactly as on the squad list:
                five names repeated down a list is a lot of text for something
                the reader learns to recognise in seconds, and the badge keeps
                its tooltip. Both are absent rather than blank when there is
                nothing to say — no assessment, no Membership, a competition
                the model does not cover. */}
            <span className="flex shrink-0 items-center gap-1.5">
              {startProbability !== undefined && (
                <StartProbabilityBadge tier={startProbability} size={13} />
              )}
              {expectedPoints !== undefined && (
                <ExpectedPointsBadge
                  value={expectedPoints.value}
                  isForecast={!expectedPoints.isOwn}
                />
              )}
            </span>

            {/* The subtitle says the one thing about the figure above that the
                figure above does not. On a computer listing that is where the
                market value has been going, since the price *is* the market
                value. On a manager's it is how far his own number sits from it
                — see {@link Premium}. */}
            {seller === undefined ? (
              <Change value={marketValueChange} />
            ) : (
              <Premium price={price} marketValue={marketValue} />
            )}
          </span>
        </span>

        {/* **Who he plays**, in a column of its own — the one fact on the row
            that is about neither the player nor the price but the fixture he
            is being bought for. The crest carries its own home-or-away chip,
            which is what keeps it from being read as the club crest on the
            name's line.

            **The fixture is the listing's, not the page's.** A row that
            settles on Saturday evening is a player who arrives after this
            weekend has kicked off, so the match he is being bought for is the
            *next* matchday's — and two rows of one list can therefore be
            about two different matchdays. Nothing on the row can show that at
            a glance, which is why the badge is given its matchday for the
            label; the list's own **Anpfiff** rule is where the split is
            visible. */}
        <span className={FIXTURE_PANEL}>
          <FixtureBadge fixture={fixture} size="md" day={fixtureDay} />
        </span>

        {/* The last panel answers the question the listing's kind leaves
            open. Kickbase's: *when does this settle?* A manager's never
            settles by itself — he decides — so it answers the other one you
            ask before bidding: *whose is it?* See {@link SellerPanel}. */}
        {seller === undefined ? (
          <Countdown expiresAt={listing.expiresAt} now={now} />
        ) : (
          <SellerPanel seller={seller} />
        )}
      </button>
    </li>
  )
}

/**
 * The opponent's crest, and only that.
 *
 * As narrow as a 30px crest will go, because every pixel of it comes straight
 * out of the three lines to its left — where the row's two tightest lines, the
 * name and the matchday marks against the overnight move, are already spending
 * what there is on a 360px phone.
 */
const FIXTURE_PANEL =
  'flex w-11 shrink-0 items-center justify-center self-stretch border-l border-line bg-canvas/40 px-1'

/**
 * The last column of the row, whatever ends up in it. Fixed width so the
 * figures beside it stop in the same place on every row, expiring or not.
 */
const PANEL =
  'flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 self-stretch border-l border-line bg-canvas/40 px-1 text-center'

/**
 * **The overnight move**, under a computer listing's price.
 *
 * Only there: Kickbase charges the market value flat, so the price above is
 * the market value and where it has been going is the whole of what is not
 * already printed. A manager's listing spends this line on {@link Premium}
 * instead.
 */
function Change({ value }: { value: number | undefined }) {
  const Icon = value !== undefined && value < 0 ? TrendingDown : TrendingUp

  return (
    <span
      className={cn(
        // 11px, the size the countdown panel gives its own second line: this
        // is a subtitle under the figure it qualifies, and at `text-xs` the
        // widest of them (`↘ −390.000 €`) was the thing squeezing the name
        // column on a narrow phone.
        'nums flex items-center justify-end gap-0.5 text-[0.6875rem] whitespace-nowrap',
        value !== undefined && value > 0 && 'text-positive',
        value !== undefined && value < 0 && 'text-negative',
        (value === undefined || value === 0) && 'text-faint',
      )}
      title="Marktwertänderung in den letzten 24 Stunden"
    >
      {value !== undefined && value !== 0 && (
        <Icon size={11} aria-hidden="true" className="shrink-0" />
      )}
      {moneyDelta(value)}
      <span className="sr-only"> in den letzten 24 Stunden</span>
    </span>
  )
}

/**
 * **What the manager is asking over the market value**, as a percentage,
 * directly under his price.
 *
 * He names his own number, and how far it sits from what the player is worth
 * is the whole of what there is to judge about it — his listing has no clock,
 * so nothing else about it is changing. It is also what the [Manager
 * tab](./ManagerListingsTab.tsx) sorts on, and an ordering the reader cannot
 * see is a mystery. So it sits against the figure it qualifies, in the line
 * a computer listing spends on the overnight move; the end of the row now
 * carries the seller's face instead.
 *
 * A percentage rather than a sum: it is comparable between a five-hundred
 * thousand and a fifteen-million player, which the sort depends on. Rounded to
 * whole percent — a listing 0.4 % over is at the market value for every
 * purpose — and the **screen reader is told the direction in words**, because
 * a green/amber pair alone is unreadable to about one man in twelve.
 *
 * Amber for a premium rather than red: asking above the market value is what
 * buying from a manager normally costs, not an error — the same reading the
 * page's header gives amber, "allowed, and it costs you". Red is kept for what
 * Kickbase would refuse. Below the market value is green, the colour the app
 * spends on a figure in your favour, and *at* the market value stays quiet.
 *
 * A market value of zero has never been seen on the wire; it would divide by
 * it, and prints nothing rather than a `NaN`.
 */
function Premium({
  price,
  marketValue,
}: {
  price: number
  marketValue: number
}) {
  const premium =
    marketValue > 0 ? Math.round((price / marketValue - 1) * 100) : undefined

  if (premium === undefined) return null

  return (
    <span
      className={cn(
        // The same 11px as {@link Change}, whose line this one takes.
        'nums block text-[0.6875rem] font-medium whitespace-nowrap',
        premium > 0 && 'text-warning',
        premium < 0 && 'text-positive',
        premium === 0 && 'text-faint',
      )}
      title={`Preis gegen den Marktwert (${moneyDeltaExact(price - marketValue)})`}
    >
      {percentDelta(premium)}
      <span className="sr-only">
        {premium === 0
          ? ' — zum Marktwert'
          : premium > 0
            ? ' über dem Marktwert'
            : ' unter dem Marktwert'}
      </span>
    </span>
  )
}

/**
 * **Whose listing this is**, at the end of a manager's row — a face, and only
 * a face.
 *
 * It reads faster than the name it replaced on the row's second line: the
 * portraits are the ones the standings and the duels already wear, so the
 * league is recognised rather than read. The name stays for a screen reader
 * and on hover, which is where a face you do not recognise sends you anyway.
 *
 * Not a link, though a manager has a page: this whole panel sits inside the
 * bid button, and an anchor nested in a button is neither valid nor reliably
 * clickable. The row keeps its two targets — the portrait to the player, the
 * rest to the offer.
 */
function SellerPanel({
  seller,
}: {
  seller: NonNullable<MarketListing['seller']>
}) {
  return (
    <span className={PANEL} title={`Angeboten von ${seller.name}`}>
      <Avatar src={seller.image} name={seller.name} size={36} />
      <span className="sr-only">Angeboten von {seller.name}</span>
    </span>
  )
}

/** `+8 %`, `−4 %`, `0 %` — German spacing, and the app's minus sign. */
function percentDelta(value: number): string {
  if (value === 0) return '0 %'
  return `${value > 0 ? '+' : '−'}${String(Math.abs(value))} %`
}

/**
 * How long the listing has left, and when that is.
 *
 * Both, because they answer different questions: "3 Std." is what you plan
 * around, "22:48" is what you set an alarm for.
 *
 * Only Kickbase's listings get here — a manager's shows
 * {@link SellerPanel} — but the wire is the wire: an expiry that fails to
 * arrive on a listing with no seller falls back to a "runs until it sells"
 * wording rather than a dash that would read as a load still in flight.
 */
function Countdown({
  expiresAt,
  now,
}: {
  expiresAt: number | undefined
  now: number
}) {
  if (expiresAt === undefined) {
    return (
      <span className={PANEL}>
        <span className="text-[0.6875rem] leading-tight text-muted">offen</span>
        <span className="text-[0.625rem] leading-tight text-faint">
          bis Verkauf
        </span>
      </span>
    )
  }

  const secondsLeft = Math.round((expiresAt - now) / 1000)
  // Under an hour the listing is about to settle, and that is the one moment
  // the countdown is worth reading twice — so it takes the accent.
  const isUrgent = secondsLeft > 0 && secondsLeft < 3600

  return (
    <span className={PANEL}>
      <span
        className={cn(
          // `truncate`: this line is usually four characters of figure, but
          // for the second between expiry and the next poll it is the word
          // `abgelaufen`, which is wider than the panel.
          'nums w-full truncate text-[0.6875rem] leading-tight font-semibold',
          isUrgent ? 'text-accent' : 'text-ink',
        )}
      >
        {duration(secondsLeft)}
      </span>
      <span className="nums text-[0.625rem] leading-tight text-faint">
        {time(new Date(expiresAt).toISOString())}
      </span>
    </span>
  )
}
