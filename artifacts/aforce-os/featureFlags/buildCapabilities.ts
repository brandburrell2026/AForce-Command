/**
 * Build capabilities — what one build may open, named one at a time.
 *
 * `EXPO_PUBLIC_INTERNAL_TESTFLIGHT` used to be the only way to open real One
 * Breath, the preparation preview, Travel and Apple Health, and the same
 * switch also opens the Developer tab, age-restricted drinks and the internal
 * diagnostics. A build could not have the first group without the second.
 *
 * Each capability here has its own build variable. When that variable is
 * unset, the capability follows the internal switch, so every build that
 * exists today behaves exactly as before:
 *   - internal build (internal switch on, nothing else set): all four on;
 *   - store build (nothing set): all four off.
 * Setting a capability's own variable to 'true' opens that capability alone;
 * 'false' closes it even in an internal build.
 *
 * Nothing here opens the Developer tab, age-restricted drinks, diagnostics,
 * Skin Intelligence or any other internal-only surface. Those still read the
 * internal switch directly and have no variable of their own.
 *
 * The variables, and any build profile that sets them, are `eas.json`
 * decisions (flag-first, founder-approved). This module only defines what a
 * build does IF one is set.
 *
 * Every read below is a literal `process.env['EXPO_PUBLIC_…']` so the Expo
 * build inlines it. Do not replace them with a computed key.
 */

export type BuildCapability =
  /** Real One Breath and the Moments-first Home (`useMomentsFirstExperience`). */
  | 'momentsFirst'
  /**
   * One Breath planning (`preparationPreviewEnabled`). Set on its own it opens
   * One Breath only; Social also needs `EXPO_PUBLIC_SOCIAL_V04`
   * (`socialPreparationEnabled`).
   */
  | 'preparationPreview'
  /** The Travel pilot (`travelPilotAvailable`) and its flag. */
  | 'travel'
  /** Apple Health on iOS (`isAppleHealthSupported`). */
  | 'appleHealth';

export const BUILD_CAPABILITIES = [
  'momentsFirst',
  'preparationPreview',
  'travel',
  'appleHealth',
] as const satisfies readonly BuildCapability[];

function parse(raw: string | undefined): boolean | undefined {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return undefined;
}

/** Whether this is an internal build. The one place the split falls back to. */
export function internalBuild(): boolean {
  return process.env['EXPO_PUBLIC_INTERNAL_TESTFLIGHT'] === 'true';
}

/**
 * What the capability's own build variable says: `true`, `false`, or
 * `undefined` when the build does not set it.
 */
export function buildCapabilityOverride(capability: BuildCapability): boolean | undefined {
  switch (capability) {
    case 'momentsFirst':
      return parse(process.env['EXPO_PUBLIC_CAP_MOMENTS_FIRST']);
    case 'preparationPreview':
      return parse(process.env['EXPO_PUBLIC_CAP_PREPARATION_PREVIEW']);
    case 'travel':
      return parse(process.env['EXPO_PUBLIC_CAP_TRAVEL']);
    case 'appleHealth':
      return parse(process.env['EXPO_PUBLIC_CAP_APPLE_HEALTH']);
  }
}

/**
 * Whether the capability is open in this build: its own variable when set,
 * otherwise the internal switch. `internal` is injectable for callers that
 * already hold the internal state (and for tests).
 */
/**
 * The HydroScan film layout (the label-reading scanner) in a build that is not
 * internal. Founder approval 2026-12-13: show it in the beta build.
 *
 * Unlike the capabilities above it does NOT follow the internal switch when
 * unset: an internal build keeps its Developer toggle exactly as before. Only
 * a build that sets `EXPO_PUBLIC_CAP_HYDROSCAN_FILM=true` gets it.
 */
export function hydroscanFilmBuild(): boolean {
  return process.env['EXPO_PUBLIC_CAP_HYDROSCAN_FILM'] === 'true';
}

export function buildCapabilityEnabled(
  capability: BuildCapability,
  internal: boolean = internalBuild(),
): boolean {
  return buildCapabilityOverride(capability) ?? internal;
}
