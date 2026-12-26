/**
 * "Download my data" wording exists, complete and non-empty, in all six
 * languages, and no screen line is hard-coded in the components.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const LOCALES = ['en', 'de', 'fr', 'es', 'it', 'pt'] as const;
const copy = (l: string): Record<string, string> =>
  (JSON.parse(readFileSync(join(ROOT, 'locales', `${l}.json`), 'utf8')) as { profile: { download_data: Record<string, string> } })
    .profile.download_data;
const EN = copy('en');

describe('Download my data wording', () => {
  it('every language has exactly the English keys, each with words', () => {
    for (const l of LOCALES) {
      const c = copy(l);
      expect(Object.keys(c), l).toEqual(Object.keys(EN));
      for (const [k, v] of Object.entries(c)) expect(typeof v === 'string' && v.trim().length > 1, `${l}.${k}`).toBe(true);
    }
  });

  it('the other five languages are translated, not copies of the English', () => {
    for (const l of LOCALES.filter((x) => x !== 'en')) {
      const c = copy(l);
      const same = Object.keys(EN).filter((k) => c[k] === EN[k] && k !== 'done');
      expect(same, l).toEqual([]);
    }
  });

  it('every key the components use exists, and every key is used', () => {
    const code = ['DownloadMyDataRow.tsx', 'DownloadMyDataScreen.tsx']
      .map((f) => readFileSync(join(ROOT, 'components', 'profile', f), 'utf8'))
      .join('\n');
    const used = new Set([...code.matchAll(/profile\.download_data\.([a-z_0-9]+)/g)].map((m) => m[1]!));
    for (const m of code.matchAll(/copy: '([a-z_]+)'/g)) used.add(m[1]!);
    for (const k of used) expect(EN[k], k).toBeDefined();
    expect(Object.keys(EN).filter((k) => !used.has(k))).toEqual([]);
  });

  it('the screens hold no English sentence of their own', () => {
    for (const f of ['DownloadMyDataRow.tsx', 'DownloadMyDataScreen.tsx']) {
      const code = readFileSync(join(ROOT, 'components', 'profile', f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(code, f).not.toMatch(/>\s*[A-Z][a-z]+ [a-z]+[^<{]*</);
      expect(code, f).not.toMatch(/Download my data|Prepare my file/);
    }
  });

  it('makes no promise the app does not keep', () => {
    for (const l of LOCALES) {
      const all = Object.values(copy(l)).join(' ');
      expect(all, l).not.toMatch(/encrypt|verschlüssel|chiffr|cifrad|crittograf|criptograf/i);
    }
    expect(EN['private_body']).toMatch(/not locked/);
    expect(EN['private_body']).toMatch(/does not keep a copy and does not email it/);
  });
});
