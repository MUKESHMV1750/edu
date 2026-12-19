import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';

import Login from './pages/Login';

const StudentLayout = lazy(() => import('./layouts/StudentLayout'));
const StaffLayout = lazy(() => import('./layouts/StaffLayout'));
const AdminLayout = lazy(() => import('./layouts/AdminLayout'));

// Student Pages (Code-Split Lazy Routes)
const StudentDashboard = lazy(() => import('./pages/student/Dashboard'));
const StudentProfile = lazy(() => import('./pages/student/Profile'));
const StudentAttendance = lazy(() => import('./pages/student/Attendance'));
const StudentAssignments = lazy(() => import('./pages/student/Assignments'));
const StudentTimetable = lazy(() => import('./pages/student/Timetable'));
const StudentClassroomBooking = lazy(() => import('./pages/student/ClassroomBooking'));
const StudentLiveClass = lazy(() => import('./pages/student/LiveClass'));
const StudentInternalMarks = lazy(() => import('./pages/student/InternalMarks'));
const StudentAcademicReport = lazy(() => import('./pages/student/AcademicReport'));
const StudentMaterialsAndFeedback = lazy(() => import('./pages/student/MaterialsAndFeedback'));

// Staff Pages (Code-Split Lazy Routes)
const StaffDashboard = lazy(() => import('./pages/staff/Dashboard'));
const StudentManagement = lazy(() => import('./pages/staff/StudentManagement'));
const AttendanceManagement = lazy(() => import('./pages/staff/AttendanceManagement'));
const AssignmentManagement = lazy(() => import('./pages/staff/AssignmentManagement'));
const BookingManagement = lazy(() => import('./pages/staff/BookingManagement'));
const TimetableManagement = lazy(() => import('./pages/staff/TimetableManagement'));
const LiveClassManagement = lazy(() => import('./pages/staff/LiveClassManagement'));
const MarksManagement = lazy(() => import('./pages/staff/MarksManagement'));
const ReportsAndMaterials = lazy(() => import('./pages/staff/ReportsAndMaterials'));

// Admin Pages (Code-Split Lazy Routes)
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const UserManagement = lazy(() => import('./pages/admin/UserManagement'));
const DepartmentManagement = lazy(() => import('./pages/admin/DepartmentManagement'));
const ClassroomManagement = lazy(() => import('./pages/admin/ClassroomManagement'));
const SystemSettings = lazy(() => import('./pages/admin/SystemSettings'));
const StudentLogoutTiming = lazy(() => import('./pages/shared/StudentLogoutTiming'));
const StudentsPortal = lazy(() => import('./pages/shared/StudentsPortal'));

function PortalLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-appBg text-sm font-semibold text-slate-500">
      <div className="flex items-center gap-2.5 px-5 py-3 rounded-2xl bg-white shadow-card border border-slate-100">
        <span className="w-2.5 h-2.5 rounded-full bg-brand animate-pulse" />
        Loading SEDMS Portal...
      </div>
    </div>
  );
}

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-semibold text-slate-600">
        Loading SEDMS Portal...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={`/${user.role}`} replace />;
  }
  return children;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={`/${user.role}`} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<PortalLoader />}>
          <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<RootRedirect />} />

          {/* Student Routes */}
          <Route
            path="/student"
            element={
              <ProtectedRoute allowedRoles={['student']}>
                <StudentLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<StudentDashboard />} />
            <Route path="profile" element={<StudentProfile />} />
            <Route path="attendance" element={<StudentAttendance />} />
            <Route path="assignments" element={<StudentAssignments />} />
            <Route path="booking" element={<StudentClassroomBooking />} />
            <Route path="timetable" element={<StudentTimetable />} />
            <Route path="live-class" element={<StudentLiveClass />} />
            <Route path="marks" element={<StudentInternalMarks />} />
            <Route path="report" element={<StudentAcademicReport />} />
            <Route path="materials" element={<StudentMaterialsAndFeedback />} />
            <Route path="feedback" element={<StudentMaterialsAndFeedback />} />
            <Route path="students-portal" element={<StudentsPortal />} />
          </Route>

          {/* Staff Routes */}
          <Route
            path="/staff"
            element={
              <ProtectedRoute allowedRoles={['staff']}>
                <StaffLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<StaffDashboard />} />
            <Route path="students" element={<StudentManagement />} />
            <Route path="attendance" element={<AttendanceManagement />} />
            <Route path="assignments" element={<AssignmentManagement />} />
            <Route path="bookings" element={<BookingManagement />} />
            <Route path="timetable" element={<TimetableManagement />} />
            <Route path="live-class" element={<LiveClassManagement />} />
            <Route path="marks" element={<MarksManagement />} />
            <Route path="reports" element={<ReportsAndMaterials mode="reports" />} />
            <Route path="materials" element={<ReportsAndMaterials mode="materials" />} />
            <Route path="students-portal" element={<StudentsPortal />} />
            <Route path="logout-timing" element={<StudentLogoutTiming />} />
          </Route>

          {/* Admin Routes */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminDashboard />} />
            <Route path="users" element={<UserManagement />} />
            <Route path="students" element={<StudentManagement />} />
            <Route path="departments" element={<DepartmentManagement />} />
            <Route path="classrooms" element={<ClassroomManagement />} />
            <Route path="attendance" element={<AttendanceManagement />} />
            <Route path="assignments" element={<AssignmentManagement />} />
            <Route path="timetable" element={<TimetableManagement />} />
            <Route path="live-class" element={<LiveClassManagement />} />
            <Route path="marks" element={<MarksManagement />} />
            <Route path="reports" element={<ReportsAndMaterials mode="reports" />} />
            <Route path="students-portal" element={<StudentsPortal />} />
            <Route path="logout-timing" element={<StudentLogoutTiming />} />
            <Route path="settings" element={<SystemSettings />} />
          </Route>

          <Route path="*" element={<RootRedirect />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
