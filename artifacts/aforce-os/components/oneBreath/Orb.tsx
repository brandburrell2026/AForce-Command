/**
 * The One Breath orb: the one renderer every One Breath surface uses.
 *
 * It draws what `orbMotion` decides, with `paintOrb`, on the UI thread. The
 * caller says what is really happening (`state`) and, while the member is
 * speaking, passes the real microphone level. The orb never invents activity.
 *
 * With Reduce Motion nothing moves; the state is read from the status word the
 * screen shows beside it.
 */
import React from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import {
  Easing,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { PreparationMark } from './PreparationMark';
import { makeOrbKit, paintOrb } from './orbPaint';
import { ORB_PALETTE_ONE_BREATH, ORB_PALETTE_SOCIAL } from './orbPalette';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { preparationTokens as T } from '@/theme/DESIGN-TOKENS';
import {
  ORB_CANVAS,
  ORB_RADIUS,
  ORB_SEAL_RING_MS,
  orbEaseLevel,
  orbFrame,
  orbSealStep,
  orbTargetLevel,
  type OrbState,
} from '@/utils/oneBreath/orbMotion';

/**
 * Reduce Motion, followed while the screen is open. The shared hook gives the
 * setting as it was when the app started; this also hears it change.
 */
function useLiveReducedMotion(): boolean {
  const atStart = useReducedMotion();
  const [on, setOn] = React.useState(atStart);
  React.useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled?.()
      .then((value) => {
        if (live) setOn(!!value);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (value) => setOn(!!value));
    return () => {
      live = false;
      sub?.remove?.();
    };
  }, []);
  return on;
}

export interface OrbProps {
  state: OrbState;
  /** Side of the square stage in points. The prototype shows 290, 176 and 64. */
  size: number;
  /** The real microphone level, 0 to 1. Read only while listening. */
  micLevel?: SharedValue<number>;
  social?: boolean;
}

export function Orb({ state, size, micLevel, social = false }: OrbProps) {
  const reduceMotion = useLiveReducedMotion();
  const palette = social ? ORB_PALETTE_SOCIAL : ORB_PALETTE_ONE_BREATH;
  // Made once and reused every frame: nothing is created while the orb moves except the frame's picture.
  const kit = React.useMemo(() => makeOrbKit(Skia, palette), [palette]);
  const recorder = React.useMemo(() => Skia.PictureRecorder(), []);
  const bounds = React.useMemo(() => Skia.XYWHRect(0, 0, size, size), [size]);

  const current = useSharedValue<OrbState>(state);
  const seconds = useSharedValue(0);
  const level = useSharedValue(0);
  const seal = useSharedValue(state === 'sealed' ? 1 : 0);
  const sealArmed = React.useRef(false);

  React.useEffect(() => {
    current.value = state;
    // The ring closes once, when a waiting plan is sealed. Coming back to Sealed shows it already closed.
    const step = orbSealStep(sealArmed.current, state);
    sealArmed.current = step.armed;
    if (step.ring === 'closed' || (step.ring === 'close' && reduceMotion)) seal.value = 1;
    else if (step.ring === 'close') {
      seal.value = 0;
      seal.value = withTiming(1, { duration: ORB_SEAL_RING_MS, easing: Easing.out(Easing.cubic) });
    }
  }, [state, reduceMotion, current, seal]);

  const clock = useFrameCallback((info) => {
    'worklet';
    const dt = (info.timeSincePreviousFrame ?? 16) / 1000;
    seconds.value += dt;
    const target = orbTargetLevel(current.value, seconds.value, micLevel ? micLevel.value : 0);
    level.value = orbEaseLevel(level.value, target, dt);
  }, false);
  // Stops and starts with Reduce Motion, including when it changes while the screen is open.
  React.useEffect(() => {
    clock.setActive(!reduceMotion);
  }, [clock, reduceMotion]);

  const picture = useDerivedValue(() => {
    'worklet';
    const frame = orbFrame(current.value, seconds.value, level.value, seal.value, reduceMotion);
    const canvas = recorder.beginRecording(bounds);
    const k = size / ORB_CANVAS;
    canvas.scale(k, k);
    paintOrb(Skia, canvas, frame, palette, kit);
    return recorder.finishRecordingAsPicture();
  }, [size, reduceMotion, palette, kit, recorder, bounds]);

  const body = (size * ORB_RADIUS * 2) / ORB_CANVAS;
  return (
    <View
      style={{ width: size, height: size }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      testID="one-breath-orb"
    >
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>
      <View style={styles.mark} pointerEvents="none">
        <PreparationMark size={Math.max(10, Math.round(body * 0.227))} color={T.bone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
