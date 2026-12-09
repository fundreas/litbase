import {
  Bandage,
  Cross,
  Dumbbell,
  FileSignature,
  HeartPulse,
  LogOut,
  MessageCircleQuestion,
  MessagesSquare,
  Newspaper,
  RectangleVertical,
  Shirt,
  UserX,
  type LucideIcon,
} from 'lucide-react'

import { newsCategory, type NewsCategory } from '@/lib/ligainsider/category'

/**
 * How one [category](../../lib/ligainsider/category.ts) is drawn: an icon, and
 * the colour that says whether it is good or bad news for whoever owns the
 * player.
 *
 * `text` is for the icon on the page's own background, `badge` for the filled
 * dot in the corner of a portrait. Both are spelled out because Tailwind only
 * ships the class names it can read in the source.
 *
 * `other` is the general news icon — what an unknown category gets, and what
 * every row had before categories were drawn at all.
 */
const LOOK: Record<
  NewsCategory,
  { icon: LucideIcon; text: string; badge: string; filled?: boolean }
> = {
  misc: { icon: MessagesSquare, text: 'text-faint', badge: 'bg-muted' },
  doubtful: { icon: Bandage, text: 'text-warning', badge: 'bg-warning' },
  doubtfulSerious: {
    icon: Bandage,
    text: 'text-negative',
    badge: 'bg-negative',
  },
  injured: { icon: Cross, text: 'text-negative', badge: 'bg-negative' },
  rehab: { icon: Dumbbell, text: 'text-warning', badge: 'bg-warning' },
  fit: { icon: HeartPulse, text: 'text-positive', badge: 'bg-positive' },
  notInSquad: { icon: UserX, text: 'text-negative', badge: 'bg-negative' },
  lineup: { icon: Shirt, text: 'text-accent', badge: 'bg-accent' },
  redCard: {
    icon: RectangleVertical,
    text: 'text-negative',
    badge: 'bg-negative',
    filled: true,
  },
  yellowCard: {
    icon: RectangleVertical,
    text: 'text-gold',
    badge: 'bg-gold',
    filled: true,
  },
  yellowRedCard: {
    icon: RectangleVertical,
    text: 'text-negative',
    badge: 'bg-gold',
    filled: true,
  },
  contract: { icon: FileSignature, text: 'text-muted', badge: 'bg-muted' },
  rumour: {
    icon: MessageCircleQuestion,
    text: 'text-muted',
    badge: 'bg-muted',
  },
  leftLeague: { icon: LogOut, text: 'text-muted', badge: 'bg-muted' },
  other: { icon: Newspaper, text: 'text-faint', badge: 'bg-accent' },
}

/**
 * **The category of a ligainsider article, as an icon.**
 *
 * Takes the article's `tag` as it was read off the page and draws whatever
 * that maps to — the general news icon when it maps to nothing.
 *
 * Two shapes, one table:
 *
 *  - `inline` — the bare icon in its colour, for a meta line;
 *  - `badge` — a filled dot with the icon knocked out of it, for the corner of
 *    a portrait in the [feed](../events/ActivityFeed.tsx), where it is also
 *    what tells a news row from a transfer of the same player.
 *
 * Decorative either way: the category is in the row's text wherever there is
 * room for it, and the `title` carries it where there is not.
 */
export function NewsCategoryIcon({
  tag,
  variant = 'inline',
  size = 13,
  className,
}: {
  tag: string | undefined
  variant?: 'inline' | 'badge'
  size?: number
  className?: string
}) {
  const look = LOOK[newsCategory(tag)]
  const Icon = look.icon
  const title = tag?.replace(/\s+/g, ' ').trim()

  if (variant === 'badge') {
    return (
      <span
        aria-hidden="true"
        title={title}
        className={[
          'flex h-4 w-4 items-center justify-center rounded-full',
          'text-canvas ring-2 ring-surface',
          look.badge,
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <Icon
          size={9}
          strokeWidth={2.5}
          fill={look.filled === true ? 'currentColor' : 'none'}
        />
      </span>
    )
  }

  return (
    <span
      aria-hidden="true"
      title={title}
      className={['inline-flex shrink-0', look.text, className]
        .filter(Boolean)
        .join(' ')}
    >
      <Icon size={size} fill={look.filled === true ? 'currentColor' : 'none'} />
    </span>
  )
}
