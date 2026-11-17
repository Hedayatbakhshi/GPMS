import { lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import ProtectedRoute from './components/ProtectedRoute'
import PermissionRoute from './components/PermissionRoute'
import Layout from './components/Layout'
import Login from './pages/Login'

// Route-level code splitting: each page is fetched on demand so the login
// screen and shell load fast, keeping the initial bundle under 500 kB.
const Dashboard = lazy(() => import('./pages/Dashboard'))
const ActivityLogs = lazy(() => import('./pages/ActivityLogs'))
const Universities = lazy(() => import('./pages/Universities'))
const Faculties = lazy(() => import('./pages/Faculties'))
const Departments = lazy(() => import('./pages/Departments'))
const Users = lazy(() => import('./pages/Users'))
const Roles = lazy(() => import('./pages/Roles'))
const Students = lazy(() => import('./pages/Students'))
const StudentPrograms = lazy(() => import('./pages/StudentPrograms'))
const EducationalPlans = lazy(() => import('./pages/EducationalPlans'))
const SupervisorTeachers = lazy(() => import('./pages/SupervisorTeachers'))
const SuggestionForms = lazy(() => import('./pages/SuggestionForms'))
const Proposals = lazy(() => import('./pages/Proposals'))
const ProgressReports = lazy(() => import('./pages/ProgressReports'))
const VerificationForms = lazy(() => import('./pages/VerificationForms'))
const CommitmentForms = lazy(() => import('./pages/CommitmentForms'))
const Fees = lazy(() => import('./pages/Fees'))
const DefenseEvaluations = lazy(() => import('./pages/DefenseEvaluations'))
const ThesisChecklists = lazy(() => import('./pages/ThesisChecklists'))
const ReceivingDocuments = lazy(() => import('./pages/ReceivingDocuments'))
const Participants = lazy(() => import('./pages/Participants'))
const Libraries = lazy(() => import('./pages/Libraries'))
const DocumentApprovals = lazy(() => import('./pages/DocumentApprovals'))
const Degrees = lazy(() => import('./pages/Degrees'))
const Classes = lazy(() => import('./pages/Classes'))
const Semesters = lazy(() => import('./pages/Semesters'))
const Subjects = lazy(() => import('./pages/Subjects'))
const Committees = lazy(() => import('./pages/Committees'))
const CommitteeOpinions = lazy(() => import('./pages/CommitteeOpinions'))
const About = lazy(() => import('./pages/About'))
const Profile = lazy(() => import('./pages/Profile'))
const Settings = lazy(() => import('./pages/Settings'))
const NotFound = lazy(() => import('./pages/NotFound'))

export default function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <Routes>
        <Route path="/login" element={<Login />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />

            <Route
              path="/universities"
              element={
                // Universities management is Super Admin only (system scope);
                // see components/nav.js — the view permission alone still
                // serves the scoped list used by dropdown fetches.
                <PermissionRoute perm="system.admin">
                  <Universities />
                </PermissionRoute>
              }
            />
            <Route
              path="/faculties"
              element={
                <PermissionRoute perm="faculty.view">
                  <Faculties />
                </PermissionRoute>
              }
            />
            <Route
              path="/departments"
              element={
                <PermissionRoute perm="department.view">
                  <Departments />
                </PermissionRoute>
              }
            />
            <Route
              path="/users"
              element={
                <PermissionRoute perm="user.view">
                  <Users />
                </PermissionRoute>
              }
            />
            <Route
              path="/roles"
              element={
                <PermissionRoute perm="role.view">
                  <Roles />
                </PermissionRoute>
              }
            />
            <Route
              path="/students"
              element={
                <PermissionRoute perm="student.view">
                  <Students />
                </PermissionRoute>
              }
            />
            <Route
              path="/student-programs"
              element={
                <PermissionRoute perm="student-program.view">
                  <StudentPrograms />
                </PermissionRoute>
              }
            />
            <Route
              path="/educational-plans"
              element={
                <PermissionRoute perm="educational-plan.view">
                  <EducationalPlans />
                </PermissionRoute>
              }
            />
            <Route
              path="/supervisor-teachers"
              element={
                <PermissionRoute perm="supervisor-teacher.view">
                  <SupervisorTeachers />
                </PermissionRoute>
              }
            />
            <Route
              path="/suggestion-forms"
              element={
                <PermissionRoute perm="suggestion.view">
                  <SuggestionForms />
                </PermissionRoute>
              }
            />
            <Route
              path="/committee-opinions"
              element={
                <PermissionRoute perm="committee.view">
                  <CommitteeOpinions />
                </PermissionRoute>
              }
            />
            <Route
              path="/proposals"
              element={
                <PermissionRoute perm="proposal.view">
                  <Proposals />
                </PermissionRoute>
              }
            />
            <Route
              path="/progress-reports"
              element={
                <PermissionRoute perm="progress-report.view">
                  <ProgressReports />
                </PermissionRoute>
              }
            />
            <Route
              path="/verification-forms"
              element={
                <PermissionRoute perm="verification.view">
                  <VerificationForms />
                </PermissionRoute>
              }
            />
            <Route
              path="/commitment-forms"
              element={
                <PermissionRoute perm="commitment.view">
                  <CommitmentForms />
                </PermissionRoute>
              }
            />
            <Route
              path="/fees"
              element={
                <PermissionRoute perm="fee.view">
                  <Fees />
                </PermissionRoute>
              }
            />
            <Route
              path="/defense-evaluations"
              element={
                <PermissionRoute perm="evaluation.view">
                  <DefenseEvaluations />
                </PermissionRoute>
              }
            />
              <Route path="/checklists"
              element={
                <PermissionRoute perm="checklist.view">
                  <ThesisChecklists />
                </PermissionRoute>
              }
            />
            <Route
              path="/receiving-documents"
              element={
                <PermissionRoute perm="receiving-document.view">
                  <ReceivingDocuments />
                </PermissionRoute>
              }
            />
            <Route
              path="/participants"
              element={
                <PermissionRoute perm="defense.view">
                  <Participants />
                </PermissionRoute>
              }
            />
            <Route
              path="/libraries"
              element={
                <PermissionRoute perm="library.view">
                  <Libraries />
                </PermissionRoute>
              }
            />
            <Route
              path="/document-approvals"
              element={
                <PermissionRoute perm="document.approve">
                  <DocumentApprovals />
                </PermissionRoute>
              }
            />
            <Route
              path="/activity-logs"
              element={
                <PermissionRoute perm="user.view">
                  <ActivityLogs />
                </PermissionRoute>
              }
            />
            <Route
              path="/degrees"
              element={
                <PermissionRoute perm="degree.view">
                  <Degrees />
                </PermissionRoute>
              }
            />
            <Route
              path="/classes"
              element={
                <PermissionRoute perm="class.view">
                  <Classes />
                </PermissionRoute>
              }
            />
            <Route
              path="/semesters"
              element={
                <PermissionRoute perm="semester.view">
                  <Semesters />
                </PermissionRoute>
              }
            />
            <Route
              path="/subjects"
              element={
                <PermissionRoute perm="subject.view">
                  <Subjects />
                </PermissionRoute>
              }
            />
            <Route
              path="/committees"
              element={
                <PermissionRoute perm="committee.view">
                  <Committees />
                </PermissionRoute>
              }
            />

            {/* About Us, My profile and Account settings are app-level — every
                signed-in user owns their own account, so these intentionally
                have no PermissionRoute gate. */}
            <Route path="/about" element={<About />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/settings" element={<Settings />} />

            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  )
}
