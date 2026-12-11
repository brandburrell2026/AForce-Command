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
 *
 * Nothing is created per frame. The paints, gradients, blurs and the outline's
 * path are made once (`makeOrbKit`) and reused; a frame only moves them. The
 * body is drawn in its own space (centre 0,0, radius 1) so its gradients never
 * need rebuilding as it breathes.
 */
import type { SkCanvas, SkMaskFilter, SkPaint, SkPath, SkRect, Skia as SkiaApi } from '@shopify/react-native-skia';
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
/**
 * The glow's blur, as a fraction of the body's radius, in steps. The blur is
 * 40 to 75 canvas units and the radius 158 to 185, so the fraction stays inside
 * this range; a step is under a third of a canvas unit.
 */
const BLUR_MIN = 0.2;
const BLUR_MAX = 0.5;
const BLUR_STEPS = 96;

/** The specular highlight is plain white light, as in the prototype. */
const SPECULAR: Rgb = [255, 255, 255];

/** Everything the orb is drawn with, made once per palette and reused every frame. */
export interface OrbKit {
  tickRest: SkPaint;
  tickHot: SkPaint;
  body: SkPath;
  glow: SkPaint;
  blurs: readonly SkMaskFilter[];
  fill: SkPaint;
  lights: readonly SkPaint[];
  shade: SkPaint;
  bloom: SkPaint;
  spec: SkPaint;
  rim: SkPaint;
  arc: SkPaint;
  ring: SkPaint;
  /** The square from -1 to 1: a circle of radius 1. */
  unit: SkRect;
  /** Wide enough to cover the body wherever a moving light sits. */
  wide: SkRect;
}

export function makeOrbKit(Skia: typeof SkiaApi, palette: OrbPalette): OrbKit {
  'worklet';
  // A Skia colour is four floats, 0 to 1: red, green, blue, alpha.
  const tint = (k: Rgb, a: number) => Float32Array.of(k[0] / 255, k[1] / 255, k[2] / 255, a);
  const pt = (x: number, y: number) => ({ x, y });
  const stroke = (k: Rgb, a: number, cap: boolean) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStyle(STYLE_STROKE);
    p.setColor(tint(k, a));
    if (cap) p.setStrokeCap(CAP_ROUND);
    return p;
  };

  const glow = Skia.Paint();
  glow.setAntiAlias(true);
  glow.setStyle(STYLE_FILL);
  glow.setColor(tint(palette.light, 1));
  const blurs: SkMaskFilter[] = [];
  for (let i = 0; i <= BLUR_STEPS; i++) {
    blurs.push(Skia.MaskFilter.MakeBlur(BLUR_NORMAL, BLUR_MIN + ((BLUR_MAX - BLUR_MIN) * i) / BLUR_STEPS, true));
  }

  const fill = Skia.Paint();
  fill.setAntiAlias(true);
  fill.setStyle(STYLE_FILL);
  fill.setShader(
    Skia.Shader.MakeTwoPointConicalGradient(
      pt(-0.25, -0.3),
      0.08,
      pt(0.05, 0.08),
      1.08,
      [tint(palette.ramp[0], 1), tint(palette.ramp[1], 1), tint(palette.ramp[2], 1), tint(palette.ramp[3], 1)],
      [palette.stops[0], palette.stops[1], palette.stops[2], palette.stops[3]],
      TILE_CLAMP,
    ),
  );

  // Three slow internal lights, additive. Each is drawn at full strength here and dimmed per frame.
  const lights: SkPaint[] = [];
  for (let k = 0; k < 3; k++) {
    const light = Skia.Paint();
    light.setBlendMode(BLEND_PLUS);
    const lit: Rgb = [palette.caustic[0], Math.min(255, palette.caustic[1] + k * 25), Math.min(255, palette.caustic[2] + k * 15)];
    light.setShader(Skia.Shader.MakeRadialGradient(pt(0, 0), 0.5 + k * 0.1, [tint(lit, 1), tint(palette.caustic, 0)], null, TILE_CLAMP));
    lights.push(light);
  }

  const shade = Skia.Paint();
  shade.setShader(
    Skia.Shader.MakeTwoPointConicalGradient(
      pt(0.3, 0.38),
      0.15,
      pt(0, 0),
      1.05,
      [tint(palette.shade, 0), tint(palette.shade, 0.18), tint(palette.shade, 0.55)],
      [0, 0.7, 1],
      TILE_CLAMP,
    ),
  );

  const bloom = Skia.Paint();
  bloom.setShader(Skia.Shader.MakeRadialGradient(pt(-0.36, -0.44), 0.55, [tint(palette.bloom, 0.2), tint(palette.bloom, 0)], null, TILE_CLAMP));

  const spec = Skia.Paint();
  spec.setAntiAlias(true);
  spec.setShader(
    Skia.Shader.MakeRadialGradient(pt(0, 0), 0.2, [tint(SPECULAR, 0.62), tint(SPECULAR, 0.14), tint(SPECULAR, 0)], [0, 0.5, 1], TILE_CLAMP),
  );

  const rim = Skia.Paint();
  rim.setAntiAlias(true);
  rim.setStyle(STYLE_STROKE);
  rim.setShader(
    Skia.Shader.MakeLinearGradient(
      pt(0, -1),
      pt(0, 1),
      [tint(palette.rimLight, 0.38), tint(palette.rimLight, 0.04), tint(palette.rimLow, 0.22)],
      [0, 0.45, 1],
      TILE_CLAMP,
    ),
  );

  return {
    tickRest: stroke(palette.bone, 1, false),
    tickHot: stroke(palette.light, 1, false),
    body: Skia.Path.Make(),
    glow,
    blurs,
    fill,
    lights,
    shade,
    bloom,
    spec,
    rim,
    arc: stroke(palette.bone, 0.9, true),
    ring: stroke(palette.bone, 1, true),
    unit: Skia.XYWHRect(-1, -1, 2, 2),
    wide: Skia.XYWHRect(-3, -3, 6, 6),
  };
}

