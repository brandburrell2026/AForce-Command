// @vitest-environment happy-dom
/**
 * Home's water Undo: the line under the offline banner.
 *
 * Proves the three truth rules in `waterUndo.tsx`: the line appears only for a
 * log the server confirmed, it stays until the next log, and one Undo takes
 * back exactly one log, once.
 */
import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const undoIntake = vi.fn(async (_id: string): Promise<boolean> => true);
vi.mock('@/store/slices', () => ({ useActionsSlice: () => ({ undoIntake }) }));

import { savedWaterFrom, undoableIntakeId, useWaterUndo, waterUndoLine, WaterUndoRow, type WaterUndo } from '../waterUndo';

let host: HTMLElement;
let root: Root;
let api: WaterUndo;

function Harness() {
  api = useWaterUndo();
  return <WaterUndoRow undo={api} />;
}
const act = (fn: () => void) => flushSync(fn);
const settle = async () => { await new Promise((r) => setTimeout(r, 0)); flushSync(() => {}); };
const q = (id: string) => host.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

beforeEach(() => {
  undoIntake.mockReset();
  undoIntake.mockResolvedValue(true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<Harness />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('which logs can be undone', () => {
  it('accepts only the server id shape', () => {
    expect(undoableIntakeId('intake-41')).toBe('intake-41');
    for (const bad of [null, undefined, '', 'cid-abc', 'intake-', 'intake-4a', 'xintake-4']) {
      expect(undoableIntakeId(bad)).toBeNull();
    }
  });
  it('builds the line from what the server recorded', () => {
    const saved = savedWaterFrom({ id: 'intake-41', recordedLabel: '16 oz Water' });
    expect(saved).toEqual({ handle: 'intake-41', label: '16 oz Water' });
    expect(waterUndoLine(saved!, false)).toBe('16 oz Water logged.');
    expect(waterUndoLine(saved!, true)).toBe('Undone. Nothing counts from it.');
  });
  it('an offline-queued log (client event id) and a failed log give no line', () => {
    expect(savedWaterFrom({ id: 'cid-9f', recordedLabel: '16 oz Water' })).toBeNull();
    expect(savedWaterFrom(null)).toBeNull();
  });
});

describe('the row', () => {
  it('shows nothing before any log', () => {
    expect(q('home-water-saved')).toBeNull();
  });

  it('shows the log and Undo after a confirmed log, and keeps showing it', async () => {
    act(() => api.note({ id: 'intake-41', recordedLabel: '16 oz Water' }));
    expect(q('home-water-saved')!.textContent).toContain('16 oz Water logged.');
    expect(q('home-water-undo')).not.toBeNull();
    // re-renders (the overlay closing, the screen refreshing) do not remove it
    act(() => root.render(<Harness />));
    await settle();
    expect(q('home-water-undo')).not.toBeNull();
  });

  it('shows nothing for a log that is only queued on the phone', () => {
    act(() => api.note({ id: 'cid-9f', recordedLabel: '16 oz Water' }));
    expect(q('home-water-saved')).toBeNull();
  });

  it('Undo takes back that one log, then offers no second Undo', async () => {
    act(() => api.note({ id: 'intake-41', recordedLabel: '16 oz Water' }));
    act(() => q('home-water-undo')!.click());
    await settle();
    expect(undoIntake).toHaveBeenCalledTimes(1);
    expect(undoIntake).toHaveBeenCalledWith('intake-41');
    expect(q('home-water-saved')!.textContent).toContain('Undone. Nothing counts from it.');
    expect(q('home-water-undo')).toBeNull();
    await api.undo();
    expect(undoIntake).toHaveBeenCalledTimes(1);
  });

  it('a double tap sends one undo', async () => {
    let release: (ok: boolean) => void = () => {};
    undoIntake.mockImplementationOnce(() => new Promise<boolean>((r) => { release = r; }));
    act(() => api.note({ id: 'intake-41', recordedLabel: '16 oz Water' }));
    void api.undo();
    void api.undo();
    release(true);
    await settle();
    expect(undoIntake).toHaveBeenCalledTimes(1);
  });

  it('a refused undo leaves the log and the Undo control in place', async () => {
    undoIntake.mockResolvedValueOnce(false);
    act(() => api.note({ id: 'intake-41', recordedLabel: '16 oz Water' }));
    act(() => q('home-water-undo')!.click());
    await settle();
    expect(q('home-water-saved')!.textContent).toContain('16 oz Water logged.');
    expect(q('home-water-undo')).not.toBeNull();
  });

  it('the next log replaces the line, and Undo then names the new log', async () => {
    act(() => api.note({ id: 'intake-41', recordedLabel: '16 oz Water' }));
    act(() => api.note({ id: 'intake-42', recordedLabel: '8 oz Water' }));
    expect(q('home-water-saved')!.textContent).toContain('8 oz Water logged.');
    act(() => q('home-water-undo')!.click());
    await settle();
    expect(undoIntake).toHaveBeenCalledWith('intake-42');
  });

  it('a later log that cannot be undone clears the older Undo', () => {
    act(() => api.note({ id: 'intake-41', recordedLabel: '16 oz Water' }));
    act(() => api.note({ id: 'cid-9f', recordedLabel: '8 oz Water' }));
    expect(q('home-water-saved')).toBeNull();
  });
});

describe('both Home screens use it the same way', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, '../../..', p), 'utf8');
  for (const file of ['components/home/HomeScreenV2.tsx', 'components/editorial/home/EditorialHomeScreen.tsx']) {
    it(`${file}: noted only from the settled cycle result, and rendered`, () => {
      const src = read(file);
      expect(src).toContain('const waterUndo = useWaterUndo();');
      // after the failure guard, so a failed write is never noted
      expect(src).toMatch(/if \(!lastCycleResult\) return;[^\n]*\n\s*fireMoment\('command_completed'\);\n\s*noteWaterSaved\(lastCycleResult\);/);
      expect(src).toContain('<WaterUndoRow undo={waterUndo} />');
    });
  }
});
