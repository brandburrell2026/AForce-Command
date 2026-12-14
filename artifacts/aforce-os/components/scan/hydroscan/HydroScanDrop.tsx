/**
 * HydroScanDrop — "The Drop": the logged drink gathers into one drop, falls
 * into a dark glass core, and the level rises.
 *
 * Presentation only. The two levels are the member's real HydroState before
 * and after the log, handed in as props; nothing here computes or invents a
 * number. Drawn with Skia the same way as the One Breath orb: paints are made
 * once and each frame is one recorded picture. Every position is a pure
 * function of time and a fixed seed. Under Reduce Motion there is no cloud,
 * drop, splash or particles: the core shows the final level, still.
 *
 * The cloud is a plain sphere of points, not the shape of a container: the
 * camera never measured the container, so the picture does not claim one.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { channels } from '@/components/oneBreath/orbPalette';
import { af, afDrop } from '@/theme/afTokens';
import { DROP, dropCloseAt, dropFallAt, dropLevelAt } from '@/utils/hydroscan/dropTimeline';

export const HYDROSCAN_DROP_WIDTH = 230;
export const HYDROSCAN_DROP_HEIGHT = 360;
/** Where the core's centre sits, so the screen can lay the number over it. */
export const HYDROSCAN_DROP_CORE = { cx: 115, cy: 270, r: 80 } as const;

export interface HydroScanDropProps {
  scoreBefore: number;
  scoreAfter: number;
  reduced: boolean;
}

const STYLE_FILL = 0;
const STYLE_STROKE = 1;
const TILE_CLAMP = 0;
const CLIP_INTERSECT = 1;
const CAP_ROUND = 1;

const W = HYDROSCAN_DROP_WIDTH;
const H = HYDROSCAN_DROP_HEIGHT;
const CX = HYDROSCAN_DROP_CORE.cx;
const CY = HYDROSCAN_DROP_CORE.cy;
const R = HYDROSCAN_DROP_CORE.r;
const COLS = 48;
const COL_W = (2 * R) / (COLS - 1);
const CLOUD_Y = 64;
const CLOUD_R = 44;
const DROP_Y = 116;
const ROWS = 20;
const MERIDIANS = 22;
const SPLASH = 14;
const RISING = 40;

function seeds(n: number, salt: number): number[] {
  const out: number[] = [];
  let x = (salt * 9301 + 49297) % 233280;
  for (let i = 0; i < n; i++) {
    x = (x * 9301 + 49297) % 233280;
    out.push(x / 233280);
  }
  return out;
}
const SA = seeds(RISING, 11);
const SB = seeds(RISING, 12);
const SC = seeds(RISING, 13);

function makeKit() {
  const [br, bg, bb] = channels(af.textPrimary);
  const bone = (a: number) => Float32Array.of(br / 255, bg / 255, bb / 255, a);
  const hex = (h: string, a: number) => {
    const [r, g, b] = channels(h);
    return Float32Array.of(r / 255, g / 255, b / 255, a);
  };
  const fill = (a: number) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStyle(STYLE_FILL);
    p.setColor(bone(a));
    return p;
  };
  const stroke = (a: number, width: number) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStyle(STYLE_STROKE);
    p.setStrokeWidth(width);
    p.setStrokeCap(CAP_ROUND);
    p.setColor(bone(a));
    return p;
  };
  const glass = Skia.Paint();
  glass.setAntiAlias(true);
  glass.setStyle(STYLE_FILL);
  glass.setShader(
    Skia.Shader.MakeLinearGradient({ x: CX, y: CY - R }, { x: CX, y: CY + R }, [hex(afDrop.glassTop, 1), hex(afDrop.glassBottom, 1)], null, TILE_CLAMP),
  );
  const halo = Skia.Paint();
  halo.setAntiAlias(true);
  halo.setStyle(STYLE_FILL);
  halo.setShader(Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, 1, [bone(0.55), bone(0)], null, TILE_CLAMP));

  const body = Skia.Path.Make();
  body.addCircle(CX, CY, R);
  return {
    glass,
    halo,
    body,
    liquid: stroke(0.13, COL_W + 0.6),
    surface: stroke(0.78, 1.4),
    surfaceGlow: stroke(0.16, 5),
    rim: stroke(0.1, 1),
    spec: stroke(0.2, 1.6),
    point: fill(1),
    drop: fill(1),
    streak: stroke(0.5, 2),
    arc: Skia.XYWHRect(CX - R + 7, CY - R + 7, 2 * R - 14, 2 * R - 14),
  };
}

