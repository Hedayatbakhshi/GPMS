import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import ProtectedRoute from './components/ProtectedRoute'
import PermissionRoute from './components/PermissionRoute'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import ActivityLogs from './pages/ActivityLogs'
import Universities from './pages/Universities'
import Faculties from './pages/Faculties'
import Departments from './pages/Departments'
import Users from './pages/Users'
import Roles from './pages/Roles'
import Permissions from './pages/Permissions'
import Students from './pages/Students'
import StudentPrograms from './pages/StudentPrograms'
import EducationalPlans from './pages/EducationalPlans'
import SupervisorTeachers from './pages/SupervisorTeachers'
import SuggestionForms from './pages/SuggestionForms'
import Proposals from './pages/Proposals'
import ProgressReports from './pages/ProgressReports'
import VerificationForms from './pages/VerificationForms'
import DefenseEvaluations from './pages/DefenseEvaluations'
import ThesisChecklists from './pages/ThesisChecklists'
import ReceivingDocuments from './pages/ReceivingDocuments'
import Participants from './pages/Participants'
import Libraries from './pages/Libraries'
import DocumentApprovals from './pages/DocumentApprovals'
import Reports from './pages/Reports'
import Degrees from './pages/Degrees'
import Classes from './pages/Classes'
import Semesters from './pages/Semesters'
import Subjects from './pages/Subjects'
import Committees from './pages/Committees'
import NotFound from './pages/NotFound'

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
              path="/permissions"
              element={
                <PermissionRoute perm="permission.view">
                  <Permissions />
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
              path="/defense-evaluations"
              element={
                <PermissionRoute perm="evaluation.view">
                  <DefenseEvaluations />
                </PermissionRoute>
              }
            />
            <Route
              path="/checklists"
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
              path="/reports"
              element={
                <PermissionRoute perm="report.view">
                  <Reports />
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

            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  )
}
