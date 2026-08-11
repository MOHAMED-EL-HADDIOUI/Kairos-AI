const SENSITIVE_TABLE_RE = /(^|[^a-zA-Z_])(users|sessions|api_keys)([^a-zA-Z_]|$)/i;

function isSensitiveSql(sql) {
  return typeof sql === 'string' && SENSITIVE_TABLE_RE.test(sql);
}

/**
 * Classify a SQL statement as 'read', 'write', or null (denied).
 * Crown-jewel tables (users, sessions, api_keys) are denied outright.
 */
function classifySql(sql) {
  if (typeof sql !== 'string') return null;
  if (isSensitiveSql(sql)) return null; // Crown-jewel tables are denied outright
  const trimmed = sql.trim().toUpperCase();
  if (trimmed.startsWith('SELECT')) return 'read';
  return ['INSERT', 'UPDATE', 'DELETE', 'REPLACE'].some((op) => trimmed.startsWith(op))
    ? 'write'
    : null;
}

module.exports = { SENSITIVE_TABLE_RE, isSensitiveSql, classifySql };