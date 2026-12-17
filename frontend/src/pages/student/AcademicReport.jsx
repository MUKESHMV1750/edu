import React, { useEffect, useState } from 'react';
import { fetchMyReportData } from '../../services/reportService';
import PDFReport from '../../components/PDFReport';
import { useAuth } from '../../context/AuthContext';

export default function StudentAcademicReport() {
  const { user } = useAuth();
  const [semester, setSemester] = useState(user?.profile?.semester || 3);
  const [reportData, setReportData] = useState(null);

  useEffect(() => {
    fetchMyReportData(semester).then(setReportData).catch(() => {});
  }, [semester]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-extrabold text-slateDark">Academic Report — PDF Download</h1>
          <p className="text-xs text-gray-400 mt-0.5">Official Annamalai University CSE Attendance & Internal Marks Report</p>
        </div>
        <select
          value={semester}
          onChange={(e) => setSemester(Number(e.target.value))}
          className="px-4 py-2 rounded-full border border-slate-200 bg-white text-xs font-bold text-slateDark shadow-card"
        >
          {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
            <option key={s} value={s}>Semester {s}</option>
          ))}
        </select>
      </div>

      <PDFReport reportData={reportData} />
    </div>
  );
}
