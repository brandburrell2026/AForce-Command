/**
 * First-run pieces in the Founder demo v7.1 layout (slice S7,
 * docs/visual-parity/v7-1). Presentation only.
 *
 * - PrepTiles: "What's coming up first?" as photo tiles, two across. ONE
 *   answer, four tiles, no Sleep (Brandon, 2026-11-29, D2): the answer is the
 *   first plan on Home, and there is no sleep plan. A tile carries the same
 *   World photo that choice later shows on Home's first-Moment card, and only
 *   in builds that may show photographs; elsewhere it is a plain tile.
 * - TurningOn: the last screen, an orb and a checklist. Every line is true for
 *   the build: the Playbook line only where approved lessons exist.
 *   No "Photos that look like me": nothing stores that preference yet.
 */
import React from 'react';
import { type ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { WorldPhotoImage } from '@/components/world/WorldPhoto';
import { af, afLayout, withAlpha } from '@/theme';

export interface PrepTile {
  value: string;
  label: string;
  photo?: ImageSourcePropType;
}

export function PrepTiles({
  tiles,
  selected,
  onChoose,
}: {
  tiles: PrepTile[];
  selected: string | null;
  onChoose: (value: string | null) => void;
}) {
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" testID="onboarding-prep-tiles">
      {tiles.map((tile) => {
        const on = tile.value === selected;
        return (
          <Pressable
            key={tile.value}
            onPress={() => onChoose(on ? null : tile.value)}
            style={({ pressed }) => [styles.tile, on && styles.tileOn, pressed && styles.pressed]}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={tile.label}
            testID={`onboarding-prep-${tile.value}`}
          >
            {tile.photo ? (
              <View style={StyleSheet.absoluteFill} pointerEvents="none" testID={`onboarding-prep-${tile.value}-photo`}>
                <WorldPhotoImage source={tile.photo} style={StyleSheet.absoluteFill} />
                <LinearGradient
                  colors={[withAlpha(af.canvas, 0), withAlpha(af.canvas, 0.75)]}
                  locations={[0.35, 1]}
                  style={StyleSheet.absoluteFill}
                />
              </View>
            ) : null}
            <View style={styles.tileFoot}>
              <Text style={styles.tileLabel}>{tile.label}</Text>
              <View style={[styles.circle, on && styles.circleOn]} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface TurningOnLine {
  key: string;
  text: string;
  /** False draws it as still to come (Devices). */
  ready: boolean;
}

export function TurningOn({ title, lines, note }: { title: string; lines: TurningOnLine[]; note: string }) {
  return (
    <View style={styles.turning} testID="onboarding-turning-on">
      <View style={styles.orbRing} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.orb} />
      </View>
      <Text accessibilityRole="header" style={styles.turningTitle}>
        {title}
      </Text>
      <View style={styles.lines}>
        {lines.map((l) => (
          <View
            key={l.key}
            style={styles.line}
            accessible
            accessibilityLabel={`${l.text}${l.ready ? '' : ', later'}`}
            testID={`onboarding-turning-${l.key}`}
          >
            <View style={[styles.check, !l.ready && styles.checkLater]}>
              {l.ready ? <Text style={styles.checkMark}>✓</Text> : null}
            </View>
            <Text style={[styles.lineText, !l.ready && styles.lineLater]}>{l.text}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.note}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48%',
    flexGrow: 1,
    height: 136,
    borderRadius: afLayout.radiusTile,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    backgroundColor: af.surface,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  tileOn: { borderColor: af.textPrimary, borderWidth: 2 },
  pressed: { opacity: 0.85 },
  tileFoot: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, padding: 12 },
  tileLabel: { flex: 1, fontFamily: 'Inter_600SemiBold', fontSize: 16, lineHeight: 20, color: af.textPrimary },
  circle: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: af.textPrimary },
  circleOn: { backgroundColor: af.textPrimary },
  turning: { alignItems: 'center', paddingTop: 48 },
  orbRing: {
    width: 152,
    height: 152,
    borderRadius: 76,
    borderWidth: 2,
    borderColor: withAlpha(af.textPrimary, 0.8),
    alignItems: 'center',
    justifyContent: 'center',
  },
  orb: { width: 94, height: 94, borderRadius: 47, backgroundColor: af.red },
  turningTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: af.textPrimary, marginTop: 44 },
  lines: { alignSelf: 'stretch', gap: 12, marginTop: 18 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  check: { width: 20, height: 20, borderRadius: 10, backgroundColor: af.textPrimary, alignItems: 'center', justifyContent: 'center' },
  checkLater: { backgroundColor: 'transparent', borderWidth: 1, borderColor: af.border },
  checkMark: { fontFamily: 'Inter_600SemiBold', fontSize: 12, lineHeight: 14, color: af.onPrimaryFill },
  lineText: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, color: af.textPrimary },
  lineLater: { color: af.textTertiary },
  note: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: af.textSecondary, marginTop: 20, textAlign: 'center' },
});
