import React, { useState, Suspense, lazy } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, UserCheck, ClipboardList, Building2,
  Calendar, Presentation, Award, FileText, BookOpen, Home, Plus, Clock, Globe,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';

const NotificationPanel = lazy(() => import('../components/NotificationPanel'));
const ChangePasswordModal = lazy(() => import('../components/ChangePasswordModal'));

const staffMenu = [
  { to: '/staff', label: 'Overview & Analytics', icon: LayoutDashboard, end: true },
  { to: '/staff/students', label: 'Student Management', icon: Users },
  { to: '/staff/attendance', label: 'Attendance Management', icon: UserCheck },
  { to: '/staff/assignments', label: 'Assignment Management', icon: ClipboardList },
  { to: '/staff/bookings', label: 'Classroom Bookings', icon: Building2 },
  { to: '/staff/timetable', label: 'Timetable Management', icon: Calendar },
  { to: '/staff/live-class', label: 'PPT Live Class', icon: Presentation },
  { to: '/staff/marks', label: 'Midterm Marks', icon: Award },
  { to: '/staff/reports', label: 'Academic PDF Reports', icon: FileText },
  { to: '/staff/materials', label: 'Study Materials & Events', icon: BookOpen },
  { to: '/staff/students-portal', label: "Students' Portal", icon: Globe },
  { to: '/staff/logout-timing', label: 'Student Logout Timing', icon: Clock },
];

export default function StaffLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex bg-appBg">
      <Sidebar items={staffMenu} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} portalTitle="Staff Portal" />
      <div className="flex-1 flex flex-col min-w-0 w-full">
        <Navbar
          onToggleSidebar={() => setSidebarOpen(true)}
          onOpenNotifications={() => setNotifOpen(true)}
          onOpenPasswordModal={() => setPwdOpen(true)}
        />
        <main className="flex-1 w-full min-w-0 p-3 sm:p-4 lg:p-6 pb-24 lg:pb-8 max-w-7xl mx-auto screen-fade">
          <Suspense fallback={<div className="py-16 text-center text-xs font-semibold text-gray-400">Loading view...</div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 w-full h-[70px] bg-white/95 backdrop-blur-md border-t border-slate-100 px-1 grid grid-cols-5 items-center justify-items-center no-print">
        <NavLink to="/staff" end className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <Home className="w-4 h-4" /> <span>Home</span>
        </NavLink>
        <NavLink to="/staff/students" className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <Users className="w-4 h-4" /> <span>Students</span>
        </NavLink>
        <button
          onClick={() => navigate('/staff/attendance')}
          aria-label="Attendance"
          className="relative -top-4 w-12 h-12 rounded-full bg-brand hover:bg-brandDark text-white shadow-fab flex items-center justify-center"
        >
          <Plus className="w-5 h-5" />
        </button>
        <NavLink to="/staff/timetable" className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <Calendar className="w-4 h-4" /> <span>Schedule</span>
        </NavLink>
        <NavLink to="/staff/marks" className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <Award className="w-4 h-4" /> <span>Marks</span>
        </NavLink>
      </nav>

      <Suspense fallback={null}>
        {notifOpen && <NotificationPanel onClose={() => setNotifOpen(false)} />}
        {pwdOpen && <ChangePasswordModal onClose={() => setPwdOpen(false)} />}
      </Suspense>
    </div>
  );
}
