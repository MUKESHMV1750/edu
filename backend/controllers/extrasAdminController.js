const { db, uuid } = require('../config/db');
const { storeUploadedFile } = require('../config/supabase');
const { logAudit } = require('../utils/auditLogger');

// ---------------- Study Materials ----------------
function listStudyMaterials(req, res) {
  const { semester = '', subjectId = '', category = '' } = req.query;
  let query = `
    SELECT sm.*, sub.code as subject_code, sub.name as subject_name, u.full_name as uploaded_by_name
    FROM study_materials sm
    JOIN subjects sub ON sub.id = sm.subject_id
    LEFT JOIN users u ON u.id = sm.uploaded_by
    WHERE 1=1
  `;
  const params = [];
  if (req.user.role === 'student' && req.user.profile) {
    query += ' AND sm.semester = ?';
    params.push(req.user.profile.semester);
  } else if (semester) {
    query += ' AND sm.semester = ?';
    params.push(Number(semester));
  }
  if (subjectId) { query += ' AND sm.subject_id = ?'; params.push(subjectId); }
  if (category) { query += ' AND sm.category = ?'; params.push(category); }

  query += ' ORDER BY sm.created_at DESC';
  res.json({ materials: db.prepare(query).all(...params) });
}

async function createStudyMaterial(req, res) {
  try {
    const { title, description = '', subjectId, semester, category = 'Lecture Notes' } = req.body;
    if (!title || !subjectId) {
      return res.status(400).json({ error: 'Title and subject are required' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please upload a PDF file' });
    }

    const subjectRow = db.prepare('SELECT id, semester FROM subjects WHERE id = ?').get(subjectId);
    const resolvedSemester = semester ? Number(semester) : (subjectRow?.semester || 3);

    const stored = await storeUploadedFile(req.file.path, 'materials', req.file.originalname);
    const fileName = stored.fileName;
    const filePath = stored.path;
    const fileSize = req.file.size;

    const id = uuid();
    db.prepare(`
      INSERT INTO study_materials (id, title, description, subject_id, semester, category, file_name, file_path, file_size, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, title.trim(), description, subjectId, resolvedSemester, category, fileName, filePath, fileSize, req.user.id);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'STUDY_MATERIAL_UPLOADED',
      entityType: 'study_material',
      entityId: id,
      details: `Uploaded "${title}" (${category}, Sem ${resolvedSemester})`,
      ipAddress: req.ip,
    });

    const material = db.prepare(`
      SELECT sm.*, sub.code as subject_code, sub.name as subject_name, u.full_name as uploaded_by_name
      FROM study_materials sm
      JOIN subjects sub ON sub.id = sm.subject_id
      LEFT JOIN users u ON u.id = sm.uploaded_by
      WHERE sm.id = ?
    `).get(id);
    res.status(201).json({ material });
  } catch (err) {
    res.status(500).json({ error: 'Upload failed', details: err.message });
  }
}

function deleteStudyMaterial(req, res) {
  try {
    db.prepare('DELETE FROM study_materials WHERE id = ?').run(req.params.id);
    res.json({ message: 'Study material deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete study material', details: err.message });
  }
}

// ---------------- Notifications & Announcements ----------------
function buildNotificationScopeFilter(user) {
  let whereSql = ' AND nd.notification_id IS NULL';
  const scopeParams = [];

  if (user.role === 'student' && user.profile) {
    whereSql += `
      AND (n.target_user_id IS NULL OR n.target_user_id = ?)
      AND (n.target_role IN ('all', 'student'))
      AND (n.target_semester IS NULL OR n.target_semester = ?)
      AND (n.target_section IS NULL OR UPPER(n.target_section) = UPPER(?))
    `;
    scopeParams.push(user.id, user.profile.semester, user.profile.section);
  } else if (user.role === 'staff') {
    whereSql += ` AND (n.target_user_id IS NULL OR n.target_user_id = ?) AND n.target_role IN ('all', 'staff')`;
    scopeParams.push(user.id);
  } else if (user.role === 'admin') {
    whereSql += ` AND (n.target_user_id IS NULL OR n.target_user_id = ?) AND n.target_role IN ('all', 'admin', 'staff')`;
    scopeParams.push(user.id);
  }

  return { whereSql, scopeParams };
}

function listNotifications(req, res) {
  const { whereSql, scopeParams } = buildNotificationScopeFilter(req.user);
  const query = `
    SELECT n.*, u.full_name as author_name,
           CASE WHEN nr.user_id IS NOT NULL OR n.created_by = ? THEN 1 ELSE 0 END as is_read
    FROM notifications n
    LEFT JOIN users u ON u.id = n.created_by
    LEFT JOIN notification_reads nr ON nr.notification_id = n.id AND nr.user_id = ?
    LEFT JOIN notification_dismissals nd ON nd.notification_id = n.id AND nd.user_id = ?
    WHERE 1=1
    ${whereSql}
    ORDER BY n.created_at DESC LIMIT 60
  `;
  const notifications = db.prepare(query).all(req.user.id, req.user.id, req.user.id, ...scopeParams);
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  res.json({ notifications, unreadCount });
}

function createNotification(req, res) {
  const { title, message, category = 'Announcement', targetRole = 'all', targetSemester = null, targetSection = null } = req.body;
  if (!title || !message) {
    return res.status(400).json({ error: 'Title and message are required' });
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO notifications (id, title, message, category, target_role, target_semester, target_section, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, title.trim(), message.trim(), category, targetRole, targetSemester ? Number(targetSemester) : null, targetSection || null, req.user.id);

  db.prepare(`INSERT OR IGNORE INTO notification_reads (notification_id, user_id) VALUES (?, ?)`).run(id, req.user.id);

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'NOTIFICATION_PUBLISHED',
    entityType: 'notification',
    entityId: id,
    details: `Published "${title}" to ${targetRole}`,
    ipAddress: req.ip,
  });

  req.app.get('io')?.emit('notifications-updated');
  res.status(201).json({ notification: db.prepare('SELECT * FROM notifications WHERE id = ?').get(id) });
}

function markNotificationRead(req, res) {
  const { id } = req.params;
  db.prepare(`INSERT OR IGNORE INTO notification_reads (notification_id, user_id) VALUES (?, ?)`).run(id, req.user.id);
  res.json({ message: 'Marked as read' });
}

function markAllNotificationsRead(req, res) {
  const { whereSql, scopeParams } = buildNotificationScopeFilter(req.user);
  const rows = db.prepare(`
    SELECT n.id
    FROM notifications n
    LEFT JOIN notification_dismissals nd ON nd.notification_id = n.id AND nd.user_id = ?
    WHERE 1=1
    ${whereSql}
  `).all(req.user.id, ...scopeParams);

  const insertRead = db.prepare(`INSERT OR IGNORE INTO notification_reads (notification_id, user_id) VALUES (?, ?)`);
  db.exec('BEGIN');
  try {
    for (const row of rows) {
      insertRead.run(row.id, req.user.id);
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
  res.json({ message: 'All notifications marked as read', count: rows.length });
}

function dismissNotification(req, res) {
  const { id } = req.params;
  db.prepare(`INSERT OR IGNORE INTO notification_reads (notification_id, user_id) VALUES (?, ?)`).run(id, req.user.id);
  db.prepare(`INSERT OR IGNORE INTO notification_dismissals (notification_id, user_id) VALUES (?, ?)`).run(id, req.user.id);
  res.json({ message: 'Notification cleared' });
}

function clearNotifications(req, res) {
  const { whereSql, scopeParams } = buildNotificationScopeFilter(req.user);
  const rows = db.prepare(`
    SELECT n.id
    FROM notifications n
    LEFT JOIN notification_dismissals nd ON nd.notification_id = n.id AND nd.user_id = ?
    WHERE 1=1
    ${whereSql}
  `).all(req.user.id, ...scopeParams);

  const insertRead = db.prepare(`INSERT OR IGNORE INTO notification_reads (notification_id, user_id) VALUES (?, ?)`);
  const insertDismiss = db.prepare(`INSERT OR IGNORE INTO notification_dismissals (notification_id, user_id) VALUES (?, ?)`);
  db.exec('BEGIN');
  try {
    for (const row of rows) {
      insertRead.run(row.id, req.user.id);
      insertDismiss.run(row.id, req.user.id);
    }
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }
  res.json({ message: 'All notifications cleared', cleared: rows.length });
}

// ---------------- Feedback & Requests ----------------
function listFeedback(req, res) {
  let query = `
    SELECT fr.*, stu.register_no, stu.name as student_name, stu.semester, stu.section,
           u.full_name as responded_by_name
    FROM feedback_requests fr
    JOIN students stu ON stu.id = fr.student_id
    LEFT JOIN users u ON u.id = fr.responded_by
    WHERE 1=1
  `;
  const params = [];
  if (req.user.role === 'student') {
    query += ' AND fr.student_id = ?';
    params.push(req.user.studentId);
  }
  query += ' ORDER BY fr.created_at DESC';
  res.json({ requests: db.prepare(query).all(...params) });
}

function createFeedback(req, res) {
  if (req.user.role !== 'student' || !req.user.studentId) {
    return res.status(403).json({ error: 'Only students can submit feedback/requests' });
  }
  const { category = 'Academic Request', subject, message } = req.body;
  if (!subject || !message) {
    return res.status(400).json({ error: 'Subject and message are required' });
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO feedback_requests (id, student_id, category, subject, message, status)
    VALUES (?, ?, ?, ?, ?, 'Open')
  `).run(id, req.user.studentId, category, subject.trim(), message.trim());

  res.status(201).json({ request: db.prepare('SELECT * FROM feedback_requests WHERE id = ?').get(id) });
}

function respondFeedback(req, res) {
  const { id } = req.params;
  const { status = 'Resolved', response = '' } = req.body;
  db.prepare(`
    UPDATE feedback_requests
    SET status = ?, response = ?, responded_by = ?, responded_at = datetime('now')
    WHERE id = ?
  `).run(status, response, req.user.id, id);
  res.json({ message: 'Response recorded' });
}

// ---------------- Department Events ----------------
function listEvents(req, res) {
  const events = db.prepare('SELECT * FROM department_events ORDER BY event_date ASC').all();
  res.json({ events });
}

function createEvent(req, res) {
  const { title, category = 'Workshop', eventDate, venue, description = '', organizer = 'Department of CSE' } = req.body;
  if (!title || !eventDate || !venue) {
    return res.status(400).json({ error: 'Title, event date, and venue are required' });
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO department_events (id, title, category, event_date, venue, description, organizer, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, title.trim(), category, eventDate, venue.trim(), description, organizer, req.user.id);

  res.status(201).json({ event: db.prepare('SELECT * FROM department_events WHERE id = ?').get(id) });
}

function deleteEvent(req, res) {
  db.prepare('DELETE FROM department_events WHERE id = ?').run(req.params.id);
  res.json({ message: 'Event removed' });
}

// ---------------- Admin Academic & System Setup ----------------
function listDepartments(req, res) {
  res.json({ departments: db.prepare('SELECT * FROM departments ORDER BY code ASC').all() });
}

function saveDepartment(req, res) {
  try {
    const { id, code, name, hodName = '', campusLat = 11.3917, campusLng = 79.7136, defaultGeofenceRadius = 100 } = req.body;
    if (!code || !name) return res.status(400).json({ error: 'Code and name are required' });

    if (id) {
      db.prepare(`
        UPDATE departments SET code = ?, name = ?, hod_name = ?, campus_lat = ?, campus_lng = ?, default_geofence_radius = ?
        WHERE id = ?
      `).run(code.trim().toUpperCase(), name.trim(), hodName.trim(), Number(campusLat), Number(campusLng), Number(defaultGeofenceRadius), id);
    } else {
      db.prepare(`
        INSERT INTO departments (id, code, name, hod_name, campus_lat, campus_lng, default_geofence_radius)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(uuid(), code.trim().toUpperCase(), name.trim(), hodName.trim(), Number(campusLat), Number(campusLng), Number(defaultGeofenceRadius));
    }
    res.json({ message: id ? 'Department updated' : 'Department added' });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save department' });
  }
}

function deleteDepartment(req, res) {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM departments WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Department not found' });

  db.prepare('DELETE FROM departments WHERE id = ?').run(id);
  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'DEPARTMENT_DELETED',
    entityType: 'department',
    entityId: id,
    details: `Deleted department ${existing.code} — ${existing.name}`,
    ipAddress: req.ip,
  });
  res.json({ message: 'Department deleted' });
}

function listSemesters(req, res) {
  res.json({ semesters: db.prepare('SELECT * FROM semesters ORDER BY semester_number ASC').all() });
}

function saveSemester(req, res) {
  try {
    const { id, semesterNumber, name, academicYear = '2026-2027', sections = 'A,B', isActive = true } = req.body;
    const semNum = Number(semesterNumber);
    if (!semNum || semNum < 1 || semNum > 8) {
      return res.status(400).json({ error: 'Semester number must be between 1 and 8' });
    }
    if (id) {
      db.prepare(`UPDATE semesters SET semester_number = ?, name = ?, academic_year = ?, sections = ?, is_active = ? WHERE id = ?`)
        .run(semNum, (name || `Semester ${semNum}`).trim(), String(academicYear).trim(), String(sections).trim(), isActive ? 1 : 0, id);
    } else {
      db.prepare(`INSERT INTO semesters (id, semester_number, name, academic_year, sections, is_active) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(uuid(), semNum, (name || `Semester ${semNum}`).trim(), String(academicYear).trim(), String(sections).trim(), isActive ? 1 : 0);
    }
    res.json({ message: id ? 'Semester updated' : 'Semester added' });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save semester' });
  }
}

function deleteSemester(req, res) {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM semesters WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Semester not found' });

  db.prepare('DELETE FROM semesters WHERE id = ?').run(id);
  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'SEMESTER_DELETED',
    entityType: 'semester',
    entityId: id,
    details: `Deleted ${existing.name} (${existing.academic_year})`,
    ipAddress: req.ip,
  });
  res.json({ message: 'Semester deleted' });
}

function listSubjects(req, res) {
  const { semester = '' } = req.query;
  let query = `
    SELECT sub.*, st.name as staff_name
    FROM subjects sub
    LEFT JOIN staff st ON st.id = sub.staff_id
    WHERE 1=1
  `;
  const params = [];
  if (semester) { query += ' AND sub.semester = ?'; params.push(Number(semester)); }
  query += ' ORDER BY sub.semester ASC, sub.code ASC';
  res.json({ subjects: db.prepare(query).all(...params) });
}

function saveSubject(req, res) {
  const { id, code, name, departmentCode = 'CSE', semester = 3, credits = 4, staffId = null } = req.body;
  if (!code || !name) return res.status(400).json({ error: 'Subject code and name are required' });

  if (id) {
    db.prepare(`UPDATE subjects SET code = ?, name = ?, department_code = ?, semester = ?, credits = ?, staff_id = ? WHERE id = ?`)
      .run(code.toUpperCase(), name, departmentCode, Number(semester), Number(credits), staffId || null, id);
  } else {
    db.prepare(`INSERT INTO subjects (id, code, name, department_code, semester, credits, staff_id) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(uuid(), code.toUpperCase(), name, departmentCode, Number(semester), Number(credits), staffId || null);
  }
  res.json({ message: 'Subject saved' });
}

function deleteSubject(req, res) {
  db.prepare('DELETE FROM subjects WHERE id = ?').run(req.params.id);
  res.json({ message: 'Subject deleted' });
}

function saveClassroom(req, res) {
  const {
    id, roomCode, name, building = 'CSE Academic Block', floor = '1st Floor',
    capacity = 60, latitude = 11.3917, longitude = 79.7136, geofenceRadius = 100,
    equipment = 'Projector, Wi-Fi', isAvailable = true,
  } = req.body;
  if (!roomCode || !name) return res.status(400).json({ error: 'Room code and name are required' });

  if (id) {
    db.prepare(`
      UPDATE classrooms
      SET room_code = ?, name = ?, building = ?, floor = ?, capacity = ?,
          latitude = ?, longitude = ?, geofence_radius = ?, equipment = ?, is_available = ?
      WHERE id = ?
    `).run(roomCode.toUpperCase(), name, building, floor, Number(capacity), Number(latitude), Number(longitude), Number(geofenceRadius), equipment, isAvailable ? 1 : 0, id);
  } else {
    db.prepare(`
      INSERT INTO classrooms (id, room_code, name, building, floor, capacity, latitude, longitude, geofence_radius, equipment, is_available)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(uuid(), roomCode.toUpperCase(), name, building, floor, Number(capacity), Number(latitude), Number(longitude), Number(geofenceRadius), equipment, isAvailable ? 1 : 0);
  }
  res.json({ message: 'Classroom saved' });
}

function listUsers(req, res) {
  const users = db.prepare(`
    SELECT id, username, email, role, full_name, is_active, must_change_password, last_login_at, created_at
    FROM users
    ORDER BY role ASC, username ASC
  `).all();
  res.json({ users });
}

function toggleUserActive(req, res) {
  const { id } = req.params;
  if (id === req.user.id) return res.status(400).json({ error: 'Cannot deactivate your own admin account' });

  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!u) return res.status(404).json({ error: 'User not found' });

  const next = u.is_active ? 0 : 1;
  db.prepare('UPDATE users SET is_active = ?, updated_at = datetime(\'now\') WHERE id = ?').run(next, id);

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: next ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
    entityType: 'user',
    entityId: id,
    details: `${next ? 'Activated' : 'Deactivated'} user ${u.username}`,
    ipAddress: req.ip,
  });

  res.json({ isActive: Boolean(next) });
}

function getSystemSettings(req, res) {
  const rows = db.prepare('SELECT * FROM system_settings').all();
  res.json({ settings: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
}

function updateSystemSettings(req, res) {
  const entries = Object.entries(req.body || {});
  const upsert = db.prepare(`
    INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `);
  entries.forEach(([k, v]) => upsert.run(k, String(v)));

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'SYSTEM_SETTINGS_UPDATED',
    entityType: 'system_settings',
    details: `Updated settings keys: ${entries.map(([k]) => k).join(', ')}`,
    ipAddress: req.ip,
  });

  res.json({ message: 'System settings updated' });
}

function getStudentLogoutTiming(req, res) {
  const row = db.prepare(`SELECT value FROM system_settings WHERE key = 'student_logout_lock_seconds'`).get();
  const parsed = Number(row?.value);
  const seconds = Number.isFinite(parsed) && parsed >= 0 ? Math.min(86400, Math.round(parsed)) : 6;
  res.json({ seconds });
}

function updateStudentLogoutTiming(req, res) {
  const raw = req.body?.seconds;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 86400) {
    return res.status(400).json({ error: 'Logout timing must be a valid number between 0 and 86400 seconds.' });
  }
  const seconds = Math.round(parsed);
  db.prepare(`
    INSERT INTO system_settings (key, value, updated_at) VALUES ('student_logout_lock_seconds', ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(String(seconds));

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'STUDENT_LOGOUT_TIMING_UPDATED',
    entityType: 'system_settings',
    details: `Set student manual logout unlock timing to ${seconds} seconds`,
    ipAddress: req.ip,
  });

  res.json({ message: `Student logout timing updated to ${seconds} seconds.`, seconds });
}

// ---------------- Students' Portal Cards ----------------
function normalizePortalSiteUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function listStudentPortalCards(req, res) {
  const cards = db.prepare(`
    SELECT spc.*, u.full_name as created_by_name
    FROM students_portal_cards spc
    LEFT JOIN users u ON u.id = spc.created_by
    ORDER BY spc.sort_order ASC, spc.created_at DESC
  `).all();
  res.json({ cards });
}

async function createStudentPortalCard(req, res) {
  try {
    const { title = '', siteUrl = '', logoUrl = '' } = req.body;
    const cleanTitle = String(title).trim();
    const normalizedUrl = normalizePortalSiteUrl(siteUrl);

    if (!cleanTitle) {
      return res.status(400).json({ error: 'Card title is required.' });
    }
    if (!normalizedUrl) {
      return res.status(400).json({ error: 'Please enter a valid website URL (http:// or https://).' });
    }

    let finalLogoUrl = String(logoUrl || '').trim() || null;
    if (req.file) {
      const stored = await storeUploadedFile(req.file.path, 'portal-logos', req.file.originalname);
      finalLogoUrl = stored.path;
    }

    const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM students_portal_cards').get().m;
    const id = uuid();
    db.prepare(`
      INSERT INTO students_portal_cards (id, title, logo_url, site_url, sort_order, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, cleanTitle, finalLogoUrl, normalizedUrl, maxOrder + 1, req.user.id);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'PORTAL_CARD_CREATED',
      entityType: 'students_portal_card',
      entityId: id,
      details: `Added Students' Portal card "${cleanTitle}" (${normalizedUrl})`,
      ipAddress: req.ip,
    });

    const card = db.prepare('SELECT * FROM students_portal_cards WHERE id = ?').get(id);
    res.status(201).json({ card });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add portal card', details: err.message });
  }
}

