/**
 * Hydration tab, Founder demo v7.1 layout (slice S2, docs/visual-parity/v7-1),
 * as a view: everything comes in as props; HydrationScreenV2 does the wiring.
 *
 * Order: title · Confirmed today · HydroState · estimate · HydroScan ·
 * Skin (only where SkinIA is allowed) · Today · History · See history.
 * No status colour anywhere: the HydroState read-out is neutral.
 *
 * Founder ruling 2026-12-13 (Brandon; app prototype): when the container
 * passes `target`, the top becomes the prototype's hero (today's ounces at
 * 96pt, "of N oz starting target", the 48-mark meter) and the ring card with
 * "How the target works". `history` is the Week / Month chart. Without
 * `target` the screen is the 2026-11-29 layout, unchanged.
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { AFCard } from '@/components/ui/AFCard';
import { AFMark } from '@/components/ui/AFMark';
import { AFModal } from '@/components/ui/AFModal';
import { HomeHydroRing } from '@/components/home/cinematic/HomeHydroRing';
import { HYDRATION_METER_SEGMENTS, type HydrationMeterModel } from './cinematic/hydrationCinematicLogic';
import { AFPhotoCard } from '@/components/ui/AFPhotoCard';
import { Icon } from '@/components/Icon';
import { af, afLayout, withAlpha, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme';
import { HYDROSTATE_SEGMENTS, TODAY_EMPTY, type HydroStateCardModel, type TodayRow } from './hydrationV71Logic';

const AFORCE_CAN = require('../../assets/images/products/can_watermelon.png');
const MONO = 'IBMPlexMono_400Regular';

/** Today against the daily figure. Every word arrives ready to show. */
export interface HydrationTargetModel {
  /** The big number: today's ounces, or a dash on the first day. */
  amount: string;
  /** "of 96 oz starting target · logged" */
  line: string;
  /** Null on the first day: no meter is drawn before anything is logged. */
  meter: HydrationMeterModel | null;
  ring: { progress: number; value: string; label: string };
  /** "44% of starting target" */
  percentLine: string;
  /** "Estimated from what you logged · 6:12 PM" */
  sourceLine: string;
  /** What the figure is, in the sheet behind "How the target works". Null hides the link. */
  explanation: string | null;
}

const METER_MARKS = Array.from({ length: HYDRATION_METER_SEGMENTS }, (_, i) => i);

export interface HydrationV71Props {
  titleAccessory?: React.ReactNode;
  /** Offline banner and the like, under the title. */
  notice?: React.ReactNode;
  confirmedOz: number;
  justSaved?: { line: string; onUndo?: () => void; undoBusy?: boolean; undone?: boolean } | null;
  onLog: () => void;
  logBusy?: boolean;
  onScan: () => void;
  hydroState: HydroStateCardModel;
  skin?: { onPress: () => void } | null;
  today: TodayRow[];
  onHistory: () => void;
  /** Today against the daily figure (prototype hero and ring card). Absent: the plain Confirmed card. */
  target?: HydrationTargetModel | null;
  /** The Week / Month chart, above the row to the full history screen. */
  history?: React.ReactNode;
  /** The history screen's own title and line (it names where it goes). */
  historyTitle: string;
  historySubtitle: string;
}

