const PDFDocument = require('pdfkit');

/**
 * Generates an official Annamalai University CSE Student Academic Report PDF buffer.
 */
function generateAcademicReportPDF({ student, semester, academicYear, subjectRows, overallAttendance, generatedAt }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 45, size: 'A4' });
      const chunks = [];

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header Banner
      doc.rect(45, 40, 505, 68).fill('#0f172a');
      doc.fillColor('#ffffff').fontSize(16).font('Helvetica-Bold')
        .text('ANNAMALAI UNIVERSITY', 45, 52, { width: 505, align: 'center' });
      doc.fontSize(11).font('Helvetica')
        .text('Department of Computer Science Engineering (CSE)', 45, 72, { width: 505, align: 'center' });
      doc.fontSize(10).fillColor('#93c5fd')
        .text('STUDENT ACADEMIC REPORT', 45, 88, { width: 505, align: 'center' });

      // Student Metadata Box
      doc.rect(45, 122, 505, 92).strokeColor('#cbd5e1').lineWidth(1).stroke();
      doc.fillColor('#0f172a').fontSize(10).font('Helvetica-Bold');

      const leftX = 58;
      const rightX = 310;
      let y = 134;

      doc.text(`Student Name: `, leftX, y, { continued: true }).font('Helvetica').text(student.name);
      doc.font('Helvetica-Bold').text(`Register Number: `, rightX, y, { continued: true }).font('Helvetica').text(student.register_no);

      y += 20;
      doc.font('Helvetica-Bold').text(`Roll Number: `, leftX, y, { continued: true }).font('Helvetica').text(student.roll_no);
      doc.font('Helvetica-Bold').text(`Department: `, rightX, y, { continued: true }).font('Helvetica').text(student.department_code || 'CSE');

      y += 20;
      doc.font('Helvetica-Bold').text(`Semester / Section: `, leftX, y, { continued: true }).font('Helvetica').text(`Semester ${semester} - Section ${student.section}`);
      doc.font('Helvetica-Bold').text(`Academic Year: `, rightX, y, { continued: true }).font('Helvetica').text(academicYear || '2026-2027');

      y += 20;
      doc.font('Helvetica-Bold').text(`Overall Attendance: `, leftX, y, { continued: true }).font('Helvetica').text(`${overallAttendance.percentage}% (${overallAttendance.present}/${overallAttendance.total})`);
      doc.font('Helvetica-Bold').text(`Generated Date: `, rightX, y, { continued: true }).font('Helvetica').text(generatedAt);

      // Table Header
      y = 234;
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a')
        .text('Subject-wise Attendance & Internal Examination Summary', 45, y);

      y += 18;
      const cols = [
        { label: 'Subject', x: 45, w: 175 },
        { label: 'Present', x: 220, w: 50 },
        { label: 'Absent', x: 270, w: 50 },
        { label: 'Att. %', x: 320, w: 55 },
        { label: 'Exam 1', x: 375, w: 55 },
        { label: 'Exam 2', x: 430, w: 55 },
        { label: 'Total', x: 485, w: 65 },
      ];

      doc.rect(45, y, 505, 24).fill('#1e293b');
      doc.fillColor('#ffffff').fontSize(9).font('Helvetica-Bold');
      cols.forEach((c) => {
        doc.text(c.label, c.x + 5, y + 7, { width: c.w - 10, align: c.label === 'Subject' ? 'left' : 'center' });
      });

      y += 24;
      doc.font('Helvetica').fontSize(9);

      if (subjectRows.length === 0) {
        doc.rect(45, y, 505, 26).strokeColor('#e2e8f0').stroke();
        doc.fillColor('#64748b').text('No published subject records available for this semester.', 55, y + 8);
        y += 26;
      } else {
        subjectRows.forEach((row, idx) => {
          if (idx % 2 === 1) {
            doc.rect(45, y, 505, 24).fill('#f8fafc');
          }
          doc.rect(45, y, 505, 24).strokeColor('#e2e8f0').stroke();
          doc.fillColor('#0f172a');

          const values = [
            `${row.subjectCode} - ${row.subjectName}`,
            String(row.present),
            String(row.absent),
            `${row.attendancePct}%`,
            row.exam1 !== null ? String(row.exam1) : 'N/P',
            row.exam2 !== null ? String(row.exam2) : 'N/P',
            row.total !== null ? String(row.total) : 'N/P',
          ];

          cols.forEach((c, cIdx) => {
            doc.text(values[cIdx], c.x + 5, y + 7, {
              width: c.w - 10,
              align: cIdx === 0 ? 'left' : 'center',
              ellipsis: true,
            });
          });
          y += 24;
        });
      }

      // Low Attendance Note if below 75%
      y += 16;
      if (overallAttendance.percentage < 75) {
        doc.rect(45, y, 505, 30).fill('#fef2f2').strokeColor('#fecaca').stroke();
        doc.fillColor('#b91c1c').font('Helvetica-Bold').fontSize(9)
          .text(`ATTENDANCE ALERT: Overall attendance (${overallAttendance.percentage}%) is below the mandatory 75% threshold.`, 55, y + 10);
        y += 42;
      }

      // Footer
      doc.fillColor('#64748b').font('Helvetica').fontSize(8.5)
        .text('Note: Only published internal examination marks and verified attendance records are included.', 45, 740, { width: 505 })
        .text('Authorized Digital Academic Report — SEDMS | Annamalai University, Dept. of CSE', 45, 755, { width: 505 });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  generateAcademicReportPDF,
};
