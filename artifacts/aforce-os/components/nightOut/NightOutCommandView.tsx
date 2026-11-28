/**
 * NightOutCommandView (NO-c) — PURE PRESENTATIONAL component.
 *
 * Renders the Night Out command UI from an already-resolved view model + plain
 * callbacks. It reads NO store, NO flag, NO route, NO timer — so it can be
 * rendered in isolation by a non-shipping test harness WITHOUT bypassing the
 * production route guard (`app/night-out.tsx` remains the only authorized entry).
 * The container `screens/NightOutCommandScreen.tsx` resolves the model + wires
 * the store/timer/handlers and renders this component. Presentation only; it
 * cannot mutate score/session.
 *
 * Black Issue (PR 5, 2026-10-07): restyled in place to the Black Issue language
 * — AFMasthead, the HydroState arc, NOW as red eyebrow + bold statement + the one
 * red CTA ("+" flush right), NEXT / LATER as AFSectionLabel + hairline rows. Copy,
 * testIDs, accessibility labels and the structure the harness pins are unchanged.
 * AFSectionLabel is a deep import (the barrel is mocked to the arc alone in the
 * non-shipping harness). The head below mirrors AFMasthead token-for-token but is
 * local because AFMasthead -> Icon -> @expo/vector-icons cannot load in that
 * harness (a lock file that mocks neither); swap to <AFMasthead> and a real Icon
 * "+" the day the harness mocks '@/components/Icon' (as cruiseModeView.render does).
 * The Figma "TONIGHT" session facts and the
 * "PACE · 2 OF 4 ROUNDS" line have no source in the Water-First view model, so they
 * are not drawn (nothing is invented).
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { AFReadinessArc } from '@/components/ui';
import { AFSectionLabel } from '@/components/ui/AFSectionLabel';
import { useAFEyebrowType } from '@/hooks/useAFEyebrowType';
import { af, afType, afLayout, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme';
import type { NightOutCommandView as NightOutCommandViewModel } from '@/services/nightOut/commandPresentation';
import {
  NIGHT_OUT_PUBLIC_NAME,
  NIGHT_OUT_DESCRIPTOR,
  NIGHT_OUT_EYEBROW,
} from '@/services/nightOut/naming';

export interface NightOutCommandViewProps {
  view: NightOutCommandViewModel;
  reducedMotion: boolean;
  adjusting: boolean;
  approvedAdjustOz: readonly number[];
  selectedDoseOz?: number;
  onPrimary: () => void;
  onToggleAdjust: () => void;
  onAdjustPick: (oz: number) => void;
  onNotNow: () => void;
  /**
   * Masthead mono meta ("SAT · OCT 7") and its second line ("9:41 PM"), already
   * formatted by the caller from the clock. The view reads no clock (it stays
   * deterministic for the harness); absent → nothing renders on the right.
   */
  mastheadMeta?: string;
  mastheadMetaSecondary?: string;
}

