import React, { useEffect, useState } from 'react';
import { Download, Upload, CheckCircle2, Clock } from 'lucide-react';
import api, { getFileUrl } from '../../services/api';

export default function StudentAssignments() {
  const [assignments, setAssignments] = useState([]);
  const [filter, setFilter] = useState('All');
  const [selectedFiles, setSelectedFiles] = useState({});
  const [remarks, setRemarks] = useState({});
  const [msg, setMsg] = useState('');

  const loadAssignments = async () => {
    const { data } = await api.get('/assignments');
    setAssignments(data.assignments || []);
  };

  useEffect(() => {
    loadAssignments();
  }, []);

  const handleSubmit = async (assignmentId) => {
    const file = selectedFiles[assignmentId];
    if (!file) return setMsg('Please choose a file before submitting.');
    const fd = new FormData();
    fd.append('file', file);
    fd.append('remarks', remarks[assignmentId] || '');
    try {
      const { data } = await api.post(`/assignments/${assignmentId}/submit`, fd);
      setMsg(data.message);
      loadAssignments();
    } catch (err) {
      setMsg(err.response?.data?.error || 'Submission failed');
    }
  };

  const filtered = assignments.filter((a) => {
    if (filter === 'Pending') return a.submissionStatus === 'Pending';
    if (filter === 'Submitted') return a.submissionStatus !== 'Pending';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slateDark">My Assignments</h1>
          <p className="text-xs text-gray-400 mt-0.5">View active assignments, download materials, and submit your work</p>
        </div>

        {/* Pill Filter Bar matching Screen 4 */}
        <div className="flex items-center gap-1.5">
          {['All', 'Pending', 'Submitted'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold transition ${
                filter === f ? 'bg-brand text-white shadow-fab' : 'bg-white text-gray-500 shadow-card hover:text-slateDark'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="p-3.5 rounded-2xl bg-brandSoft border border-indigo-200 text-brand text-xs font-bold">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4">
        {filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-100 p-8 text-center text-xs text-gray-400 shadow-card">
            No assignments matching this filter.
          </div>
        ) : (
          filtered.map((a) => (
            <div key={a.id} className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-brandSoft text-brand">
                      {a.subject_code}
                    </span>
                    <span className="text-xs text-gray-400 font-medium">{a.subject_name} • By {a.staff_name}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-slateDark mt-1.5">{a.title}</h3>
                  <p className="text-xs text-gray-500 mt-1">{a.description}</p>
                </div>

                <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                  <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold ${
                    a.submissionStatus === 'Pending' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
                  }`}>
                    {a.submissionStatus === 'Pending' ? <Clock className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    {a.submissionStatus}
                  </span>
                  <span className="text-[11px] text-gray-400 font-semibold">
                    Deadline: {new Date(a.deadline).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <div>
                  {a.file_path ? (
                    <a
                      href={getFileUrl(a.file_path)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-appBg text-xs font-bold text-slateDark hover:bg-brandSoft hover:text-brand"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download ({a.file_name})
                    </a>
                  ) : (
                    <span className="text-xs text-gray-400">No attachment</span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
                  <input
                    type="text"
                    placeholder="Optional remarks..."
                    value={remarks[a.id] || ''}
                    onChange={(e) => setRemarks({ ...remarks, [a.id]: e.target.value })}
                    className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-appBg border border-slate-200 text-xs"
                  />
                  <input
                    type="file"
                    onChange={(e) => setSelectedFiles({ ...selectedFiles, [a.id]: e.target.files?.[0] })}
                    className="w-full sm:w-auto max-w-full text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-brandSoft file:text-brand"
                  />
                  <button
                    onClick={() => handleSubmit(a.id)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {a.mySubmission ? 'Resubmit' : 'Submit'}
                  </button>
                </div>
              </div>
              {a.mySubmission && (
                <p className="text-xs text-emerald-600 font-semibold">
                  Submitted file: <strong>{a.mySubmission.file_name}</strong>
                  {a.mySubmission.grade ? ` • Grade: ${a.mySubmission.grade}` : ''}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
