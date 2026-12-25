import { beforeEach, describe, expect, it } from 'vitest'
import { translations } from '../i18n/translations'
import { translateDescription, translateAction } from '../pages/ActivityLogs'

// LanguageContext falls back lang → en → key, so a pure-function test only
// needs the same lookup — no provider, no mocking.
const tEn = (key) => translations.en?.[key] ?? key
const tFa = (key) => translations.fa?.[key] ?? key

// Real description strings lifted from the activity_logs table (dev DB),
// paired with every distinct action code the backend logs. Where several
// shapes occur, the one that used to break translation is chosen.
const ACTIONS = [
  ['about.update', 'Updated About page contact for hemat'],
  ['auth.change-password', 'User hemat changed their password'],
  ['auth.change-password-failed', 'Failed password change for hemat'],
  ['auth.login', 'User hemat logged in'],
  ['auth.login-failed', 'Login denied for ghost: account inactive'],
  ['auth.logout', 'User hemat logged out'],
  ['checklist.question.delete', 'Deleted checklist question'],
  ['class.create', 'Created class اقتصاد'],
  ['class.update', 'Updated class BCS 2020'],
  ['committee.create', 'Created committee'],
  ['committee.decision', 'Committee decision recorded'],
  ['committee.decision.delete', 'Deleted committee decision'],
  ['committee.decision.update', 'Updated committee decision'],
  ['committee.member-add', 'Added committee member'],
  ['committee.member-remove', 'Removed committee member'],
  ['committee.opinion', 'Committee opinion recorded'],
  ['committee.update', 'Updated committee'],
  ['criterion.delete', 'Deleted evaluation criterion'],
  ['defense-evaluation.create', 'Created defense evaluation'],
  ['defense-evaluation.referee', 'Attached defense referee'],
  ['defense-evaluation.score', 'Scored criterion #1'],
  ['defense-evaluation.thesis-score', 'Thesis scores submitted'],
  ['defense-evaluation.update', 'Defense status: pending'],
  ['degree.delete', 'Deleted degree Delete Me 1789038417'],
  ['degree.update', 'Updated degree Masters'],
  ['department.create', 'Created department CS'],
  ['department.delete', 'Deleted department CS'],
  ['department.update', 'Updated department CS'],
  ['document-approval.create', 'Document approval status: approved'],
  ['educational-plan.update', 'Updated plan پلان جدید'],
  ['faculty.create', 'Created faculty Engineering'],
  ['faculty.delete', 'Deleted faculty Engineering'],
  ['faculty.update', 'Updated faculty Engineering'],
  ['fee.create', 'Created fee record'],
  ['fee.delete', 'Deleted fee record'],
  ['fee.payment', 'Recorded fee payment'],
  ['fee.payment-delete', 'Deleted fee payment'],
  ['fee.update', 'Updated fee record'],
  ['library.delete', 'Deleted library'],
  ['library.update', 'Updated library'],
  ['location.create', 'Created presentation location E2E Test Hall'],
  ['location.delete', 'Deleted presentation location UI E2E Hall'],
  ['location.update', 'Updated presentation location E2E Remarks Hall'],
  ['participants.add', 'Added participant احمد'],
  ['participants.table-create', 'Created participant table'],
  ['participants.update', 'Confirmation: confirmed'],
  ['progress-report.create', 'Created research progress report'],
  ['progress-report.update', 'Updated progress report'],
  ['proposal.create', 'Submitted proposal v1: Unique Thesis Title'],
  ['proposal.update', 'Updated proposal v2: Unique Thesis Title'],
  ['receiving-document.create', 'Received document'],
  ['role.assign-permission', 'Assigned permission 16'],
  ['role.create', 'Created role Registrar'],
  ['role.delete', 'Deleted role Registrar'],
  ['role.remove-permission', 'Removed permission 14'],
  ['role.update', 'Updated role Registrar'],
  ['semester.create', 'Created semester 3'],
  ['student-program.create', 'Enrolled student in a graduate program'],
  ['student-program.update', 'Updated student program'],
  ['student.create', 'Registered student Mismatched 6aa28a476dd67'],
  ['student.delete', 'Deleted student ahmadd'],
  ['student.update', 'Updated student AHMAD'],
  ['subject.create', 'Created subject نام مضمون'],
  ['subject.update', 'Updated subject Calculus'],
  ['suggestion.create', 'Created suggestion form'],
  ['suggestion.update', 'Updated suggestion form'],
  ['supervisor-teacher.create', 'Created supervisor teacher'],
  ['supervisor-teacher.delete', 'Deleted supervisor teacher'],
  ['supervisor-teacher.update', 'Updated supervisor teacher'],
  ['university.create', 'Created university Kabul U'],
  ['university.update', 'Updated university Kabul U'],
  ['user.assign-organization', 'Assigned organizational scope university_id#1 to user uni_admin_178903'],
  ['user.assign-role', 'Assigned role 1'],
  ['user.create', 'Created user create_with_roles_1789401796'],
  ['user.delete', 'Deleted user ahmadd'],
  ['user.disable', 'Disabled user uni_admin_1789050283'],
  ['user.enable', 'Enabled user AHMAD'],
  ['user.force-sign-out', 'Force-signed-out user ABC (0 session(s) terminated)'],
  ['user.link-supervisor-teacher', 'Linked user role_drop_teacher_1789402004 to supervisor teacher 397'],
  ['user.remove-organization', 'Removed organizational scope from user uni_admin_1789037958'],
  ['user.remove-role', 'Removed role 5'],
  ['user.unlink-supervisor-teacher', 'Unlinked user role_drop_teacher_1789371636 from their supervisor teacher'],
  ['user.update', 'Updated user mohammadkeu'],
  ['verification.create', 'Created verification form'],
  ['verification.referee-add', 'Added defense referee'],
  ['verification.update', 'Verification status: verified'],
]

