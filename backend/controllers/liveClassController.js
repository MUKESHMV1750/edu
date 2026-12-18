const crypto = require('crypto');
const path = require('path');
const { db, uuid } = require('../config/db');
const { storeUploadedFile } = require('../config/supabase');
const { extractSlidesFromFile } = require('../utils/pptxUtils');
const { logAudit } = require('../utils/auditLogger');

function fetchParticipantsWithStudentInfo(liveClassId) {
  return db.prepare(`
    SELECT lcp.*, stu.register_no, stu.roll_no, stu.name,
           u.full_name as exit_reviewed_by_name
    FROM live_class_participants lcp
    JOIN students stu ON stu.id = lcp.student_id
    LEFT JOIN users u ON u.id = lcp.exit_reviewed_by
    WHERE lcp.live_class_id = ?
    ORDER BY lcp.joined_at ASC
  `).all(liveClassId);
}

function fetchClassActivities(liveClassId) {
  return db.prepare(`
    SELECT lca.*
    FROM live_class_activities lca
    WHERE lca.live_class_id = ?
    ORDER BY lca.created_at DESC
    LIMIT 100
  `).all(liveClassId);
}

function recordLiveClassActivity({ liveClassId, studentId = null, activityType, details = '', attemptNumber = null }) {
  const stu = studentId
    ? db.prepare('SELECT name, register_no FROM students WHERE id = ?').get(studentId)
    : null;
  db.prepare(`
    INSERT INTO live_class_activities (id, live_class_id, student_id, student_name, register_no, activity_type, details, attempt_number)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uuid(),
    liveClassId,
    studentId,
    stu?.name || null,
    stu?.register_no || null,
    activityType,
    details,
    attemptNumber
  );
}

function serializeLiveClass(lc) {
  return {
    ...lc,
    slides: lc.slides_json ? JSON.parse(lc.slides_json) : [],
  };
}

function getLiveClassDetails(id) {
  return db.prepare(`
    SELECT lc.*, sub.code as subject_code, sub.name as subject_name, st.name as staff_name
    FROM live_classes lc
    JOIN subjects sub ON sub.id = lc.subject_id
    JOIN staff st ON st.id = lc.staff_id
    WHERE lc.id = ?
  `).get(id);
}

function listLiveClasses(req, res) {
  const { semester = '', section = '', status = '' } = req.query;
  let query = `
    SELECT lc.*, sub.code as subject_code, sub.name as subject_name, st.name as staff_name,
           (SELECT COUNT(*) FROM live_class_participants lcp WHERE lcp.live_class_id = lc.id AND lcp.is_online = 1 AND lcp.join_status = 'approved') as active_participants,
           (SELECT COUNT(*) FROM live_class_participants lcp WHERE lcp.live_class_id = lc.id AND lcp.join_status = 'approved') as total_joined,
           (SELECT COUNT(*) FROM live_class_participants lcp WHERE lcp.live_class_id = lc.id AND lcp.join_status = 'pending') as pending_join_requests,
           (SELECT COUNT(*) FROM live_class_participants lcp WHERE lcp.live_class_id = lc.id AND lcp.exit_status = 'pending') as pending_exit_requests
    FROM live_classes lc
    JOIN subjects sub ON sub.id = lc.subject_id
    JOIN staff st ON st.id = lc.staff_id
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role === 'student' && req.user.profile) {
    query += ' AND lc.semester = ? AND UPPER(lc.section) = UPPER(?)';
    params.push(req.user.profile.semester, req.user.profile.section);
  } else {
    if (semester) { query += ' AND lc.semester = ?'; params.push(Number(semester)); }
    if (section) { query += ' AND UPPER(lc.section) = UPPER(?)'; params.push(section); }
  }
  if (status) { query += ' AND lc.status = ?'; params.push(status); }

  query += " ORDER BY CASE lc.status WHEN 'live' THEN 1 WHEN 'scheduled' THEN 2 ELSE 3 END, lc.created_at DESC";
  const classes = db.prepare(query).all(...params).map((c) => {
    let myState = null;
    if (req.user.role === 'student' && req.user.studentId) {
      myState = db.prepare('SELECT * FROM live_class_participants WHERE live_class_id = ? AND student_id = ?')
        .get(c.id, req.user.studentId) || null;
    }
    return {
      ...c,
      slides: c.slides_json ? JSON.parse(c.slides_json) : [],
      myState,
    };
  });

  res.json({ classes });
}

