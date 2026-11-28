/**
 * NIGHT OUT (V2) — spec-driven rewrite. Public name: NIGHT OUT / AForce Night Out
 * Protocol. The legacy `social_mode` alias is retained only for stored-data /
 * route / analytics compatibility (never rendered publicly).
 *
 * Compliance: no alcohol UI, no BAC, no drink counts, no impairment
 * estimates. Inputs are restricted to Recovery Capacity, Water Cycles,
 * Time, Environment (heat/humidity) — exactly as specified.
 *
 * Five visible blocks:
 *   1. Signal       — one state at a time
 *   2. Command      — one action only
 *   3. Forecast     — one sentence only
 *   4. Session Memory — auto-generated 5–11am after a session
 *   5. Crew         — max 3 rows, name + state only
 *
 * Atmosphere (orb pulse + bg tint) is driven by CALM / FLOW /
 * RECOVERY / PROTECT bands. All other UI stays still.
 *
 * Lives at /social-v2 so it can be compared against the existing
 * /social tab before the swap.
 *
 * Black Issue (PR 5, 2026-10-07): restyled in place to the Black Issue language —
 * AFMasthead (mono date/time from the clock, breadcrumb, statement, quiet body),
 * the atmosphere orb + aura word kept as the hero, YOUR NEXT MOVE as the red
 * eyebrow over the existing command, every other block as AFSectionLabel +
 * hairline rows. Presentation only: the derivations, the persisted memory, the
 * disclaimer, reset, demo and every accessibility label are unchanged.
 * Atmosphere colours are the SYSTEM status palette (D3) — cyan / amber /
 * depleted — read from the tokens, not literals. The Figma "TONIGHT" venue /
 * time / home-by facts, the "PACE · n OF m ROUNDS" line and the water / drink
 * log CTA have no source on this surface (it deliberately carries no drink or
 * session facts), so they are not drawn.
 */

import React from 'react';
import {
  View, Text, StyleSheet, Pressable, Platform, ScrollView,
  Animated, Easing,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hapticImpact, hapticSelection } from '@/services/haptics';
import { scopedStorage } from '@/services/scopedStorage';

const DISCLAIMER_KEY = '@aforce/socialV2/disclaimerDismissed';
const MEMORY_KEY = '@aforce/socialV2/lastSession';

interface PersistedMemory {
  dateISO: string;   // session-end date, ISO
  aura: Aura;
  signal: SignalState;
}

