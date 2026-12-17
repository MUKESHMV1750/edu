const { db, uuid } = require('../config/db');
const { storeUploadedFile } = require('../config/supabase');
const { logAudit } = require('../utils/auditLogger');

function getTimetable(req, res) {
  const { semester = '', section = '', day = '' } = req.query;
  let query = `
    SELECT tt.*, sub.code as subject_code, sub.name as subject_name,
           st.name as staff_name, cls.room_code, cls.name as classroom_name
    FROM timetable tt
    JOIN subjects sub ON sub.id = tt.subject_id
    LEFT JOIN staff st ON st.id = tt.staff_id
    LEFT JOIN classrooms cls ON cls.id = tt.classroom_id
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role === 'student' && req.user.profile) {
    query += ' AND tt.semester = ? AND UPPER(tt.section) = UPPER(?) AND tt.is_published = 1';
    params.push(req.user.profile.semester, req.user.profile.section);
  } else {
    if (semester) { query += ' AND tt.semester = ?'; params.push(Number(semester)); }
    if (section) { query += ' AND UPPER(tt.section) = UPPER(?)'; params.push(section); }
  }

  if (day) { query += ' AND tt.day_of_week = ?'; params.push(day); }

  query += `
    ORDER BY
      CASE tt.day_of_week
        WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
        WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 ELSE 7
      END,
      tt.period_number ASC
  `;

  const slots = db.prepare(query).all(...params);
  res.json({ slots });
}

function saveTimetableSlot(req, res) {
  try {
    const {
      id = null, semester = 3, section = 'A', dayOfWeek, periodNumber,
      startTime, endTime, subjectId, staffId = null, classroomId = null, isPublished = false,
    } = req.body;

    if (!dayOfWeek || !periodNumber || !startTime || !endTime || !subjectId) {
      return res.status(400).json({ error: 'Day, period, times, and subject are required' });
    }

    // Conflict Check 1: Same semester + section + day + period
    const classSlotConflict = db.prepare(`
      SELECT id FROM timetable
      WHERE semester = ? AND UPPER(section) = UPPER(?) AND day_of_week = ? AND period_number = ? AND id != ?
    `).get(Number(semester), section, dayOfWeek, Number(periodNumber), id || '');

    if (classSlotConflict) {
      return res.status(409).json({
        error: `Conflict: Semester ${semester}-${section} already has a class on ${dayOfWeek} Period ${periodNumber}`,
      });
    }

    // Conflict Check 2: Staff double-booked on same day & period
    if (staffId) {
      const staffConflict = db.prepare(`
        SELECT semester, section FROM timetable
        WHERE staff_id = ? AND day_of_week = ? AND period_number = ? AND id != ?
      `).get(staffId, dayOfWeek, Number(periodNumber), id || '');
      if (staffConflict) {
        return res.status(409).json({
          error: `Staff Conflict: Selected faculty is already assigned to Sem ${staffConflict.semester}-${staffConflict.section} on ${dayOfWeek} Period ${periodNumber}`,
        });
      }
    }

    // Conflict Check 3: Classroom double-booked on same day & period
    if (classroomId) {
      const roomConflict = db.prepare(`
        SELECT semester, section FROM timetable
        WHERE classroom_id = ? AND day_of_week = ? AND period_number = ? AND id != ?
      `).get(classroomId, dayOfWeek, Number(periodNumber), id || '');
      if (roomConflict) {
        return res.status(409).json({
          error: `Classroom Conflict: Selected room is already booked for Sem ${roomConflict.semester}-${roomConflict.section} on ${dayOfWeek} Period ${periodNumber}`,
        });
      }
    }

    const slotId = id || uuid();
    if (id) {
      db.prepare(`
        UPDATE timetable
        SET semester = ?, section = ?, day_of_week = ?, period_number = ?, start_time = ?, end_time = ?,
            subject_id = ?, staff_id = ?, classroom_id = ?, is_published = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(
        Number(semester), section.toUpperCase(), dayOfWeek, Number(periodNumber),
        startTime, endTime, subjectId, staffId || null, classroomId || null, isPublished ? 1 : 0, id
      );
    } else {
      db.prepare(`
        INSERT INTO timetable (id, department_code, semester, section, day_of_week, period_number, start_time, end_time, subject_id, staff_id, classroom_id, is_published)
        VALUES (?, 'CSE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        slotId, Number(semester), section.toUpperCase(), dayOfWeek, Number(periodNumber),
        startTime, endTime, subjectId, staffId || null, classroomId || null, isPublished ? 1 : 0
      );
    }

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: id ? 'TIMETABLE_UPDATED' : 'TIMETABLE_SLOT_ADDED',
      entityType: 'timetable',
      entityId: slotId,
      details: `Sem ${semester}-${section} ${dayOfWeek} P${periodNumber}`,
      ipAddress: req.ip,
    });

    res.status(id ? 200 : 201).json({ message: 'Timetable slot saved', id: slotId });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save timetable slot', details: err.message });
  }
}

function deleteTimetableSlot(req, res) {
  const { id } = req.params;
  db.prepare('DELETE FROM timetable WHERE id = ?').run(id);
  res.json({ message: 'Timetable slot deleted' });
}

function publishTimetable(req, res) {
  const { semester, section } = req.body;
  if (!semester || !section) {
    return res.status(400).json({ error: 'Semester and section are required' });
  }

  db.prepare(`UPDATE timetable SET is_published = 1, updated_at = datetime('now') WHERE semester = ? AND UPPER(section) = UPPER(?)`)
    .run(Number(semester), section);

  db.prepare(`
    INSERT INTO notifications (id, title, message, category, target_role, target_semester, target_section, created_by)
    VALUES (?, ?, ?, 'Timetable', 'student', ?, ?, ?)
  `).run(
    uuid(),
    `Timetable Updated — Semester ${semester} (${section.toUpperCase()})`,
    `Your updated weekly class timetable for Semester ${semester} Section ${section.toUpperCase()} has been published.`,
    Number(semester),
    section.toUpperCase(),
    req.user.id
  );

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'TIMETABLE_PUBLISHED',
    entityType: 'timetable',
    details: `Published timetable for Sem ${semester}-${section}`,
    ipAddress: req.ip,
  });

  res.json({ message: `Timetable published for Semester ${semester}-${section.toUpperCase()}` });
}

function getTimetableImages(req, res) {
  const { semester = '', section = '', academicYear = '' } = req.query;
  let query = `
    SELECT ti.*, u.full_name as uploaded_by_name
    FROM timetable_images ti
    LEFT JOIN users u ON u.id = ti.uploaded_by
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role === 'student' && req.user.profile) {
    query += ' AND ti.semester = ? AND UPPER(ti.section) = UPPER(?)';
    params.push(req.user.profile.semester, req.user.profile.section);
  } else {
    if (semester) {
      query += ' AND ti.semester = ?';
      params.push(Number(semester));
    }
    if (section) {
      query += ' AND UPPER(ti.section) = UPPER(?)';
      params.push(section);
    }
  }

  if (academicYear) {
    query += ' AND ti.academic_year = ?';
    params.push(academicYear);
  }

  query += ' ORDER BY ti.updated_at DESC, ti.created_at DESC';
  const images = db.prepare(query).all(...params);
  res.json({ images });
}

