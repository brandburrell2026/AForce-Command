// @vitest-environment happy-dom
/**
 * The "Blocked people" row in Profile's privacy card (SS-08): there only where
 * the server says blocking is installed, and what it opens reads and lifts
 * this member's own blocks.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../../locales/en.json';

const state = vi.hoisted(() => ({
  scope: { status: 'AUTHENTICATED', userId: 'A' } as object,
  listeners: new Set<() => void>(),
  available: vi.fn(),
  blocked: vi.fn(),
  unblock: vi.fn(),
  made: vi.fn(),
}));
vi.mock('@/services/userScope', () => ({
  getScopeState: () => state.scope,
  subscribeScopeState: (fn: () => void) => {
    state.listeners.add(fn);
    return () => state.listeners.delete(fn);
  },
}));
vi.mock('@/services/circleMembershipService', () => ({
  createCircleAuthenticatedRequest: () => () => Promise.reject(new Error('not used')),
  CircleMembershipError: class extends Error {
    constructor(public readonly code: string, public readonly status = 0) {
      super(code);
    }
  },
}));
vi.mock('@/services/circleSafetyService', async (actual) => ({
  ...(await actual<typeof import('@/services/circleSafetyService')>()),
  createCircleSafetyClient: (scope: object) => {
    state.made(scope);
    return { available: state.available, blocked: state.blocked, unblock: state.unblock };
  },
}));
vi.mock('@/theme', () => ({
  af: new Proxy({}, { get: () => '#123456' }),
  afLayout: new Proxy({}, { get: () => 1 }),
}));
vi.mock('@/components/Icon', () => ({ Icon: () => null }));
vi.mock('@/components/ui/AFTag', () => ({ AFTag: () => null }));
const COPY = (en as unknown as { community: { blocked: Record<string, string> } }).community.blocked;
const say = (key: string, vars: Record<string, string> = {}) =>
  COPY[key]!.replace(/\{\{([a-z]+)\}\}/g, (_m, name: string) => vars[name] ?? '');
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (key: string, vars?: Record<string, string>) => {
      const value = COPY[key.replace('community.blocked.', '')];
      return value === undefined ? key : value.replace(/\{\{([a-z]+)\}\}/g, (_m, name: string) => vars?.[name] ?? '');
    },
  }),
}));
import { BlockedPeopleRow } from '../BlockedPeopleRow';
import { ProfilePrivacyCard } from '../ProfilePrivacyCard';
import { CircleMembershipError } from '@/services/circleMembershipService';

let host: HTMLDivElement;
let root: Root;
const JORDAN = { userId: 'jordan', name: 'Jordan', blockedAt: '2026-12-27T10:00:00.000Z' };
const SAM = { userId: 'sam', name: 'Sam', blockedAt: null };
// The screen opens over the page, outside the page's own element.
const by = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const press = async (id: string) => {
  expect(by(id), id).not.toBeNull();
  await act(async () => {
    by(id)!.click();
  });
};
async function mount(node: React.ReactElement = <BlockedPeopleRow />) {
  await act(async () => {
    root.render(node);
  });
}
const refusal = (code: string, status = 400) => new (CircleMembershipError as new (c: string, s: number) => Error)(code, status);
const switchTo = async (scope: object) => {
  await act(async () => {
    state.scope = scope;
    state.listeners.forEach((fn) => fn());
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  state.scope = { status: 'AUTHENTICATED', userId: 'A' };
  state.available.mockResolvedValue(true);
  state.blocked.mockResolvedValue([JORDAN, SAM]);
  state.unblock.mockResolvedValue(undefined);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  document.body.innerHTML = '';
});

describe('where the row appears', () => {
  it('is there once the server says blocking is installed, and reads nothing until opened', async () => {
    await mount();
    expect(by('profile-privacy-blocked')!.textContent).toContain(say('row_label'));
    expect(by('profile-privacy-blocked')!.textContent).toContain(say('row_sub'));
    expect(by('profile-privacy-blocked')!.getAttribute('aria-label')).toBe(say('row_label'));
    expect(state.blocked).not.toHaveBeenCalled();
    expect(by('circle-blocked-screen')).toBeNull();
  });

  it.each([
    ['the server says no', () => state.available.mockResolvedValue(false)],
    ['the question fails', () => state.available.mockRejectedValue(new Error('offline'))],
    ['the answer is not a plain yes', () => state.available.mockResolvedValue('yes')],
  ])('is nowhere when %s', async (_name, arrange) => {
    arrange();
    await mount();
    expect(by('profile-privacy-blocked')).toBeNull();
    expect(host.textContent).toBe('');
    expect(state.blocked).not.toHaveBeenCalled();
  });

  it('is not shown before the answer arrives', async () => {
    let answer!: (yes: boolean) => void;
    state.available.mockReturnValue(new Promise((done) => { answer = done; }));
    await mount();
    expect(by('profile-privacy-blocked')).toBeNull();
    await act(async () => answer(true));
    expect(by('profile-privacy-blocked')).not.toBeNull();
  });

  it.each([[{ status: 'ANONYMOUS' }], [{ status: 'UNRESOLVED' }], [{ status: 'UNVERIFIABLE', reason: 'x' }]])(
    'is not offered, and nothing is asked, when nobody is signed in (%o)',
    async (scope) => {
      state.scope = scope;
      await mount();
      expect(state.available).not.toHaveBeenCalled();
      expect(by('profile-privacy-blocked')).toBeNull();
    },
  );

  it('sits inside the privacy card, as its last row', async () => {
    await mount(<ProfilePrivacyCard onOpenCircle={() => undefined} blockedPeople={<BlockedPeopleRow />} />);
    const card = by('profile-privacy-card')!;
    expect(card.contains(by('profile-privacy-blocked'))).toBe(true);
    expect(card.lastElementChild).toBe(by('profile-privacy-blocked'));
  });

  it('the privacy card is unchanged where blocking is not installed', async () => {
    state.available.mockResolvedValue(false);
    await mount(<ProfilePrivacyCard onOpenCircle={() => undefined} blockedPeople={<BlockedPeopleRow />} />);
    const withRow = by('profile-privacy-card')!.innerHTML;
    await mount(<ProfilePrivacyCard onOpenCircle={() => undefined} />);
    expect(by('profile-privacy-card')!.innerHTML).toBe(withRow);
  });

  it('Profile hands the row to the privacy card', () => {
    const page = readFileSync(join(__dirname, '..', 'ProfileScreenV2.tsx'), 'utf8');
    expect(page).toMatch(/<ProfilePrivacyCard[\s\S]{0,600}blockedPeople=\{<BlockedPeopleRow \/>\}/);
  });
});

describe('what it opens', () => {
  it('reads this member\'s blocks and lists them', async () => {
    await mount();
    await press('profile-privacy-blocked');
    expect(state.blocked).toHaveBeenCalledTimes(1);
    expect(by('circle-blocked-person-jordan')!.textContent).toContain('Jordan');
    expect(by('circle-blocked-person-sam')!.textContent).toContain('Sam');
  });

  it('unblocks the person chosen, after the question', async () => {
    await mount();
    await press('profile-privacy-blocked');
    await press('circle-blocked-unblock-jordan');
    expect(state.unblock).not.toHaveBeenCalled();
    await press('circle-blocked-confirm');
    expect(state.unblock).toHaveBeenCalledTimes(1);
    expect(state.unblock).toHaveBeenCalledWith('jordan');
    expect(by('circle-blocked-unblocked')!.textContent).toBe(say('unblocked', { who: 'Jordan' }));
    expect(by('circle-blocked-person-jordan')).toBeNull();
  });

  it.each([
    ['circle_safety_unavailable', 503, 'error_unavailable'],
    ['circle_rate_limited', 429, 'error_slow_down'],
    ['sign_in_required', 0, 'error_signed_out'],
    ['session_changed', 0, 'error_signed_out'],
    ['circle_safety_failed', 500, 'error_failed'],
  ] as const)('an unblock refused with %s says why and unblocks nobody on screen', async (code, status, key) => {
    state.unblock.mockRejectedValue(refusal(code, status));
    await mount();
    await press('profile-privacy-blocked');
    await press('circle-blocked-unblock-jordan');
    await press('circle-blocked-confirm');
    expect(by('circle-blocked-problem')!.textContent).toBe(say(key));
    expect(by('circle-blocked-unblocked')).toBeNull();
  });

  it('a lost connection is not called an unblock', async () => {
    state.unblock.mockRejectedValue(new Error('offline'));
    await mount();
    await press('profile-privacy-blocked');
    await press('circle-blocked-unblock-jordan');
    await press('circle-blocked-confirm');
    expect(by('circle-blocked-problem')!.textContent).toBe(say('error_failed'));
    expect(by('circle-blocked-unblocked')).toBeNull();
  });

  it.each([
    ['circle_safety_unavailable', 503, 'error_unavailable'],
    ['sign_in_required', 0, 'error_signed_out'],
    ['request_failed', 0, 'error_load'],
  ] as const)('a list refused with %s says why and is never shown as empty', async (code, status, key) => {
    state.blocked.mockRejectedValue(refusal(code, status));
    await mount();
    await press('profile-privacy-blocked');
    expect(by('circle-blocked-problem')!.textContent).toBe(say(key));
    expect(by('circle-blocked-empty')).toBeNull();
  });

  it('reads the list again each time it is opened', async () => {
    await mount();
    await press('profile-privacy-blocked');
    await press('circle-blocked-back');
    state.blocked.mockResolvedValue([SAM]);
    await press('profile-privacy-blocked');
    expect(state.blocked).toHaveBeenCalledTimes(2);
    expect(by('circle-blocked-person-jordan')).toBeNull();
    expect(by('circle-blocked-person-sam')).not.toBeNull();
  });
});

describe('when the signed-in member changes', () => {
  it('closes the screen, forgets the list, and asks again for the new member', async () => {
    await mount();
    await press('profile-privacy-blocked');
    expect(by('circle-blocked-person-jordan')).not.toBeNull();
    const second = { status: 'AUTHENTICATED', userId: 'B' };
    state.blocked.mockResolvedValue([]);
    await switchTo(second);
    // The new member has blocking too: the row is theirs, the open screen is not.
    expect(by('profile-privacy-blocked')).not.toBeNull();
    expect(by('circle-blocked-screen')).toBeNull();
    expect(document.body.textContent).not.toContain('Jordan');
    expect(state.made).toHaveBeenLastCalledWith(second);
    expect(state.available).toHaveBeenCalledTimes(2);
    expect(state.blocked).toHaveBeenCalledTimes(1);
  });

  it('a new member without blocking gets no row', async () => {
    await mount();
    state.available.mockResolvedValue(false);
    await switchTo({ status: 'AUTHENTICATED', userId: 'B' });
    expect(by('profile-privacy-blocked')).toBeNull();
  });

  it('signing out removes the row', async () => {
    await mount();
    expect(by('profile-privacy-blocked')).not.toBeNull();
    await switchTo({ status: 'ANONYMOUS' });
    expect(by('profile-privacy-blocked')).toBeNull();
  });

  it('an answer for the member who left does not show the row to the next one', async () => {
    let answer!: (yes: boolean) => void;
    state.available.mockReturnValueOnce(new Promise((done) => { answer = done; }));
    await mount();
    state.available.mockResolvedValue(false);
    await switchTo({ status: 'AUTHENTICATED', userId: 'B' });
    await act(async () => answer(true));
    expect(by('profile-privacy-blocked')).toBeNull();
  });
});
