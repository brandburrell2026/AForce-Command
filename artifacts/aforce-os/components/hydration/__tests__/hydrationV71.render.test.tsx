// @vitest-environment happy-dom
/**
 * Hydration in the Founder demo v7.1 layout (slice S2, docs/visual-parity/v7-1),
 * rendered: the HydroState card's words (D9), the Today list, the Log-a-drink
 * sheet (one confirm = one call with what was chosen last, Not now writes
 * nothing), Undo, and the honesty lines.
 */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@/components/Icon', () => ({ Icon: ({ name }: { name: string }) => <span data-icon={name} /> }));
vi.mock('expo-linear-gradient', () => ({ LinearGradient: () => <div data-testid="fade" /> }));
vi.mock('react-native-svg', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <svg>{children}</svg>,
  Circle: () => <circle />,
  Line: () => <line />,
}));
vi.mock('expo-haptics', () => ({
  selectionAsync: vi.fn(() => Promise.resolve()),
  impactAsync: vi.fn(() => Promise.resolve()),
  notificationAsync: vi.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));
vi.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => false }));

import { HydrationV71, type HydrationV71Props } from '../HydrationV71';
import { LogDrinkSheet } from '../LogDrinkSheet';
import {
  HYDROSTATE_SEGMENTS,
  STATE_LINE,
  TODAY_EMPTY,
  confirmLabel,
  drinkSheetNote,
  hydroStateCard,
  justSavedLine,
  sheetRoute,
  tileCountsAsWater,
  todayRows,
} from '../hydrationV71Logic';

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
const by = (id: string) => document.body.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const press = (el: HTMLElement) =>
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });

describe('HydroState card (D9: the engine words, display only)', () => {
  const at = new Date(2026, 10, 29, 9, 5);
  const now = new Date(2026, 10, 29, 12, 0);
  it('uses Peak · Balanced · Recovering · Depleted, in that order', () => {
    expect(HYDROSTATE_SEGMENTS.map((s) => s.label)).toEqual(['Peak', 'Balanced', 'Recovering', 'Depleted']);
    expect(HYDROSTATE_SEGMENTS.map((s) => s.key)).toEqual(['PEAK', 'BALANCED', 'RECOVERING', 'DEPLETED']);
  });
  it('names the level the engine resolved, with its source and "not a medical measure"', () => {
    const m = hydroStateCard({ evidence: 'established', level: 'BALANCED', lastLoggedAt: at, hasConnectedSignals: false, now });
    expect(m).toMatchObject({ title: 'Balanced', selected: 'BALANCED' });
    expect(m.sourceLine).toBe("From your confirmed logs and AFORCE's rules · updated 9:05 AM. An estimate, not a medical measure.");
    expect(hydroStateCard({ evidence: 'established', level: 'RECOVERING', lastLoggedAt: at, hasConnectedSignals: true, now }).sourceLine).toContain(
      'connected signals',
    );
  });
  it('shows no reading before there is one, and never invents a level', () => {
    expect(hydroStateCard({ evidence: 'pending', level: 'PEAK', lastLoggedAt: null, hasConnectedSignals: true, now }).selected).toBeNull();
    expect(hydroStateCard({ evidence: 'building', level: 'DEPLETED', lastLoggedAt: null, hasConnectedSignals: false, now })).toMatchObject({
      title: 'Not enough yet',
      selected: null,
    });
    expect(hydroStateCard({ evidence: 'established', level: undefined, lastLoggedAt: at, hasConnectedSignals: false, now }).selected).toBeNull();
  });
  it('the four lines are the approved pace wording (Brandon, 2026-11-29)', () => {
    expect(STATE_LINE).toEqual({
      PEAK: "Ahead of today's pace, and your connected signals agree.",
      BALANCED: 'On pace for today.',
      RECOVERING: "Behind today's pace. Water now helps you catch up.",
      DEPLETED: "Well behind today's pace. Start with water now.",
    });
  });
  it('no line claims a diagnosis, a body state or a personal baseline', () => {
    for (const line of Object.values(STATE_LINE)) expect(line).not.toMatch(/usual|normal for you|recover(y|ed)\b|fatigue|symptom/i);
  });
  it('no line claims a diagnosis or a body state', () => {
    for (const s of HYDROSTATE_SEGMENTS) {
      const m = hydroStateCard({ evidence: 'established', level: s.key, lastLoggedAt: at, hasConnectedSignals: true, now });
      expect(m.line).not.toMatch(/dehydrat|medical|diagnos|you are|your body/i);
    }
  });
});

