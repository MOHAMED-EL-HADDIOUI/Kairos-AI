// Kairos AI v4.0 — Enterprise Multi-Channel Logger Service

const KairosLoggerService = (() => {
  function formatLog(level, channel, msg, details) {
    const timestamp = new Date().toISOString();
    const detailStr = details ? ' ' + JSON.stringify(details) : '';
    return `[${timestamp}] [${level.toUpperCase()}] [${channel.toUpperCase()}] ${msg}${detailStr}\n`;
  }

  return {
    info(channel, msg, details) {
      this.log('info', channel, msg, details);
    },

    warn(channel, msg, details) {
      this.log('warn', channel, msg, details);
    },

    error(channel, msg, details) {
      this.log('error', channel, msg, details);
    },

    log(level, channel, msg, details) {
      const formatted = formatLog(level, channel, msg, details);
      if (typeof console !== 'undefined') {
        const fn =
          level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
        fn(`[${channel}] ${msg}`, details || '');
      }

      // Forward to IPC logger if available
      if (typeof window !== 'undefined' && window.cvgenie && window.cvgenie.appendLog) {
        window.cvgenie.appendLog(channel, formatted).catch(() => {});
      }
    },
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosLoggerService;
} else if (typeof window !== 'undefined') {
  window.KairosLoggerService = KairosLoggerService;
}