async function updateStudentPortalCard(req, res) {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM students_portal_cards WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Portal card not found' });

    const { title = '', siteUrl = '', logoUrl } = req.body;
    const cleanTitle = String(title).trim();
    const normalizedUrl = normalizePortalSiteUrl(siteUrl);

    if (!cleanTitle) {
      return res.status(400).json({ error: 'Card title is required.' });
    }
    if (!normalizedUrl) {
      return res.status(400).json({ error: 'Please enter a valid website URL (http:// or https://).' });
    }

    let finalLogoUrl = existing.logo_url;
    if (req.file) {
      const stored = await storeUploadedFile(req.file.path, 'portal-logos', req.file.originalname);
      finalLogoUrl = stored.path;
    } else if (logoUrl !== undefined) {
      finalLogoUrl = String(logoUrl || '').trim() || null;
    }

    db.prepare(`
      UPDATE students_portal_cards
      SET title = ?, logo_url = ?, site_url = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(cleanTitle, finalLogoUrl, normalizedUrl, id);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'PORTAL_CARD_UPDATED',
      entityType: 'students_portal_card',
      entityId: id,
      details: `Updated Students' Portal card "${cleanTitle}" (${normalizedUrl})`,
      ipAddress: req.ip,
    });

    const card = db.prepare('SELECT * FROM students_portal_cards WHERE id = ?').get(id);
    res.json({ card });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update portal card', details: err.message });
  }
}

