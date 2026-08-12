import { describe, it, expect } from 'vitest';
import KairosI18nEN from '../src/i18n/en.js';
import KairosI18nFR from '../src/i18n/fr.js';
import KairosI18nAR from '../src/i18n/ar.js';

function flattenKeys(obj, prefix = '', out = []) {
  for (const key of Object.keys(obj || {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof obj[key] === 'object' && obj[key] !== null) {
      flattenKeys(obj[key], path, out);
    } else {
      out.push(path);
    }
  }
  return out;
}

describe('i18n dictionaries', () => {
  const enKeys = flattenKeys(KairosI18nEN);
  const frKeys = flattenKeys(KairosI18nFR);
  const arKeys = flattenKeys(KairosI18nAR);

  it('has a non-empty English dictionary', () => {
    expect(enKeys.length).toBeGreaterThan(0);
  });

  it('keeps French keys in sync with English', () => {
    const missing = enKeys.filter((k) => !frKeys.includes(k));
    const extra = frKeys.filter((k) => !enKeys.includes(k));
    expect(missing).toEqual([]);
    expect(extra).toEqual([]);
  });

  it('keeps Arabic keys in sync with English', () => {
    const missing = arKeys.filter((k) => !enKeys.includes(k));
    const extra = arKeys.filter((k) => !enKeys.includes(k));
    expect(missing).toEqual([]);
    expect(extra).toEqual([]);
  });

  it('has no empty or keyPath-like values', () => {
    for (const [lang, dict] of [
      ['en', KairosI18nEN],
      ['fr', KairosI18nFR],
      ['ar', KairosI18nAR],
    ]) {
      for (const key of flattenKeys(dict)) {
        const val = key.split('.').reduce((o, k) => o?.[k], dict);
        expect(typeof val, `${lang}.${key} must be a string`).toBe('string');
        expect(val.trim(), `${lang}.${key} must not be empty`).not.toBe('');
        expect(val, `${lang}.${key} must not leak the key path`).not.toBe(key);
      }
    }
  });

  it('preserves placeholder tokens consistently across languages', () => {
    const placeholders = (key) => {
      const find = (obj) => {
        for (const k of Object.keys(obj)) {
          const path = key === '' ? k : `${key}.${k}`;
          const v = obj[k];
          if (typeof v === 'object' && v !== null) {
            find(path);
          } else if (typeof v === 'string' && v.includes('{')) {
            const tokens = [...v.matchAll(/\{([a-z]+)\}/gi)].map((m) => m[1]).sort();
            if (tokens.length) {
              if (!map.has(path)) map.set(path, new Set());
              tokens.forEach((t) => map.get(path).add(t));
            }
          }
        }
      };
      const map = new Map();
      find(KairosI18nEN);
      return map;
    };
    const enMap = placeholders('');
    for (const [path, enTokens] of enMap) {
      for (const [lang, dict] of [
        ['fr', KairosI18nFR],
        ['ar', KairosI18nAR],
      ]) {
        const val = path.split('.').reduce((o, k) => o?.[k], dict);
        const frTokens = new Set(
          [...(val || '').matchAll(/\{([a-z]+)\}/gi)].map((m) => m[1])
        );
        expect([...frTokens].sort(), `${lang}.${path} placeholder tokens`).toEqual(
          [...enTokens].sort()
        );
      }
    }
  });
});
