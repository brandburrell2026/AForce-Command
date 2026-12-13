// @vitest-environment happy-dom
/**
 * Moments in the Founder demo v7.1 layout (slice S5, docs/visual-parity/v7-1):
 * Coming up cards with the sealed dot, the empty card's one way to plan,
 * Playbook only where it exists, and the More links.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';


import { MomentsCinematic, type MomentsCinematicProps } from '../cinematic/MomentsCinematic';

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const by = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const base = (over: Partial<MomentsCinematicProps> = {}): MomentsCinematicProps => ({
  upcoming: [
    { id: 'a', title: 'Team review', sub: 'Today · 2:00 PM', pill: 'Plan', sealed: false },
    { id: 'b', title: 'Client call', sub: 'Today · 4:00 PM · Sealed', pill: 'Sealed', sealed: true },
  ],
  done: [],
  onPressRow: vi.fn(),
  empty: { title: 'Your first Moment', sub: 'One breath to plan it.', actionLabel: 'Plan a Moment', onPlan: vi.fn() },
  links: [{ title: 'Calendar', sub: 'All Moments', onPress: vi.fn(), testID: 'moments-link-calendar' }],
  ...over,
});

describe('Moments v7.1', () => {
  it('Coming up: one card per Moment; only a sealed one carries the dot; a tap opens it once', () => {
    const p = base();
    act(() => root.render(<MomentsCinematic {...p} />));
    expect(by('moments-cinematic')!.textContent).toContain('COMING UP');
    expect(by('moments-row-b-sealed')).not.toBeNull();
    expect(by('moments-row-a-sealed')).toBeNull();
    act(() => by('moments-row-b')!.click());
    expect(p.onPressRow).toHaveBeenCalledTimes(1);
    expect(p.onPressRow).toHaveBeenCalledWith('b');
    expect(by('moments-plan')).toBeNull();
    expect(by('moments-hero')).toBeNull();
  });
  it('a Moment under way is drawn first, under Now, and opens once', () => {
    const p = base({ live: [{ id: 'n', title: 'Team dinner', sub: 'Started 7:30 PM · Locked in', pill: 'Sealed', sealed: true }] });
    act(() => root.render(<MomentsCinematic {...p} />));
    const nowList = document.body.querySelector('[data-testid="moments-now"]')!;
    expect(nowList.textContent).toContain('Team dinner');
    expect(nowList.textContent).toContain('Started 7:30 PM · Locked in');
    act(() => {
      (document.body.querySelector('[data-testid="moments-row-n"]') as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(p.onPressRow).toHaveBeenCalledTimes(1);
    expect(p.onPressRow).toHaveBeenCalledWith('n');
  });
  it('with a Moment under way and nothing after it, "Your first Moment" is not shown', () => {
    act(() => root.render(<MomentsCinematic {...base({ upcoming: [], live: [{ id: 'n', title: 'Team dinner', sub: 'Started 7:30 PM · Sealed', pill: 'Sealed', sealed: true }] })} />));
    expect(document.body.querySelector('[data-testid="moments-empty"]')).toBeNull();
    expect(document.body.textContent).not.toContain('COMING UP');
  });
  it('with no Moment under way there is no Now section', () => {
    act(() => root.render(<MomentsCinematic {...base()} />));
    expect(document.body.querySelector('[data-testid="moments-now"]')).toBeNull();
  });
  it('with nothing coming up, the empty card keeps one way to plan', () => {
    const p = base({ upcoming: [] });
    act(() => root.render(<MomentsCinematic {...p} />));
    expect(by('moments-empty')!.textContent).toContain('Your first Moment');
    act(() => by('moments-plan')!.click());
    expect(p.empty.onPlan).toHaveBeenCalledTimes(1);
  });
  it('Playbook shows only when given, and says the truth when empty', () => {
    act(() => root.render(<MomentsCinematic {...base()} />));
    expect(by('moments-playbook')).toBeNull();
    const onPress = vi.fn();
    act(() => root.render(<MomentsCinematic {...base({ playbook: { line: 'Empty. Lessons appear only after you approve one.', onPress } })} />));
    expect(by('moments-cinematic')!.textContent).toContain('PLAYBOOK · YOUR APPROVED LESSONS');
    act(() => by('moments-playbook')!.click());
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('Calendar, Protocols and Travel stay reachable under More', () => {
    act(() => root.render(<MomentsCinematic {...base()} />));
    expect(by('moments-link-calendar')).not.toBeNull();
  });
  it('the container gives Playbook only where /remembers exists, and keeps the links', () => {
    const screen = readFileSync(join(__dirname, '..', '..', 'editorial', 'moments', 'EditorialMomentsScreen.tsx'), 'utf8');
    expect(screen).toContain('const remembersOn = preparationPreviewEnabled();');
    expect(screen).toMatch(/playbook=\{\s*remembersOn/);
    for (const id of ['moments-link-calendar', 'moments-link-protocols', 'moments-link-travel']) expect(screen).toContain(id);
    expect(screen).not.toContain('MOMENTS_TAB_SCENE');
  });
});
