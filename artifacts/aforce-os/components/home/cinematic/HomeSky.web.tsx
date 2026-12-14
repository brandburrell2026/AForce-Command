/**
 * The Home sky in a browser.
 *
 * The moving sky is drawn with Skia, which is not loaded in the browser build.
 * There it is the colour wash alone. The phone builds never use this file.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { HOME_SKY_TINT } from './homeCinematicLogic';
import type { HomeSkyProps } from './HomeSky';

export type { HomeSkyProps } from './HomeSky';

export function HomeSky({ mode }: HomeSkyProps) {
  const [top, clear, at] = HOME_SKY_TINT[mode];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="home-sky">
      <LinearGradient colors={[top, clear]} locations={[0, at]} style={StyleSheet.absoluteFill} />
    </View>
  );
}
