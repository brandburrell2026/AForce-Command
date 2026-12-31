// @vitest-environment happy-dom
/**
 * Sprint 006 — Circle containment in the app.
 *
 * Build 245: a signed-in account opened the Circles tab and saw "Invite
 * someone", because the tab mounted the members panel with no pilot check.
 * The tab now draws members, the sharing card and the invite row only in the
 * explicit internal pilot (internal or local build AND the Developer switch).
 * Everywhere else it draws one closed line and mounts nothing that calls the
 * server.
 *
 * Offline and synthetic: the real screen and the real flag rules, with the
 * members panel replaced by a marker so "mounted" is observable.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FLAGS, DEMO_ALL_ON_FLAGS } from '@/featureFlags/flags';

const state = vi.hoisted(() => ({
  flags: {} as Record<string, unknown>,
  panelMounts: 0,
}));

vi.mock('@/store/useAppStore', () => ({ useFeatureFlags: () => state.flags }));
vi.mock('../CircleMembersPanel', () => ({
  CircleMembersPanel: () => {
    state.panelMounts += 1;
    return React.createElement('div', { 'data-testid': 'members-panel' });
  },
}));
vi.mock('@/components/ui', () => ({
  AFScreen: ({ children }: { children: React.ReactNode }) => React.createElement('div', null, children),
}));
vi.mock('@/components/profile/ProfileEntryButton', () => ({ ProfileEntryButton: () => null }));
vi.mock('@/hooks/useTabBarClearance', () => ({ useTabBarClearance: () => 0 }));
vi.mock('@/theme', () => ({
  af: new Proxy({}, { get: () => '#123456' }),
  afLayout: new Proxy({}, { get: () => 1 }),
  AF_MAX_DISPLAY_FONT_SCALE: 1.2,
}));

import { CircleScreenV4 } from '../CircleScreenV4';

/** React Native's build-time global; `false` in tests unless one sets it. */
const setDev = (value: boolean) => {
  (globalThis as unknown as { __DEV__: boolean }).__DEV__ = value;
};

let host: HTMLDivElement;
let root: Root;

async function mount() {
  await act(async () => {
    root.render(<CircleScreenV4 />);
  });
  return host.textContent ?? '';
}
const has = (testId: string) => host.querySelector(`[data-testid="${testId}"]`) !== null;

function expectClosed(text: string) {
  expect(text).toContain('Circles is not open yet.');
  expect(has('circle-v4-closed')).toBe(true);
  expect(state.panelMounts).toBe(0);
  expect(has('members-panel')).toBe(false);
  expect(has('circle-invite')).toBe(false);
  expect(has('circle-v4-privacy')).toBe(false);
  expect(text).not.toMatch(/Invite someone|join with a code|Your Circle sees|choose to share/);
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  setDev(false);
  state.panelMounts = 0;
  state.flags = { ...DEFAULT_FLAGS };
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllEnvs();
  setDev(false);
});

describe('outside builds (store, external beta): Circles is closed', () => {
  it('default flags: no members, no sharing card, no invite', async () => {
    expectClosed(await mount());
  });

  it('a stored pilot flag does not open it', async () => {
    state.flags = { ...DEFAULT_FLAGS, circle_membership_enabled: true, circle_sharing_enabled: true };
    expectClosed(await mount());
  });

  it('every flag on (demo) does not open it', async () => {
    state.flags = { ...DEMO_ALL_ON_FLAGS, circle_membership_enabled: true, circle_sharing_enabled: true };
    expectClosed(await mount());
  });

  it('demo mode and build capabilities do not open it', async () => {
    vi.stubEnv('EXPO_PUBLIC_DEMO_MODE', 'true');
    vi.stubEnv('EXPO_PUBLIC_CAP_MOMENTS_FIRST', 'true');
    vi.stubEnv('EXPO_PUBLIC_CAP_PREPARATION_PREVIEW', 'true');
    vi.stubEnv('EXPO_PUBLIC_CAP_TRAVEL', 'true');
    vi.stubEnv('EXPO_PUBLIC_SOCIAL_V04', 'true');
    state.flags = { ...DEMO_ALL_ON_FLAGS, circle_membership_enabled: true };
    expectClosed(await mount());
  });

  it.each(['false', '', '1', 'TRUE', 'yes', ' true'])(
    'an internal switch that is not exactly "true" (%j) is not an internal build',
    async (value) => {
      vi.stubEnv('EXPO_PUBLIC_INTERNAL_TESTFLIGHT', value);
      state.flags = { ...DEFAULT_FLAGS, circle_membership_enabled: true };
      expectClosed(await mount());
    },
  );

  it.each([undefined, null, 'true', 1, {}])(
    'a pilot flag that is not exactly true (%j) is off, even in an internal build',
    async (value) => {
      vi.stubEnv('EXPO_PUBLIC_INTERNAL_TESTFLIGHT', 'true');
      state.flags = { ...DEFAULT_FLAGS, circle_membership_enabled: value };
      expectClosed(await mount());
    },
  );
});

