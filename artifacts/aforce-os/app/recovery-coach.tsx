/**
 * Recovery Coach route — the flag-gated launch for the full-screen focused mode.
 *
 * DORMANT by default: rendered only when `spec_recoveryCoach` is on. Nothing in
 * the frozen home navigates here yet (the entry affordance is wired deliberately
 * later); until the flag flips, the route redirects home so it can never surface.
 *
 * The screen is driven by ONE normalized RecoveryCommand (spec §7), built here
 * from real store data (the engine's current command + the risk timer) — no
 * hardcoded hero copy, no fabricated dose.
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Redirect, useRouter } from 'expo-router';
import { useAppStore } from '../store/useAppStore';
import { RecoveryCoachScreen } from '../components/recoveryCoach/RecoveryCoachScreen';
import { buildRecoveryCommand, parseEngineActionCopy, parseDoseOz } from '../utils/recovery/recoveryCommandFromStore';
import { useActionsSlice, useTimerSlice } from '../store/slices';
import { AdjustCommandSheet } from '../components/recoveryCoach/AdjustCommandSheet';
import type { FluidType } from '../types';
import type { IntakeSource } from '@/services/intakeSource';

interface CoachActions {
  logIntake: (
    fluidType: FluidType,
    opts?: { silent?: boolean; ozOverride?: number; flavorLabel?: string; source?: IntakeSource; onQueued?: () => void },
  ) => Promise<string | null>;
  snooze: () => void;
}

export default function RecoveryCoachRoute() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state } = useAppStore();
  const { logIntake, snooze } = useActionsSlice<CoachActions>();
  const { timerSeconds } = useTimerSlice();
  const [adjustOpen, setAdjustOpen] = React.useState(false);

  // Dormant unless explicitly enabled — never surfaces in the production binary.
  if (!state.featureFlags.spec_recoveryCoach) return <Redirect href="/" />;

  const engineCommand = state.engineOutput.command;
  // Reconstruct the recheck window from the risk timer. `timerSeconds` is the
  // *remaining* time (it ticks down every second); the full window it was seeded
  // from is `riskTimer.minutes * 60`. Passing only the remaining value would make
  // the Coach treat a mid-cycle command as a fresh short window ("4 MIN" on a
  // 15-minute recheck). Deriving elapsed = full − remaining anchors createdAt to
  // the true issue time, so countdown, duration, and progress stay coherent
  // (spec §11). Clamp so the window never drops below the remaining time.
  const remainingSeconds = Math.max(0, timerSeconds);
  const fullWindowSeconds = Math.max(remainingSeconds, (state.engineOutput.riskTimer?.minutes ?? 0) * 60);
  const elapsedSeconds = fullWindowSeconds - remainingSeconds;
  // The engine command string is parsed into title + instruction with any
  // "Recheck in …" clause STRIPPED — the recheck is shown only by the countdown
  // (spec §2/§7). When the recovery/rules engine emits structured commands, feed
  // those straight to buildRecoveryCommand instead.
  const { title, instruction } = parseEngineActionCopy(engineCommand.action);
  const command = buildRecoveryCommand(
    {
      commandId: engineCommand.id,
      title: title || t('coach.v2.default_command_title'),
      instruction,
      primaryActionLabel: t('coach.v2.primary_action_label'),
      rationale: engineCommand.explanation,
      recheckInSeconds: remainingSeconds,
      elapsedSeconds,
      sourceVersion: 'engine@live',
    },
    Date.now(),
  );

  return (
    <>
      <RecoveryCoachScreen
        command={command}
        onClose={() => router.back()}
        // "I've had the water" — log the intake so the ack is real (feeds the
        // hydration score). The screen keeps showing the acknowledged/recheck
        // state (spec §8.10: confirm once, countdown continues); the user closes
        // when ready. `silent` keeps this off the "ritual_started" analytics path
        // since it's a coach acknowledgement, not a fresh ritual. The dose is
        // parsed from the command's own copy (e.g. "Drink 20 oz" → 20) so the log
        // matches what was prescribed; parseDoseOz returns undefined when no dose
        // is stated, so logIntake falls back to the product default.
        // The screen says "water logged" only when this resolves true: the
        // server returned the log, or the offline queue durably holds it.
        // `logIntake` resolves null for anything else and alerts the cause.
        onPrimary={async () => {
          let queued = false;
          const id = await logIntake('water', {
            silent: true,
            ozOverride: parseDoseOz(engineCommand.action),
            source: 'recovery',
            onQueued: () => { queued = true; },
          });
          return id != null || queued;
        }}
        // "Adjust command" — opens the adjust sheet (snooze / change dose / dismiss).
        onAdjust={() => setAdjustOpen(true)}
      />
      <AdjustCommandSheet
        visible={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        onSnooze={() => {
          snooze();
          setAdjustOpen(false);
          router.back();
        }}
        onLogDose={(oz) => {
          void logIntake('water', { silent: true, ozOverride: oz, source: 'recovery' });
          setAdjustOpen(false);
          router.back();
        }}
        onDismiss={() => {
          setAdjustOpen(false);
          router.back();
        }}
      />
    </>
  );
}
