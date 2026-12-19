const crypto = require('crypto');
const fs = require('fs');
const QRCode = require('qrcode');
const { db, uuid } = require('../config/db');
const {
  pullFromSupabaseToSqlite,
  upsertRowsNow,
  deleteRowNow,
  pullAttendanceSessionFromSupabase,
} = require('../config/supabaseSync');
const { validateGeofence } = require('../utils/geoUtils');
const { logAudit } = require('../utils/auditLogger');
const { parseExcelBufferOrFile, buildExcelBuffer, normalizeHeaderKey } = require('../utils/excelUtils');

async function findWithServerlessSync(findFn, lookupOpts = null) {
  let result = findFn();
  if (!result && (process.env.VERCEL || process.env.VERCEL_ENV || process.env.DB_MODE === 'supabase')) {
    if (lookupOpts) {
      await pullAttendanceSessionFromSupabase(lookupOpts).catch(() => {});
      result = findFn();
    }
    if (!result) {
      await pullFromSupabaseToSqlite().catch(() => {});
      result = findFn();
    }
  }
  return result;
}

function formatHallLabel(session) {
  const custom = String(session.custom_room_name || '').trim();
  if (custom) return custom;
  return `${session.classroom_name} (${session.room_code})`;
}

async function createAttendanceSession(req, res) {
  try {
    const {
      subjectId, classroomId, customRoomName = '', semester = 3, section = 'A',
      sessionDate = new Date().toISOString().slice(0, 10),
      periodNumber = 1, pinExpiryMinutes = 15,
      sessionType = 'Lecture / Theory', geofenceEnabled = true,
      geofenceRadius, customLat, customLng, requireQr = false,
    } = req.body;

    if (!subjectId) {
      return res.status(400).json({ error: 'Subject is required' });
    }

    const trimmedRoom = String(customRoomName || '').trim();
    const isStandardRoom = !classroomId || classroomId === 'standard';
    let classroom = isStandardRoom
      ? null
      : db.prepare('SELECT * FROM classrooms WHERE id = ?').get(classroomId);
    if (!classroom && trimmedRoom) {
      classroom = db.prepare(`
        SELECT * FROM classrooms
        WHERE UPPER(room_code) = UPPER(?) OR UPPER(name) = UPPER(?)
        LIMIT 1
      `).get(trimmedRoom, trimmedRoom);
    }
    if (!classroom) {
      classroom = db.prepare('SELECT * FROM classrooms ORDER BY name ASC LIMIT 1').get();
    }
    if (!classroom) return res.status(404).json({ error: 'Classroom not found' });

    const dept = db.prepare('SELECT campus_lat, campus_lng, default_geofence_radius FROM departments LIMIT 1').get();

    const staffRow = req.user.staffId
      ? db.prepare('SELECT * FROM staff WHERE id = ?').get(req.user.staffId)
      : db.prepare('SELECT * FROM staff LIMIT 1').get();

    const id = uuid();
    const pinCode = String(Math.floor(1000 + Math.random() * 9000));
    const pinExpiresAt = new Date(Date.now() + Number(pinExpiryMinutes) * 60 * 1000).toISOString();
    const qrToken = `AU-CSE-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const defaultLat = isStandardRoom && !trimmedRoom ? (dept?.campus_lat ?? classroom.latitude) : classroom.latitude;
    const defaultLng = isStandardRoom && !trimmedRoom ? (dept?.campus_lng ?? classroom.longitude) : classroom.longitude;
    const lat = customLat !== undefined && customLat !== '' ? Number(customLat) : Number(defaultLat);
    const lng = customLng !== undefined && customLng !== '' ? Number(customLng) : Number(defaultLng);
    const parsedRadius = geofenceRadius !== undefined && geofenceRadius !== '' ? Number(geofenceRadius) : (classroom.geofence_radius || dept?.default_geofence_radius || 120);
    const isGeofenceEnabled = !(geofenceEnabled === false || geofenceEnabled === 'false');

    if (isGeofenceEnabled) {
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
        return res.status(400).json({ error: 'Valid classroom Latitude and Longitude coordinates are required when Location Verification is enabled.' });
      }
      if (!Number.isFinite(parsedRadius) || parsedRadius < 1) {
        return res.status(400).json({ error: 'Geofence radius must be at least 1 meter.' });
      }
    }

    const radius = isGeofenceEnabled ? parsedRadius : 50000;

    db.prepare(`
      INSERT INTO attendance_sessions (
        id, subject_id, staff_id, classroom_id, custom_room_name, semester, section, session_date,
        period_number, pin_code, pin_expires_at, qr_token, require_qr,
        latitude, longitude, geofence_radius, status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `).run(
      id, subjectId, staffRow.id, classroom.id, trimmedRoom || null, Number(semester), section.toUpperCase(),
      sessionDate, Number(periodNumber), pinCode, pinExpiresAt, qrToken, requireQr ? 1 : 0,
      lat, lng, radius
    );

    const rawSession = db.prepare('SELECT * FROM attendance_sessions WHERE id = ?').get(id);
    const syncRes = await upsertRowsNow('attendance_sessions', [rawSession]);
    if (syncRes?.error) {
      db.prepare('DELETE FROM attendance_sessions WHERE id = ?').run(id);
      return res.status(502).json({ error: `Could not persist attendance session to cloud database: ${syncRes.error}` });
    }

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'ATTENDANCE_SESSION_CREATED',
      entityType: 'attendance_session',
      entityId: id,
      details: `Started ${sessionType} session Sem ${semester}-${section}, Period ${periodNumber}, Room ${trimmedRoom || classroom.room_code}, Radius ${radius}m`,
      ipAddress: req.ip,
    });

    const session = db.prepare(`
      SELECT ats.*, sub.code as subject_code, sub.name as subject_name,
             COALESCE(NULLIF(TRIM(ats.custom_room_name), ''), cls.room_code) as room_code,
             COALESCE(NULLIF(TRIM(ats.custom_room_name), ''), cls.name) as classroom_name,
             st.name as staff_name
      FROM attendance_sessions ats
      JOIN subjects sub ON sub.id = ats.subject_id
      JOIN classrooms cls ON cls.id = ats.classroom_id
      JOIN staff st ON st.id = ats.staff_id
      WHERE ats.id = ?
    `).get(id);

    const qrDataUrl = await QRCode.toDataURL(session.qr_token || session.id);

    res.status(201).json({ session: { ...session, qrDataUrl } });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create attendance session', details: err.message });
  }
}

function resolveSessionTimeLabel(session) {
  const tt = db.prepare(`
    SELECT start_time, end_time FROM timetable
    WHERE semester = ? AND UPPER(section) = UPPER(?) AND subject_id = ? AND period_number = ?
    LIMIT 1
  `).get(session.semester, session.section, session.subject_id, session.period_number);

  if (tt) {
    return `Period ${session.period_number} (${tt.start_time} - ${tt.end_time})`;
  }
  const startedTime = session.started_at ? new Date(session.started_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '';
  return startedTime ? `Period ${session.period_number} (${startedTime})` : `Period ${session.period_number}`;
}

async function lookupSessionByPin(req, res) {
  try {
    if (req.user.role !== 'student' || !req.user.profile) {
      return res.status(403).json({ error: 'Student profile required' });
    }
    const pin = String(req.query.pin || '').trim();
    const qr = String(req.query.qr || '').trim();
    if (!pin && !qr) {
      return res.status(400).json({ error: 'PIN or QR token is required' });
    }

    const findSession = () => (pin
      ? db.prepare(`
          SELECT ats.*, sub.code as subject_code, sub.name as subject_name,
                 COALESCE(NULLIF(TRIM(ats.custom_room_name), ''), cls.room_code) as room_code,
                 COALESCE(NULLIF(TRIM(ats.custom_room_name), ''), cls.name) as classroom_name,
                 st.name as staff_name
          FROM attendance_sessions ats
          JOIN subjects sub ON sub.id = ats.subject_id
          JOIN classrooms cls ON cls.id = ats.classroom_id
          JOIN staff st ON st.id = ats.staff_id
          WHERE ats.pin_code = ? AND ats.status = 'active'
            AND ats.semester = ? AND UPPER(ats.section) = UPPER(?)
          ORDER BY ats.started_at DESC
          LIMIT 1
        `).get(pin, req.user.profile.semester, req.user.profile.section)
      : db.prepare(`
          SELECT ats.*, sub.code as subject_code, sub.name as subject_name,
                 COALESCE(NULLIF(TRIM(ats.custom_room_name), ''), cls.room_code) as room_code,
                 COALESCE(NULLIF(TRIM(ats.custom_room_name), ''), cls.name) as classroom_name,
                 st.name as staff_name
          FROM attendance_sessions ats
          JOIN subjects sub ON sub.id = ats.subject_id
          JOIN classrooms cls ON cls.id = ats.classroom_id
          JOIN staff st ON st.id = ats.staff_id
          WHERE UPPER(ats.qr_token) = UPPER(?) AND ats.status = 'active'
            AND ats.semester = ? AND UPPER(ats.section) = UPPER(?)
          ORDER BY ats.started_at DESC
          LIMIT 1
        `).get(qr, req.user.profile.semester, req.user.profile.section));

    const session = await findWithServerlessSync(findSession, {
      pinCode: pin || undefined,
      qrToken: qr || undefined,
      semester: req.user.profile.semester,
      section: req.user.profile.section,
    });

    if (!session) {
      return res.status(404).json({
        error: pin ? 'No active attendance session matches this PIN' : 'No active attendance session matches this QR code',
      });
    }

    if (new Date() > new Date(session.pin_expires_at)) {
      return res.status(400).json({ error: 'This attendance PIN has expired' });
    }

    const myRecord = db.prepare('SELECT * FROM attendance_records WHERE session_id = ? AND student_id = ?')
      .get(session.id, req.user.studentId);

    const { pin_code, qr_token, ...safeSession } = session;
    res.json({
      session: {
        ...safeSession,
        subject_label: `${session.subject_code} — ${session.subject_name}`,
        hall_label: formatHallLabel(session),
        time_label: resolveSessionTimeLabel(session),
        myRecord: myRecord || null,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to lookup session', details: err.message });
  }
}

async function listAttendanceSessions(req, res) {
  const { status = '', semester = '', section = '' } = req.query;
  let query = `
    SELECT ats.*, sub.code as subject_code, sub.name as subject_name,
           COALESCE(NULLIF(TRIM(ats.custom_room_name), ''), cls.room_code) as room_code,
           COALESCE(NULLIF(TRIM(ats.custom_room_name), ''), cls.name) as classroom_name,
           st.name as staff_name,
           (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = ats.id AND ar.status = 'Present') as present_count,
           (SELECT COUNT(*) FROM attendance_records ar WHERE ar.session_id = ats.id) as marked_count
    FROM attendance_sessions ats
    JOIN subjects sub ON sub.id = ats.subject_id
    JOIN classrooms cls ON cls.id = ats.classroom_id
    JOIN staff st ON st.id = ats.staff_id
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role === 'student' && req.user.profile) {
    query += ' AND ats.semester = ? AND UPPER(ats.section) = UPPER(?)';
    params.push(req.user.profile.semester, req.user.profile.section);
  } else {
    if (semester) {
      query += ' AND ats.semester = ?';
      params.push(Number(semester));
    }
    if (section) {
      query += ' AND UPPER(ats.section) = UPPER(?)';
      params.push(section);
    }
  }

  if (status) {
    query += ' AND ats.status = ?';
    params.push(status);
  }

  query += ' ORDER BY ats.started_at DESC LIMIT 50';
  const sessions = db.prepare(query).all(...params);

  // Hide PIN & QR from student responses!
  const sanitized = await Promise.all(sessions.map(async (s) => {
    if (req.user.role === 'student') {
      const myRecord = db.prepare('SELECT * FROM attendance_records WHERE session_id = ? AND student_id = ?')
        .get(s.id, req.user.studentId);
      const { pin_code, qr_token, ...safeSession } = s;
      return {
        ...safeSession,
        subject_label: `${s.subject_code} — ${s.subject_name}`,
        hall_label: formatHallLabel(s),
        time_label: resolveSessionTimeLabel(s),
        myRecord: myRecord || null,
      };
    }
    const qrDataUrl = await QRCode.toDataURL(s.qr_token || s.id);
    return { ...s, qrDataUrl };
  }));

  res.json({ sessions: sanitized });
}

async function closeAttendanceSession(req, res) {
  try {
    const { id } = req.params;
    const session = await findWithServerlessSync(
      () => db.prepare('SELECT * FROM attendance_sessions WHERE id = ?').get(id),
      { id }
    );
    if (!session) return res.status(404).json({ error: 'Session not found' });

    db.prepare(`UPDATE attendance_sessions SET status = 'closed', ended_at = datetime('now') WHERE id = ?`).run(id);

    // Auto-mark unmarked students in this semester/section as 'Not Present'
    const students = db.prepare('SELECT id FROM students WHERE semester = ? AND UPPER(section) = UPPER(?)')
      .all(session.semester, session.section);
    const insertAbsent = db.prepare(`
      INSERT OR IGNORE INTO attendance_records (id, session_id, student_id, status, location_verified, pin_verified, face_verified)
      VALUES (?, ?, ?, 'Not Present', 0, 0, 0)
    `);
    students.forEach((stu) => insertAbsent.run(uuid(), id, stu.id));

    const updatedSession = db.prepare('SELECT * FROM attendance_sessions WHERE id = ?').get(id);
    const updatedRecords = db.prepare('SELECT * FROM attendance_records WHERE session_id = ?').all(id);
    await upsertRowsNow('attendance_sessions', [updatedSession]);
    await upsertRowsNow('attendance_records', updatedRecords);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'ATTENDANCE_SESSION_CLOSED',
      entityType: 'attendance_session',
      entityId: id,
      details: 'Closed attendance session and finalized absent records',
      ipAddress: req.ip,
    });

    res.json({ message: 'Attendance session closed' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to close attendance session', details: err.message });
  }
}

async function deleteAttendanceSession(req, res) {
  try {
    const { id } = req.params;
    const session = await findWithServerlessSync(
      () => db.prepare('SELECT * FROM attendance_sessions WHERE id = ?').get(id),
      { id }
    );
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    db.prepare('DELETE FROM attendance_records WHERE session_id = ?').run(id);
    db.prepare('DELETE FROM attendance_sessions WHERE id = ?').run(id);
    await deleteRowNow('attendance_sessions', 'id', id);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'ATTENDANCE_SESSION_DELETED',
      entityType: 'attendance_session',
      entityId: id,
      details: `Deleted session Sem ${session.semester}-${session.section}, Date ${session.session_date}, Period ${session.period_number}`,
      ipAddress: req.ip,
    });

    res.json({ message: 'Attendance session deleted', id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete attendance session', details: err.message });
  }
}

async function markAttendance(req, res) {
  try {
    if (req.user.role !== 'student' || !req.user.studentId) {
      return res.status(403).json({ error: 'Only students can mark self-attendance' });
    }

    const {
      sessionId, latitude, longitude, pinCode, qrToken = '',
    } = req.body;

    const session = await findWithServerlessSync(
      () => db.prepare('SELECT * FROM attendance_sessions WHERE id = ?').get(sessionId),
      { id: sessionId }
    );
    if (!session) return res.status(404).json({ error: 'Attendance session not found' });
    if (session.status !== 'active') {
      return res.status(400).json({ error: 'This attendance session is closed' });
    }

    const student = db.prepare('SELECT * FROM students WHERE id = ?').get(req.user.studentId);
    if (student.semester !== session.semester || student.section.toUpperCase() !== session.section.toUpperCase()) {
      return res.status(403).json({ error: 'You are not enrolled in this semester/section session' });
    }

    const hasLat = latitude !== undefined && latitude !== null && String(latitude).trim() !== '';
    const hasLng = longitude !== undefined && longitude !== null && String(longitude).trim() !== '';
    const parsedLat = Number(latitude);
    const parsedLng = Number(longitude);

    if (!hasLat || !hasLng || !Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
      return res.status(400).json({ error: 'Valid GPS latitude and longitude coordinates are required for location verification.' });
    }

    // 1. Backend Location & Geofence Verification
    const geoCheck = validateGeofence(
      parsedLat, parsedLng,
      Number(session.latitude), Number(session.longitude), Number(session.geofence_radius)
    );

    if (!geoCheck.valid) {
      // Explicitly record Not Present when outside permitted location
      db.prepare(`
        INSERT INTO attendance_records (
          id, session_id, student_id, status, location_verified, distance_meters,
          student_lat, student_lng, pin_verified, face_verified, face_fallback_manual, qr_verified
        )
        VALUES (?, ?, ?, 'Not Present', 0, ?, ?, ?, 0, 0, 0, 0)
        ON CONFLICT(session_id, student_id) DO UPDATE SET
          status = 'Not Present', location_verified = 0, distance_meters = excluded.distance_meters,
          student_lat = excluded.student_lat, student_lng = excluded.student_lng, marked_at = datetime('now')
      `).run(uuid(), session.id, student.id, geoCheck.distanceMeters, parsedLat, parsedLng);

      const savedReject = db.prepare('SELECT * FROM attendance_records WHERE session_id = ? AND student_id = ?').get(session.id, student.id);
      await upsertRowsNow('attendance_records', savedReject ? [savedReject] : []);

      return res.status(403).json({
        status: 'Not Present',
        error: `Attendance rejected: ${geoCheck.reason}. Status marked as Not Present.`,
        verification: { location: geoCheck },
      });
    }

    // 2. PIN Verification (with expiration check)
    if (new Date() > new Date(session.pin_expires_at)) {
      return res.status(400).json({ error: 'Attendance PIN has expired. Ask staff to start a new session.' });
    }
    if (String(pinCode || '').trim() !== String(session.pin_code).trim()) {
      return res.status(400).json({ error: 'Invalid attendance PIN' });
    }

    // QR Code Token is strictly optional (never mandatory)
    let qrVerified = false;
    const trimmedQr = String(qrToken || '').trim();
    if (trimmedQr) {
      if (trimmedQr.toUpperCase() !== String(session.qr_token || '').trim().toUpperCase()) {
        return res.status(400).json({ error: 'Scanned/entered QR Code token does not match this session' });
      }
      qrVerified = true;
    }

    // Mandatory verifications (Location + PIN + Optional QR) passed -> Record Present
    db.prepare(`
      INSERT INTO attendance_records (
        id, session_id, student_id, status, location_verified, distance_meters,
        student_lat, student_lng, pin_verified, face_verified, face_confidence,
        face_fallback_manual, qr_verified, marked_at
      )
      VALUES (?, ?, ?, 'Present', 1, ?, ?, ?, 1, 0, NULL, 0, ?, datetime('now'))
      ON CONFLICT(session_id, student_id) DO UPDATE SET
        status = 'Present', location_verified = 1, distance_meters = excluded.distance_meters,
        student_lat = excluded.student_lat, student_lng = excluded.student_lng,
        pin_verified = 1, face_verified = 0, face_confidence = NULL,
        face_fallback_manual = 0, qr_verified = excluded.qr_verified,
        marked_at = datetime('now')
    `).run(
      uuid(), session.id, student.id, geoCheck.distanceMeters,
      Number(latitude), Number(longitude), qrVerified ? 1 : 0
    );

    const savedPresent = db.prepare('SELECT * FROM attendance_records WHERE session_id = ? AND student_id = ?').get(session.id, student.id);
    await upsertRowsNow('attendance_records', savedPresent ? [savedPresent] : []);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'ATTENDANCE_MARKED',
      entityType: 'attendance_session',
      entityId: session.id,
      details: `Marked Present (${geoCheck.distanceMeters}m, PIN verified${qrVerified ? ', QR verified' : ''})`,
      ipAddress: req.ip,
    });

    res.json({
      status: 'Present',
      message: 'Attendance marked successfully! Location and PIN verifications completed.',
      verification: {
        location: geoCheck,
        pin: true,
        qrVerified,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to submit attendance', details: err.message });
  }
}

function getAttendanceDashboard(req, res) {
  const { semester = '', section = '', subjectId = '', date = '', month = '' } = req.query;

  let studentSql = 'SELECT * FROM students WHERE 1=1';
  const sParams = [];
  if (semester) {
    studentSql += ' AND semester = ?';
    sParams.push(Number(semester));
  }
  if (section) {
    studentSql += ' AND UPPER(section) = UPPER(?)';
    sParams.push(section);
  }
  studentSql += ' ORDER BY register_no ASC';
  const students = db.prepare(studentSql).all(...sParams);

  let sessFilter = ' WHERE 1=1';
  const sessParams = [];
  if (semester) {
    sessFilter += ' AND ats.semester = ?';
    sessParams.push(Number(semester));
  }
  if (section) {
    sessFilter += ' AND UPPER(ats.section) = UPPER(?)';
    sessParams.push(section);
  }
  if (subjectId) {
    sessFilter += ' AND ats.subject_id = ?';
    sessParams.push(subjectId);
  }
  if (date) {
    sessFilter += ' AND ats.session_date = ?';
    sessParams.push(date);
  }
  if (month) {
    sessFilter += ' AND ats.session_date LIKE ?';
    sessParams.push(`${month}%`);
  }

  const rows = students.map((stu) => {
    const stats = db.prepare(`
      SELECT
        COUNT(*) as conducted,
        SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) as present_count,
        SUM(CASE WHEN ar.status = 'Not Present' THEN 1 ELSE 0 END) as absent_count
      FROM attendance_records ar
      JOIN attendance_sessions ats ON ats.id = ar.session_id
      ${sessFilter} AND ar.student_id = ?
    `).get(...sessParams, stu.id);

    const conducted = stats.conducted || 0;
    const present = stats.present_count || 0;
    const absent = stats.absent_count || 0;
    const percentage = conducted > 0 ? Math.round((present / conducted) * 100) : 0;

    return {
      studentId: stu.id,
      registerNo: stu.register_no,
      rollNo: stu.roll_no,
      name: stu.name,
      semester: stu.semester,
      section: stu.section,
      present,
      absent,
      conducted,
      percentage,
      status: percentage >= 75 ? 'Present' : 'Not Present',
      lowAttendanceAlert: conducted > 0 && percentage < 75,
    };
  });

  // Daily summary for analytics
  const dailySummary = db.prepare(`
    SELECT ats.session_date as date,
           COUNT(ar.id) as total,
           SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) as present
    FROM attendance_sessions ats
    LEFT JOIN attendance_records ar ON ar.session_id = ats.id
    ${sessFilter}
    GROUP BY ats.session_date
    ORDER BY ats.session_date DESC
    LIMIT 15
  `).all(...sessParams);

  const lowAttendanceAlerts = rows.filter((r) => r.lowAttendanceAlert);

  res.json({ rows, dailySummary, lowAttendanceAlerts });
}

function getMyAttendance(req, res) {
  if (!req.user.studentId) {
    return res.status(403).json({ error: 'Student profile not found' });
  }
  const sid = req.user.studentId;

  const subjectSummary = db.prepare(`
    SELECT sub.id as subject_id, sub.code as subject_code, sub.name as subject_name,
           COUNT(ar.id) as conducted,
           SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) as present,
           SUM(CASE WHEN ar.status = 'Not Present' THEN 1 ELSE 0 END) as absent
    FROM subjects sub
    LEFT JOIN attendance_sessions ats ON ats.subject_id = sub.id
    LEFT JOIN attendance_records ar ON ar.session_id = ats.id AND ar.student_id = ?
    WHERE sub.semester = ?
       OR EXISTS (
         SELECT 1
         FROM attendance_records ar2
         JOIN attendance_sessions ats2 ON ats2.id = ar2.session_id
         WHERE ats2.subject_id = sub.id AND ar2.student_id = ?
       )
    GROUP BY sub.id
    ORDER BY sub.code ASC
  `).all(sid, req.user.profile.semester, sid);

  const formattedSubjects = subjectSummary.map((s) => ({
    ...s,
    conducted: s.conducted || 0,
    present: s.present || 0,
    absent: s.absent || 0,
    percentage: s.conducted > 0 ? Math.round(((s.present || 0) / s.conducted) * 100) : 0,
  }));

  const overallRow = db.prepare(`
    SELECT
      COUNT(ar.id) as conducted,
      SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) as present,
      SUM(CASE WHEN ar.status != 'Present' THEN 1 ELSE 0 END) as absent
    FROM attendance_records ar
    JOIN attendance_sessions ats ON ats.id = ar.session_id
    WHERE ar.student_id = ?
  `).get(sid);

  const totalConducted = Number(overallRow?.conducted || 0);
  const totalPresent = Number(overallRow?.present || 0);
  const totalAbsent = Number(overallRow?.absent ?? (totalConducted - totalPresent));
  const overallPercentage = totalConducted > 0 ? Math.round((totalPresent / totalConducted) * 100) : 0;

  const history = db.prepare(`
    SELECT ar.*, ats.session_date, ats.period_number, sub.code as subject_code, sub.name as subject_name,
           COALESCE(NULLIF(TRIM(ats.custom_room_name), ''), cls.room_code) as room_code
    FROM attendance_records ar
    JOIN attendance_sessions ats ON ats.id = ar.session_id
    JOIN subjects sub ON sub.id = ats.subject_id
    JOIN classrooms cls ON cls.id = ats.classroom_id
    WHERE ar.student_id = ?
    ORDER BY ats.session_date DESC, ats.period_number DESC
    LIMIT 100
  `).all(sid);

  res.json({
    overall: {
      conducted: totalConducted,
      present: totalPresent,
      absent: totalAbsent,
      percentage: overallPercentage,
      lowAttendanceAlert: totalConducted > 0 && overallPercentage < 75,
    },
    subjectSummary: formattedSubjects,
    history,
  });
}

async function getSessionRecords(req, res) {
  try {
    const { sessionId } = req.params;
    const session = await findWithServerlessSync(() => db.prepare(`
      SELECT ats.*, sub.code as subject_code, sub.name as subject_name
      FROM attendance_sessions ats
      JOIN subjects sub ON sub.id = ats.subject_id
      WHERE ats.id = ?
    `).get(sessionId), { id: sessionId });

    if (!session) return res.status(404).json({ error: 'Session not found' });

    const records = db.prepare(`
      SELECT stu.id as student_id, stu.register_no, stu.roll_no, stu.name,
             COALESCE(ar.status, 'Not Marked') as status,
             ar.location_verified, ar.distance_meters, ar.pin_verified, ar.face_verified,
             ar.face_fallback_manual, ar.qr_verified, ar.marked_at, ar.correction_reason, ar.corrected_at
      FROM students stu
      LEFT JOIN attendance_records ar ON ar.student_id = stu.id AND ar.session_id = ?
      WHERE stu.semester = ? AND UPPER(stu.section) = UPPER(?)
      ORDER BY stu.register_no ASC
    `).all(sessionId, session.semester, session.section);

    res.json({ session, records });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load session records', details: err.message });
  }
}

function correctAttendance(req, res) {
  const { sessionId, studentId, status, reason } = req.body;
  if (!sessionId || !studentId || !['Present', 'Not Present'].includes(status) || !reason) {
    return res.status(400).json({ error: 'sessionId, studentId, valid status, and correction reason are required' });
  }

  db.prepare(`
    INSERT INTO attendance_records (id, session_id, student_id, status, corrected_by, correction_reason, corrected_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(session_id, student_id) DO UPDATE SET
      status = excluded.status,
      corrected_by = excluded.corrected_by,
      correction_reason = excluded.correction_reason,
      corrected_at = datetime('now')
  `).run(uuid(), sessionId, studentId, status, req.user.id, reason.trim());

  const stu = db.prepare('SELECT register_no, name FROM students WHERE id = ?').get(studentId);
  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'ATTENDANCE_CORRECTED',
    entityType: 'attendance_record',
    entityId: `${sessionId}:${studentId}`,
    details: `Corrected ${stu?.register_no || studentId} to ${status}. Reason: ${reason}`,
    ipAddress: req.ip,
  });

  res.json({ message: 'Attendance corrected and logged in audit history' });
}

