/**
 * A Moment a Circle member shared with you (Founder demo v7.1, slice S6).
 * Says only what a share carries: its title, when, and who shared it.
 * Blue is the Circle accent; no status colour, no red.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { af } from '@/theme';
import type { SharedMomentCard } from './circleV71Logic';

export function CircleSharedCard({ card }: { card: SharedMomentCard }) {
  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`Shared with you. ${card.title}. ${card.sub}`}
      testID={`circle-shared-${card.id}`}
    >
      <View style={styles.labelRow}>
        <View style={styles.dot} />
        <Text style={styles.label}>SHARED WITH YOU</Text>
      </View>
      <Text style={styles.title}>{card.title}</Text>
      <Text style={styles.sub}>{card.sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: af.surface, borderWidth: 1, borderColor: af.border, borderRadius: 22, padding: 18, minHeight: 150, justifyContent: 'flex-end', gap: 4, marginBottom: 12 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, position: 'absolute', top: 16, left: 18 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: af.blue },
  label: { fontFamily: 'IBMPlexMono_400Regular', fontSize: 11, letterSpacing: 2, color: af.blueText },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 24, lineHeight: 28, letterSpacing: -0.6, color: af.textPrimary },
  sub: { fontFamily: 'Inter_400Regular', fontSize: 14, color: af.textSecondary },
});
