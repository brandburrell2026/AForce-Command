/**
 * sweatKit — S2-9b: the Sweat calculator's private shadow-kit, retired into a
 * real kit file (the profileKit/scanKit pattern; deferred from S2-9 #829).
 *
 * ONE-WAY RULE: the screen imports from this kit; this kit must never import
 * from the screen or from sweatResultKit (pinned by `sweatKitS29b.test.ts`).
 *
 * Byte-moved: the stylesheet, the live-loss snapshot, and the form
 * primitives. The one deliberate transform in the move: hand-written
 * 'Inter_*' family string literals become Typography.fonts.* tokens — the
 * token VALUES are those exact strings, so rendered output is unchanged
 * (S2-4/S2-8b precedent).
 *
 * 2026-11-30: the sheet moved to the Founder demo v7.1 register (design of
 * record) — type comes from the afType roles, selection is the warm-white
 * fill, and a status colour is one small dot. Look only: no copy, values or
 * interaction contracts changed.
 */
/**
 * Sweat Calculator Screen — AForce OS.
 *
 * Three input modes share one results pane:
 *   QUICK     — pre/post weight + duration + (optional) fluid intake.
 *   PRECISION — full ACSM protocol: + urine, sport, climate, sodium tier.
 *   ESTIMATE  — no scale: weight, height, sport, intensity, climate.
 *
 * Outputs sweat rate, hydration deficit %, sodium loss, and a
 * personalized AForce prescription (sticks + water for the next 4h
 * recovery window plus per-hour intake target for similar sessions).
 *
 * Computation is delegated entirely to services/sweatRateEngine.ts —
 * this screen only renders inputs, results, and citations.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  TextInput,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, router as globalRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/Icon';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Polygon, Stop } from 'react-native-svg';

import { GradientBackground } from '@/components/GradientBackground';
import { HeightField, WeightField } from '@/components/bodyModel';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { AdaptiveScreenWrapper } from '@/components/AdaptiveScreenWrapper';
import { af, afLayout, afSwitch, afType, withAlpha, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme';
import { AFDisclosureSheet, AFListRow } from '@/components/ui';
import { Typography } from '@/theme/typography';
import {
  AFORCE_SODIUM_PER_UNIT_MG,
  computeSweatSession,
  DEFICIT_BANDS,
  SODIUM_BANDS,
} from '@/services/sweatRateEngine';
import { SWEAT_SPORTS } from '@/data/sweatSports';
import {
  pickRecoveryProtocol,
  type RecoveryProtocolPlan,
} from '@/services/recoveryProtocolService';
import {
  useActionsSlice,
  useInventorySlice,
  useProfileIdentitySlice,
  useUnitPreferencesSlice,
  useUserSlice,
} from '@/store/slices';
import { deriveSweatLoss, qualifySweatLossEstimate } from '@/services/biometricIntelligence';
import {
  getCurrentCityClimate,
  getCurrentCityClimateSync,
  type CityClimate,
} from '@/services/cityClimateService';
import type {
  EstimateInputs,
  PrecisionInputs,
  QuickInputs,
  SodiumProfile,
  SweatInputMode,
  SweatSession,
} from '@/types/sweat';
import type { ProfileIdentity } from '@/utils/profileIdentity';

// ── Live Sweat Loss snapshot ─────────────────────────────────────────
// Mirrors what the home Sweat tile used to surface in its detail sheet
// — projected fluid loss, sodium, efficiency, intensity — so the user
// lands on the calculator with the live read already in view.
export function SweatLossSnapshot() {
  const { t } = useTranslation();
  const user = useUserSlice();
  const profileIdentity = useProfileIdentitySlice();
  const snap = React.useMemo(() => deriveSweatLoss(user), [user]);
  // S2-14b — the S1-2 qualifier decides how this card may present itself:
  // 'ok' -> LIVE, 'limited' -> EST., 'unavailable' -> honest needs-input
  // state with no numbers. An unqualified value can never be labeled LIVE.
  const qualification = React.useMemo(
    () => qualifySweatLossEstimate(snap, profileIdentity.bodyWeightLbs),
    [snap, profileIdentity.bodyWeightLbs],
  );

  if (qualification.status === 'unavailable') {
    return (
      <View style={styles.snapshotCard}>
        <View style={styles.snapshotHeaderRow}>
          <Text style={styles.snapshotEyebrow}>{t('sweat.v2.snap_eyebrow_unqualified')}</Text>
        </View>
        <View
          style={styles.snapshotHeroRow}
          accessible
          accessibilityLabel={t('sweat.v2.snap_unavailable_body')}
        >
          <Text style={styles.snapshotHero}>{'\u2014'}</Text>
        </View>
        <Text style={styles.snapshotHint}>{t('sweat.v2.snap_unavailable_body')}</Text>
      </View>
    );
  }

  const accent =
    snap.efficiencyPct >= 100 ? af.green
    : snap.efficiencyPct >= 60 ? af.cyan
    : af.amber;

  const intensityLabel =
    snap.intensity.charAt(0).toUpperCase() + snap.intensity.slice(1);

  return (
    <View style={styles.snapshotCard}>
      <View style={styles.snapshotHeaderRow}>
        <View
          style={[styles.statusDot, { backgroundColor: accent }]}
          aria-hidden
          importantForAccessibility="no"
        />
        <Text style={styles.snapshotEyebrow}>
          {qualification.status === 'ok' ? t('sweat.v2.snap_eyebrow') : t('sweat.v2.snap_eyebrow_unqualified')}
        </Text>
        {qualification.status !== 'ok' || snap.confidence === 'low' ? (
          <Text style={styles.snapshotConfidence}>{t('sweat.v2.snap_est')}</Text>
        ) : null}
      </View>
      <View
        style={styles.snapshotHeroRow}
        accessible
        accessibilityLabel={`${snap.fluidLossOz} ${t('sweat.v2.snap_oz_projected')}`}
      >
        <Text style={styles.snapshotHero} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>{snap.fluidLossOz}</Text>
        <Text style={styles.snapshotHeroUnit}>{t('sweat.v2.snap_oz_projected')}</Text>
      </View>
      <View style={styles.snapshotMetricsRow}>
        <View
          style={styles.snapshotMetric}
          accessible
          accessibilityLabel={`${t('sweat.v2.snap_sodium')} ${t('sweat.v2.unit_mg', { value: snap.sodiumLossMg })}`}
        >
          <Text style={styles.snapshotMetricLabel} numberOfLines={1}>{t('sweat.v2.snap_sodium')}</Text>
          <Text
            style={styles.snapshotMetricValue}
            numberOfLines={1}
            maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}
          >
            {t('sweat.v2.unit_mg', { value: snap.sodiumLossMg })}
          </Text>
        </View>
        <View style={styles.snapshotMetricDivider} />
        <View
          style={styles.snapshotMetric}
          accessible
          accessibilityLabel={`${t('sweat.v2.snap_efficiency')} ${t('sweat.v2.unit_pct', { value: snap.efficiencyPct })}`}
        >
          <Text style={styles.snapshotMetricLabel} numberOfLines={1}>{t('sweat.v2.snap_efficiency')}</Text>
          <Text
            style={styles.snapshotMetricValue}
            numberOfLines={1}
            maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}
          >
            {t('sweat.v2.unit_pct', { value: snap.efficiencyPct })}
          </Text>
        </View>
        <View style={styles.snapshotMetricDivider} />
        <View
          style={styles.snapshotMetric}
          accessible
          accessibilityLabel={`${t('sweat.v2.snap_intensity')} ${intensityLabel}`}
        >
          <Text style={styles.snapshotMetricLabel} numberOfLines={1}>{t('sweat.v2.snap_intensity')}</Text>
          <Text
            style={styles.snapshotMetricValue}
            numberOfLines={1}
            maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}
          >
            {intensityLabel}
          </Text>
        </View>
      </View>
      <Text style={styles.snapshotHint}>{t('sweat.v2.snap_hint')}</Text>
    </View>
  );
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

export function num(s: string): number {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export function ModeSegment({
  mode,
  onChange,
}: {
  mode: SweatInputMode;
  onChange: (m: SweatInputMode) => void;
}) {
  const { t } = useTranslation();
  const items: { id: SweatInputMode; label: string }[] = [
    { id: 'quick', label: t('sweat.v2.mode_quick') },
    { id: 'precision', label: t('sweat.v2.mode_precision') },
    { id: 'estimate', label: t('sweat.v2.mode_estimate') },
  ];
  return (
    <View style={styles.segment}>
      {items.map((it) => {
        const active = mode === it.id;
        return (
          <Pressable
            key={it.id}
            onPress={() => onChange(it.id)}
            hitSlop={8}
            style={[styles.segmentBtn, active && styles.segmentBtnActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Card({ children }: { children: React.ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export function SubLabel({ children }: { children: React.ReactNode }) {
  return <Text style={styles.subLabel}>{children}</Text>;
}

export function Helper({ children }: { children: React.ReactNode }) {
  return <Text style={styles.helper}>{children}</Text>;
}

export function Divider() {
  return <View style={styles.divider} />;
}

export function NumberRow({
  label,
  suffix,
  value,
  onChange,
}: {
  label: string;
  suffix: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.numberRow}>
      <Text style={styles.numberLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.numberInputWrap}>
        <TextInput
          style={styles.numberInput}
          value={value}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          inputMode="decimal"
          placeholder={t('sweat.v2.number_placeholder')}
          placeholderTextColor={af.textTertiary}
          accessibilityLabel={label}
        />
        <Text style={styles.numberSuffix}>{suffix}</Text>
      </View>
    </View>
  );
}

export function SportPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {SWEAT_SPORTS.map((s) => {
        const active = s.id === value;
        return (
          <Pressable
            key={s.id}
            onPress={() => onChange(s.id)}
            style={[styles.chip, active && styles.chipActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>
              {s.emoji}  {s.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SodiumPicker({
  value,
  onChange,
}: {
  value: SodiumProfile;
  onChange: (v: SodiumProfile) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: 6 }}>
      {SODIUM_BANDS.map((b) => {
        const active = b.id === value;
        return (
          <Pressable
            key={b.id}
            onPress={() => onChange(b.id)}
            style={[styles.sodiumRow, active && styles.sodiumRowActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <View style={[styles.sodiumDot, active && styles.sodiumDotActive]}>
              <View style={[styles.sodiumDotInner, active && styles.sodiumDotInnerActive]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sodiumLabel}>{b.label}</Text>
              <Text style={styles.sodiumDesc}>
                {t('sweat.v2.sodium_band_desc', { mg: b.mgPerLiter, desc: b.description })}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function IntensityPicker({
  value,
  onChange,
}: {
  value: 1 | 2 | 3 | 4 | 5;
  onChange: (v: 1 | 2 | 3 | 4 | 5) => void;
}) {
  const { t } = useTranslation();
  const labels = [
    t('sweat.v2.intensity_light'),
    t('sweat.v2.intensity_easy'),
    t('sweat.v2.intensity_moderate'),
    t('sweat.v2.intensity_hard'),
    t('sweat.v2.intensity_max'),
  ];
  return (
    <View style={styles.intensityRow}>
      {[1, 2, 3, 4, 5].map((n) => {
        const active = value === n;
        return (
          <Pressable
            key={n}
            onPress={() => onChange(n as 1 | 2 | 3 | 4 | 5)}
            style={[styles.intensityBtn, active && styles.intensityBtnActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.intensityNum, active && styles.intensityNumActive]}>{n}</Text>
            <Text style={[styles.intensityLabel, active && styles.intensityLabelActive]}>
              {labels[n - 1]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function ToggleRow({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {hint && <Text style={styles.toggleHint}>{hint}</Text>}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        accessibilityHint={hint}
        {...afSwitch}
      />
    </View>
  );
}

export function ClimateLine({ climate, ambientTempC }: { climate: CityClimate; ambientTempC: number }) {
  const { t } = useTranslation();
  return (
    <View style={styles.climateLine}>
      <Icon name="sun" size={12} color={af.textTertiary} />
      <Text style={styles.climateText}>
        {t('sweat.v2.climate_line', {
          city: climate.city,
          tempF: Math.round(climate.tempF),
          tempC: ambientTempC,
          humidity: climate.humidityPct,
        })}
      </Text>
    </View>
  );
}

/* ─── The one Sweat stylesheet — Founder demo v7.1 register ────────────────
 * docs/visual-parity/v7-1: panel cards (radius 22, one hairline), mono
 * furniture labels, Inter 600 statements, light numerals, warm-white
 * selection. A status colour appears only as one small dot; nothing else on
 * this surface is tinted. Values and interaction contracts stay in
 * SweatCalculatorScreenV2 / the calculation engine.
 */
