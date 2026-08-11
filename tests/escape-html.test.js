import { describe, it, expect } from 'vitest';

import { escapeHtml, escapeAttr } from '../src/renderer/lib/escape-html.js';

describe('escapeHtml', () => {
  it('escapes & < > " \' (the full HTML special-char set)', () => {
    const out = escapeHtml(`&<>"'`);
    expect(out).toBe('&amp;&lt;&gt;&quot;&#39;');
  });

  it('neutralizes a typical stored-XSS payload', () => {
    const out = escapeHtml('<img src=x onerror=alert(1)><script>alert(1)</script>');
    expect(out).not.toContain('<img');
    expect(out).not.toContain('<script');
    expect(out).not.toContain('alert(1)><');
    expect(out).toContain('&lt;img');
  });

  it('preserves plain text untouched', () => {
    expect(escapeHtml('Hello Kairos AI — résumé 2026')).toBe('Hello Kairos AI — résumé 2026');
  });

  it.each([null, undefined, 0, 42, ['x']])('coerces non-string input %j without throwing', (v) => {
    expect(escapeHtml(v)).toBeTypeOf('string');
  });

  it('escapes quotes for attribute contexts', () => {
    const out = escapeAttr('"><script>alert(1)</script>');
    expect(out).not.toContain('"');
    expect(out).not.toContain('<script');
  });

  it('escapeAttr delegates to escapeHtml semantics', () => {
    expect(escapeAttr('<b>')).toBe('&lt;b&gt;');
  });
});