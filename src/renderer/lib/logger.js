// CVGenie — Structured Logger
const LOG_LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLevel = LOG_LEVELS[window?.localStorage?.cvgenie_log_level || 'info'] ?? 1;

function formatTimestamp() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function createLogger(context) {
  function log(level, message, data) {
    if (LOG_LEVELS[level] < currentLevel) return;
    const entry = {
      t: formatTimestamp(),
      l: level,
      ctx: context,
      msg: message,
    };
    if (data !== undefined) entry.d = data;
    const line = `[${entry.t}] ${level.toUpperCase()} [${context}] ${message}`;
    if (data !== undefined) {
      console[level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log'](line, data);
    } else {
      console[level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log'](line);
    }
  }

  return {
    debug: (msg, data) => log('debug', msg, data),
    info: (msg, data) => log('info', msg, data),
    warn: (msg, data) => log('warn', msg, data),
    error: (msg, data) => log('error', msg, data),
  };
}

const Logger = {
  create: createLogger,
};

if (typeof window !== 'undefined') window.Logger = Logger;