async function createLiveClass(req, res) {
  try {
    const { title, subjectId, semester = 3, section = 'A', startImmediately = 'true' } = req.body;
    if (!title || !subjectId) {
      return res.status(400).json({ error: 'Class title and subject are required' });
    }

    const cleanTitle = title.trim();
    const cleanSection = section.toUpperCase();
    const cleanSem = Number(semester);

    // Prevent duplicate live-class sessions
    const duplicate = db.prepare(`
      SELECT id, session_code FROM live_classes
      WHERE LOWER(title) = LOWER(?) AND subject_id = ? AND semester = ? AND UPPER(section) = UPPER(?) AND status IN ('live', 'scheduled')
    `).get(cleanTitle, subjectId, cleanSem, cleanSection);

    if (duplicate) {
      return res.status(409).json({
        error: `An active/scheduled live class "${cleanTitle}" (${duplicate.session_code}) already exists for this subject and section.`,
      });
    }

    const staffRow = req.user.staffId
      ? db.prepare('SELECT * FROM staff WHERE id = ?').get(req.user.staffId)
      : db.prepare('SELECT * FROM staff LIMIT 1').get();

    let fileName = null;
    let filePath = null;
    let fileType = 'slides';
    let slides = [];

    if (req.file) {
      slides = await extractSlidesFromFile(req.file.path, req.file.originalname, cleanTitle);
      const stored = await storeUploadedFile(req.file.path, 'presentations', req.file.originalname);
      fileName = stored.fileName;
      filePath = stored.path;
      fileType = path.extname(req.file.originalname).replace('.', '').toLowerCase();
    } else {
      slides = [
        { slideNumber: 1, title: cleanTitle, bullets: ['Annamalai University — Department of CSE', `Instructor: ${staffRow.name}`, 'Live Interactive Session'] },
        { slideNumber: 2, title: 'Key Concepts & Discussion', bullets: ['Core architectural principles', 'Live synchronized slide deck'] },
        { slideNumber: 3, title: 'Summary & Q&A', bullets: ['Materials available after session ends'] },
      ];
    }

    const id = uuid();
    const sessionCode = `CSE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const isLive = startImmediately === true || startImmediately === 'true';

    db.prepare(`
      INSERT INTO live_classes (
        id, title, subject_id, staff_id, semester, section, file_name, file_path,
        file_type, total_slides, current_slide, slides_json, session_code, status, started_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)
    `).run(
      id, cleanTitle, subjectId, staffRow.id, cleanSem, cleanSection,
      fileName, filePath, fileType, slides.length, JSON.stringify(slides), sessionCode,
      isLive ? 'live' : 'scheduled', isLive ? new Date().toISOString() : null
    );

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'LIVE_CLASS_CREATED',
      entityType: 'live_class',
      entityId: id,
      details: `Created PPT live class "${cleanTitle}" (${sessionCode})`,
      ipAddress: req.ip,
    });

    const created = db.prepare(`
      SELECT lc.*, sub.code as subject_code, sub.name as subject_name, st.name as staff_name
      FROM live_classes lc
      JOIN subjects sub ON sub.id = lc.subject_id
      JOIN staff st ON st.id = lc.staff_id
      WHERE lc.id = ?
    `).get(id);
    res.status(201).json({ liveClass: { ...created, slides } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create live class', details: err.message });
  }
}

function startLiveClass(req, res) {
  const { id } = req.params;
  db.prepare(`UPDATE live_classes SET status = 'live', ended_at = NULL, started_at = COALESCE(started_at, datetime('now')) WHERE id = ?`).run(id);
  const io = req.app.get('io');
  if (io) {
    io.to(`live:${id}`).emit('class-status-changed', { liveClassId: id, status: 'live' });
    io.emit('activity-updated', { liveClassId: id });
  }
  res.json({ message: 'Live class session started', status: 'live' });
}

function deleteLiveClass(req, res) {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM live_classes WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Live class not found' });

    db.prepare('DELETE FROM live_class_activities WHERE live_class_id = ?').run(id);
    db.prepare('DELETE FROM live_class_participants WHERE live_class_id = ?').run(id);
    db.prepare('DELETE FROM live_classes WHERE id = ?').run(id);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'LIVE_CLASS_DELETED',
      entityType: 'live_class',
      entityId: id,
      details: `Deleted live class "${existing.title}" (${existing.session_code})`,
      ipAddress: req.ip,
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`live:${id}`).emit('class-status-changed', { liveClassId: id, status: 'ended' });
      io.emit('activity-updated', { liveClassId: id });
    }

    res.json({ message: 'Live class deleted successfully', id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete live class', details: err.message });
  }
}

function endLiveClass(req, res) {
  const { id } = req.params;
  db.prepare(`UPDATE live_classes SET status = 'ended', ended_at = datetime('now') WHERE id = ?`).run(id);
  db.prepare(`UPDATE live_class_participants SET is_online = 0 WHERE live_class_id = ?`).run(id);
  const io = req.app.get('io');
  if (io) {
    io.to(`live:${id}`).emit('class-status-changed', { liveClassId: id, status: 'ended' });
    io.to(`live:${id}`).emit('participants-updated', { liveClassId: id, participants: fetchParticipantsWithStudentInfo(id) });
  }
  res.json({ message: 'Live class ended', status: 'ended' });
}

function changeSlide(req, res) {
  const { id } = req.params;
  const { slideNumber } = req.body;
  const lc = db.prepare('SELECT * FROM live_classes WHERE id = ?').get(id);
  if (!lc) return res.status(404).json({ error: 'Live class not found' });

  const clamped = Math.max(1, Math.min(Number(slideNumber), lc.total_slides || 1));
  db.prepare('UPDATE live_classes SET current_slide = ? WHERE id = ?').run(clamped, id);

  const io = req.app.get('io');
  if (io) {
    io.to(`live:${id}`).emit('slide-changed', { liveClassId: id, currentSlide: clamped });
  }
  res.json({ currentSlide: clamped });
}

function joinOrResumeLiveClass(req, res) {
  const { id } = req.params;
  const lc = getLiveClassDetails(id);
  if (!lc) return res.status(404).json({ error: 'Live class not found' });

  let participantState = null;
  if (req.user.role === 'student' && req.user.studentId) {
    const existing = db.prepare('SELECT * FROM live_class_participants WHERE live_class_id = ? AND student_id = ?')
      .get(id, req.user.studentId);

    // Viewing ended slides does not mutate live session participation
    if (lc.status === 'ended') {
      return res.json({
        liveClass: serializeLiveClass(lc),
        participantState: existing || null,
      });
    }

    if (existing) {
      // If student exited on 3rd attempt (rejoin_locked = 1) or Staff approved exit, block direct rejoin
      if (existing.rejoin_locked === 1 && lc.status === 'live') {
        return res.status(403).json({
          error:
            existing.rejoin_status === 'pending'
              ? 'Your rejoin request is pending Staff approval.'
              : existing.rejoin_status === 'rejected'
              ? 'Your rejoin request was rejected by Staff. Request rejoin approval again or wait for the next session.'
              : 'You exited 3 times and cannot rejoin directly. Request Staff approval to rejoin.',
          participantState: existing,
        });
      }
      if (existing.exit_status === 'approved' && lc.status === 'live') {
        return res.status(403).json({
          error: 'One-time join limit reached: Staff has already approved your exit from this live class.',
          participantState: existing,
        });
      }
      db.prepare(`
        UPDATE live_class_participants
        SET join_status = 'approved',
            is_online = CASE WHEN exit_status = 'approved' THEN 0 ELSE 1 END,
            is_minimized = 0,
            last_active_at = datetime('now')
        WHERE id = ?
      `).run(existing.id);
      participantState = db.prepare('SELECT * FROM live_class_participants WHERE id = ?').get(existing.id);
    } else {
      const pid = uuid();
      db.prepare(`
        INSERT INTO live_class_participants (
          id, live_class_id, student_id, last_viewed_slide, is_minimized, is_online,
          join_status, exit_status, exit_attempts, join_count
        )
        VALUES (?, ?, ?, ?, 0, 1, 'approved', 'none', 0, 1)
      `).run(pid, id, req.user.studentId, lc.current_slide || 1);
      participantState = db.prepare('SELECT * FROM live_class_participants WHERE id = ?').get(pid);

      recordLiveClassActivity({
        liveClassId: id,
        studentId: req.user.studentId,
        activityType: 'JOINED',
        details: `Joined "${lc.title}" (${lc.session_code})`,
      });
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`live:${id}`).emit('participants-updated', {
        liveClassId: id,
        participants: fetchParticipantsWithStudentInfo(id),
        activities: fetchClassActivities(id),
      });
      io.emit('activity-updated', { liveClassId: id });
    }
  }

  res.json({
    liveClass: serializeLiveClass(lc),
    participantState,
  });
}

function reviewJoinRequest(req, res) {
  const { id } = req.params;
  const { participantId, decision } = req.body;
  if (!participantId || !['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ error: 'participantId and decision (approved or rejected) are required' });
  }

  const lc = getLiveClassDetails(id);
  if (!lc) return res.status(404).json({ error: 'Live class not found' });

  const participant = db.prepare('SELECT * FROM live_class_participants WHERE id = ? AND live_class_id = ?')
    .get(participantId, id);
  if (!participant) {
    return res.status(404).json({ error: 'Participant record not found' });
  }

  if (decision === 'approved') {
    db.prepare(`
      UPDATE live_class_participants
      SET join_status = 'approved',
          is_online = 1,
          is_minimized = 0,
          exit_status = 'none',
          rejoin_locked = 0,
          rejoin_status = 'none',
          join_reviewed_by = ?,
          join_reviewed_at = datetime('now'),
          joined_at = datetime('now'),
          last_active_at = datetime('now')
      WHERE id = ?
    `).run(req.user.id, participantId);
  } else {
    db.prepare(`
      UPDATE live_class_participants
      SET join_status = 'rejected',
          is_online = 0,
          join_reviewed_by = ?,
          join_reviewed_at = datetime('now')
      WHERE id = ?
    `).run(req.user.id, participantId);
  }

  const stu = db.prepare('SELECT register_no, name FROM students WHERE id = ?').get(participant.student_id);
  recordLiveClassActivity({
    liveClassId: id,
    studentId: participant.student_id,
    activityType: decision === 'approved' ? 'JOINED' : 'JOIN_REJECTED',
    details: decision === 'approved'
      ? `Staff approved join request — joined "${lc.title}" (${lc.session_code}) automatically`
      : `Staff rejected join request for "${lc.title}"`,
  });

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: decision === 'approved' ? 'LIVE_CLASS_JOIN_APPROVED' : 'LIVE_CLASS_JOIN_REJECTED',
    entityType: 'live_class',
    entityId: id,
    details: `${decision.toUpperCase()} join request for ${stu?.register_no || participant.student_id}`,
    ipAddress: req.ip,
  });

  const updatedRow = db.prepare('SELECT * FROM live_class_participants WHERE id = ?').get(participantId);
  const io = req.app.get('io');
  if (io) {
    const payload = {
      liveClassId: id,
      studentId: participant.student_id,
      decision,
      participantState: updatedRow,
      liveClass: decision === 'approved' ? serializeLiveClass(lc) : null,
    };
    io.to(`live:${id}`).emit('join-decision', payload);
    io.emit('join-decision', payload);
    io.to(`live:${id}`).emit('participants-updated', {
      liveClassId: id,
      participants: fetchParticipantsWithStudentInfo(id),
      activities: fetchClassActivities(id),
    });
    io.emit('activity-updated', { liveClassId: id });
  }

  res.json({
    message: decision === 'approved'
      ? `Approved join request for ${stu?.name || 'student'} — joining class automatically.`
      : `Rejected join request for ${stu?.name || 'student'}.`,
    participantState: updatedRow,
  });
}

function updateParticipantState(req, res) {
  if (req.user.role !== 'student' || !req.user.studentId) {
    return res.json({ ok: true });
  }
  const { id } = req.params;
  const { lastViewedSlide, isMinimized } = req.body;

  const existing = db.prepare('SELECT * FROM live_class_participants WHERE live_class_id = ? AND student_id = ?')
    .get(id, req.user.studentId);
  if (!existing) return res.status(404).json({ error: 'Participant record not found' });

  // Closing or minimizing the viewer preserves the session and NEVER marks the student as exited.
  db.prepare(`
    UPDATE live_class_participants
    SET last_viewed_slide = COALESCE(?, last_viewed_slide),
        is_minimized = COALESCE(?, is_minimized),
        last_active_at = datetime('now')
    WHERE id = ?
  `).run(
    lastViewedSlide !== undefined ? Number(lastViewedSlide) : null,
    isMinimized !== undefined ? (isMinimized ? 1 : 0) : null,
    existing.id
  );

  const io = req.app.get('io');
  if (io) {
    io.to(`live:${id}`).emit('participants-updated', {
      liveClassId: id,
      participants: fetchParticipantsWithStudentInfo(id),
    });
  }

  res.json({
    message: 'Session state preserved',
    participantState: db.prepare('SELECT * FROM live_class_participants WHERE id = ?').get(existing.id),
  });
}

function requestExitLiveClass(req, res) {
  if (req.user.role !== 'student' || !req.user.studentId) {
    return res.status(403).json({ error: 'Only students can request live class exit approval' });
  }

  const { id } = req.params;
  const { reason = '' } = req.body || {};

  const existing = db.prepare('SELECT * FROM live_class_participants WHERE live_class_id = ? AND student_id = ?')
    .get(id, req.user.studentId);
  if (!existing) {
    return res.status(404).json({ error: 'Join the class first before requesting exit approval' });
  }

  if (existing.exit_status === 'approved') {
    return res.json({ message: 'Your exit has already been approved by Staff', participantState: existing });
  }

  if (existing.exit_status === 'pending') {
    return res.status(400).json({
      error: 'An exit request is already pending Staff approval.',
      participantState: existing,
    });
  }

  const currentAttempts = Number(existing.exit_attempts || 0);
  if (currentAttempts >= 2) {
    return res.status(403).json({
      error: 'Maximum of 2 exit request attempts reached. You must remain in class until Staff ends the session.',
      participantState: existing,
    });
  }

  const nextAttempt = currentAttempts + 1;
  const cleanReason = String(reason).trim() || `Requested permission to exit class (Attempt ${nextAttempt}/2)`;

  db.prepare(`
    UPDATE live_class_participants
    SET exit_status = 'pending',
        exit_reason = ?,
        exit_attempts = ?,
        exit_requested_at = datetime('now'),
        last_active_at = datetime('now')
    WHERE id = ?
  `).run(cleanReason, nextAttempt, existing.id);

  const updated = db.prepare('SELECT * FROM live_class_participants WHERE id = ?').get(existing.id);

  recordLiveClassActivity({
    liveClassId: id,
    studentId: req.user.studentId,
    activityType: 'EXIT_REQUESTED',
    details: cleanReason,
    attemptNumber: nextAttempt,
  });

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'LIVE_CLASS_EXIT_REQUESTED',
    entityType: 'live_class',
    entityId: id,
    details: `Student requested exit approval (Attempt ${nextAttempt}/2)${reason ? `: ${reason}` : ''}`,
    ipAddress: req.ip,
  });

  const io = req.app.get('io');
  if (io) {
    io.to(`live:${id}`).emit('participants-updated', {
      liveClassId: id,
      participants: fetchParticipantsWithStudentInfo(id),
      activities: fetchClassActivities(id),
    });
    io.emit('activity-updated', { liveClassId: id });
  }

  res.json({
    message: `Exit request (Attempt ${nextAttempt} of 2) sent to Staff for approval`,
    participantState: updated,
  });
}

function reviewExitRequest(req, res) {
  const { id } = req.params;
  const { participantId, decision } = req.body;
  if (!participantId || !['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ error: 'participantId and decision (approved or rejected) are required' });
  }

  const participant = db.prepare('SELECT * FROM live_class_participants WHERE id = ? AND live_class_id = ?')
    .get(participantId, id);
  if (!participant) {
    return res.status(404).json({ error: 'Participant record not found' });
  }

  if (decision === 'approved') {
    db.prepare(`
      UPDATE live_class_participants
      SET exit_status = 'approved',
          is_online = 0,
          is_minimized = 0,
          exit_reviewed_by = ?,
          exit_reviewed_at = datetime('now'),
          exited_at = datetime('now')
      WHERE id = ?
    `).run(req.user.id, participantId);
  } else {
    db.prepare(`
      UPDATE live_class_participants
      SET exit_status = 'rejected',
          is_online = 1,
          exit_reviewed_by = ?,
          exit_reviewed_at = datetime('now')
      WHERE id = ?
    `).run(req.user.id, participantId);
  }

  const stu = db.prepare('SELECT register_no, name FROM students WHERE id = ?').get(participant.student_id);
  recordLiveClassActivity({
    liveClassId: id,
    studentId: participant.student_id,
    activityType: decision === 'approved' ? 'EXIT_APPROVED' : 'EXIT_REJECTED',
    details: `${decision === 'approved' ? 'Staff approved exit' : 'Staff rejected exit'} (Attempt ${participant.exit_attempts || 1}/2)`,
    attemptNumber: participant.exit_attempts || 1,
  });

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: decision === 'approved' ? 'LIVE_CLASS_EXIT_APPROVED' : 'LIVE_CLASS_EXIT_REJECTED',
    entityType: 'live_class',
    entityId: id,
    details: `${decision.toUpperCase()} exit request for ${stu?.register_no || participant.student_id}`,
    ipAddress: req.ip,
  });

  const updatedParticipants = fetchParticipantsWithStudentInfo(id);
  const updatedActivities = fetchClassActivities(id);
  const updatedRow = db.prepare('SELECT * FROM live_class_participants WHERE id = ?').get(participantId);

  const io = req.app.get('io');
  if (io) {
    io.to(`live:${id}`).emit('exit-decision', {
      liveClassId: id,
      studentId: participant.student_id,
      decision,
      participantState: updatedRow,
    });
    io.to(`live:${id}`).emit('participants-updated', {
      liveClassId: id,
      participants: updatedParticipants,
      activities: updatedActivities,
    });
    io.emit('activity-updated', { liveClassId: id });
  }

  res.json({
    message: decision === 'approved'
      ? `Approved exit for ${stu?.name || 'student'}`
      : `Rejected exit request — ${stu?.name || 'student'} remains in active class`,
    participantState: updatedRow,
  });
}

function recordExitAttempt(req, res) {
  if (req.user.role !== 'student' || !req.user.studentId) {
    return res.status(403).json({ error: 'Only students can record live class exit attempts' });
  }

  const { id } = req.params;
  const { type = 'exit_fullscreen' } = req.body || {};
  const actionLabel = type === 'minimize' ? 'Minimize' : 'Exit Fullscreen';

  const existing = db.prepare('SELECT * FROM live_class_participants WHERE live_class_id = ? AND student_id = ?')
    .get(id, req.user.studentId);
  if (!existing) {
    return res.status(404).json({ error: 'Participant record not found' });
  }

  const nextAttempt = Number(existing.exit_attempts || 0) + 1;
  const isLocked = nextAttempt >= 3;

  if (isLocked) {
    db.prepare(`
      UPDATE live_class_participants
      SET exit_attempts = ?,
          exit_status = 'locked',
          rejoin_locked = 1,
          rejoin_status = CASE WHEN rejoin_status = 'pending' THEN 'pending' ELSE 'locked' END,
          is_online = 0,
          is_minimized = 0,
          exited_at = datetime('now'),
          last_active_at = datetime('now')
      WHERE id = ?
    `).run(nextAttempt, existing.id);
  } else {
    db.prepare(`
      UPDATE live_class_participants
      SET exit_attempts = ?,
          exit_status = ?,
          is_online = 1,
          is_minimized = 0,
          last_active_at = datetime('now')
      WHERE id = ?
    `).run(nextAttempt, nextAttempt === 1 ? 'warning_1' : 'warning_2', existing.id);
  }

  const updated = db.prepare('SELECT * FROM live_class_participants WHERE id = ?').get(existing.id);

  recordLiveClassActivity({
    liveClassId: id,
    studentId: req.user.studentId,
    activityType: isLocked
      ? 'EXIT_LOCKED'
      : type === 'minimize'
      ? `MINIMIZE_ATTEMPT_${nextAttempt}`
      : `EXIT_ATTEMPT_${nextAttempt}`,
    details: isLocked
      ? `3rd ${actionLabel.toLowerCase()} attempt — direct rejoin locked until Staff approves`
      : nextAttempt === 1
      ? `1st ${actionLabel.toLowerCase()} attempt — warning popup shown (kept in active class)`
      : `2nd ${actionLabel.toLowerCase()} attempt — final warning popup shown (kept in active class)`,
    attemptNumber: nextAttempt,
  });

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: isLocked ? 'LIVE_CLASS_EXIT_LOCKED' : 'LIVE_CLASS_EXIT_WARNING',
    entityType: 'live_class',
    entityId: id,
    details: `Student ${actionLabel} attempt #${nextAttempt}${isLocked ? ' (rejoin locked)' : ''}`,
    ipAddress: req.ip,
  });

  const io = req.app.get('io');
  if (io) {
    io.to(`live:${id}`).emit('participants-updated', {
      liveClassId: id,
      participants: fetchParticipantsWithStudentInfo(id),
      activities: fetchClassActivities(id),
    });
    io.emit('activity-updated', { liveClassId: id });
  }

  const warningType = isLocked ? 'locked' : nextAttempt === 1 ? 'warning' : 'final_warning';
  const message = isLocked
    ? `3rd ${actionLabel} Attempt Recorded: Direct rejoining is now blocked. Please request Staff rejoin approval.`
    : nextAttempt === 1
    ? `Warning (Attempt 1 of 2): ${actionLabel} is not permitted. You remain in the active class — please stay in fullscreen mode.`
    : `Final Warning (Attempt 2 of 2): One more exit or minimize attempt (3rd) will lock you out until Staff approves rejoin.`;

  res.json({
    attempt: nextAttempt,
    locked: isLocked,
    warningType,
    message,
    participantState: updated,
  });
}

