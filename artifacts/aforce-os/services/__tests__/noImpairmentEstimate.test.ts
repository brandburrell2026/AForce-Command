/**
 * Stop-ship SS-05 lock (founder decision 2026-12-10).
 *
 * AForce does not estimate blood alcohol, grade impairment, or tell a member
 * whether to drive. This file fails if any of that comes back: the modules,
 * the fields on the social rollup, the two Home commands, or the wording.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const app = resolve(__dirname, '../..');
const read = (rel: string) => readFileSync(resolve(app, rel), 'utf8');

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__tests__' || name.startsWith('.')) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

const ROOTS = ['app', 'components', 'services', 'utils', 'hooks', 'store', 'screens', 'types', 'data', 'featureFlags', 'config'];
const files = ROOTS.filter((r) => existsSync(resolve(app, r))).flatMap((r) => sourceFiles(resolve(app, r)));

describe('SS-05 — no blood-alcohol estimate or impairment grading', () => {
  it.each([
    'services/bacEstimationService.ts',
    'services/legalSafetyService.ts',
    'components/BACEstimateCard.tsx',
    'components/ImpairmentRiskBadge.tsx',
    'components/SocialSafetyCard.tsx',
  ])('%s stays deleted', (rel) => {
    expect(existsSync(resolve(app, rel))).toBe(false);
  });

  it('no source file computes or names the estimate', () => {
    expect(files.length).toBeGreaterThan(500);
    const banned = /estimateBAC|impairmentFromBAC|transportationPromptFor|BACEstimate\b|ImpairmentRisk(Level|State)|TransportationSafetyPrompt|bacEstimationService|legalSafetyService|cmd-social-stop-critical|cmd-social-do-not-drive/;
    const hits = files.filter((f) => banned.test(readFileSync(f, 'utf8'))).map((f) => f.slice(app.length + 1));
    expect(hits).toEqual([]);
  });

  it('the social rollup carries no estimate, impairment or transport field', () => {
    const engine = read('services/socialModeEngine.ts');
    const returned = engine.slice(engine.lastIndexOf('return {'));
    expect(returned).not.toMatch(/\b(bac|impairment|transportation)\b/);
    const types = read('types/index.ts');
    const social = types.slice(types.indexOf('  social: {'));
    expect(social.slice(0, social.indexOf('} | null'))).not.toMatch(/^\s+(bac|impairment|transportation):/m);
  });

  it('the Home command authority has no impairment branch', () => {
    expect(read('utils/scoring/copy.ts')).not.toMatch(/impairment\.level|do_not_drive|social_stop_action/);
    expect(read('utils/scoring/commandEvidence.ts')).not.toMatch(/impairment|social_impairment/);
  });
});

describe('SS-05 — the wording is gone from every language', () => {
  const locales = readdirSync(resolve(app, 'locales')).filter((f) => f.endsWith('.json'));

  it('covers every language file', () => {
    expect(locales.length).toBe(11);
  });

  it.each(locales)('%s has no estimate, impairment or drive keys', (file) => {
    const json = JSON.parse(read(`locales/${file}`)) as Record<string, Record<string, unknown>>;
    const social = Object.keys(json.social ?? {});
    expect(social.filter((k) => /^(bac_|impairment_|safety_)/.test(k))).toEqual([]);
    const coach = Object.keys(json.coach ?? {});
    expect(coach.filter((k) => /do_not_drive|^social_stop_/.test(k))).toEqual([]);
    const evidence = (json.evidence?.item ?? {}) as Record<string, unknown>;
    expect(Object.keys(evidence)).not.toContain('social_impairment');
  });

  it('no language still names a blood-alcohol or impairment estimate', () => {
    for (const file of locales) {
      const hits: string[] = [];
      const walk = (node: unknown, path: string) => {
        if (typeof node === 'string') {
          if (/\bBAC\b|\bBAK\b|alcool[ée]mie|impairment|Beeinträchtigungssch/i.test(node)) hits.push(path);
        } else if (node && typeof node === 'object') {
          for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
        }
      };
      walk(JSON.parse(read(`locales/${file}`)), '');
      expect({ file, hits }).toEqual({ file, hits: [] });
    }
  });

  it('English tells the member not to drive in one place only, the Recovery Mode paywall disclaimer', () => {
    const json = JSON.parse(read('locales/en.json')) as Record<string, unknown>;
    const hits: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (typeof node === 'string') {
        if (/don'?t drive|do not drive/i.test(node)) hits.push(path);
      } else if (node && typeof node === 'object') {
        for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
      }
    };
    walk(json, '');
    expect(hits).toEqual(['social.not_legal_medical']);
  });

  // Founder decision 2026-12-10 (Option 1): the disclaimer describes what the
  // app does today. Counsel has not confirmed the wording.
  it('the paywall disclaimer says the app makes no alcohol estimate and keeps the driving warning', () => {
    const social = (JSON.parse(read('locales/en.json')) as { social: Record<string, string> }).social;
    expect(social.not_legal_medical).toBe(
      'The morning recovery estimate is a general wellness guide based on what you log. AForce does not measure or estimate alcohol in your body and cannot tell you whether you are safe or legal to drive. If you have been drinking, do not drive. Not medical advice.',
    );
  });

  it.each(locales)('%s carries the new disclaimer, not an empty or missing one', (file) => {
    const social = (JSON.parse(read(`locales/${file}`)) as { social: Record<string, string> }).social;
    expect(social.not_legal_medical.length).toBeGreaterThan(120);
    expect(social.not_legal_medical).toMatch(/AForce/);
  });
});
