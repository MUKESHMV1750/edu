const bcrypt = require('bcryptjs');
const fs = require('fs');
const { db, uuid } = require('../config/db');
const { parseExcelBufferOrFile, buildExcelBuffer, normalizeHeaderKey } = require('../utils/excelUtils');
const { logAudit } = require('../utils/auditLogger');

function listStudents(req, res) {
  const { search = '', semester = '', section = '' } = req.query;
  let query = `
    SELECT s.*, u.username, u.is_active, u.must_change_password, u.last_login_at
    FROM students s
    JOIN users u ON u.id = s.user_id
    WHERE 1=1
  `;
  const params = [];

  if (search) {
    const q = `%${search.trim()}%`;
    query += ' AND (s.register_no LIKE ? OR s.roll_no LIKE ? OR s.name LIKE ?)';
    params.push(q, q, q);
  }
  if (semester) {
    query += ' AND s.semester = ?';
    params.push(Number(semester));
  }
  if (section) {
    query += ' AND UPPER(s.section) = UPPER(?)';
    params.push(section.trim());
  }

  query += ' ORDER BY s.semester ASC, s.section ASC, s.register_no ASC';
  const students = db.prepare(query).all(...params);
  res.json({ students });
}

function getStudentDetail(req, res) {
  const { id } = req.params;
  if (req.user.role === 'student' && req.user.studentId !== id) {
    return res.status(403).json({ error: 'Students can only view their own profile' });
  }

  const student = db.prepare(`
    SELECT s.*, u.username, u.is_active, u.must_change_password, u.last_login_at
    FROM students s
    JOIN users u ON u.id = s.user_id
    WHERE s.id = ?
  `).get(id);

  if (!student) {
    return res.status(404).json({ error: 'Student not found' });
  }

  const attendanceHistory = db.prepare(`
    SELECT ar.*, ats.session_date, ats.period_number, sub.code as subject_code, sub.name as subject_name
    FROM attendance_records ar
    JOIN attendance_sessions ats ON ats.id = ar.session_id
    JOIN subjects sub ON sub.id = ats.subject_id
    WHERE ar.student_id = ?
    ORDER BY ats.session_date DESC, ats.period_number DESC
    LIMIT 60
  `).all(id);

  const marks = db.prepare(`
    SELECT im.*, sub.code as subject_code, sub.name as subject_name
    FROM internal_marks im
    JOIN subjects sub ON sub.id = im.subject_id
    WHERE im.student_id = ?
    ${req.user.role === 'student' ? 'AND im.is_published = 1' : ''}
    ORDER BY im.semester ASC, sub.code ASC
  `).all(id);

  const assignments = db.prepare(`
    SELECT a.id, a.title, a.deadline, sub.code as subject_code, sub.name as subject_name,
           asub.status as submission_status, asub.submitted_at, asub.grade
    FROM assignments a
    JOIN subjects sub ON sub.id = a.subject_id
    LEFT JOIN assignment_submissions asub ON asub.assignment_id = a.id AND asub.student_id = ?
    WHERE a.semester = ? AND UPPER(a.section) = UPPER(?)
    ORDER BY a.deadline DESC
  `).all(id, student.semester, student.section);

  res.json({ student, attendanceHistory, marks, assignments });
}

