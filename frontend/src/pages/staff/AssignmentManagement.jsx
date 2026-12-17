import React, { useEffect, useState } from 'react';
import { Plus, Download, Eye, Pencil, Trash2, X, FileText, Upload } from 'lucide-react';
import api, { getFileUrl } from '../../services/api';

const YEARS = [
  { value: 'Year 1', label: '1st Year' },
  { value: 'Year 2', label: '2nd Year' },
  { value: 'Year 3', label: '3rd Year' },
  { value: 'Year 4', label: '4th Year' },
];

export default function AssignmentManagement() {
  const [assignments, setAssignments] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [notice, setNotice] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  // Top Form state
  const [form, setForm] = useState({
    year: 'Year 2',
    semester: 3,
    section: 'A',
    subjectId: '',
    title: '',
    deadline: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    description: '',
  });
  const [file, setFile] = useState(null);

  // View Modal state (Assignment details + Student Submissions)
  const [viewingAssignment, setViewingAssignment] = useState(null);
  const [submissionsView, setSubmissionsView] = useState(null);

  // Edit Modal state
  const [editingAssignment, setEditingAssignment] = useState(null);
  const [editForm, setEditForm] = useState({
    year: 'Year 2',
    semester: 3,
    section: 'A',
    subjectId: '',
    title: '',
    deadline: '',
    description: '',
    status: 'published',
  });
  const [editFile, setEditFile] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadAll = async () => {
    const [aRes, sRes] = await Promise.all([api.get('/assignments'), api.get('/department/subjects')]);
    setAssignments(aRes.data.assignments || []);
    const subs = sRes.data.subjects || [];
    setSubjects(subs);
    if (subs.length) {
      setForm((f) => ({ ...f, subjectId: f.subjectId || subs[0].id }));
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('file', file);
      await api.post('/assignments', fd);
      setForm((f) => ({ ...f, title: '', description: '' }));
      setFile(null);
      setNotice({ type: 'success', text: 'Assignment published successfully.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to create assignment.' });
    } finally {
      setSubmitting(false);
    }
  };

  const openViewModal = async (assignment) => {
    setViewingAssignment(assignment);
    setSubmissionsView(null);
    try {
      const { data } = await api.get(`/assignments/${assignment.id}/submissions`);
      setSubmissionsView(data);
    } catch {
      setSubmissionsView({ assignment, submissions: [] });
    }
  };

  const openEditModal = (assignment) => {
    setEditingAssignment(assignment);
    setEditForm({
      year: assignment.year || `Year ${Math.ceil(Number(assignment.semester || 3) / 2)}`,
      semester: assignment.semester || 3,
      section: assignment.section || 'A',
      subjectId: assignment.subject_id || subjects[0]?.id || '',
      title: assignment.title || '',
      deadline: String(assignment.deadline || '').slice(0, 10),
      description: assignment.description || '',
      status: assignment.status || 'published',
    });
    setEditFile(null);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingAssignment) return;
    setSavingEdit(true);
    setNotice(null);
    try {
      const fd = new FormData();
      Object.entries(editForm).forEach(([k, v]) => fd.append(k, v));
      if (editFile) fd.append('file', editFile);
      const { data } = await api.put(`/assignments/${editingAssignment.id}`, fd);
      setEditingAssignment(null);
      setEditFile(null);
      setNotice({ type: 'success', text: data.message || 'Assignment updated successfully.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to update assignment.' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (assignment) => {
    if (!window.confirm(`Delete assignment "${assignment.title}"? This will also remove its student submissions.`)) {
      return;
    }
    setDeletingId(assignment.id);
    setNotice(null);
    try {
      await api.delete(`/assignments/${assignment.id}`);
      if (viewingAssignment?.id === assignment.id) {
        setViewingAssignment(null);
        setSubmissionsView(null);
      }
      if (editingAssignment?.id === assignment.id) {
        setEditingAssignment(null);
      }
      await loadAll();
      setNotice({ type: 'success', text: `Deleted assignment "${assignment.title}".` });
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete assignment.' });
    } finally {
      setDeletingId('');
    }
  };

  const gradeSubmission = async (submissionId) => {
    const grade = window.prompt('Enter grade / marks (e.g. A+ or 9/10):');
    if (!grade) return;
    await api.patch(`/assignments/submissions/${submissionId}/review`, { grade, status: 'Reviewed' });
    if (viewingAssignment) {
      await openViewModal(viewingAssignment);
    }
  };

  const updateStatus = async (id, status) => {
    await api.patch(`/assignments/${id}/status`, { status });
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Assignment Management</h1>
        <p className="text-xs text-gray-400 mt-0.5">Publish assignments with Year, Semester, Batch &amp; Submitting Date, and view, edit, or delete anytime</p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold border ${
            notice.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-rose-50 text-rose-600 border-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* TOP FORM */}
      <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-6 shadow-card space-y-5">
        <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center">
            <Plus className="w-4 h-4" />
          </span>
          Create &amp; Publish Assignment
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-extrabold text-slateDark mb-1.5">
              Year <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value })}
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              {YEARS.map((y) => (
                <option key={y.value} value={y.value}>{y.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1.5">
              Semester <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={s}>Semester {s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1.5">
              Batch <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.section}
              onChange={(e) => setForm({ ...form, section: e.target.value })}
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              {['A', 'B', 'C'].map((sec) => (
                <option key={sec} value={sec}>Batch {sec} (Section {sec})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1.5">
              Subject <span className="text-rose-500">*</span>
            </label>
            <select
              value={form.subjectId}
              onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1.5">
              Assignment <span className="text-rose-500">*</span>
            </label>
            <input
              required
              placeholder="Enter assignment title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1.5">
              Submitting Date <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 font-semibold text-slateDark focus:border-brand focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block font-extrabold text-slateDark mb-1.5">
              File Uploading <span className="text-gray-400 font-semibold">(Optional — Not Mandatory)</span>
            </label>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.zip"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full max-w-full min-w-0 text-xs file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:bg-brandSoft file:text-brand file:font-bold"
            />
            {file && <p className="text-[11px] text-emerald-600 font-bold mt-1">Selected: {file.name}</p>}
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block font-extrabold text-slateDark mb-1.5">
              Description <span className="text-gray-400 font-semibold">(Optional — Not Mandatory)</span>
            </label>
            <textarea
              rows={2}
              placeholder="Optional instructions or notes..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs text-slateDark focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab disabled:opacity-60 transition"
          >
            <Upload className="w-4 h-4" />
            {submitting ? 'Publishing...' : 'Publish Assignment'}
          </button>
        </div>
      </form>

      {/* BOTTOM LIST MODEL WITH VIEW, EDIT, DELETE */}
      <div className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-6 shadow-card space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-extrabold text-base text-slateDark">Assignments List ({assignments.length})</h2>
            <p className="text-xs text-gray-400">View submissions, edit details, or delete published assignments</p>
          </div>
        </div>

        {assignments.length === 0 ? (
          <div className="py-10 text-center bg-appBg rounded-2xl text-xs text-gray-400 font-medium">
            No assignments created yet. Use the form above to publish one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-appBg text-slateDark uppercase font-extrabold">
                <tr>
                  <th className="px-4 py-3 text-left rounded-l-xl">Assignment</th>
                  <th className="px-4 py-3 text-left">Year / Sem / Batch</th>
                  <th className="px-4 py-3 text-left">Subject</th>
                  <th className="px-4 py-3 text-left">Submitting Date</th>
                  <th className="px-4 py-3 text-center">Submissions</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right rounded-r-xl">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <tr key={a.id} className="hover:bg-appBg/60 transition">
                    <td className="px-4 py-3.5 max-w-[240px]">
                      <p className="font-extrabold text-slateDark truncate">{a.title}</p>
                      {a.file_name && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-brand font-semibold mt-0.5">
                          <FileText className="w-3 h-3" /> {a.file_name}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slateDark whitespace-nowrap">
                      {a.year || `Year ${Math.ceil(Number(a.semester || 3) / 2)}`} &bull; Sem {a.semester} &bull; Batch {a.section}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="font-extrabold text-brand">{a.subject_code}</span>
                      <span className="text-gray-400 ml-1 hidden md:inline">— {a.subject_name}</span>
                    </td>
                    <td className="px-4 py-3.5 font-bold text-slateDark whitespace-nowrap">
                      {String(a.deadline || '').slice(0, 10)}
                    </td>
                    <td className="px-4 py-3.5 text-center whitespace-nowrap">
                      <span className="font-extrabold text-emerald-600">{a.submittedCount}</span>
                      <span className="text-gray-400"> / {a.totalStudents}</span>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <select
                        value={a.status}
                        onChange={(e) => updateStatus(a.id, e.target.value)}
                        className="px-2.5 py-1 rounded-full bg-appBg border border-slate-200 text-[11px] font-bold"
                      >
                        <option value="published">Published</option>
                        <option value="closed">Closed</option>
                        <option value="draft">Draft</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openViewModal(a)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-sky-50 text-sky-600 hover:bg-sky-500 hover:text-white font-bold transition"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(a)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-brandSoft text-brand hover:bg-brand hover:text-white font-bold transition"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === a.id}
                          onClick={() => handleDelete(a)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white font-bold transition disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> {deletingId === a.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* VIEW MODAL (Details + Student Submissions) */}
      {viewingAssignment && (
        <div className="fixed inset-0 z-50 bg-slateDark/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl bg-white rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-brandSoft text-brand text-[11px] font-bold">
                  {viewingAssignment.year || `Year ${Math.ceil(Number(viewingAssignment.semester || 3) / 2)}`} &bull; Sem {viewingAssignment.semester} &bull; Batch {viewingAssignment.section} &bull; {viewingAssignment.subject_code}
                </span>
                <h3 className="text-lg font-extrabold text-slateDark mt-1.5">{viewingAssignment.title}</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Submitting Date: <strong>{String(viewingAssignment.deadline || '').slice(0, 10)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setViewingAssignment(null); setSubmissionsView(null); }}
                className="p-2 rounded-full bg-appBg text-gray-500 hover:text-slateDark"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {viewingAssignment.description && (
              <div className="p-3.5 rounded-2xl bg-appBg text-xs text-gray-600">
                <p className="font-bold text-slateDark mb-1">Description:</p>
                <p>{viewingAssignment.description}</p>
              </div>
            )}

            {viewingAssignment.file_path && (
              <div>
                <a
                  href={getFileUrl(viewingAssignment.file_path)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brandSoft text-brand hover:bg-brand hover:text-white text-xs font-bold transition"
                >
                  <Download className="w-3.5 h-3.5" /> Download Attachment ({viewingAssignment.file_name})
                </a>
              </div>
            )}

            <div className="space-y-2.5">
              <h4 className="font-extrabold text-sm text-slateDark">Student Submissions</h4>
              {!submissionsView ? (
                <p className="text-xs text-gray-400 py-4">Loading submissions...</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-appBg text-gray-500 uppercase font-bold">
                      <tr>
                        <th className="px-3 py-2 text-left">Register No</th>
                        <th className="px-3 py-2 text-left">Name</th>
                        <th className="px-3 py-2 text-center">Status</th>
                        <th className="px-3 py-2 text-left">File</th>
                        <th className="px-3 py-2 text-center">Grade</th>
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {submissionsView.submissions.map((s) => (
                        <tr key={s.student_id}>
                          <td className="px-3 py-2.5 font-extrabold text-brand">{s.register_no}</td>
                          <td className="px-3 py-2.5 font-semibold text-slateDark">{s.name}</td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={`px-2.5 py-0.5 rounded-full font-bold ${
                              s.status === 'Pending' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
                            }`}>{s.status}</span>
                          </td>
                          <td className="px-3 py-2.5">
                            {s.file_path ? (
                              <a href={getFileUrl(s.file_path)} target="_blank" rel="noreferrer" className="text-brand font-bold hover:underline inline-flex items-center gap-1">
                                <Download className="w-3 h-3" /> {s.file_name}
                              </a>
                            ) : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold">{s.grade || '-'}</td>
                          <td className="px-3 py-2.5 text-right">
                            {s.submission_id && (
                              <button onClick={() => gradeSubmission(s.submission_id)} className="px-3 py-1 rounded-full bg-brandSoft text-brand font-bold">
                                Review / Grade
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingAssignment && (
        <div className="fixed inset-0 z-50 bg-slateDark/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveEdit} className="w-full max-w-2xl bg-white rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slateDark">Edit Assignment</h3>
              <button
                type="button"
                onClick={() => setEditingAssignment(null)}
                className="p-2 rounded-full bg-appBg text-gray-500 hover:text-slateDark"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-extrabold text-slateDark mb-1">Year *</label>
                <select
                  value={editForm.year}
                  onChange={(e) => setEditForm({ ...editForm, year: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold"
                >
                  {YEARS.map((y) => (
                    <option key={y.value} value={y.value}>{y.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-extrabold text-slateDark mb-1">Semester *</label>
                <select
                  value={editForm.semester}
                  onChange={(e) => setEditForm({ ...editForm, semester: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>Semester {s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-extrabold text-slateDark mb-1">Batch *</label>
                <select
                  value={editForm.section}
                  onChange={(e) => setEditForm({ ...editForm, section: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold"
                >
                  {['A', 'B', 'C'].map((sec) => (
                    <option key={sec} value={sec}>Batch {sec}</option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-extrabold text-slateDark mb-1">Subject *</label>
                <select
                  value={editForm.subjectId}
                  onChange={(e) => setEditForm({ ...editForm, subjectId: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-extrabold text-slateDark mb-1">Submitting Date *</label>
                <input
                  type="date"
                  required
                  value={editForm.deadline}
                  onChange={(e) => setEditForm({ ...editForm, deadline: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-extrabold text-slateDark mb-1">Assignment *</label>
                <input
                  required
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-semibold"
                />
              </div>

              <div>
                <label className="block font-extrabold text-slateDark mb-1">Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold"
                >
                  <option value="published">Published</option>
                  <option value="closed">Closed</option>
                  <option value="draft">Draft</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block font-extrabold text-slateDark mb-1">
                  Replace File <span className="text-gray-400 font-semibold">(Optional)</span>
                </label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.zip"
                  onChange={(e) => setEditFile(e.target.files?.[0] || null)}
                  className="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-full file:border-0 file:bg-brandSoft file:text-brand file:font-bold"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block font-extrabold text-slateDark mb-1">
                  Description <span className="text-gray-400 font-semibold">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAssignment(null)}
                className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold text-slateDark"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab disabled:opacity-60"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
