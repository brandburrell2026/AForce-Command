// @vitest-environment happy-dom
/**
 * First run in the Founder demo v7.1 layout (slice S7, docs/visual-parity/v7-1):
 * one answer from four photo tiles, and a "Turning on." list where every line
 * is true for the build.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => <div data-testid="fade" /> }));

import { PrepTiles, TurningOn } from '../OnboardingV71';
import { FIRST_MOMENT_OPTIONS } from '@/utils/firstMoment';
import en from '@/locales/en.json';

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
const SCREEN = readFileSync(join(__dirname, '..', 'OnboardingScreenV2.tsx'), 'utf8');

describe('"What\'s coming up first?" tiles (D2)', () => {
  const tiles = FIRST_MOMENT_OPTIONS.map((o) => ({ value: o.value, label: o.label }));
  it('four tiles, no Sleep, one answer; tapping the chosen one clears it', () => {
    expect(FIRST_MOMENT_OPTIONS.map((o) => o.value)).toEqual(['train', 'work', 'night', 'travel']);
    const onChoose = vi.fn();
    act(() => root.render(<PrepTiles tiles={tiles} selected="work" onChoose={onChoose} />));
    expect(host.textContent).not.toMatch(/Sleep/);
    expect(by('onboarding-prep-work')!.getAttribute('aria-checked')).toBe('true');
    expect(by('onboarding-prep-train')!.getAttribute('aria-checked')).toBe('false');
    act(() => by('onboarding-prep-night')!.click());
    act(() => by('onboarding-prep-work')!.click());
    expect(onChoose.mock.calls).toEqual([['night'], [null]]);
  });
  it('a tile has a photo only when it is given one', () => {
    act(() => root.render(<PrepTiles tiles={tiles} selected={null} onChoose={() => {}} />));
    expect(by('onboarding-prep-train-photo')).toBeNull();
    expect(SCREEN).toContain('photo: worldPhoto(FIRST_MOMENT_SCENES[opt.value])');
  });
});

describe('"Turning on." (true lines only)', () => {
  it('draws the lines it is given; a later line has no check', () => {
    act(() =>
      root.render(
        <TurningOn
          title="Turning on."
          note="Nothing is read or shared until you choose."
          lines={[
            { key: 'moments', text: 'Moments · ready', ready: true },
            { key: 'devices', text: 'Devices · connect later, only if you want', ready: false },
          ]}
        />,
      ),
    );
    expect(by('onboarding-turning-on')!.textContent).toContain('Turning on.');
    expect(by('onboarding-turning-moments')!.textContent).toContain('✓');
    expect(by('onboarding-turning-devices')!.textContent).not.toContain('✓');
    expect(by('onboarding-turning-devices')!.getAttribute('aria-label')).toBe('Devices · connect later, only if you want, later');
  });
  it('the Playbook line appears only where approved lessons exist', () => {
    expect(SCREEN).toMatch(/\.\.\.\(preparationPreviewEnabled\(\) \? \[\{ key: 'playbook'/);
  });
  it('the words are the demo\'s, and no score or "watch your score" promise remains', () => {
    const v2 = (en as { onboarding: { v2: Record<string, string> } }).onboarding.v2;
    expect(v2.turning_title).toBe('Turning on.');
    expect(v2.turning_hydration).toBe('Hydration · counts only what you confirm');
    expect(SCREEN).not.toContain("t('onboarding.v2.ready_lede')");
  });
});

describe('name and opening', () => {
  it('the name label says where a prefilled name came from, only when it did', () => {
    expect(SCREEN).toMatch(/accountFirstName && !nameTouched && accountProvider/);
  });
  it('the Opening screen has no Workspaces chips (D5)', () => {
    const promise = readFileSync(join(__dirname, '..', '..', 'auth', 'PromiseScreen.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(promise).not.toMatch(/Clutch|Guardian|Cruise|workspace/i);
    expect(promise).toContain('color: af.redText, marginBottom: 10,');
  });
});