function createStudent(req, res) {
  try {
    const {
      registerNo, rollNo, name, departmentCode = 'CSE',
      semester = 3, section = 'A', dob = '2006-01-01',
      email = '', phone = '', academicYear = '2026-2027',
    } = req.body;

    if (!registerNo || !rollNo || !name || !dob) {
      return res.status(400).json({ error: 'Register No, Roll No, Name, and DOB are required' });
    }

    const existing = db.prepare('SELECT id FROM students WHERE register_no = ? OR roll_no = ?').get(registerNo.trim(), rollNo.trim());
    if (existing) {
      return res.status(409).json({ error: 'A student with this Register No or Roll No already exists' });
    }

    const userId = uuid();
    const studentId = uuid();
    const studentEmail = email.trim() || `${registerNo.trim().toLowerCase()}@annamalai.edu`;

    db.prepare(`
      INSERT INTO users (id, username, email, password_hash, role, full_name, is_active, must_change_password)
      VALUES (?, ?, ?, ?, 'student', ?, 1, 1)
    `).run(userId, registerNo.trim(), studentEmail, bcrypt.hashSync(String(dob).trim(), 10), name.trim());

    db.prepare(`
      INSERT INTO students (id, user_id, register_no, roll_no, name, department_code, semester, section, dob, email, phone, academic_year)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      studentId, userId, registerNo.trim(), rollNo.trim(), name.trim(),
      departmentCode.trim(), Number(semester), section.trim().toUpperCase(),
      String(dob).trim(), studentEmail, phone, academicYear
    );

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'STUDENT_CREATED',
      entityType: 'student',
      entityId: studentId,
      details: `Created student ${registerNo} (${name})`,
      ipAddress: req.ip,
    });

    const created = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
    res.status(201).json({ student: created, message: 'Student created with DOB login credentials' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create student', details: err.message });
  }
}

function updateStudent(req, res) {
  try {
    const { id } = req.params;
    const student = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    if (!student) return res.status(404).json({ error: 'Student not found' });

    const { name, rollNo, departmentCode, semester, section, dob, email, phone, status, academicYear } = req.body;
    db.prepare(`
      UPDATE students
      SET name = ?, roll_no = ?, department_code = ?, semester = ?, section = ?,
          dob = ?, email = ?, phone = ?, status = ?, academic_year = ?
      WHERE id = ?
    `).run(
      name ?? student.name,
      rollNo ?? student.roll_no,
      departmentCode ?? student.department_code,
      semester !== undefined ? Number(semester) : student.semester,
      section ? section.toUpperCase() : student.section,
      dob ?? student.dob,
      email ?? student.email,
      phone ?? student.phone,
      status ?? student.status,
      academicYear ?? student.academic_year,
      id
    );

    if (name || email) {
      db.prepare(`UPDATE users SET full_name = ?, email = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(name ?? student.name, email ?? student.email, student.user_id);
    }

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'STUDENT_UPDATED',
      entityType: 'student',
      entityId: id,
      details: `Updated student ${student.register_no}`,
      ipAddress: req.ip,
    });

    res.json({ student: db.prepare('SELECT * FROM students WHERE id = ?').get(id) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update student', details: err.message });
  }
}

function deleteStudent(req, res) {
  const { id } = req.params;
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!student) return res.status(404).json({ error: 'Student not found' });

  db.prepare('DELETE FROM users WHERE id = ?').run(student.user_id);

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'STUDENT_DELETED',
    entityType: 'student',
    entityId: id,
    details: `Deleted student ${student.register_no} (${student.name})`,
    ipAddress: req.ip,
  });

  res.json({ message: 'Student deleted successfully' });
}

function resetStudentPassword(req, res) {
  const { id } = req.params;
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!student) return res.status(404).json({ error: 'Student not found' });

  db.prepare(`UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = datetime('now') WHERE id = ?`)
    .run(bcrypt.hashSync(student.dob, 10), student.user_id);

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'STUDENT_PASSWORD_RESET',
    entityType: 'student',
    entityId: id,
    details: `Reset login password to DOB for ${student.register_no}`,
    ipAddress: req.ip,
  });

  res.json({ message: `Password reset to DOB (${student.dob}) for ${student.register_no}` });
}

