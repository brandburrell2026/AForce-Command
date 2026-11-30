/**
 * PromiseScreen — the first thing a signed-out member sees, as in the
 * approved prototype: the mark, one promise, and two ways in.
 *
 * Presentation only. It asks for nothing and requests no permission; the two
 * buttons open the existing Clerk sign-up and sign-in screens unchanged.
 *
 * Differences from the prototype, on purpose:
 *   - The photograph behind it shows in internal builds only (see
 *     utils/worldPhoto.ts); elsewhere the screen sits on the app's own canvas.
 *   - No word-by-word entrance. The copy is simply there.
 *   - Founder demo v7.1 (slice S7): the red mono eyebrow, the 37pt title and
 *     an outlined "I have an account". No Workspaces chips: a signed-out
 *     person cannot enter one (Brandon, 2026-11-29, D5). The copy is the
 *     approved copy, unchanged.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GradientBackground } from '@/components/GradientBackground';
import { af } from '@/theme';
import { AFMark } from '@/components/ui/AFMark';
import { WorldPhotoHero } from '@/components/world/WorldPhoto';
import { worldPhoto } from '@/components/world/worldPhotoSources';
import { WELCOME_SCENE } from '@/utils/worldPhoto';

/** Same mark as the cold-launch sequence (spec v1.8.2 Part 8.6, decision C5). */
export const PROMISE_WORDMARK = 'AFORCE OS™';
/** The thin N–И mark, the same one as the app icon and splash (AFMark). */
const PROMISE_MARK_SIZE = 30;
/** The photograph fills the upper screen and fades out above the promise. */
const PROMISE_PHOTO_HEIGHT = 560;

export interface PromiseViewProps {
  onCreate: () => void;
  onSignIn: () => void;
}

/** The promise layout itself. The cold-launch front door reuses it, so the two
 *  first screens a member can meet look the same. */
export function PromiseView({ onCreate, onSignIn }: PromiseViewProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <GradientBackground>
      <WorldPhotoHero source={worldPhoto(WELCOME_SCENE)} height={PROMISE_PHOTO_HEIGHT} testID="promise-photo" />
      <View
        style={[styles.container, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 18 }]}
        testID="promise-screen"
      >
        <View style={styles.brand} accessible accessibilityLabel="AFORCE OS">
          <AFMark size={PROMISE_MARK_SIZE} decorative testID="promise-mark" />
          <Text style={styles.wordmark} accessibilityElementsHidden importantForAccessibility="no">
            {PROMISE_WORDMARK}
          </Text>
        </View>

        <View style={styles.spacer} />

        <Text style={styles.eyebrow}>{t('auth.v2.promise_eyebrow').toUpperCase()}</Text>
        <Text accessibilityRole="header" style={styles.headline}>
          {t('auth.v2.promise_title')}
        </Text>
        <Text style={styles.sub}>{t('auth.v2.promise_body')}</Text>

        <Pressable
          onPress={onCreate}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={t('auth.v2.promise_create')}
          testID="promise-create"
        >
          <Text style={styles.buttonText}>{t('auth.v2.promise_create')}</Text>
        </Pressable>

        <Pressable
          onPress={onSignIn}
          style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={t('auth.v2.promise_signin')}
          testID="promise-signin"
        >
          <Text style={styles.textButtonText}>{t('auth.v2.promise_signin')}</Text>
        </Pressable>

        <Text style={styles.note}>{t('auth.v2.promise_privacy')}</Text>
      </View>
    </GradientBackground>
  );
}

export function PromiseScreen() {
  const router = useRouter();
  return (
    <PromiseView
      onCreate={() => router.push('/(auth)/sign-up')}
      onSignIn={() => router.push('/(auth)/sign-in')}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 22 },
  brand: { alignItems: 'center', gap: 8, paddingTop: 6 },
  wordmark: {
    fontFamily: 'IBMPlexMono_400Regular', fontSize: 11, lineHeight: 14, letterSpacing: 2.6,
    color: af.textPrimary,
  },
  spacer: { flex: 1, minHeight: 24 },
  eyebrow: {
    fontFamily: 'IBMPlexMono_400Regular', fontSize: 11, lineHeight: 14, letterSpacing: 2,
    color: af.redText, marginBottom: 10,
  },
  headline: {
    fontFamily: 'Inter_600SemiBold', fontSize: 37, lineHeight: 38.5, letterSpacing: -1.1,
    color: af.textPrimary,
  },
  sub: {
    fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 22,
    color: af.textSecondary, marginTop: 12, marginBottom: 26,
  },
  button: {
    minHeight: 52, borderRadius: 999, backgroundColor: af.primaryFill,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20,
  },
  buttonText: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.onPrimaryFill },
  textButton: {
    minHeight: 52, borderRadius: 999, borderWidth: 1, borderColor: af.border,
    alignItems: 'center', justifyContent: 'center', marginTop: 12, marginBottom: 14,
  },
  textButtonText: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: af.textPrimary },
  pressed: { opacity: 0.85 },
  note: {
    fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19,
    color: af.textSecondary, textAlign: 'center',
  },
});
