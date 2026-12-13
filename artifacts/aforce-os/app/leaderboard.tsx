/**
 * Leaderboard route.
 * Founder ruling 2026-08-27: the flag-OFF legacy fallback is retired
 * (fifteen-twin retirement); this route renders the production screen.
 *
 * Brandon, 2026-12-13: ranks are held to internal builds. The Invite card's
 * leaderboard link is hidden for ordinary members and this gate closes the
 * route too, so a direct link lands on Profile. Kept hook-free so the gate
 * returns before the screen mounts any hooks.
 */
import { Redirect } from 'expo-router';
import { LeaderboardScreenV2 } from '@/components/leaderboard/LeaderboardScreenV2';
import { ScreenErrorBoundary } from '@/components/ScreenErrorBoundary';
import { developerControlsAvailable } from '@/featureFlags/flags';

export default function LeaderboardRoute() {
  if (!developerControlsAvailable()) return <Redirect href="/(tabs)/profile" />;
  // SS-18: a render crash here must not blank the whole app.
  return (
    <ScreenErrorBoundary screen="leaderboard">
      <LeaderboardScreenV2 />
    </ScreenErrorBoundary>
  );
}
