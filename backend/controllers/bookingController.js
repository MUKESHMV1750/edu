const { db, uuid } = require('../config/db');
const { logAudit } = require('../utils/auditLogger');

function hasTimeOverlap(startA, endA, startB, endB) {
  return startA < endB && endA > startB;
}

function listClassrooms(req, res) {
  const classrooms = db.prepare('SELECT * FROM classrooms ORDER BY room_code ASC').all();
  res.json({ classrooms });
}

function listBookings(req, res) {
  const { date = '', classroomId = '', status = '' } = req.query;
  let query = `
    SELECT cb.*, cls.room_code, cls.name as classroom_name, cls.building, u.full_name as reviewer_name
    FROM classroom_bookings cb
    JOIN classrooms cls ON cls.id = cb.classroom_id
    LEFT JOIN users u ON u.id = cb.reviewed_by
    WHERE 1=1
  `;
  const params = [];

  if (req.user.role === 'student') {
    query += " AND (cb.requested_by_user_id = ? OR cb.status IN ('Approved', 'Pending'))";
    params.push(req.user.id);
  }
  if (date) { query += ' AND cb.booking_date = ?'; params.push(date); }
  if (classroomId) { query += ' AND cb.classroom_id = ?'; params.push(classroomId); }
  if (status) { query += ' AND cb.status = ?'; params.push(status); }

  query += ' ORDER BY cb.booking_date DESC, cb.start_time ASC';
  const rawBookings = db.prepare(query).all(...params);
  const bookings = rawBookings.map((b) => {
    const isMine = b.requested_by_user_id === req.user.id;
    if (req.user.role === 'student' && !isMine && b.status === 'Pending') {
      return {
        ...b,
        purpose: 'Slot already booked (awaiting staff approval)',
        requester_name: 'Student Booking',
        is_mine: false,
      };
    }
    return { ...b, is_mine: isMine };
  });
  res.json({ bookings });
}

