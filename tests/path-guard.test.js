/**
 * Path traversal defence tests (src/main/lib/path-guard.js).
 */
import { describe, it, expect } from 'vitest';
import path from 'path';
import os from 'os';
import { isPathAllowed } from '../src/main/lib/path-guard.js';

const tempDir = path.resolve(path.join(os.tmpdir(), 'kairos-ai'));

describe('isPathAllowed', () => {
  it('rejects null, undefined and non-string input', () => {
    expect(isPathAllowed(null)).toBe(false);
    expect(isPathAllowed(undefined)).toBe(false);
    expect(isPathAllowed(42)).toBe(false);
    expect(isPathAllowed(['a'])).toBe(false);
  });

  it('rejects null bytes and oversized paths', () => {
    expect(isPathAllowed('a\x00b')).toBe(false);
    expect(isPathAllowed('x'.repeat(2049))).toBe(false);
  });

  it('allows files directly inside the allowed temp dir', () => {
    expect(isPathAllowed(path.join(tempDir, 'resume.pdf'))).toBe(true);
    expect(isPathAllowed(tempDir)).toBe(true);
  });

  it('rejects paths outside the allowed temp dir', () => {
    expect(isPathAllowed('C:\\Windows\\system32\\evil.dll')).toBe(false);
    expect(isPathAllowed(process.env.USERPROFILE || 'C:\\Users\\x')).toBe(false);
  });

  it('rejects traversal attempts that resolve outside', () => {
    const nested = path.join(tempDir, 'doc.pdf');
    expect(isPathAllowed(path.join(nested, '..', '..', 'outside.txt'))).toBe(false);
    expect(isPathAllowed(path.join(tempDir, '..', 'kairos-ai-evil'))).toBe(false);
  });

  it('rejects sibling prefixes (kairos-ai-evil)', () => {
    const sibling = path.join(os.tmpdir(), 'kairos-ai-evil', 'x.txt');
    expect(isPathAllowed(sibling)).toBe(false);
  });
});