const PLACEHOLDER_RE = /\{[a-z_]+\}/

describe('translateDescription — every logged action translates', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('gpms_lang', 'en')
  })

  it('covers all 86 distinct action codes in the database', () => {
    expect(ACTIONS).toHaveLength(86)
    expect(new Set(ACTIONS.map(([a]) => a)).size).toBe(86)
  })

  it.each(ACTIONS)('%s renders a translated sentence (fa)', (action, description) => {
    const out = translateDescription(action, description, tFa)

    // No leaked translation keys…
    expect(out, action).not.toContain('activity.')
    // …no unreplaced placeholders…
    expect(out, action).not.toMatch(PLACEHOLDER_RE)
    // …and never the raw English passthrough (fa output is Arabic script, so
    // passthrough is detectable as output === input).
    expect(out, action).not.toBe(description)
  })

  it('never leaks a translation key with the en locale either', () => {
    for (const [action, description] of ACTIONS) {
      expect(translateDescription(action, description, tEn), action).not.toContain('activity.')
      expect(translateDescription(action, description, tEn), action).not.toMatch(PLACEHOLDER_RE)
    }
  })

  // Regression: action.split('.') used to keep only the first two segments, so
  // "committee.decision.delete/update" collapsed to op "decision" and rendered
  // as "Recorded committee" no matter what actually happened.
  it('treats the last dot-separated segment as the op', () => {
    expect(translateDescription('committee.decision.delete', 'Deleted committee decision', tEn)).toBe(
      'Deleted committee decision',
    )
    expect(translateDescription('committee.decision.update', 'Updated committee decision', tEn)).toBe(
      'Updated committee decision',
    )
    expect(translateDescription('committee.decision.delete', 'Deleted committee decision', tEn)).not.toBe(
      'Recorded committee',
    )
  })

  it('keeps two-segment actions working through the same path', () => {
    // Pre-existing (unchanged) behavior: the entity resolves from the module
    // alone, so opinion rows read "Recorded committee" — lossy but intended.
    expect(translateDescription('committee.opinion', 'Committee opinion recorded', tEn)).toBe('Recorded committee')
    expect(translateDescription('checklist.question.delete', 'Deleted checklist question', tEn)).toBe(
      'Deleted checklist question',
    )
    expect(translateDescription('participants.table-create', 'Created participant table', tEn)).toBe(
      'Created participant table',
    )
  })

  it('translates plain CRUD rows instead of passing English through', () => {
    expect(translateDescription('user.update', 'Updated user AHMAD', tEn)).toBe('Updated user')
    expect(translateDescription('student-program.create', 'Created student program', tEn)).toBe(
      'Enrolled student',
    )
  })

  it('returns the raw description when action or description is missing', () => {
    expect(translateDescription('', 'whatever', tEn)).toBe('whatever')
    expect(translateDescription('user.update', null, tEn)).toBe('—')
    // Empty string passes through as-is (?? only catches null/undefined).
    expect(translateDescription('user.update', '', tEn)).toBe('')
  })
})

describe('translateAction — badges never leak raw dotted codes', () => {
  it.each(ACTIONS.map(([a]) => a))('%s renders translated module and op badges', (action) => {
    const { module, op } = translateAction(action, tFa)
    expect(module, action).not.toContain('.')
    expect(op, action).not.toContain('.')
    expect(module, action).not.toContain('activity.')
    expect(op, action).not.toContain('activity.')
    expect(op, action).not.toBe('')
  })

  it('labels member ops by middle-last, e.g. committee · Delete Decision', () => {
    const { module, op } = translateAction('committee.decision.delete', tEn)
    expect(module).toBe('Committee')
    expect(op).toBe('Delete Decision')
  })

  it('falls back to the readable code parts when a key is missing', () => {
    const { module, op } = translateAction('widget.frobnicate.deep', tEn)
    expect(module).toBe('widget')
    expect(op).toBe('frobnicate deep')
  })
})
