/**
 * Tests for the real repository layer: src/repositories/base-repository.js
 *
 * This file had no coverage at all, despite carrying two security controls that
 * every repository inherits — the table-name whitelist and the column-name
 * guard. SQLite cannot parameterize identifiers, so both are interpolated into
 * SQL and both must reject anything that is not a plain identifier.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import BaseRepository from '../src/repositories/base-repository.js';

/** Records every statement so we can assert on the SQL that would be executed. */
function makeFakeDb(rows = []) {
  return {
    calls: [],
    async query(sql, params) {
      this.calls.push({ sql, params });
      return { success: true, rows };
    },
  };
}

function makeRepo(table = 'chat_conversations', rows = []) {
  const repo = new BaseRepository(table);
  repo.db = makeFakeDb(rows);
  return repo;
}

describe('KairosBaseRepository — table name whitelist', () => {
  it('accepts every whitelisted table', () => {
    for (const table of BaseRepository.ALLOWED_TABLES) {
      expect(() => new BaseRepository(table)).not.toThrow();
    }
  });

  it('rejects a table that is not on the whitelist', () => {
    expect(() => new BaseRepository('sqlite_master')).toThrow(/Invalid table name/);
    expect(() => new BaseRepository('')).toThrow(/Invalid table name/);
    expect(() => new BaseRepository(undefined)).toThrow(/Invalid table name/);
  });

  it('rejects an injection payload dressed up as a table name', () => {
    expect(() => new BaseRepository('users; DROP TABLE users; --')).toThrow(/Invalid table name/);
    expect(() => new BaseRepository('users WHERE 1=1')).toThrow(/Invalid table name/);
  });

  it('is case sensitive — no bypass via casing', () => {
    expect(() => new BaseRepository('USERS')).toThrow(/Invalid table name/);
  });
});

describe('KairosBaseRepository — column name guard', () => {
  const PAYLOADS = [
    'title = 1; DROP TABLE chat_conversations; --',
    'title" = 1, "x',
    'title WHERE 1=1',
    '1title',
    'ti tle',
    'title;',
    '',
  ];

  it('rejects unsafe column names on insert', async () => {
    for (const payload of PAYLOADS) {
      const repo = makeRepo();
      await expect(repo.insert({ [payload]: 'x' })).rejects.toThrow(/Unsafe column name/);
      // Nothing may reach the database.
      expect(repo.db.calls).toHaveLength(0);
    }
  });

  it('rejects unsafe column names on update', async () => {
    for (const payload of PAYLOADS) {
      const repo = makeRepo();
      await expect(repo.update('some-id', { [payload]: 'x' })).rejects.toThrow(
        /Unsafe column name/
      );
      expect(repo.db.calls).toHaveLength(0);
    }
  });

  it('allows ordinary identifiers', async () => {
    const repo = makeRepo();
    await repo.insert({ title: 'Hello', user_id: 3, _draft: 1, model2: 'x' });
    expect(repo.db.calls).toHaveLength(1);
    expect(repo.db.calls[0].sql).toContain('"title"');
    expect(repo.db.calls[0].sql).toContain('"user_id"');
  });
});

