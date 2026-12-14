/**
 * The cards under Home's next-move panel that came with the app prototype
 * (approved 2026-12-13): "Your body · now", the Scan row and the weekly card.
 *
 * Presentation only: every word and number arrives as a prop. Each one draws
 * nothing when it has nothing true to show.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from '@/components/Icon';
import { WorldPhotoImage } from '@/components/world/WorldPhoto';
import { af, afLayout, withAlpha } from '@/theme';
import type { HomeBodyRow, HomeScanTile } from './homeCinematicLogic';

const MONO = 'IBMPlexMono_600SemiBold';

/** "Your body · now": the readings a connected source really reported, and where they came from. */
export function HomeBodyCard({ rows, source }: { rows: HomeBodyRow[]; source: string }) {
  if (rows.length === 0) return null;
  return (
    <View style={styles.body} accessibilityLabel="Your body now" testID="home-body-card">
      <Text style={styles.eyebrow}>YOUR BODY · NOW</Text>
      <View style={styles.grid}>
        {rows.map((row) => (
          <View key={row.key} style={styles.reading} accessible accessibilityLabel={`${row.name}, ${row.value}`} testID={`home-body-${row.key}`}>
            <View style={styles.bar} />
            <Text style={styles.readingName} numberOfLines={1}>{row.name}</Text>
            <Text style={styles.readingValue}>{row.value}</Text>
          </View>
        ))}
      </View>
      {source ? <Text style={styles.source} testID="home-body-source">{source}</Text> : null}
    </View>
  );
}

/** The Scan row: one tile for each scan this build has. */
export function HomeScanRow({ tiles, onOpen }: { tiles: HomeScanTile[]; onOpen: (tile: HomeScanTile) => void }) {
  if (tiles.length === 0) return null;
  return (
    <View testID="home-scan-row">
      <Text style={[styles.eyebrow, styles.sectionLabel]}>SCAN</Text>
      <View style={styles.tiles}>
        {tiles.map((tile) => (
          <Pressable
            key={tile.key}
            onPress={() => onOpen(tile)}
            accessibilityRole="button"
            accessibilityLabel={`${tile.title}, ${tile.detail}`}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            testID={`home-scan-${tile.key}`}
          >
            <View style={styles.tileIcon}>
              <Icon name={tile.icon} size={18} color={af.textPrimary} />
            </View>
            <Text style={styles.tileTitle} numberOfLines={1}>{tile.title}</Text>
            <Text style={styles.tileDetail} numberOfLines={1}>{tile.detail}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** The weekly card: one photo card that opens the weekly report. */
export function HomeWeekCard(props: {
  eyebrow: string;
  title: string;
  detail: string;
  photo?: ImageSourcePropType;
  onOpen: () => void;
}) {
  return (
    <Pressable
      onPress={props.onOpen}
      accessibilityRole="button"
      accessibilityLabel={`${props.title} ${props.detail}`}
      style={({ pressed }) => [styles.week, pressed && styles.pressed]}
      testID="home-week-card"
    >
      {props.photo ? <WorldPhotoImage source={props.photo} style={StyleSheet.absoluteFill} /> : null}
      {props.photo ? (
        <LinearGradient
          pointerEvents="none"
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          colors={[withAlpha(af.canvas, 0.92), withAlpha(af.canvas, 0.55), withAlpha(af.canvas, 0.1)]}
          locations={[0, 0.55, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <Text style={styles.weekEyebrow}>{props.eyebrow.toUpperCase()}</Text>
      <Text style={styles.weekTitle} numberOfLines={1}>{props.title}</Text>
      <Text style={styles.weekDetail} numberOfLines={1}>{`${props.detail} →`}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.72 },
  eyebrow: { fontFamily: MONO, fontSize: 10, lineHeight: 12, letterSpacing: 1.8, color: af.textSecondary },
  sectionLabel: { marginBottom: 10 },

  body: {
    marginTop: 18,
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderRadius: 26,
    backgroundColor: af.surface,
    borderWidth: 1,
    borderColor: withAlpha(af.textPrimary, 0.07),
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, marginHorizontal: -3 },
  reading: { width: '50%', minHeight: 58, paddingTop: 9, paddingBottom: 8, paddingHorizontal: 11, gap: 4 },
  // A neutral mark: the readings carry no status colour.
  bar: { width: 16, height: 2, borderRadius: 2, backgroundColor: af.textTertiary },
  readingName: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 13, color: af.textTertiary },
  readingValue: { fontFamily: 'Inter_600SemiBold', fontSize: 17, lineHeight: 21, letterSpacing: -0.26, color: af.textPrimary, fontVariant: ['tabular-nums'] },
  source: { fontFamily: 'Inter_400Regular', fontSize: 11, lineHeight: 14, color: af.textTertiary, marginTop: 12 },

  tiles: { flexDirection: 'row', gap: 8, marginTop: 4 },
  tile: {
    width: '23.5%',
    minHeight: 92,
    alignItems: 'center',
    gap: 5,
    paddingTop: 10,
    paddingBottom: 9,
    paddingHorizontal: 4,
    borderRadius: 16,
    backgroundColor: af.surface,
    borderWidth: 1,
    borderColor: af.border,
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: withAlpha(af.textPrimary, 0.18),
  },
  tileTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 12.5, lineHeight: 14.5, color: af.textPrimary, textAlign: 'center' },
  tileDetail: { fontFamily: 'Inter_400Regular', fontSize: 10.5, lineHeight: 13, color: af.textTertiary, textAlign: 'center' },

  week: {
    height: 108,
    borderRadius: afLayout.radiusPanel + 2,
    overflow: 'hidden',
    justifyContent: 'center',
    paddingHorizontal: 20,
    backgroundColor: af.surface,
    borderWidth: 1,
    borderColor: withAlpha(af.textPrimary, 0.08),
  },
  weekEyebrow: { fontFamily: MONO, fontSize: 9.5, lineHeight: 11, letterSpacing: 1.9, color: af.textSecondary },
  weekTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 22, lineHeight: 26, letterSpacing: -0.44, color: af.textPrimary, marginTop: 10 },
  weekDetail: { fontFamily: 'Inter_400Regular', fontSize: 12.5, lineHeight: 17, color: withAlpha(af.textPrimary, 0.78), marginTop: 4 },
});
