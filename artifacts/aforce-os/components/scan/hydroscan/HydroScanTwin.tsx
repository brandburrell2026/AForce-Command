/**
 * HydroScanTwin — a turning cloud of points over the drink while the camera
 * reads it: a scan plane rises through it as it builds, and it pulses once
 * when the reader locks.
 *
 * Presentation only. It is drawn only where the reader reported the drink to
 * be, and it claims nothing the reader did not find: a plain cylinder, no
 * liquid, no level. Drawn with Skia like the One Breath orb: paints made once,
 * one recorded picture a frame, every point a pure function of time. Under
 * Reduce Motion it is whole and still, with no pulse.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { channels } from '@/components/oneBreath/orbPalette';
import { af } from '@/theme/afTokens';
import { TWIN, twinBuildAt, twinFlashAt, twinProfile, twinRows } from '@/utils/hydroscan/twin';

export interface HydroScanTwinProps {
  /** Where the reader found the drink, in points on the screen; null draws nothing. */
  box: { x: number; y: number; width: number; height: number } | null;
  area: { width: number; height: number };
  locked: boolean;
  reduced: boolean;
}

const STYLE_FILL = 0;
const STYLE_STROKE = 1;
const TILT = 0.14;

function makeKit() {
  const [r, g, b] = channels(af.textPrimary);
  const bone = (a: number) => Float32Array.of(r / 255, g / 255, b / 255, a);
  const point = Skia.Paint();
  point.setAntiAlias(true);
  point.setStyle(STYLE_FILL);
  point.setColor(bone(1));
  const line = (width: number) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStyle(STYLE_STROKE);
    p.setStrokeWidth(width);
    p.setColor(bone(1));
    return p;
  };
  return { point, wire: line(0.6), plane: line(1.3), planeGlow: line(6), pulse: line(1) };
}

export function HydroScanTwin({ box, area, locked, reduced }: HydroScanTwinProps) {
  const kit = React.useMemo(() => makeKit(), []);
  const recorder = React.useMemo(() => Skia.PictureRecorder(), []);
  const bounds = React.useMemo(() => Skia.XYWHRect(0, 0, Math.max(1, area.width), Math.max(1, area.height)), [area.width, area.height]);
  const seconds = useSharedValue(0);
  const lockedAt = useSharedValue(-1);

  const seen = box != null;
  const clock = useFrameCallback((info) => {
    'worklet';
    seconds.value += (info.timeSincePreviousFrame ?? 16) / 1000;
  }, false);
  // The twin builds afresh each time the reader finds a drink.
  React.useEffect(() => {
    if (seen) seconds.value = 0;
    lockedAt.value = -1;
    clock.setActive(seen && !reduced);
    return () => clock.setActive(false);
  }, [clock, seen, reduced, seconds, lockedAt]);
  React.useEffect(() => {
    lockedAt.value = locked ? seconds.value : -1;
  }, [locked, lockedAt, seconds]);

  const bx = box?.x ?? 0;
  const by = box?.y ?? 0;
  const bw = box?.width ?? 0;
  const bh = box?.height ?? 0;
  const picture = useDerivedValue(() => {
    'worklet';
    const canvas = recorder.beginRecording(bounds);
    if (seen && bw > 0 && bh > 0) {
      const t = seconds.value;
      const build = twinBuildAt(t, reduced);
      const flash = twinFlashAt(t, lockedAt.value, reduced);
      const spin = reduced ? 0 : t * TWIN.spin;
      const rows = twinRows(bh);
      const M = TWIN.meridians;
      const cx = bx + bw / 2;
      const from = 1 - build;

      // The wire lines down the cylinder.
      for (let j = 0; j < M; j += TWIN.wireEvery) {
        const th = (j / M) * Math.PI * 2 + spin;
        const sn = Math.sin(th);
        const cs = Math.cos(th);
        kit.wire.setAlphaf(Math.min(1, (sn > 0 ? 0.05 : 0.1) + flash * 0.3));
        let px = 0;
        let py = 0;
        let started = false;
        for (let i = 0; i <= rows; i++) {
          const tt = i / rows;
          if (tt < from) continue;
          const rx = (bw / 2) * twinProfile(tt);
          const x = cx + rx * cs;
          const y = by + bh * tt + rx * TILT * sn;
          if (started) canvas.drawLine(px, py, x, y, kit.wire);
          started = true;
          px = x;
          py = y;
        }
      }
      // The points: brighter at the edges and where the scan plane has just passed.
      for (let i = 0; i <= rows; i++) {
        const tt = i / rows;
        if (tt < from) continue;
        const rx = (bw / 2) * twinProfile(tt);
        const y0 = by + bh * tt;
        const fresh = Math.max(0, 1 - Math.abs(tt - from) * 10) * (build < 1 ? 1 : 0);
        for (let j = 0; j < M; j++) {
          const th = (j / M) * Math.PI * 2 + spin;
          const sn = Math.sin(th);
          const cs = Math.cos(th);
          const edge = Math.pow(Math.abs(cs), 6);
          const a = (sn > 0 ? 0.06 + edge * 0.85 : 0.04 + edge * 0.5) + fresh * 0.9 + flash * 0.35;
          kit.point.setAlphaf(a > 1 ? 1 : a);
          canvas.drawCircle(cx + rx * cs, y0 + rx * TILT * sn, 0.8 * (1 + edge * 0.7), kit.point);
        }
      }
      // The scan plane, rising.
      if (build < 1) {
        const y = by + bh * from;
        const rx = (bw / 2) * twinProfile(from);
        const oval = Skia.XYWHRect(cx - rx, y - rx * TILT, rx * 2, rx * TILT * 2);
        kit.planeGlow.setAlphaf(0.18);
        canvas.drawOval(oval, kit.planeGlow);
        kit.plane.setAlphaf(0.95);
        canvas.drawOval(oval, kit.plane);
        kit.wire.setAlphaf(0.9);
        canvas.drawLine(bx - 26, y, bx + bw + 26, y, kit.wire);
      }
      // Lock: one pulse opening out around the twin.
      if (flash > 0) {
        const g = (1 - flash) * 18;
        kit.pulse.setAlphaf(flash * 0.8);
        canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(bx - 12 - g, by - 12 - g, bw + 24 + g * 2, bh + 24 + g * 2), 24, 24), kit.pulse);
      }
    }
    return recorder.finishRecordingAsPicture();
  }, [seen, bx, by, bw, bh, reduced, kit, recorder, bounds]);

  if (!seen || area.width <= 0 || area.height <= 0) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="hydroscan-film-twin">
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
}
