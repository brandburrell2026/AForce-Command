/**
 * Social Mode — premium real-time alcohol mitigation types.
 *
 * Lives in its own module so the social engine and UI layer can import
 * the same shapes without dragging the entire
 * `types/index.ts` graph in. `types/index.ts` re-exports the shared
 * primitives (DrinkType, DrinkLog, SocialModeState, HangoverRisk) so
 * existing call sites keep working.
 *
 * The engine produces no blood-alcohol estimate, impairment level or
 * transport prompt (removed with stop-ship SS-05). It never decides
 * whether the member is "safe" or "legal" to do anything.
 */

// ─── Drinks ───────────────────────────────────────────────────────────────────
export type DrinkType =
  | 'beer'
  | 'wine'
  | 'cocktail'
  | 'liquor'
  | 'hard_seltzer'
  | 'custom';

export interface DrinkLog {
  id: string;
  type: DrinkType;
  loggedAt: Date;
  /** Hydration decay multiplier applied while this drink is in the active window. */
  multiplier: number;
  /** Did the user complete the post-drink hydration command? null = still pending. */
  hydrated: boolean | null;
  /** Per-drink ABV (%). Falls back to catalog default when omitted. */
  abv?: number;
  /** Volume in oz of the drink itself (not pure alcohol). */
  oz?: number;
}

// ─── Social session ───────────────────────────────────────────────────────────
export type SocialContextSex = 'male' | 'female' | 'unspecified';

/**
 * Recovery presets — chunk #4 of the Master Update.
 *
 * A preset pre-biases the environmental-stress component of the
 * Recovery Capacity Score so the user starts a session already calibrated
 * for the context they're entering (long-haul travel, extreme heat, or
 * a hard training block). The preset never *reduces* stress — it only
 * raises the floor — so a hot day in Travel mode still respects the
 * worst single signal.
 */
export type RecoveryPreset = 'travel' | 'heat' | 'hard_block';

export interface SocialModeState {
  active: boolean;
  startedAt: Date;
  drinks: DrinkLog[];
  lastHydrationPromptAt?: Date;
  /** Set when user taps "End Night". Recovery window = `endedAt` + 8h. */
  endedAt?: Date;
  /** Stored session context. Nothing reads it for an estimate (stop-ship SS-05). */
  sex?: SocialContextSex;
  ateRecently?: boolean;
  /**
   * Active recovery preset, if any. Selected when the user starts a
   * session from the SocialModeSheet. `null` / omitted = no preset bias.
   */
  preset?: RecoveryPreset | null;
  /**
   * Chunk #5: Cruise Mode end timestamp. While `cruiseUntil > now`, the
   * recovery window is treated as 24h (extended from 8h) so multi-day
   * travel / vacation / recovery blocks stay in the protected envelope.
   * Independent of `endedAt` — Cruise can be engaged mid-session.
   */
  cruiseUntil?: Date;
  /**
   * Chunk #5: Voyage Shield end timestamp. While
   * `voyageShieldUntil > now`, the Recovery Capacity Score is floored
   * at 60 (top of the Stable band) so a bad reading can't push the
   * user into Declining/Critical. Premium-gated; one-shot 12h window.
   */
  voyageShieldUntil?: Date;
}

// ─── Hangover Risk ────────────────────────────────────────────────────────────
export type HangoverRiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export interface HangoverRisk {
  level: HangoverRiskLevel;
  /** 0–100 numeric score; drives the badge gradient + voice urgency. */
  score: number;
  reasons: string[];
}

// ─── Recovery recommendation ─────────────────────────────────────────────────
export interface RecoveryRecommendation {
  /** i18n keys for the steps the recovery card should render in order. */
  stepKeys: string[];
  /** Estimated minutes until BAC clears (0 when not in recovery / already clear). */
  timeToClearMinutes: number;
  /** Localizable headline for the morning estimate strip. */
  morningEstimateKey: string;
}