describe('KairosBaseRepository — CRUD behaviour', () => {
  let repo;

  beforeEach(() => {
    repo = makeRepo();
  });

  it('parameterizes every value it writes', async () => {
    await repo.insert({ title: "Robert'); DROP TABLE users;--", user_id: 1 });

    const { sql, params } = repo.db.calls[0];
    // The payload must travel as a bound parameter, never inside the SQL text.
    expect(sql).not.toContain('DROP TABLE');
    expect(params).toContain("Robert'); DROP TABLE users;--");
    expect(sql).toMatch(/VALUES \(\?, \?, \?\)/);
  });

  it('generates an id when none is supplied and honours one that is', async () => {
    const generated = await repo.insert({ title: 'a' });
    expect(typeof generated.id).toBe('string');
    expect(generated.id.length).toBeGreaterThan(0);

    const supplied = await repo.insert({ id: 'fixed-id', title: 'a' });
    expect(supplied.id).toBe('fixed-id');
    // The explicit id must not also be written as a normal column.
    expect(repo.db.calls[1].sql).not.toContain('"id"');
  });

  it('serializes object values to JSON', async () => {
    await repo.insert({ title: 'a', metadata: { tags: ['x', 'y'] } });
    expect(repo.db.calls[0].params).toContain('{"tags":["x","y"]}');
  });

  it('excludes soft-deleted rows from findById', async () => {
    await repo.findById('abc');
    expect(repo.db.calls[0].sql).toContain('deleted_at IS NULL');
    expect(repo.db.calls[0].params).toEqual(['abc']);
  });

  it('returns null from findById without querying when id is missing', async () => {
    expect(await repo.findById(null)).toBeNull();
    expect(await repo.findById(undefined)).toBeNull();
    expect(await repo.findById('')).toBeNull();
    expect(repo.db.calls).toHaveLength(0);
  });

  it('excludes soft-deleted rows from findAll and from an update', async () => {
    await repo.findAll();
    expect(repo.db.calls[0].sql).toContain('WHERE deleted_at IS NULL');

    await repo.update('abc', { title: 'x' });
    expect(repo.db.calls[1].sql).toContain('deleted_at IS NULL');
  });

  it('scopes findAll with a caller condition without dropping the soft-delete filter', async () => {
    await repo.findAll('user_id = ?', [7]);
    expect(repo.db.calls[0].sql).toContain('WHERE deleted_at IS NULL AND (user_id = ?)');
    expect(repo.db.calls[0].params).toEqual([7]);
  });

  it('stamps updated_at on update', async () => {
    await repo.update('abc', { title: 'x' });
    expect(repo.db.calls[0].sql).toContain("updated_at = strftime('%s','now')");
    expect(repo.db.calls[0].params).toEqual(['x', 'abc']);
  });

  it('soft deletes instead of issuing a DELETE', async () => {
    await repo.softDelete('abc');
    expect(repo.db.calls[0].sql).toContain('SET deleted_at =');
    expect(repo.db.calls[0].sql).not.toContain('DELETE');
    expect(repo.db.calls[0].params).toEqual(['abc']);
  });

  it('returns an empty array when findAll yields no rows', async () => {
    expect(await repo.findAll()).toEqual([]);
  });

  it('generates distinct ids', async () => {
    const ids = new Set();
    for (let i = 0; i < 200; i++) ids.add(repo.generateUUID());
    expect(ids.size).toBe(200);
  });
});

describe('KairosBaseRepository — findAll condition allowlist', () => {
  /** Every payload here must be rejected before any SQL is built or executed. */
  const UNSAFE_CONDITIONS = [
    // Statement terminators and comment markers.
    '1; DROP TABLE users',
    'user_id = ? -- comment',
    'x /* block comment */ = 1',
    // UNION-based extraction against the wrapped WHERE clause:
    // `WHERE deleted_at IS NULL AND (1) UNION SELECT password_hash FROM users`
    '1) UNION SELECT password_hash FROM users WHERE (1=1',
    '1 UNION SELECT password_hash FROM users',
    // Statement-shaping keywords, even when they look like plain text.
    'user_id = 1 SELECT 1',
    'FROM users',
    'DROP TABLE chat_conversations',
    'ATTACH DATABASE \'x\' AS y',
    'PRAGMA user_version',
    'VACUUM',
    'REINDEX users',
    'UPDATE chat_conversations SET title = ?',
    // Reserved characters outside the allowlist.
    'user_id = ? | 1 = 1',
    'user_id = ${1}',
    'user_id = `x`',
  ];

  it('rejects SQL-injection payloads before anything reaches the database', async () => {
    for (const condition of UNSAFE_CONDITIONS) {
      const repo = makeRepo();
      await expect(repo.findAll(condition, [])).rejects.toThrow(/Unsafe findAll condition/);
      expect(repo.db.calls, `condition leaked through: ${condition}`).toHaveLength(0);
    }
  });

  it('rejects truthy non-string conditions rather than interpolating them', async () => {
    const repo = makeRepo();
    await expect(repo.findAll(42)).rejects.toThrow(/Invalid findAll condition/);
    expect(repo.db.calls).toHaveLength(0);
  });

  it('treats null/undefined/empty as "no condition" (same as the default)', async () => {
    const repo = makeRepo();
    await repo.findAll(null);
    await repo.findAll(undefined);
    await repo.findAll('');
    expect(repo.db.calls).toHaveLength(3);
    for (const call of repo.db.calls) {
      expect(call.sql).toContain('WHERE deleted_at IS NULL');
      expect(call.sql).not.toContain('AND (');
    }
  });

  it('accepts plain boolean expressions with placeholders', async () => {
    const repo = makeRepo();
    await repo.findAll('user_id = ?', [7]);
    expect(repo.db.calls[0].sql).toContain('WHERE deleted_at IS NULL AND (user_id = ?)');

    await repo.findAll("status = 'active' AND company = ?", ['acme']);
    expect(repo.db.calls[1].sql).toContain(
      "WHERE deleted_at IS NULL AND (status = 'active' AND company = ?)"
    );
    expect(repo.db.calls[1].params).toEqual(['acme']);
  });

  it('allows boolean/comparison keywords that cannot reshape the statement', async () => {
    const repo = makeRepo();
    await repo.findAll('user_id = ? OR role IN (?, ?)', [1, 'a', 'b']);
    await repo.findAll('score >= ? AND score < ?', [10, 20]);
    expect(repo.db.calls).toHaveLength(2);
  });
});
