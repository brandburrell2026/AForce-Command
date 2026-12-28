/**
 * Hydration "Recovery" row truth lock.
 *
 * History: the row once rendered `titleCase(engine.performanceState.level)`
 * in a status badge — the band the engine already owns, restated as if it
 * were a recovery reading. Founder rulings (2026-08-13; Correction 6,
 * build-61 device QA) replaced it with an honest em dash.
 *
 * Screen Upgrade v1.1 (App Spec v1.8.2, Appendix G) goes one step further:
 * 'Electrolytes "0 servings" and Recovery "—": hide a row until it has data.'
 * So the row is now not drawn at all. The original lock still holds: the band
 * may never come back as a "Recovery" reading.
 *
 * Source-scan idiom (store+router containers are never mounted directly —
 * house convention).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hydrationStatRows, HYDRATION_HAS_RECOVERY_READING } from '../hydrationStatRows';

const SRC = readFileSync(join(__dirname, '..', 'HydrationScreenV2.tsx'), 'utf8');

describe('Hydration card — rows are hidden until they have data', () => {
  it('Electrolytes is hidden at zero servings and shown from one', () => {
    expect(hydrationStatRows({ aforceUnitsToday: 0 }).electrolytes).toBe(false);
    expect(hydrationStatRows({ aforceUnitsToday: 1 }).electrolytes).toBe(true);
    expect(hydrationStatRows({ aforceUnitsToday: 3 }).electrolytes).toBe(true);
  });

  it('a bad count never shows the row', () => {
    expect(hydrationStatRows({ aforceUnitsToday: Number.NaN }).electrolytes).toBe(false);
    expect(hydrationStatRows({ aforceUnitsToday: -1 }).electrolytes).toBe(false);
  });

  it('Recovery has no reading, so it is hidden', () => {
    expect(HYDRATION_HAS_RECOVERY_READING).toBe(false);
    expect(hydrationStatRows({ aforceUnitsToday: 2 }).recovery).toBe(false);
  });

  it('the screen draws Electrolytes only through the rule, and no Recovery row', () => {
    // The prototype's Hydration tab has no Electrolytes row, so none is drawn.
    expect(SRC).not.toContain('stat_electrolytes');
    expect(SRC).not.toContain("hydration.v2.recovery_label");
    expect(SRC).not.toContain('EM_DASH');
  });

  it("today's confirmed intake is still shown, and no target figure appears without its label", () => {
    // Founder ruling 2026-12-13 (Brandon), reversing v7.1 S2 of 2026-11-29:
    // the daily figure is back on the tab. RA-N8 holds where it is shown: the
    // words come from `hydrationHero` ("starting target" while the figure is
    // the same for everyone) and the approved line sits behind the link.
    expect(SRC).toContain('confirmedOz={Math.max(0, Math.round(userState.ozConsumedToday || 0))}');
    expect(SRC).toMatch(/hydrationHero\(\s*confirmedOz,\s*userState\.ozTarget,[\s\S]{0,160}?DAILY_TARGET_IS_PERSONAL,\s*now,\s*\)/);
    expect(SRC).toMatch(/hydrationMeter\(confirmedOz, userState\.ozTarget, DAILY_TARGET_IS_PERSONAL\)/);
    expect(SRC).toContain("t('hydration.v2.target_starting_point', { target: userState.ozTarget })");
    // Displayed only: this screen never sets the figure.
    expect(SRC).not.toMatch(/ozTarget\s*[:=][^=]/);
  });
});

describe('Hydration "Recovery" — never a second verdict', () => {
  it('the band word can no longer be restated as a "Recovery" reading', () => {
    expect(SRC).not.toMatch(/AFStatusBadge/);
    expect(SRC).not.toMatch(/titleCase\(engine\.performanceState\.level\)/);
  });
});
