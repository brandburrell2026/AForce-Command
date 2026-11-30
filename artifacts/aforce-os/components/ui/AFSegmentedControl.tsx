/**
 * AFSegmentedControl — segment switcher (spec §5, Phase 3).
 *
 * Two looks:
 *   pills (default)  horizontal, scrollable mono pills; the active one is warm
 *                    white. Used for multi-section hubs (Community etc.).
 *   track            Founder demo v7.1 (docs/visual-parity/v7-1): one panel
 *                    track with a hairline; the selected segment is a warm-white
 *                    fill with black text; labels in sentence case. Wraps onto
 *                    a second line when the choices do not fit (Profile's
 *                    "Conditions" row).
 *
 * Neither look uses a status colour.
 */
import React from 'react';
import { ScrollView, Pressable, Text, StyleSheet, View } from 'react-native';
import { af, afType, afLayout } from '@/theme';
import { Typography } from '@/theme/typography';
import { useAFEyebrowType } from '@/hooks/useAFEyebrowType';

export interface AFSegment {
  key: string;
  label: string;
}

export interface AFSegmentedControlProps {
  segments: AFSegment[];
  value: string;
  onChange: (key: string) => void;
  /** 'pills' (default) or the v7.1 'track'. */
  variant?: 'pills' | 'track';
  /** Read before the choices (track only), e.g. "Photos that look like me". */
  accessibilityLabel?: string;
  testID?: string;
}

export function AFSegmentedControl({
  segments,
  value,
  onChange,
  variant = 'pills',
  accessibilityLabel,
  testID,
}: AFSegmentedControlProps) {
  const eyebrowType = useAFEyebrowType();
  if (variant === 'track') {
    return (
      <View style={styles.track} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} testID={testID}>
        {segments.map((seg) => {
          const active = seg.key === value;
          return (
            <Pressable
              key={seg.key}
              onPress={() => onChange(seg.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              aria-selected={active}
              accessibilityLabel={seg.label}
              hitSlop={{ top: 4, bottom: 4 }}
              style={[styles.segment, active && styles.segmentActive]}
            >
              <Text style={[styles.segmentLabel, { color: active ? af.onPrimaryFill : af.textSecondary }]}>
                {seg.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.rail}
      accessibilityRole="tablist"
      testID={testID}
    >
      {segments.map((seg) => {
        const active = seg.key === value;
        return (
          <Pressable
            key={seg.key}
            onPress={() => onChange(seg.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={seg.label}
            hitSlop={{ top: 6, bottom: 6 }}
            style={[styles.pill, active ? styles.pillActive : styles.pillIdle]}
          >
            <Text style={[[styles.label, eyebrowType], { color: active ? af.onPrimaryFill : af.textSecondary }]}>
              {seg.label.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rail: { gap: 8, paddingVertical: 2 },
  // Filter pill: mono micro caps, hairline idle, warm-white fill when active.
  // 44pt target with the vertical hitSlop.
  pill: {
    minHeight: 34,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pillActive: { backgroundColor: af.primaryFill, borderColor: af.primaryFill },
  pillIdle: { backgroundColor: 'transparent', borderColor: af.border },
  label: { ...afType.micro },

  // v7.1 track: 4pt inset, 4pt gaps, segments 36pt tall (+4pt hitSlop each
  // side = a 44pt target).
  track: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    padding: 4,
    borderRadius: afLayout.radiusTrack,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    backgroundColor: af.surface,
  },
  segment: {
    flexGrow: 1,
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: afLayout.radiusTrack - 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: { backgroundColor: af.primaryFill },
  segmentLabel: { fontFamily: Typography.fonts.regular, fontSize: 13, lineHeight: 19 },
});
