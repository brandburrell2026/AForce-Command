/**
 * Build capabilities — the internal switch split per capability.
 *
 * Three laws:
 *   1. An internal build behaves exactly as before the split.
 *   2. A store build behaves exactly as before the split.
 *   3. A build can open real One Breath, the preparation preview, Travel and
 *      Apple Health WITHOUT the internal switch, and doing so opens none of
 *      the internal-only surfaces (Developer tab, age-restricted drinks,
 *      internal flag grants, diagnostics).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CAPABILITY_VARS = [
  'EXPO_PUBLIC_CAP_MOMENTS_FIRST',
  'EXPO_PUBLIC_CAP_PREPARATION_PREVIEW',
  'EXPO_PUBLIC_CAP_TRAVEL',
  'EXPO_PUBLIC_CAP_APPLE_HEALTH',
] as const;

type Env = Partial<Record<(typeof CAPABILITY_VARS)[number] | 'EXPO_PUBLIC_INTERNAL_TESTFLIGHT' | 'EXPO_PUBLIC_SOCIAL_V04' | 'EXPO_PUBLIC_DEMO_MODE', string>>;

async function load(env: Env) {
  vi.resetModules();
  vi.unstubAllEnvs();
  for (const key of [...CAPABILITY_VARS, 'EXPO_PUBLIC_INTERNAL_TESTFLIGHT', 'EXPO_PUBLIC_SOCIAL_V04', 'EXPO_PUBLIC_DEMO_MODE']) {
    delete process.env[key];
  }
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  vi.stubGlobal('__DEV__', false);
  vi.doMock('react-native', () => ({ Platform: { OS: 'ios' } }));
  const caps = await import('../buildCapabilities');
  const flags = await import('../flags');
  const overlay = await import('../internalTestflightOverlay');
  const preparation = await import('../../services/preparationAccess');
  const drinks = await import('../../utils/hydration/drinkAvailability');
  return { caps, flags, overlay, preparation, drinks };
}

const INTERNAL: Env = { EXPO_PUBLIC_INTERNAL_TESTFLIGHT: 'true', EXPO_PUBLIC_SOCIAL_V04: 'true' };
const BETA: Env = {
  EXPO_PUBLIC_CAP_MOMENTS_FIRST: 'true',
  EXPO_PUBLIC_CAP_PREPARATION_PREVIEW: 'true',
  EXPO_PUBLIC_CAP_TRAVEL: 'true',
  EXPO_PUBLIC_CAP_APPLE_HEALTH: 'true',
  EXPO_PUBLIC_SOCIAL_V04: 'true',
};

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.doUnmock('react-native');
  vi.resetModules();
});

describe('build capabilities — resolution', () => {
  it('a capability with no variable of its own follows the internal switch', async () => {
    const on = await load({ EXPO_PUBLIC_INTERNAL_TESTFLIGHT: 'true' });
    for (const cap of on.caps.BUILD_CAPABILITIES) {
      expect(on.caps.buildCapabilityOverride(cap)).toBeUndefined();
      expect(on.caps.buildCapabilityEnabled(cap)).toBe(true);
    }
    const off = await load({});
    for (const cap of off.caps.BUILD_CAPABILITIES) {
      expect(off.caps.buildCapabilityEnabled(cap)).toBe(false);
    }
  });

  it("a capability's own variable wins in both directions", async () => {
    const opened = await load({ EXPO_PUBLIC_CAP_TRAVEL: 'true' });
    expect(opened.caps.buildCapabilityEnabled('travel')).toBe(true);
    expect(opened.caps.buildCapabilityEnabled('appleHealth')).toBe(false);
    const closed = await load({ EXPO_PUBLIC_INTERNAL_TESTFLIGHT: 'true', EXPO_PUBLIC_CAP_TRAVEL: 'false' });
    expect(closed.caps.buildCapabilityEnabled('travel')).toBe(false);
    expect(closed.caps.buildCapabilityEnabled('appleHealth')).toBe(true);
  });

  it('anything other than the exact words true or false counts as unset', async () => {
    const m = await load({ EXPO_PUBLIC_CAP_TRAVEL: '1', EXPO_PUBLIC_CAP_APPLE_HEALTH: 'TRUE' });
    expect(m.caps.buildCapabilityOverride('travel')).toBeUndefined();
    expect(m.caps.buildCapabilityOverride('appleHealth')).toBeUndefined();
    expect(m.caps.buildCapabilityEnabled('travel')).toBe(false);
  });

  it('opening a capability does not make the build internal', async () => {
    const m = await load(BETA);
    expect(m.caps.internalBuild()).toBe(false);
    expect(m.overlay.INTERNAL_TESTFLIGHT_OVERLAY_ENABLED).toBe(false);
    expect(m.flags.currentUnlockContext().internalTestflight).toBe(false);
  });
});

describe('law 1 — an internal build is unchanged', () => {
  it('opens every capability and grants every overlay flag', async () => {
    const m = await load(INTERNAL);
    const resolved = m.overlay.resolveInitialFeatureFlags(m.flags.DEFAULT_FLAGS);
    for (const key of m.overlay.INTERNAL_TESTFLIGHT_OVERLAY_FLAGS) expect(resolved[key]).toBe(true);
    expect(m.flags.travelPilotAvailable(resolved)).toBe(true);
    expect(m.preparation.preparationPreviewEnabled()).toBe(true);
    expect(m.flags.developerControlsAvailable()).toBe(true);
    expect(m.drinks.ageRestrictedDrinksAvailable()).toBe(true);
  });

  it('still needs EXPO_PUBLIC_SOCIAL_V04 for the preparation preview', async () => {
    const m = await load({ EXPO_PUBLIC_INTERNAL_TESTFLIGHT: 'true' });
    expect(m.preparation.preparationPreviewEnabled()).toBe(false);
  });
});

describe('law 2 — a store build is unchanged', () => {
  it('returns DEFAULT_FLAGS by reference and opens nothing', async () => {
    const m = await load({});
    expect(m.overlay.resolveInitialFeatureFlags(m.flags.DEFAULT_FLAGS)).toBe(m.flags.DEFAULT_FLAGS);
    expect(m.flags.travelPilotAvailable({ travel_mode_enabled: true })).toBe(false);
    expect(m.preparation.preparationPreviewEnabled()).toBe(false);
    expect(m.flags.developerControlsAvailable()).toBe(false);
    expect(m.drinks.ageRestrictedDrinksAvailable()).toBe(false);
  });

  it('SOCIAL_V04 alone opens nothing', async () => {
    const m = await load({ EXPO_PUBLIC_SOCIAL_V04: 'true' });
    expect(m.preparation.preparationPreviewEnabled()).toBe(false);
  });
});

describe('law 3 — the capabilities open without the internal switch, and nothing else does', () => {
  it('opens Travel and the preparation preview', async () => {
    const m = await load(BETA);
    const resolved = m.overlay.resolveInitialFeatureFlags(m.flags.DEFAULT_FLAGS);
    expect(resolved.travel_mode_enabled).toBe(true);
    expect(m.flags.travelPilotAvailable(resolved)).toBe(true);
    expect(m.preparation.preparationPreviewEnabled()).toBe(true);
  });

  it('grants the Travel flag and no other overlay flag', async () => {
    const m = await load(BETA);
    const resolved = m.overlay.resolveInitialFeatureFlags(m.flags.DEFAULT_FLAGS);
    for (const key of m.overlay.INTERNAL_TESTFLIGHT_OVERLAY_FLAGS) {
      const expected = key === 'travel_mode_enabled' ? true : m.flags.DEFAULT_FLAGS[key];
      expect(resolved[key], key).toBe(expected);
    }
    expect(resolved.ai_concierge_enabled).toBe(false);
    expect(resolved.advanced_visual_intelligence_enabled).toBe(false);
    expect(resolved.cruise_mode_enabled).toBe(false);
  });

  it('keeps the Developer tab, unlock-all and age-restricted drinks closed', async () => {
    const m = await load(BETA);
    expect(m.flags.developerControlsAvailable()).toBe(false);
    expect(m.drinks.ageRestrictedDrinksAvailable()).toBe(false);
    expect(m.flags.featureGateSelfActivationAllowed('travel_mode_enabled')).toBe(false);
    const unlocked = m.flags.demoUnlockAllFlags();
    for (const key of m.flags.INTERNAL_TIER_FLAGS) expect(unlocked[key], key).toBe(false);
    expect(m.flags.circleMembershipPilotAvailable({ circle_membership_enabled: true })).toBe(false);
    expect(m.flags.hydroscanLabelReaderAvailable({ hydroscan_label_reader_enabled: true })).toBe(false);
  });

  it('an internal build can close Travel alone', async () => {
    const m = await load({ ...INTERNAL, EXPO_PUBLIC_CAP_TRAVEL: 'false' });
    const resolved = m.overlay.resolveInitialFeatureFlags(m.flags.DEFAULT_FLAGS);
    expect(resolved.travel_mode_enabled).toBe(false);
    expect(resolved.ai_concierge_enabled).toBe(true);
    expect(m.flags.travelPilotAvailable({ travel_mode_enabled: true })).toBe(false);
  });
});

describe('Apple Health and the Moments-first gate follow their own capability', () => {
  it('Apple Health opens on iOS without the internal switch, and diagnostics stay closed', async () => {
    await load({ EXPO_PUBLIC_CAP_APPLE_HEALTH: 'true' });
    const health = await import('../../services/appleHealth');
    const diagnostics = await import('../../services/appleHealthDiagnostics');
    expect(health.isAppleHealthSupported()).toBe(true);
    expect(diagnostics.isAppleHealthDiagnosticsEnabled()).toBe(false);
  });

  it('an internal build can close Apple Health alone', async () => {
    await load({ EXPO_PUBLIC_INTERNAL_TESTFLIGHT: 'true', EXPO_PUBLIC_CAP_APPLE_HEALTH: 'false' });
    const health = await import('../../services/appleHealth');
    expect(health.isAppleHealthSupported()).toBe(false);
  });

  it('a store build keeps Apple Health closed', async () => {
    await load({});
    const health = await import('../../services/appleHealth');
    expect(health.isAppleHealthSupported()).toBe(false);
  });

  it('the Moments-first hook reads the momentsFirst capability, not the internal switch', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const source = readFileSync(resolve(__dirname, '../../hooks/useMomentsFirstExperience.ts'), 'utf8');
    expect(source).toContain("buildCapabilityEnabled('momentsFirst') && flags.moments_enabled");
    expect(source).not.toContain('EXPO_PUBLIC_INTERNAL_TESTFLIGHT');
  });
});

describe('the overlay keeps its injectable contract', () => {
  it('engaged alone grants every key; not engaged returns base by reference', async () => {
    const m = await load({});
    const all = m.overlay.applyInternalTestflightOverlay(m.flags.DEFAULT_FLAGS, true);
    for (const key of m.overlay.INTERNAL_TESTFLIGHT_OVERLAY_FLAGS) expect(all[key]).toBe(true);
    expect(m.overlay.applyInternalTestflightOverlay(m.flags.DEFAULT_FLAGS, false)).toBe(m.flags.DEFAULT_FLAGS);
  });

  it('an injected unlock context without the travel field follows internalTestflight', async () => {
    const m = await load({});
    expect(m.flags.travelPilotAvailable({ travel_mode_enabled: true }, { dev: false, internalTestflight: true })).toBe(true);
    expect(m.flags.travelPilotAvailable({ travel_mode_enabled: true }, { dev: false, internalTestflight: false })).toBe(false);
  });
});
