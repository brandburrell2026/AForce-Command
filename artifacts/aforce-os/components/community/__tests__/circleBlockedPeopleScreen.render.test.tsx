// @vitest-environment happy-dom
/**
 * "Blocked people" (SS-08): the screen says nobody is blocked only when the
 * list came back empty, asks before it unblocks, and says someone is
 * unblocked only when the caller confirmed it.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../../locales/en.json';

vi.mock('@/theme', () => ({ af: new Proxy({}, { get: () => '#123456' }) }));
const COPY = (en as unknown as { community: { blocked: Record<string, string> } }).community.blocked;
const say = (key: string, vars: Record<string, string> = {}) =>
  COPY[key]!.replace(/\{\{([a-z]+)\}\}/g, (_m, name: string) => vars[name] ?? '');
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (key: string, vars?: Record<string, string>) => {
      const leaf = key.replace('community.blocked.', '');
      const value = COPY[leaf];
      return value === undefined ? key : value.replace(/\{\{([a-z]+)\}\}/g, (_m, name: string) => vars?.[name] ?? '');
    },
  }),
}));
import { CircleBlockedPeopleScreen, type BlockedPeopleLoad } from '../CircleBlockedPeopleScreen';
import type { CircleSafetyOutcome } from '@/services/circleSafetyService';

let host: HTMLDivElement;
let root: Root;
const JORDAN = { userId: 'jordan', name: 'Jordan', blockedAt: '2026-12-27T10:00:00.000Z' };
const SAM = { userId: 'sam', name: 'Sam', blockedAt: '2026-12-01T10:00:00.000Z' };
const load = vi.fn<() => Promise<BlockedPeopleLoad>>();
const onUnblock = vi.fn<(userId: string) => Promise<CircleSafetyOutcome>>();
const onClose = vi.fn();
const by = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const text = () => host.textContent ?? '';
const press = async (id: string) => {
  expect(by(id), id).not.toBeNull();
  await act(async () => {
    by(id)!.click();
  });
};
async function mount() {
  await act(async () => {
    root.render(<CircleBlockedPeopleScreen load={load} onUnblock={onUnblock} onClose={onClose} />);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  load.mockResolvedValue({ kind: 'done', people: [JORDAN, SAM] });
  onUnblock.mockResolvedValue({ kind: 'done' });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('the list', () => {
  it('shows each blocked person with the day they were blocked and an Unblock control', async () => {
    await mount();
    expect(load).toHaveBeenCalledTimes(1);
    expect(text()).toContain(say('title'));
    expect(text()).toContain(say('body'));
    expect(by('circle-blocked-person-jordan')!.textContent).toContain('Jordan');
    expect(by('circle-blocked-person-jordan')!.textContent).toMatch(/Blocked .*27.*2026|Blocked .*2026/);
    expect(by('circle-blocked-unblock-jordan')!.getAttribute('aria-label')).toBe(say('unblock_a11y', { who: 'Jordan' }));
    expect(by('circle-blocked-person-sam')).not.toBeNull();
    expect(text()).toContain(say('note'));
    expect(by('circle-blocked-empty')).toBeNull();
    expect(by('circle-blocked-problem')).toBeNull();
  });

  it('while it is being read, says so and does not say nobody is blocked', async () => {
    let answer!: (value: BlockedPeopleLoad) => void;
    load.mockReturnValue(new Promise((done) => { answer = done; }));
    await mount();
    expect(by('circle-blocked-loading')!.textContent).toBe(say('loading'));
    expect(text()).not.toContain(say('empty'));
    await act(async () => answer({ kind: 'done', people: [] }));
    expect(by('circle-blocked-loading')).toBeNull();
    expect(by('circle-blocked-empty')!.textContent).toBe(say('empty'));
  });

  it('says nobody is blocked only when the list came back empty', async () => {
    load.mockResolvedValue({ kind: 'done', people: [] });
    await mount();
    expect(by('circle-blocked-empty')!.textContent).toBe(say('empty'));
    expect(by('circle-blocked-list')).toBeNull();
    expect(text()).not.toContain(say('note'));
  });

  it.each([
    ['unavailable', 'error_unavailable'],
    ['slow_down', 'error_slow_down'],
    ['signed_out', 'error_signed_out'],
    ['failed', 'error_load'],
    ['not_in_circle', 'error_load'],
    ['limit', 'error_load'],
  ] as const)('a list that came back %s says so, offers another try, and never reads as empty', async (kind, key) => {
    load.mockResolvedValue({ kind });
    await mount();
    expect(by('circle-blocked-problem')!.textContent).toBe(say(key));
    expect(by('circle-blocked-empty')).toBeNull();
    expect(text()).not.toContain(say('empty'));
    expect(by('circle-blocked-retry')).not.toBeNull();
  });

  it('a read that throws is a failure, not an empty list', async () => {
    load.mockRejectedValue(new Error('offline'));
    await mount();
    expect(by('circle-blocked-problem')!.textContent).toBe(say('error_load'));
    expect(by('circle-blocked-empty')).toBeNull();
  });

  it('Try again reads the list again and shows it', async () => {
    load.mockResolvedValueOnce({ kind: 'failed' });
    await mount();
    await press('circle-blocked-retry');
    expect(load).toHaveBeenCalledTimes(2);
    expect(by('circle-blocked-problem')).toBeNull();
    expect(by('circle-blocked-person-jordan')).not.toBeNull();
  });

  it('a person with no name or date is still listed and can be unblocked', async () => {
    load.mockResolvedValue({ kind: 'done', people: [{ userId: 'x', name: '', blockedAt: null }] });
    await mount();
    expect(by('circle-blocked-person-x')!.textContent).toContain(say('unnamed'));
    expect(by('circle-blocked-person-x')!.textContent).not.toMatch(/Blocked \d|Invalid/);
    await press('circle-blocked-unblock-x');
    expect(text()).toContain(say('confirm_title', { who: say('unnamed') }));
  });

  it('Back leaves the screen', async () => {
    await mount();
    await press('circle-blocked-back');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('unblocking', () => {
  it('asks first, in words that say what it does not do, and Cancel changes nothing', async () => {
    await mount();
    await press('circle-blocked-unblock-jordan');
    expect(text()).toContain(say('confirm_title', { who: 'Jordan' }));
    expect(text()).toContain(say('confirm_body', { who: 'Jordan' }));
    expect(onUnblock).not.toHaveBeenCalled();
    await press('circle-blocked-cancel');
    expect(onUnblock).not.toHaveBeenCalled();
    expect(by('circle-blocked-person-jordan')).not.toBeNull();
    expect(by('circle-blocked-unblocked')).toBeNull();
  });

  it('Back from the question returns to the list without unblocking or leaving', async () => {
    await mount();
    await press('circle-blocked-unblock-jordan');
    await press('circle-blocked-back');
    expect(onUnblock).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(by('circle-blocked-person-jordan')).not.toBeNull();
  });

  it('unblocks that person, says so, and they leave the list', async () => {
    await mount();
    await press('circle-blocked-unblock-jordan');
    await press('circle-blocked-confirm');
    expect(onUnblock).toHaveBeenCalledTimes(1);
    expect(onUnblock).toHaveBeenCalledWith('jordan');
    expect(by('circle-blocked-unblocked')!.textContent).toBe(say('unblocked', { who: 'Jordan' }));
    expect(by('circle-blocked-person-jordan')).toBeNull();
    expect(by('circle-blocked-person-sam')).not.toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('unblocking the last person leaves the empty line', async () => {
    load.mockResolvedValue({ kind: 'done', people: [SAM] });
    await mount();
    await press('circle-blocked-unblock-sam');
    await press('circle-blocked-confirm');
    expect(by('circle-blocked-empty')!.textContent).toBe(say('empty'));
    expect(by('circle-blocked-unblocked')!.textContent).toBe(say('unblocked', { who: 'Sam' }));
  });

  it('a second tap while it is going out sends one unblock', async () => {
    let finish!: (value: CircleSafetyOutcome) => void;
    onUnblock.mockReturnValue(new Promise((done) => { finish = done; }));
    await mount();
    await press('circle-blocked-unblock-jordan');
    // Two taps before the screen has redrawn, then one after.
    await act(async () => {
      by('circle-blocked-confirm')!.click();
      by('circle-blocked-confirm')!.click();
    });
    await act(async () => { by('circle-blocked-confirm')!.click(); });
    expect(onUnblock).toHaveBeenCalledTimes(1);
    expect(by('circle-blocked-confirm')!.textContent).toBe(say('unblocking'));
    expect(by('circle-blocked-unblocked')).toBeNull();
    await act(async () => finish({ kind: 'done' }));
    expect(by('circle-blocked-unblocked')).not.toBeNull();
  });

  it.each([
    ['unavailable', 'error_unavailable'],
    ['slow_down', 'error_slow_down'],
    ['signed_out', 'error_signed_out'],
    ['failed', 'error_failed'],
    ['not_in_circle', 'error_failed'],
    ['limit', 'error_failed'],
  ] as const)('an unblock that came back %s says so, and the person stays blocked in the list', async (kind, key) => {
    onUnblock.mockResolvedValue({ kind });
    await mount();
    await press('circle-blocked-unblock-jordan');
    await press('circle-blocked-confirm');
    expect(by('circle-blocked-problem')!.textContent).toBe(say(key));
    expect(text()).toContain(say('confirm_title', { who: 'Jordan' }));
    await press('circle-blocked-cancel');
    expect(by('circle-blocked-person-jordan')).not.toBeNull();
    expect(by('circle-blocked-unblocked')).toBeNull();
    expect(by('circle-blocked-problem')).toBeNull();
  });

  it('an unblock that throws is a failure, not an unblock', async () => {
    onUnblock.mockRejectedValue(new Error('offline'));
    await mount();
    await press('circle-blocked-unblock-jordan');
    await press('circle-blocked-confirm');
    expect(by('circle-blocked-problem')!.textContent).toBe(say('error_failed'));
    expect(by('circle-blocked-unblocked')).toBeNull();
  });

  it('a failure with one person does not follow to the next', async () => {
    onUnblock.mockResolvedValueOnce({ kind: 'failed' });
    await mount();
    await press('circle-blocked-unblock-jordan');
    await press('circle-blocked-confirm');
    await press('circle-blocked-back');
    await press('circle-blocked-unblock-sam');
    expect(by('circle-blocked-problem')).toBeNull();
    await press('circle-blocked-confirm');
    expect(onUnblock).toHaveBeenLastCalledWith('sam');
    expect(by('circle-blocked-unblocked')!.textContent).toBe(say('unblocked', { who: 'Sam' }));
  });

  it('the "is unblocked" line goes when another person is opened', async () => {
    await mount();
    await press('circle-blocked-unblock-jordan');
    await press('circle-blocked-confirm');
    expect(by('circle-blocked-unblocked')).not.toBeNull();
    await press('circle-blocked-unblock-sam');
    await press('circle-blocked-cancel');
    expect(by('circle-blocked-unblocked')).toBeNull();
  });
});

describe('what the screen never shows', () => {
  it('no score, state or health word, and no Undo', async () => {
    await mount();
    await press('circle-blocked-unblock-jordan');
    expect(text()).not.toMatch(/hydrostate|score|readiness|recovery|undo/i);
  });
});
