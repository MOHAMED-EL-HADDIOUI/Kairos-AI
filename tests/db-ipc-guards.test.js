/**
 * Guards on the raw database IPC channels.
 *
 * The app does not use src/repositories/* — nothing in src/main or in any
 * index.html script tag requires it, so the whitelist enforced by
 * base-repository.test.js protects code that never runs. The shipping data
 * path is db:query / db:run / db:transaction in src/main/main.js, and that is
 * what these tests cover.
 *
 * main.js cannot be imported: requiring it boots Electron. So the handlers are
 * checked at the source level, and classifySql — the function that decides
 * whether a renderer-supplied statement reaches better-sqlite3's prepare() —
 * is extracted and executed for real.
 */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const MAIN_JS = path.join(process.cwd(), 'src', 'main', 'main.js');
const source = fs.readFileSync(MAIN_JS, 'utf8');

/**
 * Slice out the source text of one `ipcMain.handle('<channel>', ...)` call.
 *
 * Unlike handlerBody(), this tolerates destructured handler parameters
 * (`(event, { a, b }) => {`), whose braces would fool naive brace matching.
 * The handler ends where the next `ipcMain.handle(` call begins.
 */
function handlerRegion(channel) {
  const start = source.indexOf(`ipcMain.handle('${channel}'`);
  if (start === -1) return null;
  const next = source.indexOf('ipcMain.handle(', start + 10);
  const end = next === -1 ? source.length : next;
  return source.slice(start, end);
}

/** Slice out one `ipcMain.handle('<channel>', ...)` call by brace matching. */
function handlerBody(channel) {
  const start = source.indexOf(`ipcMain.handle('${channel}'`);
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}

/** Pull the sensitive-table guard + classifySql out of main.js and make them callable. */
function extractClassifySql() {
  // classifySql delegates to isSensitiveSql, which reads SENSITIVE_TABLE_RE,
  // so all three declarations must be extracted together.
  const reStart = source.indexOf('const SENSITIVE_TABLE_RE =');
  const reEnd = source.indexOf(';', reStart) + 1;
  expect(reStart, 'SENSITIVE_TABLE_RE not found in main.js').toBeGreaterThan(-1);

  const isFnStart = source.indexOf('function isSensitiveSql(');
  expect(isFnStart, 'isSensitiveSql not found in main.js').toBeGreaterThan(-1);
  let depth = 0;
  let isFnEnd = -1;
  for (let i = source.indexOf('{', isFnStart); i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) {
        isFnEnd = i + 1;
        break;
      }
    }
  }

  const fnStart = source.indexOf('function classifySql(');
  expect(fnStart, 'classifySql not found in main.js').toBeGreaterThan(-1);
  depth = 0;
  let fnEnd = -1;
  for (let i = source.indexOf('{', fnStart); i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) {
        fnEnd = i + 1;
        break;
      }
    }
  }

  const text =
    source.slice(reStart, reEnd) +
    source.slice(isFnStart, isFnEnd) +
    source.slice(fnStart, fnEnd) +
    '; return classifySql;';
  return new Function(text)();
}

const DB_CHANNELS = ['db:query', 'db:run', 'db:transaction', 'db:backup'];

