/**
 * Hydration tab, Founder demo v7.1 layout (slice S2, docs/visual-parity/v7-1),
 * as a view: everything comes in as props; HydrationScreenV2 does the wiring.
 *
 * Order: title · Confirmed today · HydroState · estimate · HydroScan ·
 * Skin (only where SkinIA is allowed) · Today · See history.
 * No status colour anywhere: the HydroState read-out is neutral.
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { AFCard } from '@/components/ui/AFCard';
import { AFPhotoCard } from '@/components/ui/AFPhotoCard';
import { Icon } from '@/components/Icon';
import { af, afLayout, withAlpha } from '@/theme';
import { HYDROSTATE_SEGMENTS, TODAY_EMPTY, type HydroStateCardModel, type TodayRow } from './hydrationV71Logic';

const AFORCE_CAN = require('../../assets/images/products/can_watermelon.png');
const MONO = 'IBMPlexMono_400Regular';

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
  /** The history screen's own title and line (it names where it goes). */
  historyTitle: string;
  historySubtitle: string;
}

export function HydrationV71(p: HydrationV71Props) {
  const segLabel = HYDROSTATE_SEGMENTS.map((s) => s.label).join(', ');
  return (
    <View style={styles.root}>
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">
          Hydration
        </Text>
        {p.titleAccessory}
      </View>
      {p.notice}

      <AFCard variant="panel" testID="hydration-confirmed">
        <Text style={styles.eyebrow}>CONFIRMED TODAY</Text>
        <View style={styles.amountRow} accessible accessibilityLabel={`Confirmed today, ${p.confirmedOz} ounces`}>
          <Text style={styles.amount} testID="hydration-confirmed-oz">
            {p.confirmedOz}
          </Text>
          <Text style={styles.amountUnit}>oz</Text>
        </View>
        {p.justSaved ? (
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
        ) : null}
        <View style={styles.pills}>
          <Pill label="Log a drink" onPress={p.onLog} disabled={p.logBusy} testID="hydration-log-drink" />
          <Pill label="Scan" onPress={p.onScan} testID="hydration-scan" />
        </View>
      </AFCard>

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
});
