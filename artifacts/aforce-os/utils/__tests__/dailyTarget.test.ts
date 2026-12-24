/* Hydration target v1 (F-H1): the supplied engine tests plus the six member rows from the spec. */
import { describe, expect, it } from 'vitest';
import { HYDRATION_TARGET_CONFIG as C } from '../../config/hydroStateModel';
import {
  computeDailyTarget as target, countedOzBetween, nextDrink, personalSweatRate, ringTarget, targetOz,
  type SweatReading, type TargetProfile,
} from '../hydration/dailyTarget';

const M: TargetProfile = { sex: 'male', weightLb: 175, minAge: 30, needsClinician: false };
const F: TargetProfile = { ...M, sex: 'female', weightLb: 145 };
const cool = { tempF: 65, session: null };
const run = { name: 'Run', activity: 'run', minutes: 45 };
const R: SweatReading = { activity: 'run', tempF: 84, rateOzPerH: 41.8 };
const sum = (t: ReturnType<typeof target>) => t.layers.reduce((a, l) => a + l.oz, 0);
const at = (todayOz: number, lastHourOz = 0, minuteOfDay = 630) => ({ todayOz, lastHourOz, minuteOfDay });

describe('daily target', () => {
  it('starts men and women from different numbers, not 96', () => {
    expect(sum(target(M, cool))).toBe(101);
    expect(sum(target(F, cool))).toBe(74);
    expect(target(F, cool).highOz!).toBeLessThan(96);
  });
  it.each(['unspecified', 'non-binary'] as const)('%s uses the midpoint and no weight layer', (sex) => {
    const t = target({ ...M, sex }, cool);
    expect(sum(t)).toBe(87.5);
    expect(t.layers.map((l) => l.key)).toEqual(['base']);
  });
  it('works with no weight', () => expect(sum(target({ ...M, weightLb: null }, cool))).toBe(101));
  it('weight raises and lowers, never by more than 10%', () => {
    expect(sum(target({ ...M, weightLb: 200 }, cool))).toBeGreaterThan(101);
    expect(sum(target({ ...M, weightLb: 150 }, cool))).toBeLessThan(101);
    expect(sum(target({ ...M, weightLb: 400 }, cool))).toBeCloseTo(111.1);
    expect(sum(target({ ...M, weightLb: 80 }, cool))).toBeCloseTo(90.9);
  });
  it('adds heat only from 82 °F, and nothing when weather is missing', () => {
    expect(sum(target(M, { ...cool, tempF: 81.9 }))).toBe(101);
    expect(sum(target(M, { ...cool, tempF: 82 }))).toBe(109);
    expect(sum(target(M, { ...cool, tempF: null }))).toBe(101);
  });
  it('needs two matching readings before it says personal', () => {
    expect(target(M, { tempF: 84, session: run }, [R]).status).toBe('starting');
    expect(target(M, { tempF: 84, session: run }, [R, R]).status).toBe('personal');
    expect(target(M, { tempF: 50, session: run }, [R, R]).status).toBe('starting');
    expect(target(M, { tempF: 84, session: { ...run, activity: 'basketball' } }, [R, R]).status).toBe('starting');
  });
  it('ignores impossible sweat rates', () =>
    expect(personalSweatRate([{ ...R, rateOzPerH: 400 }, { ...R, rateOzPerH: NaN }], 'run', 84).count).toBe(0));
  it('never tells anyone to drink above the hourly cap in a session', () => {
    const fast = { ...R, rateOzPerH: 90 };
    const t = target(M, { tempF: 84, session: run }, [fast, fast]);
    expect(t.session!.perHourOz).toBe(C.hourlyCapOz);
    expect(t.session!.afterOz).toBeCloseTo((90 - C.hourlyCapOz) * 0.75);
  });
  it('holds the daily cap', () => {
    const t = target({ ...M, weightLb: 300 }, { tempF: 95, session: { ...run, minutes: 240 } });
    expect(t.capped).toBe(true);
    expect(t.highOz!).toBeLessThanOrEqual(C.dayCapOz);
  });
  it.each([['clinician', { ...F, needsClinician: true }], ['adult-only', { ...M, minAge: 17 }]] as const)(
    '%s members get no number anywhere', (status, p) => {
      const t = target(p, { tempF: 95, session: run }, [R, R]);
      expect(t).toMatchObject({ status, lowOz: null, highOz: null, layers: [], session: null });
      expect(nextDrink(t, at(0))).toEqual({ code: status, oz: 0 });
      expect(ringTarget(t, 50)).toEqual({ targetOz: null, fill: 0 });
    });
});