describe('Today list', () => {
  const now = new Date(2026, 10, 29, 15, 0);
  it("lists today's water and saved drinks newest first, and nothing from another day", () => {
    const rows = todayRows({
      water: [
        { id: 'a', oz: 12, loggedAt: new Date(2026, 10, 29, 9, 5), title: 'Water' },
        { id: 'old', oz: 16, loggedAt: new Date(2026, 10, 28, 22, 0), title: 'Water' },
      ],
      saved: [{ id: 7, displayName: 'Coffee', ozAmount: 8, recordedAt: new Date(2026, 10, 29, 11, 30).toISOString() }],
      now,
    });
    expect(rows.map((r) => r.key)).toEqual(['d-7', 'w-a']);
    expect(rows[0]).toMatchObject({ title: 'Coffee', amount: '8 oz', savedOnly: true, when: '11:30 AM · saved, not counted yet' });
    expect(rows[1]).toMatchObject({ title: 'Water', amount: '12 oz', savedOnly: false, when: '9:05 AM' });
  });
  it('does not reorder the array it was given', () => {
    const water = [
      { id: 'a', oz: 4, loggedAt: new Date(2026, 10, 29, 8, 0), title: 'Water' },
      { id: 'b', oz: 4, loggedAt: new Date(2026, 10, 29, 10, 0), title: 'Water' },
    ];
    todayRows({ water, saved: [], now });
    expect(water.map((w) => w.id)).toEqual(['a', 'b']);
  });
});

