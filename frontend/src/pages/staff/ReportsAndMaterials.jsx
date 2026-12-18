import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, CalendarDays, Trash2, Upload, Plus, Eye, Download, X, ExternalLink, FileText } from 'lucide-react';
import api, { getFileUrl } from '../../services/api';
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
  const [uploadingMat, setUploadingMat] = useState(false);
  const [matNotice, setMatNotice] = useState(null);
  const [previewMaterial, setPreviewMaterial] = useState(null);
  const matFileInputRef = useRef(null);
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
    if (subs.length && !matForm.subjectId) {
      setMatForm((f) => ({ ...f, subjectId: subs[0].id, semester: subs[0].semester || 3 }));
    }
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
    setMatNotice(null);
    if (!matFile) {
      setMatNotice({ type: 'error', text: 'Please select a PDF file to upload.' });
      return;
    }
    setUploadingMat(true);
    try {
      const fd = new FormData();
      Object.entries(matForm).forEach(([k, v]) => fd.append(k, v));
      fd.append('file', matFile);
      await api.post('/department/materials', fd);
      setMatForm((f) => ({ ...f, title: '', description: '' }));
      setMatFile(null);
      if (matFileInputRef.current) matFileInputRef.current.value = '';
      setMatNotice({ type: 'success', text: 'PDF uploaded and published for students.' });
      await loadAll();
    } catch (err) {
      setMatNotice({ type: 'error', text: err.response?.data?.error || 'Failed to upload PDF material.' });
    } finally {
      setUploadingMat(false);
    }
  };

  const handleDownloadMaterial = async (m) => {
    const url = getFileUrl(m.file_path);
    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('Download failed');
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = m.file_name || 'study-material.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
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
                Upload Study Material (PDF)
              </h3>
              {matNotice && (
                <div className={`px-3 py-2 rounded-xl text-xs font-bold border ${
                  matNotice.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-600 border-rose-200'
                }`}>
                  {matNotice.text}
                </div>
              )}
              <input required placeholder="Material Title" value={matForm.title} onChange={(e) => setMatForm({ ...matForm, title: e.target.value })} className="w-full h-10 px-3.5 rounded-xl bg-appBg border border-slate-200 text-xs" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <select
                  value={matForm.subjectId}
                  onChange={(e) => {
                    const sub = subjects.find((s) => s.id === e.target.value);
                    setMatForm({ ...matForm, subjectId: e.target.value, semester: sub?.semester || matForm.semester });
                  }}
                  className="h-10 px-3 rounded-xl bg-appBg border border-slate-200 font-semibold"
                >
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
                </select>
                <select
                  value={matForm.semester}
                  onChange={(e) => setMatForm({ ...matForm, semester: Number(e.target.value) })}
                  className="h-10 px-3 rounded-xl bg-appBg border border-slate-200 font-semibold"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => <option key={sem} value={sem}>Semester {sem}</option>)}
                </select>
                <select value={matForm.category} onChange={(e) => setMatForm({ ...matForm, category: e.target.value })} className="h-10 px-3 rounded-xl bg-appBg border border-slate-200 font-semibold">
                  <option>Lecture Notes</option>
                  <option>PPT Slides</option>
                  <option>Question Papers</option>
                  <option>Reference Material</option>
                </select>
              </div>
              <textarea placeholder="Description (optional)" rows={2} value={matForm.description} onChange={(e) => setMatForm({ ...matForm, description: e.target.value })} className="w-full px-3.5 py-2 rounded-xl bg-appBg border border-slate-200 text-xs" />
              <div className="space-y-1">
                <input
                  ref={matFileInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  required
                  onChange={(e) => setMatFile(e.target.files?.[0] || null)}
                  className="w-full max-w-full min-w-0 text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-brandSoft file:text-brand file:font-bold"
                />
                {matFile && (
                  <p className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" /> {matFile.name} ({Math.max(1, Math.round(matFile.size / 1024))} KB)
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={uploadingMat}
                className="w-full py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" /> {uploadingMat ? 'Uploading PDF...' : 'Upload PDF Material'}
              </button>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                {materials.map((m) => (
                  <div key={m.id} className="flex justify-between items-center gap-2 p-3 rounded-2xl bg-appBg text-xs">
                    <div className="min-w-0">
                      <p className="truncate"><strong className="text-brand">{m.subject_code}</strong> (Sem {m.semester}): {m.title}</p>
                      <p className="text-[11px] text-gray-400 truncate">{m.category} • {m.file_name}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {m.file_path && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewMaterial(m)}
                            title="View PDF"
                            className="p-1.5 rounded-full bg-white border border-slate-200 text-brand hover:bg-brandSoft"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadMaterial(m)}
                            title="Download PDF"
                            className="p-1.5 rounded-full bg-white border border-slate-200 text-slateDark hover:text-brand"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => api.delete(`/department/materials/${m.id}`).then(loadAll)}
                        title="Delete"
                        className="p-1.5 rounded-full bg-rose-50 text-rose-500 hover:bg-rose-500 hover:text-white"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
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

          {previewMaterial && (
            <div className="fixed inset-0 z-50 bg-slateDark/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="font-extrabold text-sm text-slateDark truncate">{previewMaterial.title}</h4>
                    <p className="text-[11px] text-gray-400 truncate">{previewMaterial.subject_code} • {previewMaterial.file_name}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={getFileUrl(previewMaterial.file_path)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-appBg border border-slate-200 text-xs font-bold text-slateDark hover:text-brand"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> New Tab
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDownloadMaterial(previewMaterial)}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-brand text-white text-xs font-bold hover:bg-brandDark"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMaterial(null)}
                      className="p-1.5 rounded-full bg-appBg text-gray-500 hover:text-slateDark"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <iframe
                  title={previewMaterial.title}
                  src={getFileUrl(previewMaterial.file_path)}
                  className="w-full flex-1 bg-slate-50"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
