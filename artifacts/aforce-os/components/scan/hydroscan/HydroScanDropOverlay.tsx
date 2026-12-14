/**
 * HydroScanDropOverlay — HydroScan's Done screen after a log that moved
 * HydroState: The Drop, the real score before and after, and what was saved.
 *
 * Founder approval 2026-12-13: the HydroState number may show here, on the
 * Done screen only. Nothing else on Scan shows a score.
 *
 * Presentation only. It shows the saved result it is given and computes
 * nothing but the count between the two real scores. The drawing arrives as a
 * prop so this file stays free of Skia. It is mounted only after a save has
 * landed; a failed save never reaches it. Undo stays on the Done card beneath.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { af, AF_MAX_DISPLAY_FONT_SCALE, withAlpha } from '@/theme';
import { hapticImpact, hapticNotify } from '@/services/haptics';
import { DROP, dropScoreAt } from '@/utils/hydroscan/dropTimeline';

export interface HydroScanDropOverlayProps {
  scoreBefore: number;
  scoreAfter: number;
  /** The engine's status word, e.g. "On track". */
  status: string;
  /** What was saved, e.g. "12 oz Water". */
  recordedLabel: string;
  reduced: boolean;
  /** The Skia drawing (HydroScanDrop), sized by `core`. */
  drop: React.ReactNode;
  core: { width: number; height: number; cx: number; cy: number; r: number };
  onDone: () => void;
}

const MONO = 'IBMPlexMono_600SemiBold';

export function HydroScanDropOverlay(props: HydroScanDropOverlayProps) {
  const { scoreBefore, scoreAfter, reduced, onDone } = props;
  const [score, setScore] = React.useState(() => dropScoreAt(0, scoreBefore, scoreAfter, reduced));
  const doneRef = React.useRef(onDone);
  doneRef.current = onDone;

  React.useEffect(() => {
    if (reduced) {
      setScore(Math.round(scoreAfter));
      hapticNotify('success');
      const leave = setTimeout(() => doneRef.current(), DROP.end * 1000);
      return () => clearTimeout(leave);
    }
    const started = Date.now();
    let hit = false;
    let settled = false;
    const tick = setInterval(() => {
      const t = (Date.now() - started) / 1000;
      setScore(dropScoreAt(t, scoreBefore, scoreAfter, false));
      if (!hit && t >= DROP.impact) {
        hit = true;
        hapticImpact('medium');
      }
      if (!settled && t >= DROP.riseEnd) {
        settled = true;
        hapticNotify('success');
      }
      if (t >= DROP.end) {
        clearInterval(tick);
        doneRef.current();
      }
    }, 33);
    return () => clearInterval(tick);
  }, [scoreBefore, scoreAfter, reduced]);

  const { core } = props;
  return (
    <View style={styles.fill} accessibilityViewIsModal testID="hydroscan-drop-overlay">
      <Text style={styles.eyebrow}>LOGGED</Text>
      <View style={{ width: core.width, height: core.height }}>
        {props.drop}
        <View
          style={[styles.reading, { left: core.cx - core.r, top: core.cy - core.r, width: core.r * 2, height: core.r * 2 }]}
          accessible
          accessibilityLabel={`HydroState ${Math.round(scoreAfter)} out of 100. ${props.status}. Was ${Math.round(scoreBefore)}.`}
        >
          <Text style={styles.readingLabel}>HYDROSTATE</Text>
          <Text style={styles.number} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE} testID="hydroscan-drop-score">{score}</Text>
          <Text style={styles.status} testID="hydroscan-drop-status">{props.status}</Text>
        </View>
      </View>
      <Text style={styles.title} maxFontSizeMultiplier={AF_MAX_DISPLAY_FONT_SCALE} testID="hydroscan-drop-recorded">{`${props.recordedLabel}. Logged.`}</Text>
      <Text style={styles.sub} testID="hydroscan-drop-change">{`Was ${Math.round(scoreBefore)} · now ${Math.round(scoreAfter)}`}</Text>
      <Pressable
        onPress={onDone}
        accessibilityRole="button"
        accessibilityLabel="Done"
        style={({ pressed }) => [styles.done, pressed && styles.pressed]}
        testID="hydroscan-drop-done"
      >
        <Text style={styles.doneLabel}>Done</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject, backgroundColor: af.canvas, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, zIndex: 50 },
  eyebrow: { fontFamily: MONO, fontSize: 10, letterSpacing: 2.2, color: af.textSecondary },
  reading: { position: 'absolute', alignItems: 'center', justifyContent: 'center', gap: 2 },
  readingLabel: { fontFamily: MONO, fontSize: 9, letterSpacing: 1.6, color: af.textSecondary },
  number: { fontFamily: 'Inter_600SemiBold', fontSize: 54, lineHeight: 58, letterSpacing: -1.6, color: af.textPrimary, fontVariant: ['tabular-nums'] },
  status: { fontFamily: 'Inter_500Medium', fontSize: 13, lineHeight: 17, color: af.textPrimary },
  title: { fontFamily: 'Inter_600SemiBold', fontSize: 22, lineHeight: 27, letterSpacing: -0.4, color: af.textPrimary, textAlign: 'center', marginTop: 22 },
  sub: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, color: af.textSecondary, textAlign: 'center', marginTop: 6 },
  done: { alignSelf: 'stretch', height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: af.primaryFill, marginTop: 30 },
  doneLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 16, color: af.onPrimaryFill },
  pressed: { opacity: 0.8, borderColor: withAlpha(af.textPrimary, 0.2) },
});
