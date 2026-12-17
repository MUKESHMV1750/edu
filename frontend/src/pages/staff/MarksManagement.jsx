import React, { useEffect, useState } from 'react';
import { Download, Send, Save, History, Plus, Pencil, Trash2, Search, X } from 'lucide-react';
import api from '../../services/api';
import ExcelImport from '../../components/ExcelImport';
import DataTable from '../../components/DataTable';
import { downloadBackendExcel, uploadMarksExcel } from '../../services/excelService';

const YEARS = [
  { value: '', label: 'All Years' },
  { value: '1', label: '1st Year (Sem 1-2)' },
  { value: '2', label: '2nd Year (Sem 3-4)' },
  { value: '3', label: '3rd Year (Sem 5-6)' },
  { value: '4', label: '4th Year (Sem 7-8)' },
];

export default function MarksManagement() {
  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [marks, setMarks] = useState([]);
  const [history, setHistory] = useState([]);

  // Top Filter & Search Bar: Year, Sem, Batch, Subject, Search
  const [year, setYear] = useState('2');
  const [semester, setSemester] = useState('3');
  const [section, setSection] = useState('A');
  const [subjectId, setSubjectId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [tab, setTab] = useState('marks');
  const [notice, setNotice] = useState(null);
  const [deletingId, setDeletingId] = useState('');

  // Add / Edit Modal state from Marks Register
  const [modalMode, setModalMode] = useState(null); // 'add' | 'edit' | null
  const [savingModal, setSavingModal] = useState(false);
  const [modalForm, setModalForm] = useState({
    studentId: '',
    subjectId: '',
    semester: 3,
    exam1Marks: 0,
    exam2Marks: 0,
    correctionReason: '',
  });

  const loadSetup = async () => {
    const [subRes, stuRes] = await Promise.all([
      api.get('/department/subjects'),
      api.get('/people/students'),
    ]);
    const subs = subRes.data.subjects || [];
    const stus = stuRes.data.students || [];
    setSubjects(subs);
    setStudents(stus);
    if (subs.length && !subjectId) setSubjectId(subs[0].id);
  };

  const loadMarks = async () => {
    const [mRes, hRes] = await Promise.all([
      api.get('/academics/marks', { params: { year, semester, section, subjectId } }),
      api.get('/academics/marks/corrections'),
    ]);
    setMarks(mRes.data.marks || []);
    setHistory(hRes.data.history || []);
  };

  useEffect(() => {
    loadSetup();
  }, []);

  useEffect(() => {
    loadMarks();
  }, [year, semester, section, subjectId]);

  const handleYearChange = (val) => {
    setYear(val);
    if (val) {
      const yNum = Number(val);
      const curSem = Number(semester);
      if (!curSem || Math.ceil(curSem / 2) !== yNum) {
        setSemester('');
      }
    }
  };

  const openAddModal = () => {
    const fallbackSem = Number(semester) || (year ? Number(year) * 2 - 1 : 3);
    const matchingStu = students.find(
      (s) =>
        (!semester || Number(s.semester) === Number(semester)) &&
        (!section || String(s.section).toUpperCase() === String(section).toUpperCase())
    );
    setModalForm({
      studentId: matchingStu?.id || students[0]?.id || '',
      subjectId: subjectId || subjects[0]?.id || '',
      semester: fallbackSem,
      exam1Marks: 18,
      exam2Marks: 18,
      correctionReason: '',
    });
    setModalMode('add');
  };

  const openEditModal = (row) => {
    setModalForm({
      studentId: row.student_id,
      subjectId: row.subject_id,
      semester: row.semester,
      exam1Marks: row.exam1_marks ?? 0,
      exam2Marks: row.exam2_marks ?? 0,
      correctionReason: row.correction_reason || '',
    });
    setModalMode('edit');
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    setSavingModal(true);
    setNotice(null);
    try {
      await api.post('/academics/marks', modalForm);
      setModalMode(null);
      setNotice({
        type: 'success',
        text: modalMode === 'edit' ? 'Student marks updated successfully.' : 'Student marks added to register.',
      });
      await loadMarks();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to save marks.' });
    } finally {
      setSavingModal(false);
    }
  };

  const handleDeleteMark = async (row) => {
    if (!window.confirm(`Delete marks for ${row.roll_no} (${row.student_name}) — ${row.subject_code}?`)) {
      return;
    }
    setDeletingId(row.id);
    setNotice(null);
    try {
      await api.delete(`/academics/marks/${row.id}`);
      await loadMarks();
      setNotice({ type: 'success', text: `Deleted marks record for ${row.roll_no} (${row.subject_code}).` });
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete mark record.' });
    } finally {
      setDeletingId('');
    }
  };

  const handlePublish = async () => {
    const targetSem = Number(semester) || 3;
    const { data } = await api.post('/academics/marks/publish', { semester: targetSem, subjectId });
    setNotice({ type: 'success', text: data.message });
    loadMarks();
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredMarks = q
    ? marks.filter((m) =>
        [m.roll_no, m.register_no, m.student_name, m.subject_code, m.subject_name, `batch ${m.section}`]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(q))
      )
    : marks;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slateDark">Midterm Examination Marks Management</h1>
          <p className="text-xs text-gray-400 mt-0.5">Filter by Year, Semester &amp; Batch, import/export Excel, and manage the marks register</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadBackendExcel(`/academics/marks/export?semester=${semester}&subjectId=${subjectId}`, 'AU_CSE_Internal_Marks.xlsx')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold text-slateDark shadow-card hover:bg-brandSoft hover:text-brand"
          >
            <Download className="w-4 h-4" /> Export Excel
          </button>
          <button
            type="button"
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-card"
          >
            <Send className="w-4 h-4" /> Publish Marks
          </button>
        </div>
      </div>

      {/* Top Select & Searching Bar (Year, Sem, Batch, Subject, Search) */}
      <div className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-5 shadow-card space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block font-extrabold text-slateDark mb-1">Year</label>
            <select
              value={year}
              onChange={(e) => handleYearChange(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              {YEARS.map((y) => (
                <option key={y.value} value={y.value}>{y.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1">Semester</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              <option value="">All Semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={String(s)}>Semester {s}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1">Batch / Section</label>
            <select
              value={section}
              onChange={(e) => setSection(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              <option value="">All Batches</option>
              {['A', 'B', 'C'].map((sec) => (
                <option key={sec} value={sec}>Batch {sec}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold text-slateDark focus:border-brand focus:outline-none"
            >
              <option value="">All Subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-extrabold text-slateDark mb-1">Search</label>
            <div className="flex items-center h-10 rounded-xl border border-slate-200 bg-white px-3 gap-2 focus-within:border-brand">
              <Search className="w-4 h-4 text-gray-400 shrink-0" />
              <input
                type="text"
                placeholder="Roll No, Name, Subject..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-full text-xs font-semibold text-slateDark focus:outline-none"
              />
            </div>
          </div>
        </div>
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

      <ExcelImport
        title="Midterm Marks Excel Import"
        subtitle="Columns: S.No, Roll No, Name, Midterm Exam 1, Midterm Exam 2, Total Internal Mark"
        templateFilename="AU_CSE_Midterm_Marks_Template.xlsx"
        templateRows={[
          { 'S.No': 1, 'Roll No': 'CSE001', Name: 'Arjun Krishnan', 'Midterm Exam 1': 18, 'Midterm Exam 2': 20, 'Total Internal Mark': 38 },
          { 'S.No': 2, 'Roll No': 'CSE002', Name: 'Divya Bharathi', 'Midterm Exam 1': 16, 'Midterm Exam 2': 17, 'Total Internal Mark': 33 },
        ]}
        onUpload={async (file) => {
          const res = await uploadMarksExcel(file, {
            subjectId: subjectId || subjects[0]?.id,
            semester: Number(semester) || 3,
          });
          loadMarks();
          return res;
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('marks')}
            className={`px-4 py-2 rounded-full text-xs font-bold ${
              tab === 'marks' ? 'bg-brand text-white shadow-fab' : 'bg-white text-gray-500 shadow-card'
            }`}
          >
            Marks Register ({filteredMarks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-4 py-2 rounded-full text-xs font-bold flex items-center gap-1.5 ${
              tab === 'history' ? 'bg-brand text-white shadow-fab' : 'bg-white text-gray-500 shadow-card'
            }`}
          >
            <History className="w-3.5 h-3.5" /> Marks Correction History ({history.length})
          </button>
        </div>

        {tab === 'marks' && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab transition"
          >
            <Plus className="w-4 h-4" /> Add Mark
          </button>
        )}
      </div>

      {/* BOTTOM: Marks Register Listing with Add, Edit, Delete */}
      {tab === 'marks' ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-4 sm:p-5 shadow-card">
          {filteredMarks.length === 0 ? (
            <div className="py-10 text-center bg-appBg rounded-2xl text-xs text-gray-400 font-medium space-y-3">
              <p>No marks found matching the current Year / Semester / Batch / Search filters.</p>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand text-white text-xs font-bold shadow-fab"
              >
                <Plus className="w-3.5 h-3.5" /> Add Student Mark
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-appBg text-slateDark uppercase font-extrabold">
                  <tr>
                    <th className="px-4 py-3 text-left rounded-l-xl">Roll No</th>
                    <th className="px-4 py-3 text-left">Student Name</th>
                    <th className="px-4 py-3 text-left">Year / Sem / Batch</th>
                    <th className="px-4 py-3 text-left">Subject</th>
                    <th className="px-4 py-3 text-center">Exam 1</th>
                    <th className="px-4 py-3 text-center">Exam 2</th>
                    <th className="px-4 py-3 text-center">Total Internal</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right rounded-r-xl">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMarks.map((r) => (
                    <tr key={r.id} className="hover:bg-appBg/60 transition">
                      <td className="px-4 py-3.5 font-extrabold text-brand whitespace-nowrap">{r.roll_no}</td>
                      <td className="px-4 py-3.5 font-bold text-slateDark">{r.student_name}</td>
                      <td className="px-4 py-3.5 text-gray-500 font-semibold whitespace-nowrap">
                        Year {Math.ceil(Number(r.semester) / 2)} &bull; Sem {r.semester} &bull; Batch {r.section}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slateDark">
                        {r.subject_code} — {r.subject_name}
                      </td>
                      <td className="px-4 py-3.5 text-center font-bold">{r.exam1_marks}</td>
                      <td className="px-4 py-3.5 text-center font-bold">{r.exam2_marks}</td>
                      <td className="px-4 py-3.5 text-center font-extrabold text-brand">{r.total_internal_mark}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          r.is_published ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                        }`}>
                          {r.is_published ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(r)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-brandSoft text-brand hover:bg-brand hover:text-white font-bold transition"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === r.id}
                            onClick={() => handleDeleteMark(r)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white font-bold transition disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> {deletingId === r.id ? 'Deleting...' : 'Delete'}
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
      ) : (
        <DataTable
          searchPlaceholder="Search marks corrections..."
          data={history}
          columns={[
            { header: 'Student', accessor: 'roll_no', render: (r) => `${r.roll_no} — ${r.student_name}` },
            { header: 'Subject', accessor: 'subject_code' },
            { header: 'Total', accessor: 'total_internal_mark' },
            { header: 'Reason', accessor: 'correction_reason' },
            { header: 'Updated By', accessor: 'updated_by_name' },
          ]}
        />
      )}

      {/* ADD / EDIT MARK MODAL */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-slateDark/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveModal} className="w-full max-w-lg bg-white rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slateDark">
                {modalMode === 'edit' ? 'Edit Student Marks' : 'Add Student Marks'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="p-2 rounded-full bg-appBg text-gray-500 hover:text-slateDark"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-extrabold text-slateDark mb-1">Student *</label>
                <select
                  disabled={modalMode === 'edit'}
                  value={modalForm.studentId}
                  onChange={(e) => setModalForm({ ...modalForm, studentId: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold disabled:bg-appBg"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.roll_no} — {s.name} (Sem {s.semester} Batch {s.section})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-extrabold text-slateDark mb-1">Subject *</label>
                <select
                  disabled={modalMode === 'edit'}
                  value={modalForm.subjectId}
                  onChange={(e) => setModalForm({ ...modalForm, subjectId: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold disabled:bg-appBg"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-extrabold text-slateDark mb-1">Semester *</label>
                <select
                  disabled={modalMode === 'edit'}
                  value={modalForm.semester}
                  onChange={(e) => setModalForm({ ...modalForm, semester: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold disabled:bg-appBg"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>Semester {s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-extrabold text-slateDark mb-1">Midterm Exam 1 *</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={modalForm.exam1Marks}
                  onChange={(e) => setModalForm({ ...modalForm, exam1Marks: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold"
                />
              </div>

              <div>
                <label className="block font-extrabold text-slateDark mb-1">Midterm Exam 2 *</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  value={modalForm.exam2Marks}
                  onChange={(e) => setModalForm({ ...modalForm, exam2Marks: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 font-bold"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-extrabold text-slateDark mb-1">Correction / Note (Optional)</label>
                <input
                  placeholder="Optional reason or note..."
                  value={modalForm.correctionReason}
                  onChange={(e) => setModalForm({ ...modalForm, correctionReason: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs font-extrabold text-brand">
                Total Internal: {(Number(modalForm.exam1Marks) || 0) + (Number(modalForm.exam2Marks) || 0)}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold text-slateDark"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingModal}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" /> {savingModal ? 'Saving...' : 'Save Marks'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