function requestRejoinLiveClass(req, res) {
  if (req.user.role !== 'student' || !req.user.studentId) {
    return res.status(403).json({ error: 'Only students can request rejoin approval' });
  }

  const { id } = req.params;
  const { reason = '' } = req.body || {};
  const existing = db.prepare('SELECT * FROM live_class_participants WHERE live_class_id = ? AND student_id = ?')
    .get(id, req.user.studentId);
  if (!existing) {
    return res.status(404).json({ error: 'Participant record not found' });
  }
  if (!existing.rejoin_locked) {
    return res.json({ message: 'You can join the class directly without rejoin approval.', participantState: existing });
  }
  if (existing.rejoin_status === 'pending') {
    return res.status(400).json({ error: 'Rejoin approval request is already pending Staff review.', participantState: existing });
  }

  const cleanReason = String(reason).trim() || 'Requesting Staff approval to rejoin live class after 3rd exit';
  db.prepare(`
    UPDATE live_class_participants
    SET rejoin_status = 'pending',
        rejoin_reason = ?,
        rejoin_requested_at = datetime('now'),
        last_active_at = datetime('now')
    WHERE id = ?
  `).run(cleanReason, existing.id);

  const updated = db.prepare('SELECT * FROM live_class_participants WHERE id = ?').get(existing.id);

  recordLiveClassActivity({
    liveClassId: id,
    studentId: req.user.studentId,
    activityType: 'REJOIN_REQUESTED',
    details: cleanReason,
    attemptNumber: existing.exit_attempts || 3,
  });

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'LIVE_CLASS_REJOIN_REQUESTED',
    entityType: 'live_class',
    entityId: id,
    details: cleanReason,
    ipAddress: req.ip,
  });

  const io = req.app.get('io');
  if (io) {
    io.to(`live:${id}`).emit('participants-updated', {
      liveClassId: id,
      participants: fetchParticipantsWithStudentInfo(id),
      activities: fetchClassActivities(id),
    });
    io.emit('activity-updated', { liveClassId: id });
  }

  res.json({ message: 'Rejoin request sent to Staff. Waiting for approval.', participantState: updated });
}

