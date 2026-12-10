import { buildCapabilityEnabled } from '@/featureFlags/buildCapabilities';
import { useFeatureFlags } from '@/store/useAppStore';

/**
 * Founder-approved combined direction. Open in the internal build, or in a
 * build that sets the `momentsFirst` capability on its own.
 */
export function useMomentsFirstExperience(): boolean {
  const flags = useFeatureFlags();
  return buildCapabilityEnabled('momentsFirst') && flags.moments_enabled;
}
