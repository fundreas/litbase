import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

/**
 * The tick that arms a confirm button — for the actions that cannot be undone.
 *
 * A confirmation dialog asks "are you sure" and is answered by the same reflex
 * that opened it: two taps in the same place, half a second apart. The tick is
 * a second, **different** target with a sentence of its own, so the answer has
 * to be read and given somewhere else before the button will take a tap. It
 * works the same with a mouse, a finger and a keyboard, which the two-second
 * hold it replaced did not: holding a mouse button down is nobody's habit, and
 * on a phone a long press competes with the system's own.
 *
 * The caller owns the state and disables its confirm until it is `true`.
 */
export function ConfirmCheckbox({
  checked,
  onChange,
  disabled = false,
  className,
  children,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
  /** What is being agreed to, in the first person ("Ja, endgültig verkaufen"). */
  children: ReactNode
}) {
  return (
    <label
      className={cn(
        // 44px tall: the whole row is the touch target, not the box.
        'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3',
        'text-sm font-medium text-ink transition-colors select-none',
        checked
          ? 'border-negative/40 bg-negative/10'
          : 'border-line bg-surface-2/60',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.checked)
        }}
        className="size-4.5 shrink-0 accent-[var(--color-negative)]"
      />
      <span>{children}</span>
    </label>
  )
}
