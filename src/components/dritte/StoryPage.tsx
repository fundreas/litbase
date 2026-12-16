import type { ReactNode } from 'react'

import {
  BigFigure,
  CAPTION,
  FaceAvatar,
  FaceBlock,
  LineupPitch,
  StoryLine,
  StoryRow,
  Tally,
  TRAILING,
} from '@/components/dritte/StoryParts'
import { CardGlyph } from '@/components/player/statGlyphs'
import { cn } from '@/lib/cn'
import type {
  AnyStoryPage,
  CardSplit,
  DuoSide,
  Face,
  Figure,
  LeaderboardPage,
  LeaderboardRow,
} from '@/lib/story/types'

/**
 * **One page of the story**, drawn from the shape its builder chose.
 *
 * Six shapes between fifty-odd builders, deliberately: a report whose every
 * page is its own layout is a report nobody can read at speed, and the thing
 * that should change from page to page is the *number*, not where to look for
 * it. What varies is the field colour — which is information, see
 * [`index.css`](../../index.css) — and the one big figure.
 *
 * The page is built top-down: the kicker and the title are always in the same
 * place, so the reader's eye starts where it ended on the page before, and the
 * body fills whatever is left. On a tall phone the body is anchored to the
 * bottom of that space, which puts the figure where the thumb is not.
 *
 * The sixth shape, `index`, is the odd one: *Alle Karten* is navigation, so
 * its rows are real buttons and its body is read from the top rather than
 * weighted to the foot. The seventh, `lineup`, is never a page of the story
 * by itself: it is what a ranking row with a `detail` opens — an eleven on a
 * pitch.
 */
