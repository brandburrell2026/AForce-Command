import { buildCapabilityEnabled } from '../featureFlags/buildCapabilities';

/**
 * Kept internal until all Social v0.4 real-device acceptance gates pass. Open
 * in the internal build, or in a build that sets the `preparationPreview`
 * capability on its own; either way the build must also set
 * `EXPO_PUBLIC_SOCIAL_V04`.
 */
export function preparationPreviewEnabled(): boolean {
  return buildCapabilityEnabled('preparationPreview')
    && process.env['EXPO_PUBLIC_SOCIAL_V04'] === 'true';
}
