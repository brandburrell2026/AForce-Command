/**
 * F-H1 gate: the personal hydration target must stay dark while its values
 * are only proposed. Turning the flag on by default, in "unlock all", or in
 * the internal TestFlight overlay requires HYDRATION_TARGET_STATUS to be
 * 'approved' first, with the sign-off recorded in governance.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HYDRATION_TARGET_STATUS } from '../../config/hydroStateModel';
import { DEFAULT_FLAGS, DEMO_ALL_ON_FLAGS } from '../flags';

const proposed = (HYDRATION_TARGET_STATUS as string) === 'proposed';
const read = (rel: string) => readFileSync(path.resolve(__dirname, rel), 'utf8');

describe('hydration_target_v1_enabled', () => {
  it('is off by default while the values are proposed', () => {
    if (proposed) expect(DEFAULT_FLAGS.hydration_target_v1_enabled).toBe(false);
  });

  it('is not turned on by "unlock all" while the values are proposed', () => {
    if (proposed) expect(DEMO_ALL_ON_FLAGS.hydration_target_v1_enabled).toBe(false);
  });

  it('is not in the internal TestFlight overlay while the values are proposed', () => {
    if (proposed) expect(read('../internalTestflightOverlay.ts')).not.toContain('hydration_target_v1_enabled');
  });

  it('the engine reads constants only: no store, score or network', () => {
    const src = read('../../utils/hydration/dailyTarget.ts');
    const imports = [...src.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
    expect(imports).toEqual(['../../config/hydroStateModel']);
    // Comments may name what the engine avoids; only the code is checked.
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/ozTarget|\bdailyTarget\b|scoringEngine|statusColor|Date\.now|fetch\(/);
  });
});
