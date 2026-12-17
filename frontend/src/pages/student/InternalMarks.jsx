import React, { useEffect, useState } from 'react';
import api from '../../services/api';

export default function StudentInternalMarks() {
  const [marks, setMarks] = useState([]);

  useEffect(() => {
    api.get('/academics/marks').then((r) => setMarks(r.data.marks || [])).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slateDark">Midterm Examination Marks</h1>
        <p className="text-xs text-gray-400 mt-0.5">Published internal marks (read-only student record)</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full text-sm min-w-[480px]">
          <thead className="hero-gradient text-white text-[11px] uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3 text-left">Subject</th>
              <th className="px-4 py-3 text-center">Semester</th>
              <th className="px-4 py-3 text-center">Midterm Exam 1</th>
              <th className="px-4 py-3 text-center">Midterm Exam 2</th>
              <th className="px-4 py-3 text-center">Total Internal Mark</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {marks.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  No published examination marks available yet.
                </td>
              </tr>
            ) : (
              marks.map((m) => (
                <tr key={m.id} className="hover:bg-brandSoft/30">
                  <td className="px-4 py-3 font-bold text-slateDark">
                    <span className="text-brand font-extrabold">{m.subject_code}</span> — {m.subject_name}
                  </td>
                  <td className="px-4 py-3 text-center">Sem {m.semester}</td>
                  <td className="px-4 py-3 text-center font-semibold">{m.exam1_marks}</td>
                  <td className="px-4 py-3 text-center font-semibold">{m.exam2_marks}</td>
                  <td className="px-4 py-3 text-center font-extrabold text-brand">{m.total_internal_mark}</td>
                </tr>
              ))
            )}
          </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