function excelDobToString(rawDob) {
  if (rawDob === undefined || rawDob === null || String(rawDob).trim() === '') {
    return '2006-01-01';
  }
  if (typeof rawDob === 'number' && Number.isFinite(rawDob)) {
    const utcMs = Math.round((rawDob - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  return String(rawDob).trim();
}

function importStudentsExcel(req, res) {
  const tempPath = req.file?.path;
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Excel file (.xlsx/.xls/.csv) is required' });
    }

    const rows = parseExcelBufferOrFile(req.file.path);

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'The uploaded Excel file is empty or has no data rows.' });
    }

    let imported = 0;
    let updated = 0;
    const errors = [];

    rows.forEach((row, idx) => {
      try {
        const rawReg = String(
          normalizeHeaderKey(row, ['Register No', 'RegisterNo', 'Reg No', 'Reg. No', 'Registration No', 'Register Number']) || ''
        ).trim();
        const rawRoll = String(
          normalizeHeaderKey(row, ['Roll No', 'RollNo', 'Roll Number', 'Roll']) || ''
        ).trim();
        const registerNo = rawReg || rawRoll;
        const rollNo = rawRoll || rawReg;
        const name = String(normalizeHeaderKey(row, ['Name', 'Student Name', 'Full Name']) || '').trim();
        const dept = String(normalizeHeaderKey(row, ['Dept', 'Department', 'Department Code']) || 'CSE').trim().toUpperCase();

        const rawSem = normalizeHeaderKey(row, ['Semester', 'Sem']);
        const semDigits = rawSem !== undefined && String(rawSem).trim() !== '' ? String(rawSem).match(/\d+/)?.[0] : '3';
        const semester = semDigits ? Number(semDigits) : NaN;

        const rawSection = String(normalizeHeaderKey(row, ['Section', 'Sec', 'Batch']) || 'A').trim();
        const section = (rawSection.replace(/^(batch|sec|section)\s*/i, '').trim() || 'A').toUpperCase();
        const dob = excelDobToString(normalizeHeaderKey(row, ['DOB', 'Date of Birth', 'Birth Date']));
        const rawEmail = String(normalizeHeaderKey(row, ['Email', 'Email ID', 'Mail']) || '').trim();
        const email = rawEmail || `${registerNo.toLowerCase()}@annamalai.edu`;

        if (!registerNo || !name || Number.isNaN(semester) || semester < 1 || semester > 8) {
          errors.push(`Row ${idx + 2}: Missing required Register/Roll No, Name, or valid Semester (1-8)`);
          return;
        }

        const existing = db.prepare(`
          SELECT * FROM students
          WHERE UPPER(register_no) = UPPER(?) OR UPPER(roll_no) = UPPER(?)
          LIMIT 1
        `).get(registerNo, rollNo);

        if (existing) {
          const rollConflict = db.prepare(
            'SELECT id FROM students WHERE UPPER(roll_no) = UPPER(?) AND id != ?'
          ).get(rollNo, existing.id);
          if (rollConflict) {
            errors.push(`Row ${idx + 2}: Roll No "${rollNo}" belongs to another student`);
            return;
          }

          const emailConflict = db.prepare(
            'SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?'
          ).get(email, existing.user_id);
          const safeEmail = emailConflict ? existing.email : email;

          db.prepare(`
            UPDATE students
            SET roll_no = ?, name = ?, department_code = ?, semester = ?, section = ?, dob = ?, email = ?
            WHERE id = ?
          `).run(rollNo, name, dept, semester, section, dob, safeEmail, existing.id);

          db.prepare(`UPDATE users SET full_name = ?, email = ?, updated_at = datetime('now') WHERE id = ?`)
            .run(name, safeEmail, existing.user_id);
          updated += 1;
        } else {
          const existingUserByUsername = db.prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?)').get(registerNo);
          if (existingUserByUsername) {
            errors.push(`Row ${idx + 2}: Login username "${registerNo}" already exists`);
            return;
          }

          const emailTaken = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email);
          const safeEmail = emailTaken
            ? `${registerNo.toLowerCase()}.${Date.now().toString().slice(-4)}@annamalai.edu`
            : email;

          const uid = uuid();
          const sid = uuid();
          db.prepare(`
            INSERT INTO users (id, username, email, password_hash, role, full_name, is_active, must_change_password)
            VALUES (?, ?, ?, ?, 'student', ?, 1, 1)
          `).run(uid, registerNo, safeEmail, bcrypt.hashSync(dob, 10), name);

          db.prepare(`
            INSERT INTO students (id, user_id, register_no, roll_no, name, department_code, semester, section, dob, email)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(sid, uid, registerNo, rollNo, name, dept, semester, section, dob, safeEmail);
          imported += 1;
        }
      } catch (rowErr) {
        errors.push(`Row ${idx + 2}: ${rowErr.message}`);
      }
    });

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'STUDENTS_EXCEL_IMPORTED',
      entityType: 'student',
      details: `Imported ${imported}, updated ${updated}, errors ${errors.length}`,
      ipAddress: req.ip,
    });

    res.json({ imported, updated, errors, totalRows: rows.length });
  } catch (err) {
    res.status(500).json({ error: 'Failed to import student Excel', details: err.message });
  } finally {
    if (tempPath) fs.unlink(tempPath, () => {});
  }
}

function exportStudentsExcel(req, res) {
  const { semester = '', section = '' } = req.query;
  let query = 'SELECT register_no, roll_no, name, department_code, semester, section, dob, email, status FROM students WHERE 1=1';
  const params = [];
  if (semester) {
    query += ' AND semester = ?';
    params.push(Number(semester));
  }
  if (section) {
    query += ' AND UPPER(section) = UPPER(?)';
    params.push(section.trim());
  }
  query += ' ORDER BY semester, section, register_no';

  const students = db.prepare(query).all(...params);
  const rows = students.map((s, idx) => ({
    'S.No': idx + 1,
    'Register No': s.register_no,
    'Roll No': s.roll_no,
    Name: s.name,
    Dept: s.department_code,
    Semester: s.semester,
    Section: s.section,
    DOB: s.dob,
    Email: s.email,
    Status: s.status,
  }));

  const buffer = buildExcelBuffer(rows, 'Students');
  res.setHeader('Content-Disposition', 'attachment; filename="AU_CSE_Students.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
}

// Staff Management
function listStaff(req, res) {
  const staff = db.prepare(`
    SELECT st.*, u.username, u.is_active, u.last_login_at
    FROM staff st
    JOIN users u ON u.id = st.user_id
    ORDER BY st.staff_id ASC
  `).all();
  res.json({ staff });
}

function createStaff(req, res) {
  try {
    const {
      staffId, name, departmentCode = 'CSE', designation = 'Assistant Professor',
      email, phone = '', subjectAllocations = '', semesterSections = '', password = 'Staff@2026',
    } = req.body;

    if (!staffId || !name || !email) {
      return res.status(400).json({ error: 'Staff ID, Name, and Email are required' });
    }

    const exists = db.prepare('SELECT id FROM staff WHERE staff_id = ? OR email = ?').get(staffId.trim(), email.trim());
    if (exists) {
      return res.status(409).json({ error: 'Staff ID or Email already exists' });
    }

    const userId = uuid();
    const id = uuid();
    db.prepare(`
      INSERT INTO users (id, username, email, password_hash, role, full_name, is_active, must_change_password)
      VALUES (?, ?, ?, ?, 'staff', ?, 1, 0)
    `).run(userId, staffId.trim(), email.trim(), bcrypt.hashSync(password, 10), name.trim());

    db.prepare(`
      INSERT INTO staff (id, user_id, staff_id, name, department_code, designation, email, phone, subject_allocations, semester_sections)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, staffId.trim(), name.trim(), departmentCode, designation, email.trim(), phone, subjectAllocations, semesterSections);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'STAFF_CREATED',
      entityType: 'staff',
      entityId: id,
      details: `Created staff ${staffId} (${name})`,
      ipAddress: req.ip,
    });

    res.status(201).json({ staff: db.prepare('SELECT * FROM staff WHERE id = ?').get(id) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create staff', details: err.message });
  }
}

