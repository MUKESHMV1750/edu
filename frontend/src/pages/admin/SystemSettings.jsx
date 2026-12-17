import React, { useEffect, useState } from 'react';
import { Settings, ShieldCheck, Save } from 'lucide-react';
import api from '../../services/api';
import DataTable from '../../components/DataTable';

export default function SystemSettings() {
  const [settings, setSettings] = useState({});
  const [logs, setLogs] = useState([]);
  const [savedMsg, setSavedMsg] = useState('');

  const loadAll = async () => {
    const [sRes, lRes] = await Promise.all([
      api.get('/department/settings'),
      api.get('/department/audit-logs'),
    ]);
    setSettings(sRes.data.settings || {});
    setLogs(lRes.data.logs || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    await api.put('/department/settings', settings);
    setSavedMsg('System settings saved successfully!');
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">System Settings & Audit Logs</h1>
        <p className="text-xs text-gray-400 mt-0.5">Global department rules, attendance threshold, geofence defaults, and security trail</p>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-100 p-6 shadow-card space-y-4">
        <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><Settings className="w-4 h-4" /></span>
          System Configuration
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-bold text-gray-500 mb-1">Institution Name</label>
            <input value={settings.institution_name || ''} onChange={(e) => setSettings({ ...settings, institution_name: e.target.value })} className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          </div>
          <div>
            <label className="block font-bold text-gray-500 mb-1">Department Name</label>
            <input value={settings.department_name || ''} onChange={(e) => setSettings({ ...settings, department_name: e.target.value })} className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          </div>
          <div>
            <label className="block font-bold text-gray-500 mb-1">Academic Year</label>
            <input value={settings.academic_year || ''} onChange={(e) => setSettings({ ...settings, academic_year: e.target.value })} className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          </div>
          <div>
            <label className="block font-bold text-gray-500 mb-1">Min Attendance Alert Threshold (%)</label>
            <input type="number" value={settings.min_attendance_threshold || '75'} onChange={(e) => setSettings({ ...settings, min_attendance_threshold: e.target.value })} className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          </div>
          <div>
            <label className="block font-bold text-gray-500 mb-1">Default Geofence Radius (meters)</label>
            <input type="number" value={settings.default_geofence_radius || '120'} onChange={(e) => setSettings({ ...settings, default_geofence_radius: e.target.value })} className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          </div>
          <div>
            <label className="block font-bold text-gray-500 mb-1">PIN Expiry (minutes)</label>
            <input type="number" value={settings.pin_expiry_minutes || '15'} onChange={(e) => setSettings({ ...settings, pin_expiry_minutes: e.target.value })} className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          </div>
        </div>
        <div className="flex items-center justify-between">
          {savedMsg ? <span className="text-xs font-bold text-emerald-600">{savedMsg}</span> : <span />}
          <button type="submit" className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab">
            <Save className="w-4 h-4" /> Save Settings
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><ShieldCheck className="w-4 h-4" /></span>
          Activity & Audit Logs
        </h3>
        <DataTable
          searchPlaceholder="Search audit logs by action, actor, or details..."
          data={logs}
          columns={[
            { header: 'Timestamp', accessor: 'created_at', render: (r) => new Date(r.created_at).toLocaleString() },
            { header: 'Action', accessor: 'action', render: (r) => <span className="font-extrabold text-brand">{r.action}</span> },
            { header: 'Actor', accessor: 'actor_name', render: (r) => `${r.actor_name} (${r.actor_role})` },
            { header: 'Details', accessor: 'details' },
          ]}
        />
      </div>
    </div>
  );
}