const label = { ...afType.eyebrow, color: af.textTertiary, textTransform: 'uppercase' } as const;
const panel = {
  backgroundColor: af.surface,
  borderRadius: afLayout.radiusPanel,
  borderWidth: afLayout.hairline,
  borderColor: af.border,
  paddingVertical: 16,
  paddingHorizontal: 18,
} as const;
const note = { ...afType.caption, color: af.textSecondary } as const;
const statement = { fontFamily: Typography.fonts.semibold, color: af.textPrimary } as const;

export const styles = StyleSheet.create({
  qualBlockedCard: { ...panel, gap: 8 },
  qualBlockedTitle: { ...afType.bodyStrong, color: af.textPrimary },
  qualBlockedBody: { ...afType.secondary, color: af.textSecondary },
  qualLimitedNote: {
    ...note,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    overflow: 'hidden',
  },

  root: { flex: 1, backgroundColor: af.canvas },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, gap: afLayout.cardGap },

  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  backBtn: {
    width: afLayout.controlMinHeight,
    height: afLayout.controlMinHeight,
    borderRadius: afLayout.controlMinHeight / 2,
    backgroundColor: af.surface,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { ...label },
  title: { ...statement, fontSize: 32, lineHeight: 38, letterSpacing: -1 },
  subhead: { ...afType.secondary, color: af.textSecondary },

  snapshotCard: { ...panel, gap: 12 },
  snapshotHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  snapshotEyebrow: { ...label, flex: 1 },
  snapshotConfidence: { ...afType.micro, color: af.textTertiary },
  snapshotHeroRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  snapshotHero: {
    ...afType.displayScore,
    fontSize: 56,
    lineHeight: 62,
    letterSpacing: -2,
    color: af.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  snapshotHeroUnit: { ...afType.caption, color: af.textSecondary },
  snapshotMetricsRow: { flexDirection: 'row', alignItems: 'center' },
  snapshotMetric: { flex: 1, gap: 4 },
  snapshotMetricDivider: {
    width: afLayout.hairline,
    alignSelf: 'stretch',
    backgroundColor: af.divider,
    marginHorizontal: 10,
  },
  snapshotMetricLabel: { ...afType.micro, color: af.textTertiary },
  snapshotMetricValue: { ...statement, fontSize: 15, lineHeight: 20 },
  snapshotHint: { ...note },

  // v7.1 track: 4pt inset, the selected segment is a warm-white fill.
  segment: {
    flexDirection: 'row',
    backgroundColor: af.surface,
    borderRadius: afLayout.radiusTrack,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: afLayout.radiusTrack - 4,
  },
  segmentBtnActive: { backgroundColor: af.primaryFill },
  segmentText: { fontFamily: Typography.fonts.medium, fontSize: 14, lineHeight: 18, color: af.textSecondary },
  segmentTextActive: { color: af.onPrimaryFill },

  card: { ...panel, gap: 10 },
  sectionTitle: { ...label, marginBottom: 2 },
  subLabel: { ...label, marginTop: 2, marginBottom: 6 },
  helper: { ...note, marginTop: 4 },
  divider: { height: afLayout.hairline, backgroundColor: af.divider, marginVertical: 6 },

  numberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: afLayout.controlMinHeight },
  numberLabel: { fontFamily: Typography.fonts.medium, fontSize: 15, lineHeight: 21, color: af.textPrimary, flex: 1 },
  numberInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: af.canvas,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 40,
    width: 124,
  },
  numberInput: {
    ...statement,
    fontSize: 16,
    flex: 1,
    textAlign: 'right',
    paddingVertical: 0,
    minWidth: 0,
    fontVariant: ['tabular-nums'],
  },
  numberSuffix: { ...afType.micro, color: af.textTertiary, marginLeft: 8, letterSpacing: 0.6 },

  chipRow: { gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: afLayout.radiusPill,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
  },
  chipActive: { backgroundColor: af.primaryFill, borderColor: af.primaryFill },
  chipText: { fontFamily: Typography.fonts.medium, fontSize: 13, lineHeight: 18, color: af.textSecondary },
  chipTextActive: { color: af.onPrimaryFill },

  sodiumRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: afLayout.radiusTile,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    alignItems: 'flex-start',
  },
  sodiumRowActive: { borderColor: af.textPrimary },
  sodiumDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: af.textTertiary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  sodiumDotActive: { borderColor: af.textPrimary },
  sodiumDotInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'transparent' },
  sodiumDotInnerActive: { backgroundColor: af.textPrimary },
  sodiumLabel: { ...statement, fontSize: 15, lineHeight: 21 },
  sodiumDesc: { ...note, marginTop: 2 },

  intensityRow: { flexDirection: 'row', gap: 6 },
  intensityBtn: {
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    alignItems: 'center',
  },
  intensityBtnActive: { backgroundColor: af.primaryFill, borderColor: af.primaryFill },
  intensityNum: { ...statement, fontSize: 17, lineHeight: 22, color: af.textSecondary },
  intensityNumActive: { color: af.onPrimaryFill },
  intensityLabel: { fontFamily: Typography.fonts.medium, fontSize: 10, lineHeight: 13, color: af.textTertiary, marginTop: 2 },
  intensityLabelActive: { color: af.onPrimaryFillMuted },

  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: afLayout.controlMinHeight },
  toggleLabel: { fontFamily: Typography.fonts.medium, fontSize: 15, lineHeight: 21, color: af.textPrimary },
  toggleHint: { ...note, marginTop: 2 },

  climateLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  climateText: { ...note },

  // v7.1 pill: warm white, 52 high, radius 26.
  calcBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: af.primaryFill,
    minHeight: afLayout.buttonHeight,
    borderRadius: afLayout.radiusButton,
    marginTop: 4,
    // Kill the browser :focus-visible ring on web preview — the
    // Pressable's white surface is high-contrast enough to stand on
    // its own, so the bright blue outline that RN-Web inherits from
    // the UA stylesheet is off-system. Same pattern as PlainTabButton
    // in app/(tabs)/_layout.tsx. RN native ignores unknown style keys
    // at runtime — these are no-ops off-web.
    ...(Platform.OS === 'web'
      ? ({
          outlineWidth: 0,
          outlineStyle: 'none',
          outlineColor: 'transparent',
          boxShadow: 'none',
          cursor: 'pointer',
        } as Record<string, unknown>)
      : {}),
  },
  calcBtnText: { fontFamily: Typography.fonts.semibold, fontSize: 16, lineHeight: 20, letterSpacing: -0.16, color: af.onPrimaryFill },
  calcBtnDisabled: { backgroundColor: af.surface, borderWidth: afLayout.hairline, borderColor: af.border },
  calcBtnTextDisabled: { color: af.textTertiary },

  errorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: af.surface,
    borderWidth: afLayout.hairline,
    borderColor: af.red,
  },
  errorText: { ...afType.caption, color: af.textPrimary, flex: 1 },

  resultsWrap: { gap: afLayout.cardGap, marginTop: 4 },

  heroCard: { ...panel },
  heroEyebrow: { ...label },
  heroNumbers: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 8 },
  heroBig: {
    ...afType.displayScore,
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: -2,
    color: af.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  heroUnitTop: { ...statement, fontSize: 18, lineHeight: 22 },
  heroUnitBottom: { ...note, marginTop: 2, marginBottom: 6 },
  heroSub: { ...note, marginTop: 10 },
  heroSubBold: { ...statement },
  estimatedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    marginTop: 12,
  },
  estimatedBadgeText: { ...afType.micro, color: af.textSecondary, letterSpacing: 0.9, flexShrink: 1 },
  intentionalSodiumLine: {
    ...note,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: afLayout.hairline,
    borderTopColor: af.divider,
  },

  // E2 — Sodium Gap Protocol (Celtic sea salt)
  sodiumGapCard: { ...panel, gap: 10, marginBottom: afLayout.cardGap },
  sodiumGapEyebrow: { ...label },
  sodiumGapRows: { gap: 8, paddingVertical: 6 },
  sodiumGapRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  sodiumGapKey: { ...afType.secondary, color: af.textSecondary, flex: 1 },
  sodiumGapValue: { ...statement, fontSize: 15, lineHeight: 21, color: af.textSecondary, fontVariant: ['tabular-nums'] },
  sodiumGapValueAccent: { color: af.textPrimary },
  sodiumGapBody: { ...afType.secondary, color: af.textPrimary },
  sodiumGapNote: { ...note },

  // The deficit band reads as one small dot and its word — never a fill.
  bandCard: { ...panel, gap: 8 },
  bandHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bandPill: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bandPillText: { ...afType.eyebrow, color: af.textPrimary, textTransform: 'uppercase' },
  bandPct: { ...statement, fontSize: 28, lineHeight: 34 },
  bandMessage: { ...afType.secondary, color: af.textPrimary },
  bandReference: { ...note, marginTop: 4 },

  rxCard: { ...panel },
  rxEyebrow: { ...label },
  rxHeadline: { ...afType.bodyStrong, color: af.textPrimary, marginTop: 8 },
  rxGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  rxStat: { flexBasis: '47%', flexGrow: 1, paddingVertical: 12 },
  rxStatValue: { ...statement, fontSize: 22, lineHeight: 28 },
  rxStatUnit: { ...afType.caption, color: af.textTertiary },
  rxStatLabel: { ...afType.micro, color: af.textTertiary, marginTop: 4 },

  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  bulletDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: af.textTertiary, marginTop: 9 },
  bulletText: { ...afType.secondary, color: af.textSecondary, flex: 1 },

  auditCard: { ...panel },
  auditTitle: { ...label, marginBottom: 8 },
  auditRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    gap: 12,
  },
  auditKey: { ...afType.caption, color: af.textSecondary, flex: 1 },
  auditValue: { fontFamily: Typography.fonts.medium, fontSize: 13, lineHeight: 18, color: af.textPrimary, textAlign: 'right', flexShrink: 1 },

  citationToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: afLayout.controlMinHeight,
  },
  citationToggleText: { fontFamily: Typography.fonts.medium, fontSize: 14, lineHeight: 18, color: af.textSecondary, textDecorationLine: 'underline' },

  citationCard: { ...panel, gap: 12 },
  citationTitle: { ...label, marginBottom: 2 },
  citationBody: { ...note },
  citationBold: { color: af.textPrimary, fontFamily: Typography.fonts.bold },
  citationDisclaimer: {
    ...afType.caption,
    color: af.textTertiary,
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: afLayout.hairline,
    borderTopColor: af.divider,
  },

  // ── Sweat Intelligence v2 cards ───────────────────────────────────
  cardEyebrow: { ...label, marginBottom: 10 },

  // A — Performance Header extras
  perfMetaRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: afLayout.hairline,
    borderTopColor: af.divider,
  },
  perfMeta: { flex: 1 },
  perfMetaValue: { ...statement, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
  perfMetaLabel: { ...afType.micro, color: af.textTertiary, marginTop: 4, textTransform: 'uppercase' },

  // B — Recovery Intelligence
  intelCard: { ...panel, marginBottom: afLayout.cardGap },
  intelEyebrow: { ...label },
  intelHeadline: { ...statement, fontSize: 24, lineHeight: 30, letterSpacing: -0.6, marginTop: 10 },
  intelBody: { ...afType.secondary, color: af.textSecondary, marginTop: 8 },
  intelChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  intelChip: {
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: afLayout.radiusPill,
  },
  intelChipText: { fontFamily: Typography.fonts.medium, fontSize: 12, lineHeight: 16, color: af.textPrimary },

  // C — AForce System
  systemCard: { ...panel, marginBottom: afLayout.cardGap },
  systemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: afLayout.hairline,
    borderBottomColor: af.divider,
    gap: 12,
  },
  systemRowKey: { ...statement, fontSize: 15, lineHeight: 21, flexShrink: 0 },
  systemRowValue: { ...note, textAlign: 'right', flex: 1 },
  systemDivider: { height: 14 },
  systemSubhead: { ...label, marginBottom: 8 },
  ingredientRow: { paddingVertical: 6 },
  ingredientName: { ...statement, fontSize: 15, lineHeight: 21 },
  ingredientLine: { ...note, marginTop: 2 },

  // D — AI Recovery Decision
  aiCard: { ...panel },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  aiEyebrow: { ...label },
  aiHeadline: { ...statement, fontSize: 21, lineHeight: 27, letterSpacing: -0.35, marginBottom: 12 },
  aiBullets: { gap: 8 },

  // E — Recovery Protocol
  protocolCard: { ...panel },
  protocolRestock: {},
  protocolHeadline: { ...afType.bodyStrong, color: af.textPrimary },
  protocolReasoning: { ...note, marginTop: 12 },
  protocolSteps: { marginTop: 14, gap: 12 },
  protocolStep: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  protocolStepIdx: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  protocolStepIdxText: { ...afType.micro, fontSize: 11, lineHeight: 14, letterSpacing: 0, color: af.textPrimary },
  protocolStepLabel: { ...statement, fontSize: 15, lineHeight: 21 },
  protocolStepHint: { ...note, marginTop: 2 },
  restockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: af.primaryFill,
    minHeight: afLayout.buttonHeight,
    borderRadius: afLayout.radiusButton,
    marginTop: 16,
  },
  restockBtnText: { fontFamily: Typography.fonts.semibold, fontSize: 16, lineHeight: 20, letterSpacing: -0.16, color: af.onPrimaryFill },

  // F — Optional Support
  supportCard: { ...panel, marginBottom: afLayout.cardGap },
  supportRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  supportFooter: {
    ...note,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: afLayout.hairline,
    borderTopColor: af.divider,
  },
  supportIcon: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  supportLabel: { ...statement, fontSize: 15, lineHeight: 21 },
  supportHint: { ...note, marginTop: 2 },

  // G — Advanced Data
  advCard: { ...panel },
  advHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: afLayout.controlMinHeight,
  },
  advEyebrow: { ...label },

  // H — Comparison Table
  compareCard: { ...panel },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: afLayout.hairline,
    borderBottomColor: af.divider,
    gap: 8,
  },
  compareHead: { paddingTop: 4, paddingBottom: 8 },
  compareHeadText: { ...afType.micro, color: af.textTertiary, textTransform: 'uppercase' },
  compareRowYou: {
    backgroundColor: af.surfacePressed,
    borderRadius: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 0,
    marginVertical: 2,
  },
  compareCell: { fontFamily: Typography.fonts.regular, fontSize: 13, lineHeight: 18, color: af.textSecondary },
  compareCellBrand: { width: 98 },
  compareCellSodium: { width: 66 },
  compareCellProfile: { flex: 1 },
  compareYouText: { ...statement },
  youDot: {
    borderWidth: afLayout.hairline,
    borderColor: af.textTertiary,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
  },
  youDotText: { ...afType.micro, color: af.textPrimary, letterSpacing: 0.9 },
  compareCloser: {
    ...afType.bodyStrong,
    color: af.textPrimary,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: afLayout.hairline,
    borderTopColor: af.divider,
  },

  // I — Share Card hand-off (v7.1 photo-card shape, no photograph)
  shareCard: {
    backgroundColor: af.surface,
    borderRadius: afLayout.radiusHero,
    paddingVertical: 20,
    paddingHorizontal: 18,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    gap: 12,
  },
  shareTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shareEyebrow: { ...label, flex: 1 },
  shareHeadline: { ...statement, fontSize: 26, lineHeight: 31, letterSpacing: -0.7 },
  shareSub: { ...afType.secondary, color: af.textSecondary },
  shareFootRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, rowGap: 8, marginTop: 6 },
  shareCTA: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: afLayout.hairline,
    borderColor: withAlpha(af.textPrimary, 0.18),
  },
  shareCTAText: { fontFamily: Typography.fonts.semibold, fontSize: 14, lineHeight: 18, color: af.textPrimary },
  shareUrl: { ...afType.micro, color: af.textTertiary },
});