function deleteStudentPortalCard(req, res) {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM students_portal_cards WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Portal card not found' });

    db.prepare('DELETE FROM students_portal_cards WHERE id = ?').run(id);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'PORTAL_CARD_DELETED',
      entityType: 'students_portal_card',
      entityId: id,
      details: `Deleted Students' Portal card "${existing.title}"`,
      ipAddress: req.ip,
    });

    res.json({ message: 'Portal card deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete portal card', details: err.message });
  }
}

function reorderStudentPortalCards(req, res) {
  try {
    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return res.status(400).json({ error: 'orderedIds array is required.' });
    }

    const updateStmt = db.prepare(`UPDATE students_portal_cards SET sort_order = ?, updated_at = datetime('now') WHERE id = ?`);
    db.exec('BEGIN');
    try {
      orderedIds.forEach((cardId, idx) => {
        updateStmt.run(idx, cardId);
      });
      db.exec('COMMIT');
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch {}
      throw err;
    }

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'PORTAL_CARDS_REORDERED',
      entityType: 'students_portal_card',
      details: `Updated Students' Portal display order (${orderedIds.length} cards)`,
      ipAddress: req.ip,
    });

    const cards = db.prepare(`
      SELECT spc.*, u.full_name as created_by_name
      FROM students_portal_cards spc
      LEFT JOIN users u ON u.id = spc.created_by
      ORDER BY spc.sort_order ASC, spc.created_at DESC
    `).all();
    res.json({ message: 'Portal card order updated', cards });
  } catch (err) {
    res.status(500).json({ error: 'Failed to reorder portal cards', details: err.message });
  }
}