export function HydroScanDrop({ scoreBefore, scoreAfter, reduced }: HydroScanDropProps) {
  const kit = React.useMemo(() => makeKit(), []);
  const recorder = React.useMemo(() => Skia.PictureRecorder(), []);
  const bounds = React.useMemo(() => Skia.XYWHRect(0, 0, W, H), []);
  const seconds = useSharedValue(0);

  const clock = useFrameCallback((info) => {
    'worklet';
    seconds.value += (info.timeSincePreviousFrame ?? 16) / 1000;
  }, false);
  React.useEffect(() => {
    clock.setActive(!reduced);
  }, [clock, reduced]);

  const picture = useDerivedValue(() => {
    'worklet';
    const t = reduced ? DROP.end : seconds.value;
    const canvas = recorder.beginRecording(bounds);
    const lv = dropLevelAt(t, scoreBefore, scoreAfter, reduced);
    const since = t - DROP.impact;
    const hit = !reduced && since >= 0;
    // The ripple: one wave out from the middle, dying away over about a second.
    const ripple = hit ? 7 * Math.exp(-3.2 * since) : 0;
    const base = CY + R - lv * 2 * R;

    // The core: dark glass, then the liquid inside it.
    canvas.drawPath(kit.body, kit.glass);
    canvas.save();
    canvas.clipPath(kit.body, CLIP_INTERSECT, true);
    let px = 0;
    let py = 0;
    for (let i = 0; i < COLS; i++) {
      const x = CX - R + i * COL_W;
      const d = Math.abs(x - CX) / R;
      const idle = reduced ? 0 : Math.sin(t * 1.1 + i * 0.33) * 0.9 + Math.sin(t * 1.7 - i * 0.21) * 0.6;
      const y = base + idle + ripple * Math.cos(d * 9 - since * 11) * (1 - d * 0.6);
      canvas.drawLine(x, y, x, CY + R, kit.liquid);
      if (i > 0) {
        canvas.drawLine(px, py, x, y, kit.surfaceGlow);
        canvas.drawLine(px, py, x, y, kit.surface);
      }
      px = x;
      py = y;
    }
    // Particles rising in the liquid while the level rises.
    if (hit && since < 2.2) {
      const fade = since < 1.4 ? 1 : Math.max(0, 1 - (since - 1.4) / 0.8);
      for (let i = 0; i < RISING; i++) {
        const y = CY + R - ((SB[i]! * 2 * R + (18 + SC[i]! * 34) * since) % (lv * 2 * R + 1));
        kit.point.setAlphaf((0.18 + 0.3 * SC[i]!) * fade);
        canvas.drawCircle(CX - R + SA[i]! * 2 * R, y, 0.5 + SC[i]! * 1.1, kit.point);
      }
    }
    canvas.restore();
    canvas.drawPath(kit.body, kit.rim);
    canvas.drawArc(kit.arc, 200, 50, false, kit.spec);

    if (!reduced) {
      if (t < DROP.closeEnd) {
        // The cloud: a slowly turning sphere of points that closes into one drop.
        const show = Math.min(1, t / DROP.gatherEnd);
        const close = dropCloseAt(t);
        const spin = t * 1.4;
        for (let i = 1; i < ROWS; i++) {
          const phi = (i / ROWS) * Math.PI;
          const ring = Math.sin(phi) * CLOUD_R;
          const y0 = CLOUD_Y - Math.cos(phi) * CLOUD_R;
          for (let j = 0; j < MERIDIANS; j++) {
            const th = (j / MERIDIANS) * Math.PI * 2 + spin;
            const depth = Math.sin(th);
            const x = CX + Math.cos(th) * ring * (1 - close);
            const y = y0 + (DROP_Y - y0) * close;
            kit.point.setAlphaf(show * (0.22 + 0.5 * (depth * 0.5 + 0.5)) * (1 - close * 0.4));
            canvas.drawCircle(x, y, 0.7 + (depth * 0.5 + 0.5) * 0.6, kit.point);
          }
        }
      }
      if (t >= DROP.closeStart && t < DROP.impact) {
        // The drop, with a soft halo and a short streak of light behind it as it falls.
        const fall = dropFallAt(t);
        const y = DROP_Y + (CY + R - dropLevelAt(DROP.impact - 0.001, scoreBefore, scoreAfter, false) * 2 * R - DROP_Y) * fall;
        const grown = dropCloseAt(t);
        canvas.save();
        canvas.translate(CX, y);
        canvas.scale(16 * grown, 16 * grown);
        canvas.drawCircle(0, 0, 1, kit.halo);
        canvas.restore();
        if (fall > 0) {
          kit.streak.setAlphaf(0.5 * Math.min(1, fall * 3));
          canvas.drawLine(CX, y - 26 * Math.min(1, fall * 2), CX, y, kit.streak);
        }
        kit.drop.setAlphaf(grown);
        canvas.drawCircle(CX, y, 4.2 * grown, kit.drop);
      }
      if (hit && since < 0.7) {
        // The splash: small droplets thrown up from where the drop landed.
        const y0 = CY + R - dropLevelAt(DROP.impact, scoreBefore, scoreAfter, false) * 2 * R;
        for (let i = 0; i < SPLASH; i++) {
          const vx = (SA[i]! - 0.5) * 150;
          const vy = 70 + SB[i]! * 120;
          kit.point.setAlphaf(0.8 * (1 - since / 0.7));
          canvas.drawCircle(CX + vx * since, y0 - vy * since + 300 * since * since, 0.8 + SC[i]! * 1.2, kit.point);
        }
      }
    }
    return recorder.finishRecordingAsPicture();
  }, [scoreBefore, scoreAfter, reduced, kit, recorder, bounds]);

  return (
    <View style={styles.box} pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="hydroscan-drop">
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: W, height: H },
});
