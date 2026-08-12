/**
 * SQL classifier tests (src/main/lib/sql-classifier.js).
 */
import { describe, it, expect } from 'vitest';
import { classifySql, isSensitiveSql, SENSITIVE_TABLE_RE } from '../src/main/lib/sql-classifier.js';

describe('classifySql', () => {
  it('rejects non-string input', () => {
    expect(classifySql(null)).toBeNull();
    expect(classifySql(undefined)).toBeNull();
    expect(classifySql({})).toBeNull();
  });

  it('classifies reads and writes', () => {
    expect(classifySql('SELECT * FROM job_applications')).toBe('read');
    expect(classifySql('  SELECT id FROM chat_messages ')).toBe('read');
    expect(classifySql('INSERT INTO job_applications (id) VALUES (?)')).toBe('write');
    expect(classifySql('UPDATE tasks SET done = 1')).toBe('write');
    expect(classifySql('DELETE FROM tasks')).toBe('write');
    expect(classifySql('REPLACE INTO tasks (id) VALUES (2)')).toBe('write');
  });

  it('rejects DDL and unknown statements', () => {
    expect(classifySql('DROP TABLE tasks')).toBeNull();
    expect(classifySql('CREATE TABLE x (id int)')).toBeNull();
    expect(classifySql('ATTACH DATABASE x AS y')).toBeNull();
    expect(classifySql('WITH t AS (SELECT 1) SELECT * FROM t')).toBeNull();
  });

  it('denies crown-jewel tables for both reads and writes', () => {
    expect(classifySql('SELECT * FROM users')).toBeNull();
    expect(classifySql('UPDATE api_keys SET value = ?')).toBeNull();
    expect(classifySql('INSERT INTO sessions (id) VALUES (?)')).toBeNull();
    expect(classifySql('DELETE FROM users WHERE id = 1')).toBeNull();
    expect(classifySql("UPDATE users SET role='admin' WHERE username='x'")).toBeNull();
  });

  it('still allows tables whose name merely contains a sensitive word', () => {
    expect(classifySql('SELECT * FROM user_profiles')).toBe('read');
    expect(classifySql('SELECT * FROM user_sessions')).toBe('read');
    expect(classifySql('SELECT * FROM messages_sessions_list')).toBe('read');
  });
});

describe('isSensitiveSql', () => {
  it('matches the crown-jewel regex', () => {
    expect(isSensitiveSql('select * from users')).toBe(true);
    expect(isSensitiveSql('SELECT * FROM api_keys')).toBe(true);
    expect(isSensitiveSql('SELECT * FROM sessions')).toBe(true);
    expect(isSensitiveSql('SELECT * FROM users_table')).toBe(false);
    expect(isSensitiveSql(null)).toBe(false);
  });

  it('exposes a working regex', () => {
    expect('SELECT * FROM users WHERE x'.match(SENSITIVE_TABLE_RE)).toBeTruthy();
  });
});