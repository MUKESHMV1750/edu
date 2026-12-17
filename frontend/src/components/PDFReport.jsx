import React from 'react';
import { Download, Printer, AlertTriangle } from 'lucide-react';
import { downloadServerReportPDF, generateClientAcademicReportPDF } from '../services/reportService';

export default function PDFReport({ reportData, studentId = null }) {
  if (!reportData) return null;
  const { student, semester, academicYear, subjectRows, overallAttendance, generatedAt } = reportData;

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
      <div className="p-4 bg-appBg border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h3 className="font-extrabold text-sm text-slateDark">Academic Report Preview</h3>
          <p className="text-xs text-gray-400">Only published examination marks & verified attendance are included.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 bg-white text-slateDark text-xs font-bold hover:bg-brandSoft hover:text-brand transition"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
          <button
            onClick={() => generateClientAcademicReportPDF(reportData)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slateDark text-white text-xs font-bold hover:bg-slateCard transition"
          >
            <Download className="w-3.5 h-3.5" />
            Quick PDF
          </button>
          <button
            onClick={() => downloadServerReportPDF(studentId, semester)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab transition"
          >
            <Download className="w-3.5 h-3.5" />
            Download Official PDF
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-8 space-y-6">
        <div className="hero-gradient text-white rounded-2xl p-5 sm:p-6 text-center shadow-md">
          <h2 className="text-lg sm:text-xl font-extrabold tracking-wide">ANNAMALAI UNIVERSITY</h2>
          <p className="text-sm text-indigo-100 mt-0.5">Department of Computer Science Engineering</p>
          <p className="text-xs font-bold uppercase tracking-widest text-sky-300 mt-2">
            Student Academic Report
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-appBg p-4 rounded-2xl border border-slate-100 text-sm">
          <div>
            <p className="text-[11px] font-semibold text-gray-400">Student Name</p>
            <p className="font-bold text-slateDark">{student.name}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-400">Register Number</p>
            <p className="font-bold text-slateDark">{student.register_no}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-400">Roll Number</p>
            <p className="font-bold text-slateDark">{student.roll_no}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-400">Department</p>
            <p className="font-bold text-slateDark">{student.department_code || 'CSE'}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-400">Semester & Section</p>
            <p className="font-bold text-slateDark">Semester {semester} — Section {student.section}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-400">Academic Year</p>
            <p className="font-bold text-slateDark">{academicYear}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-400">Overall Attendance</p>
            <p className={`font-extrabold ${overallAttendance.percentage < 75 ? 'text-rose-500' : 'text-emerald-500'}`}>
              {overallAttendance.percentage}% ({overallAttendance.present}/{overallAttendance.total})
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-400">Generated Date</p>
            <p className="font-bold text-slateDark">{generatedAt}</p>
          </div>
        </div>

        {overallAttendance.percentage < 75 && overallAttendance.total > 0 && (
          <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Low Attendance Alert: Overall attendance is below the 75% university requirement.</span>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-100 rounded-2xl">
          <table className="w-full text-sm">
            <thead className="hero-gradient text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 text-left">Subject</th>
                <th className="px-4 py-3 text-center">Present</th>
                <th className="px-4 py-3 text-center">Absent</th>
                <th className="px-4 py-3 text-center">Attendance %</th>
                <th className="px-4 py-3 text-center">Exam 1</th>
                <th className="px-4 py-3 text-center">Exam 2</th>
                <th className="px-4 py-3 text-center">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {subjectRows.map((row) => (
                <tr key={row.subjectId} className="hover:bg-brandSoft/30">
                  <td className="px-4 py-3 font-bold text-slateDark">
                    {row.subjectCode} — {row.subjectName}
                  </td>
                  <td className="px-4 py-3 text-center">{row.present}</td>
                  <td className="px-4 py-3 text-center">{row.absent}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      row.attendancePct >= 75 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-500'
                    }`}>
                      {row.attendancePct}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">{row.exam1 !== null ? row.exam1 : <span className="text-gray-400">N/P</span>}</td>
                  <td className="px-4 py-3 text-center">{row.exam2 !== null ? row.exam2 : <span className="text-gray-400">N/P</span>}</td>
                  <td className="px-4 py-3 text-center font-extrabold text-brand">
                    {row.total !== null ? row.total : <span className="text-gray-400 font-normal">N/P</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
