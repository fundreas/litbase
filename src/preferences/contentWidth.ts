import type { ContentWidth } from '@/preferences/preferences'

/**
 * Put the chosen content width on the document. Idempotent.
 *
 * An attribute on `<html>` rather than a class handed to each component: the
 * content well, the bottom bar and the toast all have to be the *same* width
 * or they stop lining up, so they share one utility (`max-w-well`) and
 * `index.css` moves the variable behind it.
 *
 * `index.html` sets the same attribute before the first paint, so a reload
 * does not draw the page at one width and then jump to another.
 */
export function applyContentWidth(width: ContentWidth): void {
  document.documentElement.dataset.contentWidth = width
}
