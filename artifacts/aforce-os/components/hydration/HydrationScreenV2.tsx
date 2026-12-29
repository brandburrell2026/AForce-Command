/**
 * HydrationScreenV2 — the Hydration TAB (rendered when `spec_hydration` is on).
 *
 * Founder demo v7.1 layout (slice S2, docs/visual-parity/v7-1): Confirmed
 * today · HydroState · estimate · HydroScan · Skin (where SkinIA is allowed) ·
 * Today · See history. The view is `HydrationV71`; this file wires it.
 *
 * Decisions (Brandon, 2026-11-29): D9 engine state words in sentence case;
 * D10 no history chart, a row (named by the history screen's own title) to the history screen; the drink
 * sheet keeps the ±2 oz stepper beside 8 / 12 / 16 oz.
 *
 * Writing rules, unchanged in spirit from S2-1 / RP-6:
 * - Nothing is logged until the member confirms in the sheet.
 * - Plain water, and AFORCE (counted as water, Brandon 2026-11-29, tagged
 *   AFORCE), go through the store's one guarded `logIntake`
 *   (`source: 'hydration'`), and its success state is mounted HERE.
 *   Coffee and Other are saved to the private drink log
 *   (`postRecordedDrink`, idempotent per drink) and never move HydroState
 *   (founder decision C1). `sheetRoute` decides.
 * - Undo takes back exactly the one save it names: `undoIntake` for water
 *   (server correction, cannot reverse twice), `removeRecordedDrink` for a
 *   saved drink (safe to repeat). An offline-queued water has no server id
 *   yet, so it offers no Undo.
 * - No scoring change; the HydroState card only displays the level the
 *   engine already resolved. No status colour.
 *
 * Founder ruling 2026-12-13 (Brandon; app prototype), reversing two points
 * of 2026-11-29: the daily figure is back on the tab, always worded as a
 * "starting target" with the approved line behind "How the target works"
 * (RA-N8), and the Week / Month chart is back above the history row (D10).
 * The figure is `userState.ozTarget`, displayed only; nothing here sets it.
 * On the first day (nothing ever logged) the hero shows a dash, not a zero.
 *
 * The history screen (`/performance-signal`) stays the pushed destination;
 * this screen reads the store plus the drink log, and a failed drink-log read
 * shows nothing extra rather than a guess.
 */
