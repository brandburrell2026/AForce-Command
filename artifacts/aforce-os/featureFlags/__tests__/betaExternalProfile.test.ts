/**
 * The outside-tester beta profiles (`beta-external`, `beta-external-apk`).
 *
 * They open real One Breath (the conversation and the plan screens), Travel
 * and Apple Health through build capabilities and must never become an
 * internal build: the internal switch also opens the Developer tab,
 * age-restricted drinks and diagnostics.
 *
 * Founder decision 2026-12-10: the external beta shows the One Breath
 * conversation, and Social stays internal. So these profiles set the
 * preparation-preview capability and must never set `EXPO_PUBLIC_SOCIAL_V04`.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

type Profile = { extends?: string; env?: Record<string, string>; channel?: string };
const eas = JSON.parse(readFileSync(resolve(__dirname, '../../eas.json'), 'utf8')) as {
  build: Record<string, Profile>;
};

function env(name: string): Record<string, string> {
  const profile = eas.build[name];
  if (!profile) throw new Error(`no build profile named ${name}`);
  return { ...(profile.extends ? env(profile.extends) : {}), ...(profile.env ?? {}) };
}

function chain(name: string): string[] {
  const parent = eas.build[name]?.extends;
  return parent ? [name, ...chain(parent)] : [name];
}

const PROFILES = ['beta-external', 'beta-external-apk'] as const;

describe.each(PROFILES)('%s', (name) => {
  it('is not an internal, demo or Social v0.4 build', () => {
    const e = env(name);
    expect(e.EXPO_PUBLIC_INTERNAL_TESTFLIGHT).toBeUndefined();
    expect(e.EXPO_PUBLIC_DEMO_MODE).toBeUndefined();
    expect(e.EXPO_PUBLIC_SOCIAL_V04).toBeUndefined();
    expect(e.EXPO_PUBLIC_BETA_STAGING).toBeUndefined();
  });

  it('never inherits from an internal profile', () => {
    for (const ancestor of chain(name)) {
      expect(ancestor.startsWith('internal')).toBe(false);
      expect(ancestor.startsWith('beta-staging')).toBe(false);
    }
    expect(chain(name)).toContain('production');
  });

  it('opens exactly real One Breath with its plan screens, Travel, Apple Health and the HydroScan film layout', () => {
    const e = env(name);
    const capabilities = Object.fromEntries(
      Object.entries(e).filter(([key]) => key.startsWith('EXPO_PUBLIC_CAP_')),
    );
    expect(capabilities).toEqual({
      EXPO_PUBLIC_CAP_MOMENTS_FIRST: 'true',
      EXPO_PUBLIC_CAP_PREPARATION_PREVIEW: 'true',
      EXPO_PUBLIC_CAP_TRAVEL: 'true',
      EXPO_PUBLIC_CAP_APPLE_HEALTH: 'true',
      // The HydroScan film layout (founder approval 2026-12-13).
      EXPO_PUBLIC_CAP_HYDROSCAN_FILM: 'true',
    });
  });

  it("uses production's server and sign-in", () => {
    const e = env(name);
    const production = env('production');
    expect(e.EXPO_PUBLIC_API_BASE).toBe(production.EXPO_PUBLIC_API_BASE);
    expect(e.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY).toBe(production.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY);
  });
});

describe('the profiles that existed before are unchanged by the capability variables', () => {
  it.each(['production', 'preview', 'demo', 'internal', 'internal-social', 'beta-staging'])(
    '%s sets no capability variable',
    (name) => {
      expect(Object.keys(env(name)).filter((key) => key.startsWith('EXPO_PUBLIC_CAP_'))).toEqual([]);
    },
  );

  it('has its own update channel', () => {
    expect(eas.build['beta-external']?.channel).toBe('beta-external');
  });
});