async function uploadTimetableImage(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Timetable image file (PNG, JPG, JPEG) is required' });
    }
    const {
      semester = 3,
      section = 'A',
      academicYear = '2026-2027',
      departmentCode = 'CSE',
    } = req.body;

    const cleanSection = String(section).trim().toUpperCase();
    const cleanDept = String(departmentCode).trim().toUpperCase();
    const cleanSem = Number(semester);
    const cleanYear = String(academicYear).trim() || '2026-2027';

    const stored = await storeUploadedFile(req.file.path, 'timetable', req.file.originalname);

    const existing = db.prepare(`
      SELECT id FROM timetable_images
      WHERE department_code = ? AND semester = ? AND UPPER(section) = UPPER(?) AND academic_year = ?
    `).get(cleanDept, cleanSem, cleanSection, cleanYear);

    const id = existing ? existing.id : uuid();
    if (existing) {
      db.prepare(`
        UPDATE timetable_images
        SET file_name = ?, image_url = ?, storage_type = ?, uploaded_by = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(stored.fileName, stored.path, stored.storage, req.user.id, id);
    } else {
      db.prepare(`
        INSERT INTO timetable_images (
          id, department_code, semester, section, academic_year, file_name, image_url, storage_type, uploaded_by
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, cleanDept, cleanSem, cleanSection, cleanYear, stored.fileName, stored.path, stored.storage, req.user.id);
    }

    db.prepare(`
      INSERT INTO notifications (id, title, message, category, target_role, target_semester, target_section, created_by)
      VALUES (?, ?, ?, 'Timetable', 'student', ?, ?, ?)
    `).run(
      uuid(),
      `Timetable Image Uploaded — Sem ${cleanSem} (${cleanSection})`,
      `A new timetable image for Semester ${cleanSem} Section ${cleanSection} (${cleanYear}) has been uploaded.`,
      cleanSem,
      cleanSection,
      req.user.id
    );

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: existing ? 'TIMETABLE_IMAGE_REPLACED' : 'TIMETABLE_IMAGE_UPLOADED',
      entityType: 'timetable_image',
      entityId: id,
      details: `Uploaded timetable image for ${cleanDept} Sem ${cleanSem}-${cleanSection} (${cleanYear}) via ${stored.storage}`,
      ipAddress: req.ip,
    });

    const image = db.prepare('SELECT * FROM timetable_images WHERE id = ?').get(id);
    res.status(existing ? 200 : 201).json({
      image,
      message: existing ? 'Timetable image replaced successfully' : 'Timetable image uploaded successfully',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to upload timetable image', details: err.message });
  }
}

function deleteTimetableImage(req, res) {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM timetable_images WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Timetable image not found' });

  db.prepare('DELETE FROM timetable_images WHERE id = ?').run(id);

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'TIMETABLE_IMAGE_DELETED',
    entityType: 'timetable_image',
    entityId: id,
    details: `Deleted timetable image for Sem ${existing.semester}-${existing.section}`,
    ipAddress: req.ip,
  });

  res.json({ message: 'Timetable image deleted' });
}

module.exports = {
  getTimetable,
  saveTimetableSlot,
  deleteTimetableSlot,
  publishTimetable,
  getTimetableImages,
  uploadTimetableImage,
  deleteTimetableImage,
};
