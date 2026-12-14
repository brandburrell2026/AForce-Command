/**
 * HomeDayReveal — the once-per-session opening over the Home hero: the N–И
 * mark, a red orb, then the day's facts one line at a time, then it fades.
 *
 * Presentation only. The lines arrive as props; a fact the app does not hold
 * has no line. A tap ends it early. Under Reduce Motion nothing animates and
 * it leaves after a short beat.
 */
import React from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { AFMark } from '@/components/ui/AFMark';
import { af, withAlpha } from '@/theme';

export const HOME_REVEAL_HOLD_MS = 1700;
export const HOME_REVEAL_HOLD_REDUCED_MS = 300;
export const HOME_REVEAL_FADE_MS = 900;

let shownThisSession = false;
/** True until the reveal has played once since the app started. */
export function homeRevealPending(): boolean {
  return !shownThisSession;
}
export function markHomeRevealShown(): void {
  shownThisSession = true;
}
/** Test-only: forget that the reveal has played. */
export function __resetHomeReveal(): void {
  shownThisSession = false;
}

export interface HomeDayRevealProps {
  lines: string[];
  closing: string;
  reduced: boolean;
  onDone: () => void;
}

function useFadeIn(delayMs: number, durationMs: number, reduced: boolean): Animated.Value {
  const v = React.useRef(new Animated.Value(reduced ? 1 : 0)).current;
  React.useEffect(() => {
    if (reduced) return;
    const a = Animated.timing(v, { toValue: 1, duration: durationMs, delay: delayMs, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v, delayMs, durationMs, reduced]);
  return v;
}

function Line({ text, delayMs, reduced, closing }: { text: string; delayMs: number; reduced: boolean; closing?: boolean }) {
  const o = useFadeIn(delayMs, 500, reduced);
  return (
    <Animated.Text style={[styles.line, closing && styles.closing, { opacity: o }]} numberOfLines={1}>
      {text.toUpperCase()}
    </Animated.Text>
  );
}

export function HomeDayReveal({ lines, closing, reduced, onDone }: HomeDayRevealProps) {
  const out = React.useRef(new Animated.Value(1)).current;
  const mark = useFadeIn(100, 800, reduced);
  const orb = useFadeIn(300, 800, reduced);
  const pulse = React.useRef(new Animated.Value(1)).current;
  const ended = React.useRef(false);

  const end = React.useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    markHomeRevealShown();
    if (reduced) {
      onDone();
      return;
    }
    Animated.timing(out, { toValue: 0, duration: HOME_REVEAL_FADE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => onDone());
  }, [out, onDone, reduced]);

  React.useEffect(() => {
    const t = setTimeout(end, reduced ? HOME_REVEAL_HOLD_REDUCED_MS : HOME_REVEAL_HOLD_MS);
    return () => clearTimeout(t);
  }, [end, reduced]);

  React.useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.88, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);

  return (
    <Animated.View
      style={[styles.cover, { opacity: out }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="home-day-reveal"
    >
      <Pressable onPress={end} style={styles.centre} accessible={false} testID="home-day-reveal-skip">
        <Animated.View style={{ opacity: mark }}>
          <AFMark size={34} decorative />
        </Animated.View>
        <Animated.View style={[styles.orb, { opacity: orb, transform: [{ scale: pulse }] }]}>
          <View style={styles.orbShine} />
        </Animated.View>
        <View style={styles.lines}>
          {lines.map((text, i) => (
            <Line key={text} text={text} delayMs={550 + i * 300} reduced={reduced} />
          ))}
          <Line text={closing} delayMs={550 + lines.length * 300} reduced={reduced} closing />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFillObject, zIndex: 5, backgroundColor: af.canvas },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  orb: {
    width: 92,
    height: 92,
    borderRadius: 46,
    marginTop: 22,
    backgroundColor: af.red,
    shadowColor: af.red,
    shadowOpacity: 0.6,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 0 },
    elevation: 12,
  },
  // A soft highlight up and to the left, as on the prototype's orb.
  orbShine: { position: 'absolute', top: 14, left: 16, width: 34, height: 34, borderRadius: 17, backgroundColor: withAlpha(af.textPrimary, 0.28) },
  lines: { marginTop: 22, minHeight: 54, alignItems: 'center' },
  line: { fontFamily: 'IBMPlexMono_600SemiBold', fontSize: 11, lineHeight: 18, letterSpacing: 1.76, color: af.textSecondary },
  closing: { color: af.redText },
});