function createBooking(req, res) {
  try {
    const { classroomId, bookingDate, startTime, endTime, purpose } = req.body;
    if (!classroomId || !bookingDate || !startTime || !endTime || !purpose) {
      return res.status(400).json({ error: 'Classroom, date, start time, end time, and purpose are required' });
    }
    if (startTime >= endTime) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }

    const classroom = db.prepare('SELECT * FROM classrooms WHERE id = ?').get(classroomId);
    if (!classroom) return res.status(404).json({ error: 'Classroom not found' });
    if (!classroom.is_available) {
      return res.status(400).json({ error: 'Selected classroom is currently marked unavailable by administration' });
    }

    // Prevent duplicate/overlapping approved or pending bookings
    const existing = db.prepare(`
      SELECT * FROM classroom_bookings
      WHERE classroom_id = ? AND booking_date = ? AND status IN ('Approved', 'Pending')
    `).all(classroomId, bookingDate);

    const conflict = existing.find((b) => hasTimeOverlap(startTime, endTime, b.start_time, b.end_time));
    if (conflict) {
      const label = conflict.status === 'Approved' ? 'Already Approved' : 'Already Booked';
      return res.status(409).json({
        error: `${label}: ${classroom.name} (${classroom.room_code}) has a ${conflict.status.toLowerCase()} slot on ${bookingDate} (${conflict.start_time} - ${conflict.end_time}).`,
        conflict,
      });
    }

    const id = uuid();
    const initialStatus = req.user.role === 'student' ? 'Pending' : 'Approved';
    db.prepare(`
      INSERT INTO classroom_bookings (
        id, classroom_id, requested_by_user_id, requester_role, requester_name,
        booking_date, start_time, end_time, purpose, status, reviewed_by, reviewed_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, classroomId, req.user.id, req.user.role, req.user.full_name,
      bookingDate, startTime, endTime, purpose.trim(), initialStatus,
      initialStatus === 'Approved' ? req.user.id : null,
      initialStatus === 'Approved' ? new Date().toISOString() : null
    );

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'CLASSROOM_BOOKING_CREATED',
      entityType: 'classroom_booking',
      entityId: id,
      details: `Booked ${classroom.room_code} on ${bookingDate} (${startTime}-${endTime}) [${initialStatus}]`,
      ipAddress: req.ip,
    });

    res.status(201).json({ booking: db.prepare('SELECT * FROM classroom_bookings WHERE id = ?').get(id) });
  } catch (err) {
    res.status(500).json({ error: 'Booking failed', details: err.message });
  }
}

function updateBookingStatus(req, res) {
  const { id } = req.params;
  const { status, reviewNote = '' } = req.body;
  const booking = db.prepare('SELECT * FROM classroom_bookings WHERE id = ?').get(id);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });

  if (req.user.role === 'student') {
    if (booking.requested_by_user_id !== req.user.id || status !== 'Cancelled' || booking.status !== 'Pending') {
      return res.status(403).json({ error: 'Students can only cancel their own pending bookings' });
    }
  } else if (!['Approved', 'Rejected', 'Cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid booking status' });
  }

  if (status === 'Approved') {
    const others = db.prepare(`
      SELECT * FROM classroom_bookings
      WHERE classroom_id = ? AND booking_date = ? AND status = 'Approved' AND id != ?
    `).all(booking.classroom_id, booking.booking_date, id);
    const conflict = others.find((b) => hasTimeOverlap(booking.start_time, booking.end_time, b.start_time, b.end_time));
    if (conflict) {
      return res.status(409).json({
        error: `Already Approved: ${booking.booking_date} (${conflict.start_time} - ${conflict.end_time}) is already approved by staff.`,
        conflict,
      });
    }
  }

  db.prepare(`
    UPDATE classroom_bookings
    SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = datetime('now')
    WHERE id = ?
  `).run(status, req.user.id, reviewNote, id);

  // Notify requester
  db.prepare(`
    INSERT INTO notifications (id, title, message, category, target_role, target_user_id, created_by)
    VALUES (?, ?, ?, 'Booking', ?, ?, ?)
  `).run(
    uuid(),
    `Classroom Booking ${status}`,
    `Your booking request for ${booking.booking_date} (${booking.start_time}-${booking.end_time}) was ${status}. ${reviewNote}`,
    booking.requester_role,
    booking.requested_by_user_id,
    req.user.id
  );

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: `CLASSROOM_BOOKING_${status.toUpperCase()}`,
    entityType: 'classroom_booking',
    entityId: id,
    details: `Booking marked ${status}. ${reviewNote}`,
    ipAddress: req.ip,
  });

  res.json({ message: `Booking ${status}` });
}

function deleteBooking(req, res) {
  const { id } = req.params;
  const booking = db.prepare('SELECT * FROM classroom_bookings WHERE id = ?').get(id);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });

  db.prepare('DELETE FROM classroom_bookings WHERE id = ?').run(id);

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'CLASSROOM_BOOKING_DELETED',
    entityType: 'classroom_booking',
    entityId: id,
    details: `Deleted booking on ${booking.booking_date} (${booking.start_time}-${booking.end_time})`,
    ipAddress: req.ip,
  });

  res.json({ message: 'Booking deleted', id });
}

function bulkDeleteBookings(req, res) {
  const { ids = [], deleteAll = false } = req.body || {};

  if (deleteAll) {
    const countRow = db.prepare('SELECT COUNT(*) as c FROM classroom_bookings').get();
    const total = Number(countRow?.c || 0);
    db.prepare('DELETE FROM classroom_bookings').run();
    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'CLASSROOM_BOOKINGS_CLEARED',
      entityType: 'classroom_booking',
      details: `Deleted all (${total}) classroom bookings`,
      ipAddress: req.ip,
    });
    return res.json({ message: `Deleted all ${total} booking(s).`, deletedCount: total });
  }

  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: 'Select at least one booking to delete.' });
  }

  const delStmt = db.prepare('DELETE FROM classroom_bookings WHERE id = ?');
  db.exec('BEGIN');
  try {
    ids.forEach((bookingId) => delStmt.run(bookingId));
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    throw err;
  }

  logAudit({
    actorUserId: req.user.id,
    actorName: req.user.full_name,
    actorRole: req.user.role,
    action: 'CLASSROOM_BOOKINGS_BULK_DELETED',
    entityType: 'classroom_booking',
    details: `Deleted ${ids.length} selected classroom booking(s)`,
    ipAddress: req.ip,
  });

  res.json({ message: `Deleted ${ids.length} selected booking(s).`, deletedCount: ids.length });
}

module.exports = {
  listClassrooms,
  listBookings,
  createBooking,
  updateBookingStatus,
  deleteBooking,
  bulkDeleteBookings,
};
