// Kairos AI - Minimal Sentry transport.
// Zero-dependency client: speaks the Sentry envelope protocol directly so the
// app has remote error telemetry without pulling the SDK into the bundle.
// Disabled (returns null) unless KAIROS_SENTRY_DSN is set.
const crypto = require('crypto');
const os = require('os');

function parseStackTrace(error) {
  const lines = (error.stack || '').split('\n').slice(1);
  return {
    frames: lines
      .map((line) => {
        const m = line.match(/at\s+(.+?)\s+\((.+?):(\d+):(\d+)\)/);
        if (m) {
          return { function: m[1], filename: m[2], lineno: Number(m[3]), colno: Number(m[4]) };
        }
        return { function: line.trim() };
      })
      .filter((f) => f.function),
  };
}

function buildEvent({ eventId, error, message, level, extra }) {
  const timestamp = new Date().toISOString();
  const event = {
    event_id: eventId,
    timestamp,
    platform: 'node',
    level: level || 'error',
    server_name: os.hostname(),
    release: process.env.KAIROS_VERSION || undefined,
    contexts: {
      os: { name: process.platform, version: os.release() },
      runtime: { name: 'node', version: process.version },
    },
  };
  if (error) {
    event.message = error.message || String(error);
    event.exception = {
      values: [
        {
          type: error.name || 'Error',
          value: error.message || String(error),
          stacktrace: error.stack ? parseStackTrace(error) : undefined,
        },
      ],
    };
  } else if (message) {
    event.message = message;
  }
  if (extra && Object.keys(extra).length) event.extra = extra;
  return event;
}

/**
 * Returns a capture API or null when no usable DSN is configured.
 */
function initSentry({
  dsn = process.env.KAIROS_SENTRY_DSN,
  environment = process.env.NODE_ENV === 'development' ? 'development' : 'production',
  logger = console,
} = {}) {
  if (!dsn) return null;
  let parsed;
  try {
    parsed = new URL(dsn);
  } catch {
    logger.warn('[Sentry] invalid DSN, telemetry disabled');
    return null;
  }
  const projectId = parsed.pathname.split('/').filter(Boolean).pop();
  if (!projectId) {
    logger.warn('[Sentry] DSN missing project id, telemetry disabled');
    return null;
  }
  const envelopeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`;

  const send = async (event) => {
    try {
      const header = JSON.stringify({ event_id: event.event_id, sent_at: new Date().toISOString(), dsn });
      const item = JSON.stringify(event);
      const itemHeader = JSON.stringify({
        type: 'event',
        content_type: 'application/json',
        length: Buffer.byteLength(item),
      });
      const body = Buffer.from(`${header}\n${itemHeader}\n${item}`);
      const response = await fetch(envelopeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-sentry-envelope' },
        body,
      });
      if (!response.ok && response.status >= 400) {
        logger.error('[Sentry] send failed:', response.status);
      }
      return event.event_id;
    } catch (error) {
      logger.error('[Sentry] transport error:', error.message);
      return null;
    }
  };

  return {
    enabled: true,
    environment,
    captureException: (error, extra = {}) =>
      send(buildEvent({ eventId: crypto.randomBytes(16).toString('hex'), error, extra })),
    captureMessage: (message, extra = {}) =>
      send(buildEvent({ eventId: crypto.randomBytes(16).toString('hex'), message, level: 'info', extra })),
  };
}

module.exports = { initSentry, buildEvent, parseStackTrace };