function updateStaff(req, res) {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM staff WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Staff member not found' });

  const { name, departmentCode, designation, email, phone, subjectAllocations, semesterSections } = req.body;
  db.prepare(`
    UPDATE staff
    SET name = ?, department_code = ?, designation = ?, email = ?, phone = ?, subject_allocations = ?, semester_sections = ?
    WHERE id = ?
  `).run(
    name ?? existing.name,
    departmentCode ?? existing.department_code,
    designation ?? existing.designation,
    email ?? existing.email,
    phone ?? existing.phone,
    subjectAllocations ?? existing.subject_allocations,
    semesterSections ?? existing.semester_sections,
    id
  );

  db.prepare('UPDATE users SET full_name = ?, email = ? WHERE id = ?')
    .run(name ?? existing.name, email ?? existing.email, existing.user_id);

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'STAFF_UPDATED',
    entityType: 'staff',
    entityId: id,
    details: `Updated staff ${existing.staff_id}`,
    ipAddress: req.ip,
  });

  res.json({ staff: db.prepare('SELECT * FROM staff WHERE id = ?').get(id) });
}

function deleteStaff(req, res) {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM staff WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Staff member not found' });

  db.prepare('DELETE FROM users WHERE id = ?').run(existing.user_id);

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'STAFF_DELETED',
    entityType: 'staff',
    entityId: id,
    details: `Deleted staff ${existing.staff_id} (${existing.name})`,
    ipAddress: req.ip,
  });

  res.json({ message: 'Staff member deleted' });
}

module.exports = {
  listStudents,
  getStudentDetail,
  createStudent,
  updateStudent,
  deleteStudent,
  resetStudentPassword,
  importStudentsExcel,
  exportStudentsExcel,
  listStaff,
  createStaff,
  updateStaff,
  deleteStaff,
};
