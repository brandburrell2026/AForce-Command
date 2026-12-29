/**
 * Hydration tab in the Founder demo v7.1 layout (slice S2,
 * docs/visual-parity/v7-1), as pure functions: the HydroState card, the
 * Today list, and the Log-a-drink sheet's choices.
 *
 * Decisions (Brandon, 2026-11-29):
 * - D9: the card shows the engine's own state words in sentence case
 *   (Peak · Balanced · Recovering · Depleted). They are display words only.
 *   The engine (`utils/scoringEngine.ts`) and its band thresholds are not
 *   read here beyond the level it already resolved.
 * - D10: no history chart on the tab; a plain row, named by the history
 *   screen's own title, keeps it reachable.
 * - Amounts: 8 / 12 / 16 oz up front, with the ±2 oz stepper (4–64 oz) kept.
 * - AFORCE from this sheet counts as water (Brandon, 2026-11-29): its ounces
 *   go to the scored intake 1:1, tagged AFORCE so the log names it. This is
 *   one of the "own surfaces" `drinkRoute` leaves AFORCE to; the sheet does
 *   not know which AFORCE product it was, so no product effect is claimed.
 *
 * Nothing here logs, scores or changes a target. No status colour.
 */
import type { PerformanceLevel } from '@/types';
import type { HomeEvidenceState } from '@/components/home/homeBaselineState';
import { homeClock, lastLoggedPhrase } from '@/components/home/cinematic/homeCinematicLogic';
import { drinkRoute } from '@/utils/hydration/drinkRoute';

// ─── HydroState card ──────────────────────────────────────────────────────────

export const HYDROSTATE_SEGMENTS: ReadonlyArray<{ key: PerformanceLevel; label: string }> = [
  { key: 'PEAK', label: 'Peak' },
  { key: 'BALANCED', label: 'Balanced' },
  { key: 'RECOVERING', label: 'Recovering' },
  { key: 'DEPLETED', label: 'Depleted' },
];

/**
 * One plain line per state (approved by Brandon, 2026-11-29). "Pace" is what
 * the score measures: logged intake against today's target over time. The
 * lines describe the logs, never the body: observation, not diagnosis, and no
 * personal baseline ("usual pace"), which the engine does not compute. Peak is
 * the one state the engine only reaches with a connected signal agreeing, so
 * only its line names one. The two actions match the commands the engine
 * already gives in those states, so this card and Home's next move agree.
 */
export const STATE_LINE: Record<PerformanceLevel, string> = {
  PEAK: "Ahead of today's pace, and your connected signals agree.",
  BALANCED: 'On pace for today.',
  RECOVERING: "Behind today's pace. Water now helps you catch up.",
  DEPLETED: "Well behind today's pace. Start with water now.",
};

export interface HydroStateCardModel {
  title: string;
  line: string;
  sourceLine: string;
  /** The segment to mark, or null when there is nothing to read yet. */
  selected: PerformanceLevel | null;
}

export function hydroStateCard(args: {
  evidence: HomeEvidenceState;
  level: PerformanceLevel | null | undefined;
  lastLoggedAt: Date | null;
  hasConnectedSignals: boolean;
  now: Date;
}): HydroStateCardModel {
  const notMedical = 'An estimate, not a medical measure.';
  if (args.evidence === 'pending') {
    return { title: 'Checking your logs', line: 'This takes a moment after opening.', sourceLine: notMedical, selected: null };
  }
  const level = args.level && args.level in STATE_LINE ? args.level : null;
  if (args.evidence === 'building' || !level) {
    return {
      title: 'Not enough yet',
      line: 'Confirm a drink and HydroState starts reading.',
      sourceLine: notMedical,
      selected: null,
    };
  }
  const from = args.hasConnectedSignals
    ? "From your confirmed logs, connected signals and AFORCE's rules"
    : "From your confirmed logs and AFORCE's rules";
  // "updated 6:12 PM" today; "last logged yesterday, 10:27 PM" otherwise; nothing when there is no honest time.
  const phrase = lastLoggedPhrase(args.lastLoggedAt, args.now);
  return {
    title: HYDROSTATE_SEGMENTS.find((s) => s.key === level)!.label,
    line: STATE_LINE[level],
    sourceLine: `${from}${phrase ? ` · ${phrase}` : ''}. ${notMedical}`,
    selected: level,
  };
}

// ─── Today list ───────────────────────────────────────────────────────────────

export interface TodayRow {
  key: string;
  title: string;
  when: string;
  amount: string;
  /** Saved to the drink log; does not move HydroState. */
  savedOnly: boolean;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * Today's confirmed water (the store's own events) and today's saved drinks
 * (the drink log), newest first. Only what really happened today; the
 * scoring history itself is never reordered (a copy is sorted).
 */
