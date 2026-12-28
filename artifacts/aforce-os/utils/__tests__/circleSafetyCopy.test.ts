/**
 * Block and report wording (SS-08) exists, complete and non-empty, in all six
 * languages; the screens hold no English sentence of their own; and the
 * wording makes no promise the app does not keep.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const LOCALES = ['en', 'de', 'fr', 'es', 'it', 'pt'] as const;
const ALL = [...LOCALES, 'ar', 'hi', 'ja', 'ko', 'zh'] as const;
type Community = {
  tabs: Record<string, string>;
  community: { safety?: Record<string, string>; blocked?: Record<string, string>; members: Record<string, string> };
};
const file = (l: string) => JSON.parse(readFileSync(join(ROOT, 'locales', `${l}.json`), 'utf8')) as Community;
const copy = (l: string) => file(l).community.safety!;
const EN = copy('en');
const component = (f: string) => readFileSync(join(ROOT, 'components', 'community', f), 'utf8');

describe('Block and report wording', () => {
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
      expect(Object.keys(EN).filter((k) => c[k] === EN[k]), l).toEqual([]);
    }
  });

  it('a line names the person in every language exactly where the English does', () => {
    const names = (v: string) => (v.match(/\{\{who\}\}/g) ?? []).length;
    for (const l of LOCALES) {
      const c = copy(l);
      for (const k of Object.keys(EN)) {
        expect(names(c[k]!) > 0, `${l}.${k}`).toBe(names(EN[k]!) > 0);
        expect(c[k], `${l}.${k}`).not.toMatch(/\{\{(?!who\}\})/);
      }
    }
  });

  it('every key the screens use exists, and every key is used', () => {
    const code = component('CircleSafetyScreen.tsx') + component('CircleMembersPanel.tsx');
    const used = new Set([...code.matchAll(/community\.safety\.([a-z_0-9]+)/g)].map((m) => m[1]!));
    for (const m of code.matchAll(/copy\((?:[a-z]+ \? )?'([a-z_]+)'(?: : '([a-z_]+)')?\)/g)) {
      used.add(m[1]!);
      if (m[2]) used.add(m[2]);
    }
    for (const m of component('CircleSafetyScreen.tsx').matchAll(/: '((?:error|reason)_[a-z_]+)'/g)) used.add(m[1]!);
    for (const k of Object.keys(EN)) expect(used.has(k), k).toBe(true);
  });

  it('the screen holds no English sentence of its own', () => {
    const code = component('CircleSafetyScreen.tsx')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/>\s*[A-Z][a-z]+ [a-z]+[^<{]*</);
    expect(code).not.toMatch(/Block or report|Report sent|is blocked/);
  });

  it('the four reasons are the prototype\'s, in its words', () => {
    expect([EN['reason_unwanted_invites'], EN['reason_harassment'], EN['reason_impersonation'], EN['reason_other']]).toEqual([
      'Unwanted invites',
      'Harassment or pressure',
      'Pretending to be someone',
      'Something else',
    ]);
  });

  it('says the other person is not told, and that a report goes to AFORCE', () => {
    expect(EN['block_confirm_body']).toMatch(/isn't notified/);
    expect(EN['report_note']).toMatch(/goes to AFORCE for review/);
    expect(EN['reported_body']).toMatch(/isn't told who reported or why/);
  });

  it('makes no promise the app does not keep', () => {
    for (const l of LOCALES) {
      const all = Object.values(copy(l)).join(' ');
      // No Undo exists (founder decision 2026-12-27).
      expect(all, l).not.toMatch(/\bundo\b|deshacer|annuler le blocage|rückgängig|desfazer|annulla il blocco/i);
      // No time is promised for a review.
      expect(all, l).not.toMatch(/\b(24|48|72)\b|\bhours?\b|\bhoras?\b|\bheures?\b|\bStunden\b|\bore\b/i);
    }
  });

  it('after a block, says where to unblock, by the names the app shows', () => {
    for (const l of LOCALES) {
      const line = copy(l)['blocked_body']!;
      // Profile is the tab; "Blocked people" is the row. Both as this language shows them.
      expect(line, l).toContain(file(l).tabs['profile']!);
      expect(line, l).toContain(file(l).community.blocked!['row_label']!);
      // Nowhere else in block and report is unblocking mentioned.
      const others = Object.entries(copy(l)).filter(([k]) => k !== 'blocked_body').map(([, v]) => v).join(' ');
      expect(others, l).not.toMatch(/unblock|desbloque|débloqu|blockierung.*aufheb|freigeb|sblocc/i);
    }
  });

  it('a failure the app cannot be sure of does not say nothing happened', () => {
    expect(EN['error_failed']).not.toMatch(/nothing|wasn't sent|not sent/i);
    expect(EN['error_failed']).toMatch(/couldn't confirm/);
  });

  it('the line for a blocked person\'s code exists in every language file', () => {
    for (const l of ALL) expect(file(l).community.members['blocked_invite']?.trim().length, l).toBeGreaterThan(10);
    // It says where to unblock, by the names that language shows.
    for (const l of LOCALES) {
      expect(file(l).community.members['blocked_invite'], l).toContain(file(l).tabs['profile']!);
      expect(file(l).community.members['blocked_invite'], l).toContain(file(l).community.blocked!['row_label']!);
    }
    for (const l of LOCALES.filter((x) => x !== 'en'))
      expect(file(l).community.members['blocked_invite'], l).not.toBe(file('en').community.members['blocked_invite']);
  });
});
