/**
 * /social — LEGACY compatibility redirect to the Night Out screen (NO-b / NO-b checks).
 *
 * Preserved as a deep-link / stored-data compatibility ALIAS (the tab button is
 * `href: null` in `_layout.tsx`, so it is never on the bar). It is
 * authorization-gated so it cannot bypass Night Out's Founder/Internal-Preview
 * restriction (NO-10): when unauthorized it redirects to Circle; when
 * authorized it renders the Night Out command screen, the same screen the
 * canonical `/night-out` route renders. No scoring/alcohol/session behavior
 * changes; opening the route never activates a session.
 *
 * Founder ruling 2026-11-30: this alias no longer mounts the older Social Mode
 * screen (`screens/SocialModeV2Screen.tsx`). That screen predates the v7.1
 * design of record and was not restyled; the file stays in the repo, reachable
 * from no route.
 *
 * It RENDERS the screen rather than redirecting to `/night-out` on purpose. A
 * `<Redirect>` from inside `(tabs)` to a root route replaces the whole tab
 * navigator, and the Night Out screen has no exit control of its own, so a
 * deep link here would leave the member with no tab bar and no way back.
 * Rendering inside the tab group keeps the tab bar.
 *
 * Build-61 correction (device QA, P1): the unauthorized landing moved from the
 * Protocol tab to Circle, matching `/night-out`. A production deep link to
 * `/social` is a SOCIAL entry point — it belongs to Circle, not to Protocol,
 * whose job is TODAY / NEXT / WHY / PROGRESS. Circle (route name `competition`)
 * renders no redirect of its own, so it is terminal and no loop is possible.
 */
import React from 'react';
import { Redirect } from 'expo-router';
import { useFeatureFlags } from '@/store/useAppStore';
import { isNightOutEnabled, nightOutInternalPreviewContext } from '@/services/nightOut/access';
import NightOutCommandScreen from '@/screens/NightOutCommandScreen';

export default function SocialLegacyAliasRoute() {
  const flags = useFeatureFlags();
  if (!isNightOutEnabled(flags, nightOutInternalPreviewContext())) {
    return <Redirect href="/(tabs)/competition" />;
  }
  return <NightOutCommandScreen />;
}