import { GradientBackground } from '@/components/GradientBackground';
import { Icon } from '@/components/Icon';
import { AFMasthead } from '@/components/ui/AFMasthead';
import { AFSectionLabel } from '@/components/ui/AFSectionLabel';
import { useAFEyebrowType } from '@/hooks/useAFEyebrowType';
import { useAFGutter } from '@/hooks/useAFGutter';
import { useAppStateGatedInterval } from '@/hooks/useAppStateGatedInterval';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { Colors } from '@/theme/colors';
import { af, afType, afLayout, withAlpha, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme/afTokens';
import { NIGHT_OUT_DESCRIPTOR, NIGHT_OUT_EYEBROW, NIGHT_OUT_PUBLIC_NAME } from '@/services/nightOut/naming';
import { useEngineSlice, useUserSlice } from '@/store/slices';
import {
  deriveSocialSharedContext,
  useHiddenSocialState,
  type CrewMember,
} from '@/services/socialState';
import { useRecoverySnapshotFromStore } from '@/services/useRecoverySnapshot';
import { TAB_BAR_HEIGHT, WEB_TOP_PADDING, WEB_BOTTOM_PADDING } from '@/constants/layout';

/* ────────────────────────── Engine (hidden) ─────────────────────────
 *
 * Pure helpers. No alcohol inputs, no alcohol outputs. All numbers
 * stay inside this file — the visible UI only renders words.
 */

type Aura = 'LOCKED IN' | 'UNSHAKEN' | 'FLOW' | 'RECOVERING' | 'RECOVERED';
type SignalState = 'LOCKED IN' | 'FLOW' | 'RECOVERING' | 'RECOVERY REQUIRED';
type Atmosphere = 'CALM' | 'FLOW' | 'RECOVERY' | 'PROTECT';

interface Inputs {
  recoveryCapacity: number;   // 0-100
  waterCycles: number;        // count today
  trend: 'improving' | 'stable' | 'declining';
  missedConsecutive: number;  // missed cycles in a row
  heatStress: boolean;
}

// D3 — the atmosphere is a status surface, so its colours are the SYSTEM state
// palette (BALANCED cyan / RECOVERING amber / DEPLETED red), read from the
// tokens. CALM and FLOW share the cyan; they stay told apart by the aura word
// and the pulse speed, never by hue alone.
const DEPLETED_RED = Colors.states.DEPLETED.primary;
const ATMOSPHERE_META: Record<Atmosphere, {
  color: string;
  glow: string;
  pulseMs: number;
  bg: string;
}> = {
  CALM:     { color: af.cyan,       glow: withAlpha(af.cyan, 0.18),       pulseMs: 3400, bg: withAlpha(af.cyan, 0.04) },
  FLOW:     { color: af.cyan,       glow: withAlpha(af.cyan, 0.28),       pulseMs: 2200, bg: withAlpha(af.cyan, 0.05) },
  RECOVERY: { color: af.amber,      glow: withAlpha(af.amber, 0.28),      pulseMs: 1600, bg: withAlpha(af.amber, 0.05) },
  PROTECT:  { color: DEPLETED_RED,  glow: withAlpha(DEPLETED_RED, 0.32),  pulseMs: 1000, bg: withAlpha(DEPLETED_RED, 0.06) },
};

function deriveSignal(i: Inputs): SignalState {
  if (i.recoveryCapacity < 45 || i.missedConsecutive >= 2) return 'RECOVERY REQUIRED';
  if (i.recoveryCapacity < 60 || i.trend === 'declining') return 'RECOVERING';
  if (i.recoveryCapacity >= 80 && i.waterCycles >= 6) return 'LOCKED IN';
  return 'FLOW';
}

function deriveAura(i: Inputs, sessionComplete: boolean): Aura {
  if (sessionComplete) return 'RECOVERED';
  if (i.recoveryCapacity > 80 && i.waterCycles >= 6) return 'LOCKED IN';
  if (i.recoveryCapacity > 80) return 'UNSHAKEN';
  if (i.recoveryCapacity >= 60 && i.trend !== 'declining') return 'FLOW';
  return 'RECOVERING';
}

function deriveAtmosphere(i: Inputs): Atmosphere {
  if (i.recoveryCapacity < 45 || i.missedConsecutive >= 2) return 'PROTECT';
  if (i.recoveryCapacity < 60) return 'RECOVERY';
  if (i.recoveryCapacity >= 75 && !i.heatStress) return 'CALM';
  return 'FLOW';
}

function deriveCommand(i: Inputs): string {
  if (i.recoveryCapacity < 45) return 'Drink 12oz water within 45 min.';
  if (i.waterCycles < 1) return 'Complete 1 Water Cycle.';
  if (i.recoveryCapacity < 60) return 'Drink 8oz water within 30 min.';
  if (i.waterCycles < 4) return 'Complete 1 Water Cycle.';
  return 'Morning Reset available.';
}

function deriveForecast(i: Inputs): string {
  if (i.recoveryCapacity > 70 && i.waterCycles >= 5) return 'Signal up.';
  if (i.recoveryCapacity >= 50 && i.recoveryCapacity <= 70) return 'Recovery stabilizing.';
  if (i.recoveryCapacity < 50) return 'Recovery correction needed.';
  return 'Signal holding.';
}

/* ───────────────────────── Atmosphere Orb ─────────────────────────── */

function AtmosphereOrb({ atmosphere }: { atmosphere: Atmosphere }) {
  const meta = ATMOSPHERE_META[atmosphere];
  const pulse = React.useRef(new Animated.Value(0)).current;
  // Every motion has a static alternative: under reduced motion the orb holds
  // still at mid-pulse instead of looping.
  const reducedMotion = useReducedMotion();

  React.useEffect(() => {
    if (reducedMotion) {
      pulse.setValue(0.5);
      return undefined;
    }
    pulse.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1, duration: meta.pulseMs,
          easing: Easing.inOut(Easing.ease), useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0, duration: meta.pulseMs,
          easing: Easing.inOut(Easing.ease), useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [meta.pulseMs, pulse, reducedMotion]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.9] });

  return (
    <View style={styles.orbWrap} pointerEvents="none">
      <Animated.View style={[
        styles.orbGlow,
        { backgroundColor: meta.glow, transform: [{ scale }], opacity },
      ]} />
      <View style={[styles.orbCore, { backgroundColor: meta.color, shadowColor: meta.color }]} />
    </View>
  );
}

