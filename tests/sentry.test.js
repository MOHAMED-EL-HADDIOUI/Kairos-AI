import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initSentry, buildEvent, parseStackTrace } from '../src/main/lib/sentry.js';
import ErrorHandler from '../src/main/error-handler.js';

function makeApp() {
  return { getPath: () => 'C:\\temp\\kairos-test-sentry', getVersion: () => '1.0.0' };
}

describe('initSentry', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200 })));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.KAIROS_SENTRY_DSN;
  });

  it('returns null without a DSN', () => {
    expect(initSentry({ dsn: undefined })).toBeNull();
    expect(initSentry({})).toBeNull();
  });

  it('returns null for an invalid DSN', () => {
    expect(initSentry({ dsn: 'not-a-url' })).toBeNull();
    expect(initSentry({ dsn: 'https://example.com' })).toBeNull();
  });

  it('returns an enabled API for a valid DSN', () => {
    const s = initSentry({ dsn: 'https://abc@ingest.sentry.io/1234567', logger: { warn: () => {} } });
    expect(s).not.toBeNull();
    expect(s.enabled).toBe(true);
  });

  it('postNetwork posts a valid envelope on captureException', async () => {
    const s = initSentry({ dsn: 'https://abc@ingest.sentry.io/1234567', logger: { warn: () => {} } });
    const err = new Error('boom');
    err.stack = 'Error: boom\n    at runner (C:\\app\\main.js:42:10)';
    const id = await s.captureException(err, { error_type: 'uncaughtException' });
    expect(id).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe('https://ingest.sentry.io/api/1234567/envelope/');
    expect(opts.method).toBe('POST');
    expect(opts.headers['Content-Type']).toBe('application/x-sentry-envelope');
    const [headerLine, itemHeaderLine, itemLine] = opts.body.toString().split('\n');
    const header = JSON.parse(headerLine);
    expect(header.dsn).toBe('https://abc@ingest.sentry.io/1234567');
    expect(header.event_id).toMatch(/^[0-9a-f]{32}$/);
    JSON.parse(itemHeaderLine); // throws if malformed
    const item = JSON.parse(itemLine);
    expect(item.extra.error_type).toBe('uncaughtException');
    expect(item.exception.values[0].value).toBe('boom');
    expect(item.exception.values[0].stacktrace.frames[0].filename).toBe('C:\\app\\main.js');
    expect(item.exception.values[0].stacktrace.frames[0].lineno).toBe(42);
  });

  it('captureMessage sends an info-level event without exception', async () => {
    const s = initSentry({ dsn: 'https://abc@ingest.sentry.io/1234567', logger: { warn: () => {} } });
    await s.captureMessage('auto-update installed', { version: '2.0.0' });
    const [, opts] = fetch.mock.calls[0];
    const item = JSON.parse(opts.body.toString().split('\n')[2]);
    expect(item.level).toBe('info');
    expect(item.message).toBe('auto-update installed');
    expect(item.exception).toBeUndefined();
  });

  it('handles transport failures without throwing', async () => {
    const s = initSentry({ dsn: 'https://abc@ingest.sentry.io/1234567', logger: { warn: () => {}, error: () => {} } });
    fetch.mockRejectedValueOnce(new Error('network down'));
    const id = await s.captureException(new Error('x'));
    expect(id).toBeNull();
  });
});

describe('ErrorHandler Sentry hook', () => {
  let app;
  beforeEach(() => {
    app = makeApp();
  });

  it('reports main process errors to the sentry hook', async () => {
    const sentry = { captureException: vi.fn(() => Promise.resolve('id')) };
    const db = { isInitialized: false, run: vi.fn(), query: vi.fn(() => []) };
    const handler = new ErrorHandler(app, db, sentry);
    await handler.handleMainProcessError('uncaughtException', new Error('oh no'), { origin: 'test' });
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    const [err, extra] = sentry.captureException.mock.calls[0];
    expect(err.message).toBe('oh no');
    expect(extra.error_type).toBe('uncaughtException');
  });

  it('does not report when no sentry hook is provided', async () => {
    const db = { isInitialized: false, run: vi.fn(), query: vi.fn(() => []) };
    const handler = new ErrorHandler(app, db);
    await handler.handleMainProcessError('uncaughtException', new Error('oh no'));
    vi.restoreAllMocks();
  });

  it('reports renderer errors with the error category', async () => {
    const sentry = { captureException: vi.fn(() => Promise.resolve('id')) };
    const db = { isInitialized: false, run: vi.fn(), query: vi.fn(() => []) };
    const handler = new ErrorHandler(app, db, sentry);
    await handler.handleRendererError({ message: 'renderer crash', error_code: 'E42' });
    expect(sentry.captureException).toHaveBeenCalledTimes(1);
    const [err, extra] = sentry.captureException.mock.calls[0];
    expect(err.message).toBe('renderer crash');
    expect(extra.error_category).toBeTruthy();
  });
});

describe('buildEvent / parseStackTrace', () => {
  it('builds a minimal event without a real error', () => {
    const e = buildEvent({ eventId: 'a'.repeat(32), dsn: 'x', message: 'hello' });
    expect(e.platform).toBe('node');
    expect(e.contexts.os.name).toBeTruthy();
  });

  it('tolerates stack lines without frame details', () => {
    const frames = parseStackTrace({ stack: 'Error: x\n    at top' });
    expect(frames.frames[0].function).toBe('at top');
  });
});