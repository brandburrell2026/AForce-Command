/**
 * Achievements route.
 * Founder ruling 2026-08-27: the flag-OFF legacy fallback is retired
 * (fifteen-twin retirement); this route renders the production screen.
 *
 * Brandon, 2026-12-13: streaks and badges are held to internal builds. The
 * Profile row is hidden for ordinary members and this gate closes the route
 * too, so a direct link lands on Profile. Kept hook-free so the gate returns
 * before the screen mounts any hooks.
 */
import { Redirect } from 'expo-router';
import { AchievementsScreenV2 } from '@/components/achievements/AchievementsScreenV2';
import { developerControlsAvailable } from '@/featureFlags/flags';

export default function AchievementsScreenRoute() {
  if (!developerControlsAvailable()) return <Redirect href="/(tabs)/profile" />;
  return <AchievementsScreenV2 />;
}
