/**
 * The Drop in a browser.
 *
 * The animation is drawn with Skia, which is not loaded in the browser build.
 * There it is the core at its final level, still. The phone builds never use
 * this file.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { af, afDrop, withAlpha } from '@/theme/afTokens';
import { dropLevelOf } from '@/utils/hydroscan/dropTimeline';
import type { HydroScanDropProps } from './HydroScanDrop';

export type { HydroScanDropProps } from './HydroScanDrop';
export const HYDROSCAN_DROP_WIDTH = 230;
export const HYDROSCAN_DROP_HEIGHT = 360;
export const HYDROSCAN_DROP_CORE = { cx: 115, cy: 270, r: 80 } as const;

export function HydroScanDrop({ scoreAfter }: HydroScanDropProps) {
  const { cx, cy, r } = HYDROSCAN_DROP_CORE;
  return (
    <View style={styles.box} pointerEvents="none" testID="hydroscan-drop">
      <View style={[styles.core, { left: cx - r, top: cy - r, width: 2 * r, height: 2 * r, borderRadius: r }]}>
        <View style={[styles.liquid, { height: `${Math.round(dropLevelOf(scoreAfter) * 100)}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: HYDROSCAN_DROP_WIDTH, height: HYDROSCAN_DROP_HEIGHT },
  core: { position: 'absolute', overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: afDrop.glassBottom, borderWidth: 1, borderColor: withAlpha(af.textPrimary, 0.1) },
  liquid: { backgroundColor: withAlpha(af.textPrimary, 0.13), borderTopWidth: 1.4, borderTopColor: withAlpha(af.textPrimary, 0.78) },
});
