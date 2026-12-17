import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, UserCog, Building, DoorOpen, ShieldCheck } from 'lucide-react';
import api from '../../services/api';
import { AreaSplineChart, PieChartCard } from '../../components/AnalyticsChart';

export default function AdminDashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    api.get('/department/analytics').then((r) => setAnalytics(r.data)).catch(() => {});
    api.get('/department/audit-logs').then((r) => setLogs((r.data.logs || []).slice(0, 8))).catch(() => {});
  }, []);

  const c = analytics?.counts || {};

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-gray-400">Administration Control</p>
        <h1 className="text-2xl font-extrabold text-slateDark">Admin Overview & Department Analytics</h1>
        <p className="text-xs text-gray-400 mt-0.5">Annamalai University — Department of Computer Science Engineering</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Link to="/admin/students" className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-500 flex items-center justify-center shrink-0"><Users className="w-5 h-5" /></div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Total Students</span>
            <p className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight mt-0.5">{c.totalStudents ?? 0}</p>
          </div>
        </Link>
        <Link to="/admin/users" className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0"><UserCog className="w-5 h-5" /></div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Faculty / Staff</span>
            <p className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight mt-0.5">{c.totalStaff ?? 0}</p>
          </div>
        </Link>
        <Link to="/admin/departments" className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-brand flex items-center justify-center shrink-0"><Building className="w-5 h-5" /></div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">CSE Subjects</span>
            <p className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight mt-0.5">{c.totalSubjects ?? 0}</p>
          </div>
        </Link>
        <Link to="/admin/classrooms" className="bg-white rounded-2xl border border-slate-100 p-3.5 sm:p-4 shadow-card flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0"><DoorOpen className="w-5 h-5" /></div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-gray-400 block truncate">Classrooms</span>
            <p className="text-lg sm:text-xl font-extrabold text-slateDark leading-tight mt-0.5">{c.totalClassrooms ?? 0}</p>
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AreaSplineChart
          title="Department Attendance by Subject"
          points={(analytics?.subjectAttendance || []).map((s) => ({
            label: s.code,
            value: s.percentage,
          }))}
        />
        <PieChartCard
          title="Average Internal Marks by Subject"
          valueSuffix=" / 40"
          items={(analytics?.subjectPerformance || []).map((s) => ({
            label: `${s.code} — ${s.name}`,
            shortLabel: s.code,
            value: Number(s.avg_marks || 0),
          }))}
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><ShieldCheck className="w-4 h-4" /></span>
            Recent System Audit Activity
          </h3>
          <Link to="/admin/settings" className="text-xs font-bold text-brand hover:underline">
            View Full Audit Logs →
          </Link>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {logs.map((l) => (
            <div key={l.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <span className="font-extrabold text-brand">{l.action}</span> •{' '}
                <span className="font-bold text-slateDark">{l.actor_name} ({l.actor_role})</span>
                <p className="text-gray-500">{l.details}</p>
              </div>
              <span className="text-gray-400 shrink-0">{new Date(l.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