export function HydrationV71(p: HydrationV71Props) {
  const segLabel = HYDROSTATE_SEGMENTS.map((s) => s.label).join(', ');
  const [targetSheet, setTargetSheet] = React.useState(false);
  const t = p.target ?? null;
  const saved = p.justSaved ? (
          <View style={styles.saved} testID="hydration-just-saved">
            <Text style={styles.savedText}>{p.justSaved.undone ? 'Undone. Nothing counts from it.' : p.justSaved.line}</Text>
            {p.justSaved.onUndo && !p.justSaved.undone ? (
              <Pressable
                onPress={p.justSaved.onUndo}
                disabled={p.justSaved.undoBusy}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Undo. ${p.justSaved.line}`}
                accessibilityState={{ disabled: !!p.justSaved.undoBusy }}
                testID="hydration-undo"
              >
                <Text style={styles.undo}>{p.justSaved.undoBusy ? 'Undoing…' : 'Undo'}</Text>
              </Pressable>
            ) : null}
          </View>
  ) : null;
  const pills = (
    <View style={styles.pills}>
      <Pill label="Log a drink" onPress={p.onLog} disabled={p.logBusy} testID="hydration-log-drink" />
      <Pill label="Scan" onPress={p.onScan} testID="hydration-scan" />
    </View>
  );
  return (
    <View style={styles.root}>
      <View style={styles.titleRow}>
        {t ? (
          <View />
        ) : (
          <Text style={styles.title} accessibilityRole="header">
            Hydration
          </Text>
        )}
        {p.titleAccessory}
      </View>
      {p.notice}

      {t ? (
        <>
          <View style={styles.hero} testID="hydration-confirmed">
            <View style={styles.heroEyebrowRow}>
              <AFMark size={15} decorative />
              <Text style={styles.heroEyebrow}>HYDRATION · TODAY</Text>
            </View>
            <View
              style={styles.heroAmountRow}
              accessible
              accessibilityRole="header"
              accessibilityLabel={`Hydration today. ${t.amount} ounces. ${t.line}`}
            >
              <Text style={styles.heroAmount} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE} testID="hydration-confirmed-oz">
                {t.amount}
              </Text>
              <Text style={styles.heroUnit} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>oz</Text>
            </View>
            <Text style={styles.heroLine} testID="hydration-target-line">{t.line}</Text>
            {t.meter ? (
              <View style={styles.meter} accessible accessibilityRole="image" accessibilityLabel={t.meter.accessibilityLabel} testID="hydration-meter">
                <View style={styles.meterMarks}>
                  {METER_MARKS.map((i) => {
                    const lit = i < t.meter!.lit;
                    const lead = lit && i === t.meter!.lit - 1;
                    return (
                      <View
                        key={i}
                        style={[styles.mark, (i + 1) % 12 === 0 && styles.markTall, lit && styles.markLit, lead && styles.markLead]}
                      />
                    );
                  })}
                </View>
                <View style={styles.meterLabels}>
                  <Text style={[styles.meterLabel, styles.meterLabelBright]}>{t.meter.percent}</Text>
                  <Text style={styles.meterLabel}>{t.meter.ratio}</Text>
                  <Text style={styles.meterLabel}>{t.meter.toGo}</Text>
                </View>
              </View>
            ) : null}
          </View>

          <View style={styles.ringCard} testID="hydration-ring-card">
            <HomeHydroRing
              size={120}
              progress={t.ring.progress}
              value={t.ring.value}
              label={t.ring.label}
              accessibilityLabel={`${t.ring.value} ${t.ring.label}`}
            />
            <View style={styles.ringText}>
              <Text style={styles.percent}>{t.percentLine}</Text>
              <Text style={styles.ringNote}>{t.sourceLine}</Text>
              {t.explanation ? (
                <Pressable
                  onPress={() => setTargetSheet(true)}
                  accessibilityRole="button"
                  hitSlop={8}
                  style={styles.linkHit}
                  testID="hydration-target-link"
                >
                  <Text style={styles.link}>How the target works</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          {pills}
          {saved}

          <AFModal visible={targetSheet} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setTargetSheet(false)}>
            <Pressable style={styles.scrim} onPress={() => setTargetSheet(false)} accessibilityLabel="Close" accessibilityRole="button" />
            <View style={styles.sheet} testID="hydration-target-sheet">
              <View style={styles.grabber} />
              <Text accessibilityRole="header" style={styles.sheetTitle}>Starting target</Text>
              <Text style={styles.sheetBody}>{t.explanation}</Text>
              <Pressable
                onPress={() => setTargetSheet(false)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.sheetButton, pressed && styles.pillPressed]}
                testID="hydration-target-sheet-close"
              >
                <Text style={styles.sheetButtonLabel}>Got it</Text>
              </Pressable>
            </View>
          </AFModal>
        </>
      ) : (
        <AFCard variant="panel" testID="hydration-confirmed">
          <Text style={styles.eyebrow}>CONFIRMED TODAY</Text>
          <View style={styles.amountRow} accessible accessibilityLabel={`Confirmed today, ${p.confirmedOz} ounces`}>
            <Text style={styles.amount} testID="hydration-confirmed-oz">
              {p.confirmedOz}
            </Text>
            <Text style={styles.amountUnit}>oz</Text>
          </View>
          {saved}
          {pills}
        </AFCard>
      )}

      <AFCard variant="panel" testID="hydration-hydrostate">
        <Text style={styles.eyebrow}>HYDROSTATE · ESTIMATE</Text>
        <Text style={styles.stateTitle}>{p.hydroState.title}</Text>
        <Text style={styles.stateLine}>{p.hydroState.line}</Text>
        <Text style={styles.source}>{p.hydroState.sourceLine}</Text>
        <View
          style={styles.track}
          accessible
          accessibilityLabel={
            p.hydroState.selected
              ? `HydroState ${p.hydroState.title}. One of ${segLabel}.`
              : `HydroState not read yet. States: ${segLabel}.`
          }
          testID="hydration-state-track"
        >
          {HYDROSTATE_SEGMENTS.map((s) => {
            const on = s.key === p.hydroState.selected;
            return (
              <View key={s.key} style={[styles.seg, on && styles.segOn]} testID={`hydration-state-${s.key}`}>
                <Text style={[styles.segText, on && styles.segTextOn]} numberOfLines={1}>
                  {s.label}
                </Text>
              </View>
            );
          })}
        </View>
      </AFCard>

      <AFPhotoCard
        eyebrow="HydroScan"
        title="Point at any drink."
        subtitle="Any drink, same honest rules. Nothing guessed."
        trailing={
          <View style={styles.canSlot} pointerEvents="none">
            <Image source={AFORCE_CAN} style={styles.can} resizeMode="contain" accessibilityIgnoresInvertColors />
          </View>
        }
        minHeight={140}
        onPress={p.onScan}
        testID="hydration-hydroscan"
      />

      {p.skin ? (
        <AFPhotoCard
          eyebrow="Skin intelligence · Preview"
          title="A quick skin check-in."
          subtitle="Appearance only."
          minHeight={140}
          onPress={p.skin.onPress}
          testID="hydration-skin"
        />
      ) : null}

      <View style={styles.today} testID="hydration-today">
        <Text style={styles.eyebrow}>TODAY</Text>
        {p.today.length === 0 ? (
          <Text style={styles.empty}>{TODAY_EMPTY}</Text>
        ) : (
          p.today.map((r, i) => (
            <View
              key={r.key}
              style={[styles.row, i < p.today.length - 1 && styles.rowRuled]}
              accessible
              accessibilityLabel={`${r.title}, ${r.when}, ${r.amount}`}
              testID={`hydration-today-${r.key}`}
            >
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{r.title}</Text>
                <Text style={styles.rowWhen}>{r.when}</Text>
              </View>
              <Text style={styles.rowAmount}>{r.amount}</Text>
            </View>
          ))
        )}
        {p.history}
        <Pressable
          onPress={p.onHistory}
          style={styles.history}
          accessibilityRole="button"
          accessibilityLabel={`${p.historyTitle}. ${p.historySubtitle}`}
          testID="hydration-history-link"
        >
          <View style={styles.rowText}>
            <Text style={styles.historyText}>{p.historyTitle}</Text>
            <Text style={styles.rowWhen}>{p.historySubtitle}</Text>
          </View>
          <Icon name="chevron-right" size={16} color={af.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}

function Pill({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID: string }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => [styles.pill, (pressed || disabled) && styles.pillPressed]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
    >
      <Text style={styles.pillText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: 8, marginBottom: 4 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 32, lineHeight: 38, letterSpacing: -1, color: af.textPrimary },
  eyebrow: { fontFamily: MONO, fontSize: 11, letterSpacing: 2, color: af.textSecondary },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 6 },
  amount: { fontFamily: 'Inter_300Light', fontSize: 56, lineHeight: 62, letterSpacing: -2, color: af.textPrimary, fontVariant: ['tabular-nums'] },
  amountUnit: { fontFamily: MONO, fontSize: 13, color: af.textSecondary, marginLeft: 6 },
  saved: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  savedText: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 12.5, lineHeight: 18, color: af.textSecondary },
  undo: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: af.textPrimary, textDecorationLine: 'underline' },
  pills: { flexDirection: 'row', gap: 10, marginTop: 14 },
  pill: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: afLayout.hairline,
    borderColor: withAlpha(af.textPrimary, 0.18),
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillPressed: { opacity: 0.6 },
  pillText: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.textPrimary },
  stateTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 24, lineHeight: 30, letterSpacing: -0.6, color: af.textPrimary, marginTop: 10 },
  stateLine: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 21, color: af.textPrimary, opacity: 0.92, marginTop: 2 },
  source: { fontFamily: 'Inter_400Regular', fontSize: 12.5, lineHeight: 18, color: af.textSecondary, marginTop: 8 },
  track: {
    flexDirection: 'row',
    padding: 4,
    gap: 2,
    marginTop: 14,
    flexWrap: 'wrap',
    borderRadius: afLayout.radiusTrack,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    backgroundColor: af.surface,
  },
  // Grow from each word's own width, so the longest ("Recovering") is never cut.
  seg: { flexGrow: 1, flexShrink: 0, minHeight: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segOn: { backgroundColor: af.primaryFill },
  segText: { fontFamily: 'Inter_400Regular', fontSize: 13, color: af.textSecondary },
  segTextOn: { color: af.onPrimaryFill },
  // The product photo is a square with the can in its middle third: the slot
  // reserves the can's width and the card's rounded edge clips the rest.
  canSlot: { width: 64, height: 104 },
  can: { position: 'absolute', width: 200, height: 200, left: -66, top: -58 },
  today: { marginTop: 14, gap: 10 },
  empty: { fontFamily: 'Inter_400Regular', fontSize: 16, lineHeight: 24, color: af.textPrimary, opacity: 0.92 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8 },
  rowRuled: { borderBottomWidth: afLayout.hairline, borderBottomColor: af.divider },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: 'Inter_500Medium', fontSize: 15, color: af.textPrimary },
  rowWhen: { fontFamily: MONO, fontSize: 11, color: af.textSecondary },
  rowAmount: { fontFamily: MONO, fontSize: 12, color: af.textPrimary },
  history: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    borderTopWidth: afLayout.hairline,
    borderTopColor: af.divider,
    marginTop: 4,
  },
  historyText: { fontFamily: 'Inter_500Medium', fontSize: 15, color: af.textPrimary },
  // The prototype's hero: one very large number and its meter.
  hero: { paddingTop: 18, paddingBottom: 10 },
  heroEyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroEyebrow: { fontFamily: MONO, fontSize: 11, letterSpacing: 2, color: af.textPrimary, opacity: 0.92 },
  heroAmountRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 16 },
  heroAmount: { fontFamily: 'Inter_300Light', fontSize: 96, lineHeight: 100, letterSpacing: -3.8, color: af.textPrimary, fontVariant: ['tabular-nums'] },
  heroUnit: { fontFamily: 'Inter_300Light', fontSize: 28, color: af.textPrimary, marginLeft: 6 },
  heroLine: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: af.textPrimary, opacity: 0.92, marginTop: 8 },
  meter: { marginTop: 22 },
  // Marks stand on one baseline; the tall ones and the last lit one rise above it.
  meterMarks: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 29 },
  mark: { flex: 1, height: 22, borderRadius: 1.5, backgroundColor: withAlpha(af.textPrimary, 0.08) },
  markTall: { height: 29 },
  markLit: { backgroundColor: withAlpha(af.textPrimary, 0.82) },
  markLead: { height: 29, backgroundColor: af.textPrimary },
  meterLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  meterLabel: { fontFamily: MONO, fontSize: 10, letterSpacing: 1.4, color: af.textTertiary, fontVariant: ['tabular-nums'] },
  meterLabelBright: { color: af.textPrimary },
  ringCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    padding: 18,
    borderRadius: 20,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    backgroundColor: af.surface,
  },
  ringText: { flex: 1, gap: 6 },
  percent: { fontFamily: 'Inter_600SemiBold', fontSize: 16, lineHeight: 21, color: af.textPrimary },
  ringNote: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: af.textSecondary },
  linkHit: { minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { fontFamily: 'Inter_400Regular', fontSize: 14, color: af.textPrimary, textDecorationLine: 'underline' },
  scrim: { flex: 1, backgroundColor: withAlpha(af.canvas, 0.6) },
  sheet: {
    backgroundColor: af.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 34,
    gap: 14,
  },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: af.surfacePressed, marginBottom: 6 },
  sheetTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 24, lineHeight: 27, letterSpacing: -0.48, color: af.textPrimary },
  sheetBody: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 22, color: af.textSecondary },
  sheetButton: { minHeight: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginTop: 6, backgroundColor: af.primaryFill },
  sheetButtonLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.onPrimaryFill },
});
