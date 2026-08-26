// Degree names for masters/phd levels are system-defined (see Degrees page),
// so they are shown via translation keys; other degrees use their stored name.
export function degreeLabel(degree, t) {
  if (!degree) return '—'
  if (degree.level === 'phd') return t('fields.levelPhd')
  if (degree.level === 'masters') return t('fields.levelMasters')
  return degree.degree_name ?? '—'
}
