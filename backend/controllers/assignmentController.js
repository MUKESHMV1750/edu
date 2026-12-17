const { db, uuid } = require('../config/db');
const { storeUploadedFile } = require('../config/supabase');
const { logAudit } = require('../utils/auditLogger');

function listAssignments(req, res) {
  const { semester = '', section = '', subjectId = '' } = req.query;
  let query = `
    SELECT a.*, sub.code as subject_code, sub.name as subject_name, st.name as staff_name
    FROM assignments a
    JOIN subjects sub ON sub.id = a.subject_id
    JOIN staff st ON st.id = a.staff_id
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role === 'student' && req.user.profile) {
    query += ' AND a.semester = ? AND UPPER(a.section) = UPPER(?) AND a.status != ?';
    params.push(req.user.profile.semester, req.user.profile.section, 'draft');
  } else {
    if (semester) { query += ' AND a.semester = ?'; params.push(Number(semester)); }
    if (section) { query += ' AND UPPER(a.section) = UPPER(?)'; params.push(section); }
    if (subjectId) { query += ' AND a.subject_id = ?'; params.push(subjectId); }
  }

  query += ' ORDER BY a.deadline ASC';
  const rows = db.prepare(query).all(...params);

  const enriched = rows.map((a) => {
    if (req.user.role === 'student' && req.user.studentId) {
      const sub = db.prepare('SELECT * FROM assignment_submissions WHERE assignment_id = ? AND student_id = ?')
        .get(a.id, req.user.studentId);
      return {
        ...a,
        mySubmission: sub || null,
        submissionStatus: sub ? sub.status : 'Pending',
      };
    }

    const totalStudents = db.prepare('SELECT COUNT(*) as c FROM students WHERE semester = ? AND UPPER(section) = UPPER(?)')
      .get(a.semester, a.section).c;
    const submittedCount = db.prepare('SELECT COUNT(*) as c FROM assignment_submissions WHERE assignment_id = ?')
      .get(a.id).c;
    return {
      ...a,
      totalStudents,
      submittedCount,
      pendingCount: Math.max(0, totalStudents - submittedCount),
    };
  });

  res.json({ assignments: enriched });
}

async function createAssignment(req, res) {
  try {
    const {
      title, description = '', subjectId, year = 'Year 2',
      semester = 3, section = 'A', deadline, status = 'published',
    } = req.body;
    if (!title || !subjectId || !deadline) {
      return res.status(400).json({ error: 'Assignment title, subject, and submitting date are required' });
    }

    const staffRow = req.user.staffId
      ? db.prepare('SELECT * FROM staff WHERE id = ?').get(req.user.staffId)
      : db.prepare('SELECT * FROM staff LIMIT 1').get();

    let fileInfo = { path: null, fileName: null, fileSize: null };
    if (req.file) {
      const stored = await storeUploadedFile(req.file.path, 'assignments', req.file.originalname);
      fileInfo = { path: stored.path, fileName: stored.fileName, fileSize: req.file.size };
    }

    const cleanYear = String(year || `Year ${Math.ceil(Number(semester) / 2)}`).trim();
    const id = uuid();
    db.prepare(`
      INSERT INTO assignments (id, title, description, subject_id, staff_id, year, semester, section, file_name, file_path, file_size, deadline, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, title.trim(), String(description || ''), subjectId, staffRow.id,
      cleanYear, Number(semester), section.toUpperCase(),
      fileInfo.fileName, fileInfo.path, fileInfo.fileSize, deadline, status
    );

    if (status === 'published') {
      db.prepare(`
        INSERT INTO notifications (id, title, message, category, target_role, target_semester, target_section, created_by)
        VALUES (?, ?, ?, 'Assignment', 'student', ?, ?, ?)
      `).run(
        uuid(),
        `New Assignment: ${title.trim()}`,
        `Deadline: ${new Date(deadline).toLocaleDateString()}. Submit via My Assignments.`,
        Number(semester),
        section.toUpperCase(),
        req.user.id
      );
    }

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'ASSIGNMENT_CREATED',
      entityType: 'assignment',
      entityId: id,
      details: `Created assignment "${title}" for Sem ${semester}-${section}`,
      ipAddress: req.ip,
    });

    res.status(201).json({ assignment: db.prepare('SELECT * FROM assignments WHERE id = ?').get(id) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create assignment', details: err.message });
  }
}

