/**
 * Sprint 006 — an outside build sends no Circle request.
 *
 * Every Circle call the app makes (members, invitations, sharing, Moment
 * shares, block and report) goes through `createCircleAuthenticatedRequest`.
 * It refuses outside an internal or local build before a token is read or a
 * request leaves the device. Offline and synthetic: `fetch` and the token
 * reader are spies, and the token is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  scope: { status: 'AUTHENTICATED', userId: 'user_a' } as object,
  headers: vi.fn(),
}));
vi.mock('../userScope', () => ({ getScopeState: () => mocks.scope }));
vi.mock('../authToken', () => ({ getAuthHeaders: mocks.headers }));
vi.mock('@/lib/apiBase', () => ({ API_BASE: 'https://api.example.test/api' }));

import { createCircleMembershipClient, CircleMembershipError } from '../circleMembershipService';
import { createCircleMomentSharingClient } from '../circleMomentSharingService';
import { createCircleSharingClient } from '../circleSharingService';
import { createCircleSafetyClient } from '../circleSafetyService';
import { circlePilotBuild, circleMembershipPilotAvailable } from '@/featureFlags/flags';

/** React Native's build-time global; `false` in tests unless one sets it. */
const setDev = (value: boolean) => {
  (globalThis as unknown as { __DEV__: boolean }).__DEV__ = value;
};

const token = (sub: string) =>
  `Bearer h.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.s`;
const fetchSpy = vi.fn();

beforeEach(() => {
  setDev(false);
  mocks.headers.mockReset().mockResolvedValue({ Authorization: token('user_a') });
  fetchSpy.mockReset().mockResolvedValue({ ok: true, status: 200, json: async () => ({ users: [], invitations: [], shares: [], grants: [], blocks: [], available: true }) });
  vi.stubGlobal('fetch', fetchSpy);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  setDev(false);
});

/** Every method of every Circle client, so a new one cannot slip past. */
function everyCall() {
  const scope = mocks.scope as never;
  const members = createCircleMembershipClient(scope);
  const moments = createCircleMomentSharingClient(scope);
  const sharing = createCircleSharingClient(scope);
  const safety = createCircleSafetyClient(scope);
  const moment = { id: 'm1', title: 'Dinner', startAtIso: '2026-12-28T19:00:00.000Z' };
  const calls: Record<string, () => Promise<unknown>> = {
    'members.list': () => members.list(),
    'members.invitations': () => members.invitations(),
    'members.invite': () => members.invite('A'),
    'members.accept': () => members.accept('A'.repeat(43), 'A'),
    'members.revoke': () => members.revoke('i1'),
    'members.remove': () => members.remove('user_b'),
    'moments.incoming': () => moments.incoming(),
    'moments.share': () => moments.share('user_b', moment),
    'moments.revoke': () => moments.revoke('s1'),
    'sharing.grants': () => sharing.grants(),
    'sharing.activity': () => sharing.activity(),
    'sharing.save': () => sharing.save('user_b', [], 0),
    'sharing.revoke': () => sharing.revoke('user_b', 0),
    'safety.available': () => safety.available(),
    'safety.block': () => safety.block('user_b'),
    'safety.blocked': () => safety.blocked(),
    'safety.unblock': () => safety.unblock('user_b'),
    'safety.report': () =>
      safety.report({ memberUserId: 'user_b', reason: 'other', details: '', requestId: 'request_0001' } as never),
  };
  const declared = [
    ...Object.keys(members).map((name) => `members.${name}`),
    ...Object.keys(moments).map((name) => `moments.${name}`),
    ...Object.keys(sharing).map((name) => `sharing.${name}`),
    ...Object.keys(safety).map((name) => `safety.${name}`),
  ];
  expect(declared.sort()).toEqual(Object.keys(calls).sort());
  return Object.entries(calls);
}

describe('outside build: nothing leaves the device', () => {
  it.each([
    ['store / external beta build', () => {}],
    ['demo mode', () => vi.stubEnv('EXPO_PUBLIC_DEMO_MODE', 'true')],
    ['build capabilities set', () => {
      vi.stubEnv('EXPO_PUBLIC_CAP_MOMENTS_FIRST', 'true');
      vi.stubEnv('EXPO_PUBLIC_CAP_PREPARATION_PREVIEW', 'true');
      vi.stubEnv('EXPO_PUBLIC_SOCIAL_V04', 'true');
    }],
    ['internal switch set to something other than true', () => vi.stubEnv('EXPO_PUBLIC_INTERNAL_TESTFLIGHT', '1')],
  ])('%s', async (_label, arrange) => {
    arrange();
    const calls = everyCall();
    expect(calls.length).toBeGreaterThan(10);
    for (const [label, run] of calls) {
      if (label === 'safety.available') {
        // The one call that answers instead of throwing: "not installed here".
        expect(await run(), label).toBe(false);
        continue;
      }
      const error = await run().then(() => null, (e: unknown) => e);
      expect(error, label).toBeInstanceOf(CircleMembershipError);
      expect((error as CircleMembershipError).code, label).toBe('circle_membership_unavailable');
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mocks.headers).not.toHaveBeenCalled();
  });
});

describe('internal and local builds still reach the server', () => {
  it('internal build', async () => {
    vi.stubEnv('EXPO_PUBLIC_INTERNAL_TESTFLIGHT', 'true');
    await createCircleMembershipClient(mocks.scope as never).list();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]![0])).toBe('https://api.example.test/api/circle/members');
  });

  it('local build', async () => {
    setDev(true);
    await createCircleMembershipClient(mocks.scope as never).invitations();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

describe('the pilot rules (pure)', () => {
  const OUTSIDE = { dev: false, internalTestflight: false };
  it('only a local or internal build is a pilot build; nothing else counts', () => {
    expect(circlePilotBuild(OUTSIDE)).toBe(false);
    expect(circlePilotBuild({ ...OUTSIDE, travel: true, hydroscanFilm: true })).toBe(false);
    expect(circlePilotBuild({ dev: true, internalTestflight: false })).toBe(true);
    expect(circlePilotBuild({ dev: false, internalTestflight: true })).toBe(true);
    for (const odd of ['true', 1, {}, null, undefined])
      expect(circlePilotBuild({ dev: odd as never, internalTestflight: odd as never })).toBe(false);
  });

  it('the pilot needs both the build and the switch, each exactly true', () => {
    const INTERNAL = { dev: false, internalTestflight: true };
    expect(circleMembershipPilotAvailable({ circle_membership_enabled: true }, INTERNAL)).toBe(true);
    expect(circleMembershipPilotAvailable({ circle_membership_enabled: false }, INTERNAL)).toBe(false);
    expect(circleMembershipPilotAvailable({ circle_membership_enabled: true }, OUTSIDE)).toBe(false);
    for (const odd of ['true', 1, {}, null, undefined])
      expect(circleMembershipPilotAvailable({ circle_membership_enabled: odd as never }, INTERNAL)).toBe(false);
  });
});
