import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, UserCheck, Building2, Presentation, AlertTriangle, MessageSquare,
} from 'lucide-react';
import api from '../../services/api';
import { getAttendanceDashboard } from '../../services/attendanceService';
import { AreaSplineChart, PieChartCard } from '../../components/AnalyticsChart';

export default function StaffDashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);

  useEffect(() => {
    api.get('/department/analytics').then((r) => setAnalytics(r.data)).catch(() => {});
    getAttendanceDashboard().then((d) => setAlerts(d.lowAttendanceAlerts || [])).catch(() => {});
    api.get('/department/feedback').then((r) => setFeedbacks(r.data.requests || [])).catch(() => {});
  }, []);

  const respondFeedback = async (id, responseText) => {
    await api.patch(`/department/feedback/${id}/respond`, { status: 'Resolved', response: responseText });
    const { data } = await api.get('/department/feedback');
    setFeedbacks(data.requests || []);
  };

  const c = analytics?.counts || {};

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-gray-400">Faculty Workspace</p>
        <h1 className="text-2xl font-extrabold text-slateDark">Staff Overview &amp; Student Analytics</h1>
        <p className="text-xs text-gray-400 mt-0.5">Department of Computer Science Engineering — Academic Control Center</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Link to="/staff/students" className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-500 flex items-center justify-center shrink-0"><Users className="w-5 h-5" /></div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Total Students</span>
            <p className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight mt-0.5">{c.totalStudents ?? 0}</p>
          </div>
        </Link>
        <Link to="/staff/attendance" className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0"><UserCheck className="w-5 h-5" /></div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Active Sessions</span>
            <p className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight mt-0.5">{c.activeSessions ?? 0}</p>
          </div>
        </Link>
        <Link to="/staff/bookings" className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0"><Building2 className="w-5 h-5" /></div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Pending Bookings</span>
            <p className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight mt-0.5">{c.pendingBookings ?? 0}</p>
          </div>
        </Link>
        <Link to="/staff/live-class" className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0"><Presentation className="w-5 h-5" /></div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Live PPT Classes</span>
            <p className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight mt-0.5">{c.liveClasses ?? 0}</p>
          </div>
        </Link>
      </div>

      {alerts.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-2 shadow-card">
          <div className="flex items-center gap-2 text-rose-600 font-extrabold text-xs">
            <AlertTriangle className="w-4 h-4" />
            Low Attendance Alerts (&lt; 75%) — {alerts.length} Student(s)
          </div>
          <div className="flex flex-wrap gap-2">
            {alerts.map((a) => (
              <span key={a.studentId} className="px-3 py-1 rounded-full bg-white border border-rose-200 text-xs font-bold text-rose-600">
                {a.registerNo} ({a.name}): {a.percentage}%
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AreaSplineChart
          title="Subject-wise Attendance Rate"
          points={(analytics?.subjectAttendance || []).map((s) => ({
            label: s.code,
            value: s.percentage,
          }))}
        />
        <PieChartCard
          title="Subject-wise Average Internal Marks"
          valueSuffix=" / 40"
          items={(analytics?.subjectPerformance || []).map((s) => ({
            label: `${s.code} — ${s.name}`,
            shortLabel: s.code,
            value: Number(s.avg_marks || 0),
          }))}
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-3">
        <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><MessageSquare className="w-4 h-4" /></span>
          Student Requests &amp; Feedback
        </h3>
        {feedbacks.length === 0 ? (
          <p className="text-xs text-gray-400">No student requests yet.</p>
        ) : (
          <div className="space-y-2.5">
            {feedbacks.map((f) => (
              <div key={f.id} className="p-4 rounded-2xl bg-appBg border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-extrabold text-brand">{f.category} &bull; {f.register_no} ({f.student_name})</span>
                  <p className="font-bold text-xs text-slateDark mt-0.5">{f.subject}</p>
                  <p className="text-xs text-gray-500">{f.message}</p>
                  {f.response && <p className="text-xs text-emerald-600 font-bold mt-1">Reply: {f.response}</p>}
                </div>
                {f.status === 'Open' ? (
                  <button
                    onClick={() => {
                      const reply = window.prompt('Enter response to student:');
                      if (reply) respondFeedback(f.id, reply);
                    }}
                    className="px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab shrink-0"
                  >
                    Respond &amp; Resolve
                  </button>
                ) : (
                  <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-600 text-xs font-bold shrink-0">{f.status}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
