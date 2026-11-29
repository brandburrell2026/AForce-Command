/**
 * HomeCinematic — Home, in the Founder demo v7.1 layout (docs/visual-parity/v7-1,
 * slice S1; earlier: App Spec v1.8.2 Part 2 · Home and "Every tab, one system.").
 *
 *   Top row     the N–И mark and the greeting on one line; the Profile chip
 *               on the right, with its one-time tip under it.
 *   Hero        the next Moment over its World photograph: a mono "when ·
 *               how long" line, the Moment's name, its status, and one pill
 *               button that names what it opens.
 *   Next move   one panel card: "Your next move", the ring, the engine's next
 *               move, today's intake, two small pills (log, scan), "Why this?"
 *               and the data source.
 *   Below       cards the container passes (Travel, Before/Return, offline).
 *
 * Presentation only. Every string and number arrives as a prop from the
 * container; nothing here reads a store, computes a score or logs a drink.
 *
 * `photo` is the Moment's World photograph: internal builds only; otherwise
 * the hero is drawn on plain AFORCE Black and sizes to its content.
 */
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { WorldPhotoImage } from '@/components/world/WorldPhoto';
import { AFMark } from '@/components/ui/AFMark';
import { af, afLayout, withAlpha, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme';
import { HomeHydroRing } from './HomeHydroRing';

export const HOME_HERO_PHOTO_HEIGHT = 500;
export const HOME_PANEL_OVERLAP = 28;

export interface HomeCinematicProps {
  greeting: string;
  /** The Profile chip that opens Profile. */
  profileEntry?: React.ReactNode;
  /** The one-time note under the chip ("Your profile lives here."). */
  profileTip?: React.ReactNode;

  momentEyebrow: string;
  momentTitle: string;
  momentStatus: string;
  momentActionLabel: string;
  onPressMoment: () => void;
  photo?: ImageSourcePropType;

  ring: { progress: number; value: string; label: string };
  ringAccessibilityLabel: string;
  /** A small tag beside "Your next move" (e.g. "Sample rules") — only when the rules really are a fixture. */
  moveTag?: React.ReactNode;
  moveTitle: string;
  intakeNote: string;

  logLabel: string;
  onLog: () => void;
  logBusy?: boolean;
  scanLabel: string;
  onScan: () => void;

  /** The reason for the next move; the "Why this?" link shows and hides it. */
  why?: string;
  /** e.g. "Apple Health · 6:12 PM". Hidden when there is no source. */
  sourceLine?: string;
  /** e.g. the last-known-delivery notice. */
  notice?: string;

  /** Cards and banners the container keeps below the panel. */
  children?: React.ReactNode;
}

export function HomeCinematic(props: HomeCinematicProps) {
  const [whyOpen, setWhyOpen] = React.useState(false);
  const hasPhoto = props.photo != null;

  const heroContent = (
    <>
      <View style={styles.topRow}>
        <View style={styles.greetRow}>
          <AFMark size={16} decorative />
          <Text accessibilityRole="header" style={styles.greeting} numberOfLines={1}>
            {props.greeting}
          </Text>
        </View>
        {props.profileEntry}
        {props.profileTip ? (
          <View style={styles.tip} testID="home-profile-tip">
            {props.profileTip}
          </View>
        ) : null}
      </View>

      <View style={[styles.moment, hasPhoto && styles.momentOnPhoto]} testID="home-next-moment">
        <Text style={styles.eyebrowBright}>{props.momentEyebrow.toUpperCase()}</Text>
        <Text style={styles.momentTitle} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>
          {props.momentTitle}
        </Text>
        <Text style={styles.momentStatus}>{props.momentStatus}</Text>
        <Pressable
          onPress={props.onPressMoment}
          accessibilityRole="button"
          accessibilityLabel={`${props.momentActionLabel}. ${props.momentTitle}`}
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
          testID="home-moment-action"
        >
          <Text style={styles.primaryLabel}>{props.momentActionLabel}</Text>
        </Pressable>
      </View>
    </>
  );

  return (
    <View testID="home-cinematic">
      {hasPhoto ? (
        <View style={styles.heroPhoto} testID="home-hero-photo">
          <WorldPhotoImage source={props.photo!} style={StyleSheet.absoluteFill} />
          <LinearGradient
            pointerEvents="none"
            // v7.1: the photograph stays visible down to the button; the
            // canvas only takes over in the last stretch above the card.
            colors={[withAlpha(af.canvas, 0.35), withAlpha(af.canvas, 0), withAlpha(af.canvas, 0.3), withAlpha(af.canvas, 0.75), af.canvas]}
            locations={[0, 0.25, 0.6, 0.86, 1]}
            style={StyleSheet.absoluteFill}
          />
          {heroContent}
        </View>
      ) : (
        <View style={styles.heroPlain}>{heroContent}</View>
      )}

      <View
        style={[styles.panel, hasPhoto && { marginTop: -HOME_PANEL_OVERLAP }]}
        accessibilityLabel="Your next move"
        testID="home-next-move"
      >
        <View style={styles.panelHead}>
          <Text style={styles.eyebrow}>YOUR NEXT MOVE</Text>
          {props.moveTag ?? null}
        </View>

        <View style={styles.moveRow}>
          <HomeHydroRing
            compact
            progress={props.ring.progress}
            value={props.ring.value}
            label={props.ring.label}
            accessibilityLabel={props.ringAccessibilityLabel}
          />
          <View style={styles.moveText}>
            <Text style={styles.moveTitle} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>{props.moveTitle}</Text>
            <Text style={styles.note}>{props.intakeNote}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={props.onLog}
            disabled={props.logBusy}
            accessibilityRole="button"
            accessibilityLabel={props.logLabel}
            accessibilityState={{ disabled: Boolean(props.logBusy), busy: Boolean(props.logBusy) }}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [styles.small, (pressed || props.logBusy) && styles.pressed]}
            testID="home-log"
          >
            <Text style={styles.smallLabel}>{props.logLabel}</Text>
          </Pressable>
          <Pressable
            onPress={props.onScan}
            accessibilityRole="button"
            accessibilityLabel={props.scanLabel}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => [styles.small, pressed && styles.pressed]}
            testID="home-scan"
          >
            <Text style={styles.smallLabel}>Scan</Text>
          </Pressable>
        </View>

        {props.why || props.sourceLine ? (
          <View style={styles.footRow}>
            {props.why ? (
              <Pressable
                onPress={() => setWhyOpen((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: whyOpen }}
                hitSlop={10}
                style={styles.whyHit}
                testID="home-why"
              >
                <Text style={styles.why}>Why this?</Text>
              </Pressable>
            ) : (
              <View />
            )}
            {props.sourceLine ? (
              <Text style={styles.sourceText} numberOfLines={1}>{props.sourceLine.toUpperCase()}</Text>
            ) : null}
          </View>
        ) : null}
        {whyOpen && props.why ? <Text style={styles.whyBody} testID="home-why-body">{props.why}</Text> : null}
        {props.notice ? <Text style={styles.note} testID="home-notice">{props.notice}</Text> : null}
      </View>

      <View style={styles.below}>{props.children}</View>
    </View>
  );
}

