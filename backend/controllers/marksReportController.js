const fs = require('fs');
const { db, uuid } = require('../config/db');
const { parseExcelBufferOrFile, buildExcelBuffer, normalizeHeaderKey } = require('../utils/excelUtils');
const { generateAcademicReportPDF } = require('../utils/pdfUtils');
const { logAudit } = require('../utils/auditLogger');

function listMarks(req, res) {
  const { semester = '', section = '', subjectId = '', year = '' } = req.query;
  let query = `
    SELECT im.*, stu.register_no, stu.roll_no, stu.name as student_name, stu.section,
           sub.code as subject_code, sub.name as subject_name, u.full_name as updated_by_name
    FROM internal_marks im
    JOIN students stu ON stu.id = im.student_id
    JOIN subjects sub ON sub.id = im.subject_id
    LEFT JOIN users u ON u.id = im.updated_by
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role === 'student') {
    query += ' AND im.student_id = ? AND im.is_published = 1';
    params.push(req.user.studentId);
  } else {
    if (year) {
      const yearNum = Number(String(year).replace(/[^0-9]/g, ''));
      if (yearNum >= 1 && yearNum <= 4) {
        query += ' AND ((im.semester + 1) / 2) = ?';
        params.push(yearNum);
      }
    }
    if (semester) { query += ' AND im.semester = ?'; params.push(Number(semester)); }
    if (section) { query += ' AND UPPER(stu.section) = UPPER(?)'; params.push(section); }
    if (subjectId) { query += ' AND im.subject_id = ?'; params.push(subjectId); }
  }

  query += ' ORDER BY im.semester ASC, stu.register_no ASC, sub.code ASC';
  const marks = db.prepare(query).all(...params);
  res.json({ marks });
}

function upsertMark(req, res) {
  try {
    const { studentId, subjectId, semester = 3, academicYear = '2026-2027', exam1Marks = 0, exam2Marks = 0, correctionReason = '' } = req.body;
    if (!studentId || !subjectId) {
      return res.status(400).json({ error: 'studentId and subjectId are required' });
    }

    const e1 = Number(exam1Marks) || 0;
    const e2 = Number(exam2Marks) || 0;
    const total = e1 + e2;

    const existing = db.prepare('SELECT * FROM internal_marks WHERE student_id = ? AND subject_id = ? AND semester = ?')
      .get(studentId, subjectId, Number(semester));

    if (existing) {
      db.prepare(`
        UPDATE internal_marks
        SET exam1_marks = ?, exam2_marks = ?, total_internal_mark = ?,
            updated_by = ?, correction_reason = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(e1, e2, total, req.user.id, correctionReason || existing.correction_reason, existing.id);
    } else {
      db.prepare(`
        INSERT INTO internal_marks (id, student_id, subject_id, semester, academic_year, exam1_marks, exam2_marks, total_internal_mark, updated_by, correction_reason)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(uuid(), studentId, subjectId, Number(semester), academicYear, e1, e2, total, req.user.id, correctionReason || null);
    }

    const stu = db.prepare('SELECT register_no, roll_no FROM students WHERE id = ?').get(studentId);
    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: existing ? 'MARKS_UPDATED' : 'MARKS_CREATED',
      entityType: 'internal_marks',
      entityId: `${studentId}:${subjectId}`,
      details: `${stu?.roll_no || studentId}: Exam1=${e1}, Exam2=${e2}, Total=${total}. ${correctionReason}`,
      ipAddress: req.ip,
    });

    res.json({ message: 'Internal marks saved', totalInternalMark: total });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save marks', details: err.message });
  }
}

function deleteMark(req, res) {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM internal_marks WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Mark record not found' });

    db.prepare('DELETE FROM internal_marks WHERE id = ?').run(id);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'MARKS_DELETED',
      entityType: 'internal_marks',
      entityId: id,
      details: `Deleted internal mark record ${id} (Sem ${existing.semester})`,
      ipAddress: req.ip,
    });

    res.json({ message: 'Mark record deleted', id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete mark record', details: err.message });
  }
}

function publishMarks(req, res) {
  const { semester, subjectId = '' } = req.body;
  if (!semester) return res.status(400).json({ error: 'Semester is required' });

  let sql = `UPDATE internal_marks SET is_published = 1, published_at = datetime('now') WHERE semester = ?`;
  const params = [Number(semester)];
  if (subjectId) {
    sql += ' AND subject_id = ?';
    params.push(subjectId);
  }
  const result = db.prepare(sql).run(...params);

  db.prepare(`
    INSERT INTO notifications (id, title, message, category, target_role, target_semester, created_by)
    VALUES (?, ?, ?, 'Exam', 'student', ?, ?)
  `).run(
    uuid(),
    `Midterm Internal Marks Published (Semester ${semester})`,
    `Your Midterm Exam 1, Exam 2, and Total Internal Marks for Semester ${semester} are now published. You can download your Academic Report PDF.`,
    Number(semester),
    req.user.id
  );

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'MARKS_PUBLISHED',
    entityType: 'internal_marks',
    details: `Published ${result.changes} mark records for Sem ${semester}`,
    ipAddress: req.ip,
  });

  res.json({ message: `Published ${result.changes} marks records`, publishedCount: result.changes });
}

function getMarksCorrectionHistory(req, res) {
  const history = db.prepare(`
    SELECT im.id, im.exam1_marks, im.exam2_marks, im.total_internal_mark, im.correction_reason, im.updated_at,
           stu.register_no, stu.roll_no, stu.name as student_name,
           sub.code as subject_code, sub.name as subject_name, u.full_name as updated_by_name
    FROM internal_marks im
    JOIN students stu ON stu.id = im.student_id
    JOIN subjects sub ON sub.id = im.subject_id
    LEFT JOIN users u ON u.id = im.updated_by
    WHERE im.correction_reason IS NOT NULL AND im.correction_reason != ''
    ORDER BY im.updated_at DESC
    LIMIT 100
  `).all();
  res.json({ history });
}

function importMarksExcel(req, res) {
  try {
    const { subjectId, semester = 3, academicYear = '2026-2027' } = req.body;
    if (!req.file || !subjectId) {
      return res.status(400).json({ error: 'Excel file and subjectId are required' });
    }

    const rows = parseExcelBufferOrFile(req.file.path);
    fs.unlink(req.file.path, () => {});

    let imported = 0;
    const errors = [];

    rows.forEach((row, idx) => {
      const rollNo = String(normalizeHeaderKey(row, ['Roll No', 'RollNo', 'Register No']) || '').trim();
      const exam1 = Number(normalizeHeaderKey(row, ['Midterm Exam 1', 'Exam 1', 'Midterm 1']) ?? 0);
      const exam2 = Number(normalizeHeaderKey(row, ['Midterm Exam 2', 'Exam 2', 'Midterm 2']) ?? 0);
      const providedTotal = normalizeHeaderKey(row, ['Total Internal Mark', 'Total', 'Total Mark']);
      const total = providedTotal !== undefined && providedTotal !== '' ? Number(providedTotal) : exam1 + exam2;

      if (!rollNo || Number.isNaN(exam1) || Number.isNaN(exam2)) {
        errors.push(`Row ${idx + 2}: Invalid Roll No or mark values`);
        return;
      }

      const student = db.prepare('SELECT * FROM students WHERE UPPER(roll_no) = UPPER(?) OR UPPER(register_no) = UPPER(?)')
        .get(rollNo, rollNo);
      if (!student) {
        errors.push(`Row ${idx + 2}: Student with Roll/Register No "${rollNo}" not found`);
        return;
      }

      const existing = db.prepare('SELECT id FROM internal_marks WHERE student_id = ? AND subject_id = ? AND semester = ?')
        .get(student.id, subjectId, Number(semester));

      if (existing) {
        db.prepare(`
          UPDATE internal_marks
          SET exam1_marks = ?, exam2_marks = ?, total_internal_mark = ?, updated_by = ?,
              correction_reason = 'Updated via Excel Import', updated_at = datetime('now')
          WHERE id = ?
        `).run(exam1, exam2, total, req.user.id, existing.id);
      } else {
        db.prepare(`
          INSERT INTO internal_marks (id, student_id, subject_id, semester, academic_year, exam1_marks, exam2_marks, total_internal_mark, updated_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(uuid(), student.id, subjectId, Number(semester), academicYear, exam1, exam2, total, req.user.id);
      }
      imported += 1;
    });

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'MARKS_EXCEL_IMPORTED',
      entityType: 'internal_marks',
      entityId: subjectId,
      details: `Imported ${imported} mark rows (${errors.length} validation errors)`,
      ipAddress: req.ip,
    });

    res.json({ imported, errors, totalRows: rows.length });
  } catch (err) {
    res.status(500).json({ error: 'Marks Excel import failed', details: err.message });
  }
}