function getCorrectionHistory(req, res) {
  const history = db.prepare(`
    SELECT ar.id, ar.status, ar.correction_reason, ar.corrected_at,
           stu.register_no, stu.roll_no, stu.name as student_name,
           ats.session_date, ats.period_number, sub.code as subject_code, sub.name as subject_name,
           u.full_name as corrected_by_name
    FROM attendance_records ar
    JOIN students stu ON stu.id = ar.student_id
    JOIN attendance_sessions ats ON ats.id = ar.session_id
    JOIN subjects sub ON sub.id = ats.subject_id
    LEFT JOIN users u ON u.id = ar.corrected_by
    WHERE ar.correction_reason IS NOT NULL
    ORDER BY ar.corrected_at DESC
    LIMIT 100
  `).all();
  res.json({ history });
}

function exportAttendanceExcel(req, res) {
  const { semester = '', section = '', subjectId = '' } = req.query;
  let studentSql = 'SELECT * FROM students WHERE 1=1';
  const sParams = [];
  if (semester) { studentSql += ' AND semester = ?'; sParams.push(Number(semester)); }
  if (section) { studentSql += ' AND UPPER(section) = UPPER(?)'; sParams.push(section); }
  const students = db.prepare(studentSql + ' ORDER BY register_no').all(...sParams);

  let sessFilter = ' WHERE 1=1';
  const sessParams = [];
  if (semester) { sessFilter += ' AND ats.semester = ?'; sessParams.push(Number(semester)); }
  if (section) { sessFilter += ' AND UPPER(ats.section) = UPPER(?)'; sessParams.push(section); }
  if (subjectId) { sessFilter += ' AND ats.subject_id = ?'; sessParams.push(subjectId); }

  const rows = students.map((stu, idx) => {
    const stats = db.prepare(`
      SELECT COUNT(*) as conducted,
             SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) as present_count
      FROM attendance_records ar
      JOIN attendance_sessions ats ON ats.id = ar.session_id
      ${sessFilter} AND ar.student_id = ?
    `).get(...sessParams, stu.id);
    const conducted = stats.conducted || 0;
    const present = stats.present_count || 0;
    const pct = conducted > 0 ? Math.round((present / conducted) * 100) : 0;
    return {
      'S.No': idx + 1,
      'Roll No': stu.roll_no || stu.register_no,
      'Student Name': stu.name,
      Semester: stu.semester,
      Section: stu.section,
      Present: present,
      Absent: conducted - present,
      'Percentage (%)': pct,
      Status: pct >= 75 ? 'Present' : 'Not Present',
    };
  });

  const buffer = buildExcelBuffer(rows, 'Attendance_Summary');
  res.setHeader('Content-Disposition', 'attachment; filename="AU_CSE_Attendance_Report.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
}

function importAttendanceExcel(req, res) {
  try {
    const { sessionId } = req.body;
    if (!req.file || !sessionId) {
      return res.status(400).json({ error: 'Excel file and sessionId are required' });
    }
    const rows = parseExcelBufferOrFile(req.file.path);
    fs.unlink(req.file.path, () => {});

    let updated = 0;
    const errors = [];
    rows.forEach((row, idx) => {
      const regNo = String(normalizeHeaderKey(row, ['Register No', 'RegisterNo']) || '').trim();
      const rawStatus = String(normalizeHeaderKey(row, ['Status']) || 'Present').trim();
      const status = rawStatus.toLowerCase().includes('not') || rawStatus.toLowerCase() === 'absent' ? 'Not Present' : 'Present';

      const stu = db.prepare('SELECT id FROM students WHERE register_no = ?').get(regNo);
      if (!stu) {
        errors.push(`Row ${idx + 2}: Register No ${regNo} not found`);
        return;
      }

      db.prepare(`
        INSERT INTO attendance_records (id, session_id, student_id, status, corrected_by, correction_reason, corrected_at)
        VALUES (?, ?, ?, ?, ?, 'Imported from Excel', datetime('now'))
        ON CONFLICT(session_id, student_id) DO UPDATE SET
          status = excluded.status, corrected_by = excluded.corrected_by,
          correction_reason = 'Imported from Excel', corrected_at = datetime('now')
      `).run(uuid(), sessionId, stu.id, status, req.user.id);
      updated += 1;
    });

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'ATTENDANCE_EXCEL_IMPORTED',
      entityType: 'attendance_session',
      entityId: sessionId,
      details: `Imported ${updated} attendance records via Excel`,
      ipAddress: req.ip,
    });

    res.json({ updated, errors });
  } catch (err) {
    res.status(500).json({ error: 'Attendance Excel import failed', details: err.message });
  }
}

module.exports = {
  createAttendanceSession,
  listAttendanceSessions,
  lookupSessionByPin,
  closeAttendanceSession,
  deleteAttendanceSession,
  markAttendance,
  getAttendanceDashboard,
  getMyAttendance,
  getSessionRecords,
  correctAttendance,
  getCorrectionHistory,
  exportAttendanceExcel,
  importAttendanceExcel,
};