import React from 'react';
import { Alert, View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { ProfileEntryButton } from '@/components/profile/ProfileEntryButton';
import { useAskConciergeActions } from '@/components/concierge/AskConciergeAction';
import { AFScreen, AFOfflineBanner } from '@/components/ui';
import { useTranslation } from 'react-i18next';
import { useAppStore, useFeatureFlags } from '@/store/useAppStore';
import { useCycleSlice, useEngineSlice, useActionsSlice, useHistorySlice } from '@/store/slices';
import { useTabBarClearance } from '@/hooks/useTabBarClearance';
import { useIntakeOutboxStore, selectPendingCount, selectHasFailedItem } from '@/services/intakeOutbox';
import { CycleSuccessOverlay } from '@/components/CycleSuccessOverlay';
import { fireMoment } from '@/services/haptics';
import { postRecordedDrink, removeRecordedDrink } from '@/services/realApi';
import { countRealHistoryEntries, resolveHomeEvidence } from '@/components/home/homeBaselineState';
import { isSkinIAAccessAllowed, useSkinIACohortAccess } from '@/services/skiniaCohortAccess';
import { useRecordedDrinks } from '@/hooks/useRecordedDrinks';
import type { FluidType } from '@/types';
import type { IntakeSource } from '@/services/intakeSource';
import { DAILY_TARGET_IS_PERSONAL } from '@/config/hydroStateModel';
import { useMomentsData } from '@/components/moments/useMomentsData';
import { HydrationV71, type HydrationTargetModel } from './HydrationV71';
import { HydrationHistory } from './cinematic/HydrationHistory';
import { HYDRATION_NO_DATA, hydrationHero, hydrationMeter } from './cinematic/hydrationCinematicLogic';
import { dayKey } from './cinematic/hydrationHistoryLogic';
import { latestLoggedAt } from '@/components/home/cinematic/homeCinematicLogic';
import { LogDrinkSheet } from './LogDrinkSheet';
import { drinkTile, hydroStateCard, justSavedLine, sheetRoute, todayRows, type DrinkTileKey } from './hydrationV71Logic';

/** Side gutter of the Hydration tab, as in the reference (20pt). */
export const HYDRATION_GUTTER = 20;

interface HydrationActions {
  logIntake: (
    fluidType: FluidType,
    opts?: {
      silent?: boolean;
      ozOverride?: number;
      flavorLabel?: string;
      source?: IntakeSource;
      displayNameOverride?: string;
      categoryId?: string;
    },
  ) => Promise<string | null>;
  undoIntake: (cycleResultId: string) => Promise<boolean>;
  dismissSuccess: () => void;
}

/** FluidType → i18n key suffix under hydration.v2.fluid_* (translated at render). */
const FLUID_KEY: Record<FluidType, string> = {
  water: 'fluid_water',
  aforce_stick: 'fluid_aforce_stick',
  aforce_rtd: 'fluid_aforce_rtd',
  aforce_canister: 'fluid_aforce_canister',
  aforce_bulk_bag: 'fluid_aforce_bulk_bag',
};

type JustSaved =
  | { kind: 'water'; tile: DrinkTileKey; oz: number; handle: string | null }
  | { kind: 'recorded'; tile: DrinkTileKey; oz: number; handle: number };

export function HydrationScreenV2() {
  const { t } = useTranslation();
  const router = useRouter();
  // Kept for the Concierge entry contract; renders nothing while ai_concierge_enabled is off.
  useAskConciergeActions('hydration');
  const { state, isHydrated } = useAppStore();
  const engine = useEngineSlice();
  const history = useHistorySlice();
  const flags = useFeatureFlags();
  const { logIntake, undoIntake, dismissSuccess } = useActionsSlice<HydrationActions>();
  const { userState } = state;
  const { showCycleSuccess, lastCycleResult, isCompletingCycle } = useCycleSlice();
  const recorded = useRecordedDrinks();

  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [justSaved, setJustSaved] = React.useState<JustSaved | null>(null);
  const [undoBusy, setUndoBusy] = React.useState(false);
  const [undone, setUndone] = React.useState(false);

  // Synchronous guards: two taps in one frame both close over a pre-render
  // handler whose state guard has not seen the first tap yet.
  const savingRef = React.useRef(false);
  const undoRef = React.useRef(false);
  const confirmInFlightRef = React.useRef(false);

  // Opening the sheet is NOT logging: no intake, no score, no haptic moment.
  const openSheet = React.useCallback(() => {
    if (isCompletingCycle || savingRef.current || showCycleSuccess) return;
    setSheetOpen(true);
  }, [isCompletingCycle, showCycleSuccess]);

  const closeSheet = React.useCallback(() => {
    if (savingRef.current) return;
    setSheetOpen(false);
  }, []);

  // THE ONLY PLACE THIS SCREEN SAVES. One save per confirm.
  const confirmDrink = React.useCallback(
    async ({ tile, oz }: { tile: DrinkTileKey; oz: number }) => {
      if (savingRef.current || isCompletingCycle || showCycleSuccess) return;
      savingRef.current = true;
      setSaving(true);
      const choice = drinkTile(tile);
      const route = sheetRoute(tile, oz);
      try {
        if (route.kind === 'water') {
          confirmInFlightRef.current = true;
          setSheetOpen(false);
          // `silent` deliberately not passed; the success overlay below renders the confirmation.
          const cycleId = await logIntake('water', { ozOverride: route.oz, source: 'hydration', ...route.tag });
          // null: a guard, a failure (the store alerts) or an offline queue
          // (the banner says so). Nothing is claimed here in those cases.
          if (cycleId) {
            setJustSaved({ kind: 'water', tile, oz: route.oz, handle: cycleId });
            setUndone(false);
          }
        } else {
          const saved = await postRecordedDrink({
            categoryId: route.categoryId,
            displayName: choice.label,
            ozAmount: route.oz,
            entrySource: 'hydration',
          });
          setSheetOpen(false);
          if (typeof saved?.id === 'number') {
            setJustSaved({ kind: 'recorded', tile, oz: route.oz, handle: saved.id });
            setUndone(false);
          }
          recorded.refresh();
        }
      } catch {
        // Never claim a save that did not land. The sheet stays open to try again.
        Alert.alert('Not saved', 'Your drink was not saved. Try again.');
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [logIntake, isCompletingCycle, showCycleSuccess, recorded],
  );

  const undoLast = React.useCallback(async () => {
    if (!justSaved || undone || undoRef.current || justSaved.handle == null) return;
    undoRef.current = true;
    setUndoBusy(true);
    try {
      let ok = false;
      if (justSaved.kind === 'water') {
        // The store reports its own failure.
        ok = await undoIntake(justSaved.handle);
      } else {
        try {
          ok = await removeRecordedDrink(justSaved.handle);
        } catch {
          ok = false;
        }
        if (!ok) Alert.alert('Not undone', 'That drink is still in your log. Try again.');
        else recorded.refresh();
      }
      if (ok) setUndone(true);
    } finally {
      undoRef.current = false;
      setUndoBusy(false);
    }
  }, [justSaved, undone, undoIntake, recorded]);

  // COMMAND COMPLETED on the CONFIRMED write only — settled cycle state, not
  // the promise, is the honest success signal (same contract as Home).
  React.useEffect(() => {
    if (!confirmInFlightRef.current) return;
    if (isCompletingCycle) return;
    confirmInFlightRef.current = false;
    if (!lastCycleResult) return;
    fireMoment('command_completed');
  }, [isCompletingCycle, lastCycleResult]);

  // RC-1 Wave-2B (item 1) — offline intake outbox visibility. Flag-gated:
  // while `offline_intake_outbox_enabled` is off the outbox is never
  // hydrated/written (see `services/intakeOutbox.ts`), so this stays at its
  // inert 0/false default and `AFOfflineBanner` renders nothing.
  const tabClearance = useTabBarClearance();
  const outboxState = useIntakeOutboxStore();
  const outboxPendingCount = flags.offline_intake_outbox_enabled ? selectPendingCount(outboxState) : 0;
  const outboxHasFailedItem = flags.offline_intake_outbox_enabled ? selectHasFailedItem(outboxState) : false;

  // Same evidence gate as Home: no reading is shown before there is one.
  const intakeEvents = userState.intakeEvents ?? [];
  const evidence = resolveHomeEvidence({
    intakeEventCount: intakeEvents.length,
    loggedDayCount: isHydrated ? countRealHistoryEntries(history) : null,
  });
  // One reading of the clock and one source for every time on this screen:
  // the newest confirmed log's own time, dated when it is not from today.
  const now = new Date();
  const lastLoggedAt = latestLoggedAt(intakeEvents);
  const hydroState = hydroStateCard({
    evidence,
    level: engine.performanceState?.level,
    lastLoggedAt,
    hasConnectedSignals: userState.biometrics != null,
    now,
  });

  // Today against the daily figure. Shown only while there is a figure, and
  // always with the starting-target wording while it is the same for everyone.
  const confirmedOz = Math.max(0, Math.round(userState.ozConsumedToday || 0));
  const targetExplanation = DAILY_TARGET_IS_PERSONAL ? null : (t('hydration.v2.target_starting_point', { target: userState.ozTarget }));
  let target: HydrationTargetModel | null = null;
  if (Number.isFinite(userState.ozTarget) && userState.ozTarget > 0) {
    if (evidence === 'building') {
      // Nothing has ever been logged: a dash and an invitation, no meter.
      target = { ...HYDRATION_NO_DATA, meter: null, explanation: targetExplanation };
    } else {
      const hero = hydrationHero(
        confirmedOz,
        userState.ozTarget,
        lastLoggedAt,
        DAILY_TARGET_IS_PERSONAL,
        now,
      );
      target = {
        amount: hero.amount,
        line: hero.line,
        meter: hydrationMeter(confirmedOz, userState.ozTarget, DAILY_TARGET_IS_PERSONAL),
        ring: hero.ring,
        percentLine: hero.percentLine,
        sourceLine: hero.sourceLine,
        explanation: targetExplanation,
      };
    }
  }

  // Days that have a Moment the member can see, for the chart's small marks.
  const momentsData = useMomentsData();
  const momentDays = React.useMemo(() => {
    const set = new Set<string>();
    if (momentsData.hydrated) {
      for (const m of momentsData.surfaced) {
        const d = new Date(m.startAtIso);
        if (!Number.isNaN(d.getTime())) set.add(dayKey(d));
      }
    }
    return set;
  }, [momentsData.hydrated, momentsData.surfaced]);

  const skinCohort = useSkinIACohortAccess(flags.advanced_visual_intelligence_enabled);
  const skinAllowed = isSkinIAAccessAllowed({
    featureEnabled: flags.advanced_visual_intelligence_enabled,
    internalTestflight: process.env['EXPO_PUBLIC_INTERNAL_TESTFLIGHT'] === 'true',
    cohort: skinCohort,
  });

  const today = todayRows({
    water: intakeEvents.map((e) => ({
      id: e.id,
      oz: e.oz,
      loggedAt: e.loggedAt,
      title: e.categoryId === 'aforce' ? drinkTile('aforce').label : t(`hydration.v2.${FLUID_KEY[e.fluidType] ?? 'fluid_default'}`),
    })),
    saved: recorded.drinks,
    now,
  });

  return (
    <View style={styles.root}>
      <AFScreen
        scroll
        padded={false}
        contentContainerStyle={{ paddingBottom: tabClearance, paddingHorizontal: HYDRATION_GUTTER }}
      >
        <HydrationV71
          titleAccessory={<ProfileEntryButton testID="hydration-profile-entry" />}
          notice={<AFOfflineBanner pendingCount={outboxPendingCount} hasFailedItem={outboxHasFailedItem} />}
          confirmedOz={Math.max(0, Math.round(userState.ozConsumedToday || 0))}
          justSaved={
            justSaved
              ? {
                  line: justSavedLine(justSaved.tile, justSaved.oz),
                  onUndo: justSaved.handle != null ? undoLast : undefined,
                  undoBusy,
                  undone,
                }
              : null
          }
          onLog={openSheet}
          logBusy={saving || isCompletingCycle}
          onScan={() => router.push('/scan')}
          hydroState={hydroState}
          skin={skinAllowed ? { onPress: () => router.push('/skinia') } : null}
          today={today}
          target={target}
          history={
            // Not on the first day: with nothing ever logged there is no history to draw.
            target && evidence !== 'building' ? (
              <HydrationHistory targetOz={userState.ozTarget} todayOz={confirmedOz} momentDays={momentDays} />
            ) : undefined
          }
          onHistory={() => router.push('/performance-signal')}
          historyTitle={t('hydration.v2.history_title')}
          historySubtitle={t('hydration.v2.history_subtitle')}
        />
      </AFScreen>

      {/* Nothing is written by opening, choosing or closing; only Confirm saves. */}
      <LogDrinkSheet visible={sheetOpen} busy={saving} onCancel={closeSheet} onConfirm={confirmDrink} />

      {/* Rendered from the cycle slice's own settled result, so it can only
          appear for a write the store committed — and because it is mounted
          HERE, a Hydration log's success state is dismissed here instead of
          stranding until the member happens to visit Home. */}
      {showCycleSuccess && lastCycleResult && (
        <CycleSuccessOverlay result={lastCycleResult} onDismiss={dismissSuccess} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
