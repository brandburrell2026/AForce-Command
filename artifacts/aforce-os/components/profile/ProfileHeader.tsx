/**
 * ProfileHeader — the top of Profile, Founder demo v7.1 layout (slice S3):
 * "Back" and the word "Profile", a 76pt photo inside the same red→blue ring
 * as Home's Profile chip, the name at 28pt, the email, one line for where and
 * since when, and one quiet Edit link.
 *
 * Presentation only. It shows the member's own photo when they have one,
 * otherwise their initials — never a stand-in face. The demo's "Add photo"
 * and "Signed in with …" are not drawn: there is no photo upload yet, and the
 * sign-in method is not something the app reads (decision D3).
 */
import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { af, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme';

export const PROFILE_PHOTO_SIZE = 76;
/** The ring around the photo, the same two colours as Home's Profile chip. */
export const PROFILE_RING_COLORS = [af.red, af.blue] as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "New York · member since Nov 2026", "Member since Nov 2026", or the place alone. */
export function profileMemberLine(place: string | null | undefined, joinedAt: Date | null | undefined): string {
  const where = (place ?? '').trim();
  const since =
    joinedAt && !Number.isNaN(joinedAt.getTime()) ? `${MONTHS[joinedAt.getMonth()]} ${joinedAt.getFullYear()}` : '';
  if (where && since) return `${where} · member since ${since}`;
  if (since) return `Member since ${since}`;
  return where;
}

export interface ProfileHeaderProps {
  onBack: () => void;
  backLabel: string;
  backAccessibilityLabel: string;
  /** Identifies the Back control. */
  testID?: string;
  photoUri?: string | null;
  initials: string;
  name: string;
  memberLine: string;
  /** The signed-in email, when the account has one. */
  email?: string | null;
  editLabel: string;
  onEdit: () => void;
}

export function ProfileHeader(p: ProfileHeaderProps) {
  const [failed, setFailed] = React.useState(false);
  const showPhoto = typeof p.photoUri === 'string' && p.photoUri.length > 0 && !failed;
  return (
    <View testID="profile-header">
      <View style={styles.topRow}>
        <Pressable
          onPress={p.onBack}
          accessibilityRole="button"
          accessibilityLabel={p.backAccessibilityLabel}
          hitSlop={8}
          style={styles.back}
          testID={p.testID}
        >
          <Icon name="chevron-left" size={18} color={af.textPrimary} />
          <Text style={styles.backText}>{p.backLabel}</Text>
        </Pressable>
        <Text style={styles.eyebrow}>PROFILE</Text>
      </View>

      <View style={styles.body}>
        <LinearGradient
          colors={PROFILE_RING_COLORS}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.ring}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View style={styles.photo}>
            {showPhoto ? (
              <Image source={{ uri: p.photoUri! }} style={styles.photoImage} onError={() => setFailed(true)} />
            ) : (
              <Text style={styles.initials} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>{p.initials}</Text>
            )}
          </View>
        </LinearGradient>
        <View style={styles.text}>
          <Text accessibilityRole="header" style={styles.name} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>
            {p.name}
          </Text>
          {p.email ? <Text style={styles.email} numberOfLines={1}>{p.email}</Text> : null}
          {p.memberLine ? <Text style={styles.memberLine}>{p.memberLine}</Text> : null}
          <Pressable
            onPress={p.onEdit}
            accessibilityRole="button"
            accessibilityLabel={p.editLabel}
            hitSlop={8}
            style={styles.editHit}
            testID="profile-edit"
          >
            <Text style={styles.edit}>{p.editLabel}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  backText: { fontFamily: 'Inter_400Regular', fontSize: 15, color: af.textPrimary },
  eyebrow: { fontFamily: 'IBMPlexMono_400Regular', fontSize: 11, letterSpacing: 2, color: af.textPrimary, opacity: 0.92 },
  body: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 16, marginBottom: 8 },
  ring: {
    width: PROFILE_PHOTO_SIZE + 6,
    height: PROFILE_PHOTO_SIZE + 6,
    borderRadius: (PROFILE_PHOTO_SIZE + 6) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: {
    width: PROFILE_PHOTO_SIZE,
    height: PROFILE_PHOTO_SIZE,
    borderRadius: PROFILE_PHOTO_SIZE / 2,
    borderWidth: 2,
    borderColor: af.canvas,
    backgroundColor: af.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoImage: { width: PROFILE_PHOTO_SIZE, height: PROFILE_PHOTO_SIZE },
  initials: { fontFamily: 'Inter_600SemiBold', fontSize: 26, color: af.textPrimary },
  text: { flex: 1 },
  name: { fontFamily: 'Inter_600SemiBold', fontSize: 28, lineHeight: 32, letterSpacing: -0.8, color: af.textPrimary },
  email: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 20, color: af.textPrimary, opacity: 0.85, marginTop: 2 },
  memberLine: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: af.textSecondary, marginTop: 4 },
  editHit: { minHeight: 28, justifyContent: 'center', alignSelf: 'flex-start' },
  edit: { fontFamily: 'Inter_400Regular', fontSize: 13, color: af.textPrimary, opacity: 0.92, textDecorationLine: 'underline' },
});
