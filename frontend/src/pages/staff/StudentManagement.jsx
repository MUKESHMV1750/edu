import React, { useEffect, useState } from 'react';
import { Plus, Download, Trash2, Eye, KeyRound, Edit3, X } from 'lucide-react';
import api from '../../services/api';
import ExcelImport from '../../components/ExcelImport';
import DataTable from '../../components/DataTable';
import { downloadBackendExcel, uploadStudentsExcel } from '../../services/excelService';

export default function StudentManagement() {
  const [students, setStudents] = useState([]);
  const [semesterFilter, setSemesterFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [form, setForm] = useState({
    registerNo: '', rollNo: '', name: '', departmentCode: 'CSE',
    semester: 3, section: 'A', dob: '2006-05-14', email: '',
  });

  const loadStudents = async () => {
    const { data } = await api.get('/people/students', {
      params: { semester: semesterFilter, section: sectionFilter },
    });
    setStudents(data.students || []);
  };

  useEffect(() => {
    loadStudents();
  }, [semesterFilter, sectionFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({ registerNo: '', rollNo: '', name: '', departmentCode: 'CSE', semester: 3, section: 'A', dob: '2006-05-14', email: '' });
    setModalOpen(true);
  };

  const openEdit = (stu) => {
    setEditing(stu);
    setForm({
      registerNo: stu.register_no, rollNo: stu.roll_no, name: stu.name,
      departmentCode: stu.department_code, semester: stu.semester,
      section: stu.section, dob: stu.dob, email: stu.email || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (editing) {
      await api.put(`/people/students/${editing.id}`, form);
    } else {
      await api.post('/people/students', form);
    }
    setModalOpen(false);
    loadStudents();
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this student and their login account?')) return;
    await api.delete(`/people/students/${id}`);
    loadStudents();
  };

  const handleResetPassword = async (id) => {
    const { data } = await api.post(`/people/students/${id}/reset-password`);
    alert(data.message);
  };

  const viewDetail = async (id) => {
    const { data } = await api.get(`/people/students/${id}`);
    setDetailData(data);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slateDark">Student Management</h1>
          <p className="text-xs text-gray-400 mt-0.5">Excel import/export, credentials assignment, and academic profile tracking</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => downloadBackendExcel(`/people/students/export?semester=${semesterFilter}&section=${sectionFilter}`, 'AU_CSE_Students.xlsx')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold text-slateDark shadow-card hover:bg-brandSoft hover:text-brand"
          >
            <Download className="w-4 h-4" /> Export Excel
          </button>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab"
          >
            <Plus className="w-4 h-4" /> Add Student
          </button>
        </div>
      </div>

      <ExcelImport
        title="Student Excel Import"
        subtitle="Columns: S.No, Register No, Roll No, Name, Dept, Semester, Section (Optional: DOB, Email)"
        templateFilename="AU_CSE_Students_Template.xlsx"
        templateRows={[
          { 'S.No': 1, 'Register No': 'AU2026010', 'Roll No': 'CSE010', Name: 'Student Name 1', Dept: 'CSE', Semester: 3, Section: 'A', DOB: '2006-05-14' },
          { 'S.No': 2, 'Register No': 'AU2026011', 'Roll No': 'CSE011', Name: 'Student Name 2', Dept: 'CSE', Semester: 3, Section: 'A', DOB: '2006-07-20' },
        ]}
        onUpload={async (file) => {
          const res = await uploadStudentsExcel(file);
          loadStudents();
          return res;
        }}
      />

      <div className="flex flex-wrap gap-3 items-center">
        <select
          value={semesterFilter}
          onChange={(e) => setSemesterFilter(e.target.value)}
          className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold text-slateDark shadow-card"
        >
          <option value="">All Semesters</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={s}>Semester {s}</option>)}
        </select>
        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold text-slateDark shadow-card"
        >
          <option value="">All Sections</option>
          {['A', 'B', 'C'].map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
        </select>
      </div>

      <DataTable
        searchPlaceholder="Search by Register No, Roll No, or Name..."
        data={students}
        columns={[
          { header: 'Register No', accessor: 'register_no', render: (r) => <span className="font-extrabold text-brand">{r.register_no}</span> },
          { header: 'Roll No', accessor: 'roll_no' },
          { header: 'Name', accessor: 'name', render: (r) => <span className="font-bold text-slateDark">{r.name}</span> },
          { header: 'Sem / Sec', accessor: 'semester', render: (r) => `Sem ${r.semester} - ${r.section}` },
          { header: 'DOB (Default Pwd)', accessor: 'dob' },
          {
            header: 'Actions',
            accessor: 'id',
            render: (r) => (
              <div className="flex items-center gap-1.5">
                <button onClick={() => viewDetail(r.id)} className="p-2 rounded-xl bg-appBg hover:bg-brandSoft text-slateDark hover:text-brand" title="View Academic History">
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => openEdit(r)} className="p-2 rounded-xl bg-appBg hover:bg-brandSoft text-slateDark hover:text-brand" title="Edit">
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => handleResetPassword(r.id)} className="p-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-600" title="Reset Password to DOB">
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => handleDelete(r.id)} className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-500" title="Delete">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ),
          },
        ]}
      />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slateDark/45 backdrop-blur-[2px] p-4">
          <form onSubmit={handleSave} className="bg-white rounded-[28px] max-w-lg w-full p-6 shadow-2xl space-y-4 screen-fade">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slateDark">{editing ? 'Edit Student' : 'Add Student'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="w-8 h-8 rounded-full bg-appBg flex items-center justify-center"><X className="w-4 h-4 text-gray-500" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <input required disabled={Boolean(editing)} placeholder="Register No" value={form.registerNo} onChange={(e) => setForm({ ...form, registerNo: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200 disabled:opacity-60" />
              <input required placeholder="Roll No" value={form.rollNo} onChange={(e) => setForm({ ...form, rollNo: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
              <input required placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="col-span-2 h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
              <input required type="number" min="1" max="8" placeholder="Semester" value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
              <input required placeholder="Section" value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
              <input required type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
              <input placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-full text-xs font-bold text-gray-500">Cancel</button>
              <button type="submit" className="px-5 py-2.5 rounded-full bg-brand text-white text-xs font-bold shadow-fab">Save Student</button>
            </div>
          </form>
        </div>
      )}

      {detailData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slateDark/45 backdrop-blur-[2px] p-4">
          <div className="bg-white rounded-[28px] max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-2xl space-y-4 screen-fade">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-lg text-slateDark">{detailData.student.name}</h3>
                <p className="text-xs text-gray-400">
                  {detailData.student.register_no} • {detailData.student.roll_no} • Sem {detailData.student.semester}-{detailData.student.section}
                </p>
              </div>
              <button onClick={() => setDetailData(null)} className="w-8 h-8 rounded-full bg-appBg flex items-center justify-center"><X className="w-4 h-4 text-gray-500" /></button>
            </div>

            <div>
              <h4 className="font-bold text-xs text-slateDark mb-2">Internal Marks</h4>
              <div className="space-y-1.5 text-xs">
                {detailData.marks.map((m) => (
                  <div key={m.id} className="flex justify-between p-2.5 rounded-xl bg-appBg">
                    <span>{m.subject_code} — {m.subject_name}</span>
                    <span className="font-extrabold text-brand">Exam1: {m.exam1_marks} | Exam2: {m.exam2_marks} | Total: {m.total_internal_mark}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-bold text-xs text-slateDark mb-2">Assignment Submissions</h4>
              <div className="space-y-1.5 text-xs">
                {detailData.assignments.map((a) => (
                  <div key={a.id} className="flex justify-between p-2.5 rounded-xl bg-appBg">
                    <span>{a.subject_code}: {a.title}</span>
                    <span className="font-bold text-slateDark">{a.submission_status || 'Pending'}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-bold text-xs text-slateDark mb-2">Recent Date-wise Attendance</h4>
              <div className="space-y-1.5 text-xs max-h-40 overflow-y-auto">
                {detailData.attendanceHistory.map((h) => (
                  <div key={h.id} className="flex justify-between p-2.5 rounded-xl bg-appBg">
                    <span>{h.session_date} (P{h.period_number}) • {h.subject_code}</span>
                    <span className={h.status === 'Present' ? 'text-emerald-600 font-bold' : 'text-rose-500 font-bold'}>{h.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
