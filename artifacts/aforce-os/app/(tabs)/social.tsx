/**
 * /social — LEGACY compatibility redirect to the Night Out screen (NO-b / NO-b checks).
 *
 * Preserved as a deep-link / stored-data compatibility ALIAS (the tab button is
 * `href: null` in `_layout.tsx`, so it is never on the bar). It is
 * authorization-gated so it cannot bypass Night Out's Founder/Internal-Preview
 * restriction (NO-10): when unauthorized it redirects to Circle; when
 * authorized it redirects to the canonical `/night-out` route, the same way
 * `/social-v2` does. No scoring/alcohol/session behavior changes; opening the
 * route never activates a session.
 *
 * Founder ruling 2026-11-30: this alias no longer mounts the older Social Mode
 * screen (`screens/SocialModeV2Screen.tsx`). That screen predates the v7.1
 * design of record and was not restyled; the file stays in the repo, reachable
 * from no route. `/night-out` is the one Night Out surface.
 *
 * Build-61 correction (device QA, P1): the unauthorized landing moved from the
 * Protocol tab to Circle, matching `/night-out`. A production deep link to
 * `/social` is a SOCIAL entry point — it belongs to Circle, not to Protocol,
 * whose job is TODAY / NEXT / WHY / PROGRESS. Circle (route name `competition`)
 * renders no redirect of its own, so it is terminal and no loop is possible:
 * `/night-out` never redirects back to `/social`.
 */
import React from 'react';
import { Redirect, type Href } from 'expo-router';
import { useFeatureFlags } from '@/store/useAppStore';
import { isNightOutEnabled, nightOutInternalPreviewContext } from '@/services/nightOut/access';

// `/night-out` is cast for the same reason as in `app/social-v2.tsx`: the
// generated expo-router route types do not include it until the next typegen.
const NIGHT_OUT_HREF = '/night-out' as unknown as Href;

export default function SocialLegacyAliasRoute() {
  const flags = useFeatureFlags();
  if (!isNightOutEnabled(flags, nightOutInternalPreviewContext())) {
    return <Redirect href="/(tabs)/competition" />;
  }
  return <Redirect href={NIGHT_OUT_HREF} />;
}