describe('database IPC channels — session validation', () => {
  it('every db:* channel exists (canary: the slicer actually found them)', () => {
    for (const channel of DB_CHANNELS) {
      expect(handlerBody(channel), `${channel} handler not found`).toBeTruthy();
    }
  });

  it.each(DB_CHANNELS)('%s validates the session before touching the database', (channel) => {
    const body = handlerBody(channel);
    expect(body).toContain('authService.validateSession(event.sender.id)');
    expect(body).toMatch(/Not authenticated/);
  });

  it.each(DB_CHANNELS)('%s rejects before it reaches db.*', (channel) => {
    const body = handlerBody(channel);
    const guardAt = body.indexOf('validateSession');
    const dbCallAt = body.search(/\bdb\.(query|run|transaction|backup)\(/);
    expect(guardAt).toBeGreaterThan(-1);
    expect(dbCallAt).toBeGreaterThan(-1);
    expect(guardAt).toBeLessThan(dbCallAt);
  });

  it('db:transaction validates each operation, not just the array', () => {
    const body = handlerBody('db:transaction');
    // Must consult classifySql per operation — a bare array/shape check is
    // what let arbitrary DDL through before.
    expect(body).toContain('classifySql(op.sql)');
    // And the declared type must be reconciled with the statement, so a write
    // cannot be smuggled through as type:'query'.
    expect(body).toMatch(/op\.type === 'query'/);
  });
});

describe('classifySql', () => {
  const classifySql = extractClassifySql();

  it('accepts the five CRUD verbs', () => {
    expect(classifySql('SELECT * FROM job_applications')).toBe('read');
    expect(classifySql('  select 1  ')).toBe('read');
    expect(classifySql('INSERT INTO job_applications (a) VALUES (?)')).toBe('write');
    expect(classifySql('update job_applications set a = ?')).toBe('write');
    expect(classifySql('DELETE FROM job_applications WHERE id = ?')).toBe('write');
    expect(classifySql('REPLACE INTO job_applications VALUES (?)')).toBe('write');
  });

  it('denies reads on crown-jewel tables (users, sessions, api_keys)', () => {
    expect(classifySql('SELECT * FROM users')).toBeNull();
    expect(classifySql('SELECT password_hash FROM users WHERE id = ?')).toBeNull();
    expect(classifySql('SELECT * FROM sessions')).toBeNull();
    expect(classifySql('SELECT * FROM api_keys')).toBeNull();
    expect(classifySql('UPDATE users SET role = ?')).toBeNull();
    expect(classifySql('INSERT INTO api_keys (key) VALUES (?)')).toBeNull();
  });

  it('does not over-match similar table names (user_settings stays usable)', () => {
    expect(classifySql('SELECT * FROM user_settings')).toBe('read');
    expect(classifySql('UPDATE user_settings SET theme = ?')).toBe('write');
    expect(classifySql('SELECT * FROM api_usage')).toBe('read');
  });

  it('rejects DDL, pragmas and attach — the statements prepare() would happily run', () => {
    expect(classifySql('DROP TABLE users')).toBeNull();
    expect(classifySql('ALTER TABLE users RENAME TO x')).toBeNull();
    expect(classifySql('CREATE TABLE evil (a)')).toBeNull();
    expect(classifySql("ATTACH DATABASE '/tmp/x.db' AS x")).toBeNull();
    expect(classifySql('PRAGMA key = 1')).toBeNull();
    expect(classifySql('VACUUM')).toBeNull();
    expect(classifySql('DETACH x')).toBeNull();
  });

  it('rejects non-strings and empty input rather than throwing', () => {
    expect(classifySql(undefined)).toBeNull();
    expect(classifySql(null)).toBeNull();
    expect(classifySql(42)).toBeNull();
    expect(classifySql({})).toBeNull();
    expect(classifySql('')).toBeNull();
    expect(classifySql('   ')).toBeNull();
  });
});

describe('filesystem / LaTeX / dialog IPC — session validation', () => {
  const FILE_CHANNELS = [
    'fs:writeFile',
    'fs:readFile',
    'fs:mkdir',
    'latex:compile',
    'latex:getPdfBase64',
    'dialog:openCV',
  ];

  it.each(FILE_CHANNELS)('%s rejects unauthenticated callers before touching files', (channel) => {
    const body = handlerBody(channel);
    expect(body, `${channel} handler not found`).toBeTruthy();
    // The session check must precede the path check and any fs/dialog access.
    const guardAt = body.indexOf('sessionUserId(event)');
    const fsAccessAt = body.search(/\.(writeFile|readFile|mkdir|compile|getPdfBase64|showOpenDialog)\(/);
    expect(guardAt, `${channel} must call sessionUserId(event)`).toBeGreaterThan(-1);
    expect(fsAccessAt, `${channel} must reach a fs/dialog call`).toBeGreaterThan(-1);
    expect(guardAt).toBeLessThan(fsAccessAt);
  });
});

describe('auth:updatePassword — old-password bypass (audit §2)', () => {
  it('rejects an empty/null old password unconditionally', () => {
    const body = handlerRegion('auth:updatePassword');
    expect(body, 'auth:updatePassword handler not found').toBeTruthy();

    // The guard must fail closed: an empty oldPassword must not skip the check.
    expect(body).toContain('if (!user)');
    expect(body).not.toMatch(/!user\s*&&\s*oldPassword/);
    expect(body).toContain('Current password is incorrect');
  });

  it('verifies the old password against the session user, not renderer input', () => {
    const body = handlerRegion('auth:updatePassword');
    // Username comes from the session object; the renderer only supplies the
    // password pair.
    expect(body).toContain('authService.getSession(event.sender.id)');
    expect(body).toContain('authService.validateUser(session.username, oldPassword)');
    expect(body).not.toContain('validateUser(event.');
  });
});
