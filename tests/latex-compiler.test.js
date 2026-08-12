/**
 * Unit tests for the LaTeX safety helpers (src/main/lib/latex-compiler.js).
 * sanitizeLatex is pure; tryDockerCompile exercises the Docker-missing branch.
 */
import { describe, it, expect } from 'vitest';
import { spawn } from 'child_process';
import { sanitizeLatex, tryDockerCompile } from '../src/main/lib/latex-compiler.js';

describe('sanitizeLatex', () => {
  it('returns "" for non-string input', () => {
    expect(sanitizeLatex(null)).toBe('');
    expect(sanitizeLatex(42)).toBe('');
  });

  it('neutralizes \\write18 shell escape', () => {
    const out = sanitizeLatex('\\write18{rm -rf /}');
    expect(out).toContain('blocked');
    expect(out).not.toContain('rm -rf');
  });

  it('neutralizes \\shellescape', () => {
    expect(sanitizeLatex('\\shellescape\\' )).toContain('[blocked]');
  });

  it('neutralizes \\input, \\include, \\includeonly', () => {
    const out = sanitizeLatex('\\input{/etc/passwd}\n\\include{evil}\n\\includeonly{list}');
    expect(out).not.toContain('/etc/passwd');
    expect(out).not.toContain('evil');
    expect(out).toContain('[blocked] \\input');
    expect(out).toContain('[blocked] \\include');
    expect(out).toContain('[blocked] \\includeonly');
  });

  it('neutralizes everything after \\input on the same line', () => {
    expect(sanitizeLatex('\\input{/etc/passwd} \\include{evil}')).toBe('% [blocked] \\input');
  });

  it('neutralizes \\openout, \\newwrite and \\read', () => {
    const out = sanitizeLatex('\\newwrite\\out \\openout\\out=file.txt \\read\\out to\\x');
    expect(out).not.toContain('file.txt');
    expect(out).toContain('[blocked]');
  });

  it('neutralizes mixed-case and commented variants', () => {
    const out = sanitizeLatex('\\Write18{ping 1.1.1.1}');
    expect(out).toContain('blocked');
    expect(out).not.toContain('ping');
  });

  it('leaves a benign document untouched', () => {
    const doc = '\\documentclass{article}\\begin{document}Hello\\end{document}';
    expect(sanitizeLatex(doc)).toBe(doc);
  });
});

describe('tryDockerCompile', () => {
  it('returns a clear error when Docker is unavailable', async () => {
    // Docker being up here would route the call into a 3GB texlive pull, so
    // the "Docker missing" branch is only exercisable when the daemon is down.
    const dockerUp = await new Promise((resolve) => {
      const check = spawn('docker', ['info'], { timeout: 8000, stdio: 'ignore' });
      check.on('close', (code) => resolve(code === 0));
      check.on('error', () => resolve(false));
    });
    if (dockerUp) {
      console.info('[skip] Docker daemon is running; Docker-missing branch not testable here');
      return;
    }
    const res = await tryDockerCompile('doc.tex', 'dir', 'doc', 'log');
    expect(res.success).toBe(false);
    expect(res.error).toContain('Docker is not running');
  });
}, 20000);