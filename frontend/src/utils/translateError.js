/**
 * Translate a backend error message. If the error has a translationKey
 * (set by the API client for errors.* keys), use t() to translate it.
 * Otherwise, return the raw message.
 */
export function translateError(err, t) {
  if (err?.translationKey) {
    return t(err.translationKey)
  }
  // Also handle inline keys — if the message itself starts with 'errors.'
  const msg = err?.message || err
  if (typeof msg === 'string' && msg.startsWith('errors.')) {
    return t(msg)
  }
  return msg || ''
}
