import React, { useEffect, useState } from 'react';
import { BookOpen, CalendarDays, Trash2, Upload, Plus } from 'lucide-react';
import api from '../../services/api';
import { fetchStudentReportData } from '../../services/reportService';
import PDFReport from '../../components/PDFReport';

export default function ReportsAndMaterials({ mode = 'reports' }) {
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [semester, setSemester] = useState(3);
  const [reportData, setReportData] = useState(null);

  const [materials, setMaterials] = useState([]);
  const [events, setEvents] = useState([]);
  const [matForm, setMatForm] = useState({ title: '', description: '', subjectId: '', semester: 3, category: 'Lecture Notes' });
  const [matFile, setMatFile] = useState(null);
  const [evtForm, setEvtForm] = useState({ title: '', category: 'Workshop', eventDate: '', venue: '', description: '' });

  const loadAll = async () => {
    const [stuRes, subRes, matRes, evtRes] = await Promise.all([
      api.get('/people/students'),
      api.get('/department/subjects'),
      api.get('/department/materials'),
      api.get('/department/events'),
    ]);
    const stus = stuRes.data.students || [];
    const subs = subRes.data.subjects || [];
    setStudents(stus);
    setSubjects(subs);
    setMaterials(matRes.data.materials || []);
    setEvents(evtRes.data.events || []);

    if (stus.length && !selectedStudentId) setSelectedStudentId(stus[0].id);
    if (subs.length && !matForm.subjectId) setMatForm((f) => ({ ...f, subjectId: subs[0].id }));
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (selectedStudentId) {
      fetchStudentReportData(selectedStudentId, semester).then(setReportData).catch(() => {});
    }
  }, [selectedStudentId, semester]);

  const uploadMaterial = async (e) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(matForm).forEach(([k, v]) => fd.append(k, v));
    if (matFile) fd.append('file', matFile);
    await api.post('/department/materials', fd);
    setMatForm((f) => ({ ...f, title: '', description: '' }));
    setMatFile(null);
    loadAll();
  };

  const createEvent = async (e) => {
    e.preventDefault();
    await api.post('/department/events', evtForm);
    setEvtForm({ title: '', category: 'Workshop', eventDate: '', venue: '', description: '' });
    loadAll();
  };

  return (
    <div className="space-y-6">
      {mode === 'reports' ? (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
            <div>
              <h1 className="text-2xl font-extrabold text-slateDark">Academic PDF Reports</h1>
              <p className="text-xs text-gray-400 mt-0.5">Generate individual student or semester-wise official Academic Reports</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full sm:w-auto px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold shadow-card"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.register_no} — {s.name}</option>
                ))}
              </select>
              <select
                value={semester}
                onChange={(e) => setSemester(Number(e.target.value))}
                className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold shadow-card"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={s}>Sem {s}</option>)}
              </select>
            </div>
          </div>
          <PDFReport reportData={reportData} studentId={selectedStudentId} />
        </>
      ) : (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold text-slateDark">Study Materials & Department Events</h1>
            <p className="text-xs text-gray-400 mt-0.5">Upload lecture notes, question banks, and schedule department activities</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={uploadMaterial} className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-3">
              <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><BookOpen className="w-4 h-4" /></span>
                Upload Study Material
              </h3>
              <input required placeholder="Material Title" value={matForm.title} onChange={(e) => setMatForm({ ...matForm, title: e.target.value })} className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200 text-xs" />
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select value={matForm.subjectId} onChange={(e) => setMatForm({ ...matForm, subjectId: e.target.value })} className="h-10 px-3 rounded-xl bg-appBg border border-slate-200 font-semibold">
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
                </select>
                <select value={matForm.category} onChange={(e) => setMatForm({ ...matForm, category: e.target.value })} className="h-10 px-3 rounded-xl bg-appBg border border-slate-200 font-semibold">
                  <option>Lecture Notes</option>
                  <option>PPT Slides</option>
                  <option>Question Papers</option>
                  <option>Reference Material</option>
                </select>
              </div>
              <textarea placeholder="Description" rows={2} value={matForm.description} onChange={(e) => setMatForm({ ...matForm, description: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-appBg border border-slate-200 text-xs" />
              <input type="file" onChange={(e) => setMatFile(e.target.files?.[0])} className="w-full max-w-full min-w-0 text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-brandSoft file:text-brand file:font-bold" />
              <button type="submit" className="w-full py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab flex items-center justify-center gap-1.5">
                <Upload className="w-3.5 h-3.5" /> Upload Material
              </button>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                {materials.map((m) => (
                  <div key={m.id} className="flex justify-between items-center p-3 rounded-2xl bg-appBg text-xs">
                    <span><strong className="text-brand">{m.subject_code}</strong>: {m.title} ({m.category})</span>
                    <button type="button" onClick={() => api.delete(`/department/materials/${m.id}`).then(loadAll)} className="text-rose-500">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </form>

            <form onSubmit={createEvent} className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-3">
              <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-fuchsia-50 text-fuchsia-500 flex items-center justify-center"><CalendarDays className="w-4 h-4" /></span>
                Add Department Event
              </h3>
              <input required placeholder="Event Title" value={evtForm.title} onChange={(e) => setEvtForm({ ...evtForm, title: e.target.value })} className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200 text-xs" />
              <div className="grid grid-cols-3 gap-2 text-xs">
                <select value={evtForm.category} onChange={(e) => setEvtForm({ ...evtForm, category: e.target.value })} className="h-10 px-2.5 rounded-xl bg-appBg border border-slate-200 font-semibold">
                  <option>Workshop</option>
                  <option>Seminar</option>
                  <option>Project Review</option>
                  <option>Placement</option>
                </select>
                <input required type="date" value={evtForm.eventDate} onChange={(e) => setEvtForm({ ...evtForm, eventDate: e.target.value })} className="h-10 px-2.5 rounded-xl bg-appBg border border-slate-200" />
                <input required placeholder="Venue" value={evtForm.venue} onChange={(e) => setEvtForm({ ...evtForm, venue: e.target.value })} className="h-10 px-2.5 rounded-xl bg-appBg border border-slate-200" />
              </div>
              <textarea placeholder="Event details" rows={2} value={evtForm.description} onChange={(e) => setEvtForm({ ...evtForm, description: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-appBg border border-slate-200 text-xs" />
              <button type="submit" className="w-full py-2.5 rounded-full bg-slateDark hover:bg-brandDark text-white text-xs font-bold shadow-card flex items-center justify-center gap-1.5">
                <Plus className="w-3.5 h-3.5" /> Publish Event
              </button>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                {events.map((ev) => (
                  <div key={ev.id} className="flex justify-between items-center p-3 rounded-2xl bg-appBg text-xs">
                    <span><strong className="text-brand">{ev.category}</strong>: {ev.title} ({ev.venue})</span>
                    <button type="button" onClick={() => api.delete(`/department/events/${ev.id}`).then(loadAll)} className="text-rose-500">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
