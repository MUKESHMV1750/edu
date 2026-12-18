const jwt = require('jsonwebtoken');
const { db } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'sedms_annamalai_cse_super_secret_key_2026';
if ((process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production') && !process.env.JWT_SECRET) {
  console.warn('[Security Warning] JWT_SECRET environment variable is not set; using fallback key.');
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = (authHeader && authHeader.split(' ')[1]) || req.query.token;

  if (!token) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db.prepare('SELECT id, username, email, role, full_name, is_active, must_change_password FROM users WHERE id = ?').get(decoded.userId);

    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'User account is inactive or does not exist' });
    }

    let profile = null;
    if (user.role === 'student') {
      profile = db.prepare('SELECT * FROM students WHERE user_id = ?').get(user.id);
    } else if (user.role === 'staff') {
      profile = db.prepare('SELECT * FROM staff WHERE user_id = ?').get(user.id);
    }

    req.tokenExpMs = decoded.exp ? decoded.exp * 1000 : null;
    req.logoutUnlockAt = decoded.logoutUnlockAt || null;
    req.user = {
      ...user,
      studentId: profile && user.role === 'student' ? profile.id : null,
      staffId: profile && user.role === 'staff' ? profile.id : null,
      profile,
    };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please log in again.', code: 'SESSION_EXPIRED' });
    }
    return res.status(401).json({ error: 'Invalid authentication token' });
  }
}

module.exports = {
  authenticateToken,
  JWT_SECRET,
};