function exportMarksExcel(req, res) {
  const { semester = '', subjectId = '' } = req.query;
  let query = `
    SELECT stu.roll_no, stu.register_no, stu.name, sub.code as subject_code, sub.name as subject_name,
           im.semester, im.exam1_marks, im.exam2_marks, im.total_internal_mark, im.is_published
    FROM internal_marks im
    JOIN students stu ON stu.id = im.student_id
    JOIN subjects sub ON sub.id = im.subject_id
    WHERE 1=1
  `;
  const params = [];
  if (semester) { query += ' AND im.semester = ?'; params.push(Number(semester)); }
  if (subjectId) { query += ' AND im.subject_id = ?'; params.push(subjectId); }
  query += ' ORDER BY stu.roll_no ASC';

  const marks = db.prepare(query).all(...params);
  const rows = marks.map((m, idx) => ({
    'S.No': idx + 1,
    'Roll No': m.roll_no,
    'Register No': m.register_no,
    Name: m.name,
    Subject: `${m.subject_code} - ${m.subject_name}`,
    Semester: m.semester,
    'Midterm Exam 1': m.exam1_marks,
    'Midterm Exam 2': m.exam2_marks,
    'Total Internal Mark': m.total_internal_mark,
    Published: m.is_published ? 'Yes' : 'Draft',
  }));

  const buffer = buildExcelBuffer(rows, 'Internal_Marks');
  res.setHeader('Content-Disposition', 'attachment; filename="AU_CSE_Internal_Marks.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
}

function buildStudentReportPayload(studentId, semesterOverride = null) {
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
  if (!student) return null;

  const targetSemester = semesterOverride ? Number(semesterOverride) : student.semester;
  const subjects = db.prepare('SELECT * FROM subjects WHERE semester = ? ORDER BY code ASC').all(targetSemester);

  let totalPresent = 0;
  let totalConducted = 0;

  const subjectRows = subjects.map((sub) => {
    const att = db.prepare(`
      SELECT COUNT(ar.id) as conducted,
             SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) as present
      FROM attendance_records ar
      JOIN attendance_sessions ats ON ats.id = ar.session_id
      WHERE ar.student_id = ? AND ats.subject_id = ?
    `).get(student.id, sub.id);

    const conducted = att.conducted || 0;
    const present = att.present || 0;
    const absent = conducted - present;
    const attendancePct = conducted > 0 ? Math.round((present / conducted) * 100) : 0;

    totalConducted += conducted;
    totalPresent += present;

    // Strictly only published marks!
    const mark = db.prepare(`
      SELECT exam1_marks, exam2_marks, total_internal_mark
      FROM internal_marks
      WHERE student_id = ? AND subject_id = ? AND semester = ? AND is_published = 1
    `).get(student.id, sub.id, targetSemester);

    return {
      subjectId: sub.id,
      subjectCode: sub.code,
      subjectName: sub.name,
      present,
      absent,
      conducted,
      attendancePct,
      exam1: mark ? mark.exam1_marks : null,
      exam2: mark ? mark.exam2_marks : null,
      total: mark ? mark.total_internal_mark : null,
    };
  });

  const overallPct = totalConducted > 0 ? Math.round((totalPresent / totalConducted) * 100) : 0;

  return {
    university: 'ANNAMALAI UNIVERSITY',
    department: 'Department of Computer Science Engineering',
    student,
    semester: targetSemester,
    academicYear: student.academic_year || '2026-2027',
    subjectRows,
    overallAttendance: {
      present: totalPresent,
      absent: totalConducted - totalPresent,
      total: totalConducted,
      percentage: overallPct,
    },
    generatedAt: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
  };
}

function getAcademicReportData(req, res) {
  const requestedStudentId = req.params.studentId || req.user.studentId;
  if (!requestedStudentId) {
    return res.status(400).json({ error: 'Student ID is required' });
  }
  if (req.user.role === 'student' && requestedStudentId !== req.user.studentId) {
    return res.status(403).json({ error: 'Students can only access their own academic report' });
  }

  const payload = buildStudentReportPayload(requestedStudentId, req.query.semester);
  if (!payload) return res.status(404).json({ error: 'Student not found' });
  res.json(payload);
}

async function downloadAcademicReportPDF(req, res) {
  try {
    const requestedStudentId = req.params.studentId || req.user.studentId;
    if (!requestedStudentId) {
      return res.status(400).json({ error: 'Student ID is required' });
    }
    if (req.user.role === 'student' && requestedStudentId !== req.user.studentId) {
      return res.status(403).json({ error: 'Students can only download their own academic report' });
    }

    const payload = buildStudentReportPayload(requestedStudentId, req.query.semester);
    if (!payload) return res.status(404).json({ error: 'Student not found' });

    const pdfBuffer = await generateAcademicReportPDF(payload);

    db.prepare(`
      INSERT INTO academic_reports (id, student_id, generated_by_user_id, semester, academic_year, report_type, summary_json)
      VALUES (?, ?, ?, ?, ?, 'individual_pdf', ?)
    `).run(uuid(), payload.student.id, req.user.id, payload.semester, payload.academicYear, JSON.stringify(payload.overallAttendance));

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'ACADEMIC_REPORT_PDF_GENERATED',
      entityType: 'academic_report',
      entityId: payload.student.id,
      details: `Generated PDF report for ${payload.student.register_no} (Sem ${payload.semester})`,
      ipAddress: req.ip,
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Academic_Report_${payload.student.register_no}_Sem${payload.semester}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    res.status(500).json({ error: 'PDF generation failed', details: err.message });
  }
}

function getSemesterReportSummary(req, res) {
  const { semester = 3, section = '' } = req.query;
  let sql = 'SELECT id FROM students WHERE semester = ?';
  const params = [Number(semester)];
  if (section) {
    sql += ' AND UPPER(section) = UPPER(?)';
    params.push(section);
  }
  const students = db.prepare(sql + ' ORDER BY register_no ASC').all(...params);
  const reports = students.map((s) => buildStudentReportPayload(s.id, semester)).filter(Boolean);
  res.json({ semester: Number(semester), reports });
}

module.exports = {
  listMarks,
  upsertMark,
  deleteMark,
  publishMarks,
  getMarksCorrectionHistory,
  importMarksExcel,
  exportMarksExcel,
  getAcademicReportData,
  downloadAcademicReportPDF,
  getSemesterReportSummary,
};
