/**
 * useMomentPrepScheduling — keeps the OS-level Moments prep notifications in
 * sync with the store (Phase 3a, DR-010). Full resync on every relevant
 * change: wipe our own `aforce.moment.*` tags, reschedule the current plan.
 * That makes every mutation self-healing (I'M READY, deletes, edits, pref
 * changes) without per-path cancel bookkeeping.
 *
 * Delivery requires ALL of: `moments_enabled`, `moments_notifications_enabled`
 * (both OFF in production), and the user's `momentPrep` toggle. When any is
 * off we still resync with an empty plan so previously scheduled tags are
 * cleaned up.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';

import { useFeatureFlags, useAppStore } from '@/store/useAppStore';
import { useMomentsStore } from '@/services/momentsStore';
import {
  planMomentNotifications,
  getMomentNotifyPrefs,
  syncMomentNotifications,
} from '@/services/momentNotifications';
import { primePushPermission } from '@/services/pushNotifications';
import { captureScope, isScopeCurrent } from '@/services/scopedWriteQueue';
import {
  hydrateMomentFeedback,
  useMomentFeedback,
  deriveLeadAdjustments,
} from '@/services/momentFeedback';

export function useMomentPrepScheduling(): void {
  const { t } = useTranslation();
  const flags = useFeatureFlags();
  const { notificationSettings } = useAppStore();
  const { moments, hydrated } = useMomentsStore();
  // Read in the same render as `moments`, so the two always describe the same
  // member: the store empties in the tick the scope changes. The effect below
  // can run later than that, and must not schedule these Moments for whoever
  // is signed in by then.
  const scope = captureScope();
  const feedback = useMomentFeedback();
  const learningOn = flags.moments_learning_enabled;
  React.useEffect(() => {
    if (learningOn) void hydrateMomentFeedback();
  }, [learningOn]);

  const enabled =
    flags.moments_enabled &&
    flags.moments_notifications_enabled &&
    notificationSettings.momentPrep;

  React.useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    void (async () => {
      if (!isScopeCurrent(scope)) return;
      if (!enabled) {
        await syncMomentNotifications([], t as never, scope);
        return;
      }
      const granted = await primePushPermission();
      if (cancelled || !granted || !isScopeCurrent(scope)) return;
      const prefs = await getMomentNotifyPrefs();
      if (cancelled || !isScopeCurrent(scope)) return;
      const nowIso = new Date().toISOString();
      // DR-012: adjustments apply only with the learning flag AND the user's
      // adaptive preference; zero-adjustment otherwise (hard no-op gate).
      const adjustments =
        learningOn && prefs.adaptive ? deriveLeadAdjustments(feedback, nowIso) : undefined;
      const plan = planMomentNotifications(moments, prefs, nowIso, adjustments);
      await syncMomentNotifications(plan, t as never, scope);
    })();
    return () => { cancelled = true; };
    // `scope` is a fresh object every render; its generation is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, hydrated, moments, feedback, learningOn, t, scope.generation]);
}
