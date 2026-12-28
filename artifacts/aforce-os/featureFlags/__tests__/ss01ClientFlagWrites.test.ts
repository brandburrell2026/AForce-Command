/**
 * SS-01 — an ordinary production or outside-tester build cannot change
 * feature flags from the client.
 *
 * The Developer tab and the FeatureGate control were each hidden on their own
 * screen. These tests pin the rule one level down, at the store action every
 * flag change passes through, and tie it to the build profiles as they are
 * written in `eas.json`, so a profile edit that reopens the unlock fails here.
 *
 * Offline: reads `eas.json` and source text from the checkout. Nothing is
 * built, launched or sent.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  DEFAULT_FLAGS,
  clientFlagWritesAllowed,
  developerControlsAvailable,
  featureGateSelfActivationAllowed,
  type UnlockContext,
} from '../flags';
import type { FeatureFlags } from '../../types';

type Profile = { extends?: string; env?: Record<string, string> };
const eas = JSON.parse(readFileSync(resolve(__dirname, '../../eas.json'), 'utf8')) as {
  build: Record<string, Profile>;
};

function env(name: string): Record<string, string> {
  const profile = eas.build[name];
  if (!profile) throw new Error(`no build profile named ${name}`);
  return { ...(profile.extends ? env(profile.extends) : {}), ...(profile.env ?? {}) };
}

/** What a release binary of this profile resolves: `__DEV__` is false there. */
function releaseContext(name: string): { ctx: UnlockContext; demoMode: boolean } {
  const e = env(name);
  return {
    ctx: { dev: false, internalTestflight: e.EXPO_PUBLIC_INTERNAL_TESTFLIGHT === 'true' },
    demoMode: e.EXPO_PUBLIC_DEMO_MODE === 'true',
  };
}

const ALL_FLAGS = Object.keys(DEFAULT_FLAGS) as (keyof FeatureFlags)[];
const MEMBER_FACING = ['production', 'beta-external', 'beta-external-apk'] as const;

describe.each(MEMBER_FACING)('%s (a build members install)', (name) => {
  const { ctx, demoMode } = releaseContext(name);

  it('has no developer controls', () => {
    expect(developerControlsAvailable(ctx, demoMode)).toBe(false);
  });

  it('refuses every client flag write', () => {
    expect(clientFlagWritesAllowed(ctx, demoMode)).toBe(false);
  });

  it('offers self-activation for no flag at all', () => {
    const open = ALL_FLAGS.filter((flag) => featureGateSelfActivationAllowed(flag, ctx, demoMode));
    expect(open).toEqual([]);
  });
});

describe('builds that keep the developer controls', () => {
  it.each(['internal', 'internal-social', 'beta-staging', 'demo'])('%s still allows flag writes', (name) => {
    const { ctx, demoMode } = releaseContext(name);
    expect(clientFlagWritesAllowed(ctx, demoMode)).toBe(true);
  });

  it('a local development build allows flag writes', () => {
    expect(clientFlagWritesAllowed({ dev: true, internalTestflight: false }, false)).toBe(true);
  });

  it('follows developerControlsAvailable exactly', () => {
    for (const dev of [true, false]) {
      for (const internalTestflight of [true, false]) {
        for (const demoMode of [true, false]) {
          const ctx = { dev, internalTestflight };
          expect(clientFlagWritesAllowed(ctx, demoMode)).toBe(developerControlsAvailable(ctx, demoMode));
        }
      }
    }
  });
});

describe('the store is the one place a flag changes', () => {
  const root = resolve(__dirname, '../..');
  const actions = readFileSync(resolve(root, 'store/app/actions.ts'), 'utf8');

  it('setFeatureFlags asks before it dispatches or reaches the server', () => {
    const start = actions.indexOf('const setFeatureFlags = useCallback(');
    expect(start).toBeGreaterThan(-1);
    const body = actions.slice(start, actions.indexOf('const confirmCommand', start));
    const guard = body.indexOf('if (!clientFlagWritesAllowed()) return;');
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(body.indexOf("type: 'SET_FLAGS'"));
    expect(guard).toBeLessThan(body.indexOf('postClutchFlag('));
  });

  it('SET_FLAGS is dispatched from that action and nowhere else', () => {
    const files = [
      'store/useAppStore.tsx',
      'store/slices.tsx',
      'components/FeatureGate.tsx',
      'components/profile/ProfileScreenV2.tsx',
      'components/profile/panes/DeveloperPane.tsx',
      'app/_layout.tsx',
    ];
    for (const file of files) {
      expect(readFileSync(resolve(root, file), 'utf8'), file).not.toMatch(/type:\s*'SET_FLAGS'/);
    }
    expect(actions.match(/type:\s*'SET_FLAGS'/g)).toHaveLength(1);
  });

  it('the initial flags never come from device storage', () => {
    const store = readFileSync(resolve(root, 'store/useAppStore.tsx'), 'utf8');
    expect(store).toMatch(
      /featureFlags: CAPTURE_MODE \? demoUnlockAllFlags\(\) : resolveInitialFeatureFlags\(DEFAULT_FLAGS\)/,
    );
  });
});
