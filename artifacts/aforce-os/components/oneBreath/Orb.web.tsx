/**
 * The One Breath orb in a browser.
 *
 * The living orb is drawn with Skia, which is not loaded in the browser build.
 * There the orb is the earlier still one, at the same size, so the screen opens
 * instead of failing. The phone builds never use this file.
 */
import React from 'react';
import { View } from 'react-native';
import { PreparationOrb } from './PreparationOrb';
import { ORB_CANVAS, ORB_RADIUS, ORB_TICK_OUTER } from '@/utils/oneBreath/orbMotion';
import type { OrbProps } from './Orb';

export type { OrbProps } from './Orb';

export function Orb({ size, social = false }: OrbProps) {
  const body = Math.round((size * ORB_RADIUS * 2) / ORB_CANVAS);
  const dial = Math.round((size * ORB_TICK_OUTER * 2) / ORB_CANVAS);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} testID="one-breath-orb">
      <PreparationOrb social={social} day={false} size={body} dial={dial} />
    </View>
  );
}