describe('what counts', () => {
  it('treats every brand the same and alcohol as zero', () => {
    expect(new Set(['water', 'aforce', 'sports_drink', 'coffee', 'electrolyte'].map((k) => targetOz(k, 20)))).toEqual(new Set([20]));
    expect(targetOz('alcohol', 12)).toBe(0);
    expect(targetOz('water', NaN)).toBe(0);
  });
  it('the last hour is right across midnight', () => {
    const midnight = Date.UTC(2027, 0, 5);
    const d = [{ categoryId: 'water', oz: 20, atMs: midnight - 20 * 60_000 }, { categoryId: 'water', oz: 12, atMs: midnight + 5 * 60_000 }];
    expect(countedOzBetween(d, midnight + 10 * 60_000 - 3_600_000, midnight + 10 * 60_000)).toBe(32);
  });
});

describe('next drink', () => {
  const t = target(M, cool);
  it('stops at the hourly cap', () => expect(nextDrink(t, at(32, 32)).code).toBe('pause'));
  it('never suggests past the hourly cap', () => expect(nextDrink(t, at(24, 24))).toEqual({ code: 'drink', oz: 8 }));
  it('pauses, not "reached", when only a sip of the hour is left', () => expect(nextDrink(t, at(30, 30)).code).toBe('pause'));
  it('does not ask anyone to catch up after 9 PM', () => expect(nextDrink(t, at(20, 0, 1290)).code).toBe('evening'));
  it('says stop above the range', () => expect(nextDrink(target(F, cool), at(100, 0, 900)).code).toBe('above'));
  it('fills the ring at the low end', () => expect(ringTarget(target(F, cool), target(F, cool).lowOz!).fill).toBe(1));
});

/* The six member rows in HYDRATION-AND-COACHES.md, section 1. */
describe('spec section 1 rows', () => {
  const p = (over: Partial<TargetProfile>): TargetProfile => ({ ...M, ...over });
  const range = (t: ReturnType<typeof target>) => [t.lowOz, t.highOz];
  const runDay = { tempF: 84, session: { name: 'Run', activity: 'run', minutes: 45 } };

  it('woman, 135 lb, 68 °F, no workout: 65 to 75 oz', () =>
    expect(range(target(p({ sex: 'female', weightLb: 135 }), { tempF: 68, session: null }))).toEqual([65, 75]));
  it('man, 175 lb, 65 °F, no workout: 95 to 105 oz', () =>
    expect(range(target(p({ weightLb: 175 }), { tempF: 65, session: null }))).toEqual([95, 105]));
  it('man, 190 lb, 84 °F, 45-minute run: 120 to 135 oz, still "starting"', () => {
    const t = target(p({ weightLb: 190 }), runDay);
    expect(range(t)).toEqual([120, 135]);
    expect(t.status).toBe('starting');
  });
  it('same man after two matching sweat tests: 135 to 150 oz, "personal"', () => {
    const t = target(p({ weightLb: 190 }), runDay, [R, R]);
    expect(range(t)).toEqual([135, 150]);
    expect(t.status).toBe('personal');
  });
  it('sex and weight not given, 70 °F: 80 to 95 oz', () =>
    expect(range(target(p({ sex: 'unspecified', weightLb: null }), { tempF: 70, session: null }))).toEqual([80, 95]));
  it('under 18 or the clinician setting: no number and no prompt', () => {
    for (const t of [target(p({ minAge: 17 }), cool), target(p({ needsClinician: true }), cool)]) {
      expect(range(t)).toEqual([null, null]);
      expect(t.layers).toEqual([]);
      expect(nextDrink(t, at(0)).oz).toBe(0);
    }
  });
});