describe('Log a drink: honesty lines', () => {
  it('Water and AFORCE move HydroState; Coffee and Other are saved only (C1; AFORCE decided 2026-11-29)', () => {
    expect(tileCountsAsWater('water')).toBe(true);
    expect(tileCountsAsWater('aforce')).toBe(true);
    for (const k of ['coffee', 'other'] as const) expect(tileCountsAsWater(k)).toBe(false);
  });
  it('AFORCE counts its ounces 1:1 as water, tagged AFORCE; water carries no tag', () => {
    expect(sheetRoute('aforce', 12)).toEqual({ kind: 'water', oz: 12, tag: { displayNameOverride: 'AFORCE', categoryId: 'aforce' } });
    expect(sheetRoute('water', 16)).toEqual({ kind: 'water', oz: 16 });
    expect(sheetRoute('coffee', 8)).toEqual({ kind: 'recorded', categoryId: 'coffee_or_tea', oz: 8 });
    expect(sheetRoute('other', 200)).toEqual({ kind: 'recorded', categoryId: 'custom', oz: 64 });
  });
  it('says what will happen for the chosen drink, and alcohol only in Social', () => {
    expect(drinkSheetNote('water')).toBe('Logged only when you confirm. Alcohol is logged only in Social, if you choose.');
    expect(drinkSheetNote('coffee')).toMatch(/^Saved to your log when you confirm\. It doesn't change HydroState/);
    expect(confirmLabel('water', 12)).toBe('Confirm 12 oz water');
    expect(confirmLabel('aforce', 99)).toBe('Confirm 64 oz AFORCE');
    expect(justSavedLine('coffee', 8)).toBe('8 oz coffee saved to your log. Not counted yet.');
    expect(justSavedLine('aforce', 12)).toBe('12 oz AFORCE logged.');
    expect(drinkSheetNote('aforce')).toBe(drinkSheetNote('water'));
  });
  it('the sheet has no alcohol choice', () => {
    const src = readFileSync(join(__dirname, '..', 'hydrationV71Logic.ts'), 'utf8');
    expect(src.slice(src.indexOf('DRINK_TILES'), src.indexOf('DRINK_PRESETS'))).not.toMatch(/alcohol|beer|wine/i);
  });
});

describe('LogDrinkSheet', () => {
  it('opens on Water and 12 oz, and Confirm sends exactly what was chosen last, once', () => {
    const onConfirm = vi.fn();
    act(() => root.render(<LogDrinkSheet visible onCancel={() => {}} onConfirm={onConfirm} />));
    expect(by('drink-confirm')!.textContent).toBe('Confirm 12 oz water');
    press(by('drink-tile-coffee')!);
    press(by('drink-oz-16')!);
    press(by('drink-oz-more')!);
    expect(by('drink-confirm')!.textContent).toBe('Confirm 18 oz coffee');
    expect(by('drink-sheet-note')!.textContent).toMatch(/doesn't change HydroState/);
    press(by('drink-confirm')!);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith({ tile: 'coffee', oz: 18 });
  });
  it('Not now and the backdrop cancel, and write nothing', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    act(() => root.render(<LogDrinkSheet visible onCancel={onCancel} onConfirm={onConfirm} />));
    press(by('drink-not-now')!);
    press(by('drink-sheet-backdrop')!);
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });
  it('a busy sheet does not confirm', () => {
    const onConfirm = vi.fn();
    act(() => root.render(<LogDrinkSheet visible busy onCancel={() => {}} onConfirm={onConfirm} />));
    expect(by('drink-confirm')!.textContent).toBe('Saving…');
    press(by('drink-confirm')!);
    expect(onConfirm).not.toHaveBeenCalled();
  });
  it('reopening starts fresh: Water, 12 oz', () => {
    const props = { onCancel: () => {}, onConfirm: () => {} };
    act(() => root.render(<LogDrinkSheet visible {...props} />));
    press(by('drink-tile-aforce')!);
    act(() => root.render(<LogDrinkSheet visible={false} {...props} />));
    act(() => root.render(<LogDrinkSheet visible {...props} />));
    expect(by('drink-confirm')!.textContent).toBe('Confirm 12 oz water');
  });
  it('the stepper stays within 4–64 oz', () => {
    act(() => root.render(<LogDrinkSheet visible onCancel={() => {}} onConfirm={() => {}} />));
    for (let i = 0; i < 10; i++) press(by('drink-oz-less')!);
    expect(by('drink-oz-value')!.textContent).toBe('4 oz');
  });
});

const base = (over: Partial<HydrationV71Props> = {}): HydrationV71Props => ({
  confirmedOz: 0,
  onLog: vi.fn(),
  onScan: vi.fn(),
  hydroState: { title: 'Balanced', line: 'On pace for today.', sourceLine: 'x', selected: 'BALANCED' },
  today: [],
  onHistory: vi.fn(),
  historyTitle: 'Performance Signal',
  historySubtitle: 'Your last 7 days',
  ...over,
});

describe('HydrationV71 view', () => {
  it('Confirmed today, the two pills, and the marked state', () => {
    const p = base({ confirmedOz: 24 });
    act(() => root.render(<HydrationV71 {...p} />));
    expect(by('hydration-confirmed-oz')!.textContent).toBe('24');
    press(by('hydration-log-drink')!);
    press(by('hydration-scan')!);
    expect(p.onLog).toHaveBeenCalledTimes(1);
    expect(p.onScan).toHaveBeenCalledTimes(1);
    expect(by('hydration-state-track')!.getAttribute('aria-label')).toBe('HydroState Balanced. One of Peak, Balanced, Recovering, Depleted.');
    expect(by('hydration-today')!.textContent).toContain(TODAY_EMPTY);
  });
  it('Undo shows beside the save it names, fires once, then reads Undone', () => {
    const onUndo = vi.fn();
    act(() => root.render(<HydrationV71 {...base({ justSaved: { line: '12 oz water logged.', onUndo } })} />));
    expect(by('hydration-just-saved')!.textContent).toContain('12 oz water logged.');
    press(by('hydration-undo')!);
    expect(onUndo).toHaveBeenCalledTimes(1);
    act(() => root.render(<HydrationV71 {...base({ justSaved: { line: '12 oz water logged.', onUndo, undone: true } })} />));
    expect(by('hydration-undo')).toBeNull();
    expect(by('hydration-just-saved')!.textContent).toBe('Undone. Nothing counts from it.');
  });
  it('the Skin card shows only when allowed; the history row names its destination', () => {
    act(() => root.render(<HydrationV71 {...base()} />));
    expect(by('hydration-skin')).toBeNull();
    expect(by('hydration-history-link')!.getAttribute('aria-label')).toBe('Performance Signal. Your last 7 days');
    act(() => root.render(<HydrationV71 {...base({ skin: { onPress: () => {} } })} />));
    expect(by('hydration-skin')).not.toBeNull();
  });
  const target = (over: Partial<NonNullable<HydrationV71Props['target']>> = {}) => ({
    amount: '42',
    line: 'of 96 oz starting target · logged',
    meter: { lit: 21, percent: '044%', ratio: '042 / 096 OZ', toGo: '054 TO GO', accessibilityLabel: '44% of starting target. 42 of 96 ounces, 54 to go.' },
    ring: { progress: 0.4375, value: '42 oz', label: 'of 96' },
    percentLine: '44% of starting target',
    sourceLine: 'Estimated from what you logged · 6:12 PM',
    explanation: '96 oz is a starting point, the same for every member. It is not a personal recommendation.',
    ...over,
  });
  it('with a target: the large number, the starting-target line, the meter and the ring card', () => {
    const p = base({ confirmedOz: 42, target: target() });
    act(() => root.render(<HydrationV71 {...p} />));
    expect(by('hydration-confirmed-oz')!.textContent).toBe('42');
    expect(by('hydration-target-line')!.textContent).toBe('of 96 oz starting target · logged');
    expect(by('hydration-meter')!.getAttribute('aria-label')).toBe('44% of starting target. 42 of 96 ounces, 54 to go.');
    expect(by('hydration-meter')!.textContent).toBe('044%042 / 096 OZ054 TO GO');
    expect(by('hydration-ring-card')!.textContent).toContain('44% of starting target');
    expect(by('hydration-ring-card')!.textContent).toContain('Estimated from what you logged · 6:12 PM');
    // The two actions and the HydroState card are still there.
    press(by('hydration-log-drink')!);
    press(by('hydration-scan')!);
    expect(p.onLog).toHaveBeenCalledTimes(1);
    expect(p.onScan).toHaveBeenCalledTimes(1);
    expect(by('hydration-hydrostate')).not.toBeNull();
  });
  it('"How the target works" opens the approved line; Got it, the scrim and Back all close it', () => {
    act(() => root.render(<HydrationV71 {...base({ target: target() })} />));
    expect(by('hydration-target-sheet')).toBeNull();
    press(by('hydration-target-link')!);
    expect(by('hydration-target-sheet')!.textContent).toContain('the same for every member. It is not a personal recommendation.');
    expect(by('hydration-target-sheet-close')!.textContent).toBe('Got it');
    // The web modal keeps its content mounted while it fades out, so closing
    // is pinned at the source: three ways out, each sets the sheet closed.
    const src = readFileSync(join(__dirname, '..', 'HydrationV71.tsx'), 'utf8');
    expect(src.match(/setTargetSheet\(false\)/g) ?? []).toHaveLength(3);
    expect(src).toContain('onRequestClose={() => setTargetSheet(false)}');
  });
  it('no explanation, no link (a personal target needs none)', () => {
    act(() => root.render(<HydrationV71 {...base({ target: target({ explanation: null }) })} />));
    expect(by('hydration-target-link')).toBeNull();
  });
  it('the first day shows a dash and an invitation, and draws no meter', () => {
    const first = target({
      amount: '—',
      line: 'Log a drink or connect a device to start.',
      meter: null,
      ring: { progress: 0, value: '—', label: 'Collecting' },
      percentLine: 'No data yet',
      sourceLine: 'Log a drink or connect a device.',
    });
    act(() => root.render(<HydrationV71 {...base({ target: first })} />));
    expect(by('hydration-confirmed-oz')!.textContent).toBe('—');
    expect(by('hydration-meter')).toBeNull();
    expect(by('hydration-ring-card')!.textContent).toContain('No data yet');
  });
  it('Undo still sits with the save it names when the hero is shown', () => {
    const onUndo = vi.fn();
    act(() => root.render(<HydrationV71 {...base({ target: target(), justSaved: { line: '12 oz water logged.', onUndo } })} />));
    press(by('hydration-undo')!);
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
  it('the chart is drawn above the row to the full history, which stays', () => {
    act(() => root.render(<HydrationV71 {...base({ target: target(), history: <div data-testid="chart" /> })} />));
    const today = by('hydration-today')!;
    const chart = by('chart')!;
    const link = by('hydration-history-link')!;
    expect(today.contains(chart)).toBe(true);
    expect(chart.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('no status colour and no raw hex in the new files', () => {
    for (const f of ['HydrationV71.tsx', 'LogDrinkSheet.tsx', 'hydrationV71Logic.ts']) {
      const src = readFileSync(join(__dirname, '..', f), 'utf8');
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, f).not.toMatch(/statusColor|af\.(red|green|amber|cyan)\b/);
    }
  });
});
