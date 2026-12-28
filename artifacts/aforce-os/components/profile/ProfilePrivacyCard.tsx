/**
 * "Privacy and your data" — the top of Profile's privacy section in the
 * Founder demo v7.1 layout (slice S3, docs/visual-parity/v7-1).
 *
 * Only rows with something true behind them (decision D3, Brandon
 * 2026-11-29):
 * - Health and hydration: the trainer consoles see a member's data only after
 *   the member agrees (server consent matrix), and Circle sharing never
 *   carries scores or health state (`circleSharing.ts` refuses it). So the
 *   badge is YOU CHOOSE, not the demo's ALWAYS PRIVATE (Brandon, 2026-11-29).
 * - Circles: opens the existing "What your Circle can see" screen.
 * - What AFORCE remembers: opens /remembers, only where that screen is on.
 * - Blocked people: handed in by the page (`blockedPeople`), and draws itself
 *   only where blocking is installed (`BlockedPeopleRow`).
 * Not drawn (nothing behind them yet): skin check history, deleting skin
 * photos, and downloading your data.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AFTag } from '@/components/ui/AFTag';
import { Icon } from '@/components/Icon';
import { af, afLayout } from '@/theme';

export const PRIVACY_HEALTH_LINE = 'Shared with a coach or team only after you agree. Never with Circles.';
export const PRIVACY_CIRCLES_LINE = 'See exactly what your Circle can see.';

export interface ProfilePrivacyCardProps {
  onOpenCircle: () => void;
  /** Present only where /remembers is on. */
  onOpenRemembers?: () => void;
  remembersSummary?: string;
  /** The "Blocked people" row. It draws nothing where blocking is not installed. */
  blockedPeople?: React.ReactNode;
}

export function ProfilePrivacyCard({ onOpenCircle, onOpenRemembers, remembersSummary, blockedPeople }: ProfilePrivacyCardProps) {
  return (
    <View style={styles.card} testID="profile-privacy-card">
      <View style={styles.row} accessible accessibilityLabel={`Health and hydration. You choose. ${PRIVACY_HEALTH_LINE}`}>
        <View style={styles.text}>
          <Text style={styles.title}>Health and hydration</Text>
          <Text style={styles.sub}>{PRIVACY_HEALTH_LINE}</Text>
        </View>
        <AFTag label="You choose" tone="proof" />
      </View>
      <Pressable
        onPress={onOpenCircle}
        style={({ pressed }) => [styles.row, styles.ruled, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Circles. You choose. ${PRIVACY_CIRCLES_LINE}`}
        testID="profile-privacy-circles"
      >
        <View style={styles.text}>
          <Text style={styles.title}>Circles</Text>
          <Text style={styles.sub}>{PRIVACY_CIRCLES_LINE}</Text>
        </View>
        <AFTag label="You choose" tone="proof" />
      </Pressable>
      {onOpenRemembers ? (
        <Pressable
          onPress={onOpenRemembers}
          style={({ pressed }) => [styles.row, styles.ruled, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`What AFORCE remembers. ${remembersSummary ?? ''}`}
          testID="profile-privacy-remembers"
        >
          <View style={styles.text}>
            <Text style={styles.title}>What AFORCE remembers</Text>
            {remembersSummary ? <Text style={styles.sub}>{remembersSummary}</Text> : null}
          </View>
          <Icon name="chevron-right" size={16} color={af.textTertiary} />
        </Pressable>
      ) : null}
      {blockedPeople}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: afLayout.radiusPanel,
    borderWidth: afLayout.hairline,
    borderColor: af.border,
    backgroundColor: af.surface,
    paddingHorizontal: 18,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 14 },
  ruled: { borderTopWidth: afLayout.hairline, borderTopColor: af.divider },
  pressed: { opacity: 0.7 },
  text: { flex: 1, gap: 3 },
  title: { fontFamily: 'Inter_500Medium', fontSize: 16, color: af.textPrimary },
  sub: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, color: af.textSecondary },
});

/** The card's row measures, for a row that is drawn by its own component. */
export const profilePrivacyRowStyles = {
  row: styles.row,
  ruled: styles.ruled,
  pressed: styles.pressed,
  text: styles.text,
  title: styles.title,
  sub: styles.sub,
};
