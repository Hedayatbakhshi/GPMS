/**
 * Shared formatting helpers used across pages and print forms.
 */

// Dari academic-rank labels — used as prefixes in supervisor teacher names.
// These are kept Dari-only because the official documents and UI are Dari.
const DARI_RANK_LABELS = {
  pohanyar: 'پوهنمل',
  pohandoy: 'پوهندوی',
  pohanwal: 'پوهنوال',
  pohand: 'پوهاند',
}

/**
 * Format a supervisor-teacher display name with Dari academic-rank prefix
 * and optional last-name suffix.
 *
 * Returns the full string, e.g. "پوهندوی رحمت الله احمدی".
 *
 * @param {object|null} teacher – a supervisor_teacher object (or any shape
 *   that has `academic_rank`, `name`, and optionally `last_name`).
 * @returns {string}
 */
export function formatSupervisorName(teacher) {
  if (!teacher) return ''
  const rank = teacher.academic_rank ? (DARI_RANK_LABELS[teacher.academic_rank] ?? teacher.academic_rank) : ''
  const parts = [rank, teacher.name, teacher.last_name].filter(Boolean)
  return parts.join(' ')
}
