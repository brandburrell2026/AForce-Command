/**
 * HomeSky — the sky over the Home hero photograph: a colour wash for the time
 * of day or the weather, and a slow moving layer (rain, rising motes with a
 * warm glow, stars, drifting cloud).
 *
 * Presentation only. The mode arrives as a prop, already decided from the
 * member's clock and a real weather reading (homeSkyMode). Drawn with Skia in
 * the same way as the One Breath orb: paints are made once, and each frame is
 * one recorded picture. Every particle's position is a pure function of time
 * and a fixed seed, so nothing is stored or changed between frames. Under
 * Reduce Motion the clock is stopped and the layer is a still picture.
 */
import React from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { HOME_SKY_TINT, type HomeSkyMode } from './homeCinematicLogic';
import { channels } from '@/components/oneBreath/orbPalette';
import { afSky } from '@/theme/afTokens';

export interface HomeSkyProps {
  mode: HomeSkyMode;
  reduced: boolean;
}

// Skia's own numbers for these, as the orb's painter uses them.
const STYLE_FILL = 0;
const STYLE_STROKE = 1;
const TILE_CLAMP = 0;

const COUNT: Record<HomeSkyMode, number> = { rain: 150, heat: 46, sun: 40, dusk: 30, night: 70, cloud: 7 };
const MAX = 150;

/** Fixed pseudo-random numbers in [0, 1): the same sky every time, no Math.random in a frame. */
function seeds(n: number, salt: number): number[] {
  const out: number[] = [];
  let x = (salt * 9301 + 49297) % 233280;
  for (let i = 0; i < n; i++) {
    x = (x * 9301 + 49297) % 233280;
    out.push(x / 233280);
  }
  return out;
}
const SX = seeds(MAX, 1);
const SY = seeds(MAX, 2);
const SR = seeds(MAX, 3);
const SS = seeds(MAX, 4);

/** A sky token ([hex, alpha]) as Skia's four floats; `fade` gives the same colour at zero alpha. */
const tone = (token: readonly [string, number], fade = false) => {
  const [r, g, b] = channels(token[0]);
  return Float32Array.of(r / 255, g / 255, b / 255, fade ? 0 : token[1]);
};

function makeKit() {
  const rain = Skia.Paint();
  rain.setAntiAlias(true);
  rain.setStyle(STYLE_STROKE);
  rain.setStrokeWidth(1);
  rain.setColor(tone(afSky.rain));

  // Two mote paints, coloured once here, so a frame only changes their alpha.
  const moteOf = (token: readonly [string, number]) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStyle(STYLE_FILL);
    p.setColor(tone(token));
    return p;
  };

  const star = Skia.Paint();
  star.setAntiAlias(true);
  star.setStyle(STYLE_FILL);
  star.setColor(tone(afSky.star));

  // Glows are drawn as a unit circle gradient, then moved and scaled into place.
  const glow = (token: readonly [string, number]) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStyle(STYLE_FILL);
    p.setShader(Skia.Shader.MakeRadialGradient({ x: 0, y: 0 }, 1, [tone(token), tone(token, true)], null, TILE_CLAMP));
    return p;
  };
  return {
    rain,
    moteWarm: moteOf(afSky.moteWarm),
    moteHeat: moteOf(afSky.moteHeat),
    star,
    glowSun: glow(afSky.glowSun),
    glowHeat: glow(afSky.glowHeat),
    glowDusk: glow(afSky.glowDusk),
    cloud: glow(afSky.cloud),
  };
}