function reviewRejoinRequest(req, res) {
  const { id } = req.params;
  const { participantId, decision } = req.body;
  if (!participantId || !['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ error: 'participantId and decision (approved or rejected) are required' });
  }

  const participant = db.prepare('SELECT * FROM live_class_participants WHERE id = ? AND live_class_id = ?')
    .get(participantId, id);
  if (!participant) {
    return res.status(404).json({ error: 'Participant record not found' });
  }

  if (decision === 'approved') {
    db.prepare(`
      UPDATE live_class_participants
      SET join_status = 'approved',
          is_online = 1,
          rejoin_status = 'approved',
          rejoin_locked = 0,
          exit_attempts = 0,
          exit_status = 'none',
          rejoin_reviewed_by = ?,
          rejoin_reviewed_at = datetime('now'),
          last_active_at = datetime('now')
      WHERE id = ?
    `).run(req.user.id, participantId);
  } else {
    db.prepare(`
      UPDATE live_class_participants
      SET rejoin_status = 'rejected',
          rejoin_locked = 1,
          rejoin_reviewed_by = ?,
          rejoin_reviewed_at = datetime('now')
      WHERE id = ?
    `).run(req.user.id, participantId);
  }

  const lc = getLiveClassDetails(id);
  const stu = db.prepare('SELECT register_no, name FROM students WHERE id = ?').get(participant.student_id);
  recordLiveClassActivity({
    liveClassId: id,
    studentId: participant.student_id,
    activityType: decision === 'approved' ? 'REJOIN_APPROVED' : 'REJOIN_REJECTED',
    details: decision === 'approved'
      ? `Staff approved rejoin request — student joined class automatically`
      : `Staff rejected rejoin request — student remains locked out`,
  });

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: decision === 'approved' ? 'LIVE_CLASS_REJOIN_APPROVED' : 'LIVE_CLASS_REJOIN_REJECTED',
    entityType: 'live_class',
    entityId: id,
    details: `${decision.toUpperCase()} rejoin request for ${stu?.register_no || participant.student_id}`,
    ipAddress: req.ip,
  });

  const updatedRow = db.prepare('SELECT * FROM live_class_participants WHERE id = ?').get(participantId);
  const io = req.app.get('io');
  if (io) {
    const payload = {
      liveClassId: id,
      studentId: participant.student_id,
      decision,
      participantState: updatedRow,
      liveClass: decision === 'approved' && lc ? serializeLiveClass(lc) : null,
    };
    io.to(`live:${id}`).emit('rejoin-decision', payload);
    io.emit('rejoin-decision', payload);
    io.to(`live:${id}`).emit('participants-updated', {
      liveClassId: id,
      participants: fetchParticipantsWithStudentInfo(id),
      activities: fetchClassActivities(id),
    });
    io.emit('activity-updated', { liveClassId: id });
  }

  res.json({
    message: decision === 'approved'
      ? `Approved rejoin for ${stu?.name || 'student'}. They can now join the live class again.`
      : `Rejected rejoin request for ${stu?.name || 'student'}.`,
    participantState: updatedRow,
  });
}

