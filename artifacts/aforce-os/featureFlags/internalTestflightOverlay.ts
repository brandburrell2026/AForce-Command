/**
 * RC-2 Ruling A — internal-TestFlight elite-flag overlay.
 *
 * Founder ruling (orchestrating chat, RC-2 Ruling A): enable the four
 * `elite_*` flags plus `offline_intake_outbox_enabled` for the INTERNAL
 * TestFlight build only. Production defaults (`DEFAULT_FLAGS`) and the demo
 * profile (`DEMO_ALL_ON_FLAGS`) must stay byte-identical — this module never
 * edits either export. It is a pure, additive overlay applied at flag
 * *resolution* time, the same seam pattern `DEMO_MODE` uses in
 * `services/demoMode.ts`: an `EXPO_PUBLIC_*` env var, unset on every normal
 * build, gates a small ON-only patch.
 *
 * Contract, mirroring `applyInternalPreviewOverlay`
 * (`featureFlags/internalPreviewOverlay.ts` — a separate, server-driven,
 * per-user cohort mechanism; this module is build-time and global, so it does
 * NOT reuse that overlay's allow-list/TTL/contract-version machinery, only
 * its "union, never a merge" discipline):
 *   - ON-only: every key in `INTERNAL_TESTFLIGHT_OVERLAY_FLAGS` is patched to
 *     `true`. Nothing is ever set to `false` here.
 *   - Byte-identical when off: `resolveFeatureFlags` returns `base` BY
 *     REFERENCE (`result === base`) when the env gate is not engaged, so a
 *     production build's initial flag object is the exact `DEFAULT_FLAGS`
 *     export — no new allocation, no diff, nothing to audit away.
 *   - No restricted-flag interaction: none of the ten overlay keys appear in
 *     `INTERNAL_PREVIEW_RESTRICTED_FLAGS` (`featureFlags/flags.ts`) — see the
 *     module-level test asserting the two lists are disjoint, so this overlay
 *     can never be used to backdoor Night Out or a future restricted flag.
 *
 * The env var itself, and the EAS build profile that sets it, are NOT part of
 * this module's authority — `eas.json` is flag-first per standing founder
 * rule (the profile landed via founder-approved PR #567). This module only
 * defines what happens IF that env var is ever set to `'true'`.
 */
import type { FeatureFlags } from '../types';
import { buildCapabilityEnabled, hydroscanFilmBuild } from './buildCapabilities';

/**
 * The exact five keys RC-2 Ruling A grants to the internal-TestFlight build.
 * Order matches the ruling's own listing. Adding a key here is a product
 * decision (a new ruling), not a refactor — keep this list founder-traceable.
 */
export const RC2_OVERLAY_FLAGS = [
  'elite_motion_enabled',
  'elite_home_experience_enabled',
  'elite_weekly_report_enabled',
  'elite_voice_coach_enabled',
  'offline_intake_outbox_enabled',
] as const satisfies readonly (keyof FeatureFlags)[];

/**
 * The Editorial OS surfaces the internal partner build turns on that
 * production does not.
 *
 * The founder ruling of 2026-09-05 granted all five Editorial surfaces (Home,
 * Moments, Protocol, Weekly, Scan) to the internal partner build so partners
 * experience the real new interface in TestFlight rather than the legacy
 * pre-editorial UI. Three of those five — Home, Moments and Weekly — have since
 * GRADUATED to production defaults by the founder direction of 2026-09-16
 * (#1031): `DEFAULT_FLAGS` ships them `true`. Founder decision A4 (2026-09-23)
 * recognised those three graduations for the limited purpose of correcting
 * this overlay contract, and this list now holds only the two surfaces
 * production does not already ship. No further graduation is authorised.
 *
 * THE OVERLAY GRANTS ONLY WHAT PRODUCTION DOES NOT. A key that is already
 * `true` in `DEFAULT_FLAGS` has nothing for an ON-only union to grant, and
 * listing it here would break this module's premise (every overlay key is OFF
 * in production defaults) and turn the lock test's exact-diff proof into a
 * lie. Keys genuinely granted only by this overlay stay OFF in production
 * defaults; a key that is switched on in `DEFAULT_FLAGS` must be removed here
 * in the same change.
 *
 * KEPT AS ITS OWN SET, NOT MERGED INTO RC-2's. Two rulings, two lists: this
 * module's contract asks that each stay founder-traceable, and folding seven
 * keys into one array would destroy which ruling granted what. The union below
 * is what the overlay applies.
 *
 * Every Editorial surface was audited and BLOCKED before activation, then
 * repaired in #923 — Scan had deleted /urine-check and manual drink logging
 * app-wide, Protocol showed synthetic seed data as "Recent activity", Weekly's
 * masthead named a different window than its numbers, and Moments said
 * "1 moments" while a static string claimed a personal finding. Home's blocker
 * was the cold-start command, fixed at the authority in #922. Do NOT add a key
 * here without the same audit.
 */
