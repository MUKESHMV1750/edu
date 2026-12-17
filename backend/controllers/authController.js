const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../config/db');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const { logAudit } = require('../utils/auditLogger');

const DEFAULT_STUDENT_LOGOUT_LOCK_SECONDS = 6;

function getStudentLogoutLockSeconds() {
  const row = db.prepare(`SELECT value FROM system_settings WHERE key = 'student_logout_lock_seconds'`).get();
  const parsed = Number(row?.value);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_STUDENT_LOGOUT_LOCK_SECONDS;
  return Math.min(86400, Math.round(parsed));
}

function normalizeDobCandidates(input) {
  const trimmed = String(input || '').trim();
  const candidates = new Set([trimmed]);
  const ddmmyyyy = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (ddmmyyyy) {
    candidates.add(`${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`);
  }
  const yyyymmdd = trimmed.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
  if (yyyymmdd) {
    candidates.add(`${yyyymmdd[3]}-${yyyymmdd[2]}-${yyyymmdd[1]}`);
    candidates.add(`${yyyymmdd[1]}-${yyyymmdd[2]}-${yyyymmdd[3]}`);
  }
  return [...candidates];
}

async function login(req, res) {
  try {
    const { identifier, password, role } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username/Register No and Password are required' });
    }

    const cleanId = String(identifier).trim();
    const user = db.prepare(`
      SELECT * FROM users
      WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)
    `).get(cleanId, cleanId);

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (role && user.role !== role) {
      return res.status(403).json({ error: `Account does not belong to the ${role} role` });
    }

    if (!user.is_active) {
      return res.status(403).json({ error: 'Account is deactivated. Contact Administrator.' });
    }

    let passwordValid = bcrypt.compareSync(String(password), user.password_hash);
    if (!passwordValid && user.role === 'student') {
      const candidates = normalizeDobCandidates(password);
      passwordValid = candidates.some((cand) => bcrypt.compareSync(cand, user.password_hash));
    }

    if (!passwordValid) {
      logAudit({
        actorUserId: user.id,
        actorName: user.full_name,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        details: `Failed login attempt for ${cleanId}`,
        ipAddress: req.ip,
      });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    db.prepare(`UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(user.id);

    let profile = null;
    if (user.role === 'student') {
      profile = db.prepare('SELECT * FROM students WHERE user_id = ?').get(user.id);
    } else if (user.role === 'staff') {
      profile = db.prepare('SELECT * FROM staff WHERE user_id = ?').get(user.id);
    }

    // Keep JWT valid (12h) so page does NOT auto-logout; unlock manual student logout after configured delay.
    const expiresIn = process.env.JWT_EXPIRES_IN || '12h';
    const lockSeconds = getStudentLogoutLockSeconds();
    const logoutUnlockAt = user.role === 'student' ? Date.now() + lockSeconds * 1000 : null;
    const token = jwt.sign(
      { userId: user.id, role: user.role, username: user.username, logoutUnlockAt },
      JWT_SECRET,
      { expiresIn }
    );
    const decoded = jwt.decode(token);
    const sessionExpiresAt = decoded?.exp ? decoded.exp * 1000 : null;

    logAudit({
      actorUserId: user.id,
      actorName: user.full_name,
      actorRole: user.role,
      action: 'LOGIN_SUCCESS',
      entityType: 'user',
      entityId: user.id,
      details: `Logged in as ${user.role}${user.role === 'student' ? ` (logout unlocks in ${lockSeconds}s)` : ''}`,
      ipAddress: req.ip,
    });

    res.json({
      token,
      sessionExpiresAt,
      logoutUnlockAt,
      studentLogoutLockSeconds: lockSeconds,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        fullName: user.full_name,
        mustChangePassword: Boolean(user.must_change_password),
        profile,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Login failed', details: err.message });
  }
}

function getMe(req, res) {
  const settingsRows = db.prepare('SELECT key, value FROM system_settings').all();
  const settings = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));
  if (settings.student_logout_lock_seconds === undefined) {
    settings.student_logout_lock_seconds = String(getStudentLogoutLockSeconds());
  }

  res.json({
    sessionExpiresAt: req.tokenExpMs || null,
    logoutUnlockAt: req.logoutUnlockAt || null,
    user: {
      id: req.user.id,
      username: req.user.username,
      email: req.user.email,
      role: req.user.role,
      fullName: req.user.full_name,
      mustChangePassword: Boolean(req.user.must_change_password),
      profile: req.user.profile,
    },
    settings,
  });
}

function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (currentPassword) {
      let valid = bcrypt.compareSync(String(currentPassword), user.password_hash);
      if (!valid && user.role === 'student') {
        valid = normalizeDobCandidates(currentPassword).some((c) => bcrypt.compareSync(c, user.password_hash));
      }
      if (!valid) {
        return res.status(400).json({ error: 'Current password is incorrect' });
      }
    }

    const newHash = bcrypt.hashSync(String(newPassword), 10);
    db.prepare(`UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE id = ?`)
      .run(newHash, req.user.id);

    logAudit({
      actorUserId: req.user.id,
      actorName: req.user.full_name,
      actorRole: req.user.role,
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: req.user.id,
      details: 'User updated login password',
      ipAddress: req.ip,
    });

    res.json({ message: 'Password updated successfully', mustChangePassword: false });
  } catch (err) {
    res.status(500).json({ error: 'Could not update password', details: err.message });
  }
}

module.exports = {
  login,
  getMe,
  changePassword,
};
