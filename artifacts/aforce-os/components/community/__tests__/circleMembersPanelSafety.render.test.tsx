// @vitest-environment happy-dom
/**
 * Block and report in the Circle list (SS-08): the row exists only where the
 * server says the feature does, a block removes the person from the list only
 * after the server confirmed it, and a report is sent once.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../../locales/en.json';

vi.mock('../CircleSharingPanel', () => ({ CircleSharingPanel: () => null }));
vi.mock('@/store/useAppStore', () => ({ useFeatureFlags: () => ({ circle_sharing_enabled: false }) }));
vi.mock('@/featureFlags/flags', () => ({ isCircleSharingPilotEnabled: () => false }));
const state = vi.hoisted(() => ({
  scope: { status: 'AUTHENTICATED', userId: 'A' } as object,
  listeners: new Set<() => void>(),
  list: vi.fn(),
  invitations: vi.fn(),
  invite: vi.fn(),
  accept: vi.fn(),
  remove: vi.fn(),
  revoke: vi.fn(),
  available: vi.fn(),
  block: vi.fn(),
  report: vi.fn(),
  incoming: vi.fn(),
}));
vi.mock('@/services/userScope', () => ({
  getScopeState: () => state.scope,
  subscribeScopeState: (fn: () => void) => {
    state.listeners.add(fn);
    return () => state.listeners.delete(fn);
  },
}));
vi.mock('@/services/circleMembershipService', () => ({
  createCircleMembershipClient: () => state,
  CircleMembershipError: class extends Error {
    constructor(public readonly code: string, public readonly status = 0) {
      super(code);
    }
  },
}));
vi.mock('@/services/circleSafetyService', async (actual) => ({
  ...(await actual<typeof import('@/services/circleSafetyService')>()),
  createCircleSafetyClient: () => ({ available: state.available, block: state.block, report: state.report }),
}));
vi.mock('@/services/circleMomentSharingService', () => ({
  createCircleMomentSharingClient: () => ({ incoming: state.incoming }),
}));
vi.mock('@/services/momentsStore', () => ({
  useMomentsStore: () => ({ moments: [], hydrated: false }),
}));
vi.mock('@/theme', () => ({
  af: new Proxy({}, { get: () => '#123456' }),
}));
const COMMUNITY = (en as unknown as { community: { members: Record<string, string>; safety: Record<string, string> } }).community;
const say = (key: string, who = 'Jordan') => COMMUNITY.safety[key]!.replace(/\{\{who\}\}/g, who);
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: { who?: string }) => {
      const [, group, leaf] = key.split('.');
      const value = (COMMUNITY as Record<string, Record<string, string>>)[group!]?.[leaf!];
      return value === undefined ? key : value.replace(/\{\{who\}\}/g, vars?.who ?? '');
    },
  }),
}));
import { CircleMembersPanel } from '../CircleMembersPanel';
import { CircleMembershipError } from '@/services/circleMembershipService';

let host: HTMLDivElement;
let root: Root;
const JORDAN = { userId: 'jordan', name: 'Jordan', status: 'active' };
const SAM = { userId: 'sam', name: 'Sam', status: 'active' };
// The screen opens over the list, outside the list's own element.
const by = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const press = async (id: string) => {
  expect(by(id), id).not.toBeNull();
  await act(async () => {
    by(id)!.click();
  });
};
const type = async (id: string, value: string) => {
  const field = by(id) as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  });
};
async function mount(layout: 'default' | 'demo' = 'default') {
  await act(async () => {
    root.render(<CircleMembersPanel layout={layout} />);
  });
}
const refusal = (code: string, status = 400) => new (CircleMembershipError as new (c: string, s: number) => Error)(code, status);

beforeEach(() => {
  vi.clearAllMocks();
  state.scope = { status: 'AUTHENTICATED', userId: 'A' };
  state.list.mockResolvedValue({ users: [JORDAN, SAM] });
  state.invitations.mockResolvedValue({ invitations: [] });
  state.incoming.mockRejectedValue(new Error('not migrated'));
  state.available.mockResolvedValue(true);
  state.block.mockResolvedValue({ block: {} });
  state.report.mockResolvedValue({ report: {} });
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
  it('is on every member once the server says the feature is installed', async () => {
    await mount();
    expect(by('circle-safety-row-jordan')!.textContent).toContain(COMMUNITY.safety['row']);
    expect(by('circle-safety-row-jordan')!.getAttribute('aria-label')).toBe(say('title'));
    expect(by('circle-safety-row-sam')).not.toBeNull();
    expect(by('circle-safety-screen')).toBeNull();
  });

  it.each([
    ['the server says no', () => state.available.mockResolvedValue(false)],
    ['the question fails', () => state.available.mockRejectedValue(new Error('offline'))],
    ['the answer is not a plain yes', () => state.available.mockResolvedValue('yes')],
  ])('is nowhere when %s, and removal still works', async (_name, arrange) => {
    arrange();
    await mount();
    expect(host.textContent).toContain('Jordan');
    expect(document.querySelector('[data-testid^="circle-safety"]')).toBeNull();
    expect(host.textContent).not.toContain(COMMUNITY.safety['row']);
    expect(host.textContent).toContain(COMMUNITY.members['remove']);
  });

  it('is not shown before the answer arrives', async () => {
    let answer!: (yes: boolean) => void;
    state.available.mockReturnValue(new Promise((done) => { answer = done; }));
    await mount();
    expect(host.textContent).toContain('Jordan');
    expect(by('circle-safety-row-jordan')).toBeNull();
    await act(async () => answer(true));
    expect(by('circle-safety-row-jordan')).not.toBeNull();
  });

  it('is in the Circles tab layout too, inside the opened member', async () => {
    await mount('demo');
    expect(by('circle-safety-row-jordan')).toBeNull();
    await press('circle-row-jordan');
    expect(by('circle-safety-row-jordan')).not.toBeNull();
    expect(by('circle-safety-row-sam')).toBeNull();
  });

  it('is not offered to someone signed out', async () => {
    state.scope = { status: 'ANONYMOUS' };
    await mount();
    expect(state.available).not.toHaveBeenCalled();
    expect(document.querySelector('[data-testid^="circle-safety"]')).toBeNull();
  });
});

describe('blocking from the list', () => {
  it('opens for the person tapped and blocks nobody until confirmed', async () => {
    await mount();
    await press('circle-safety-row-jordan');
    expect(by('circle-safety-screen')!.textContent).toContain(say('title'));
    await press('circle-safety-block');
    expect(state.block).not.toHaveBeenCalled();
    expect(state.list).toHaveBeenCalledTimes(1);
  });

  it('blocks that person, then the list no longer has them', async () => {
    await mount();
    await press('circle-safety-row-jordan');
    await press('circle-safety-block');
    state.list.mockResolvedValue({ users: [SAM] });
    await press('circle-safety-block-confirm');
    expect(state.block).toHaveBeenCalledTimes(1);
    expect(state.block).toHaveBeenCalledWith('jordan');
    expect(by('circle-safety-blocked')!.textContent).toBe(say('blocked_title'));
    expect(state.list).toHaveBeenCalledTimes(2);
    expect(host.textContent).not.toContain('Jordan');
    expect(host.textContent).toContain('Sam');
    expect(state.remove).not.toHaveBeenCalled();
  });

  it('a block the server refused leaves the person in the list and says why', async () => {
    state.block.mockRejectedValue(refusal('circle_safety_unavailable', 503));
    await mount();
    await press('circle-safety-row-jordan');
    await press('circle-safety-block');
    await press('circle-safety-block-confirm');
    expect(by('circle-safety-problem')!.textContent).toBe(say('error_unavailable'));
    expect(by('circle-safety-blocked')).toBeNull();
    expect(state.list).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('Jordan');
  });

  it('if they already left the Circle, it says so and refreshes the list', async () => {
    state.block.mockRejectedValue(refusal('member_not_available', 404));
    await mount();
    await press('circle-safety-row-jordan');
    await press('circle-safety-block');
    state.list.mockResolvedValue({ users: [SAM] });
    await press('circle-safety-block-confirm');
    expect(by('circle-safety-problem')!.textContent).toBe(say('error_not_in_circle'));
    expect(by('circle-safety-blocked')).toBeNull();
    expect(host.textContent).not.toContain('Jordan');
  });

  it('a lost connection is not called a block', async () => {
    state.block.mockRejectedValue(new Error('offline'));
    await mount();
    await press('circle-safety-row-jordan');
    await press('circle-safety-block');
    await press('circle-safety-block-confirm');
    expect(by('circle-safety-problem')!.textContent).toBe(say('error_failed'));
    expect(by('circle-safety-blocked')).toBeNull();
  });
});

describe('reporting from the list', () => {
  const openReport = async () => {
    await mount();
    await press('circle-safety-row-jordan');
    await press('circle-safety-report');
  };
  const sentIds = () => state.report.mock.calls.map((call) => (call[0] as { requestId: string }).requestId);

  it('sends who, why and the words once, and blocks nobody', async () => {
    await openReport();
    await press('circle-safety-reason-harassment');
    await type('circle-safety-details', '  Keeps asking.  ');
    await press('circle-safety-report-submit');
    expect(state.report).toHaveBeenCalledTimes(1);
    expect(state.report.mock.calls[0]![0]).toMatchObject({ memberUserId: 'jordan', reason: 'harassment', details: 'Keeps asking.' });
    expect(sentIds()[0]).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(by('circle-safety-reported')!.textContent).toBe(say('reported_title'));
    expect(state.block).not.toHaveBeenCalled();
    expect(state.list).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('Jordan');
  });

  it('trying the same report again reuses its id, so it is saved once', async () => {
    state.report.mockRejectedValueOnce(new Error('offline'));
    await openReport();
    await press('circle-safety-reason-other');
    await press('circle-safety-report-submit');
    expect(by('circle-safety-problem')!.textContent).toBe(say('error_failed'));
    await press('circle-safety-report-submit');
    expect(by('circle-safety-reported')).not.toBeNull();
    const [first, second] = sentIds();
    expect(second).toBe(first);
  });

  it('changed words are a new report with a new id', async () => {
    state.report.mockRejectedValueOnce(new Error('offline'));
    await openReport();
    await press('circle-safety-reason-other');
    await press('circle-safety-report-submit');
    await type('circle-safety-details', 'More detail.');
    await press('circle-safety-report-submit');
    const [first, second] = sentIds();
    expect(second).not.toBe(first);
  });

  it('a second report after one was sent has its own id', async () => {
    await openReport();
    await press('circle-safety-reason-other');
    await press('circle-safety-report-submit');
    await press('circle-safety-done');
    await press('circle-safety-row-jordan');
    await press('circle-safety-report');
    await press('circle-safety-reason-other');
    await press('circle-safety-report-submit');
    const [first, second] = sentIds();
    expect(second).not.toBe(first);
  });

  it('another report in the same visit, with the same words, is still a new report', async () => {
    await openReport();
    await press('circle-safety-reason-other');
    await press('circle-safety-report-submit');
    await press('circle-safety-also-block');
    await press('circle-safety-cancel');
    await press('circle-safety-report');
    await press('circle-safety-report-submit');
    expect(state.report).toHaveBeenCalledTimes(2);
    const [first, second] = sentIds();
    expect(second).not.toBe(first);
  });

  it('the daily limit is said plainly and nothing is called sent', async () => {
    state.report.mockRejectedValue(refusal('report_limit_reached', 429));
    await openReport();
    await press('circle-safety-reason-other');
    await press('circle-safety-report-submit');
    expect(by('circle-safety-problem')!.textContent).toBe(say('error_limit'));
    expect(by('circle-safety-reported')).toBeNull();
  });

  it('"Also block" after a report blocks the same person', async () => {
    await openReport();
    await press('circle-safety-reason-unwanted_invites');
    await press('circle-safety-report-submit');
    await press('circle-safety-also-block');
    expect(state.block).not.toHaveBeenCalled();
    await press('circle-safety-block-confirm');
    expect(state.block).toHaveBeenCalledWith('jordan');
  });
});

describe('opening and leaving', () => {
  it('each opening starts at the first step, for the person tapped', async () => {
    await mount();
    await press('circle-safety-row-jordan');
    await press('circle-safety-report');
    await press('circle-safety-cancel');
    await press('circle-safety-back');
    await press('circle-safety-row-sam');
    expect(by('circle-safety-screen')!.textContent).toContain(say('title', 'Sam'));
    expect(by('circle-safety-screen')!.textContent).not.toContain('Jordan');
    await press('circle-safety-block');
    await press('circle-safety-block-confirm');
    expect(state.block).toHaveBeenCalledWith('sam');
  });

  it('switching account closes it and forgets who it was for', async () => {
    await mount();
    await press('circle-safety-row-jordan');
    expect(by('circle-safety-screen')).not.toBeNull();
    state.list.mockResolvedValue({ users: [] });
    await act(async () => {
      state.scope = { status: 'AUTHENTICATED', userId: 'B' };
      state.listeners.forEach((fn) => fn());
    });
    expect(by('circle-safety-screen')).toBeNull();
    expect(document.body.textContent).not.toContain('Jordan');
  });
});

describe('using the code of someone you blocked', () => {
  it('says the code cannot be used because you blocked them', async () => {
    state.list.mockResolvedValue({ users: [] });
    state.accept.mockRejectedValue(refusal('member_blocked', 409));
    await mount();
    const set = async (label: string, value: string) => {
      const field = host.querySelector(`[aria-label="${label}"]`) as HTMLInputElement;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
    await set(COMMUNITY.members['name']!, 'Alice');
    await set(COMMUNITY.members['paste']!, 'their-code');
    const accept = Array.from(host.querySelectorAll('[role="button"]')).find((el) => el.textContent === COMMUNITY.members['accept']) as HTMLElement;
    await act(async () => accept.click());
    expect(host.textContent).toContain(COMMUNITY.members['blocked_invite']);
    expect(host.textContent).not.toContain(COMMUNITY.members['invalid_invite']);
  });
});
