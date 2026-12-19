import React, { useEffect, useState } from 'react';
import { Building, CalendarRange, BookOpen, Plus, Edit3, Trash2, Save, X, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../../services/api';

const EMPTY_DEPT = { id: null, code: '', name: '', hodName: '', campusLat: 11.3917, campusLng: 79.7136, defaultGeofenceRadius: 100 };
const EMPTY_SEM = { id: null, semesterNumber: 4, name: 'Semester 4', academicYear: '2026-2027', sections: 'A,B' };
const EMPTY_SUB = { id: null, code: '', name: '', semester: 3, credits: 4, staffId: '' };

export default function DepartmentManagement() {
  const [departments, setDepartments] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [staffList, setStaffList] = useState([]);

  const [deptForm, setDeptForm] = useState(EMPTY_DEPT);
  const [semForm, setSemForm] = useState(EMPTY_SEM);
  const [subForm, setSubForm] = useState(EMPTY_SUB);
  const [notice, setNotice] = useState(null);

  const loadAll = async () => {
    try {
      const [dRes, semRes, subRes, stRes] = await Promise.all([
        api.get('/department/departments'),
        api.get('/department/semesters'),
        api.get('/department/subjects'),
        api.get('/people/staff'),
      ]);
      setDepartments(dRes.data.departments || []);
      setSemesters(semRes.data.semesters || []);
      setSubjects(subRes.data.subjects || []);
      setStaffList(stRes.data.staff || []);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err.response?.data?.error || 'Failed to load department, semester, and subject data.',
      });
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveDept = async (e) => {
    e.preventDefault();
    setNotice(null);
    try {
      const { data } = await api.post('/department/departments', deptForm);
      setDeptForm(EMPTY_DEPT);
      setNotice({ type: 'success', text: data.message || 'Department saved.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Could not save department.' });
    }
  };

  const editDept = (d) => {
    setNotice(null);
    setDeptForm({
      id: d.id,
      code: d.code || '',
      name: d.name || '',
      hodName: d.hod_name || '',
      campusLat: d.campus_lat ?? 11.3917,
      campusLng: d.campus_lng ?? 79.7136,
      defaultGeofenceRadius: d.default_geofence_radius ?? 100,
    });
  };

  const deleteDept = async (d) => {
    if (!window.confirm(`Delete department "${d.code} — ${d.name}"?`)) return;
    setNotice(null);
    try {
      await api.delete(`/department/departments/${d.id}`);
      if (deptForm.id === d.id) setDeptForm(EMPTY_DEPT);
      setNotice({ type: 'success', text: `Deleted department ${d.code}.` });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete department.' });
    }
  };

  const saveSem = async (e) => {
    e.preventDefault();
    setNotice(null);
    try {
      const { data } = await api.post('/department/semesters', semForm);
      setSemForm(EMPTY_SEM);
      setNotice({ type: 'success', text: data.message || 'Semester saved.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Could not save semester.' });
    }
  };

  const editSem = (s) => {
    setNotice(null);
    setSemForm({
      id: s.id,
      semesterNumber: s.semester_number ?? 1,
      name: s.name || `Semester ${s.semester_number}`,
      academicYear: s.academic_year || '2026-2027',
      sections: s.sections || 'A,B',
    });
  };

  const deleteSem = async (s) => {
    if (!window.confirm(`Delete "${s.name} (${s.academic_year})"?`)) return;
    setNotice(null);
    try {
      await api.delete(`/department/semesters/${s.id}`);
      if (semForm.id === s.id) setSemForm(EMPTY_SEM);
      setNotice({ type: 'success', text: `Deleted ${s.name}.` });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete semester.' });
    }
  };

  const saveSub = async (e) => {
    e.preventDefault();
    setNotice(null);
    try {
      const { data } = await api.post('/department/subjects', subForm);
      setSubForm(EMPTY_SUB);
      setNotice({ type: 'success', text: data.message || 'Subject saved.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Could not save subject.' });
    }
  };

  const editSub = (sub) => {
    setNotice(null);
    setSubForm({
      id: sub.id,
      code: sub.code || '',
      name: sub.name || '',
      semester: sub.semester ?? 3,
      credits: sub.credits ?? 4,
      staffId: sub.staff_id || '',
    });
  };

  const deleteSub = async (sub) => {
    if (!window.confirm(`Delete subject "${sub.code} — ${sub.name}"?`)) return;
    setNotice(null);
    try {
      await api.delete(`/department/subjects/${sub.id}`);
      if (subForm.id === sub.id) setSubForm(EMPTY_SUB);
      setNotice({ type: 'success', text: `Deleted subject ${sub.code}.` });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'Failed to delete subject.' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Department, Semester &amp; Subject Management</h1>
        <p className="text-xs text-gray-400 mt-0.5">Configure Annamalai University departments, semesters, sections, and subjects</p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold border flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-rose-50 text-rose-600 border-rose-200'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Departments Card: Add, Edit, Delete */}
        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><Building className="w-4 h-4" /></span>
              Departments
            </h3>
            {deptForm.id && (
              <button
                type="button"
                onClick={() => setDeptForm(EMPTY_DEPT)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-appBg text-gray-500 hover:text-slateDark text-[11px] font-bold"
              >
                <X className="w-3 h-3" /> Cancel
              </button>
            )}
          </div>

          <form onSubmit={saveDept} className="grid grid-cols-2 gap-2.5 text-xs">
            <input
              required
              placeholder="Code (e.g. CSE)"
              value={deptForm.code}
              onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
              className="h-10 px-3 rounded-xl bg-appBg border border-slate-200"
            />
            <input
              required
              placeholder="Department Name"
              value={deptForm.name}
              onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
              className="h-10 px-3 rounded-xl bg-appBg border border-slate-200"
            />
            <input
              placeholder="HOD Name"
              value={deptForm.hodName}
              onChange={(e) => setDeptForm({ ...deptForm, hodName: e.target.value })}
              className="h-10 px-3 rounded-xl bg-appBg border border-slate-200"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white font-bold shadow-fab inline-flex items-center justify-center gap-1.5"
            >
              {deptForm.id ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-4 h-4" />}
              {deptForm.id ? 'Update Department' : 'Add Department'}
            </button>
          </form>

          <div className="space-y-2 text-xs">
            {departments.length === 0 ? (
              <p className="text-center text-gray-400 py-4">No departments added yet.</p>
            ) : (
              departments.map((d) => (
                <div
                  key={d.id}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                    deptForm.id === d.id ? 'bg-brandSoft/40 border-brand/30' : 'bg-appBg border-slate-100'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate">
                      <strong className="text-brand">{d.code}</strong> — {d.name} {d.hod_name ? `(HOD: ${d.hod_name})` : ''}
                    </p>
                    <p className="text-[11px] text-gray-400 font-semibold">Radius: {d.default_geofence_radius}m</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => editDept(d)}
                      title="Edit Department"
                      aria-label={`Edit ${d.code}`}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 text-sky-600 hover:bg-sky-50 hover:border-sky-200 transition"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDept(d)}
                      title="Delete Department"
                      aria-label={`Delete ${d.code}`}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 text-rose-500 hover:bg-rose-50 hover:border-rose-200 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Semesters & Sections Card: Add, Edit, Delete */}
        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><CalendarRange className="w-4 h-4" /></span>
              Semesters &amp; Sections
            </h3>
            {semForm.id && (
              <button
                type="button"
                onClick={() => setSemForm(EMPTY_SEM)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-appBg text-gray-500 hover:text-slateDark text-[11px] font-bold"
              >
                <X className="w-3 h-3" /> Cancel
              </button>
            )}
          </div>

          <form onSubmit={saveSem} className="grid grid-cols-2 gap-2.5 text-xs">
            <input
              type="number"
              min="1"
              max="8"
              required
              placeholder="Semester (1-8)"
              value={semForm.semesterNumber}
              onChange={(e) => setSemForm({ ...semForm, semesterNumber: e.target.value, name: `Semester ${e.target.value}` })}
              className="h-10 px-3 rounded-xl bg-appBg border border-slate-200"
            />
            <input
              required
              placeholder="Academic Year"
              value={semForm.academicYear}
              onChange={(e) => setSemForm({ ...semForm, academicYear: e.target.value })}
              className="h-10 px-3 rounded-xl bg-appBg border border-slate-200"
            />
            <input
              required
              placeholder="Sections (A,B)"
              value={semForm.sections}
              onChange={(e) => setSemForm({ ...semForm, sections: e.target.value })}
              className="h-10 px-3 rounded-xl bg-appBg border border-slate-200"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white font-bold shadow-fab inline-flex items-center justify-center gap-1.5"
            >
              {semForm.id ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-4 h-4" />}
              {semForm.id ? 'Update Semester' : 'Add Semester'}
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {semesters.length === 0 ? (
              <p className="col-span-2 text-center text-gray-400 py-4">No semesters added yet.</p>
            ) : (
              semesters.map((s) => (
                <div
                  key={s.id}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                    semForm.id === s.id ? 'bg-brandSoft/40 border-brand/30' : 'bg-appBg border-slate-100'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slateDark truncate">{s.name}</p>
                    <p className="text-[11px] text-gray-400 truncate">
                      {s.academic_year} &bull; Sec: {s.sections}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => editSem(s)}
                      title="Edit Semester"
                      aria-label={`Edit ${s.name}`}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 text-sky-600 hover:bg-sky-50 hover:border-sky-200 transition"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSem(s)}
                      title="Delete Semester"
                      aria-label={`Delete ${s.name}`}
                      className="p-1.5 rounded-lg bg-white border border-slate-200 text-rose-500 hover:bg-rose-50 hover:border-rose-200 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Subjects Management Card: Add, Edit, Delete */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><BookOpen className="w-4 h-4" /></span>
            Subjects Management
          </h3>
          {subForm.id && (
            <button
              type="button"
              onClick={() => setSubForm(EMPTY_SUB)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-appBg text-gray-500 hover:text-slateDark text-[11px] font-bold"
            >
              <X className="w-3 h-3" /> Cancel
            </button>
          )}
        </div>

        <form onSubmit={saveSub} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
          <input required placeholder="Code (e.g. CS401)" value={subForm.code} onChange={(e) => setSubForm({ ...subForm, code: e.target.value })} className="h-10 px-3 rounded-xl bg-appBg border border-slate-200" />
          <input required placeholder="Subject Name" value={subForm.name} onChange={(e) => setSubForm({ ...subForm, name: e.target.value })} className="h-10 px-3 rounded-xl bg-appBg border border-slate-200" />
          <input type="number" min="1" max="8" placeholder="Semester" value={subForm.semester} onChange={(e) => setSubForm({ ...subForm, semester: e.target.value })} className="h-10 px-3 rounded-xl bg-appBg border border-slate-200" />
          <select value={subForm.staffId} onChange={(e) => setSubForm({ ...subForm, staffId: e.target.value })} className="h-10 px-3 rounded-xl bg-appBg border border-slate-200 font-semibold">
            <option value="">Assign Staff (Optional)</option>
            {staffList.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
          </select>
          <button type="submit" className="px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white font-bold shadow-fab flex items-center justify-center gap-1">
            {subForm.id ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-4 h-4" />}
            {subForm.id ? 'Update Subject' : 'Add Subject'}
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {subjects.map((sub) => (
            <div
              key={sub.id}
              className={`p-3.5 rounded-2xl border flex justify-between items-center gap-2 ${
                subForm.id === sub.id ? 'bg-brandSoft/40 border-brand/30' : 'bg-appBg border-slate-100'
              }`}
            >
              <div className="min-w-0">
                <p className="font-extrabold text-brand">{sub.code} (Sem {sub.semester})</p>
                <p className="font-bold text-slateDark truncate">{sub.name}</p>
                <p className="text-gray-400 truncate">Faculty: {sub.staff_name || 'Unassigned'}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => editSub(sub)}
                  title="Edit Subject"
                  aria-label={`Edit ${sub.code}`}
                  className="p-1.5 rounded-lg bg-white border border-slate-200 text-sky-600 hover:bg-sky-50 hover:border-sky-200 transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteSub(sub)}
                  title="Delete Subject"
                  aria-label={`Delete ${sub.code}`}
                  className="p-1.5 rounded-lg bg-white border border-slate-200 text-rose-500 hover:bg-rose-50 hover:border-rose-200 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
