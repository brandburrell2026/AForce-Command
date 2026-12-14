/**
 * HomeCinematic — Home, in the Founder demo v7.1 layout (docs/visual-parity/v7-1,
 * slice S1; earlier: App Spec v1.8.2 Part 2 · Home and "Every tab, one system.").
 *
 *   Top         the date and clock, the greeting, and the weather where a
 *               reading exists; the Profile chip on the right, with its
 *               one-time tip under it. (Layout from the "Every tab, one
 *               system." app prototype, Dec 2026; founder approval 2026-12-13.)
 *   Hero        the next Moment over its World photograph: a mono "when ·
 *               how long" line, the Moment's name and its status. The whole
 *               block is one button.
 *   Next move   one panel card: "Your next move", the ring, the engine's next
 *               move, today's intake, one full-width log button, "Why this?"
 *               and the data source.
 *   Reveal      an optional once-per-session opening over the hero.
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
import { af, afLayout, withAlpha, AF_MAX_DISPLAY_FONT_SCALE } from '@/theme';
import { HomeHydroRing } from './HomeHydroRing';

export const HOME_HERO_PHOTO_HEIGHT = 600;
export const HOME_RING_SIZE_CARD = 104;
export const HOME_PANEL_OVERLAP = 28;

export interface HomeCinematicProps {
  /** "Sat · Dec 13 · 6:45 AM". */
  dateClock: string;
  greeting: string;
  /** The weather pill; absent when there is no reading. `sample` marks a demo-build reading. */
  weather?: { temp: string; rest: string; sample: boolean; onToggleUnit: () => void };
  /** The Profile chip that opens Profile. */
  profileEntry?: React.ReactNode;
  /** The one-time note under the chip ("Your profile lives here."). */
  profileTip?: React.ReactNode;

  momentEyebrow: string;
  momentTitle: string;
  momentStatus: string;
  /** What the hero opens, for screen readers ("Prepare it"). */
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

  /** The reason for the next move; the "Why this?" link shows and hides it. */
  why?: string;
  /** e.g. "Apple Health · 6:12 PM". Hidden when there is no source. */
  sourceLine?: string;
  /** e.g. the last-known-delivery notice. */
  notice?: string;

  /** The sky over the photograph (tint and moving layer). Drawn only with a photograph. */
  sky?: React.ReactNode;
  /** The once-per-session opening, drawn over the hero. */
  reveal?: React.ReactNode;

  /** Cards and banners the container keeps below the panel. */
  children?: React.ReactNode;
}

