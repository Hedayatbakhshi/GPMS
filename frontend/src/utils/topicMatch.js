/** Normalize topic text for comparison: trim, collapse spaces, lowercase. */
export function normalizeTopic(v) {
  return String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
}

/**
 * Build the taken-topics reference from scoped suggestion-form rows.
 * A topic counts as registered when the committee approved it
 * (committee_decision.approved_topic_id) or its confirmation_status
 * is 'approved'. The backend never flips confirmation_status itself,
 * so the committee decision is the primary source.
 */
export function buildTakenTopics(rows) {
  const list = []
  for (const r of rows ?? []) {
    const owner = r?.student_program?.student
    const topics = r?.topics ?? []
    const approvedId = r?.committee_decision?.approved_topic_id
    for (const tp of topics) {
      if (!tp?.topic_name) continue
      const isApproved = tp?.confirmation_status === 'approved'
        || (approvedId != null && String(tp.suggested_topic_id) === String(approvedId))
      if (!isApproved) continue
      list.push({
        topic: tp.topic_name,
        owner: owner?.name ?? '',
        reg: owner?.registration_number ?? '',
        formId: r.suggestion_form_id,
      })
    }
  }
  return list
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