export function StoryPage({
  page,
  variant = 'screen',
  onSelect,
  onOpen,
}: {
  page: AnyStoryPage
  /**
   * What a row of the *Alle Karten* overview opens. Only the `index` shape
   * has rows to tap, so every other page ignores it.
   */
  onSelect?: (id: string) => void
  /**
   * What a ranking row with a `detail` page opens — see
   * [`RankRow`](../../lib/story/types.ts). Without it, and always in the
   * exported image, such a row is drawn as an ordinary one.
   */
  onOpen?: (page: AnyStoryPage) => void
  /**
   * `export` is the same card laid out for
   * [the shared image](./StoryExportCard.tsx): no viewport to fill and no
   * scrolling, so the article grows to its content instead of clipping it,
   * and the arrival animation — which a snapshot would catch mid-flight — is
   * off. Everything that makes the card *look* like itself is untouched.
   */
  variant?: 'screen' | 'export'
}) {
  const isExport = variant === 'export'
  /** The one shape that has to fit ten rows under its title. */
  const isCompact = page.shape === 'leaderboard'

  return (
    <article
      data-dh-tone={page.tone}
      // On the article rather than on a wrapper, because `[data-dh-tone]`
      // declares the type sizes and would win back over an inherited value.
      data-dh-export={isExport ? '' : undefined}
      className={cn(
        'relative flex w-full flex-col',
        isExport ? 'min-h-full' : 'h-full overflow-hidden',
      )}
      style={{
        backgroundColor: 'var(--dh-field)',
        color: 'var(--dh-ink)',
        animation: isExport
          ? undefined
          : 'dh-page-in 320ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* The floodlight. One soft source off the top-left corner, so the page
          has a direction of light rather than an even wash — a gradient across
          the whole box is the decoration this report does not need. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 80% at 12% 0%, var(--dh-glow) 0%, transparent 62%)',
          opacity: 0.55,
        }}
      />

      {/* The field's own texture: faint diagonal rules, like mown stripes on a
          pitch seen from the stand. Three degrees off vertical so they never
          line up with anything the layout does, and faint enough to read as
          paper rather than as a pattern. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'repeating-linear-gradient(93deg, var(--dh-ink) 0 1px, transparent 1px 22px)',
          opacity: 0.05,
        }}
      />

      <div className="relative flex min-h-0 flex-1 flex-col px-5 pt-4">
        <header
          className={cn(
            'shrink-0',
            // A leaderboard needs the height for its ten rows, so the tile
            // moves beside the title rather than sitting on top of it.
            isCompact && 'flex items-start gap-3',
          )}
        >
          {page.emoji !== undefined && (
            <span
              aria-hidden="true"
              className={cn(
                'flex shrink-0 items-center justify-center rounded-2xl',
                isCompact ? 'mt-1 h-9 w-9 text-xl' : 'mb-2 h-11 w-11 text-2xl',
              )}
              style={{
                /* The glyph sits on an ink tile rather than on the field, so
                   it keeps its own contrast whichever field it lands on — and
                   the tile is what gives each page a badge recognisable at a
                   glance while scrubbing the segments. Tipped four degrees,
                   because a sticker is never put on straight. */
                backgroundColor: 'var(--dh-ink)',
                boxShadow: '0 6px 18px rgb(0 0 0 / 0.25)',
                rotate: '-4deg',
              }}
            >
              {page.emoji}
            </span>
          )}
          <div className="min-w-0">
            {page.kicker !== undefined && (
              <p
                className="text-sm font-medium"
                style={{ color: 'var(--dh-dim)' }}
              >
                {page.kicker}
              </p>
            )}
            <h2
              className="mt-1 max-w-[17ch] leading-[0.98] font-black tracking-[-0.03em]"
              style={{
                color: 'var(--dh-ink)',
                fontSize: 'var(--dh-title-size)',
              }}
            >
              {page.title}
            </h2>
            {/* A short rule under the title, in the page's accent — the one bit
              of chrome marking where the heading ends and the figures begin.
              It is what makes the block read as a poster's masthead rather
              than as a paragraph. */}
            <span
              aria-hidden="true"
              className={cn(
                'block h-1 w-12 rounded-full',
                isCompact ? 'mt-2' : 'mt-3',
              )}
              style={{ backgroundColor: 'var(--dh-accent)' }}
            />
          </div>
        </header>

        {/*
          **The body scrolls; the masthead and the footnote do not.**

          The scroll lives on this box and the bottom-weighting on an inner one
          that is `min-h-full`. They look identical when the content fits — it
          sits at the foot of the space, which is where a poster's figures
          belong — and they are not the same when it does not.
          `justify-content: flex-end` directly on a scroll container overflows
          it **upwards, past its own start edge**, and nothing can scroll to
          content above its start: a league of twelve managers simply lost its
          top rows with no way to reach them. Given a minimum height instead,
          the inner box grows past the viewport and the overflow goes
          downwards, where scrolling works.

          `touch-action: pan-y` hands vertical drags to the browser and keeps
          horizontal ones for the player's own page turn.
        */}
        {/* The exported copy has no viewport to overflow: it is as tall as it
            needs to be, so the scroll box would only ever clip it. */}
        <div
          className={cn(
            'min-h-0 flex-1',
            !isExport && 'overflow-x-hidden overflow-y-auto overscroll-contain',
          )}
          style={isExport ? undefined : { touchAction: 'pan-y' }}
        >
          <div
            className={cn(
              'flex min-h-full flex-col',
              isCompact ? 'py-3' : 'py-5',
              // A list of links is read from the top; a figure belongs at the
              // foot of the space, where a poster puts it.
              page.shape === 'index' ? 'justify-start' : 'justify-end',
            )}
          >
            <Body
              page={page}
              onSelect={onSelect}
              onOpen={isExport ? undefined : onOpen}
            />
          </div>
        </div>

        {page.note !== undefined && (
          <p
            className={cn(
              'shrink-0 border-t text-sm',
              isCompact ? 'py-2 leading-snug' : 'py-3',
            )}
            style={{ borderColor: 'var(--dh-line)', color: 'var(--dh-dim)' }}
          >
            {page.note}
          </p>
        )}
        {/* The notch, which the shared image does not have. */}
        {!isExport && <div className="pb-safe" />}
      </div>
    </article>
  )
}