const MONO = 'IBMPlexMono_400Regular';

const styles = StyleSheet.create({
  heroPhoto: {
    height: HOME_HERO_PHOTO_HEIGHT,
    marginHorizontal: -20,
    paddingHorizontal: 20,
    paddingTop: 8,
    justifyContent: 'space-between',
    backgroundColor: af.canvas,
    // The photograph drifts in slightly enlarged; keep it inside the hero.
    overflow: 'hidden',
  },
  heroPlain: { paddingTop: 8, gap: 44, paddingBottom: 24 },
  // The tip hangs under the chip, over the photograph, without moving the hero.
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, zIndex: 2 },
  greetRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  greeting: { fontFamily: 'Inter_500Medium', fontSize: 13, lineHeight: 17, color: withAlpha(af.textPrimary, 0.8), flexShrink: 1 },
  tip: { position: 'absolute', top: 56, right: 0 },
  eyebrow: { fontFamily: MONO, fontSize: 10.5, letterSpacing: 1.5, color: af.textTertiary },
  // The prototype sets hero eyebrows a shade brighter than muted so they hold on a photo.
  eyebrowBright: { fontFamily: MONO, fontSize: 11.5, letterSpacing: 1.6, color: withAlpha(af.textPrimary, 0.86) },
  moment: { gap: 0 },
  momentOnPhoto: { paddingBottom: HOME_PANEL_OVERLAP + 20 },
  momentTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 33,
    lineHeight: 36,
    letterSpacing: -1.3,
    color: af.textPrimary,
    marginTop: 12,
  },
  momentStatus: { fontFamily: 'Inter_400Regular', fontSize: 16, lineHeight: 22, color: withAlpha(af.textPrimary, 0.84), marginTop: 8 },
  primary: {
    alignSelf: 'flex-start',
    minHeight: 52,
    borderRadius: afLayout.radiusButton,
    backgroundColor: af.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    marginTop: 22,
  },
  primaryLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 16, letterSpacing: -0.16, color: af.onPrimaryFill },
  pressed: { opacity: 0.72 },

  panel: {
    backgroundColor: af.surface,
    borderWidth: 1,
    borderColor: af.border,
    borderRadius: afLayout.radiusPanel,
    paddingVertical: 16,
    paddingHorizontal: 18,
    gap: 14,
    marginBottom: 12,
  },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  moveText: { flex: 1, gap: 4 },
  moveTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 21, lineHeight: 24, letterSpacing: -0.5, color: af.textPrimary },
  note: { fontFamily: 'Inter_400Regular', fontSize: 12.5, lineHeight: 18, color: af.textSecondary },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // v7.1 small ghost pill: 40pt + 4pt slop each side = a 48pt target.
  small: {
    minHeight: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: af.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  smallLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 14, letterSpacing: -0.14, color: af.textPrimary },
  footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  whyHit: { minHeight: 28, justifyContent: 'center' },
  why: { fontFamily: 'Inter_500Medium', fontSize: 14, color: af.textSecondary, textDecorationLine: 'underline' },
  whyBody: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: af.textSecondary },
  sourceText: { fontFamily: MONO, fontSize: 9.5, letterSpacing: 1.3, color: af.textTertiary, flexShrink: 1 },
  below: { gap: 12 },
});

/** One quiet list at the foot of Home (Appendix G §3 · Home). */
export function HomeQuietList({ rows }: { rows: { label: string; onPress: () => void; testID?: string }[] }) {
  if (rows.length === 0) return null;
  return (
    <View style={quiet.list} testID="home-quiet-list">
      {rows.map((row) => (
        <Pressable
          key={row.label}
          onPress={row.onPress}
          accessibilityRole="button"
          accessibilityLabel={row.label}
          style={({ pressed }) => [quiet.row, pressed && styles.pressed]}
          testID={row.testID}
        >
          <Text style={quiet.text}>{row.label}</Text>
          <Text style={quiet.arrow}>→</Text>
        </Pressable>
      ))}
    </View>
  );
}

const quiet = StyleSheet.create({
  list: { marginTop: 8, borderTopWidth: 1, borderTopColor: af.divider },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: af.divider,
  },
  text: { fontFamily: 'Inter_400Regular', fontSize: 15, color: af.textSecondary },
  arrow: { fontFamily: 'Inter_400Regular', fontSize: 15, color: af.textTertiary },
});
