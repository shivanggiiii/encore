const { AuditLog, createWithId } = require('../models');

// Writes an entry to audit_logs (shown to Admin as "System logs, Audit data").
// Never throws: a logging problem must not break the request. Use: await logAction(...)
async function logAction(userId, activity, status = 'SUCCESS') {
  try {
    await createWithId(AuditLog, 'audit_logs', 'log_id', { user_id: userId || null, activity, action_status: status });
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
}

module.exports = { logAction };