export function todayRows(args: {
  water: ReadonlyArray<{ id: string; oz: number; loggedAt: Date | string | number; title: string }>;
  saved: ReadonlyArray<{ id: number; displayName: string; ozAmount: number; recordedAt: string }>;
  now: Date;
}): TodayRow[] {
  const rows: Array<TodayRow & { at: number }> = [];
  for (const w of args.water) {
    const at = new Date(w.loggedAt);
    if (Number.isNaN(at.getTime()) || !sameDay(at, args.now)) continue;
    rows.push({ key: `w-${w.id}`, title: w.title, when: homeClock(at), amount: `${Math.round(w.oz)} oz`, savedOnly: false, at: at.getTime() });
  }
  for (const d of args.saved) {
    const at = new Date(d.recordedAt);
    if (Number.isNaN(at.getTime()) || !sameDay(at, args.now)) continue;
    rows.push({
      key: `d-${d.id}`,
      title: d.displayName,
      when: `${homeClock(at)} · saved, not counted yet`,
      amount: `${Math.round(d.ozAmount)} oz`,
      savedOnly: true,
      at: at.getTime(),
    });
  }
  return rows.sort((a, b) => b.at - a.at).map(({ at: _at, ...r }) => r);
}

export const TODAY_EMPTY = 'Nothing logged yet. Logs only count once you confirm them.';

// ─── Log a drink sheet ────────────────────────────────────────────────────────

export type DrinkTileKey = 'water' | 'aforce' | 'coffee' | 'other';

/**
 * The four tiles. Water and AFORCE reach HydroState; Coffee and Other are
 * saved to the drink log until their own rule is approved (founder decision
 * C1). `sheetRoute` decides; nothing else does.
 */
export const DRINK_TILES: ReadonlyArray<{ key: DrinkTileKey; label: string; categoryId: string; noun: string }> = [
  { key: 'water', label: 'Water', categoryId: 'water', noun: 'water' },
  { key: 'aforce', label: 'AFORCE', categoryId: 'aforce', noun: 'AFORCE' },
  { key: 'coffee', label: 'Coffee', categoryId: 'coffee_or_tea', noun: 'coffee' },
  { key: 'other', label: 'Other', categoryId: 'custom', noun: 'other drink' },
];

export const DRINK_PRESETS = [8, 12, 16] as const;
export const DRINK_DEFAULT_OZ = 12;
export const DRINK_MIN_OZ = 4;
export const DRINK_MAX_OZ = 64;
export const DRINK_STEP_OZ = 2;

export const clampDrinkOz = (oz: number) =>
  Math.max(DRINK_MIN_OZ, Math.min(DRINK_MAX_OZ, Math.round(Number.isFinite(oz) ? oz : DRINK_DEFAULT_OZ)));

export function drinkTile(key: DrinkTileKey) {
  return DRINK_TILES.find((t) => t.key === key)!;
}

export type SheetRoute =
  | { kind: 'water'; oz: number; tag?: { displayNameOverride: string; categoryId: string } }
  | { kind: 'recorded'; categoryId: string; oz: number };

/** Which rail a confirmed tile takes. AFORCE counts as water, tagged AFORCE. */
export function sheetRoute(key: DrinkTileKey, oz: number): SheetRoute {
  const tile = drinkTile(key);
  const amount = clampDrinkOz(oz);
  if (key === 'aforce') return { kind: 'water', oz: amount, tag: { displayNameOverride: tile.label, categoryId: tile.categoryId } };
  return drinkRoute({ categoryId: tile.categoryId, enteredOz: amount });
}

/** True when this tile moves HydroState today. */
export const tileCountsAsWater = (key: DrinkTileKey) => sheetRoute(key, DRINK_DEFAULT_OZ).kind === 'water';

export function confirmLabel(key: DrinkTileKey, oz: number): string {
  return `Confirm ${clampDrinkOz(oz)} oz ${drinkTile(key).noun}`;
}

/** The sheet's honesty line. Changes with the tile, so it never overstates. */
export function drinkSheetNote(key: DrinkTileKey): string {
  const alcohol = 'Alcohol is logged only in Social, if you choose.';
  return tileCountsAsWater(key)
    ? `Logged only when you confirm. ${alcohol}`
    : `Saved to your log when you confirm. It doesn't change HydroState until its rule is approved. ${alcohol}`;
}

/** What the Confirmed card says right after a save, beside its Undo. */
export function justSavedLine(key: DrinkTileKey, oz: number): string {
  const amount = `${clampDrinkOz(oz)} oz ${drinkTile(key).noun}`;
  return tileCountsAsWater(key) ? `${amount} logged.` : `${amount} saved to your log. Not counted yet.`;
}