export function HomeCinematic(props: HomeCinematicProps) {
  const [whyOpen, setWhyOpen] = React.useState(false);
  const hasPhoto = props.photo != null;

  const heroContent = (
    <>
      <View style={styles.topRow}>
        <View style={styles.topText}>
          <Text style={styles.dateClock} numberOfLines={1} testID="home-date-clock">
            {props.dateClock.toUpperCase()}
          </Text>
          <Text accessibilityRole="header" style={styles.greeting} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>
            {props.greeting}
          </Text>
          {props.weather ? (
            <View style={styles.weather} testID="home-weather">
              <Pressable
                onPress={props.weather.onToggleUnit}
                accessibilityRole="button"
                accessibilityLabel={`${props.weather.temp}. Switch units`}
                hitSlop={12}
                testID="home-weather-unit"
              >
                <Text style={styles.weatherTemp}>{props.weather.temp}</Text>
              </Pressable>
              {props.weather.rest ? <Text style={styles.weatherRest} numberOfLines={1}>{`· ${props.weather.rest}`}</Text> : null}
              {props.weather.sample ? <Text style={styles.weatherSample}>SAMPLE</Text> : null}
            </View>
          ) : null}
        </View>
        {props.profileEntry}
        {props.profileTip ? (
          <View style={styles.tip} testID="home-profile-tip">
            {props.profileTip}
          </View>
        ) : null}
      </View>

      <Pressable
        onPress={props.onPressMoment}
        accessibilityRole="button"
        accessibilityLabel={`${props.momentActionLabel}. ${props.momentTitle}`}
        style={({ pressed }) => [styles.moment, hasPhoto && styles.momentOnPhoto, pressed && styles.pressed]}
        testID="home-moment-action"
      >
        <View testID="home-next-moment">
          <Text style={styles.eyebrowBright}>{props.momentEyebrow.toUpperCase()}</Text>
          <Text style={styles.momentTitle} numberOfLines={3} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE}>
            {props.momentTitle}
          </Text>
          <Text style={styles.momentStatus}>{`${props.momentStatus} →`}</Text>
        </View>
      </Pressable>
    </>
  );

  return (
    <View testID="home-cinematic">
      {hasPhoto ? (
        <View style={styles.heroPhoto} testID="home-hero-photo">
          <WorldPhotoImage source={props.photo!} style={StyleSheet.absoluteFill} />
          {props.sky}
          <LinearGradient
            pointerEvents="none"
            // v7.1: the photograph stays visible down to the button; the
            // canvas only takes over in the last stretch above the card.
            colors={[withAlpha(af.canvas, 0.35), withAlpha(af.canvas, 0), withAlpha(af.canvas, 0.3), withAlpha(af.canvas, 0.75), af.canvas]}
            locations={[0, 0.25, 0.6, 0.86, 1]}
            style={StyleSheet.absoluteFill}
          />
          {heroContent}
          {props.reveal}
        </View>
      ) : (
        <View style={styles.heroPlain}>
          {heroContent}
          {props.reveal}
        </View>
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
            size={HOME_RING_SIZE_CARD}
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

        <Pressable
          onPress={props.onLog}
          disabled={props.logBusy}
          accessibilityRole="button"
          accessibilityLabel={props.logLabel}
          accessibilityState={{ disabled: Boolean(props.logBusy), busy: Boolean(props.logBusy) }}
          style={({ pressed }) => [styles.log, (pressed || props.logBusy) && styles.pressed]}
          testID="home-log"
        >
          <Text style={styles.logLabel}>{props.logLabel}</Text>
        </Pressable>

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
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, zIndex: 2 },
  topText: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  dateClock: { fontFamily: MONO, fontSize: 11, lineHeight: 14, letterSpacing: 1.3, color: withAlpha(af.textPrimary, 0.9) },
  greeting: { fontFamily: 'Inter_600SemiBold', fontSize: 23, lineHeight: 26, letterSpacing: -0.46, color: af.textPrimary, marginTop: 6 },
  // The weather pill: dark glass with a hairline, as in the prototype.
  weather: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    marginTop: 10,
    paddingVertical: 7,
    paddingLeft: 12,
    paddingRight: 12,
    borderRadius: 999,
    backgroundColor: withAlpha(af.canvas, 0.42),
    borderWidth: 1,
    borderColor: withAlpha(af.textPrimary, 0.12),
  },
  weatherTemp: { fontFamily: 'Inter_600SemiBold', fontSize: 13, lineHeight: 17, color: af.textPrimary },
  weatherRest: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 17, color: withAlpha(af.textPrimary, 0.94), flexShrink: 1 },
  weatherSample: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 9.5, letterSpacing: 1.1, color: af.textSecondary },
  tip: { position: 'absolute', top: 56, right: 0 },
  eyebrow: { fontFamily: MONO, fontSize: 10.5, letterSpacing: 1.5, color: af.textTertiary },
  // The prototype sets hero eyebrows a shade brighter than muted so they hold on a photo.
  eyebrowBright: { fontFamily: MONO, fontSize: 11.5, letterSpacing: 1.6, color: withAlpha(af.textPrimary, 0.86) },
  moment: { gap: 0 },
  momentOnPhoto: { paddingBottom: HOME_PANEL_OVERLAP + 20 },
  momentTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 44,
    lineHeight: 45,
    letterSpacing: -1.1,
    color: af.textPrimary,
    marginTop: 10,
  },
  momentStatus: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: withAlpha(af.textPrimary, 0.9), marginTop: 8 },
  pressed: { opacity: 0.72 },

  panel: {
    backgroundColor: af.surface,
    borderWidth: 1,
    borderColor: af.border,
    borderRadius: afLayout.radiusPanel,
    paddingVertical: 22,
    paddingHorizontal: 20,
    gap: 18,
    marginBottom: 12,
  },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  moveText: { flex: 1, gap: 6 },
  moveTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 23, lineHeight: 26, letterSpacing: -0.46, color: af.textPrimary },
  note: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 19, color: af.textSecondary },
  // The one action: full width, warm white with black text.
  log: {
    minHeight: 52,
    borderRadius: 999,
    backgroundColor: af.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 15, letterSpacing: -0.15, color: af.onPrimaryFill },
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
