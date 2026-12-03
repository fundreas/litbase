import {
  BigFigure,
  FaceBlock,
  StoryLine,
  StoryRow,
  Tally,
} from '@/components/dritte/StoryParts'
import { cn } from '@/lib/cn'
import type { DuoSide, ReportPage } from '@/lib/dritteHalbzeit/types'

/**
 * **One page of the story**, drawn from the shape its builder chose.
 *
 * Five shapes between thirty-odd builders, deliberately: a report whose every
 * page is its own layout is a report nobody can read at speed, and the thing
 * that should change from page to page is the *number*, not where to look for
 * it. What varies is the field colour — which is information, see
 * [`index.css`](../../index.css) — and the one big figure.
 *
 * The page is built top-down: the kicker and the title are always in the same
 * place, so the reader's eye starts where it ended on the page before, and the
 * body fills whatever is left. On a tall phone the body is anchored to the
 * bottom of that space, which puts the figure where the thumb is not.
 */
export function StoryPage({
  page,
  bottomInset = false,
}: {
  page: ReportPage
  /** Leave room at the foot for the player's *Nochmal* button. */
  bottomInset?: boolean
}) {
  return (
    <article
      data-dh-tone={page.tone}
      className="relative flex h-full w-full flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--dh-field)',
        color: 'var(--dh-ink)',
        animation: 'dh-page-in 320ms cubic-bezier(0.22, 1, 0.36, 1)',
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

      <div className="relative flex min-h-0 flex-1 flex-col px-5 pt-4">
        <header className="shrink-0">
          {page.kicker !== undefined && (
            <p
              className="text-sm font-medium"
              style={{ color: 'var(--dh-dim)' }}
            >
              {page.kicker}
            </p>
          )}
          <h2
            className="mt-1 max-w-[17ch] text-[clamp(1.75rem,8vw,2.5rem)] leading-[0.98] font-black tracking-[-0.03em]"
            style={{ color: 'var(--dh-ink)' }}
          >
            {page.title}
          </h2>
        </header>

        <div className="flex min-h-0 flex-1 flex-col justify-end overflow-y-auto py-5">
          <Body page={page} />
        </div>

        {page.note !== undefined && (
          <p
            className="shrink-0 border-t py-3 text-sm"
            style={{ borderColor: 'var(--dh-line)', color: 'var(--dh-dim)' }}
          >
            {page.note}
          </p>
        )}
        <div className={cn('pb-safe', bottomInset && 'pb-20')} />
      </div>
    </article>
  )
}

function Body({ page }: { page: ReportPage }) {
  switch (page.shape) {
    case 'stat':
      return (
        <div className="flex flex-col gap-5">
          {page.face !== undefined && <FaceBlock face={page.face} />}
          <BigFigure figure={page.figure} />
          {page.lines.length > 0 && (
            <ul className="flex flex-col">
              {page.lines.map((line, index) => (
                <StoryLine key={index} {...line} />
              ))}
            </ul>
          )}
        </div>
      )

    case 'duo':
      return (
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <Side side={page.left} />
            <div
              className="mt-10 shrink-0 text-center text-xs font-semibold"
              style={{ color: 'var(--dh-dim)' }}
            >
              <span className="block text-lg leading-none opacity-50">/</span>
            </div>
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

    case 'rank':
      return (
        <div className="flex flex-col gap-4">
          {page.figure !== undefined && (
            <BigFigure figure={page.figure} size="md" />
          )}
          <ul className="flex flex-col">
            {page.rows.map((row) => (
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
          </ul>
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
                className="nums ml-auto shrink-0 text-sm font-bold"
                style={{ color: 'var(--dh-ink)' }}
              >
                {page.worst.value}
              </span>
            </div>
          )}
        </div>
      )

    case 'finale':
      return (
        <ul className="flex flex-col gap-3">
          {page.titles.map((entry) => (
            <li
              key={entry.managerId}
              className="flex items-center gap-3 border-t pt-3"
              style={{ borderColor: 'var(--dh-line)' }}
            >
              <FaceBlock face={entry.face} size={40} />
              <span className="ml-auto min-w-0 shrink-0 text-right">
                <span
                  className="block truncate text-sm font-black"
                  style={{ color: 'var(--dh-ink)' }}
                >
                  {entry.title}
                </span>
                <span
                  className="nums block truncate text-xs"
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

function Side({ side }: { side: DuoSide }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <FaceBlock face={side.face} size={44} align="center" />
      <div className="text-center">
        <span
          className={cn(
            'nums block text-[clamp(2rem,11vw,3rem)] leading-none font-black tracking-[-0.04em]',
          )}
          style={{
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
        {side.label !== undefined && (
          <span
            className="mt-1 block truncate text-xs font-semibold"
            style={{ color: 'var(--dh-dim)' }}
          >
            {side.label}
          </span>
        )}
      </div>
    </div>
  )
}
