/**
 * AFProfileChip — Founder demo v7.1's way into Profile, top right of Home:
 * a dark pill with the member's photo in a red-to-blue ring, their first
 * name, "Profile" under it, and a chevron. AFCoachTip is the one-time note
 * that can sit under it ("Your profile lives here."); remembering that it was
 * dismissed is the screen's job.
 *
 * Presentation only. Like AFMemberPhotoButton, it shows the member's own
 * photo, else their initials, else a person glyph: never a stock face.
 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from '../Icon';
import { af, afType, withAlpha, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme';
import { Typography } from '@/theme/typography';
import { chipFirstName, profileChipA11yLabel } from './v71Logic';

export interface AFProfileChipProps {
  name?: string | null;
  imageUrl?: string | null;
  initials?: string;
  /** Already translated, e.g. "Profile". */
  profileLabel: string;
  onPress: () => void;
  testID?: string;
}

const AVATAR = 34;

export function AFProfileChip({ name, imageUrl, initials, profileLabel, onPress, testID }: AFProfileChipProps) {
  const [failed, setFailed] = React.useState(false);
  const first = chipFirstName(name);
  const showPhoto = typeof imageUrl === 'string' && imageUrl.length > 0 && !failed;
  const letters = (initials ?? '').trim().slice(0, 2);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={profileChipA11yLabel(name, profileLabel)}
      hitSlop={4}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
      testID={testID}
    >
      <LinearGradient
        colors={[af.red, af.blue]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.ring}
      >
        <View style={styles.avatar}>
          {showPhoto ? (
            <Image
              source={{ uri: imageUrl as string }}
              style={styles.photo}
              onError={() => setFailed(true)}
              accessibilityIgnoresInvertColors
            />
          ) : letters ? (
            <Text style={styles.initials} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>
              {letters}
            </Text>
          ) : (
            <Icon name="user" size={14} color={af.textPrimary} />
          )}
        </View>
      </LinearGradient>
      <View style={styles.text}>
        {first ? (
          <Text style={styles.name} numberOfLines={1}>
            {first}
          </Text>
        ) : null}
        <Text style={styles.sub}>{profileLabel}</Text>
      </View>
      <Icon name="chevron-right" size={14} color={af.textSecondary} />
    </Pressable>
  );
}

export interface AFCoachTipProps {
  title: string;
  body: string;
  /** Already translated, e.g. "Got it". */
  dismissLabel: string;
  onDismiss: () => void;
  testID?: string;
}

/** The bone note under the chip. Ink text on warm white (18:1). */
export function AFCoachTip({ title, body, dismissLabel, onDismiss, testID }: AFCoachTipProps) {
  return (
    <View style={styles.tip} testID={testID} accessibilityRole="alert">
      <Text style={styles.tipTitle}>{title}</Text>
      <Text style={styles.tipBody}>{body}</Text>
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel={dismissLabel}
        hitSlop={12}
        style={styles.tipButton}
      >
        <Text style={styles.tipButtonText}>{dismissLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: withAlpha(af.textPrimary, 0.14),
    backgroundColor: withAlpha(af.surface, 0.72),
  },
  pressed: { backgroundColor: af.surfacePressed },
  ring: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, padding: 2 },
  avatar: {
    flex: 1,
    borderRadius: AVATAR / 2,
    backgroundColor: af.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: AVATAR - 4, height: AVATAR - 4, borderRadius: (AVATAR - 4) / 2 },
  initials: { fontFamily: Typography.fonts.semibold, fontSize: 13, lineHeight: 16, color: af.textPrimary },
  text: { gap: 1 },
  name: { fontFamily: Typography.fonts.semibold, fontSize: 14, lineHeight: 17, color: af.textPrimary },
  sub: { fontFamily: Typography.fonts.medium, fontSize: 10.5, lineHeight: 13, color: af.textTertiary },

  tip: {
    maxWidth: 240,
    padding: 14,
    borderRadius: 18,
    backgroundColor: af.primaryFill,
    gap: 4,
  },
  tipTitle: { fontFamily: Typography.fonts.semibold, fontSize: 15, lineHeight: 20, color: af.onPrimaryFill },
  tipBody: { ...afType.caption, color: withAlpha(af.onPrimaryFill, 0.72) },
  tipButton: { alignSelf: 'flex-start', marginTop: 8, borderBottomWidth: 1, borderBottomColor: af.onPrimaryFill },
  tipButtonText: { fontFamily: Typography.fonts.semibold, fontSize: 13, lineHeight: 18, color: af.onPrimaryFill },
});
