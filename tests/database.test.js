// Database tests
import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Load database module
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KairosDatabase = await import(
  path.join(__dirname, '..', 'src', 'database', 'database.js')
).then(m => m.default);

describe('KairosDatabase', () => {
  let db;
  const testDbPath = path.join(__dirname, 'test.db');

  beforeEach(() => {
    // Create test database
    db = new KairosDatabase(testDbPath);
    db.init();
  });

  afterEach(() => {
    // Clean up
    db.close();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    // Clean up WAL files
    [testDbPath + '-shm', testDbPath + '-wal'].forEach(file => {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    });
  });

  test('initializes database successfully', () => {
    expect(db.isInitialized).toBe(true);
    expect(fs.existsSync(testDbPath)).toBe(true);
  });

  test('creates schema tables', () => {
    const result = db.query(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name",
      []
    );
    expect(result.success).toBe(true);
    expect(result.rows.length).toBeGreaterThan(10); // Should have many tables
    
    // Check for key tables
    const tableNames = result.rows.map(r => r.name);
    expect(tableNames).toContain('users');
    expect(tableNames).toContain('user_settings');
    expect(tableNames).toContain('job_applications');
    expect(tableNames).toContain('chat_conversations');
    expect(tableNames).toContain('chat_messages');
  });

  test('inserts and queries data', () => {
    const insertResult = db.run(
      'INSERT INTO users (username) VALUES (?)',
      ['testuser']
    );
    expect(insertResult.success).toBe(true);
    expect(insertResult.changes).toBe(1);
    expect(insertResult.lastInsertRowid).toBeDefined();

    const queryResult = db.query('SELECT * FROM users WHERE username = ?', ['testuser']);
    expect(queryResult.success).toBe(true);
    expect(queryResult.rows.length).toBe(1);
    expect(queryResult.rows[0].username).toBe('testuser');
  });

  test('handles foreign key constraints', () => {
    // Try to insert job application without user
    const result = db.run(
      'INSERT INTO job_applications (id, user_id, role, company, stage) VALUES (?, ?, ?, ?, ?)',
      ['job-1', 999, 'Engineer', 'Acme', 'applied']
    );
    expect(result.success).toBe(false);
    expect(result.error).toContain('FOREIGN KEY');
  });

  test('executes transactions', () => {
    const operations = [
      { sql: 'INSERT INTO users (username) VALUES (?)', params: ['user1'], type: 'run' },
      { sql: 'INSERT INTO users (username) VALUES (?)', params: ['user2'], type: 'run' },
    ];

    const result = db.transaction(operations);
    expect(result.success).toBe(true);
    expect(result.results.length).toBe(2);

    const queryResult = db.query('SELECT COUNT(*) as count FROM users', []);
    expect(queryResult.rows[0].count).toBe(3); // 2 + default user
  });

  test('rolls back failed transactions', () => {
    const operations = [
      { sql: 'INSERT INTO users (username) VALUES (?)', params: ['user1'], type: 'run' },
      { sql: 'INSERT INTO users (username) VALUES (?)', params: ['user1'], type: 'run' }, // Duplicate - will fail
    ];

    const result = db.transaction(operations);
    expect(result.success).toBe(false);

    // Should not have inserted any users
    const queryResult = db.query('SELECT COUNT(*) as count FROM users', []);
    expect(queryResult.rows[0].count).toBe(1); // Only default user
  });

  test('gets schema version', () => {
    const version = db.getSchemaVersion();
    expect(version).toBe(3); // v3: Added rate limiting and cost control tables
  });
});
