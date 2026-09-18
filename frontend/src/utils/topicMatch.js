/** Normalize topic text for comparison: trim, collapse spaces, lowercase. */
export function normalizeTopic(v) {
  return String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
}

/**
 * Find an approved (registered) topic matching the typed value.
 * Returns {kind: 'exact'|'similar', entry} or null. `excludeFormId`
 * keeps the form being edited from flagging its own topics.
 */
export function findTakenTopic(value, taken, excludeFormId = null) {
  const q = normalizeTopic(value)
  if (!q) return null
  const pool = (taken ?? []).filter(
    (e) => excludeFormId == null || String(e.formId) !== String(excludeFormId),
  )
  const exact = pool.find((e) => normalizeTopic(e.topic) === q)
  if (exact) return { kind: 'exact', entry: exact }
  if (q.length >= 6) {
    const similar = pool.find((e) => {
      const t = normalizeTopic(e.topic)
      return t.includes(q) || q.includes(t)
    })
    if (similar) return { kind: 'similar', entry: similar }
  }
  return null
}
