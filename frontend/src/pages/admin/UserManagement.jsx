import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Power } from 'lucide-react';
import api from '../../services/api';
import DataTable from '../../components/DataTable';

export default function UserManagement() {
  const [staffList, setStaffList] = useState([]);
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({
    staffId: '', name: '', departmentCode: 'CSE', designation: 'Assistant Professor',
    email: '', phone: '', subjectAllocations: '', semesterSections: '', password: 'Staff@2026',
  });

  const loadAll = async () => {
    const [sRes, uRes] = await Promise.all([api.get('/people/staff'), api.get('/department/users')]);
    setStaffList(sRes.data.staff || []);
    setUsers(uRes.data.users || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    try {
      await api.post('/people/staff', form);
      setForm({
        staffId: '', name: '', departmentCode: 'CSE', designation: 'Assistant Professor',
        email: '', phone: '', subjectAllocations: '', semesterSections: '', password: 'Staff@2026',
      });
      loadAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to add staff');
    }
  };

  const toggleUser = async (id) => {
    try {
      await api.patch(`/department/users/${id}/toggle`);
      loadAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Action failed');
    }
  };

  const deleteStaff = async (id) => {
    if (!window.confirm('Delete this staff member and login account?')) return;
    await api.delete(`/people/staff/${id}`);
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Staff & User Account Management</h1>
        <p className="text-xs text-gray-400 mt-0.5">Manage faculty profiles, subject allocations, and system login permissions</p>
      </div>

      <form onSubmit={handleCreateStaff} className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-3">
        <h3 className="font-extrabold text-sm text-slateDark flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-brandSoft text-brand flex items-center justify-center"><Plus className="w-4 h-4" /></span>
          Add Faculty / Staff Account
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input required placeholder="Staff ID (e.g. STF003)" value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input required placeholder="Staff Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input required type="email" placeholder="Official Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input placeholder="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input placeholder="Subject Allocations (e.g. CS301)" value={form.subjectAllocations} onChange={(e) => setForm({ ...form, subjectAllocations: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input placeholder="Semester / Section (e.g. Sem 3-A)" value={form.semesterSections} onChange={(e) => setForm({ ...form, semesterSections: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <input placeholder="Initial Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="h-10 px-3.5 rounded-xl bg-appBg border border-slate-200" />
          <button type="submit" className="px-5 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white font-bold shadow-fab">Create Staff Account</button>
        </div>
      </form>

      <DataTable
        searchPlaceholder="Search staff..."
        data={staffList}
        columns={[
          { header: 'Staff ID', accessor: 'staff_id', render: (r) => <span className="font-extrabold text-brand">{r.staff_id}</span> },
          { header: 'Name', accessor: 'name', render: (r) => <span className="font-bold text-slateDark">{r.name}</span> },
          { header: 'Designation', accessor: 'designation' },
          { header: 'Email', accessor: 'email' },
          { header: 'Subjects', accessor: 'subject_allocations' },
          { header: 'Sem/Sec', accessor: 'semester_sections' },
          {
            header: 'Action',
            accessor: 'id',
            render: (r) => (
              <button onClick={() => deleteStaff(r.id)} className="p-2 rounded-xl bg-rose-50 text-rose-500 hover:bg-rose-100">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            ),
          },
        ]}
      />

      <div className="space-y-3">
        <h3 className="font-extrabold text-sm text-slateDark">All Login Accounts & Active Status</h3>
        <DataTable
          searchPlaceholder="Search all users..."
          data={users}
          columns={[
            { header: 'Username', accessor: 'username', render: (r) => <span className="font-extrabold text-slateDark">{r.username}</span> },
            { header: 'Full Name', accessor: 'full_name' },
            { header: 'Role', accessor: 'role', render: (r) => <span className="uppercase text-[11px] font-extrabold text-brand">{r.role}</span> },
            { header: 'Email', accessor: 'email' },
            {
              header: 'Status',
              accessor: 'is_active',
              render: (r) => (
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${r.is_active ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'}`}>
                  {r.is_active ? 'Active' : 'Disabled'}
                </span>
              ),
            },
            {
              header: 'Permission',
              accessor: 'id',
              render: (r) => (
                <button
                  onClick={() => toggleUser(r.id)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-appBg hover:bg-brandSoft hover:text-brand text-xs font-bold"
                >
                  <Power className="w-3 h-3" /> {r.is_active ? 'Disable' : 'Enable'}
                </button>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
