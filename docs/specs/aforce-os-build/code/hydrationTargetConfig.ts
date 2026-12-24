/**
 * Hydration target v1 — constants.
 * Move this block into `artifacts/aforce-os/config/hydroStateModel.ts` as its own
 * numbered section (Build Rule: thresholds live there, never inline in the engine).
 *
 * SOURCED values come from published guidance. PROPOSED values are placeholders:
 * they may run in internal builds only, until the scientific approver signs them.
 */
export const HYDRATION_TARGET_SOURCED = {
  /** Beverages per day, men 19-30. National Academies 2005 (about 3.0 L). */
  baseMaleOz: 101,
  /** Beverages per day, women 19-30. National Academies 2005 (about 2.2 L). */
  baseFemaleOz: 74,
  /** oz/h, low end of about 200 mL every 15-20 min. NATA 2017. */
  starterRateOzPerH: 20,
  /** oz/h, 0.5 and 4.0 L/h: usual adult sweat range. NATA 2017. */
  minSweatOzPerH: 17,
  maxSweatOzPerH: 135,
  /** % body mass. ACSM 2007, NATA 2017. */
  maxLossPct: 2,
} as const;

export const HYDRATION_TARGET_PROPOSED = {
  refMaleLb: 175,
  refFemaleLb: 145,
  weightShare: 0.5,
  weightCap: 0.1,
  heatAtF: 82,
  heatAddOz: 8,
  hourlyCapOz: 32,
  dayCapOz: 150,
  band: 0.06,
  nextDrinkMaxOz: 16,
  eveningStopMinute: 21 * 60,
  testsNeeded: 2,
  tempMatchF: 10,
} as const;

/** Flip to 'approved' only with a sign-off recorded in governance. */
export const HYDRATION_TARGET_STATUS: 'proposed' | 'approved' = 'proposed';

export const HYDRATION_TARGET_CONFIG = {
  ...HYDRATION_TARGET_SOURCED,
  ...HYDRATION_TARGET_PROPOSED,
} as const;

export type HydrationTargetConfig = { readonly [K in keyof typeof HYDRATION_TARGET_CONFIG]: number };
