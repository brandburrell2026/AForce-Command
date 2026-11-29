// @vitest-environment happy-dom
/**
 * Founder demo v7.1 primitives (slice S0, docs/visual-parity/v7-1).
 *
 * Laws:
 *  - every one is opt-in: the pills look of AFSegmentedControl and the
 *    existing AFCard variants are unchanged;
 *  - none of them uses a status colour or a raw hex literal;
 *  - the chip never shows a stock face, and reads as one labelled button;
 *  - a photo card or world tile with no photograph draws as a plain panel,
 *    never an empty picture frame;
 *  - every control keeps a 44pt target.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: { children?: React.ReactNode }) => <div data-testid="fade">{children}</div>,
}));
vi.mock('../../Icon', () => ({
  Icon: ({ name }: { name: string }) => <span data-icon={name} />,
}));

import { AFTag } from '../AFTag';
import { AFSegmentedControl } from '../AFSegmentedControl';
import { AFProfileChip, AFCoachTip } from '../AFProfileChip';
import { AFPhotoCard } from '../AFPhotoCard';
import { AFWorldsStrip } from '../AFWorldsStrip';
import { AFCard } from '../AFCard';
import {
  chipFirstName,
  photoCardA11yLabel,
  profileChipA11yLabel,
  RESTRICTED_GLYPH,
  tagText,
} from '../v71Logic';
import { afLayout } from '@/theme';

const UI = join(__dirname, '..');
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
const render = (el: React.ReactElement) => act(() => root.render(el));
const byTestId = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('v7.1 helpers', () => {
  it('tag text is trimmed uppercase; blank is empty', () => {
    expect(tagText(' sample rules ')).toBe('SAMPLE RULES');
    expect(tagText(null)).toBe('');
  });
  it('chip label names the member once, then the destination', () => {
    expect(profileChipA11yLabel('Julius Burrell', 'Profile')).toBe('Julius Burrell, Profile');
    expect(profileChipA11yLabel('  ', 'Profile')).toBe('Profile');
  });
  it('chip shows the first name only', () => {
    expect(chipFirstName('Julius  Burrell')).toBe('Julius');
    expect(chipFirstName(undefined)).toBe('');
  });
  it('photo card label joins only the parts that exist', () => {
    expect(photoCardA11yLabel(['Wednesday · TravelGate', 'FLL → LGA', null, ''])).toBe('Wednesday · TravelGate, FLL → LGA');
  });
});

describe('AFTag', () => {
  it('renders uppercase, and nothing for a blank label', () => {
    render(<AFTag label="Sample rules" testID="t" />);
    expect(byTestId('t')?.textContent).toBe('SAMPLE RULES');
    render(<AFTag label="  " testID="t" />);
    expect(byTestId('t')).toBeNull();
  });
  it('restricted leads with the diamond, hidden from VoiceOver', () => {
    render(<AFTag label="Restricted" tone="restricted" testID="t" />);
    expect(byTestId('t')?.textContent).toBe(`${RESTRICTED_GLYPH}RESTRICTED`);
    expect(byTestId('t')?.getAttribute('aria-label')).toBe('Restricted');
  });
});

describe('AFSegmentedControl', () => {
  const segs = [
    { key: 'women', label: 'Women' },
    { key: 'none', label: 'No preference' },
  ];
  it('track keeps sentence case, marks the selected tab, and reports taps', () => {
    const onChange = vi.fn();
    render(<AFSegmentedControl variant="track" segments={segs} value="none" onChange={onChange} accessibilityLabel="Photos that look like me" testID="seg" />);
    const tabs = host.querySelectorAll('[role="tab"]');
    expect(tabs).toHaveLength(2);
    expect(tabs[1]!.textContent).toBe('No preference');
    expect(tabs[1]!.getAttribute('aria-selected')).toBe('true');
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('false');
    act(() => (tabs[0] as HTMLElement).click());
    expect(onChange).toHaveBeenCalledWith('women');
  });
  it('the default pills look is unchanged (uppercase labels)', () => {
    render(<AFSegmentedControl segments={segs} value="none" onChange={() => {}} />);
    expect(host.querySelectorAll('[role="tab"]')[1]!.textContent).toBe('NO PREFERENCE');
  });
});

describe('AFProfileChip', () => {
  it('is one labelled button that opens Profile, with the first name', () => {
    const onPress = vi.fn();
    render(<AFProfileChip name="Julius Burrell" initials="JB" profileLabel="Profile" onPress={onPress} testID="chip" />);
    const chip = byTestId('chip')!;
    expect(chip.getAttribute('role')).toBe('button');
    expect(chip.getAttribute('aria-label')).toBe('Julius Burrell, Profile');
    expect(chip.textContent).toContain('Julius');
    expect(chip.textContent).not.toContain('Burrell');
    act(() => chip.click());
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('never shows a stock face: initials, else a person glyph', () => {
    render(<AFProfileChip profileLabel="Profile" onPress={() => {}} testID="chip" />);
    expect(byTestId('chip')!.querySelector('img')).toBeNull();
    expect(byTestId('chip')!.querySelector('[data-icon="user"]')).not.toBeNull();
  });
  it('the tip dismisses through its own button', () => {
    const onDismiss = vi.fn();
    render(<AFCoachTip title="Your profile lives here." body="Add a photo." dismissLabel="Got it" onDismiss={onDismiss} testID="tip" />);
    const btn = byTestId('tip')!.querySelector('[role="button"]') as HTMLElement;
    expect(btn.getAttribute('aria-label')).toBe('Got it');
    act(() => btn.click());
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('AFPhotoCard and AFWorldsStrip', () => {
  it('a card with no photograph draws no picture', () => {
    render(<AFPhotoCard title="Point at any drink." eyebrow="HydroScan" testID="card" />);
    expect(byTestId('card-photo')).toBeNull();
    expect(byTestId('card')!.textContent).toContain('HYDROSCAN');
  });
  it('a card with a photograph draws it, and a pressable card reads as one sentence', () => {
    render(<AFPhotoCard title="FLL → LGA · 9:40 AM" eyebrow="Wednesday" subtitle="On time" source={{ uri: 'x.jpg' }} onPress={() => {}} testID="card" />);
    expect(byTestId('card-photo')).not.toBeNull();
    expect(byTestId('card')!.getAttribute('aria-label')).toBe('Wednesday, FLL → LGA · 9:40 AM, On time');
  });
  it('worlds strip: one tile per world plus All worlds', () => {
    const onAll = vi.fn();
    render(<AFWorldsStrip worlds={[{ key: 'pitch', label: 'Pitch' }, { key: 'interview', label: 'Interview' }]} allLabel="All worlds" onPressAll={onAll} testID="ws" />);
    expect(byTestId('ws-pitch')?.textContent).toBe('Pitch');
    act(() => byTestId('ws-all')!.click());
    expect(onAll).toHaveBeenCalledTimes(1);
  });
});

describe('opt-in and token laws', () => {
  it('AFCard panel uses the v7.1 radius; standard keeps the old one', () => {
    expect(afLayout.radiusPanel).toBe(22);
    expect(afLayout.radiusCard).toBe(20);
    render(<AFCard variant="panel" testID="c"><span /></AFCard>);
    expect(getComputedStyle(byTestId('c')!).borderTopLeftRadius).toBe('22px');
    render(<AFCard testID="c"><span /></AFCard>);
    expect(getComputedStyle(byTestId('c')!).borderTopLeftRadius).toBe('20px');
  });
  it('the new files hold no raw hex colour and no status colour', () => {
    for (const f of ['AFTag.tsx', 'AFProfileChip.tsx', 'AFPhotoCard.tsx', 'AFWorldsStrip.tsx', 'AFSegmentedControl.tsx', 'v71Logic.ts']) {
      const src = readFileSync(join(UI, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, f).not.toMatch(/statusColor|getStatusColor|af\.(green|amber)/);
    }
  });
  it('touch targets: track segments 36pt + 4pt slop each side; chip 44pt', () => {
    const seg = readFileSync(join(UI, 'AFSegmentedControl.tsx'), 'utf8');
    expect(seg).toMatch(/minHeight: 36/);
    expect(seg).toMatch(/hitSlop=\{\{ top: 4, bottom: 4 \}\}/);
    expect(readFileSync(join(UI, 'AFProfileChip.tsx'), 'utf8')).toMatch(/minHeight: 44/);
  });
});
