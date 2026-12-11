/**
 * The orb's colours, from the design tokens. Signal Red for One Breath and
 * Proof Blue for Social (Master Brief §2). No hex is written here.
 */
import { af, afOrb } from '@/theme/afTokens';
import type { OrbPalette, Rgb } from './orbPaint';

export function channels(hex: string): Rgb {
  const h = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`orb colour must be #RRGGBB, got ${hex}`);
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

const ramp = (r: readonly string[]) => [channels(r[0]!), channels(r[1]!), channels(r[2]!), channels(r[3]!)] as const;
const stops = (s: readonly number[]) => [s[0]!, s[1]!, s[2]!, s[3]!] as const;

export const ORB_PALETTE_ONE_BREATH: OrbPalette = {
  ramp: ramp(afOrb.oneBreathDeep),
  stops: stops(afOrb.oneBreathDeepStops),
  light: channels(af.red),
  caustic: channels(afOrb.orbRimLow),
  shade: channels(afOrb.orbShade),
  bloom: channels(afOrb.orbBloom),
  rimLight: channels(afOrb.orbRimLight),
  rimLow: channels(afOrb.orbRimLow),
  bone: channels(af.textPrimary),
};

export const ORB_PALETTE_SOCIAL: OrbPalette = {
  ramp: ramp(afOrb.social),
  stops: stops(afOrb.socialStops),
  light: channels(af.blue),
  caustic: channels(afOrb.social[1]),
  shade: channels(afOrb.social[3]),
  bloom: channels(afOrb.social[0]),
  rimLight: channels(afOrb.social[0]),
  rimLow: channels(afOrb.social[1]),
  bone: channels(af.textPrimary),
};
