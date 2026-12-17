import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from './api';

export async function fetchMyReportData(semester) {
  const { data } = await api.get('/academics/reports/my', { params: { semester } });
  return data;
}

export async function fetchStudentReportData(studentId, semester) {
  const { data } = await api.get(`/academics/reports/student/${studentId}`, { params: { semester } });
  return data;
}

export async function downloadServerReportPDF(studentId = null, semester = '') {
  const url = studentId
    ? `/academics/reports/student/${studentId}/pdf`
    : `/academics/reports/my/pdf`;
  const response = await api.get(url, { params: { semester }, responseType: 'blob' });
  const blobUrl = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = `Academic_Report${studentId ? '' : '_Personal'}.pdf`;
  a.click();
  URL.revokeObjectURL(blobUrl);
}

export function generateClientAcademicReportPDF(reportData) {
  const doc = new jsPDF();

  doc.setFillColor(15, 23, 42);
  doc.rect(14, 12, 182, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('ANNAMALAI UNIVERSITY', 105, 21, { align: 'center' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Department of Computer Science Engineering', 105, 28, { align: 'center' });
  doc.setTextColor(147, 197, 253);
  doc.text('Student Academic Report', 105, 34, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  const s = reportData.student;
  doc.text(`Student Name: ${s.name}`, 16, 48);
  doc.text(`Register Number: ${s.register_no}`, 115, 48);
  doc.text(`Roll Number: ${s.roll_no}`, 16, 55);
  doc.text(`Department: ${s.department_code || 'CSE'}`, 115, 55);
  doc.text(`Semester: ${reportData.semester} (Sec ${s.section})`, 16, 62);
  doc.text(`Academic Year: ${reportData.academicYear}`, 115, 62);
  doc.text(`Overall Attendance: ${reportData.overallAttendance.percentage}%`, 16, 69);
  doc.text(`Generated Date: ${reportData.generatedAt}`, 115, 69);

  autoTable(doc, {
    startY: 77,
    head: [['Subject', 'Present', 'Absent', 'Attendance %', 'Exam 1', 'Exam 2', 'Total']],
    body: reportData.subjectRows.map((r) => [
      `${r.subjectCode} - ${r.subjectName}`,
      r.present,
      r.absent,
      `${r.attendancePct}%`,
      r.exam1 !== null ? r.exam1 : 'N/P',
      r.exam2 !== null ? r.exam2 : 'N/P',
      r.total !== null ? r.total : 'N/P',
    ]),
    headStyles: { fillColor: [30, 41, 59] },
    styles: { fontSize: 9 },
  });

  doc.save(`Academic_Report_${s.register_no}_Sem${reportData.semester}.pdf`);
}