export const EDITORIAL_PARTNER_OVERLAY_FLAGS = [
  'editorial_protocol_enabled',
  'editorial_scan_enabled',
] as const satisfies readonly (keyof FeatureFlags)[];

/**
 * Environmental Intelligence v1, granted to the internal build by the founder
 * ruling of 2026-09-07 ("Environmental acquisition and presentation should be
 * enabled only for the approved internal cohort/profile"), gating the physical
 * device smoke that is the last item before v1 is called complete.
 *
 * A THIRD LIST, not a merge into the two above — this module's contract asks
 * that each ruling stay traceable to what it granted, and folding nine keys
 * into one array would destroy which ruling granted what.
 *
 * ACQUISITION AND PRESENTATION ARE BOTH LISTED, DELIBERATELY. They are
 * independent flags precisely so one can move without the other, and the smoke
 * needs both: presentation alone would put the member on a surface with
 * nothing to read, and acquisition alone would collect evidence no one can
 * see. Production DEFAULT_FLAGS keeps both false; this overlay only applies
 * when a build sets `EXPO_PUBLIC_INTERNAL_TESTFLIGHT=true`.
 *
 * The audit this list's siblings demand was done across seven lanes: the
 * evidence contract, the freshness verdict, the deterministic time seam, the
 * provider anchor, bounded activation, deterministic interpretation, and the
 * native surface — 273 executable laws, each mutation-tested.
 */
export const ENVIRONMENTAL_INTERNAL_OVERLAY_FLAGS = [
  'environmental_acquisition_enabled',
  'environmental_surface_enabled',
] as const satisfies readonly (keyof FeatureFlags)[];

/**
 * DR-015 — the internal TestFlight binary may reveal the contained SkinIA
 * shell. This is not a member grant: `services/skiniaCohortAccess.ts` also
 * requires a server-resolved, per-member cohort entitlement before the route
 * can render. Public and generic-demo defaults remain false.
 */
export const SKINIA_INTERNAL_TESTFLIGHT_OVERLAY_FLAGS = [
  'advanced_visual_intelligence_enabled',
] as const satisfies readonly (keyof FeatureFlags)[];

/**
 * AForce Concierge (Section 64 surface) — founder ruling 2026-10-05
 * (governance/proposals/PR-003-aforce-concierge.md, decision D-05): the
 * internal TestFlight build turns the concierge ON for internal testers.
 * Production stays OFF; the server routes are auth-gated and live, the three
 * concierge tables exist in production, and the other PR-003 decisions (name,
 * privacy disclosure, data class, emergency copy, CR-1) remain open.
 */
export const CONCIERGE_INTERNAL_PREVIEW_OVERLAY_FLAGS = [
  'ai_concierge_enabled',
] as const satisfies readonly (keyof FeatureFlags)[];

/** Gentle Hydration is available only to the signed internal TestFlight QA build. */
export const GENTLE_HYDRATION_INTERNAL_TESTFLIGHT_OVERLAY_FLAGS = [
  'gentle_hydration_mode_enabled',
] as const satisfies readonly (keyof FeatureFlags)[];

/**
 * Cruise Mode master switch (stop-ship RA-N4, founder decision 2026-11-18).
 * The spec has always said "ON for internal builds, OFF for the public
 * production binary", but the production default was `true`. The default is
 * now false and this list is what keeps Cruise on in internal TestFlight.
 * Only the master switch: every Cruise sub-feature flag stays OFF.
 */
export const CRUISE_INTERNAL_TESTFLIGHT_OVERLAY_FLAGS = [
  'cruise_mode_enabled',
] as const satisfies readonly (keyof FeatureFlags)[];

/**
 * Travel (founder decision 2026-11-19, Brandon: "it needs to show"). Travel
 * was built as an opt-in internal pilot — off until a tester found its switch
 * under Profile — so testers did not see it at all. It is now ON by default
 * in the internal TestFlight build. Production stays OFF, and
 * `travelPilotAvailable` still refuses the flag outside a dev/internal build,
 * so a public build cannot show Travel whatever is stored. The Profile switch
 * still turns it off for the session. Nothing is sent to the travel service
 * until the member adds a flight and asks for its status.
 */
export const TRAVEL_INTERNAL_TESTFLIGHT_OVERLAY_FLAGS = [
  'travel_mode_enabled',
] as const satisfies readonly (keyof FeatureFlags)[];

/**
 * What the internal-TestFlight build actually turns ON: the union of the
 * grants above (thirteen keys), in ruling order. Nothing else. Every key here is
 * OFF in `DEFAULT_FLAGS` — the overlay grants only what production does not.
 * `moments_calendar_enabled` is deliberately absent — it stays false pending
 * Legal + Privacy sign-off, and no editorial flag widens that gate.
 */
