/**
 * AFWorldsStrip — Founder demo v7.1's "Your worlds" row (Profile and
 * Moments): photo tiles with a name at the foot, then a last "+ All worlds"
 * tile. A world with no photograph draws as a plain panel tile.
 */
import React from 'react';
import { type ImageSourcePropType, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { WorldPhotoImage } from '../world/WorldPhoto';
import { Icon } from '../Icon';
import { af, afLayout, withAlpha } from '@/theme';
import { Typography } from '@/theme/typography';

export interface AFWorld {
  key: string;
  label: string;
  source?: ImageSourcePropType;
}

export interface AFWorldsStripProps {
  worlds: AFWorld[];
  onPressWorld?: (key: string) => void;
  /** Already translated, e.g. "All worlds". Omit to hide the last tile. */
  allLabel?: string;
  onPressAll?: () => void;
  /** Screen gutter, so the first tile lines up with the content above. */
  gutter?: number;
  testID?: string;
}

export const WORLD_TILE_WIDTH = 118;
export const WORLD_TILE_HEIGHT = 150;

export function AFWorldsStrip({ worlds, onPressWorld, allLabel, onPressAll, gutter = 16, testID }: AFWorldsStripProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.rail, { paddingHorizontal: gutter }]}
      testID={testID}
    >
      {worlds.map((w) => (
        <Pressable
          key={w.key}
          onPress={onPressWorld ? () => onPressWorld(w.key) : undefined}
          disabled={!onPressWorld}
          accessibilityRole="button"
          accessibilityLabel={w.label}
          style={[styles.tile, w.source == null && styles.plain]}
          testID={testID ? `${testID}-${w.key}` : undefined}
        >
          {w.source != null ? (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <WorldPhotoImage source={w.source} style={StyleSheet.absoluteFill} />
              <LinearGradient
                colors={['transparent', withAlpha(af.canvas, 0.85)]}
                locations={[0.45, 1]}
                style={StyleSheet.absoluteFill}
              />
            </View>
          ) : null}
          <Text style={styles.label} numberOfLines={2}>
            {w.label}
          </Text>
        </Pressable>
      ))}
      {allLabel ? (
        <Pressable
          onPress={onPressAll}
          disabled={!onPressAll}
          accessibilityRole="button"
          accessibilityLabel={allLabel}
          style={[styles.tile, styles.all]}
          testID={testID ? `${testID}-all` : undefined}
        >
          <View style={styles.plus} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Icon name="plus" size={22} color={af.textSecondary} />
          </View>
          <Text style={styles.label}>{allLabel}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rail: { gap: 10 },
  tile: {
    width: WORLD_TILE_WIDTH,
    height: WORLD_TILE_HEIGHT,
    borderRadius: afLayout.radiusTile,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 10,
    backgroundColor: af.canvas,
  },
  plain: { backgroundColor: af.surface, borderWidth: afLayout.hairline, borderColor: af.border },
  all: { backgroundColor: af.surface, borderWidth: afLayout.hairline, borderColor: af.border },
  plus: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: Typography.fonts.semibold, fontSize: 14, lineHeight: 17, color: af.textPrimary },
});
