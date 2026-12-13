/**
 * HydroScan "The Drop" (app prototype, approved 2026-12-13): the timing, the
 * truth rules, and the three changes that came with it.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TWIN, twinBuildAt, twinFlashAt, twinProfile, twinRows } from '../hydroscan/twin';
import { DROP, dropCloseAt, dropFallAt, dropLevelAt, dropLevelOf, dropScoreAt } from '../hydroscan/dropTimeline';
import { applyInternalTestflightOverlay, HYDROSCAN_FILM_BUILD_FLAGS } from '../../featureFlags/internalTestflightOverlay';
import { DEFAULT_FLAGS, hydroscanLabelReaderAvailable, smartCaptureAvailable } from '../../featureFlags/flags';

const AOS = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(AOS, p), 'utf8');

describe('The Drop: timing', () => {
  it('the level is the real score before, then rises to the real score after, and no further', () => {
    expect(dropLevelAt(0, 60, 72, false)).toBe(0);
    expect(dropLevelAt(DROP.settle, 60, 72, false)).toBeCloseTo(0.6, 5);
    expect(dropLevelAt(DROP.impact, 60, 72, false)).toBeCloseTo(0.6, 5);
    expect(dropLevelAt(DROP.riseEnd, 60, 72, false)).toBeCloseTo(0.72, 5);
    expect(dropLevelAt(99, 60, 72, false)).toBeCloseTo(0.72, 5);
    for (let t = DROP.impact; t <= DROP.riseEnd; t += 0.05) {
      const lv = dropLevelAt(t, 60, 72, false);
      expect(lv).toBeGreaterThanOrEqual(0.6 - 1e-9);
      expect(lv).toBeLessThanOrEqual(0.72 + 1e-9);
    }
  });
  it('a log that did not move the score does not move the level', () => {
    expect(dropLevelAt(DROP.riseEnd, 100, 100, false)).toBe(1);
    expect(dropLevelAt(DROP.impact + 0.4, 55, 55, false)).toBeCloseTo(0.55, 5);
    expect(dropScoreAt(DROP.impact + 0.4, 55, 55, false)).toBe(55);
  });
  it('the number shown is the score before until impact, then counts to the score after', () => {
    expect(dropScoreAt(0, 60, 72, false)).toBe(60);
    expect(dropScoreAt(DROP.impact - 0.01, 60, 72, false)).toBe(60);
    expect(dropScoreAt(DROP.riseEnd, 60, 72, false)).toBe(72);
    expect(dropScoreAt(50, 60, 72, false)).toBe(72);
  });
  it('Reduce Motion: the final level and number at once', () => {
    expect(dropLevelAt(0, 60, 72, true)).toBeCloseTo(0.72, 5);
    expect(dropScoreAt(0, 60, 72, true)).toBe(72);
  });
  it('bad scores are clamped, never drawn outside the core', () => {
    expect(dropLevelOf(140)).toBe(1);
    expect(dropLevelOf(-5)).toBe(0);
    expect(dropLevelOf(Number.NaN)).toBe(0);
  });
  it('the cloud closes, then the drop falls, in that order', () => {
    expect(dropCloseAt(DROP.closeStart)).toBe(0);
    expect(dropCloseAt(DROP.closeEnd)).toBe(1);
    expect(dropFallAt(DROP.closeEnd)).toBe(0);
    expect(dropFallAt(DROP.impact)).toBe(1);
    expect(dropFallAt((DROP.closeEnd + DROP.impact) / 2)).toBeLessThan(0.5);
  });
});

describe('The Drop: truth rules in the source', () => {
  const screen = read('components/editorial/scan/EditorialScanScreen.tsx');
  const overlay = read('components/scan/hydroscan/HydroScanDropOverlay.tsx');
  const drawing = read('components/scan/hydroscan/HydroScanDrop.tsx');
  it('it plays only from a saved result, once per log, and only in the film layout', () => {
    expect(screen).toContain('if (!labelReaderOn || !state.showCycleSuccess || !r || droppedIdRef.current === r.id) return;');
    expect(screen).toMatch(/scoreBefore=\{dropResult\.scoreBefore\}\s+scoreAfter=\{dropResult\.scoreAfter\}/);
    expect(screen).toContain('state.showCycleSuccess && state.lastCycleResult && !labelReaderOn && (');
  });
  it('the Done screen writes nothing and reads no store', () => {
    for (const s of [overlay, drawing]) expect(s).not.toMatch(/useAppStore|logIntake|postRecordedDrink|fetch\(/);
  });
  it('no red light, no hex, and no container shape is claimed', () => {
    for (const s of [overlay, drawing]) expect(s).not.toMatch(/af\.red|#[0-9a-fA-F]{6}/);
    expect(drawing).not.toMatch(/bottle|\bcan\b.*profile|mug/i);
  });
  it('the lock light on the camera is bone, not red', () => {
    expect(read('components/scan/hydroscan/HydroScanFilm.tsx')).not.toContain('af.red');
  });
});

describe('Scan in the beta build', () => {
  const store = { dev: false, internalTestflight: false };
  it('Smart Capture shows only in local and internal builds (SS-10 open)', () => {
    expect(smartCaptureAvailable(store)).toBe(false);
    expect(smartCaptureAvailable({ ...store, hydroscanFilm: true })).toBe(false);
    expect(smartCaptureAvailable({ dev: false, internalTestflight: true })).toBe(true);
    expect(smartCaptureAvailable({ dev: true, internalTestflight: false })).toBe(true);
    const v2 = read('components/scan/HydrationScanScreenV2.tsx');
    expect(v2).toContain('{smartCaptureOn ? (');
    expect(v2).toContain('visible={smartCaptureOn && smartCaptureOpen}');
  });
  it('a build that sets the film layout gets the Scan screen and the reader, and nothing else', () => {
    expect(applyInternalTestflightOverlay(DEFAULT_FLAGS, false, false, false)).toBe(DEFAULT_FLAGS);
    const on = applyInternalTestflightOverlay(DEFAULT_FLAGS, false, false, true);
    const changed = (Object.keys(on) as (keyof typeof on)[]).filter((k) => on[k] !== DEFAULT_FLAGS[k]);
    expect(changed.sort()).toEqual(Object.keys(HYDROSCAN_FILM_BUILD_FLAGS).sort());
    expect(hydroscanLabelReaderAvailable(on, { ...store, hydroscanFilm: true })).toBe(true);
    expect(hydroscanLabelReaderAvailable(on, store)).toBe(false);
    expect(hydroscanLabelReaderAvailable(DEFAULT_FLAGS, { ...store, hydroscanFilm: true })).toBe(false);
  });
  it('the variable is read literally and does not follow the internal switch', () => {
    const caps = read('featureFlags/buildCapabilities.ts');
    expect(caps).toContain("return process.env['EXPO_PUBLIC_CAP_HYDROSCAN_FILM'] === 'true';");
  });
});

describe('The twin on the camera (second slice, 2026-12-13)', () => {
  const twin = read('components/scan/hydroscan/HydroScanTwin.tsx');
  const logic = read('utils/hydroscan/twin.ts').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const reader = read('components/scan/hydroscan/HydroScanLabelReader.tsx');
  it('builds over 0.7 s, whole at once under Reduce Motion', () => {
    expect(twinBuildAt(0, false)).toBe(0);
    expect(twinBuildAt(TWIN.build / 2, false)).toBeCloseTo(0.5, 5);
    expect(twinBuildAt(5, false)).toBe(1);
    expect(twinBuildAt(0, true)).toBe(1);
  });
  it('pulses once at lock and never before it', () => {
    expect(twinFlashAt(1, -1, false)).toBe(0);
    expect(twinFlashAt(0.5, 1, false)).toBe(0);
    expect(twinFlashAt(1, 1, false)).toBe(1);
    expect(twinFlashAt(1 + TWIN.flash, 1, false)).toBe(0);
    expect(twinFlashAt(1, 1, true)).toBe(0);
  });
  it('the point count is bounded for slow phones', () => {
    expect(twinRows(40)).toBe(TWIN.minRows);
    expect(twinRows(2000)).toBe(TWIN.maxRows);
    expect((TWIN.maxRows + 1) * TWIN.meridians).toBeLessThanOrEqual(1000);
    for (const t of [0, 0.5, 1]) expect(twinProfile(t)).toBeLessThanOrEqual(1);
  });
  it('it is drawn only where the reader found the drink, in Drink mode', () => {
    expect(reader).toContain("<HydroScanTwin box={mode === 'drink' && seen ? seen.box : null} area={area} locked={locked} reduced={reducedMotion} />");
    expect(twin).toContain('if (!seen || area.width <= 0 || area.height <= 0) return null;');
  });
  it('it claims no liquid, level, container shape or score, and has no red', () => {
    for (const s of [twin.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), logic]) {
      expect(s).not.toMatch(/liquid|level|meniscus|bottle|mug|shaker|score|HydroState|af\.red|#[0-9a-fA-F]{6}/i);
    }
  });
});