describe('internal build without the pilot switch: closed', () => {
  it('an internal build alone does not show Circle (build 245)', async () => {
    vi.stubEnv('EXPO_PUBLIC_INTERNAL_TESTFLIGHT', 'true');
    expectClosed(await mount());
  });

  it('a local build alone does not show Circle', async () => {
    setDev(true);
    expectClosed(await mount());
  });
});

describe('the explicit internal pilot is kept', () => {
  it.each([
    ['internal build', () => vi.stubEnv('EXPO_PUBLIC_INTERNAL_TESTFLIGHT', 'true')],
    ['local build', () => { setDev(true); }],
  ])('%s with the Developer pilot switch on shows members, the card and the invite row', async (_label, arrange) => {
    arrange();
    state.flags = { ...DEFAULT_FLAGS, circle_membership_enabled: true };
    const text = await mount();
    expect(has('members-panel')).toBe(true);
    expect(has('circle-invite')).toBe(true);
    expect(has('circle-v4-privacy')).toBe(true);
    expect(has('circle-v4-closed')).toBe(false);
    expect(text).toContain('Invite someone');
    expect(text).toContain('Nothing is shared by default.');
  });

  it('turning the switch off closes it again', async () => {
    vi.stubEnv('EXPO_PUBLIC_INTERNAL_TESTFLIGHT', 'true');
    state.flags = { ...DEFAULT_FLAGS, circle_membership_enabled: true };
    await mount();
    expect(has('members-panel')).toBe(true);
    state.flags = { ...DEFAULT_FLAGS };
    expectClosedAfterRemount(await mount());
  });
});

function expectClosedAfterRemount(text: string) {
  expect(text).toContain('Circles is not open yet.');
  expect(has('members-panel')).toBe(false);
  expect(has('circle-invite')).toBe(false);
}

describe('every way in meets the same check', () => {
  const app = (...parts: string[]) => readFileSync(join(__dirname, '..', '..', '..', ...parts), 'utf8');
  const code = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  it('the tab route renders the gated screen and nothing else', () => {
    const route = code(app('app', '(tabs)', 'competition.tsx'));
    expect(route).toContain('<CircleScreenV4 />');
    expect(route).not.toMatch(/CircleMembersPanel|CircleSharingPanel|CircleScreenV3|CompetitionScreenV2/);
  });

  it('old links land on the gated tab: /social, /privacy/community-sharing', () => {
    expect(code(app('app', '(tabs)', 'social.tsx'))).toContain('<Redirect href="/(tabs)/competition" />');
    expect(code(app('app', 'privacy', 'community-sharing.tsx'))).toContain('<Redirect href="/competition" />');
  });

  it('no route mounts a Circle members, sharing or safety surface directly', () => {
    const { readdirSync, statSync } = require('node:fs') as typeof import('node:fs');
    const root = join(__dirname, '..', '..', '..', 'app');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name) && /Circle(MembersPanel|SharingPanel|SafetyScreen|BlockedPeopleScreen|SharedCard|ScreenV3)|circle(Membership|MomentSharing|Sharing|Safety)Service/.test(code(readFileSync(path, 'utf8'))))
          offenders.push(path.slice(root.length + 1));
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });

  it('there is no invitation deep link: a code is only ever typed in the gated panel', () => {
    const { readdirSync, statSync } = require('node:fs') as typeof import('node:fs');
    const root = join(__dirname, '..', '..', '..', 'app');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name) && /invitations\/accept|client\.accept\(|acceptInvitation/.test(code(readFileSync(path, 'utf8'))))
          offenders.push(path.slice(root.length + 1));
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });

  it('the screen asks the pilot rule, and draws the panel only inside it', () => {
    const screen = code(app('components', 'community', 'CircleScreenV4.tsx'));
    expect(screen).toContain('const pilot = circleMembershipPilotAvailable(useFeatureFlags());');
    const gate = screen.indexOf('{pilot ? (');
    expect(gate).toBeGreaterThan(-1);
    const closed = screen.indexOf('circle-v4-closed');
    for (const inside of ['<CircleMembersPanel', 'circle-v4-privacy', 'testID="circle-invite"']) {
      expect(screen.indexOf(inside), inside).toBeGreaterThan(gate);
      expect(screen.indexOf(inside), inside).toBeLessThan(closed);
    }
  });

  it('the only other screen that mounts the members panel is behind the same rule', () => {
    const v3 = code(app('components', 'community', 'CircleScreenV3.tsx'));
    expect(v3).toContain('const membershipPilot = !fixture && circleMembershipPilotAvailable(flags);');
    expect(v3).toMatch(/membershipPilot \? <CircleMembersPanel \/>/);
  });
});
