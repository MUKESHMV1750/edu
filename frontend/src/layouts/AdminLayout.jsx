import React, { useState, Suspense, lazy } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, UserCog, Building, DoorOpen,
  UserCheck, ClipboardList, Calendar, Presentation, Award,
  FileText, Settings, Home, Plus, Clock, Globe,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';

const NotificationPanel = lazy(() => import('../components/NotificationPanel'));
const ChangePasswordModal = lazy(() => import('../components/ChangePasswordModal'));

const adminMenu = [
  { to: '/admin', label: 'Overview & Analytics', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users & Staff Accounts', icon: UserCog },
  { to: '/admin/students', label: 'Student Management', icon: Users },
  { to: '/admin/departments', label: 'Dept, Sem & Subjects', icon: Building },
  { to: '/admin/classrooms', label: 'Classrooms & Bookings', icon: DoorOpen },
  { to: '/admin/attendance', label: 'Attendance Records', icon: UserCheck },
  { to: '/admin/assignments', label: 'Assignments', icon: ClipboardList },
  { to: '/admin/timetable', label: 'Timetable', icon: Calendar },
  { to: '/admin/live-class', label: 'PPT Live Classes', icon: Presentation },
  { to: '/admin/marks', label: 'Examination Marks', icon: Award },
  { to: '/admin/reports', label: 'Academic PDF Reports', icon: FileText },
  { to: '/admin/students-portal', label: "Students' Portal", icon: Globe },
  { to: '/admin/logout-timing', label: 'Student Logout Timing', icon: Clock },
  { to: '/admin/settings', label: 'Settings & Audit Logs', icon: Settings },
];

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex bg-appBg">
      <Sidebar items={adminMenu} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} portalTitle="Admin Portal" />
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
        <NavLink to="/admin" end className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <Home className="w-4 h-4" /> <span>Home</span>
        </NavLink>
        <NavLink to="/admin/users" className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <UserCog className="w-4 h-4" /> <span>Users</span>
        </NavLink>
        <button
          onClick={() => navigate('/admin/attendance')}
          aria-label="Attendance"
          className="relative -top-4 w-12 h-12 rounded-full bg-brand hover:bg-brandDark text-white shadow-fab flex items-center justify-center"
        >
          <Plus className="w-5 h-5" />
        </button>
        <NavLink to="/admin/classrooms" className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <DoorOpen className="w-4 h-4" /> <span>Rooms</span>
        </NavLink>
        <NavLink to="/admin/settings" className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <Settings className="w-4 h-4" /> <span>Settings</span>
        </NavLink>
      </nav>

      <Suspense fallback={null}>
        {notifOpen && <NotificationPanel onClose={() => setNotifOpen(false)} />}
        {pwdOpen && <ChangePasswordModal onClose={() => setPwdOpen(false)} />}
      </Suspense>
    </div>
  );
}
