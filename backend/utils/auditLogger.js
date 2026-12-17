const { db, uuid } = require('../config/db');

function logAudit({ actorUserId = null, actorName = 'System', actorRole = 'system', action, entityType = null, entityId = null, details = '', ipAddress = null }) {
  try {
    db.prepare(`
      INSERT INTO audit_logs (id, actor_user_id, actor_name, actor_role, action, entity_type, entity_id, details, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(uuid(), actorUserId, actorName, actorRole, action, entityType, entityId, details, ipAddress);
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

module.exports = { logAudit };