export function HomeSky({ mode, reduced }: HomeSkyProps) {
  const [size, setSize] = React.useState({ w: 0, h: 0 });
  const onLayout = React.useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s.w === width && s.h === height ? s : { w: width, h: height }));
  }, []);

  const kit = React.useMemo(() => makeKit(), []);
  const recorder = React.useMemo(() => Skia.PictureRecorder(), []);
  const bounds = React.useMemo(() => Skia.XYWHRect(0, 0, Math.max(1, size.w), Math.max(1, size.h)), [size.w, size.h]);
  const seconds = useSharedValue(0);

  const clock = useFrameCallback((info) => {
    'worklet';
    seconds.value += (info.timeSincePreviousFrame ?? 16) / 1000;
  }, false);
  React.useEffect(() => {
    clock.setActive(!reduced);
  }, [clock, reduced]);

  const w = size.w;
  const h = size.h;
  const picture = useDerivedValue(() => {
    'worklet';
    const t = reduced ? 0 : seconds.value;
    const canvas = recorder.beginRecording(bounds);
    if (w > 0 && h > 0) {
      const n = COUNT[mode];
      if (mode === 'rain') {
        for (let i = 0; i < n; i++) {
          const speed = 540 + SS[i]! * 540;
          const span = h + 40;
          const y = ((SY[i]! * span + speed * t) % span) - 20;
          const wide = w * 1.2;
          const x = (((SX[i]! * wide - speed * 0.18 * t) % wide) + wide) % wide;
          canvas.drawLine(x, y, x + 3.2, y - 14 - SS[i]! * 10, kit.rain);
        }
      } else if (mode === 'night') {
        for (let i = 0; i < n; i++) {
          const a = reduced ? 0.5 : 0.25 + 0.55 * Math.abs(Math.sin(t * (0.6 + SS[i]!) + SR[i]! * 9));
          kit.star.setAlphaf(a * (0.4 + SR[i]! * 0.6));
          canvas.drawCircle(SX[i]! * w, SY[i]! * h * 0.42, 0.6 + SR[i]! * 0.9, kit.star);
        }
      } else if (mode === 'cloud') {
        for (let i = 0; i < n; i++) {
          const span = w + 400;
          const x = ((SX[i]! * span + (9 + SS[i]! * 15) * t) % span) - 200;
          canvas.save();
          canvas.translate(x, h * (0.12 + SR[i]! * 0.3));
          canvas.scale(160, 160);
          canvas.drawCircle(0, 0, 1, kit.cloud);
          canvas.restore();
        }
      } else {
        // sun, heat, dusk: a warm glow that breathes, and motes rising through it.
        const gx = w * (mode === 'sun' ? 0.78 : mode === 'dusk' ? 0.5 : 0.6);
        const gy = h * (mode === 'dusk' ? 0.42 : 0.18);
        const pulse = reduced ? 1 : 1 + 0.08 * Math.sin(t * 0.8);
        const paint = mode === 'sun' ? kit.glowSun : mode === 'dusk' ? kit.glowDusk : kit.glowHeat;
        canvas.save();
        canvas.translate(gx, gy);
        canvas.scale(w * 0.7 * pulse, w * 0.7 * pulse);
        canvas.drawCircle(0, 0, 1, paint);
        canvas.restore();
        const heat = mode === 'heat';
        const mote = heat ? kit.moteHeat : kit.moteWarm;
        for (let i = 0; i < n; i++) {
          const rise = ((heat ? 30 : 11) + SS[i]! * 24) * t;
          const span = h + 10;
          const y = h + 5 - ((SY[i]! * span + rise) % span);
          const x = SX[i]! * w + Math.sin(t + SR[i]! * 6) * 15;
          mote.setAlphaf(0.12 + 0.25 * SR[i]!);
          canvas.drawCircle(x, y, 1 + SR[i]! * 1.6, mote);
        }
      }
    }
    return recorder.finishRecordingAsPicture();
  }, [mode, reduced, w, h, kit, recorder, bounds]);

  const [top, clear, at] = HOME_SKY_TINT[mode];
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={onLayout}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="home-sky"
    >
      <LinearGradient colors={[top, clear]} locations={[0, at]} style={StyleSheet.absoluteFill} />
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>
    </View>
  );
}
