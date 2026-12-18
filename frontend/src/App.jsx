import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';

import Login from './pages/Login';
import StudentLayout from './layouts/StudentLayout';
import StaffLayout from './layouts/StaffLayout';
import AdminLayout from './layouts/AdminLayout';

// Student Pages
import StudentDashboard from './pages/student/Dashboard';
import StudentProfile from './pages/student/Profile';
import StudentAttendance from './pages/student/Attendance';
import StudentAssignments from './pages/student/Assignments';
import StudentTimetable from './pages/student/Timetable';
import StudentClassroomBooking from './pages/student/ClassroomBooking';
import StudentLiveClass from './pages/student/LiveClass';
import StudentInternalMarks from './pages/student/InternalMarks';
import StudentAcademicReport from './pages/student/AcademicReport';
import StudentMaterialsAndFeedback from './pages/student/MaterialsAndFeedback';

// Staff Pages
import StaffDashboard from './pages/staff/Dashboard';
import StudentManagement from './pages/staff/StudentManagement';
import AttendanceManagement from './pages/staff/AttendanceManagement';
import AssignmentManagement from './pages/staff/AssignmentManagement';
import BookingManagement from './pages/staff/BookingManagement';
import TimetableManagement from './pages/staff/TimetableManagement';
import LiveClassManagement from './pages/staff/LiveClassManagement';
import MarksManagement from './pages/staff/MarksManagement';
import ReportsAndMaterials from './pages/staff/ReportsAndMaterials';

// Admin Pages
import AdminDashboard from './pages/admin/Dashboard';
import UserManagement from './pages/admin/UserManagement';
import DepartmentManagement from './pages/admin/DepartmentManagement';
import ClassroomManagement from './pages/admin/ClassroomManagement';
import SystemSettings from './pages/admin/SystemSettings';
import StudentLogoutTiming from './pages/shared/StudentLogoutTiming';
import StudentsPortal from './pages/shared/StudentsPortal';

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
      </BrowserRouter>
    </AuthProvider>
  );
}