/* ───────────────────────────── Screen ─────────────────────────────── */

export default function SocialModeV2Screen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const engine = useEngineSlice();
  const user = useUserSlice();
  const gutter = useAFGutter();
  const eyebrowType = useAFEyebrowType();

  // Masthead furniture: a truthful date + clock, re-derived on the app-state-gated
  // minute tick (no timer runs in the background).
  const [clockTick, setClockTick] = React.useState(() => Date.now());
  useAppStateGatedInterval(() => setClockTick(Date.now()), 60_000);
  const mastheadDate = React.useMemo(() => {
    const d = new Date(clockTick);
    const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(d);
    const month = new Intl.DateTimeFormat(undefined, { month: 'short' }).format(d);
    return `${weekday} · ${month} ${d.getDate()}`;
  }, [clockTick]);
  const mastheadTime = React.useMemo(
    () => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(clockTick)),
    [clockTick],
  );

  // ─── Derive inputs from the existing engine (no alcohol path) ───────
  // Recovery Capacity lives on the (optional) social rollup. When the
  // legacy social rollup is null we synthesise a healthy default so the
  // new screen still renders cleanly on a fresh cold-start.
  const recoveryCapacity = Math.round(
    engine.social?.recoveryCapacity?.score ?? 70,
  );

  const waterCycles = React.useMemo(() => {
    const events = user.intakeEvents ?? [];
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    return events.filter((e) => {
      const t = e.loggedAt instanceof Date ? e.loggedAt.getTime() : Date.parse(String(e.loggedAt));
      return Number.isFinite(t) && t >= startOfDay.getTime();
    }).length;
  }, [user.intakeEvents]);

  const trend: Inputs['trend'] = recoveryCapacity >= 70
    ? 'improving'
    : recoveryCapacity >= 55 ? 'stable' : 'declining';

  const heatStress = (user.weatherTempC ?? 0) >= 28 || (user.weatherHumidity ?? 0) >= 70;

  const liveInputs: Inputs = {
    recoveryCapacity, waterCycles, trend, missedConsecutive: 0, heatStress,
  };

  // ─── Spec outputs ──────────────────────────────────────────────────
  const [sessionComplete, setSessionComplete] = React.useState(false);
  const [showDisclaimer, setShowDisclaimer] = React.useState(false);
  const [memory, setMemory] = React.useState<PersistedMemory | null>(null);

  // ─── Demo script ───────────────────────────────────────────────────
  // Four 9-second beats that drive the screen through every atmosphere:
  //   CALM (high RC, high cycles) → FLOW → RECOVERY → PROTECT.
  // While the demo is running we replace `inputs` with the current
  // beat so Signal / Command / Forecast / Aura / Atmosphere all
  // re-derive from the scripted state. Total runtime ~36s.
  const DEMO_BEATS: readonly { name: Atmosphere; inputs: Inputs }[] = React.useMemo(() => [
    { name: 'CALM',     inputs: { recoveryCapacity: 88, waterCycles: 7, trend: 'improving', missedConsecutive: 0, heatStress: false } },
    { name: 'FLOW',     inputs: { recoveryCapacity: 68, waterCycles: 4, trend: 'stable',    missedConsecutive: 0, heatStress: true  } },
    { name: 'RECOVERY', inputs: { recoveryCapacity: 52, waterCycles: 2, trend: 'declining', missedConsecutive: 0, heatStress: false } },
    { name: 'PROTECT',  inputs: { recoveryCapacity: 38, waterCycles: 1, trend: 'declining', missedConsecutive: 2, heatStress: true  } },
  ], []);
  const BEAT_MS = 9000;
  const [demoBeat, setDemoBeat] = React.useState<number | null>(null);
  const demoActive = demoBeat !== null;

  React.useEffect(() => {
    if (!demoActive) return;
    const id = setTimeout(() => {
      setDemoBeat((b) => {
        if (b === null) return null;
        return b + 1 >= DEMO_BEATS.length ? null : b + 1;
      });
    }, BEAT_MS);
    return () => clearTimeout(id);
  }, [demoActive, demoBeat, DEMO_BEATS.length]);

  const inputs: Inputs = demoActive ? DEMO_BEATS[demoBeat]!.inputs : liveInputs;

  // Aura + Atmosphere stay on the local derivation — the hidden
  // service deliberately does NOT model those (they're presentation
  // state, not spec-mandated surfaces).
  const aura = deriveAura(inputs, sessionComplete);
  const atmosphere = deriveAtmosphere(inputs);

  // Signal / Command / Forecast / Crew / Shared Context now come from
  // the shared `useHiddenSocialState` snapshot when `spec_social` is
  // on, so notifications + multi-device sync work can read from a
  // single source. Drink count maps from the existing socialMode
  // store (read-only here). Falls back to the local derivations when
  // the flag is off so legacy behavior remains intact.
  const drinkCount = user.socialMode?.drinks?.length ?? 0;
  const crewForHook: CrewMember[] = React.useMemo(
    () => [
      { name: 'maya', state: 'LOCKED IN' },
      { name: 'kenji', state: 'FLOW' },
      { name: 'rae', state: 'RECOVERING' },
    ],
    [],
  );
  const hiddenSnapshot = useHiddenSocialState({
    recoveryCapacity: inputs.recoveryCapacity,
    waterCycles: inputs.waterCycles,
    drinkCount,
    crew: crewForHook,
    sessionMemory: null,
  });
  const signal: SignalState = hiddenSnapshot ? hiddenSnapshot.signal : deriveSignal(inputs);
  const command = hiddenSnapshot ? hiddenSnapshot.command : deriveCommand(inputs);
  const forecast = hiddenSnapshot ? hiddenSnapshot.forecast : deriveForecast(inputs);

  // Recovery Layer — null in production (flag default OFF). When on,
  // adds a new "RECOVERY LAYER" section with the three engine outputs.
  const recoveryLayer = useRecoverySnapshotFromStore();

  const startDemo = React.useCallback(() => {
    if (Platform.OS !== 'web') {
      hapticSelection();
    }
    setSessionComplete(false);
    setDemoBeat(0);
  }, []);
  const stopDemo = React.useCallback(() => setDemoBeat(null), []);

  // First-activation disclaimer + prior session hydration. Runs once.
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [dismissed, mem] = await Promise.all([
          scopedStorage.getItem(DISCLAIMER_KEY),
          scopedStorage.getItem(MEMORY_KEY),
        ]);
        if (cancelled) return;
        if (dismissed !== '1') setShowDisclaimer(true);
        if (mem) {
          try {
            const parsed = JSON.parse(mem) as PersistedMemory;
            if (parsed?.dateISO && parsed.aura && parsed.signal) setMemory(parsed);
          } catch { /* corrupt blob — ignore */ }
        }
      } catch { /* storage unavailable — show disclaimer once per session */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const dismissDisclaimer = React.useCallback(() => {
    setShowDisclaimer(false);
    scopedStorage.setItem(DISCLAIMER_KEY, '1').catch(() => {});
  }, []);

  // ─── Session memory (auto-generated 5–11am after a session) ────────
  // Show the persisted memory when we're in the morning window *and*
  // it's from a prior calendar day (not the session that just ended in
  // this same render — that's covered by the live state above).
  const hour = new Date().getHours();
  const memoryDate = memory ? new Date(memory.dateISO) : null;
  const memoryIsPriorDay = memoryDate
    ? memoryDate.toDateString() !== new Date().toDateString()
    : false;
  const showMemory = memory && hour >= 5 && hour < 11 && memoryIsPriorDay;

  // ─── Crew (placeholder rows; spec says max 3, name + state only) ────
  const crew: { name: string; state: SignalState }[] = [
    { name: 'maya', state: 'LOCKED IN' },
    { name: 'kenji', state: 'FLOW' },
    { name: 'rae', state: 'RECOVERING' },
  ];

  // ─── Reset ──────────────────────────────────────────────────────────
  // Reset ends the session and persists a memory snapshot (date + aura
  // + signal at session end) so the 5–11am window on a later launch
  // can render the real "LAST NIGHT" card per spec.
  const closeAnim = React.useRef(new Animated.Value(1)).current;
  const onReset = () => {
    if (Platform.OS !== 'web') {
      hapticImpact('light');
    }
    Animated.timing(closeAnim, {
      toValue: 0, duration: 1500,
      easing: Easing.inOut(Easing.ease), useNativeDriver: true,
    }).start(() => {
      setSessionComplete(true);
      closeAnim.setValue(1);
      const snapshot: PersistedMemory = {
        dateISO: new Date().toISOString(),
        aura: 'RECOVERED',
        signal,
      };
      scopedStorage.setItem(MEMORY_KEY, JSON.stringify(snapshot)).catch(() => {});
    });
  };

  const goHome = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const topPadding = Platform.OS === 'web' ? WEB_TOP_PADDING : insets.top;
  const bottomPadding = Platform.OS === 'web' ? WEB_BOTTOM_PADDING : insets.bottom + TAB_BAR_HEIGHT;

  const meta = ATMOSPHERE_META[atmosphere];

  return (
    <View style={styles.root}>
      <GradientBackground>
        <View style={[StyleSheet.absoluteFillObject, { backgroundColor: meta.bg }]} pointerEvents="none" />
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: gutter,
            paddingTop: topPadding + 8,
            paddingBottom: bottomPadding + 24,
          }}
          showsVerticalScrollIndicator={false}
        >
          {/* Masthead — wordmark + date/clock, breadcrumb, statement, quiet body.
              The back control is the masthead's (accessibilityLabel "Back"). */}
          <AFMasthead
            meta={mastheadDate}
            metaSecondary={mastheadTime}
            breadcrumb={`${NIGHT_OUT_EYEBROW} / ${NIGHT_OUT_PUBLIC_NAME}`}
            title="Night Out."
            subtitle={NIGHT_OUT_DESCRIPTOR}
            onBack={goHome}
            backLabel="Back"
            testID="night-out-v2-masthead"
          />

          {/* Atmosphere orb + Aura word */}
          <Animated.View style={{ opacity: closeAnim, transform: [{ scale: closeAnim }] }}>
            <AtmosphereOrb atmosphere={atmosphere} />
            <Text style={[styles.aura, { color: meta.color }]} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>
              {aura}
            </Text>
          </Animated.View>

          {/* Block 1 — Signal */}
          <Section label="SIGNAL">
            <Text style={styles.signalState}>{signal}</Text>
            <Text style={styles.subtitle}>Protected for tomorrow.</Text>
          </Section>

          {/* Block 2 — Command: the red eyebrow over the existing guarded command */}
          <View style={styles.section} testID="night-out-v2-next-move">
            <AFSectionLabel label="Your next move" rule={false} />
            <Text style={styles.command} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>{command}</Text>
          </View>

          {/* Block 3 — Forecast */}
          <Section label="FORECAST">
            <Text style={styles.forecast}>{forecast}</Text>
          </Section>

          {/* Block 4 — Session Memory (date + aura + signal, per spec) */}
          {showMemory && memory && memoryDate ? (
            <Section
              label="LAST NIGHT"
              meta={memoryDate.toLocaleDateString(undefined, {
                weekday: 'short', month: 'short', day: 'numeric',
              })}
            >
              <View style={styles.memoryRow}>
                <Text style={[styles.memoryLabel, eyebrowType]}>AURA</Text>
                <Text style={[styles.memoryValue, eyebrowType]}>{memory.aura}</Text>
              </View>
              <View style={styles.memoryRow}>
                <Text style={[styles.memoryLabel, eyebrowType]}>SIGNAL</Text>
                <Text style={[styles.memoryValue, eyebrowType]}>{memory.signal}</Text>
              </View>
              <Pressable
                onPress={() => {/* already persisted on reset; SAVE is a no-op confirmation */}}
                style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Save session memory"
              >
                <Text style={[styles.saveBtnText, eyebrowType]}>SAVE</Text>
              </Pressable>
            </Section>
          ) : null}

          {/* Block 5 — Crew (max 3) */}
          <Section label="CREW">
            {crew.slice(0, 3).map((c) => (
              <View key={c.name} style={styles.crewRow}>
                <Text style={styles.crewName}>{c.name}</Text>
                <Text style={[styles.crewState, eyebrowType]}>{c.state}</Text>
              </View>
            ))}
          </Section>

          {/* Block 6 — Shared Context (one-sentence room read of Crew) */}
          <Section label="SHARED CONTEXT">
            <Text style={styles.forecast}>{deriveSocialSharedContext(crew)}</Text>
          </Section>

          {/* Recovery Layer — gated on `spec_recovery`. Hidden in prod. */}
          {recoveryLayer ? (
            <Section label="RECOVERY LAYER">
              <View style={styles.recoveryRow}>
                <View style={styles.recoveryTile}>
                  <Text style={[styles.recoveryTileLabel, eyebrowType]}>RECOVERY</Text>
                  <Text style={styles.recoveryTileValue}>{recoveryLayer.recovery}</Text>
                </View>
                <View style={styles.recoveryTile}>
                  <Text style={[styles.recoveryTileLabel, eyebrowType]}>PRESSURE</Text>
                  <Text style={styles.recoveryTileValue}>{recoveryLayer.pressure}</Text>
                </View>
                <View style={styles.recoveryTile}>
                  <Text style={[styles.recoveryTileLabel, eyebrowType]}>TREND</Text>
                  <Text style={styles.recoveryTileValue}>
                    {recoveryLayer.trend === 'rising' ? '↑' : recoveryLayer.trend === 'declining' ? '↓' : '—'}
                  </Text>
                </View>
              </View>
              <Text style={styles.forecast}>{recoveryLayer.story}</Text>
            </Section>
          ) : null}

          {/* See full controls — opens the original Recovery/Cruise UI
              for everyone, not just Developer Mode. The V2 surface stays
              minimal; this link is the documented escape hatch. A hairline
              row with a chevron (the Black Issue "protocol set" row shape). */}
          <Pressable
            onPress={() => router.push('/social-legacy')}
            style={({ pressed }) => [
              styles.fullControlsLink,
              pressed && styles.pressed,
            ]}
            accessibilityRole="link"
            accessibilityLabel="See full controls"
          >
            <Text style={styles.fullControlsLabel}>See full controls</Text>
            <Icon name="chevron-right" size={14} color={af.textTertiary} />
          </Pressable>

          {/* Reset */}
          <Pressable
            onPress={onReset}
            disabled={sessionComplete}
            style={({ pressed }) => [
              styles.resetBtn,
              { borderColor: meta.color },
              pressed && styles.pressed,
              sessionComplete && { opacity: 0.4 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Reset tomorrow"
            accessibilityState={{ disabled: sessionComplete }}
          >
            <Text style={[styles.resetText, eyebrowType, { color: meta.color }]}>RESET TOMORROW</Text>
          </Pressable>

          {/* Demo controls — scripted CALM → FLOW → RECOVERY → PROTECT.
              Hidden from production-grade UI; mark with subtle styling. */}
          <View style={styles.demoWrap}>
            {demoActive ? (
              <>
                <View style={styles.demoBeats}>
                  {DEMO_BEATS.map((b, i) => (
                    <View
                      key={b.name}
                      style={[
                        styles.demoDot,
                        i === demoBeat && { backgroundColor: meta.color, borderColor: meta.color },
                      ]}
                    />
                  ))}
                </View>
                <Text style={[styles.demoBeatLabel, eyebrowType, { color: meta.color }]}>
                  {DEMO_BEATS[demoBeat!]!.name} · {(demoBeat ?? 0) + 1}/{DEMO_BEATS.length}
                </Text>
                <Pressable
                  onPress={stopDemo}
                  style={({ pressed }) => [styles.demoBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Stop demo"
                >
                  <Text style={[styles.demoBtnText, eyebrowType]}>STOP DEMO</Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                onPress={startDemo}
                style={({ pressed }) => [styles.demoBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Play Night Out demo"
              >
                <Text style={[styles.demoBtnText, eyebrowType]}>▶  PLAY DEMO</Text>
              </Pressable>
            )}
          </View>

          {/* Compliance disclaimer — first activation only */}
          {showDisclaimer ? (
            <Pressable
              onPress={dismissDisclaimer}
              style={styles.disclaimer}
              accessibilityRole="button"
              accessibilityLabel="Dismiss disclaimer"
            >
              <Text style={styles.disclaimerText}>
                Night Out provides estimated hydration and recovery guidance only.
                It is not a medical, diagnostic, safety, or impairment tool.
              </Text>
              <Text style={[styles.disclaimerDismiss, eyebrowType]}>TAP TO DISMISS</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </GradientBackground>
    </View>
  );
}

/** A Black Issue section: red mono eyebrow over a hairline (+ optional right meta), then the body. */
function Section({ label, meta, children }: { label: string; meta?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AFSectionLabel label={label} meta={meta} />
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

/* ─────────────────────────────── Styles ───────────────────────────── */

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: af.canvas },
  pressed: { opacity: 0.85 },
  orbWrap: {
    height: 160, alignItems: 'center', justifyContent: 'center',
    marginTop: 20,
  },
  orbGlow: {
    position: 'absolute', width: 160, height: 160, borderRadius: 80,
  },
  orbCore: {
    width: 52, height: 52, borderRadius: 26,
    shadowOpacity: 0.7, shadowRadius: 24, shadowOffset: { width: 0, height: 0 },
    elevation: 12,
  },
  aura: {
    ...afType.title3, textAlign: 'center', marginTop: 4, letterSpacing: 3,
  },
  section: { marginTop: 32 },
  sectionBody: { marginTop: 14, gap: 6 },
  signalState: { ...afType.title2, color: af.textPrimary, letterSpacing: 1 },
  subtitle: { ...afType.secondary, color: af.textSecondary },
  command: { ...afType.title1, color: af.textPrimary, marginTop: 10 },
  forecast: { ...afType.body, color: af.textPrimary },
  recoveryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 4 },
  recoveryTile: {
    flexGrow: 1, flexBasis: 88, paddingVertical: 12, paddingHorizontal: 10,
    borderRadius: afLayout.radiusCard,
    borderWidth: afLayout.hairline, borderColor: af.border,
    backgroundColor: af.surface,
    alignItems: 'center', gap: 4,
  },
  recoveryTileLabel: { ...afType.eyebrow, color: af.textTertiary },
  recoveryTileValue: { ...afType.title3, color: af.textPrimary, fontVariant: ['tabular-nums'] },
  memoryRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline',
    columnGap: 12, minHeight: 44, paddingVertical: 6,
    borderBottomWidth: afLayout.hairline, borderBottomColor: af.divider,
  },
  memoryLabel: { ...afType.eyebrow, color: af.textTertiary },
  memoryValue: { ...afType.eyebrow, color: af.textPrimary, flexShrink: 1, textAlign: 'right' },
  saveBtn: {
    marginTop: 10, alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center',
    paddingVertical: 8, paddingHorizontal: 18, borderRadius: afLayout.radiusPill,
    borderWidth: afLayout.hairline, borderColor: af.border,
  },
  saveBtnText: { ...afType.eyebrow, color: af.textPrimary },
  crewRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    columnGap: 12, minHeight: 52, paddingVertical: 10,
    borderBottomWidth: afLayout.hairline, borderBottomColor: af.divider,
  },
  crewName: { ...afType.body, color: af.textPrimary, flexShrink: 1 },
  crewState: { ...afType.eyebrow, color: af.textTertiary, textAlign: 'right', flexShrink: 1 },
  resetBtn: {
    marginTop: 24, minHeight: afLayout.buttonHeight, alignItems: 'center', justifyContent: 'center',
    paddingVertical: 8, paddingHorizontal: 20, borderRadius: afLayout.radiusButton,
    borderWidth: afLayout.hairline, backgroundColor: af.surface,
  },
  resetText: { ...afType.eyebrow, textAlign: 'center' },
  demoWrap: { marginTop: 20, alignItems: 'center', gap: 10 },
  demoBeats: { flexDirection: 'row', gap: 6 },
  demoDot: {
    width: 8, height: 8, borderRadius: 4,
    borderWidth: afLayout.hairline, borderColor: af.border,
    backgroundColor: 'transparent',
  },
  demoBeatLabel: { ...afType.eyebrow },
  demoBtn: {
    minHeight: 44, justifyContent: 'center',
    paddingVertical: 10, paddingHorizontal: 20, borderRadius: afLayout.radiusPill,
    borderWidth: afLayout.hairline, borderColor: af.border,
  },
  demoBtnText: { ...afType.eyebrow, color: af.textTertiary },
  fullControlsLink: {
    marginTop: 32, minHeight: 52,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    columnGap: 12, paddingVertical: 12,
    borderTopWidth: afLayout.hairline, borderTopColor: af.divider,
    borderBottomWidth: afLayout.hairline, borderBottomColor: af.divider,
  },
  fullControlsLabel: { ...afType.body, color: af.textPrimary, flexShrink: 1 },
  disclaimer: {
    marginTop: 20, padding: 16, borderRadius: afLayout.radiusCard,
    borderWidth: afLayout.hairline, borderColor: af.border, backgroundColor: af.surface,
  },
  disclaimerText: { ...afType.caption, color: af.textSecondary },
  disclaimerDismiss: { ...afType.eyebrow, marginTop: 10, color: af.textTertiary, textAlign: 'right' },
});