async function updateAssignment(req, res) {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM assignments WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Assignment not found' });

    const {
      title = existing.title,
      description = existing.description ?? '',
      subjectId = existing.subject_id,
      year = existing.year || 'Year 2',
      semester = existing.semester,
      section = existing.section,
      deadline = existing.deadline,
      status = existing.status,
    } = req.body;

    if (!String(title).trim() || !subjectId || !deadline) {
      return res.status(400).json({ error: 'Assignment title, subject, and submitting date are required' });
    }
    if (!['draft', 'published', 'closed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    let fileName = existing.file_name;
    let filePath = existing.file_path;
    let fileSize = existing.file_size;
    if (req.file) {
      const stored = await storeUploadedFile(req.file.path, 'assignments', req.file.originalname);
      fileName = stored.fileName;
      filePath = stored.path;
      fileSize = req.file.size;
    }

    db.prepare(`
      UPDATE assignments
      SET title = ?, description = ?, subject_id = ?, year = ?, semester = ?, section = ?,
          file_name = ?, file_path = ?, file_size = ?, deadline = ?, status = ?
      WHERE id = ?
    `).run(
      String(title).trim(),
      String(description || ''),
      subjectId,
      String(year).trim() || 'Year 2',
      Number(semester),
      String(section).trim().toUpperCase(),
      fileName,
      filePath,
      fileSize,
      deadline,
      status,
      id
    );

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'ASSIGNMENT_UPDATED',
      entityType: 'assignment',
      entityId: id,
      details: `Updated assignment "${String(title).trim()}"`,
      ipAddress: req.ip,
    });

    res.json({
      assignment: db.prepare('SELECT * FROM assignments WHERE id = ?').get(id),
      message: 'Assignment updated successfully',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update assignment', details: err.message });
  }
}

function deleteAssignment(req, res) {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM assignments WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Assignment not found' });

    db.prepare('DELETE FROM assignment_submissions WHERE assignment_id = ?').run(id);
    db.prepare('DELETE FROM assignments WHERE id = ?').run(id);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'ASSIGNMENT_DELETED',
      entityType: 'assignment',
      entityId: id,
      details: `Deleted assignment "${existing.title}"`,
      ipAddress: req.ip,
    });

    res.json({ message: 'Assignment deleted successfully', id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete assignment', details: err.message });
  }
}

function updateAssignmentStatus(req, res) {
  const { id } = req.params;
  const { status } = req.body;
  if (!['draft', 'published', 'closed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const existing = db.prepare('SELECT * FROM assignments WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Assignment not found' });

  db.prepare('UPDATE assignments SET status = ? WHERE id = ?').run(status, id);
  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'ASSIGNMENT_STATUS_UPDATED',
    entityType: 'assignment',
    entityId: id,
    details: `Updated status to ${status}`,
    ipAddress: req.ip,
  });

  res.json({ message: 'Assignment status updated' });
}

async function submitAssignment(req, res) {
  try {
    if (req.user.role !== 'student' || !req.user.studentId) {
      return res.status(403).json({ error: 'Only students can submit assignments' });
    }
    const { id } = req.params;
    const { remarks = '' } = req.body;
    const assignment = db.prepare('SELECT * FROM assignments WHERE id = ?').get(id);
    if (!assignment) return res.status(404).json({ error: 'Assignment not found' });
    if (assignment.status === 'closed') {
      return res.status(400).json({ error: 'Submissions for this assignment are closed' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Submission file is required' });
    }

    const stored = await storeUploadedFile(req.file.path, 'submissions', req.file.originalname);
    const isLate = new Date() > new Date(assignment.deadline);
    const status = isLate ? 'Late' : 'Submitted';

    db.prepare(`
      INSERT INTO assignment_submissions (id, assignment_id, student_id, file_name, file_path, file_size, remarks, status, submitted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(assignment_id, student_id) DO UPDATE SET
        file_name = excluded.file_name,
        file_path = excluded.file_path,
        file_size = excluded.file_size,
        remarks = excluded.remarks,
        status = excluded.status,
        submitted_at = datetime('now')
    `).run(uuid(), id, req.user.studentId, stored.fileName, stored.path, req.file.size, remarks, status);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'ASSIGNMENT_SUBMITTED',
      entityType: 'assignment',
      entityId: id,
      details: `Submitted ${stored.fileName} (${status})`,
      ipAddress: req.ip,
    });

    res.json({ message: `Assignment submitted (${status})`, filePath: stored.path, status });
  } catch (err) {
    res.status(500).json({ error: 'Submission failed', details: err.message });
  }
}

function getAssignmentSubmissions(req, res) {
  const { id } = req.params;
  const assignment = db.prepare('SELECT * FROM assignments WHERE id = ?').get(id);
  if (!assignment) return res.status(404).json({ error: 'Assignment not found' });

  const students = db.prepare(`
    SELECT stu.id as student_id, stu.register_no, stu.roll_no, stu.name,
           asub.id as submission_id, asub.file_name, asub.file_path, asub.remarks,
           COALESCE(asub.status, 'Pending') as status, asub.grade, asub.submitted_at
    FROM students stu
    LEFT JOIN assignment_submissions asub ON asub.student_id = stu.id AND asub.assignment_id = ?
    WHERE stu.semester = ? AND UPPER(stu.section) = UPPER(?)
    ORDER BY stu.register_no ASC
  `).all(id, assignment.semester, assignment.section);

  res.json({ assignment, submissions: students });
}

function reviewSubmission(req, res) {
  const { submissionId } = req.params;
  const { grade = '', status = 'Reviewed' } = req.body;
  const sub = db.prepare('SELECT * FROM assignment_submissions WHERE id = ?').get(submissionId);
  if (!sub) return res.status(404).json({ error: 'Submission not found' });

  db.prepare(`UPDATE assignment_submissions SET grade = ?, status = ?, reviewed_at = datetime('now') WHERE id = ?`)
    .run(grade, status, submissionId);

  res.json({ message: 'Submission reviewed' });
}

module.exports = {
  listAssignments,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  updateAssignmentStatus,
  submitAssignment,
  getAssignmentSubmissions,
  reviewSubmission,
};