function listAuditLogs(req, res) {
  const { role = '', action = '' } = req.query;
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, Number.parseInt(req.query.limit, 10) || 200));
  const offset = (page - 1) * limit;

  let whereSql = 'WHERE 1=1';
  const params = [];
  if (role) { whereSql += ' AND actor_role = ?'; params.push(role); }
  if (action) { whereSql += ' AND action LIKE ?'; params.push(`%${action}%`); }

  const total = db.prepare(`SELECT COUNT(*) as c FROM audit_logs ${whereSql}`).get(...params).c;
  const logs = db.prepare(`SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
  res.json({ logs, total, page, limit });
}

function getDashboardAnalytics(req, res) {
  const totalStudents = db.prepare('SELECT COUNT(*) as c FROM students').get().c;
  const totalStaff = db.prepare('SELECT COUNT(*) as c FROM staff').get().c;
  const totalSubjects = db.prepare('SELECT COUNT(*) as c FROM subjects').get().c;
  const totalClassrooms = db.prepare('SELECT COUNT(*) as c FROM classrooms').get().c;
  const activeSessions = db.prepare("SELECT COUNT(*) as c FROM attendance_sessions WHERE status = 'active'").get().c;
  const pendingBookings = db.prepare("SELECT COUNT(*) as c FROM classroom_bookings WHERE status = 'Pending'").get().c;
  const liveClasses = db.prepare("SELECT COUNT(*) as c FROM live_classes WHERE status = 'live'").get().c;

  const subjectPerformance = db.prepare(`
    SELECT sub.code, sub.name,
           ROUND(AVG(im.total_internal_mark), 1) as avg_marks,
           COUNT(im.id) as graded_count
    FROM subjects sub
    LEFT JOIN internal_marks im ON im.subject_id = sub.id AND im.is_published = 1
    GROUP BY sub.id
    ORDER BY sub.code ASC
  `).all();

  const subjectAttendance = db.prepare(`
    SELECT sub.code, sub.name,
           COUNT(ar.id) as total,
           SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) as present
    FROM subjects sub
    LEFT JOIN attendance_sessions ats ON ats.subject_id = sub.id
    LEFT JOIN attendance_records ar ON ar.session_id = ats.id
    GROUP BY sub.id
    ORDER BY sub.code ASC
  `).all().map((r) => ({
    ...r,
    percentage: r.total > 0 ? Math.round((r.present / r.total) * 100) : 0,
  }));

  res.json({
    counts: {
      totalStudents,
      totalStaff,
      totalSubjects,
      totalClassrooms,
      activeSessions,
      pendingBookings,
      liveClasses,
    },
    subjectPerformance,
    subjectAttendance,
  });
}

module.exports = {
  listStudyMaterials,
  createStudyMaterial,
  deleteStudyMaterial,
  listNotifications,
  createNotification,
  markNotificationRead,
  markAllNotificationsRead,
  dismissNotification,
  clearNotifications,
  listFeedback,
  createFeedback,
  respondFeedback,
  listEvents,
  createEvent,
  deleteEvent,
  listDepartments,
  saveDepartment,
  deleteDepartment,
  listSemesters,
  saveSemester,
  deleteSemester,
  listSubjects,
  saveSubject,
  deleteSubject,
  saveClassroom,
  listUsers,
  toggleUserActive,
  getSystemSettings,
  updateSystemSettings,
  getStudentLogoutTiming,
  updateStudentLogoutTiming,
  listStudentPortalCards,
  createStudentPortalCard,
  updateStudentPortalCard,
  deleteStudentPortalCard,
  reorderStudentPortalCards,
  listAuditLogs,
  getDashboardAnalytics,
};
