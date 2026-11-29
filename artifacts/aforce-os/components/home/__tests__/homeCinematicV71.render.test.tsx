// @vitest-environment happy-dom
/**
 * Home in the Founder demo v7.1 layout (slice S1, docs/visual-parity/v7-1),
 * rendered: the hero's one button, the next-move card, "Why this?", the tip
 * slot, and the one-time tip's storage.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => <div data-testid="fade" /> }));
vi.mock('react-native-svg', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <svg>{children}</svg>,
  Circle: () => <circle />,
  Line: () => <line />,
}));
const store = new Map<string, string>();
vi.mock('@/services/scopedStorage', () => ({
  scopedStorage: {
    getItem: vi.fn(async (k: string) => store.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => void store.set(k, v)),
  },
}));

import { HomeCinematic, type HomeCinematicProps } from '../cinematic/HomeCinematic';
import { HOME_PROFILE_TIP_KEY, markHomeProfileTipSeen, readHomeProfileTipSeen } from '@/services/homeProfileTip';
import { scopedStorage } from '@/services/scopedStorage';

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  store.clear();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const by = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

const base = (over: Partial<HomeCinematicProps> = {}): HomeCinematicProps => ({
  greeting: 'Good morning, Ana.',
  momentEyebrow: 'Today · 2:00 PM · 8 min',
  momentTitle: 'Team review',
  momentStatus: 'Not prepared yet',
  momentActionLabel: 'Prepare it',
  onPressMoment: vi.fn(),
  ring: { progress: 0.5, value: '50%', label: '' },
  ringAccessibilityLabel: "Today's water, 50% of your target",
  moveTitle: 'Hydrate: 16 oz now.',
  intakeNote: '18 of 36 oz · updated 9:05 AM',
  logLabel: 'Log water',
  onLog: vi.fn(),
  scanLabel: 'Scan a drink',
  onScan: vi.fn(),
  ...over,
});

describe('Home v7.1', () => {
  it('the hero has one button that names what it opens and calls through once', () => {
    const p = base();
    act(() => root.render(<HomeCinematic {...p} />));
    const btn = by('home-moment-action')!;
    expect(btn.textContent).toBe('Prepare it');
    expect(btn.getAttribute('aria-label')).toBe('Prepare it. Team review');
    act(() => btn.click());
    expect(p.onPressMoment).toHaveBeenCalledTimes(1);
    expect(by('home-next-moment')!.textContent).toContain('TODAY · 2:00 PM · 8 MIN');
  });

  it('the next-move card: label, ring, move, intake, two small pills', () => {
    const p = base();
    act(() => root.render(<HomeCinematic {...p} />));
    const card = by('home-next-move')!;
    expect(card.textContent).toContain('YOUR NEXT MOVE');
    expect(card.textContent).toContain('50%');
    expect(card.textContent).toContain('Hydrate: 16 oz now.');
    expect(card.querySelector('[role="progressbar"]')!.getAttribute('aria-label')).toBe("Today's water, 50% of your target");
    act(() => by('home-log')!.click());
    act(() => by('home-scan')!.click());
    expect(p.onLog).toHaveBeenCalledTimes(1);
    expect(p.onScan).toHaveBeenCalledTimes(1);
  });

  it('"Why this?" opens the reason, and is absent with no reason', () => {
    act(() => root.render(<HomeCinematic {...base({ why: 'Your last drink was three hours ago.' })} />));
    expect(by('home-why')!.textContent).toBe('Why this?');
    expect(by('home-why-body')).toBeNull();
    act(() => by('home-why')!.click());
    expect(by('home-why-body')!.textContent).toBe('Your last drink was three hours ago.');
    act(() => root.render(<HomeCinematic {...base()} />));
    expect(by('home-why')).toBeNull();
  });

  it('a busy log pill is disabled and does not fire', () => {
    const p = base({ logBusy: true });
    act(() => root.render(<HomeCinematic {...p} />));
    act(() => by('home-log')!.click());
    expect(p.onLog).not.toHaveBeenCalled();
  });

  it('the tip slot renders only when given', () => {
    act(() => root.render(<HomeCinematic {...base()} />));
    expect(by('home-profile-tip')).toBeNull();
    act(() => root.render(<HomeCinematic {...base({ profileTip: <span>tip</span> })} />));
    expect(by('home-profile-tip')!.textContent).toBe('tip');
  });

  it('children (Travel, Before/Return) sit below the card', () => {
    act(() => root.render(<HomeCinematic {...base()}><span data-testid="below-child" /></HomeCinematic>));
    expect(by('below-child')).not.toBeNull();
  });
});

describe('the one-time Profile tip', () => {
  it('is unseen at first, seen after dismissing, and dismissing twice writes the same one key', async () => {
    expect(await readHomeProfileTipSeen()).toBe(false);
    await markHomeProfileTipSeen();
    await markHomeProfileTipSeen();
    expect(await readHomeProfileTipSeen()).toBe(true);
    expect([...store.keys()]).toEqual([HOME_PROFILE_TIP_KEY]);
  });
  it('fails closed: a storage error counts as seen, so it never nags', async () => {
    vi.mocked(scopedStorage.getItem).mockRejectedValueOnce(new Error('disk'));
    expect(await readHomeProfileTipSeen()).toBe(true);
  });
});
