const { db, uuid } = require('../config/db');

function fetchParticipants(liveClassId) {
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

function setupLiveClassSocket(io) {
  io.on('connection', (socket) => {
    socket.on('join-live-class', ({ liveClassId, studentId, role, userName }) => {
      if (!liveClassId) return;
      const room = `live:${liveClassId}`;
      socket.join(room);
      socket.data.liveClassId = liveClassId;
      socket.data.studentId = studentId || null;

      const lc = db.prepare('SELECT current_slide, status FROM live_classes WHERE id = ?').get(liveClassId);

      if (role === 'student' && studentId && lc) {
        const existing = db.prepare('SELECT id, exit_status, rejoin_locked FROM live_class_participants WHERE live_class_id = ? AND student_id = ?')
          .get(liveClassId, studentId);
        if (existing) {
          db.prepare(`
            UPDATE live_class_participants
            SET is_online = CASE WHEN exit_status = 'approved' OR rejoin_locked = 1 THEN 0 ELSE 1 END,
                is_minimized = 0,
                last_active_at = datetime('now')
            WHERE id = ?
          `).run(existing.id);
        } else {
          db.prepare(`
            INSERT INTO live_class_participants (id, live_class_id, student_id, last_viewed_slide, is_minimized, is_online, join_status, exit_status, exit_attempts, join_count)
            VALUES (?, ?, ?, ?, 0, 1, 'approved', 'none', 0, 1)
          `).run(uuid(), liveClassId, studentId, lc.current_slide || 1);
        }
      }

      if (lc) {
        socket.emit('sync-state', {
          liveClassId,
          currentSlide: lc.current_slide,
          status: lc.status,
        });
      }

      io.to(room).emit('participants-updated', {
        liveClassId,
        participants: fetchParticipants(liveClassId),
        lastEvent: `${userName || 'User'} joined`,
      });
    });

    socket.on('staff-change-slide', ({ liveClassId, slideNumber }) => {
      if (!liveClassId) return;
      const lc = db.prepare('SELECT total_slides FROM live_classes WHERE id = ?').get(liveClassId);
      if (!lc) return;
      const clamped = Math.max(1, Math.min(Number(slideNumber), lc.total_slides || 1));
      db.prepare('UPDATE live_classes SET current_slide = ? WHERE id = ?').run(clamped, liveClassId);
      io.to(`live:${liveClassId}`).emit('slide-changed', { liveClassId, currentSlide: clamped });
    });

    socket.on('student-state-update', ({ liveClassId, studentId, lastViewedSlide, isMinimized }) => {
      if (!liveClassId || !studentId) return;
      db.prepare(`
        UPDATE live_class_participants
        SET last_viewed_slide = COALESCE(?, last_viewed_slide),
            is_minimized = COALESCE(?, is_minimized),
            last_active_at = datetime('now')
        WHERE live_class_id = ? AND student_id = ?
      `).run(
        lastViewedSlide !== undefined ? Number(lastViewedSlide) : null,
        isMinimized !== undefined ? (isMinimized ? 1 : 0) : null,
        liveClassId,
        studentId
      );
      io.to(`live:${liveClassId}`).emit('participants-updated', {
        liveClassId,
        participants: fetchParticipants(liveClassId),
      });
    });

    // Closing or minimizing the viewer preserves the session; only Staff approval changes exit_status.
    socket.on('leave-live-class', ({ liveClassId, studentId }) => {
      if (!liveClassId) return;
      socket.leave(`live:${liveClassId}`);
      if (studentId) {
        db.prepare(`UPDATE live_class_participants SET last_active_at = datetime('now') WHERE live_class_id = ? AND student_id = ?`)
          .run(liveClassId, studentId);
        io.to(`live:${liveClassId}`).emit('participants-updated', {
          liveClassId,
          participants: fetchParticipants(liveClassId),
        });
      }
    });

    socket.on('disconnect', () => {
      const { liveClassId, studentId } = socket.data || {};
      if (liveClassId && studentId) {
        db.prepare(`UPDATE live_class_participants SET last_active_at = datetime('now') WHERE live_class_id = ? AND student_id = ?`)
          .run(liveClassId, studentId);
      }
    });
  });
}

module.exports = {
  setupLiveClassSocket,
};
