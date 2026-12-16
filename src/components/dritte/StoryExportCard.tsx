import { ExportImagesProvider } from '@/components/dritte/ExportAvatar'
import type { ExportImages } from '@/components/dritte/exportImages'
import { StoryPage } from '@/components/dritte/StoryPage'
import {
  dayLabel,
  DRITTE_HALBZEIT,
  type StoryIdentity,
} from '@/lib/story/identity'
import type { AnyStoryPage } from '@/lib/story/types'

/**
 * **The card as it is shared** — a second copy of the page, laid out for a
 * picture rather than for a screen. See
 * [the docs](../../../docs/pages/dritte-halbzeit.md#teilen).
 *
 * ## Why a copy rather than a filter over the live card
 *
 * The obvious way round is to snapshot the node that is already on screen and
 * tell the library to skip the chrome. It was rejected for three reasons, each
 * of which would have cost a correct image:
 *
 *  1. **The live card is clipped.** A long page — a league of twelve, the
 *     honours — scrolls inside a box with a fixed height, and a snapshot of
 *     that node is a snapshot of the visible third, scrolled to wherever the
 *     reader left it. The brief asks for the whole card.
 *  2. **The live card is the phone's size.** The type scales with `vw`, so the
 *     same page shared from a small phone and a large one would be two
 *     different pictures. Here the width is fixed and the type pinned with it.
 *  3. **The live card is mid-animation.** The field is lifting into place and
 *     the big figure is counting up; both are settled here, the second by
 *     [`freezePage`](../../lib/dritteHalbzeit/share.ts).
 *
 * Against that, a copy costs one extra React render of a page that is a few
 * dozen nodes, off-screen, once per card. The chrome never has to be marked or
 * filtered, because it is simply not in this tree.
 *
 * ## What it adds
 *
 * One line the reader never sees on screen: the feature, the league and the
 * matchday, so a card that arrives in a group chat says where it came from.
 */

/**
 * The exported width, in CSS pixels. Rendered at `scale: 2`, so the PNG is
 * 1080 wide — a portrait story image, the size every chat app expects, and
 * sharp on any phone that made it.
 */
export const EXPORT_WIDTH = 540

/**
 * …and the shortest it may be: 1080 × 1920 at `scale: 2`. A card with three
 * lines on it would otherwise be a letterbox, and a story image is a portrait.
 * Long cards grow past it.
 */
export const EXPORT_MIN_HEIGHT = 960

export function StoryExportCard({
  page,
  leagueName,
  day,
  images,
  story = DRITTE_HALBZEIT,
}: {
  page: AnyStoryPage
  leagueName?: string
  day: number
  images: ExportImages
  /** Which story the card came out of — what the footer names on the left. */
  story?: StoryIdentity
}) {
  return (
    <ExportImagesProvider images={images}>
      <div
        data-dh-tone={page.tone}
        className="flex flex-col"
        style={{
          width: EXPORT_WIDTH,
          minHeight: EXPORT_MIN_HEIGHT,
          backgroundColor: 'var(--dh-field)',
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <StoryPage page={page} variant="export" />
        </div>
        <Footer leagueName={leagueName} day={day} story={story} />
      </div>
    </ExportImagesProvider>
  )
}

/**
 * The one thing in the image that is not on the card.
 *
 * It sits inside the page's own field and ink — a strip in a different colour
 * would read as a watermark stuck on afterwards, which is what it would be.
 * The rule above it is the same hairline the card uses everywhere else.
 */
function Footer({
  leagueName,
  day,
  story,
}: {
  leagueName?: string
  day: number
  story: StoryIdentity
}) {
  return (
    <div
      className="relative flex items-baseline justify-between gap-3 border-t px-5 py-3 text-xs font-medium"
      style={{
        backgroundColor: 'var(--dh-field)',
        borderColor: 'var(--dh-line)',
        color: 'var(--dh-dim)',
      }}
    >
      <span style={{ color: 'var(--dh-ink)' }}>{story.name}</span>
      <span className="nums min-w-0 truncate text-right">
        {leagueName === undefined ? '' : `${leagueName} · `}
        {dayLabel(story, day)}
      </span>
    </div>
  )
}
