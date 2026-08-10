import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import PermissionRoute from './components/PermissionRoute'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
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
import ModulePlaceholder from './pages/ModulePlaceholder'
import NotFound from './pages/NotFound'

const MODULE_ROUTES = [
  // Academic structure
  ['/degrees', 'degree.view'],
  ['/classes', 'class.view'],
  ['/semesters', 'semester.view'],
  ['/subjects', 'subject.view'],
  // Committees
  ['/committees', 'committee.view'],
  // Defense & evaluation
  ['/verification-forms', 'verification.view'],
  ['/defense-evaluations', 'evaluation.view'],
  ['/participants', 'defense.view'],
  // Documents & library
  ['/receiving-documents', 'receiving-document.view'],
  ['/libraries', 'library.view'],
  ['/document-approvals', 'document.approve'],
  ['/checklists', 'checklist.view'],
  // Reports
  ['/reports', 'report.view'],
]

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />

            <Route
              path="/universities"
              element={
                <PermissionRoute perm="university.view">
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

            {MODULE_ROUTES.map(([path, perm]) => (
              <Route
                key={path}
                path={path}
                element={
                  <PermissionRoute perm={perm}>
                    <ModulePlaceholder />
                  </PermissionRoute>
                }
              />
            ))}

            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
