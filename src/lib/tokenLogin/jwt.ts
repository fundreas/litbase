/**
 * When a Kickbase token stops working, read from its own `exp` claim.
 *
 * The signature is not checked and cannot be: litbase does not hold the key.
 * The server is the judge of whether a token is good; this only reads when it
 * says it ends, so a token session knows its expiry without a request.
 */

/** Epoch **milliseconds** from the payload's `exp`, or `null`. */
export function readTokenExpiry(token: string): number | null {
  const payload = decodePayload(token)
  if (payload === null) return null
  const exp = (payload as { exp?: unknown }).exp
  return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : null
}

function decodePayload(token: string): object | null {
  const part = token.split('.')[1]
  if (part === undefined || part === '') return null
  try {
    // base64url → base64: restore the two swapped characters and the padding.
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const parsed: unknown = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(bytes),
    )
    return typeof parsed === 'object' && parsed !== null ? parsed : null
  } catch {
    return null
  }
}
