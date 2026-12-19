import React, { useState, Suspense, lazy } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, UserCheck, ClipboardList, Calendar, Building2,
  Presentation, Award, FileText, BookOpen, UserCircle, Home, Plus, Globe,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import { useAuth } from '../context/AuthContext';

const NotificationPanel = lazy(() => import('../components/NotificationPanel'));
const ChangePasswordModal = lazy(() => import('../components/ChangePasswordModal'));

const studentMenu = [
  { to: '/student', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/student/profile', label: 'My Profile', icon: UserCircle },
  { to: '/student/attendance', label: 'My Attendance', icon: UserCheck },
  { to: '/student/assignments', label: 'My Assignments', icon: ClipboardList },
  { to: '/student/booking', label: 'Smart Class Booking', icon: Building2 },
  { to: '/student/timetable', label: 'My Timetable', icon: Calendar },
  { to: '/student/live-class', label: 'PPT Live Class', icon: Presentation },
  { to: '/student/marks', label: 'Midterm Exam Marks', icon: Award },
  { to: '/student/report', label: 'Academic Report PDF', icon: FileText },
  { to: '/student/materials', label: 'Study Materials', icon: BookOpen },
  { to: '/student/students-portal', label: "Students' Portal", icon: Globe },
];

export default function StudentLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const { minimizedLiveClass } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex bg-appBg">
      <Sidebar items={studentMenu} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} portalTitle="Student Portal" />
      <div className="flex-1 flex flex-col min-w-0 w-full">
        <Navbar
          onToggleSidebar={() => setSidebarOpen(true)}
          onOpenNotifications={() => setNotifOpen(true)}
          onOpenPasswordModal={() => setPwdOpen(true)}
          onReopenLiveClass={() => navigate('/student/live-class')}
        />
        <main className="flex-1 w-full min-w-0 p-3 sm:p-4 lg:p-6 pb-24 lg:pb-8 max-w-7xl mx-auto screen-fade">
          <Suspense fallback={<div className="py-16 text-center text-xs font-semibold text-gray-400">Loading view...</div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {/* Persistent 5-column Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 w-full h-[70px] bg-white/95 backdrop-blur-md border-t border-slate-100 px-1 grid grid-cols-5 items-center justify-items-center no-print">
        <NavLink to="/student" end className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <Home className="w-4 h-4" /> <span>Home</span>
        </NavLink>
        <NavLink to="/student/assignments" className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <ClipboardList className="w-4 h-4" /> <span>Tasks</span>
        </NavLink>
        <button
          onClick={() => navigate('/student/attendance')}
          aria-label="Mark Attendance"
          className="relative -top-4 w-12 h-12 rounded-full bg-brand hover:bg-brandDark text-white shadow-fab flex items-center justify-center"
        >
          <Plus className="w-5 h-5" />
        </button>
        <NavLink to="/student/timetable" className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <Calendar className="w-4 h-4" /> <span>Schedule</span>
        </NavLink>
        <NavLink to="/student/profile" className={({ isActive }) => `flex flex-col items-center gap-1 text-[10px] font-bold ${isActive ? 'text-brand' : 'text-gray-400'}`}>
          <UserCircle className="w-4 h-4" /> <span>Profile</span>
        </NavLink>
      </nav>

      {minimizedLiveClass && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 z-40 bg-slateDark text-white rounded-2xl shadow-2xl border border-slate-700 p-3.5 flex items-center gap-3 max-w-sm no-print">
          <div className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold truncate">{minimizedLiveClass.title}</p>
            <p className="text-[11px] text-indigo-200">
              Minimized • Slide {minimizedLiveClass.current_slide}/{minimizedLiveClass.total_slides}
            </p>
          </div>
          <button
            onClick={() => navigate('/student/live-class')}
            className="px-3.5 py-1.5 rounded-full bg-brand hover:bg-brandDark text-xs font-bold shadow-fab shrink-0"
          >
            Reopen
          </button>
        </div>
      )}

      <Suspense fallback={null}>
        {notifOpen && <NotificationPanel onClose={() => setNotifOpen(false)} />}
        {pwdOpen && <ChangePasswordModal onClose={() => setPwdOpen(false)} />}
      </Suspense>
    </div>
  );
}