/**
 * Draws one frame. Pass the `kit` made once with `makeOrbKit` for the same
 * palette; without one, a kit is made for this call (the headless check).
 */
export function paintOrb(Skia: typeof SkiaApi, canvas: SkCanvas, frame: OrbFrame, palette: OrbPalette, kit?: OrbKit): void {
  'worklet';
  const K = kit ?? makeOrbKit(Skia, palette);
  const c = ORB_CANVAS / 2;
  const { state, t, level: L, seal, still } = frame;

  // Bezel: 120 ticks, every tenth longer and brighter.
  for (let i = 0; i < ORB_TICKS; i++) {
    const a = orbTickAngle(i);
    const on = still ? 0 : orbTickLevel(state, i, t, L);
    const major = i % 10 === 0;
    const tone = orbTickTone(state, on);
    const tick = tone === 'hot' ? K.tickHot : K.tickRest;
    tick.setAlphaf(orbTickAlpha(tone, on, major));
    tick.setStrokeWidth(major ? 3 : 2);
    const r1 = major ? ORB_TICK_INNER - ORB_TICK_MAJOR_INSET : ORB_TICK_INNER;
    const r2 = ORB_TICK_OUTER + on * ORB_TICK_LIFT;
    canvas.drawLine(c + Math.cos(a) * r1, c + Math.sin(a) * r1, c + Math.cos(a) * r2, c + Math.sin(a) * r2, tick);
  }

  // Body outline, in the body's own space: centre 0,0, radius 1.
  const R = orbBodyRadius(state, t, L);
  const body = K.body;
  body.rewind();
  for (let i = 0; i <= EDGE_POINTS; i++) {
    const a = (i / EDGE_POINTS) * Math.PI * 2;
    const r = orbEdgeRadius(1, a, t, L);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) body.moveTo(x, y);
    else body.lineTo(x, y);
  }
  body.close();

  // Quiet dims every layer of the body by the same amount, one layer at a time, as the
  // reference does. Dimming the finished orb as one piece comes out darker and greyer.
  const alpha = orbOpacity(state);

  canvas.save();
  canvas.translate(c, c);
  canvas.scale(R, R);

  // Glow: the orb is the only object that emits its colour.
  // A canvas shadow blur of B is a Gaussian of about B / 2.
  const blur = (80 + L * 70) / 2 / R;
  const step = Math.round(((blur - BLUR_MIN) / (BLUR_MAX - BLUR_MIN)) * BLUR_STEPS);
  K.glow.setMaskFilter(K.blurs[step < 0 ? 0 : step > BLUR_STEPS ? BLUR_STEPS : step]!);
  K.glow.setAlphaf((0.5 + L * 0.4) * alpha);
  canvas.drawPath(body, K.glow);

  // Fill.
  K.fill.setAlphaf(alpha);
  canvas.drawPath(body, K.fill);

  // Inside the body.
  canvas.save();
  canvas.clipPath(body, CLIP_INTERSECT, true);

  for (let k = 0; k < 3; k++) {
    const a = t * (0.32 + k * 0.15) + k * 2.1;
    const light = K.lights[k]!;
    light.setAlphaf((0.1 + L * 0.16) * alpha);
    canvas.save();
    canvas.translate(Math.cos(a) * 0.3, Math.sin(a * 1.3) * 0.26);
    canvas.drawRect(K.wide, light);
    canvas.restore();
  }

  // Lower-right shade for depth.
  K.shade.setAlphaf(alpha);
  canvas.drawRect(K.wide, K.shade);

  // Upper-left bloom.
  K.bloom.setAlphaf(alpha);
  canvas.drawRect(K.wide, K.bloom);

  // One specular highlight: a tilted, stretched spot.
  canvas.save();
  canvas.translate(-0.42, -0.52);
  canvas.rotate((-0.6 * 180) / Math.PI, 0, 0);
  canvas.scale(1.6, 0.75);
  K.spec.setAlphaf(alpha);
  canvas.drawCircle(0, 0, 0.2, K.spec);
  canvas.restore();

  canvas.restore(); // clip

  // Rim.
  K.rim.setStrokeWidth(2.4 / R);
  K.rim.setAlphaf(alpha);
  canvas.drawPath(body, K.rim);

  canvas.restore(); // the body's space

  // Working: one short bright arc travelling round the body. Never drawn still.
  if (state === 'operating' && !still) {
    const r = R + ORB_WORKING_ARC_OFFSET;
    canvas.save();
    canvas.translate(c, c);
    canvas.scale(r, r);
    K.arc.setStrokeWidth(3 / r);
    canvas.drawArc(K.unit, (t * 4.2 * 180) / Math.PI, (ORB_WORKING_ARC_LENGTH * 180) / Math.PI, false, K.arc);
    canvas.restore();
  }

  // Sealed: a bone ring that closes once from the top, then stays.
  if (seal > 0) {
    const r = R + ORB_SEAL_RING_OFFSET;
    canvas.save();
    canvas.translate(c, c);
    canvas.scale(r, r);
    K.ring.setStrokeWidth(5 / r);
    canvas.drawArc(K.unit, -90, seal * 360, false, K.ring);
    canvas.restore();
  }
}
