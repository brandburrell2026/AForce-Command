import { buildCapabilityEnabled, buildCapabilityOverride } from '../featureFlags/buildCapabilities';

/**
 * Social preparation: the Social protocol entry and the Social preparation
 * screen. Kept internal until all Social v0.4 real-device acceptance gates
 * pass. Open only in a build that sets `EXPO_PUBLIC_SOCIAL_V04` and has the
 * `preparationPreview` capability (the internal build, or a build that sets
 * the capability itself).
 */
export function socialPreparationEnabled(): boolean {
  return buildCapabilityEnabled('preparationPreview')
    && process.env['EXPO_PUBLIC_SOCIAL_V04'] === 'true';
}

/**
 * One Breath planning: the conversation, the plan and seal screens, the Home
 * Moment cards and "What AFORCE remembers".
 *
 * Founder decision 2026-12-10: the external beta shows One Breath, and Social
 * stays internal. So this opens wherever Social preparation is open, and also
 * in a build that sets `EXPO_PUBLIC_CAP_PREPARATION_PREVIEW=true` on its own.
 * That second case opens nothing Social: see `socialPreparationEnabled`.
 */
export function preparationPreviewEnabled(): boolean {
  return socialPreparationEnabled() || buildCapabilityOverride('preparationPreview') === true;
}
