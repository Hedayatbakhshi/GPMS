import {
  Award,
  BadgeCheck,
  BarChart3,
  BookMarked,
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardList,
  FileText,
  GraduationCap,
  Inbox,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Library,
  Lightbulb,
  ListChecks,
  Lock,
  ScrollText,
  ShieldCheck,
  Stamp,
  TrendingUp,
  University,
  UserCheck,
  UserCog,
  UserRound,
  Users,
  UsersRound,
} from 'lucide-react'

/**
 * Sidebar navigation (FR-044): menus are generated dynamically from the
 * user's permissions — an item is shown only when the user holds its
 * `perm` permission (view-level).
 */
export const NAV_SECTIONS = [
  {
    key: 'nav.sectionMain',
    items: [{ to: '/dashboard', label: 'nav.dashboard', icon: LayoutDashboard, perm: 'dashboard.view' }],
  },
  {
    key: 'nav.sectionOrganization',
    items: [
      // The Universities management page is system-level (SUPER ADMIN
      // REQUIREMENT): it only appears for system-scope users. `university.view`
      // stays in the seed for roles 1/7 because the scoped list feeds
      // dropdowns (Faculties, Users org-scope, Reports filters) — this entry
      // gates the page itself on the system scope marker instead.
      { to: '/universities', label: 'nav.universities', icon: University, perm: 'system.admin' },
      { to: '/faculties', label: 'nav.faculties', icon: Landmark, perm: 'faculty.view' },
      { to: '/departments', label: 'nav.departments', icon: Building2, perm: 'department.view' },
    ],
  },
  {
    key: 'nav.sectionAcademic',
    items: [
      { to: '/degrees', label: 'nav.degrees', icon: GraduationCap, perm: 'degree.view' },
      { to: '/educational-plans', label: 'nav.educationalPlans', icon: BookOpen, perm: 'educational-plan.view' },
      { to: '/classes', label: 'nav.classes', icon: Users, perm: 'class.view' },
      { to: '/semesters', label: 'nav.semesters', icon: CalendarDays, perm: 'semester.view' },
      { to: '/subjects', label: 'nav.subjects', icon: BookMarked, perm: 'subject.view' },
    ],
  },
  {
    key: 'nav.sectionStudents',
    items: [
      { to: '/students', label: 'nav.students', icon: UserRound, perm: 'student.view' },
      { to: '/student-programs', label: 'nav.studentPrograms', icon: ClipboardList, perm: 'student-program.view' },
      { to: '/supervisor-teachers', label: 'nav.supervisorTeachers', icon: UserCog, perm: 'supervisor-teacher.view' },
    ],
  },
  {
    key: 'nav.sectionResearch',
    items: [
      { to: '/suggestion-forms', label: 'nav.suggestionForms', icon: Lightbulb, perm: 'suggestion.view' },
      { to: '/committees', label: 'nav.committees', icon: ShieldCheck, perm: 'committee.view' },
      { to: '/proposals', label: 'nav.proposals', icon: FileText, perm: 'proposal.view' },
      { to: '/thesis-topic-registrations', label: 'nav.thesisTopicRegistrations', icon: ScrollText, perm: 'thesis-topic-registration.view' },
      { to: '/progress-reports', label: 'nav.progressReports', icon: TrendingUp, perm: 'progress-report.view' },
    ],
  },
  {
    key: 'nav.sectionDefense',
    items: [
      { to: '/verification-forms', label: 'nav.verificationForms', icon: BadgeCheck, perm: 'verification.view' },
      { to: '/defense-evaluations', label: 'nav.defenseEvaluations', icon: Award, perm: 'evaluation.view' },
      { to: '/participants', label: 'nav.participants', icon: UserCheck, perm: 'defense.view' },
    ],
  },
  {
    key: 'nav.sectionDocuments',
    items: [
      { to: '/receiving-documents', label: 'nav.receivingDocuments', icon: Inbox, perm: 'receiving-document.view' },
      { to: '/libraries', label: 'nav.libraries', icon: Library, perm: 'library.view' },
      { to: '/document-approvals', label: 'nav.documentApprovals', icon: Stamp, perm: 'document.approve' },
      { to: '/checklists', label: 'nav.checklists', icon: ListChecks, perm: 'checklist.view' },
    ],
  },
  {
    key: 'nav.sectionAdmin',
    items: [
      { to: '/users', label: 'nav.users', icon: UsersRound, perm: 'user.view' },
      { to: '/roles', label: 'nav.roles', icon: KeyRound, perm: 'role.view' },
      { to: '/permissions', label: 'nav.permissions', icon: Lock, perm: 'permission.view' },
      { to: '/activity-logs', label: 'nav.activityLogs', icon: ScrollText, perm: 'user.view' },
    ],
  },
  {
    key: 'nav.sectionReports',
    items: [{ to: '/reports', label: 'nav.reports', icon: BarChart3, perm: 'report.view' }],
  },
]
