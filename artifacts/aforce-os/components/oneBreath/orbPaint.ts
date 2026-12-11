/**
 * Draws one frame of the One Breath orb onto a Skia canvas.
 *
 * This is the only drawing code for the orb. Every One Breath surface uses it
 * through `Orb.tsx`; a second copy is a defect (SIGNATURE_EXPERIENCES.md, "One
 * renderer"). All sizes are in the prototype's 660-unit canvas; the caller
 * scales the canvas to the size on screen.
 *
 * It takes the Skia API as an argument so the same code runs on the phone's UI
 * thread and in a headless render used to check it against the prototype.
 */
import type { SkCanvas, Skia as SkiaApi } from '@shopify/react-native-skia';
import {
  ORB_CANVAS,
  ORB_SEAL_RING_OFFSET,
  ORB_TICKS,
  ORB_TICK_INNER,
  ORB_TICK_LIFT,
  ORB_TICK_MAJOR_INSET,
  ORB_TICK_OUTER,
  ORB_WORKING_ARC_LENGTH,
  ORB_WORKING_ARC_OFFSET,
  orbBodyRadius,
  orbEdgeRadius,
  orbOpacity,
  orbTickAlpha,
  orbTickAngle,
  orbTickLevel,
  orbTickTone,
  type OrbFrame,
} from '@/utils/oneBreath/orbMotion';

/** Colours as [r, g, b] 0-255, so a worklet can build them with any alpha. */
export type Rgb = readonly [number, number, number];

export interface OrbPalette {
  /** The body's four gradient colours, light to dark. */
  ramp: readonly [Rgb, Rgb, Rgb, Rgb];
  stops: readonly [number, number, number, number];
  /** The glow, and a voice-lit tick above the hot threshold. */
  light: Rgb;
  /** Inner moving light. */
  caustic: Rgb;
  shade: Rgb;
  bloom: Rgb;
  rimLight: Rgb;
  rimLow: Rgb;
  bone: Rgb;
}

/** Skia enum values used below (stable across the library's native and web builds). */
const BLEND_PLUS = 12;
const BLUR_NORMAL = 0;
const STYLE_FILL = 0;
const STYLE_STROKE = 1;
const CAP_ROUND = 1;
const TILE_CLAMP = 0;
const CLIP_INTERSECT = 1;
const EDGE_POINTS = 96;

