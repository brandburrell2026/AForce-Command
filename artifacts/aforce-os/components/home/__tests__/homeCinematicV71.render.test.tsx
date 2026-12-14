// @vitest-environment happy-dom
/**
 * Home, rendered: the date, greeting and weather at the top, the hero as one
 * button, the next-move card with its one log button, "Why this?", the tip
 * slot, the opening reveal, and the one-time tip's storage. (v7.1 slice S1,
 * then the "Every tab, one system." app prototype, approved 2026-12-13.)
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
vi.mock('@/components/world/WorldPhoto', () => ({ WorldPhotoImage: () => <i data-testid="photo" /> }));
vi.mock('@/components/Icon', () => ({ Icon: () => <i data-testid="icon" /> }));
const store = new Map<string, string>();
vi.mock('@/services/scopedStorage', () => ({
  scopedStorage: {
    getItem: vi.fn(async (k: string) => store.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => void store.set(k, v)),
  },
}));

import { HomeCinematic, HOME_HERO_PHOTO_HEIGHT, HOME_RING_SIZE_CARD, type HomeCinematicProps } from '../cinematic/HomeCinematic';
import {
  HomeDayReveal,
  HOME_REVEAL_HOLD_MS,
  HOME_REVEAL_HOLD_REDUCED_MS,
  __resetHomeReveal,
  homeRevealPending,
} from '../cinematic/HomeDayReveal';
import { HomeBodyCard, HomeScanRow, HomeWeekCard } from '../cinematic/HomeBelowCards';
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
  dateClock: 'Sat · Dec 13 · 6:45 AM',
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
  ...over,
});

describe('Home v7.1', () => {
  it('the whole hero is one button that names what it opens and calls through once', () => {
    const p = base();
    act(() => root.render(<HomeCinematic {...p} />));
    const btn = by('home-moment-action')!;
    expect(btn.textContent).toContain('Team review');
    expect(btn.textContent).toContain('Not prepared yet →');
    expect(btn.getAttribute('aria-label')).toBe('Prepare it. Team review');
    act(() => btn.click());
    expect(p.onPressMoment).toHaveBeenCalledTimes(1);
    expect(by('home-next-moment')!.textContent).toContain('TODAY · 2:00 PM · 8 MIN');
  });

  it('the top shows the date and clock, then the greeting', () => {
    act(() => root.render(<HomeCinematic {...base()} />));
    expect(by('home-date-clock')!.textContent).toBe('SAT · DEC 13 · 6:45 AM');
    expect(host.querySelector('[role="heading"]')!.textContent).toBe('Good morning, Ana.');
    expect(HOME_HERO_PHOTO_HEIGHT).toBe(600);
    expect(HOME_RING_SIZE_CARD).toBe(104);
  });

  it('the weather pill shows only with a reading, switches units, and marks a sample', () => {
    act(() => root.render(<HomeCinematic {...base()} />));
    expect(by('home-weather')).toBeNull();
    const onToggleUnit = vi.fn();
    act(() => root.render(<HomeCinematic {...base({ weather: { temp: '74°F', rest: 'Austin · Clear', sample: false, onToggleUnit } })} />));
    expect(by('home-weather')!.textContent).toBe('74°F· Austin · Clear');
    act(() => by('home-weather-unit')!.click());
    expect(onToggleUnit).toHaveBeenCalledTimes(1);
    act(() => root.render(<HomeCinematic {...base({ weather: { temp: '74°F', rest: 'Austin · Clear', sample: true, onToggleUnit } })} />));
    expect(by('home-weather')!.textContent).toContain('SAMPLE');
  });

  it('the next-move card: label, ring, move, intake, one log button and no scan pill', () => {
    const p = base();
    act(() => root.render(<HomeCinematic {...p} />));
    const card = by('home-next-move')!;
    expect(card.textContent).toContain('YOUR NEXT MOVE');
    expect(card.textContent).toContain('50%');
    expect(card.textContent).toContain('Hydrate: 16 oz now.');
    expect(card.querySelector('[role="progressbar"]')!.getAttribute('aria-label')).toBe("Today's water, 50% of your target");
    act(() => by('home-log')!.click());
    expect(p.onLog).toHaveBeenCalledTimes(1);
    expect(by('home-log')!.textContent).toBe('Log water');
    expect(by('home-scan')).toBeNull();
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

  it('a busy log button is disabled and does not fire', () => {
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

describe('the cards under the panel', () => {
  it('the body card shows each reading and its source, and nothing with no readings', () => {
    act(() => root.render(<HomeBodyCard rows={[]} source="Apple Health" />));
    expect(by('home-body-card')).toBeNull();
    act(() =>
      root.render(
        <HomeBodyCard
          rows={[{ key: 'sleep', name: 'Sleep last night', value: '5h 42m' }, { key: 'heart', name: 'Resting heart rate', value: '58 bpm' }]}
          source="Apple Health · synced 6:42 AM"
        />,
      ),
    );
    expect(by('home-body-card')!.textContent).toContain('YOUR BODY · NOW');
    expect(by('home-body-sleep')!.textContent).toBe('Sleep last night5h 42m');
    expect(by('home-body-heart')!.getAttribute('aria-label')).toBe('Resting heart rate, 58 bpm');
    expect(by('home-body-source')!.textContent).toBe('Apple Health · synced 6:42 AM');
  });

  it('a Scan tile opens its own scan, once', () => {
    const onOpen = vi.fn();
    const tiles = [{ key: 'scan' as const, title: 'HydroScan', detail: 'Scan a drink', icon: 'camera', route: '/scan' as const }];
    act(() => root.render(<HomeScanRow tiles={tiles} onOpen={onOpen} />));
    expect(by('home-scan-skin')).toBeNull();
    act(() => by('home-scan-scan')!.click());
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(tiles[0]);
    act(() => root.render(<HomeScanRow tiles={[]} onOpen={onOpen} />));
    expect(by('home-scan-row')).toBeNull();
  });

  it('the weekly card names the report and opens it', () => {
    const onOpen = vi.fn();
    act(() => root.render(<HomeWeekCard eyebrow="Your week" title="Your week, in one report." detail="What improved" onOpen={onOpen} />));
    expect(by('home-week-card')!.textContent).toBe('YOUR WEEKYour week, in one report.What improved →');
    act(() => by('home-week-card')!.click());
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('the sky sits in the hero only when a photograph is there', () => {
    act(() => root.render(<HomeCinematic {...base({ sky: <span data-testid="sky" /> })} />));
    expect(by('sky')).toBeNull();
    act(() => root.render(<HomeCinematic {...base({ sky: <span data-testid="sky" />, photo: 1 })} />));
    expect(by('home-hero-photo')!.querySelector('[data-testid="sky"]')).not.toBeNull();
  });
});

describe('the opening reveal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    __resetHomeReveal();
  });
  afterEach(() => vi.useRealTimers());

  it('shows its lines over the hero, hidden from screen readers', () => {
    act(() =>
      root.render(
        <HomeCinematic
          {...base()}
          reveal={<HomeDayReveal lines={['Austin · Clear · 74°F', '2 Moments today']} closing="Your day is ready" reduced onDone={vi.fn()} />}
        />,
      ),
    );
    const cover = by('home-day-reveal')!;
    expect(cover.textContent).toContain('AUSTIN · CLEAR · 74°F');
    expect(cover.textContent).toContain('2 MOMENTS TODAY');
    expect(cover.textContent).toContain('YOUR DAY IS READY');
    expect(cover.querySelector('[role="button"]')).toBeNull();
  });

  it('under Reduce Motion it leaves after a short beat, once, and is not pending again', () => {
    const onDone = vi.fn();
    expect(homeRevealPending()).toBe(true);
    act(() => root.render(<HomeDayReveal lines={[]} closing="Ready when you are" reduced onDone={onDone} />));
    act(() => void vi.advanceTimersByTime(HOME_REVEAL_HOLD_REDUCED_MS - 1));
    expect(onDone).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(homeRevealPending()).toBe(false);
    act(() => by('home-day-reveal-skip')?.click());
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a tap ends it early and it holds longer with motion on', () => {
    const onDone = vi.fn();
    act(() => root.render(<HomeDayReveal lines={[]} closing="Ready when you are" reduced onDone={onDone} />));
    act(() => by('home-day-reveal-skip')!.click());
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(HOME_REVEAL_HOLD_MS).toBeGreaterThan(HOME_REVEAL_HOLD_REDUCED_MS);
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