export const INTERNAL_TESTFLIGHT_OVERLAY_FLAGS = [
  ...RC2_OVERLAY_FLAGS,
  ...EDITORIAL_PARTNER_OVERLAY_FLAGS,
  ...ENVIRONMENTAL_INTERNAL_OVERLAY_FLAGS,
  ...SKINIA_INTERNAL_TESTFLIGHT_OVERLAY_FLAGS,
  ...CONCIERGE_INTERNAL_PREVIEW_OVERLAY_FLAGS,
  ...GENTLE_HYDRATION_INTERNAL_TESTFLIGHT_OVERLAY_FLAGS,
  ...CRUISE_INTERNAL_TESTFLIGHT_OVERLAY_FLAGS,
  ...TRAVEL_INTERNAL_TESTFLIGHT_OVERLAY_FLAGS,
] as const satisfies readonly (keyof FeatureFlags)[];

/** What a build that sets the HydroScan film layout turns on. */
export const HYDROSCAN_FILM_BUILD_FLAGS = {
  editorial_scan_enabled: true,
  hydroscan_label_reader_enabled: true,
} as const satisfies Partial<FeatureFlags>;

export type InternalTestflightOverlayFlagKey = (typeof INTERNAL_TESTFLIGHT_OVERLAY_FLAGS)[number];

/**
 * CONTROLLED BY BUILD ENV — never hardcoded, mirroring `DEMO_MODE`. `true`
 * only when a build sets `EXPO_PUBLIC_INTERNAL_TESTFLIGHT=true` (the proposed
 * `internal` EAS profile — applied to `eas.json` in PR #567). Every
 * other build (`development`, `preview`, `demo`, `production`) leaves the env
 * unset, so this is `false` and `resolveFeatureFlags` is a byte-identical
 * pass-through of `base`.
 */
export const INTERNAL_TESTFLIGHT_OVERLAY_ENABLED =
  process.env['EXPO_PUBLIC_INTERNAL_TESTFLIGHT'] === 'true';

/**
 * Applies the RC-2 Ruling A overlay on top of `base` when `engaged`. Pure and
 * dependency-light (no React Native, no store) so it is unit-testable in
 * isolation, and the `engaged` param is injectable for tests instead of
 * re-reading `process.env` on every call.
 *
 * Contract: returns `base` BY REFERENCE whenever it would produce no change
 * (`engaged` is falsy) — never allocates a new object in that path. When
 * `engaged` is true, returns a new object with exactly the ten overlay keys
 * set `true`; every other key is copied from `base` unchanged (a union, never
 * a merge — this function cannot turn a flag off).
 *
 * Travel is the one grant a build can take or leave on its own, through the
 * `travel` build capability (`featureFlags/buildCapabilities.ts`). With that
 * capability's variable unset, Travel follows `engaged` and nothing changes:
 * an internal build gets every key, any other build gets `base` by reference.
 * A build that sets the capability on without the internal switch gets the
 * Travel key and no other; an internal build that sets it off gets every key
 * except Travel.
 */
export function applyInternalTestflightOverlay(
  base: FeatureFlags,
  engaged: boolean = INTERNAL_TESTFLIGHT_OVERLAY_ENABLED,
  travel: boolean = buildCapabilityEnabled('travel', engaged),
  film: boolean = hydroscanFilmBuild(),
): FeatureFlags {
  if (!engaged && !travel && !film) return base;

  const travelKeys: readonly string[] = TRAVEL_INTERNAL_TESTFLIGHT_OVERLAY_FLAGS;
  const keys = INTERNAL_TESTFLIGHT_OVERLAY_FLAGS.filter((key) =>
    travelKeys.includes(key) ? travel : engaged,
  );
  const patch = Object.fromEntries(keys.map((key) => [key, true])) as Partial<FeatureFlags>;
  // A build that sets the HydroScan film layout gets the Scan screen that
  // holds it and the reader itself, and nothing else (founder approval
  // 2026-12-13). An internal build without the variable is unchanged.
  if (film) Object.assign(patch, HYDROSCAN_FILM_BUILD_FLAGS);
  return { ...base, ...patch };
}

/**
 * The single sanctioned way to derive the flags an `AppProvider` should boot
 * with. `store/useAppStore.tsx`'s `initialState.featureFlags` calls this
 * instead of importing `DEFAULT_FLAGS` directly, so the internal-TestFlight
 * overlay has exactly one seam into the running app. `DEFAULT_FLAGS` itself
 * is never mutated and stays importable/byte-identical for every other
 * consumer (`app/_layout.tsx`, `services/appleHealth.ts`, the Profile
 * "unlock all" affordance, etc.) that reads it directly for non-store gates.
 */
export function resolveInitialFeatureFlags(base: FeatureFlags): FeatureFlags {
  return applyInternalTestflightOverlay(base);
}
