import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  UserCheck, ClipboardList, Award, Presentation, AlertTriangle,
  FileText, Calendar, ArrowRight, Bell, Sparkles, BookOpen, Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getMyAttendanceSummary } from '../../services/attendanceService';
import { AreaSplineChart, PieChartCard, ProgressRingCard } from '../../components/AnalyticsChart';
import api from '../../services/api';

export default function StudentDashboard() {
  const { user } = useAuth();
  const [att, setAtt] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [marks, setMarks] = useState([]);
  const [liveClasses, setLiveClasses] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [events, setEvents] = useState([]);

  const loadNotifications = () => {
    api.get('/department/notifications').then((r) => setNotifications((r.data.notifications || []).slice(0, 4))).catch(() => {});
  };

  useEffect(() => {
    getMyAttendanceSummary().then(setAtt).catch(() => {});
    api.get('/assignments').then((r) => setAssignments(r.data.assignments || [])).catch(() => {});
    api.get('/academics/marks').then((r) => setMarks(r.data.marks || [])).catch(() => {});
    api.get('/live-classes').then((r) => setLiveClasses(r.data.classes || [])).catch(() => {});
    loadNotifications();
    api.get('/department/events').then((r) => setEvents((r.data.events || []).slice(0, 3))).catch(() => {});

    window.addEventListener('notifications-updated', loadNotifications);
    return () => window.removeEventListener('notifications-updated', loadNotifications);
  }, []);

  const clearRecentNotifications = async () => {
    await api.delete('/department/notifications/clear');
    setNotifications([]);
    window.dispatchEvent(new Event('notifications-updated'));
  };

  const pendingAssignments = assignments.filter((a) => a.submissionStatus === 'Pending').length;
  const completedAssignments = assignments.length - pendingAssignments;
  const activeLive = liveClasses.filter((c) => c.status === 'live');
  const avgMarks = marks.length
    ? Math.round(marks.reduce((s, m) => s + Number(m.total_internal_mark || 0), 0) / marks.length)
    : 0;
  const overallPct = att?.overall?.percentage ?? 0;

  return (
    <div className="space-y-6">
      {/* Greeting Header matching Screen 2 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-gray-400">Good Day,</p>
          <h1 className="text-2xl font-extrabold text-slateDark flex items-center gap-2">
            <span>{user?.fullName}</span>
            <span>👋</span>
          </h1>
          <p className="text-xs text-gray-400 mt-0.5">
            Register No: <span className="font-bold text-brand">{user?.profile?.register_no}</span> •
            Roll No: <span className="font-bold text-slateDark">{user?.profile?.roll_no}</span> •
            Semester {user?.profile?.semester} (Section {user?.profile?.section})
          </p>
        </div>
        <Link
          to="/student/report"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab self-start transition"
        >
          <FileText className="w-4 h-4" />
          Download Academic Report PDF
        </Link>
      </div>

      {att?.overall?.lowAttendanceAlert && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center gap-3 text-rose-600 shadow-card">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <div className="text-xs sm:text-sm font-medium">
            <span className="font-extrabold">Low Attendance Alert:</span> Your overall attendance is{' '}
            <span className="font-extrabold">{overallPct}%</span>, which is below the mandatory 75% threshold.
          </div>
        </div>
      )}

      {/* Hero Banner Card matching Screen 6 */}
      {activeLive.length > 0 ? (
        <div className="relative rounded-2xl overflow-hidden hero-gradient p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-card">
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl glass-panel flex items-center justify-center shrink-0">
              <Presentation className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-[11px] uppercase font-extrabold tracking-wider text-indigo-200">Live PPT Class in Progress</p>
              <p className="font-extrabold text-base">{activeLive[0].title} ({activeLive[0].subject_code})</p>
            </div>
          </div>
          <Link
            to="/student/live-class"
            className="relative z-10 px-5 py-2.5 rounded-full bg-white text-brand text-xs font-extrabold hover:bg-brandSoft inline-flex items-center gap-1.5 self-start shadow-card"
          >
            Join / Resume Class <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="relative rounded-2xl overflow-hidden hero-gradient p-5 text-white shadow-card">
          <div className="relative z-10 max-w-md">
            <h3 className="text-base font-extrabold">Build Your Academic Momentum</h3>
            <p className="text-xs text-indigo-100/85 mt-1">
              Stay above 75% attendance, submit assignments on time, and track your internal performance!
            </p>
          </div>
          <svg viewBox="0 0 120 80" className="absolute right-0 bottom-0 h-full w-36 pointer-events-none">
            <polygon points="35,80 75,24 115,80" fill="#4F67F6" fillOpacity="0.75" />
            <polygon points="62,80 92,38 122,80" fill="#1E294B" fillOpacity="0.8" />
            <line x1="75" y1="24" x2="75" y2="10" stroke="#FFFFFF" strokeWidth="1.8" />
            <polygon points="75,10 89,14 75,18" fill="#F472B6" />
          </svg>
        </div>
      )}

      {/* Progress Ring Card + 2x2 Stat Grid matching Screen 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ProgressRingCard
          percentage={overallPct}
          title="Attendance Progress"
          subtitle={`${att?.overall?.present ?? 0} of ${att?.overall?.conducted ?? 0} classes`}
          detail={overallPct >= 75 ? 'Keep going! You are on track!' : 'Action needed: attend upcoming classes'}
          accentColor={overallPct >= 75 ? '#5B6BF8' : '#F43F5E'}
        />

        <div className="lg:col-span-2 grid grid-cols-2 gap-3">
          <Link to="/student/attendance" className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-500 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] text-gray-400 font-semibold block truncate">Attendance</span>
              <span className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight">{overallPct}%</span>
            </div>
          </Link>

          <Link to="/student/assignments" className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] text-gray-400 font-semibold block truncate">Pending Tasks</span>
              <span className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight">{pendingAssignments}</span>
            </div>
          </Link>

          <Link to="/student/marks" className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] text-gray-400 font-semibold block truncate">Avg Internal</span>
              <span className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight">{avgMarks}<span className="text-xs text-gray-400">/40</span></span>
            </div>
          </Link>

          <Link to="/student/live-class" className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-brand flex items-center justify-center shrink-0">
              <Presentation className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] text-gray-400 font-semibold block truncate">Live PPT Class</span>
              <span className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight">
                {activeLive.length}
              </span>
            </div>
          </Link>
        </div>
      </div>

      {/* Quick Actions Row matching Screen 2 */}
      <div>
        <h3 className="text-sm font-extrabold text-slateDark mb-3">Quick Actions</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link to="/student/attendance" className="bg-white rounded-2xl p-3.5 shadow-card flex items-center gap-3 hover:border-brand/40 border border-transparent transition">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-brand flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-slateDark">Mark Attendance</p>
              <p className="text-[10px] text-gray-400">GPS + PIN Verified</p>
            </div>
          </Link>

          <Link to="/student/assignments" className="bg-white rounded-2xl p-3.5 shadow-card flex items-center gap-3 hover:border-brand/40 border border-transparent transition">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-slateDark">Assignments</p>
              <p className="text-[10px] text-gray-400">{completedAssignments}/{assignments.length} done</p>
            </div>
          </Link>

          <Link to="/student/timetable" className="bg-white rounded-2xl p-3.5 shadow-card flex items-center gap-3 hover:border-brand/40 border border-transparent transition">
            <div className="w-11 h-11 rounded-2xl bg-sky-50 text-sky-500 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-slateDark">Timetable</p>
              <p className="text-[10px] text-gray-400">Weekly schedule</p>
            </div>
          </Link>

          <Link to="/student/materials" className="bg-white rounded-2xl p-3.5 shadow-card flex items-center gap-3 hover:border-brand/40 border border-transparent transition">
            <div className="w-11 h-11 rounded-2xl bg-fuchsia-50 text-fuchsia-500 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-slateDark">Study Notes</p>
              <p className="text-[10px] text-gray-400">PDF & Question Bank</p>
            </div>
          </Link>
        </div>
      </div>

      {/* Analytics Section matching Screen 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AreaSplineChart
          title="Subject Attendance Trend"
          points={(att?.subjectSummary || []).map((s) => ({
            label: s.subject_code,
            value: s.percentage,
          }))}
        />
        <PieChartCard
          title="Published Midterm Internal Marks"
          subtitle="Total internal marks (Exam 1 + Exam 2)"
          valueSuffix=" / 40"
          items={marks.map((m) => ({
            label: `${m.subject_code} — ${m.subject_name}`,
            shortLabel: m.subject_code,
            value: Number(m.total_internal_mark || 0),
          }))}
        />
      </div>

      {/* Notifications & Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-brand" />
              <h3 className="font-extrabold text-sm text-slateDark">Recent Announcements</h3>
            </div>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={clearRecentNotifications}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white text-[11px] font-bold transition"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-gray-400">No announcements right now.</p>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <div key={n.id} className="p-3.5 rounded-2xl bg-appBg border border-slate-100">
                  <span className="px-2 py-0.5 rounded-full bg-brandSoft text-brand text-[10px] font-bold uppercase">{n.category}</span>
                  <p className="text-xs font-extrabold text-slateDark mt-1.5">{n.title}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-4 h-4 text-fuchsia-500" />
            <h3 className="font-extrabold text-sm text-slateDark">Upcoming Department Events</h3>
          </div>
          <div className="space-y-3">
            {events.map((ev) => (
              <div key={ev.id} className="p-3.5 rounded-2xl bg-appBg border border-slate-100">
                <div className="flex justify-between text-[11px]">
                  <span className="font-extrabold text-brand">{ev.category}</span>
                  <span className="text-gray-400 font-semibold">{new Date(ev.event_date).toLocaleDateString()}</span>
                </div>
                <p className="text-xs font-extrabold text-slateDark mt-1">{ev.title}</p>
                <p className="text-[11px] text-gray-500">Venue: {ev.venue}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
