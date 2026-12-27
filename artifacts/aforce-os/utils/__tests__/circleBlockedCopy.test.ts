/**
 * "Blocked people" wording (SS-08) exists, complete and non-empty, in all six
 * languages; the screen and the row hold no English sentence of their own;
 * and the wording says what unblocking does and does not do.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const LOCALES = ['en', 'de', 'fr', 'es', 'it', 'pt'] as const;
type Community = { community: { blocked?: Record<string, string>; safety: Record<string, string> } };
const file = (l: string) => JSON.parse(readFileSync(join(ROOT, 'locales', `${l}.json`), 'utf8')) as Community;
const copy = (l: string) => file(l).community.blocked!;
const EN = copy('en');
const SCREEN = readFileSync(join(ROOT, 'components', 'community', 'CircleBlockedPeopleScreen.tsx'), 'utf8');
const ROW = readFileSync(join(ROOT, 'components', 'profile', 'BlockedPeopleRow.tsx'), 'utf8');
const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const vars = (line: string) => [...line.matchAll(/\{\{([a-z]+)\}\}/g)].map((m) => m[1]!).sort();

describe('Blocked people wording', () => {
  it('every language has exactly the English keys, each with words', () => {
    for (const l of LOCALES) {
      expect(Object.keys(copy(l)).sort(), l).toEqual(Object.keys(EN).sort());
      for (const [k, v] of Object.entries(copy(l))) expect(v.trim().length, `${l}.${k}`).toBeGreaterThan(0);
    }
  });

  it('the other five languages are translated, not copies of the English', () => {
    for (const l of LOCALES.filter((x) => x !== 'en'))
      for (const k of Object.keys(EN)) expect(copy(l)[k], `${l}.${k}`).not.toBe(EN[k]);
  });

  it('a line names the person or the date in every language where the English does', () => {
    for (const l of LOCALES)
      for (const k of Object.keys(EN)) expect([...new Set(vars(copy(l)[k]!))], `${l}.${k}`).toEqual([...new Set(vars(EN[k]!))]);
    expect(vars(EN['blocked_on']!)).toEqual(['date']);
    expect(new Set(vars(EN['confirm_body']!))).toEqual(new Set(['who']));
  });

  it('every key the screen and the row use exists, and every key is used', () => {
    const used = new Set<string>();
    for (const m of (SCREEN + ROW).matchAll(/community\.blocked\.([a-z_0-9]+)/g)) used.add(m[1]!);
    for (const m of SCREEN.matchAll(/copy\((?:[a-zA-Z]+ \? )?'([a-z_0-9]+)'(?: : '([a-z_0-9]+)')?/g)) {
      used.add(m[1]!);
      if (m[2]) used.add(m[2]);
    }
    for (const m of SCREEN.matchAll(/'(error_[a-z_]+)'/g)) used.add(m[1]!);
    used.delete('');
    for (const k of used) expect(EN[k], k).toBeTypeOf('string');
    for (const k of Object.keys(EN)) expect(used.has(k), k).toBe(true);
  });

  it('the screen and the row hold no English sentence of their own', () => {
    for (const source of [SCREEN, ROW]) {
      expect(code(source)).not.toMatch(/>\s*[A-Z][a-z]+ [a-z]+[^<{]*</);
      // In a string or between tags, not in a name such as `onUnblock`.
      expect(code(source)).not.toMatch(/['"`>]\s*(Blocked people|Unblock)\b/);
      expect(code(source)).not.toMatch(/is unblocked|haven't blocked/);
    }
  });

  it('says unblocking does not reconnect anyone and that the other person is not told', () => {
    expect(EN['confirm_body']).toMatch(/doesn't put \{\{who\}\} back in your Circle/);
    expect(EN['confirm_body']).toMatch(/isn't told/);
    expect(EN['note']).toMatch(/doesn't put someone back in your Circle/);
    expect(EN['body']).toMatch(/aren't told/);
  });

  it('a list that could not be read is never worded as an empty one', () => {
    for (const k of ['error_load', 'error_unavailable', 'error_slow_down', 'error_signed_out', 'error_failed'])
      expect(EN[k], k).not.toMatch(/haven't blocked|no one|nobody/i);
    expect(EN['error_failed']).toMatch(/couldn't confirm/);
    expect(EN['error_load']).toMatch(/couldn't load/);
  });

  it('the shared failure lines are the ones block and report use', () => {
    for (const l of LOCALES)
      for (const k of ['error_slow_down', 'error_signed_out', 'error_failed', 'cancel', 'back'])
        expect(copy(l)[k], `${l}.${k}`).toBe(file(l).community.safety[k]);
  });

  it('makes no promise about scores, health or time', () => {
    for (const l of LOCALES) {
      const all = Object.values(copy(l)).join(' ');
      expect(all, l).not.toMatch(/hydrostate|score|readiness|\b(24|48|72)\b|\bhours?\b/i);
      expect(all, l).not.toMatch(/\bundo\b|deshacer|rückgängig|desfazer/i);
    }
  });
});
