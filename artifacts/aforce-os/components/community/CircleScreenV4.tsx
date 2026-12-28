/**
 * Private v1.7 Circle: members and consented Moments only.
 *
 * Founder demo v7.1 layout (slice S6, docs/visual-parity/v7-1):
 *   "Circles" and its line, the Moments members shared with you (in the
 *   panel, which holds their names), your people and pending invitations,
 *   one card on exactly what a Circle sees, and "Invite someone".
 *
 * Decisions (Brandon, 2026-11-29): shared-with-you cards lead; the sharing
 * line is the true one (a share carries only a title and a time); no photo
 * header, no status line and no "Start a Moment" button (the Breath orb
 * plans). The people, invitations and their controls are the same ones as
 * before (CircleMembersPanel); only the layout changed.
 *
 * Sprint 006 containment: members, invitations and sharing are an internal
 * pilot. They are drawn only where `circleMembershipPilotAvailable` says so:
 * an internal or local build with the Developer pilot switch on. Every other
 * build draws the title and one line saying Circles is not open. The members
 * panel, the sharing card and the invite row are not mounted there, so no
 * Circle request is sent.
 * The route itself stays (it is where `/social`, `/night-out` and old sharing
 * links land), so this check is what a deep link meets.
 */
import React from 'react';
import { Pressable, Text, StyleSheet, View } from 'react-native';
import { AFScreen } from '@/components/ui';
import { useTabBarClearance } from '@/hooks/useTabBarClearance';
import { af, afLayout, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme';
import { CircleMembersPanel } from './CircleMembersPanel';
import { ProfileEntryButton } from '@/components/profile/ProfileEntryButton';
import { CIRCLES_LINE, CIRCLES_TITLE } from './circleV71Logic';
import { useFeatureFlags } from '@/store/useAppStore';
import { circleMembershipPilotAvailable } from '@/featureFlags/flags';

/** Side gutter of the Circles tab, as in the reference (20pt). */
export const CIRCLES_GUTTER = 20;

export function CircleScreenV4() {
  const tabClearance = useTabBarClearance();
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const pilot = circleMembershipPilotAvailable(useFeatureFlags());
  return (
    <AFScreen
      scroll
      padded={false}
      contentContainerStyle={{ paddingBottom: tabClearance, paddingHorizontal: CIRCLES_GUTTER }}
      testID="circle-v4-screen"
    >
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.title} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>
          {CIRCLES_TITLE}
        </Text>
        <ProfileEntryButton testID="circle-profile-entry" />
      </View>
      <Text style={styles.line}>{CIRCLES_LINE}</Text>

      {pilot ? (
        <>
          <CircleMembersPanel showLegacySharing={false} layout="demo" inviteOpen={inviteOpen} onInvite={() => setInviteOpen(true)} />

          <View style={styles.card} testID="circle-v4-privacy">
            <Text style={styles.eyebrow}>WHAT YOUR CIRCLE SEES · PRIVATE BY DEFAULT</Text>
            <Text style={styles.cardTitle}>Nothing is shared by default.</Text>
            <Text style={styles.cardText}>
              Your Circle sees exactly: your name, and the title and time of each Moment you choose to share. Scores, HydroState, ranks, streaks, and health data never appear in a Circle. Nor do drinks, Replay or skin checks.
            </Text>
          </View>

          <Pressable
            onPress={() => setInviteOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: inviteOpen }}
            accessibilityLabel="Invite someone"
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            testID="circle-invite"
          >
            <View style={styles.plus} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text style={styles.plusText}>+</Text>
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Invite someone</Text>
              <Text style={styles.rowSub}>They join with a code you give them.</Text>
            </View>
          </Pressable>
        </>
      ) : (
        <Text style={styles.closed} testID="circle-v4-closed">Circles is not open yet.</Text>
      )}
    </AFScreen>
  );
}

const MONO = 'IBMPlexMono_400Regular';

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginTop: 36 },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 32, lineHeight: 38, letterSpacing: -1, color: af.textPrimary },
  line: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 21, color: af.textSecondary, marginTop: 2, marginBottom: 18 },
  closed: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 21, color: af.textPrimary },
  eyebrow: { fontFamily: MONO, fontSize: 11, letterSpacing: 2, color: af.textSecondary },
  pressed: { opacity: 0.72 },
  card: { backgroundColor: af.surface, borderWidth: afLayout.hairline, borderColor: af.border, borderRadius: afLayout.radiusPanel, padding: 18, marginTop: 22, gap: 8 },
  cardTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 16, color: af.textPrimary },
  cardText: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, color: af.textPrimary, opacity: 0.9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 66, borderWidth: afLayout.hairline, borderColor: af.border, borderRadius: afLayout.radiusTile, paddingHorizontal: 16, paddingVertical: 12, marginTop: 12 },
  plus: { width: 36, height: 36, borderRadius: 18, borderWidth: afLayout.hairline, borderColor: af.border, alignItems: 'center', justifyContent: 'center' },
  plusText: { fontFamily: 'Inter_400Regular', fontSize: 20, lineHeight: 22, color: af.textPrimary },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: 'Inter_500Medium', fontSize: 16, color: af.textPrimary },
  rowSub: { fontFamily: 'Inter_400Regular', fontSize: 13, color: af.textSecondary },
});
