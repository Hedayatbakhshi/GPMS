/**
 * Shared «Save as PDF» file name for the printable forms.
 *
 * The browser derives the suggested file name from the print window's
 * <title>, so every form is offered as:
 *
 *     «<ID> <Name> <YYYY-MM-DD> - <Form title>.pdf»
 *     e.g. «STU-2026-0001 احمد رشاد وردک 2026-09-22 - فورم شهرت محصل.pdf»
 *
 * - id        the record's human identifier (شماره ثبت) with the primary
 *             key as a fallback — whichever the caller resolves.
 * - name      the person the document belongs to (first + last name).
 * - formTitle the printable form's own name, kept as a suffix so documents
 *             of different types stay distinguishable in a folder.
 *
 * Characters that are illegal in file names (\ / : * ? " < > |) are
 * stripped, and a record with neither id nor name still falls back to the
 * form title alone.
 */
export function buildPdfFileTitle({ id, name, formTitle }) {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`

  const who = [String(id ?? '').trim(), String(name ?? '').trim()].filter(Boolean).join(' ')
  const parts = [who ? `${who} ${date}` : '', String(formTitle ?? '').trim()].filter(Boolean)

  return (
    parts
      .join(' - ')
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'GPMS'
  )
}
