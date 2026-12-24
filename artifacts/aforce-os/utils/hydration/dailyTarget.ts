/**
 * Daily hydration target v1 — pure functions.
 * Constants: `config/hydroStateModel.ts`, "Hydration target v1". Spec: F-H1.
 *
 * No I/O, no Date.now(), no store access, no brand names. US fl oz, lb, °F, minutes.
 * It never reads or writes HydroState. Display and suggestions only (Phase 1).
 */
import { HYDRATION_TARGET_CONFIG, type HydrationTargetConfig } from '../../config/hydroStateModel';

export type TargetSex = 'male' | 'female' | 'non-binary' | 'unspecified';

export interface TargetProfile {
  sex: TargetSex;
  weightLb: number | null;
  /** Youngest age the member could be. null when birth year is unknown. */
  minAge: number | null;
  /** Pregnant or breastfeeding, kidney or heart disease, or told to limit fluids. */
  needsClinician: boolean;
}

export interface TargetSession {
  name: string;
  activity: string;
  minutes: number;
}

/** A sweat rate already validated by `services/sweatRateEngine.ts`. */
export interface SweatReading {
  activity: string;
  tempF: number;
  rateOzPerH: number;
}

export interface TargetDay {
  tempF: number | null;
  session: TargetSession | null;
}

export type TargetStatus = 'starting' | 'personal' | 'clinician' | 'adult-only';
export type LayerKey = 'base' | 'weight' | 'heat' | 'session';

export interface TargetLayer {
  key: LayerKey;
  oz: number;
  /** Values for the localized label. No English is built here. */
  params: Record<string, string | number | boolean>;
}

export interface SessionPlan {
  rateOzPerH: number;
  needOz: number;
  /** What to drink per hour during the session, never above the hourly cap. */
  perHourOz: number;
  /** What is left to spread over the hours afterward. */
  afterOz: number;
}