function getLiveClassParticipants(req, res) {
  const { id } = req.params;
  res.json({
    participants: fetchParticipantsWithStudentInfo(id),
    activities: fetchClassActivities(id),
  });
}

function getLiveClassActivityFeed(req, res) {
  const activities = db.prepare(`
    SELECT lca.*, lc.title as class_title, lc.session_code, sub.code as subject_code
    FROM live_class_activities lca
    JOIN live_classes lc ON lc.id = lca.live_class_id
    JOIN subjects sub ON sub.id = lc.subject_id
    ORDER BY lca.created_at DESC
    LIMIT 60
  `).all();

  const pendingRequests = db.prepare(`
    SELECT lcp.*, stu.register_no, stu.roll_no, stu.name,
           lc.title as class_title, lc.session_code, sub.code as subject_code
    FROM live_class_participants lcp
    JOIN students stu ON stu.id = lcp.student_id
    JOIN live_classes lc ON lc.id = lcp.live_class_id
    JOIN subjects sub ON sub.id = lc.subject_id
    WHERE lcp.exit_status = 'pending' AND lc.status = 'live'
    ORDER BY lcp.exit_requested_at DESC
  `).all();

  const pendingJoinRequests = db.prepare(`
    SELECT lcp.*, stu.register_no, stu.roll_no, stu.name,
           lc.title as class_title, lc.session_code, sub.code as subject_code
    FROM live_class_participants lcp
    JOIN students stu ON stu.id = lcp.student_id
    JOIN live_classes lc ON lc.id = lcp.live_class_id
    JOIN subjects sub ON sub.id = lc.subject_id
    WHERE lcp.join_status = 'pending' AND lc.status = 'live'
    ORDER BY lcp.join_requested_at DESC
  `).all();

  const pendingRejoinRequests = db.prepare(`
    SELECT lcp.*, stu.register_no, stu.roll_no, stu.name,
           lc.title as class_title, lc.session_code, sub.code as subject_code
    FROM live_class_participants lcp
    JOIN students stu ON stu.id = lcp.student_id
    JOIN live_classes lc ON lc.id = lcp.live_class_id
    JOIN subjects sub ON sub.id = lc.subject_id
    WHERE lcp.rejoin_status = 'pending' AND lc.status = 'live'
    ORDER BY lcp.rejoin_requested_at DESC
  `).all();

  const studentMonitor = db.prepare(`
    SELECT lcp.*, stu.register_no, stu.roll_no, stu.name,
           lc.title as class_title, lc.session_code, lc.status as class_status, sub.code as subject_code
    FROM live_class_participants lcp
    JOIN students stu ON stu.id = lcp.student_id
    JOIN live_classes lc ON lc.id = lcp.live_class_id
    JOIN subjects sub ON sub.id = lc.subject_id
    ORDER BY lcp.last_active_at DESC
    LIMIT 40
  `).all();

  const stats = db.prepare(`
    SELECT
      SUM(CASE WHEN join_status = 'approved' THEN 1 ELSE 0 END) as totalJoins,
      SUM(CASE WHEN join_status = 'pending' THEN 1 ELSE 0 END) as pendingJoins,
      SUM(CASE WHEN exit_status = 'pending' THEN 1 ELSE 0 END) as pendingExits,
      SUM(CASE WHEN exit_status = 'approved' THEN 1 ELSE 0 END) as approvedExits,
      SUM(CASE WHEN exit_status = 'rejected' THEN 1 ELSE 0 END) as rejectedExits,
      SUM(CASE WHEN rejoin_status = 'pending' THEN 1 ELSE 0 END) as pendingRejoins,
      SUM(CASE WHEN rejoin_locked = 1 THEN 1 ELSE 0 END) as lockedStudents
    FROM live_class_participants
  `).get();

  res.json({ activities, pendingJoinRequests, pendingRequests, pendingRejoinRequests, studentMonitor, stats });
}

module.exports = {
  listLiveClasses,
  createLiveClass,
  startLiveClass,
  endLiveClass,
  deleteLiveClass,
  changeSlide,
  joinOrResumeLiveClass,
  reviewJoinRequest,
  updateParticipantState,
  recordExitAttempt,
  requestRejoinLiveClass,
  reviewRejoinRequest,
  requestExitLiveClass,
  reviewExitRequest,
  getLiveClassParticipants,
  getLiveClassActivityFeed,
};
