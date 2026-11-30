import { describe, expect, it } from 'vitest';
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';

type Tree = Record<string, unknown>;

function flatten(tree: Tree, prefix = ''): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      for (const [k, v] of flatten(value as Tree, path)) out.set(k, v);
    } else {
      out.set(path, value);
    }
  }
  return out;
}

const enKeys = flatten(en);
const arKeys = flatten(ar);

/**
 * i18next plural forms (key_one, key_few…) are one key: Arabic needs zero/one/two/few/many/other,
 * English only some of them, so parity compares the base key. Both must still have _other.
 */
const PLURAL = /_(zero|one|two|few|many|other)$/;
const base = (keys: Map<string, unknown>) =>
  new Set([...keys.keys()].map((k) => k.replace(PLURAL, '')));
const enBase = base(enKeys);
const arBase = base(arKeys);

describe('locale parity', () => {
  it('has no key in English that is missing in Arabic', () => {
    expect([...enBase].filter((k) => !arBase.has(k))).toEqual([]);
  });

  it('has no key in Arabic that is missing in English', () => {
    expect([...arBase].filter((k) => !enBase.has(k))).toEqual([]);
  });

  it.each([
    ['en', enKeys],
    ['ar', arKeys],
  ] as const)('gives every plural key an _other form in %s', (_lang, keys) => {
    const plural = [...keys.keys()].filter((k) => PLURAL.test(k)).map((k) => k.replace(PLURAL, ''));
    expect(plural.filter((k) => !keys.has(`${k}_other`))).toEqual([]);
  });

  it.each([
    ['en', enKeys],
    ['ar', arKeys],
  ] as const)('has only non-empty string values in %s', (_lang, keys) => {
    const bad = [...keys]
      .filter(([, v]) => typeof v !== 'string' || v.trim() === '')
      .map(([k]) => k);
    expect(bad).toEqual([]);
  });

  // Brand rule: numbers use Latin digits in both languages (no Arabic-Indic or Persian digits).
  it('uses Latin digits only in Arabic', () => {
    const bad = [...arKeys]
      .filter(([, v]) => typeof v === 'string' && /[\u0660-\u0669\u06F0-\u06F9]/u.test(v))
      .map(([k]) => k);
    expect(bad).toEqual([]);
  });
});
