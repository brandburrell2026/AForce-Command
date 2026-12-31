/**
 * Hydration tab (cinematic) — the words on the screen, as pure functions.
 *
 * Reference: the "Every tab, one system." prototype's Hydration tab and
 * App Spec v1.8.2 Appendix G §3 · Hydration tab ("Keep: the ring, recent
 * intake…"). Real values only. Nothing here changes intake, the target or a
 * score, and the ring is capped at a full circle while the text always shows
 * the true total.
 */
import { homeStamp, isStampToday } from '@/components/home/cinematic/homeCinematicLogic';

export interface HydrationHeroModel {
  /** The big number, or an em dash when nothing has been logged and there is no history. */
  amount: string;
  /** "of 96 oz starting target · logged" */
  line: string;
  ring: { progress: number; value: string; label: string };
  /** "44% of starting target" */
  percentLine: string;
  /**
   * "Estimated from what you logged · 6:12 PM" for a log from today;
   * "Nothing logged yet today · last logged yesterday, 10:27 PM" when the
   * newest log is older and today's total is zero.
   */
  sourceLine: string;
}

export function hydrationHero(
  consumedOz: number,
  targetOz: number,
  lastLoggedAt: Date | null,
  /** False while the 96 oz figure is the same starting point for everyone (RA-N8). */
  targetIsPersonal: boolean,
  now: Date,
): HydrationHeroModel {
  const consumed = Number.isFinite(consumedOz) ? Math.max(0, Math.round(consumedOz)) : 0;
  const target = Number.isFinite(targetOz) && targetOz > 0 ? Math.round(targetOz) : 0;
  const ratio = target > 0 ? consumed / target : 0;
  const targetWord = targetIsPersonal ? 'target' : 'starting target';
  // Dated when it is not from today; null when absent, unreadable or ahead of the clock.
  const stamp = homeStamp(lastLoggedAt, now);
  const today = isStampToday(lastLoggedAt, now);
  let sourceLine: string;
  if (stamp == null) {
    sourceLine = consumed > 0 ? 'Estimated from what you logged' : 'Nothing logged yet today.';
  } else if (today) {
    sourceLine = `Estimated from what you logged · ${stamp}`;
  } else {
    // The newest log is from an earlier day: never offer its time as today's.
    sourceLine =
      consumed > 0
        ? `Estimated from what you logged · last logged ${stamp}`
        : `Nothing logged yet today · last logged ${stamp}`;
  }
  return {
    amount: String(consumed),
    line: `of ${target} oz ${targetWord} · logged`,
    // The arc stops at a full circle; the number beside it is never capped.
    ring: { progress: Math.max(0, Math.min(1, ratio)), value: `${consumed} oz`, label: `of ${target}` },
    percentLine: `${Math.round(ratio * 100)}% of ${targetWord}`,
    sourceLine,
  };
}

/** The hero's segment meter (prototype: 48 marks, percent, ounces of target, ounces to go). */
export const HYDRATION_METER_SEGMENTS = 48;

export interface HydrationMeterModel {
  /** How many of the 48 marks are lit. Stops at all of them; the numbers beside it never stop. */
  lit: number;
  /** "044%" */
  percent: string;
  /** "042 / 096 OZ" */
  ratio: string;
  /** "054 TO GO" */
  toGo: string;
  accessibilityLabel: string;
}

const pad3 = (n: number): string => String(n).padStart(3, '0');

/** Null when there is no target to measure against: no meter is drawn. */
export function hydrationMeter(consumedOz: number, targetOz: number, targetIsPersonal: boolean): HydrationMeterModel | null {
  const target = Number.isFinite(targetOz) && targetOz > 0 ? Math.round(targetOz) : 0;
  if (target <= 0) return null;
  const consumed = Number.isFinite(consumedOz) ? Math.max(0, Math.round(consumedOz)) : 0;
  const ratio = consumed / target;
  const percent = Math.round(ratio * 100);
  const left = Math.max(0, target - consumed);
  return {
    lit: Math.round(Math.min(1, ratio) * HYDRATION_METER_SEGMENTS),
    percent: `${pad3(percent)}%`,
    ratio: `${pad3(consumed)} / ${pad3(target)} OZ`,
    toGo: `${pad3(left)} TO GO`,
    accessibilityLabel: `${percent}% of ${targetIsPersonal ? 'target' : 'starting target'}. ${consumed} of ${target} ounces, ${left} to go.`,
  };
}

/** The first-day state (prototype): nothing has ever been logged, so nothing is claimed. */
export const HYDRATION_NO_DATA = {
  amount: '\u2014',
  line: 'Log a drink or connect a device to start.',
  ring: { progress: 0, value: '\u2014', label: 'Collecting' },
  percentLine: 'No data yet',
  sourceLine: 'Log a drink or connect a device.',
} as const;

/** Display the newest entries without reordering the scoring engine's history. */
export function recentHydrationEvents<T extends { loggedAt: Date }>(events: readonly T[]): T[] {
  return [...events].sort((a, b) => b.loggedAt.getTime() - a.loggedAt.getTime()).slice(0, 4);
}