export function NightOutCommandView({
  view,
  reducedMotion,
  adjusting,
  approvedAdjustOz,
  selectedDoseOz,
  onPrimary,
  onToggleAdjust,
  onAdjustPick,
  onNotNow,
  mastheadMeta,
  mastheadMetaSecondary,
}: NightOutCommandViewProps) {
  const eyebrowType = useAFEyebrowType();
  const { now, hero } = view;

  return (
    <View testID="night-out-command-view">
      <View style={styles.head} testID="night-out-masthead">
        <View style={styles.wordmarkRow}>
          <Text style={styles.wordmark} aria-hidden>AFORCE</Text>
          {(mastheadMeta || mastheadMetaSecondary) && (
            <View style={styles.metaGroup}>
              {mastheadMeta ? <Text style={[styles.meta, eyebrowType]}>{mastheadMeta.toUpperCase()}</Text> : null}
              {mastheadMetaSecondary ? (
                <Text style={[styles.meta, eyebrowType]}>{mastheadMetaSecondary.toUpperCase()}</Text>
              ) : null}
            </View>
          )}
        </View>
        <Text style={[styles.breadcrumb, eyebrowType]}>{`${NIGHT_OUT_EYEBROW} / ${NIGHT_OUT_PUBLIC_NAME}`}</Text>
        <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>
          Night Out.
        </Text>
        <Text style={styles.descriptor}>{NIGHT_OUT_DESCRIPTOR}</Text>
      </View>

      {/* HYDROSTATE hero — the only hero metric */}
      <View
        style={styles.heroWrap}
        accessible
        accessibilityLabel={`HydroState ${hero.score}, ${hero.stateLabel}`}
      >
        <AFReadinessArc score={hero.score} size={220} color={af.red} animate={!reducedMotion}>
          <Text style={styles.score} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>{hero.score}</Text>
          <Text style={[styles.stateLabel, eyebrowType]}>{hero.stateLabel}</Text>
        </AFReadinessArc>
        <Text style={styles.interpretation}>{hero.interpretation}</Text>
      </View>

      {/* NOW */}
      <View style={styles.section}>
        <AFSectionLabel label="NOW" />
      </View>
      <View style={styles.nowBlock} testID={`night-out-now-${view.mode}`}>
        {view.mode === 'no-command' ? (
          <Text style={styles.calm} testID="night-out-calm">{now.calmMessage}</Text>
        ) : view.mode === 'processing' ? (
          <Text style={styles.processing} testID="night-out-processing">{now.processingLabel}</Text>
        ) : (
          <>
            <Text style={[styles.commandTitle, eyebrowType]}>{now.title}</Text>
            <Text style={styles.commandBody} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>{now.instruction}</Text>
            <Text style={styles.window}>{now.windowLabel}</Text>
            {!!now.reason && <Text style={styles.reason}>{now.reason}</Text>}

            {/* Calm telemetry — confidence + freshness as TEXT (color-independent) */}
            <Text style={styles.telemetry} testID="night-out-telemetry">
              Command confidence: {now.confidenceLabel} · {now.freshnessLabel}
            </Text>

            {adjusting && (
              <View style={styles.adjustRow} testID="night-out-adjust-row">
                {approvedAdjustOz.map((oz) => {
                  const selected = selectedDoseOz === oz;
                  return (
                    <Pressable
                      key={oz}
                      onPress={() => onAdjustPick(oz)}
                      style={[styles.ozChip, selected && styles.ozChipSelected]}
                      accessibilityRole="button"
                      accessibilityLabel={`Set ${oz} ounces`}
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.ozChipText, selected && styles.ozChipTextSelected]}>{oz} oz</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* One dominant action — the Black Issue CTA: red fill, label left, "+" flush right */}
            <Pressable
              onPress={onPrimary}
              style={({ pressed }) => [styles.primaryCta, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={now.cta === 'START WATER' ? 'Start water' : 'Complete water'}
              testID="night-out-primary-cta"
            >
              <Text style={styles.primaryCtaText}>{now.cta}</Text>
              <Text
                style={styles.primaryCtaGlyph}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                +
              </Text>
            </Pressable>

            <View style={styles.secondaryRow}>
              {now.showAdjust && (
                <Pressable
                  onPress={onToggleAdjust}
                  style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Adjust amount"
                  testID="night-out-adjust"
                >
                  <Text style={styles.secondaryText}>Adjust</Text>
                </Pressable>
              )}
              {now.showNotNow && (
                <Pressable
                  onPress={onNotNow}
                  style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Not now"
                  testID="night-out-not-now"
                >
                  <Text style={styles.secondaryText}>Not now</Text>
                </Pressable>
              )}
            </View>
          </>
        )}
      </View>

      {/* NEXT */}
      <View style={styles.section}>
        <AFSectionLabel label="NEXT" />
      </View>
      <View style={styles.quietRow}>
        <Text style={styles.quietPrimary}>Update confirmed intake</Text>
        <Text style={styles.quietSub}>{view.next.reassessLabel} · only if something changes</Text>
      </View>

      {/* LATER */}
      <View style={styles.section}>
        <AFSectionLabel label="LATER" />
      </View>
      <View style={styles.quietRow}>
        <Text style={styles.quietPrimary}>{view.later.previewLabel}</Text>
        <Text style={styles.quietSub}>Subject to change</Text>
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  // Head — mirrors AFMasthead (see header note).
  head: { gap: 6 },
  wordmarkRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 18 },
  wordmark: { ...afType.bodyStrong, fontSize: 15, lineHeight: 20, letterSpacing: 0.4, color: af.redText },
  metaGroup: { alignItems: 'flex-end', gap: 4, flexShrink: 1 },
  meta: { ...afType.micro, color: af.textSecondary, textAlign: 'right' },
  breadcrumb: { ...afType.eyebrow, color: af.redText, marginBottom: 4 },
  title: { ...afType.title1, color: af.textPrimary },
  descriptor: { ...afType.secondary, color: af.textSecondary, marginTop: 2 },
  heroWrap: { alignItems: 'center', marginTop: 28, marginBottom: 4, gap: 12 },
  score: { ...afType.displayScore, color: af.textPrimary, fontVariant: ['tabular-nums'] },
  stateLabel: { ...afType.eyebrow, color: af.textSecondary, marginTop: 2 },
  interpretation: { ...afType.secondary, color: af.textSecondary, textAlign: 'center' },
  section: { marginTop: 32 },
  pressed: { opacity: 0.85 },
  nowBlock: { marginTop: 14, gap: 8 },
  calm: { ...afType.title3, color: af.textPrimary },
  processing: { ...afType.title3, color: af.textPrimary },
  commandTitle: { ...afType.eyebrow, color: af.redText },
  commandBody: { ...afType.title1, color: af.textPrimary },
  window: { ...afType.secondary, color: af.textSecondary },
  reason: { ...afType.secondary, color: af.textTertiary },
  telemetry: { ...afType.caption, color: af.textTertiary, marginTop: 4 },
  adjustRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  ozChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: afLayout.radiusPill,
    borderWidth: afLayout.hairline, borderColor: af.border,
    minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center',
  },
  // Selected = red border AND bold ivory label + accessibilityState (colour is never the sole carrier).
  ozChipSelected: { borderColor: af.red },
  ozChipText: { ...afType.caption, color: af.textSecondary },
  ozChipTextSelected: { color: af.textPrimary, fontFamily: afType.bodyStrong.fontFamily },
  primaryCta: {
    marginTop: 20, paddingVertical: 14, paddingHorizontal: 20, borderRadius: afLayout.radiusButton,
    minHeight: 44, backgroundColor: af.red,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', columnGap: 12,
  },
  primaryCtaText: { ...afType.bodyStrong, color: af.onRed, flexShrink: 1 },
  primaryCtaGlyph: { ...afType.title3, color: af.onRed },
  secondaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center' },
  secondaryBtn: { flexGrow: 1, paddingVertical: 12, paddingHorizontal: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { ...afType.secondary, color: af.textSecondary },
  quietRow: {
    marginTop: 14, paddingBottom: 14, gap: 4,
    borderBottomWidth: afLayout.hairline, borderBottomColor: af.divider,
  },
  quietPrimary: { ...afType.body, color: af.textPrimary },
  quietSub: { ...afType.caption, color: af.textTertiary },
});
