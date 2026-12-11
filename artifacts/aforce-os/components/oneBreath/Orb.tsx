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
import { StyleSheet, View } from 'react-native';
import { Canvas, Picture, Skia, createPicture } from '@shopify/react-native-skia';
import {
  Easing,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { PreparationMark } from './PreparationMark';
import { paintOrb } from './orbPaint';
import { ORB_PALETTE_ONE_BREATH, ORB_PALETTE_SOCIAL } from './orbPalette';
import { preparationTokens as T } from '@/theme/DESIGN-TOKENS';
import {
  ORB_CANVAS,
  ORB_RADIUS,
  ORB_SEAL_RING_MS,
  orbEaseLevel,
  orbFrame,
  orbTargetLevel,
  type OrbState,
} from '@/utils/oneBreath/orbMotion';

export interface OrbProps {
  state: OrbState;
  /** Side of the square stage in points. The prototype shows 290, 176 and 64. */
  size: number;
  /** The real microphone level, 0 to 1. Read only while listening. */
  micLevel?: SharedValue<number>;
  social?: boolean;
}

export function Orb({ state, size, micLevel, social = false }: OrbProps) {
  const reduceMotion = useReducedMotion();
  const palette = social ? ORB_PALETTE_SOCIAL : ORB_PALETTE_ONE_BREATH;

  const current = useSharedValue<OrbState>(state);
  const seconds = useSharedValue(0);
  const level = useSharedValue(0);
  const seal = useSharedValue(state === 'sealed' ? 1 : 0);

  React.useEffect(() => {
    current.value = state;
    // The ring closes once when the plan is sealed, and is simply there after that.
    seal.value = state === 'sealed'
      ? withTiming(1, { duration: reduceMotion ? 0 : ORB_SEAL_RING_MS, easing: Easing.out(Easing.cubic) })
      : 0;
  }, [state, reduceMotion, current, seal]);

  useFrameCallback((info) => {
    'worklet';
    const dt = (info.timeSincePreviousFrame ?? 16) / 1000;
    seconds.value += dt;
    const target = orbTargetLevel(current.value, seconds.value, micLevel ? micLevel.value : 0);
    level.value = orbEaseLevel(level.value, target, dt);
  }, !reduceMotion);

  const picture = useDerivedValue(() => {
    'worklet';
    const frame = orbFrame(current.value, seconds.value, level.value, seal.value, reduceMotion);
    const k = size / ORB_CANVAS;
    return createPicture((canvas) => {
      'worklet';
      canvas.scale(k, k);
      paintOrb(Skia, canvas, frame, palette);
    }, Skia.XYWHRect(0, 0, size, size));
  }, [size, reduceMotion, palette]);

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