/** The podium, for the first three honours of the closing page. */
const MEDALS = ['🥇', '🥈', '🥉'] as const

function Body({
  page,
  onSelect,
  onOpen,
}: {
  page: AnyStoryPage
  onSelect?: (id: string) => void
  onOpen?: (page: AnyStoryPage) => void
}) {
  switch (page.shape) {
    case 'stat':
      return (
        <div className="flex flex-1 flex-col gap-5">
          {/* The same stage the season's rankings put their winner on: the
              subject and the figure centred in whatever height the lines
              leave, rather than stacked at the foot under an empty page. */}
          <Stage
            face={page.face}
            isViewer={page.face?.isViewer === true}
            figure={page.figure}
            figureSize="lg"
          />
          {page.lines.length > 0 && (
            <ul className="flex flex-col">
              {page.lines.map((line, index) => (
                <StoryLine key={index} {...line} />
              ))}
            </ul>
          )}
          {/* The runners-up: the same rows a ranking uses, under a small
              heading, so "and who was next" is answered on the page that
              raised it. */}
          {page.runnersUp !== undefined && page.runnersUp.rows.length > 0 && (
            <div>
              <p
                className="border-t pt-3 text-xs font-semibold tracking-wide uppercase"
                style={{
                  borderColor: 'var(--dh-line)',
                  color: 'var(--dh-dim)',
                }}
              >
                {page.runnersUp.label}
              </p>
              <ol className="flex flex-col">
                {page.runnersUp.rows.map((row) => (
                  <StoryRow
                    key={row.id}
                    face={row.face}
                    value={row.value}
                    secondary={row.secondary}
                    bar={row.bar}
                    isViewer={row.isViewer === true}
                    tone={row.tone}
                  />
                ))}
              </ol>
            </div>
          )}
        </div>
      )

    case 'duo':
      return (
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <Side side={page.left} />
            <VersusMark />
            <Side side={page.right} />
          </div>
          {page.middle !== undefined && (
            <p
              className="nums border-t pt-3 text-sm font-semibold"
              style={{ borderColor: 'var(--dh-line)', color: 'var(--dh-dim)' }}
            >
              {page.middle}
            </p>
          )}
          {page.lines.length > 0 && (
            <ul className="flex flex-col">
              {page.lines.map((line, index) => (
                <StoryLine key={index} {...line} />
              ))}
            </ul>
          )}
        </div>
      )

    case 'rank': {
      const hero = rankHero(page)
      const rows = hero === undefined ? page.rows : page.rows.slice(1)
      return (
        <div className="flex flex-1 flex-col gap-4">
          {/* The stage, as on every other shape: the headline figure where
              the page has one, the list's own first place where it is a
              ranking. See {@link rankHero}. */}
          {page.figure !== undefined ? (
            <Stage
              face={undefined}
              isViewer={false}
              figure={page.figure}
              figureSize="lg"
            />
          ) : (
            hero !== undefined && (
              <Stage
                face={hero.face}
                isViewer={hero.isViewer === true}
                text={hero.value}
                tone={hero.tone}
                pill={hero.secondary}
              />
            )
          )}
          <ul className="flex flex-col">
            {rows.map((row) => {
              const detail = row.detail
              return (
                <StoryRow
                  key={row.id}
                  face={row.face}
                  value={row.value}
                  secondary={row.secondary}
                  bar={row.bar}
                  isViewer={row.isViewer === true}
                  tone={row.tone}
                  onOpen={
                    detail === undefined || onOpen === undefined
                      ? undefined
                      : () => {
                          onOpen(detail)
                        }
                  }
                />
              )
            })}
          </ul>
        </div>
      )
    }

    case 'leaderboard':
      return <Leaderboard page={page} />

    case 'lineup':
      return (
        <div className="flex flex-col gap-4">
          <BigFigure figure={page.figure} size="md" />
          <LineupPitch formation={page.formation} rows={page.rows} />
          {page.lines.length > 0 && (
            <ul className="flex flex-col">
              {page.lines.map((line, index) => (
                <StoryLine key={index} {...line} />
              ))}
            </ul>
          )}
          {page.out !== undefined && page.out.rows.length > 0 && (
            <div>
              <p
                className="border-t pt-3 text-xs font-semibold tracking-wide uppercase"
                style={{
                  borderColor: 'var(--dh-line)',
                  color: 'var(--dh-dim)',
                }}
              >
                {page.out.label}
              </p>
              <ol className="flex flex-col">
                {page.out.rows.map((row) => (
                  <StoryRow
                    key={row.id}
                    face={row.face}
                    value={row.value}
                    secondary={row.secondary}
                    isViewer={row.isViewer === true}
                    tone={row.tone}
                  />
                ))}
              </ol>
            </div>
          )}
        </div>
      )

    case 'tally':
      return (
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-3">
            {page.groups.map((group) => (
              <li
                key={group.label}
                className="flex flex-col gap-1.5 border-t pt-3"
                style={{ borderColor: 'var(--dh-line)' }}
              >
                <span
                  className="flex items-baseline justify-between gap-3 text-sm font-medium"
                  style={{ color: 'var(--dh-dim)' }}
                >
                  {group.label}
                  <span
                    className="nums text-sm font-bold"
                    style={{ color: 'var(--dh-ink)' }}
                  >
                    {group.count}
                  </span>
                </span>
                <Tally count={group.count} />
              </li>
            ))}
          </ul>
          {page.worst !== undefined && (
            <div
              className="flex items-center gap-3 border-t pt-4"
              style={{ borderColor: 'var(--dh-line)' }}
            >
              <FaceBlock face={page.worst.face} size={40} />
              <span
                className="nums ml-auto shrink-0 text-sm font-bold whitespace-nowrap"
                style={{ color: 'var(--dh-ink)' }}
              >
                {page.worst.value}
              </span>
            </div>
          )}
        </div>
      )

    case 'index':
      return (
        <ul className="flex flex-col">
          {page.entries.map((entry) => (
            <li key={entry.id}>
              {/* A real button, and it stops the click reaching the player's
                  tap layer — otherwise opening a card and turning the page
                  would be the same gesture. */}
              <button
                type="button"
                className="flex w-full items-center gap-3 border-t py-3 text-left transition-opacity hover:opacity-70"
                style={{ borderColor: 'var(--dh-line)' }}
                onClick={(event) => {
                  event.stopPropagation()
                  onSelect?.(entry.id)
                }}
              >
                <span
                  aria-hidden="true"
                  className="w-6 shrink-0 text-center text-lg"
                >
                  {entry.emoji ?? '•'}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className="block truncate text-sm font-black"
                    style={{ color: 'var(--dh-ink)' }}
                  >
                    {entry.title}
                  </span>
                  {entry.kicker !== undefined && (
                    <span
                      className="block truncate text-xs"
                      style={{ color: 'var(--dh-dim)' }}
                    >
                      {entry.kicker}
                    </span>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-sm"
                  style={{ color: 'var(--dh-accent)' }}
                >
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      )

    case 'finale':
      return (
        <ul className="flex flex-col gap-3">
          {page.titles.map((entry, index) => (
            <li
              key={entry.managerId}
              className="flex items-center gap-3 border-t pt-3"
              style={{ borderColor: 'var(--dh-line)' }}
            >
              {/* The honours are already handed out in order of what they are
                  worth, so the first three get the podium's own glyphs — the
                  one place in the report where a rank is drawn rather than
                  spelled. Below third there is no medal, because there is no
                  fourth medal. */}
              <span
                aria-hidden="true"
                className="w-5 shrink-0 text-center text-base"
              >
                {MEDALS[index] ?? ''}
              </span>
              <FaceBlock face={entry.face} size={40} />
              {/* The honour and what earned it. Both wrap — an honour cut
                  short is a word nobody can place, and *3 Vorlagen in der
                  Elf* said in half is worse than said in two lines. The
                  column's own rules are {@link TRAILING}. */}
              <span className={cn('ml-auto text-right', TRAILING)}>
                <span
                  className={cn('block text-sm font-black', CAPTION)}
                  style={{ color: 'var(--dh-ink)' }}
                >
                  {entry.title}
                </span>
                <span
                  className={cn('nums block text-xs', CAPTION)}
                  style={{ color: 'var(--dh-dim)' }}
                >
                  {entry.detail}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )
  }
}

/**
 * **The mark between two sides.**
 *
 * It was a slash, which read as a fraction rather than as a fixture. This is
 * the thing a matchday poster puts between two names: a struck **VS** on a
 * disc, with a hairline running out to either side so the two faces read as
 * being held apart rather than merely listed next to each other.
 *
 * Drawn in SVG rather than set as text so the strike-through stays centred on
 * the letterforms at any size, and so the rules can bleed past the disc
 * without a second element to position. `aria-hidden`: a screen reader is
 * given the two sides and the margin between them in words, and "VS" adds
 * nothing to that.
 */
function VersusMark() {
  return (
    <span
      aria-hidden="true"
      className="relative mt-11 flex shrink-0 items-center justify-center"
      style={{ width: 40, height: 40 }}
    >
      {/* The rules, running out to the faces either side. */}
      <span
        className="absolute top-1/2 -left-3 h-px w-3"
        style={{ backgroundColor: 'var(--dh-line)' }}
      />
      <span
        className="absolute top-1/2 -right-3 h-px w-3"
        style={{ backgroundColor: 'var(--dh-line)' }}
      />
      <svg viewBox="0 0 40 40" width={40} height={40}>
        <circle
          cx={20}
          cy={20}
          r={18}
          fill="none"
          stroke="var(--dh-line)"
          strokeWidth={1}
        />
        <circle
          cx={20}
          cy={20}
          r={18}
          fill="none"
          stroke="var(--dh-accent)"
          strokeWidth={1.5}
          strokeLinecap="round"
          /* An arc rather than a ring: a closed circle reads as a button, and
             the gap is what makes it look drawn on. */
          strokeDasharray="34 79"
          transform="rotate(-70 20 20)"
        />
        <text
          x={20}
          y={21}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={14}
          fontWeight={900}
          letterSpacing={-0.5}
          fill="var(--dh-ink)"
        >
          VS
        </text>
        <line
          x1={7}
          y1={25}
          x2={33}
          y2={15}
          stroke="var(--dh-accent)"
          strokeWidth={1.5}
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}

function Side({ side }: { side: DuoSide }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <FaceBlock face={side.face} size={44} align="center" />
      <div className="text-center">
        <span
          className="nums block leading-none font-black tracking-[-0.04em]"
          style={{
            fontSize: 'var(--dh-duo-size)',
            color:
              side.verdict === 'win'
                ? 'var(--dh-win)'
                : side.verdict === 'loss'
                  ? 'var(--dh-loss)'
                  : 'var(--dh-ink)',
          }}
        >
          {side.figure.value}
        </span>
        {/* Centred under the figure with the whole half of the row to itself,
            so there is no reason to cut it: it wraps. */}
        {side.label !== undefined && (
          <span
            className={cn('mt-1 block text-xs font-semibold', CAPTION)}
            style={{ color: 'var(--dh-dim)' }}
          >
            {side.label}
          </span>
        )}
      </div>
    </div>
  )
}

/**
 * **The winner on a stage, two medals beside each other, the rest as a
 * table** — the [Saison-Wrapped](../../../docs/pages/saison-wrapped.md)'s one
 * shape.
 *
 * Three tiers, because a top twenty read as twenty equal lines is a
 * spreadsheet:
 *
 *  1. **Place one, centred.** A large face inside two rings — a spotlight
 *     rather than a row — with the name under it and the figure counting up.
 *     It takes **whatever height the list leaves**: a card of four managers
 *     gives it most of the page, a card of twenty players gives it just what
 *     it needs. Before, the block sat at the foot of the page under a third of
 *     a screen of nothing.
 *  2. **Places two and three as tiles**, side by side with their medals.
 *  3. **Everybody else one dense line each**, down to place twenty.
 *
 * A long list scrolls with the stage, like every other page's body; it is
 * never cut to fit.
 */
function Leaderboard({ page }: { page: LeaderboardPage<string> }) {
  const { leader } = page
  const podium = page.rows.slice(0, 2)
  const rest = page.rows.slice(2)
  const isViewer = leader.isViewer === true

  return (
    <div className="flex flex-1 flex-col gap-3">
      <Stage
        face={leader.face}
        isViewer={isViewer}
        figure={leader.figure}
        figureSize="md"
        medal="🥇"
        pill={
          leader.cards !== undefined ? (
            <Cards split={leader.cards} size={12} />
          ) : (
            leader.secondary
          )
        }
      />

      {podium.length > 0 && (
        <ol
          className={cn(
            'grid gap-2',
            podium.length > 1 ? 'grid-cols-2' : 'grid-cols-1',
          )}
        >
          {podium.map((row) => (
            <PodiumTile key={row.id} row={row} />
          ))}
        </ol>
      )}

      {rest.length > 0 && (
        <ol
          className="flex flex-col border-t"
          style={{ borderColor: 'var(--dh-line)' }}
        >
          {rest.map((row) => (
            <DenseRow key={row.id} row={row} />
          ))}
        </ol>
      )}
    </div>
  )
}

/**
 * **Whether a list's first row is a winner**, and so belongs on the stage.
 *
 * A `rank` page is an ordered list, and not every order is a ranking: a
 * weekend's kick-off slots run by the clock, the duel pairings by the draw.
 * Nothing on the page says which it is — except the **bars**. A builder that
 * ranks draws each row's bar against the best, so in a ranking the first bar
 * is the longest; a list in any other order either has no bars or does not
 * start on its longest. That is read here, and a builder that knows better
 * says so with `hero`.
 *
 * Never with a headline figure, which already is the page's hero; never a
 * row that opens a page of its own, which has to stay a button; and never a
 * list of one.
 */
function rankHero(
  page: AnyStoryPage & { shape: 'rank' },
): (typeof page.rows)[number] | undefined {
  const first = page.rows[0]
  if (first === undefined || page.rows.length < 2) return undefined
  if (page.figure !== undefined || first.detail !== undefined) return undefined
  if (page.hero !== undefined) return page.hero ? first : undefined
  const bar = first.bar
  if (bar === undefined || bar <= 0) return undefined
  return page.rows.every((row) => (row.bar ?? 0) <= bar) ? first : undefined
}

/**
 * **The stage**: one subject, centred, under a spotlight — and the figure
 * that is theirs.
 *
 * A large face inside a ring and a glow in the page's accent, the name under
 * it, the figure counting up, and one short line as a pill. It grows into
 * **whatever height the rest of the page leaves** (`flex-1`), so a page with
 * little under it is a poster and a page with a long list is a header.
 *
 * Shared by the [season's rankings](../../../docs/pages/saison-wrapped.md),
 * where the subject is place one and wears the medal, and by every `stat`
 * page of the two matchday stories. A page without a face is the figure
 * alone, centred the same way.
 */
function Stage({
  face,
  isViewer,
  figure,
  figureSize = 'md',
  text,
  tone,
  medal,
  pill,
}: {
  face: Face | undefined
  isViewer: boolean
  /** The number, counting up — or `text`, for a row that only has a string. */
  figure?: Figure
  figureSize?: 'lg' | 'md'
  /** A figure already spelled out: `+3,2 Mio. €`, `2 Tore`. */
  text?: string
  tone?: 'positive' | 'negative'
  medal?: string
  pill?: ReactNode
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-2 text-center">
      {face !== undefined && (
        <>
          <span className="relative flex items-center justify-center">
            <span
              aria-hidden="true"
              className="absolute h-[168px] w-[168px] rounded-full"
              style={{
                background:
                  'radial-gradient(closest-side, var(--dh-accent) 0%, transparent 100%)',
                opacity: 0.22,
              }}
            />
            <span
              aria-hidden="true"
              className="absolute h-[132px] w-[132px] rounded-full border"
              style={{ borderColor: 'var(--dh-line)' }}
            />
            <span
              className={cn(
                'relative m-[14px]',
                face.square === true ? 'rounded-2xl' : 'rounded-full',
              )}
              style={{
                boxShadow: isViewer
                  ? '0 0 0 3px var(--dh-accent), 0 10px 28px rgb(0 0 0 / 0.35)'
                  : face.square === true
                    ? undefined
                    : '0 0 0 2px var(--dh-ink), 0 10px 28px rgb(0 0 0 / 0.35)',
              }}
            >
              <FaceAvatar face={face} size={96} />
              {medal !== undefined && (
                <span
                  aria-hidden="true"
                  className="absolute -right-2 -bottom-1 text-3xl leading-none"
                  style={{ rotate: '8deg' }}
                >
                  {medal}
                </span>
              )}
            </span>
          </span>

          <span className="max-w-full min-w-0">
            <span
              className="block truncate text-2xl leading-tight font-black tracking-[-0.02em]"
              style={{ color: 'var(--dh-ink)' }}
            >
              {face.name}
            </span>
            {face.sub !== undefined && face.sub !== '' && (
              <span
                className="line-clamp-2 block text-xs leading-snug text-pretty"
                style={{ color: 'var(--dh-dim)' }}
              >
                {face.sub}
              </span>
            )}
          </span>
        </>
      )}

      {figure !== undefined && (
        <div className={cn('max-w-full', face !== undefined && 'mt-1')}>
          <BigFigure figure={figure} size={figureSize} />
        </div>
      )}
      {text !== undefined && (
        <div
          className="nums mt-1 max-w-full leading-[0.95] font-black tracking-[-0.04em] text-balance break-words"
          style={{
            color: toneColor(tone),
            // A spelled-out figure carries its unit, so it is set a step
            // below a bare number or `+12,4 Mio. €` would not fit the page.
            fontSize: 'calc(var(--dh-figure-size-md) * 0.8)',
          }}
        >
          {text}
        </div>
      )}

      {pill !== undefined && pill !== '' && (
        <span
          className={cn(
            'nums rounded-full border px-3 py-1 text-xs font-semibold',
            CAPTION,
          )}
          style={{ borderColor: 'var(--dh-line)', color: 'var(--dh-ink)' }}
        >
          {pill}
        </span>
      )}
    </div>
  )
}

/** The figure of a row, in the colour its tone asks for. */
function toneColor(tone: LeaderboardRow['tone']): string {
  return tone === 'positive'
    ? 'var(--dh-win)'
    : tone === 'negative'
      ? 'var(--dh-loss)'
      : 'var(--dh-ink)'
}

/**
 * Places two and three: a tile each, the medal read off the **place** rather
 * than the position — two managers level on second both wear silver.
 */
function PodiumTile({ row }: { row: LeaderboardRow }) {
  const medal = MEDALS[row.rank - 1]
  return (
    <li
      className="flex min-w-0 flex-col gap-1.5 rounded-2xl border p-2.5"
      style={{
        borderColor:
          row.isViewer === true ? 'var(--dh-accent)' : 'var(--dh-line)',
        backgroundColor: 'rgb(0 0 0 / 0.14)',
      }}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="relative shrink-0">
          <FaceAvatar face={row.face} size={34} />
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -bottom-1 text-sm leading-none"
          >
            {medal ?? ''}
          </span>
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span
            className="block truncate text-[13px] font-bold"
            style={{ color: 'var(--dh-ink)' }}
          >
            {row.face.name}
          </span>
          {row.face.sub !== undefined && row.face.sub !== '' && (
            <span
              className="block truncate text-[11px]"
              style={{ color: 'var(--dh-dim)' }}
            >
              {row.face.sub}
            </span>
          )}
        </span>
        {medal === undefined && (
          <span
            className="nums shrink-0 text-xs font-bold"
            style={{ color: 'var(--dh-dim)' }}
          >
            {row.rank}
          </span>
        )}
      </span>
      <span className="min-w-0 leading-tight">
        <span
          className="nums block truncate text-base font-black"
          style={{ color: toneColor(row.tone) }}
        >
          {row.value}
        </span>
        {row.cards !== undefined ? (
          <span
            className="nums block text-[11px]"
            style={{ color: 'var(--dh-dim)' }}
          >
            <Cards split={row.cards} size={10} />
          </span>
        ) : (
          row.secondary !== undefined && (
            <span
              className="nums block truncate text-[11px]"
              style={{ color: 'var(--dh-dim)' }}
            >
              {row.secondary}
            </span>
          )
        )}
      </span>
    </li>
  )
}

/** One place below the leader: a single line, two where it has a caption. */
function DenseRow({ row }: { row: LeaderboardRow }) {
  const isViewer = row.isViewer === true
  return (
    <li
      className="flex items-center gap-2 py-[3px]"
      style={
        isViewer
          ? {
              boxShadow: 'inset 2px 0 0 var(--dh-accent)',
              paddingLeft: 6,
            }
          : undefined
      }
    >
      <span
        className="nums w-5 shrink-0 text-right text-xs font-bold"
        style={{ color: 'var(--dh-dim)' }}
      >
        {row.rank}
      </span>
      <span className="shrink-0">
        <FaceAvatar face={row.face} size={22} />
      </span>
      <span className="min-w-0 flex-1 truncate text-[13px] leading-tight">
        <span className="font-bold" style={{ color: 'var(--dh-ink)' }}>
          {row.face.name}
        </span>
        {row.face.sub !== undefined && row.face.sub !== '' && (
          <span style={{ color: 'var(--dh-dim)' }}> · {row.face.sub}</span>
        )}
      </span>
      <span className="ml-auto max-w-[55%] shrink-0 text-right leading-tight">
        <span
          className="nums block text-[13px] font-bold whitespace-nowrap"
          style={{ color: toneColor(row.tone) }}
        >
          {row.value}
        </span>
        {row.cards !== undefined ? (
          <span
            className="nums block text-[11px]"
            style={{ color: 'var(--dh-dim)' }}
          >
            <Cards split={row.cards} size={10} className="justify-end" />
          </span>
        ) : (
          row.secondary !== undefined && (
            <span
              className="nums block truncate text-[11px]"
              style={{ color: 'var(--dh-dim)' }}
            >
              {row.secondary}
            </span>
          )
        )}
      </span>
    </li>
  )
}

/**
 * **Bookings as the cards they were**: a count and the app's own
 * [card mark](../player/statGlyphs.tsx) per colour, a dot between them. A
 * colour nobody was shown is left out, so a row of three yellows is one count
 * and one rectangle.
 */
function Cards({
  split,
  size,
  className,
}: {
  split: CardSplit
  size: number
  className?: string
}) {
  const parts = [
    { tone: 'yellow', count: split.yellow, label: 'Gelb' },
    { tone: 'split', count: split.secondYellow, label: 'Gelb-Rot' },
    { tone: 'red', count: split.red, label: 'Rot' },
  ] as const
  const shown = parts.filter((part) => part.count > 0)
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      {shown.map((part, index) => (
        <span key={part.tone} className="inline-flex items-center gap-1">
          {index > 0 && <span aria-hidden="true">·</span>}
          <span aria-label={`${String(part.count)}× ${part.label}`}>
            <span aria-hidden="true">{part.count}</span>
          </span>
          <CardGlyph tone={part.tone} size={size} />
        </span>
      ))}
    </span>
  )
}
