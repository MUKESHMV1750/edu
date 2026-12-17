import React, { useEffect, useState } from 'react';
import { BookOpen, Download, MessageSquare, CalendarDays } from 'lucide-react';
import api, { getFileUrl } from '../../services/api';

export default function StudentMaterialsAndFeedback() {
  const [materials, setMaterials] = useState([]);
  const [requests, setRequests] = useState([]);
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState({ category: 'Academic Request', subject: '', message: '' });

  const loadAll = async () => {
    const [mRes, fRes, eRes] = await Promise.all([
      api.get('/department/materials'),
      api.get('/department/feedback'),
      api.get('/department/events'),
    ]);
    setMaterials(mRes.data.materials || []);
    setRequests(fRes.data.requests || []);
    setEvents(eRes.data.events || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const submitFeedback = async (e) => {
    e.preventDefault();
    await api.post('/department/feedback', form);
    setForm({ category: 'Academic Request', subject: '', message: '' });
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Study Materials, Feedback & Events</h1>
        <p className="text-xs text-gray-400 mt-0.5">Access lecture notes, question papers, submit requests, and view department events</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
        <h2 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><BookOpen className="w-4 h-4" /></span>
          Study Materials & Question Papers
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {materials.map((m) => (
            <div key={m.id} className="p-4 rounded-2xl bg-appBg border border-slate-100 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="px-2 py-0.5 rounded-full bg-brandSoft text-brand text-[10px] font-bold uppercase">{m.category} • {m.subject_code}</span>
                <p className="font-bold text-xs text-slateDark truncate mt-1">{m.title}</p>
                <p className="text-[11px] text-gray-400 truncate">{m.description}</p>
              </div>
              {m.file_path ? (
                <a
                  href={getFileUrl(m.file_path)}
                  target="_blank"
                  rel="noreferrer"
                  className="w-9 h-9 rounded-full bg-brand text-white hover:bg-brandDark flex items-center justify-center shadow-fab shrink-0"
                  title="Download"
                >
                  <Download className="w-4 h-4" />
                </a>
              ) : (
                <span className="text-[11px] text-gray-400 shrink-0">{m.file_name}</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
          <h2 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center"><MessageSquare className="w-4 h-4" /></span>
            Student Feedback & Academic Requests
          </h2>
          <form onSubmit={submitFeedback} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="px-3 py-2 rounded-xl bg-appBg border border-slate-200 text-xs"
              >
                <option>Academic Request</option>
                <option>Attendance Query</option>
                <option>Lab / Infrastructure</option>
                <option>Feedback</option>
              </select>
              <input
                required
                placeholder="Subject"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="px-3 py-2 rounded-xl bg-appBg border border-slate-200 text-xs"
              />
            </div>
            <textarea
              required
              rows={2}
              placeholder="Describe your request or feedback..."
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-appBg border border-slate-200 text-xs"
            />
            <button type="submit" className="px-5 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab">
              Submit Request
            </button>
          </form>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            {requests.map((r) => (
              <div key={r.id} className="p-3 rounded-2xl bg-appBg border border-slate-100 text-xs space-y-1">
                <div className="flex justify-between font-bold">
                  <span className="text-slateDark">{r.subject}</span>
                  <span className="text-brand">{r.status}</span>
                </div>
                <p className="text-gray-500">{r.message}</p>
                {r.response && (
                  <p className="text-emerald-600 font-bold">Response: {r.response}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
          <h2 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-fuchsia-50 text-fuchsia-500 flex items-center justify-center"><CalendarDays className="w-4 h-4" /></span>
            Department Events Calendar
          </h2>
          <div className="space-y-3">
            {events.map((ev) => (
              <div key={ev.id} className="p-4 rounded-2xl bg-appBg border border-slate-100">
                <div className="flex justify-between text-[11px]">
                  <span className="font-extrabold text-brand">{ev.category}</span>
                  <span className="text-gray-400 font-semibold">{new Date(ev.event_date).toLocaleDateString()}</span>
                </div>
                <h4 className="font-extrabold text-xs text-slateDark mt-1">{ev.title}</h4>
                <p className="text-xs text-gray-500 mt-0.5">{ev.description}</p>
                <p className="text-[11px] text-gray-400 mt-1 font-medium">Venue: {ev.venue}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