export interface HydrationTarget {
  status: TargetStatus;
  lowOz: number | null;
  highOz: number | null;
  capped: boolean;
  layers: TargetLayer[];
  session: SessionPlan | null;
  matchingTests: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const toNearest5 = (v: number): number => Math.round(v / 5) * 5;

function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const noTarget = (status: 'clinician' | 'adult-only'): HydrationTarget => ({
  status, lowOz: null, highOz: null, capped: false, layers: [], session: null, matchingTests: 0,
});

/** Median of the member's own readings for the same activity in similar weather. */
export function personalSweatRate(
  readings: readonly SweatReading[],
  activity: string,
  tempF: number,
  c: HydrationTargetConfig = HYDRATION_TARGET_CONFIG,
): { count: number; rateOzPerH: number | null } {
  const rates = readings
    .filter((r) => r.activity === activity && Math.abs(r.tempF - tempF) <= c.tempMatchF)
    .map((r) => r.rateOzPerH)
    .filter((r) => Number.isFinite(r) && r >= c.minSweatOzPerH && r <= c.maxSweatOzPerH);
  return { count: rates.length, rateOzPerH: rates.length >= c.testsNeeded ? median(rates) : null };
}

export function computeDailyTarget(
  profile: TargetProfile,
  day: TargetDay,
  readings: readonly SweatReading[] = [],
  c: HydrationTargetConfig = HYDRATION_TARGET_CONFIG,
): HydrationTarget {
  if (profile.minAge != null && profile.minAge < 18) return noTarget('adult-only');
  if (profile.needsClinician) return noTarget('clinician');

  const { sex } = profile;
  const known = sex === 'male' || sex === 'female';
  const base = sex === 'male' ? c.baseMaleOz : sex === 'female' ? c.baseFemaleOz : (c.baseMaleOz + c.baseFemaleOz) / 2;
  const layers: TargetLayer[] = [{ key: 'base', oz: base, params: { sex: known ? sex : 'not-given' } }];

  const weight = profile.weightLb;
  if (known && weight != null && Number.isFinite(weight) && weight > 0) {
    const ref = sex === 'male' ? c.refMaleLb : c.refFemaleLb;
    const shift = clamp(((weight - ref) / ref) * c.weightShare, -c.weightCap, c.weightCap);
    layers.push({ key: 'weight', oz: base * shift, params: { weightLb: Math.round(weight) } });
  }

  const tempF = day.tempF != null && Number.isFinite(day.tempF) ? day.tempF : null;
  if (tempF != null && tempF >= c.heatAtF) {
    layers.push({ key: 'heat', oz: c.heatAddOz, params: { tempF: Math.round(tempF) } });
  }

  let status: TargetStatus = 'starting';
  let session: SessionPlan | null = null;
  let matchingTests = 0;
  const s = day.session;
  if (s && Number.isFinite(s.minutes) && s.minutes > 0) {
    // No temperature means no weather match: 70 °F is the neutral stand-in.
    const own = personalSweatRate(readings, s.activity, tempF ?? 70, c);
    matchingTests = own.count;
    const rate = own.rateOzPerH ?? c.starterRateOzPerH;
    if (own.rateOzPerH != null) status = 'personal';
    const hours = s.minutes / 60;
    const perHour = Math.min(rate, c.hourlyCapOz);
    session = { rateOzPerH: rate, needOz: rate * hours, perHourOz: perHour, afterOz: Math.max(0, (rate - perHour) * hours) };
    layers.push({
      key: 'session', oz: session.needOz,
      params: { name: s.name, minutes: s.minutes, personal: own.rateOzPerH != null },
    });
  }

  const raw = layers.reduce((sum, l) => sum + l.oz, 0);
  const mid = Math.min(raw, c.dayCapOz);
  return {
    status,
    lowOz: toNearest5(mid * (1 - c.band)),
    highOz: Math.min(c.dayCapOz, toNearest5(mid * (1 + c.band))),
    capped: raw > c.dayCapOz,
    layers, session, matchingTests,
  };
}

/* ─── What counts toward the target ───────────────────────────────────────── */

export interface CountedDrink {
  /** `DrinkCategoryId`, or 'aforce' / 'band' for those surfaces. */
  categoryId: string;
  oz: number;
  atMs: number;
}

/** Every brand counts the same. Alcohol counts zero. This is NOT HydroState credit. */
export const targetOz = (categoryId: string, oz: number): number =>
  categoryId === 'alcohol' || !Number.isFinite(oz) || oz <= 0 ? 0 : oz;

/** Counted ounces in (fromMs, toMs]. Uses timestamps, so it is correct across midnight. */
export function countedOzBetween(drinks: readonly CountedDrink[], fromMs: number, toMs: number): number {
  return drinks.reduce((sum, d) => (d.atMs > fromMs && d.atMs <= toMs ? sum + targetOz(d.categoryId, d.oz) : sum), 0);
}

/* ─── Next drink ──────────────────────────────────────────────────────────── */

export type NextDrinkCode = 'drink' | 'reached' | 'above' | 'pause' | 'evening' | 'clinician' | 'adult-only';

/** Never asks anyone to catch up. `minuteOfDay` is the member's local time. */
export function nextDrink(
  target: HydrationTarget,
  now: { todayOz: number; lastHourOz: number; minuteOfDay: number },
  c: HydrationTargetConfig = HYDRATION_TARGET_CONFIG,
): { code: NextDrinkCode; oz: number } {
  const none = (code: NextDrinkCode) => ({ code, oz: 0 });
  if (target.lowOz == null || target.highOz == null) return none(target.status === 'adult-only' ? 'adult-only' : 'clinician');
  if (now.todayOz > target.highOz) return none('above');
  if (now.todayOz >= target.lowOz) return none('reached');
  if (now.lastHourOz >= c.hourlyCapOz) return none('pause');
  if (now.minuteOfDay >= c.eveningStopMinute) return none('evening');
  const oz = Math.floor(Math.min(c.nextDrinkMaxOz, target.lowOz - now.todayOz, c.hourlyCapOz - now.lastHourOz) / 2) * 2;
  return oz >= 4 ? { code: 'drink', oz } : none(target.lowOz - now.todayOz < 4 ? 'reached' : 'pause');
}

/** One number for the existing ring: the low end, so a full ring means "in range". */
export function ringTarget(target: HydrationTarget, todayOz: number): { targetOz: number | null; fill: number } {
  return { targetOz: target.lowOz, fill: target.lowOz ? clamp(todayOz / target.lowOz, 0, 1) : 0 };
}
