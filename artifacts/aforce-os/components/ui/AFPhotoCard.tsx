/**
 * AFPhotoCard — Founder demo v7.1's photo-led card (Travel on Home, HydroScan
 * and Skin on Hydration, the Workspaces cards, Circles): a photograph behind,
 * fading to the canvas at the foot, with a mono eyebrow, an Inter 600 title
 * and one dim line on top.
 *
 * With no photograph (a public build, or no scene) it draws as a plain panel
 * card with the same text, so nothing claims a picture that isn't there.
 * The photograph is always one of the app's own World photos, never a demo
 * image.
 */
import React from 'react';
import { type ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { WorldPhotoImage } from '../world/WorldPhoto';
import { af, afType, afLayout, withAlpha } from '@/theme';
import { Typography } from '@/theme/typography';
import { photoCardA11yLabel } from './v71Logic';

export interface AFPhotoCardProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  source?: ImageSourcePropType;
  /** Shown top right (an AFTag, say). */
  badge?: React.ReactNode;
  /** Shown at the right of the text (initials, a can image). */
  trailing?: React.ReactNode;
  /** Shown under the text (buttons, a sharing sentence). */
  children?: React.ReactNode;
  minHeight?: number;
  /** 'large' sets the title at 32pt, as the Workspaces cards are (v7.1 S4). Default 20pt. */
  titleSize?: 'default' | 'large';
  onPress?: () => void;
  testID?: string;
}

export function AFPhotoCard({
  eyebrow,
  title,
  subtitle,
  source,
  badge,
  trailing,
  children,
  minHeight = 140,
  titleSize = 'default',
  onPress,
  testID,
}: AFPhotoCardProps) {
  const hasPhoto = source != null;
  const body = (
    <>
      {hasPhoto ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" testID={testID ? `${testID}-photo` : undefined}>
          <WorldPhotoImage source={source} style={StyleSheet.absoluteFill} />
          <LinearGradient
            colors={[withAlpha(af.canvas, 0.05), withAlpha(af.canvas, 0.3), withAlpha(af.canvas, 0.9)]}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ) : null}
      {badge ? <View style={styles.badge}>{badge}</View> : null}
      <View style={styles.foot}>
        <View style={styles.text}>
          {eyebrow ? <Text style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text> : null}
          <Text style={[styles.title, titleSize === 'large' && styles.titleLarge]}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {trailing ? <View>{trailing}</View> : null}
      </View>
      {children ? <View style={styles.children}>{children}</View> : null}
    </>
  );
  const style = [styles.card, { minHeight }, !hasPhoto && styles.plain];
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={photoCardA11yLabel([eyebrow, title, subtitle])}
        style={({ pressed }) => [style, pressed && styles.pressed]}
        testID={testID}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View style={style} testID={testID}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: afLayout.radiusHero,
    overflow: 'hidden',
    padding: 18,
    justifyContent: 'flex-end',
    backgroundColor: af.canvas,
    borderWidth: afLayout.hairline,
    borderColor: withAlpha(af.textPrimary, 0.06),
  },
  plain: { backgroundColor: af.surface, borderColor: af.border },
  pressed: { opacity: 0.92 },
  badge: { position: 'absolute', top: 16, left: 16 },
  foot: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  text: { flex: 1, gap: 4 },
  eyebrow: { ...afType.eyebrow, color: withAlpha(af.textPrimary, 0.75) },
  title: { fontFamily: Typography.fonts.semibold, fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: af.textPrimary },
  titleLarge: { fontSize: 32, lineHeight: 36, letterSpacing: -1 },
  subtitle: { fontFamily: Typography.fonts.regular, fontSize: 13.5, lineHeight: 19, color: af.textSecondary },
  children: { marginTop: 14 },
});