export function paintOrb(Skia: typeof SkiaApi, canvas: SkCanvas, frame: OrbFrame, palette: OrbPalette): void {
  'worklet';
  const c = ORB_CANVAS / 2;
  const { state, t, level: L, seal, still } = frame;
  // A Skia colour is four floats, 0 to 1: red, green, blue, alpha.
  const tint = (k: Rgb, a: number) => Float32Array.of(k[0] / 255, k[1] / 255, k[2] / 255, a);
  const pt = (x: number, y: number) => ({ x, y });
  const full = Skia.XYWHRect(0, 0, ORB_CANVAS, ORB_CANVAS);

  // Bezel: 120 ticks, every tenth longer and brighter.
  const tick = Skia.Paint();
  tick.setAntiAlias(true);
  tick.setStyle(STYLE_STROKE);
  for (let i = 0; i < ORB_TICKS; i++) {
    const a = orbTickAngle(i);
    const on = still ? 0 : orbTickLevel(state, i, t, L);
    const major = i % 10 === 0;
    const tone = orbTickTone(state, on);
    tick.setColor(tint(tone === 'hot' ? palette.light : palette.bone, orbTickAlpha(tone, on, major)));
    tick.setStrokeWidth(major ? 3 : 2);
    const r1 = major ? ORB_TICK_INNER - ORB_TICK_MAJOR_INSET : ORB_TICK_INNER;
    const r2 = ORB_TICK_OUTER + on * ORB_TICK_LIFT;
    canvas.drawLine(c + Math.cos(a) * r1, c + Math.sin(a) * r1, c + Math.cos(a) * r2, c + Math.sin(a) * r2, tick);
  }

  // Body outline.
  const R = orbBodyRadius(state, t, L);
  const body = Skia.Path.Make();
  for (let i = 0; i <= EDGE_POINTS; i++) {
    const a = (i / EDGE_POINTS) * Math.PI * 2;
    const r = orbEdgeRadius(R, a, t, L);
    const x = c + Math.cos(a) * r;
    const y = c + Math.sin(a) * r;
    if (i === 0) body.moveTo(x, y);
    else body.lineTo(x, y);
  }
  body.close();

  // Quiet dims every layer of the body by the same amount, one layer at a time, as the
  // reference does. Dimming the finished orb as one piece comes out darker and greyer.
  const alpha = orbOpacity(state);

  // Glow: the orb is the only object that emits its colour.
  const glow = Skia.Paint();
  glow.setAntiAlias(true);
  glow.setStyle(STYLE_FILL);
  glow.setColor(tint(palette.light, (0.5 + L * 0.4) * alpha));
  // A canvas shadow blur of B is a Gaussian of about B / 2.
  glow.setMaskFilter(Skia.MaskFilter.MakeBlur(BLUR_NORMAL, (80 + L * 70) / 2, true));
  canvas.drawPath(body, glow);

  // Fill.
  const fill = Skia.Paint();
  fill.setAntiAlias(true);
  fill.setStyle(STYLE_FILL);
  fill.setShader(
    Skia.Shader.MakeTwoPointConicalGradient(
      pt(c - R * 0.25, c - R * 0.3),
      R * 0.08,
      pt(c + R * 0.05, c + R * 0.08),
      R * 1.08,
      [tint(palette.ramp[0], 1), tint(palette.ramp[1], 1), tint(palette.ramp[2], 1), tint(palette.ramp[3], 1)],
      [palette.stops[0], palette.stops[1], palette.stops[2], palette.stops[3]],
      TILE_CLAMP,
    ),
  );
  fill.setAlphaf(alpha);
  canvas.drawPath(body, fill);

  // Inside the body.
  canvas.save();
  canvas.clipPath(body, CLIP_INTERSECT, true);

  // Three slow internal lights, additive.
  for (let k = 0; k < 3; k++) {
    const a = t * (0.32 + k * 0.15) + k * 2.1;
    const ox = c + Math.cos(a) * R * 0.3;
    const oy = c + Math.sin(a * 1.3) * R * 0.26;
    const light = Skia.Paint();
    light.setBlendMode(BLEND_PLUS);
    const lit: Rgb = [palette.caustic[0], Math.min(255, palette.caustic[1] + k * 25), Math.min(255, palette.caustic[2] + k * 15)];
    light.setShader(
      Skia.Shader.MakeRadialGradient(pt(ox, oy), R * (0.5 + k * 0.1), [tint(lit, 0.1 + L * 0.16), tint(palette.caustic, 0)], null, TILE_CLAMP),
    );
    light.setAlphaf(alpha);
    canvas.drawRect(full, light);
  }

  // Lower-right shade for depth.
  const shade = Skia.Paint();
  shade.setShader(
    Skia.Shader.MakeTwoPointConicalGradient(
      pt(c + R * 0.3, c + R * 0.38),
      R * 0.15,
      pt(c, c),
      R * 1.05,
      [tint(palette.shade, 0), tint(palette.shade, 0.18), tint(palette.shade, 0.55)],
      [0, 0.7, 1],
      TILE_CLAMP,
    ),
  );
  shade.setAlphaf(alpha);
  canvas.drawRect(full, shade);

  // Upper-left bloom.
  const bloom = Skia.Paint();
  bloom.setShader(
    Skia.Shader.MakeRadialGradient(pt(c - R * 0.36, c - R * 0.44), R * 0.55, [tint(palette.bloom, 0.2), tint(palette.bloom, 0)], null, TILE_CLAMP),
  );
  bloom.setAlphaf(alpha);
  canvas.drawRect(full, bloom);

  // One specular highlight: a tilted, stretched spot.
  canvas.save();
  canvas.translate(c - R * 0.42, c - R * 0.52);
  canvas.rotate((-0.6 * 180) / Math.PI, 0, 0);
  canvas.scale(1.6, 0.75);
  const spec = Skia.Paint();
  spec.setAntiAlias(true);
  const white: Rgb = [255, 255, 255];
  spec.setShader(
    Skia.Shader.MakeRadialGradient(pt(0, 0), R * 0.2, [tint(white, 0.62), tint(white, 0.14), tint(white, 0)], [0, 0.5, 1], TILE_CLAMP),
  );
  spec.setAlphaf(alpha);
  canvas.drawCircle(0, 0, R * 0.2, spec);
  canvas.restore();

  canvas.restore(); // clip

  // Rim.
  const rim = Skia.Paint();
  rim.setAntiAlias(true);
  rim.setStyle(STYLE_STROKE);
  rim.setStrokeWidth(2.4);
  rim.setShader(
    Skia.Shader.MakeLinearGradient(
      pt(c, c - R),
      pt(c, c + R),
      [tint(palette.rimLight, 0.38), tint(palette.rimLight, 0.04), tint(palette.rimLow, 0.22)],
      [0, 0.45, 1],
      TILE_CLAMP,
    ),
  );
  rim.setAlphaf(alpha);
  canvas.drawPath(body, rim);

  // Working: one short bright arc travelling round the body. Never drawn still.
  if (state === 'operating' && !still) {
    const arc = Skia.Paint();
    arc.setAntiAlias(true);
    arc.setStyle(STYLE_STROKE);
    arc.setStrokeWidth(3);
    arc.setStrokeCap(CAP_ROUND);
    arc.setColor(tint(palette.bone, 0.9));
    const r = R + ORB_WORKING_ARC_OFFSET;
    const deg = (rad: number) => (rad * 180) / Math.PI;
    canvas.drawArc(Skia.XYWHRect(c - r, c - r, r * 2, r * 2), deg(t * 4.2), deg(ORB_WORKING_ARC_LENGTH), false, arc);
  }

  // Sealed: a bone ring that closes once from the top, then stays.
  if (seal > 0) {
    const ring = Skia.Paint();
    ring.setAntiAlias(true);
    ring.setStyle(STYLE_STROKE);
    ring.setStrokeWidth(5);
    ring.setStrokeCap(CAP_ROUND);
    ring.setColor(tint(palette.bone, 1));
    const r = R + ORB_SEAL_RING_OFFSET;
    canvas.drawArc(Skia.XYWHRect(c - r, c - r, r * 2, r * 2), -90, seal * 360, false, ring);
  }
}
